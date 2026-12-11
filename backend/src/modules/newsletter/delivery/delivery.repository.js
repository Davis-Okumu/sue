import {
    queryOne,
    queryMany,
} from '../../../config/database.js';

import {
    isUnsignedId,
} from '../shared/newsletter.security.js';

function requireId(value) {
    if (!isUnsignedId(value)) {
        throw new TypeError('Invalid delivery identifier.');
    }

    return value;
}

export async function findDelivery(deliveryId) {
    return queryOne(
        `
        SELECT
            CAST(d.id AS CHAR) AS id,
            CAST(d.campaign_id AS CHAR) AS campaignId,
            CAST(d.recipient_id AS CHAR) AS recipientId,
            d.delivery_key AS deliveryKey,
            d.idempotency_key AS idempotencyKey,
            d.status,
            d.provider,
            d.provider_message_id AS providerMessageId,
            d.attempt_count AS attemptCount,
            d.max_attempts AS maxAttempts,
            CAST(d.claim_version AS CHAR) AS claimVersion,
            d.next_attempt_at AS nextAttemptAt,
            d.accepted_at AS acceptedAt,
            d.uncertain_at AS uncertainAt,
            d.failure_code AS failureCode
        FROM newsletter_campaign_deliveries d
        WHERE d.id = ?
        LIMIT 1
        `,
        [requireId(deliveryId)],
    );
}

export async function findDeliverySubscriber(deliveryId) {
    return queryOne(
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
        FROM newsletter_campaign_deliveries d
        INNER JOIN newsletter_campaign_recipients r
            ON r.id = d.recipient_id
            AND r.campaign_id = d.campaign_id
        INNER JOIN newsletter_subscribers s
            ON s.id = r.subscriber_id
        WHERE d.id = ?
        LIMIT 1
        `,
        [requireId(deliveryId)],
    );
}

export async function findDeliveryCampaign(deliveryId) {
    return queryOne(
        `
        SELECT
            CAST(c.id AS CHAR) AS id,
            c.status,
            c.campaign_type AS campaignType,
            CAST(s.id AS CHAR) AS snapshotId,
            s.subject,
            s.preview_text AS previewText,
            s.html_content AS html,
            s.text_content AS text,
            s.content_hash AS contentHash,
            s.sender_name AS senderName,
            s.sender_email AS senderEmail,
            s.reply_to_email AS replyToEmail,
            s.eligibility_policy_version AS eligibilityPolicyVersion
        FROM newsletter_campaign_deliveries d
        INNER JOIN newsletter_campaign_recipients r
            ON r.id = d.recipient_id
            AND r.campaign_id = d.campaign_id
        INNER JOIN newsletter_campaigns c
            ON c.id = d.campaign_id
        INNER JOIN newsletter_campaign_snapshots s
            ON s.id = r.snapshot_id
            AND s.campaign_id = c.id
        WHERE d.id = ?
        LIMIT 1
        `,
        [requireId(deliveryId)],
    );
}

export async function listDeliveryAttempts(deliveryId) {
    return queryMany(
        `
        SELECT
            CAST(id AS CHAR) AS id,
            attempt_number AS attemptNumber,
            status,
            provider,
            provider_message_id AS providerMessageId,
            provider_http_status AS providerHttpStatus,
            started_at AS startedAt,
            submission_started_at AS submissionStartedAt,
            finished_at AS finishedAt,
            failure_code AS failureCode
        FROM newsletter_campaign_delivery_attempts
        WHERE delivery_id = ?
        ORDER BY attempt_number ASC
        `,
        [requireId(deliveryId)],
    );
}

export async function findActiveSuppressions({
    subscriberId,
    addressHashes,
}) {
    requireId(subscriberId);

    if (
        !Array.isArray(addressHashes)
        || addressHashes.length === 0
        || addressHashes.length > 20
    ) {
        throw new TypeError(
            'Suppression hash versions are required.',
        );
    }

    const parameters = [subscriberId];

    const predicates = addressHashes.map((entry) => {
        if (
            !Number.isSafeInteger(entry.keyVersion)
            || entry.keyVersion < 1
            || entry.keyVersion > 65535
            || !/^[a-f0-9]{64}$/u.test(entry.hash)
        ) {
            throw new TypeError('Invalid suppression hash.');
        }

        parameters.push(
            entry.keyVersion,
            entry.hash,
        );

        return '(hash_key_version = ? AND address_hash = ?)';
    });

    return queryMany(
        `
        SELECT
            CAST(id AS CHAR) AS id,
            reason,
            source,
            suppressed_at AS suppressedAt
        FROM newsletter_suppressions
        WHERE status = 'active'
          AND (
              subscriber_id = ?
              OR ${predicates.join(' OR ')}
          )
        LIMIT 100
        `,
        parameters,
    );
}

// Delivery claims, submission intent, attempt mutations,
// lease fencing and atomic outcome persistence belong to
// the durable queue implementation.
