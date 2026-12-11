import { randomUUID } from 'node:crypto';

export async function lockClaim(connection, claim) {
    const campaign = await connection.queryOne(`
        SELECT
            CAST(id AS CHAR) AS id,
            status
        FROM newsletter_campaigns
        WHERE id = ?
        FOR UPDATE
    `, [claim.campaignId]);

    if (!campaign) {
        throw new Error('CAMPAIGN_NOT_FOUND');
    }

    const delivery = await connection.queryOne(`
        SELECT
            CAST(id AS CHAR) AS id,
            CAST(campaign_id AS CHAR) AS campaignId,
            status,
            delivery_key AS deliveryKey,
            idempotency_key AS idempotencyKey,
            attempt_count AS attemptCount,
            max_attempts AS maxAttempts,
            claim_version AS claimVersion,
            lease_token AS leaseToken,
            lease_expires_at > UTC_TIMESTAMP(6) AS leaseValid
        FROM newsletter_campaign_deliveries
        WHERE id = ?
          AND campaign_id = ?
        FOR UPDATE
    `, [
        claim.deliveryId,
        claim.campaignId,
    ]);

    if (
        !delivery
        || delivery.status !== 'processing'
        || delivery.leaseToken !== claim.leaseToken
        || String(delivery.claimVersion) !== String(claim.claimVersion)
        || Number(delivery.leaseValid) !== 1
    ) {
        throw new Error('DELIVERY_LEASE_LOST');
    }

    return { campaign, delivery };
}

export async function findStartedAttempt(connection, deliveryId) {
    return connection.queryOne(`
        SELECT
            CAST(id AS CHAR) AS id,
            attempt_number AS attemptNumber,
            claim_version AS claimVersion,
            submission_started_at AS submissionStartedAt
        FROM newsletter_campaign_delivery_attempts
        WHERE delivery_id = ?
          AND status = 'started'
        ORDER BY attempt_number DESC
        LIMIT 1
        FOR UPDATE
    `, [deliveryId]);
}

export async function allocateAttempt(
    connection,
    claim,
    consent,
) {
    const { campaign, delivery } = await lockClaim(
        connection,
        claim,
    );

    if (campaign.status !== 'sending') {
        throw new Error('CAMPAIGN_NOT_SENDING');
    }

    if (
        consent?.eligible !== true
        || consent?.suppressionChecked !== true
        || typeof consent.consentVersion !== 'string'
        || !consent.consentVersion
        || consent.consentVersion.length > 100
        || typeof consent.policyVersion !== 'string'
        || !consent.policyVersion
        || consent.policyVersion.length > 100
    ) {
        throw new Error('CONSENT_VERIFICATION_REQUIRED');
    }

    if (await findStartedAttempt(connection, delivery.id)) {
        throw new Error('UNFINISHED_DELIVERY_ATTEMPT');
    }

    const attemptNumber = Number(delivery.attemptCount) + 1;

    if (
        !Number.isInteger(attemptNumber)
        || attemptNumber < 1
        || attemptNumber > Number(delivery.maxAttempts)
        || attemptNumber > 20
    ) {
        throw new Error('DELIVERY_ATTEMPTS_EXHAUSTED');
    }

    const attemptKey = randomUUID();

    const result = await connection.execute(`
        INSERT INTO newsletter_campaign_delivery_attempts (
            delivery_id,
            attempt_number,
            attempt_key,
            claim_version,
            provider,
            provider_idempotency_key,
            status,
            consent_checked_at,
            consent_version,
            eligibility_policy_version
        ) VALUES (
            ?, ?, ?, ?, 'resend', ?, 'started',
            UTC_TIMESTAMP(6), ?, ?
        )
    `, [
        delivery.id,
        attemptNumber,
        attemptKey,
        delivery.claimVersion,
        delivery.idempotencyKey,
        consent.consentVersion,
        consent.policyVersion,
    ]);

    const update = await connection.execute(`
        UPDATE newsletter_campaign_deliveries
        SET attempt_count = ?,
            provider = 'resend',
            last_attempt_at = UTC_TIMESTAMP(6),
            last_consent_checked_at = UTC_TIMESTAMP(6)
        WHERE id = ?
          AND status = 'processing'
          AND lease_token = ?
          AND claim_version = ?
    `, [
        attemptNumber,
        delivery.id,
        claim.leaseToken,
        claim.claimVersion,
    ]);

    if (update.affectedRows !== 1) {
        throw new Error('DELIVERY_ATTEMPT_CONFLICT');
    }

    return {
        id: String(result.insertId),
        attemptNumber,
        attemptKey,
        idempotencyKey: delivery.idempotencyKey,
    };
}

export async function recordSubmissionIntent(
    connection,
    claim,
    attemptId,
) {
    const { campaign } = await lockClaim(connection, claim);

    if (campaign.status !== 'sending') {
        throw new Error('CAMPAIGN_NOT_SENDING');
    }

    const result = await connection.execute(`
        UPDATE newsletter_campaign_delivery_attempts
        SET submission_started_at = UTC_TIMESTAMP(6)
        WHERE id = ?
          AND delivery_id = ?
          AND claim_version = ?
          AND status = 'started'
          AND submission_started_at IS NULL
    `, [
        attemptId,
        claim.deliveryId,
        claim.claimVersion,
    ]);

    if (result.affectedRows !== 1) {
        throw new Error('SUBMISSION_INTENT_CONFLICT');
    }
}

export async function finalizeAttempt(
    connection,
    claim,
    attemptId,
    outcome,
) {
    const { campaign, delivery } = await lockClaim(
        connection,
        claim,
    );

    const allowed = [
        'accepted',
        'retryable_failure',
        'permanent_failure',
        'uncertain',
        'aborted',
    ];

    if (!allowed.includes(outcome.status)) {
        throw new Error('INVALID_DELIVERY_OUTCOME');
    }

    const attempt = await findStartedAttempt(
        connection,
        delivery.id,
    );

    if (
        !attempt
        || attempt.id !== String(attemptId)
        || String(attempt.claimVersion) !== String(claim.claimVersion)
    ) {
        throw new Error('DELIVERY_ATTEMPT_CONFLICT');
    }

    if (
        ['accepted', 'uncertain'].includes(outcome.status)
        && !attempt.submissionStartedAt
    ) {
        throw new Error('SUBMISSION_INTENT_REQUIRED');
    }

    if (
        outcome.status === 'aborted'
        && attempt.submissionStartedAt
    ) {
        throw new Error('SUBMITTED_ATTEMPT_CANNOT_BE_ABORTED');
    }

    const code = outcome.status === 'accepted'
        ? null
        : String(outcome.code ?? 'DELIVERY_FAILED');

    if (code !== null && !/^[A-Z0-9_]{1,64}$/u.test(code)) {
        throw new Error('INVALID_FAILURE_CODE');
    }

    const result = await connection.execute(`
        UPDATE newsletter_campaign_delivery_attempts
        SET status = ?,
            finished_at = UTC_TIMESTAMP(6),
            provider_message_id = ?,
            provider_http_status = ?,
            failure_code = ?
        WHERE id = ?
          AND status = 'started'
          AND claim_version = ?
    `, [
        outcome.status,
        outcome.providerMessageId ?? null,
        outcome.httpStatus ?? null,
        code,
        attemptId,
        claim.claimVersion,
    ]);

    if (result.affectedRows !== 1) {
        throw new Error('ATTEMPT_FINALIZATION_CONFLICT');
    }

    let status = 'failed';

    if (outcome.status === 'accepted') {
        status = 'accepted';
    } else if (outcome.status === 'uncertain') {
        status = 'uncertain';
    } else if (campaign.status === 'cancelled') {
        status = 'cancelled';
    } else if (
        ['retryable_failure', 'aborted'].includes(outcome.status)
        && Number(delivery.attemptCount) < Number(delivery.maxAttempts)
    ) {
        status = 'retry_wait';
    }

    const retrySeconds = Math.min(
        3600,
        30 * (2 ** Math.min(Number(delivery.attemptCount), 7)),
    ) + Math.floor(Math.random() * 30);

    const update = await connection.execute(`
        UPDATE newsletter_campaign_deliveries
        SET status = ?,
            provider_message_id = ?,
            lease_owner = NULL,
            lease_token = NULL,
            claimed_at = NULL,
            lease_expires_at = NULL,
            next_attempt_at = CASE
                WHEN ? = 'retry_wait'
                THEN TIMESTAMPADD(SECOND, ?, UTC_TIMESTAMP(6))
                ELSE NULL
            END,
            accepted_at = CASE
                WHEN ? = 'accepted' THEN UTC_TIMESTAMP(6)
                ELSE NULL
            END,
            uncertain_at = CASE
                WHEN ? = 'uncertain' THEN UTC_TIMESTAMP(6)
                ELSE NULL
            END,
            failed_at = CASE
                WHEN ? = 'failed' THEN UTC_TIMESTAMP(6)
                ELSE NULL
            END,
            cancelled_at = CASE
                WHEN ? = 'cancelled' THEN UTC_TIMESTAMP(6)
                ELSE NULL
            END,
            failure_code = CASE
                WHEN ? IN ('failed', 'uncertain', 'retry_wait')
                THEN ?
                ELSE NULL
            END
        WHERE id = ?
          AND status = 'processing'
          AND lease_token = ?
          AND claim_version = ?
    `, [
        status,
        outcome.providerMessageId ?? null,
        status,
        retrySeconds,
        status,
        status,
        status,
        status,
        status,
        code,
        delivery.id,
        claim.leaseToken,
        claim.claimVersion,
    ]);

    if (update.affectedRows !== 1) {
        throw new Error('DELIVERY_FINALIZATION_CONFLICT');
    }

    return {
        deliveryId: delivery.id,
        attemptId: String(attemptId),
        status,
    };
}
