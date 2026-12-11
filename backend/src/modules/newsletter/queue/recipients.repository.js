import {
    isUnsignedId,
} from '../shared/newsletter.security.js';

import {
    compileAudience,
} from '../audiences/audiences.repository.js';

import {
    QUEUE_LIMITS,
} from './queue.constants.js';

function requireId(value) {
    if (!isUnsignedId(value)) {
        throw new TypeError('Invalid recipient identifier.');
    }

    return value;
}

export async function listAudienceCandidates(
    connection,
    {
        segment = null,
        cursor = null,
        limit = QUEUE_LIMITS.RECIPIENT_PAGE_SIZE,
    },
) {
    if (
        !Number.isSafeInteger(limit)
        || limit < 1
        || limit > QUEUE_LIMITS.RECIPIENT_PAGE_SIZE
    ) {
        throw new TypeError('Invalid recipient page size.');
    }

    const audience = compileAudience(segment);
    const values = [...audience.values];

    let cursorPredicate = '';

    if (cursor !== null) {
        cursorPredicate = 'AND s.id > ?';
        values.push(requireId(cursor));
    }

    values.push(limit);

    const rows = await connection.execute(
        `
        SELECT
            CAST(s.id AS CHAR) AS id,
            s.email,
            s.name,
            s.status,
            s.subscribed_at,
            s.consent_accepted_at,
            s.privacy_policy_version,
            s.consent_version,
            s.unsubscribe_token_hash
        FROM newsletter_subscribers s
        WHERE (${audience.sql})
          AND s.status = 'subscribed'
          AND s.subscribed_at IS NOT NULL
          AND s.consent_accepted_at IS NOT NULL
          AND s.privacy_policy_version IS NOT NULL
          AND s.consent_version IS NOT NULL
          AND s.unsubscribe_token_hash IS NOT NULL
          ${cursorPredicate}
        ORDER BY s.id ASC
        LIMIT ?
        FOR UPDATE
        `,
        values,
    );

    return rows;
}

export async function insertCampaignRecipient(
    connection,
    recipient,
) {
    const result = await connection.execute(
        `
        INSERT INTO newsletter_campaign_recipients (
            campaign_id,
            snapshot_id,
            subscriber_id,
            recipient_key,
            status,
            selection_source,
            consent_accepted_at,
            privacy_policy_version,
            consent_version,
            eligibility_policy_version,
            eligibility_checked_at,
            exclusion_code,
            excluded_at,
            prepared_at
        ) VALUES (
            ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
            UTC_TIMESTAMP(6),
            ?,
            CASE WHEN ? = 'excluded'
                THEN UTC_TIMESTAMP(6)
                ELSE NULL
            END,
            UTC_TIMESTAMP(6)
        )
        `,
        [
            requireId(recipient.campaignId),
            requireId(recipient.snapshotId),
            requireId(recipient.subscriberId),
            recipient.recipientKey,
            recipient.status,
            recipient.selectionSource,
            recipient.consentAcceptedAt,
            recipient.privacyPolicyVersion,
            recipient.consentVersion,
            recipient.eligibilityPolicyVersion,
            recipient.exclusionCode,
            recipient.status,
        ],
    );

    if (result.affectedRows !== 1) {
        throw new Error('Recipient insertion failed.');
    }

    const rows = await connection.execute(
        `
        SELECT CAST(id AS CHAR) AS id
        FROM newsletter_campaign_recipients
        WHERE campaign_id = ?
          AND subscriber_id = ?
          AND recipient_key = ?
        LIMIT 1
        `,
        [
            recipient.campaignId,
            recipient.subscriberId,
            recipient.recipientKey,
        ],
    );

    if (!rows[0]?.id) {
        throw new Error('Recipient identifier unavailable.');
    }

    return rows[0].id;
}

export async function insertPendingDelivery(
    connection,
    delivery,
) {
    const result = await connection.execute(
        `
        INSERT INTO newsletter_campaign_deliveries (
            campaign_id,
            recipient_id,
            delivery_key,
            idempotency_key,
            status,
            attempt_count,
            max_attempts,
            claim_version
        ) VALUES (
            ?, ?, ?, ?, 'pending', 0, ?, 0
        )
        `,
        [
            requireId(delivery.campaignId),
            requireId(delivery.recipientId),
            delivery.deliveryKey,
            delivery.idempotencyKey,
            delivery.maxAttempts,
        ],
    );

    if (result.affectedRows !== 1) {
        throw new Error('Delivery insertion failed.');
    }
}

export async function countPreparedRecipients(
    connection,
    campaignId,
) {
    const rows = await connection.execute(
        `
        SELECT
            COUNT(*) AS total,
            COALESCE(SUM(status = 'eligible'), 0) AS eligible,
            COALESCE(SUM(status = 'excluded'), 0) AS excluded
        FROM newsletter_campaign_recipients
        WHERE campaign_id = ?
        `,
        [requireId(campaignId)],
    );

    return {
        total: Number(rows[0]?.total ?? 0),
        eligible: Number(rows[0]?.eligible ?? 0),
        excluded: Number(rows[0]?.excluded ?? 0),
    };
}
