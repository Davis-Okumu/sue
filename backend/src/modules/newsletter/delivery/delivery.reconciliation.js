import {
    withTransaction,
} from '../../../config/database.js';

import {
    findStartedAttempt,
} from './delivery-attempts.repository.js';

async function recoverCampaignLeases(connection, campaignId, limit) {
    const campaign = await connection.queryOne(`
        SELECT status
        FROM newsletter_campaigns
        WHERE id = ?
        FOR UPDATE
    `, [campaignId]);

    if (!campaign) return [];

    const deliveries = await connection.queryMany(`
        SELECT
            CAST(id AS CHAR) AS id,
            claim_version AS claimVersion,
            attempt_count AS attemptCount,
            max_attempts AS maxAttempts
        FROM newsletter_campaign_deliveries
        WHERE campaign_id = ?
          AND status = 'processing'
          AND lease_expires_at <= UTC_TIMESTAMP(6)
        ORDER BY lease_expires_at, id
        LIMIT ?
        FOR UPDATE SKIP LOCKED
    `, [campaignId, limit]);

    const recovered = [];

    for (const delivery of deliveries) {
        const attempt = await findStartedAttempt(
            connection,
            delivery.id,
        );

        const submitted = Boolean(attempt?.submissionStartedAt);

        if (attempt) {
            const attemptStatus = submitted ? 'uncertain' : 'aborted';

            const attemptUpdate = await connection.execute(`
                UPDATE newsletter_campaign_delivery_attempts
                SET status = ?,
                    finished_at = UTC_TIMESTAMP(6),
                    failure_code = ?
                WHERE id = ?
                  AND status = 'started'
            `, [
                attemptStatus,
                submitted
                    ? 'EXPIRED_LEASE_SUBMISSION_UNCONFIRMED'
                    : 'EXPIRED_LEASE_BEFORE_SUBMISSION',
                attempt.id,
            ]);

            if (attemptUpdate.affectedRows !== 1) {
                throw new Error('ATTEMPT_RECOVERY_CONFLICT');
            }
        }

        let status;

        if (submitted) {
            status = 'uncertain';
        } else if (campaign.status === 'cancelled') {
            status = 'cancelled';
        } else if (
            campaign.status === 'sending'
            && Number(delivery.attemptCount) < Number(delivery.maxAttempts)
        ) {
            status = 'retry_wait';
        } else {
            status = 'failed';
        }

        const result = await connection.execute(`
            UPDATE newsletter_campaign_deliveries
            SET status = ?,
                lease_owner = NULL,
                lease_token = NULL,
                claimed_at = NULL,
                lease_expires_at = NULL,
                next_attempt_at = CASE
                    WHEN ? = 'retry_wait'
                    THEN TIMESTAMPADD(SECOND, 60, UTC_TIMESTAMP(6))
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
                    THEN 'EXPIRED_DELIVERY_LEASE'
                    ELSE NULL
                END
            WHERE id = ?
              AND status = 'processing'
              AND claim_version = ?
              AND lease_expires_at <= UTC_TIMESTAMP(6)
        `, [
            status,
            status,
            status,
            status,
            status,
            status,
            delivery.id,
            delivery.claimVersion,
        ]);

        if (result.affectedRows !== 1) {
            throw new Error('DELIVERY_RECOVERY_CONFLICT');
        }

        recovered.push({
            deliveryId: delivery.id,
            status,
        });
    }

    return recovered;
}

export async function recoverExpiredDeliveryLeases(
    campaignId,
    limit = 100,
) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw new TypeError('Invalid recovery batch size.');
    }

    return withTransaction(connection =>
        recoverCampaignLeases(
            connection,
            campaignId,
            limit,
        ),
    );
}

export async function listUncertainDeliveries(
    campaignId,
    limit = 100,
) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw new TypeError('Invalid reconciliation batch size.');
    }

    return withTransaction(connection =>
        connection.queryMany(`
            SELECT
                CAST(id AS CHAR) AS id,
                delivery_key AS deliveryKey,
                provider,
                provider_message_id AS providerMessageId,
                attempt_count AS attemptCount,
                uncertain_at AS uncertainAt,
                failure_code AS failureCode
            FROM newsletter_campaign_deliveries
            WHERE campaign_id = ?
              AND status = 'uncertain'
            ORDER BY uncertain_at, id
            LIMIT ?
        `, [campaignId, limit]),
    );
}
