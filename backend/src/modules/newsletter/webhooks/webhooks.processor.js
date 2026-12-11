import {
    createHash,
} from 'node:crypto';

import {
    withTransaction,
} from '../../../config/database.js';

import {
    findDeliveryByProviderMessage,
    insertCampaignEvent,
} from './webhooks.repository.js';


import {
    lockNewsletterSubscriber,
} from '../shared/newsletter.consent.service.js';

export const WEBHOOK_PROCESSOR_ENABLED = false;

const MAX_ATTEMPTS = 20;

const SUPPORTED_EVENTS = new Set([
    'accepted',
    'delivered',
    'delivery_delayed',
    'bounced',
    'complained',
    'opened',
    'clicked',
    'failed',
]);

function parseNormalizedData(value) {
    const parsed = typeof value === 'string'
        ? JSON.parse(value)
        : value;

    if (
        !parsed
        || typeof parsed !== 'object'
        || Array.isArray(parsed)
        || !SUPPORTED_EVENTS.has(parsed.eventType)
    ) {
        throw new Error('INVALID_NORMALIZED_WEBHOOK');
    }

    if (
        parsed.eventType === 'bounced'
        && !['hard', 'soft', 'unknown'].includes(
            parsed.bounceType,
        )
    ) {
        throw new Error('INVALID_BOUNCE_CLASSIFICATION');
    }

    return parsed;
}

function createEventKey(eventId) {
    return createHash('sha256')
        .update(`sue-resend-event-v1:${eventId}`)
        .digest('hex');
}

async function lockNextWebhook(connection) {
    return connection.queryOne(`
        SELECT
            CAST(id AS CHAR) AS id,
            provider_event_id AS providerEventId,
            provider_message_id AS providerMessageId,
            provider_occurred_at AS occurredAt,
            normalized_data AS normalizedData,
            attempt_count AS attemptCount
        FROM newsletter_webhook_events
        WHERE provider = 'resend'
          AND status IN ('pending', 'unmatched')
          AND signature_verified_at IS NOT NULL
          AND attempt_count < ?
          AND (
              next_attempt_at IS NULL
              OR next_attempt_at <= UTC_TIMESTAMP(6)
          )
        ORDER BY id
        LIMIT 1
        FOR UPDATE SKIP LOCKED
    `, [MAX_ATTEMPTS]);
}

async function finishWebhook(
    connection,
    eventId,
    status,
) {
    if (!['processed', 'ignored'].includes(status)) {
        throw new Error('INVALID_WEBHOOK_FINAL_STATUS');
    }

    await connection.execute(`
        UPDATE newsletter_webhook_events
        SET status = ?,
            processed_at = UTC_TIMESTAMP(6),
            next_attempt_at = NULL,
            lease_token = NULL,
            lease_expires_at = NULL,
            failure_code = NULL,
            attempt_count = attempt_count + 1
        WHERE id = ?
    `, [status, eventId]);
}

async function deferUnmatchedWebhook(
    connection,
    event,
) {
    const attempt = Number(event.attemptCount) + 1;
    const exhausted = attempt >= MAX_ATTEMPTS;

    await connection.execute(`
        UPDATE newsletter_webhook_events
        SET status = ?,
            attempt_count = ?,
            failure_code = 'PROVIDER_MESSAGE_UNMATCHED',
            next_attempt_at = CASE
                WHEN ? = 1 THEN NULL
                ELSE TIMESTAMPADD(
                    MINUTE,
                    ?,
                    UTC_TIMESTAMP(6)
                )
            END
        WHERE id = ?
    `, [
        exhausted ? 'failed' : 'unmatched',
        attempt,
        exhausted ? 1 : 0,
        Math.min(60, attempt * 5),
        event.id,
    ]);

    return {
        processed: false,
        eventId: event.id,
        status: exhausted ? 'failed' : 'unmatched',
    };
}

export async function processNextNewsletterWebhook({
    suppressionKey,
    engagementTrackingEnabled = false,
} = {}) {
    if (!WEBHOOK_PROCESSOR_ENABLED) {
        return {
            processed: false,
            code: 'WEBHOOK_PROCESSOR_DISABLED',
        };
    }

    if (
        !suppressionKey
        || typeof suppressionKey.version !== 'string'
        || !Buffer.isBuffer(suppressionKey.secret)
        || suppressionKey.secret.length < 32
    ) {
        throw new Error('SUPPRESSION_KEY_REQUIRED');
    }

    return withTransaction(async connection => {
        const event = await lockNextWebhook(connection);

        if (!event) {
            return {
                processed: false,
                code: 'NO_PENDING_WEBHOOK',
            };
        }

        const normalized = parseNormalizedData(
            event.normalizedData,
        );

        if (
            ['opened', 'clicked'].includes(
                normalized.eventType,
            )
            && engagementTrackingEnabled !== true
        ) {
            await finishWebhook(
                connection,
                event.id,
                'ignored',
            );

            return {
                processed: true,
                eventId: event.id,
                status: 'ignored',
            };
        }

        const delivery = await findDeliveryByProviderMessage(
            connection,
            event.providerMessageId,
        );

        if (!delivery) {
            return deferUnmatchedWebhook(
                connection,
                event,
            );
        }

        const subscriber = await lockNewsletterSubscriber(
            connection,
            delivery.subscriberId,
        );

        if (!subscriber) {
            throw new Error('WEBHOOK_SUBSCRIBER_NOT_FOUND');
        }

        await insertCampaignEvent(connection, {
            deliveryId: delivery.id,
            webhookEventId: event.id,
            eventKey: createEventKey(
                event.providerEventId,
            ),
            eventType: normalized.eventType,
            bounceType: normalized.bounceType ?? null,
            occurredAt: event.occurredAt,
        });

        const reason =
            normalized.eventType === 'complained'
                ? 'complaint'
                : normalized.eventType === 'bounced'
                    && normalized.bounceType === 'hard'
                    ? 'hard_bounce'
                    : null;

        if (reason) {
            // Subscriber identity remains suppressed even
            // when the subscriber changes their address.
            //
            // Address-level suppression requires a verified
            // original recipient address, not an assumption
            // based on the subscriber's current address.
            //
            // Fail closed until that identity is available.

            throw new Error(
                'ORIGINAL_RECIPIENT_IDENTITY_REQUIRED',
            );
        }

        await finishWebhook(
            connection,
            event.id,
            'processed',
        );

        return {
            processed: true,
            eventId: event.id,
            campaignId: delivery.campaignId,
            status: 'processed',
            eventType: normalized.eventType,
        };
    });
}

export async function processNewsletterWebhookBatch({
    limit = 25,
    suppressionKey,
} = {}) {
    if (
        !Number.isInteger(limit)
        || limit < 1
        || limit > 100
    ) {
        throw new TypeError('Invalid webhook batch size.');
    }

    const results = [];

    for (let index = 0; index < limit; index++) {
        const result = await processNextNewsletterWebhook({
            suppressionKey,
            engagementTrackingEnabled: false,
        });

        if (
            result.code === 'NO_PENDING_WEBHOOK'
            || result.code === 'WEBHOOK_PROCESSOR_DISABLED'
        ) {
            break;
        }

        results.push(result);
    }

    return {
        processed: results.filter(
            result => result.processed,
        ).length,
        deferred: results.filter(
            result => !result.processed,
        ).length,
        results,
    };
}
