import { withTransaction } from '../../../config/database.js';

import {
    verifyWebhookSignature,
    hashWebhookPayload,
} from './webhooks.security.js';

import {
    normalizeProviderEvent,
} from './webhooks.validation.js';

import {
    persistWebhookEvent,
} from './webhooks.repository.js';

// Public webhook activation requires raw-body middleware,
// verified provider contracts and applied migrations.
export const WEBHOOK_INGESTION_ENABLED = false;

export async function ingestProviderWebhook({
    rawBody,
    eventId,
    timestamp,
    signature,
    secret,
}) {
    if (!WEBHOOK_INGESTION_ENABLED) {
        throw new Error('WEBHOOK_INGESTION_DISABLED');
    }

    const verified = verifyWebhookSignature({
        rawBody,
        eventId,
        timestamp,
        signature,
        secret,
    });

    if (!verified) {
        throw new Error('INVALID_WEBHOOK_SIGNATURE');
    }

    const normalized = normalizeProviderEvent(rawBody);

    const stored = await withTransaction(connection =>
        persistWebhookEvent(connection, {
            ...normalized,
            providerEventId: eventId,
            payloadHash: hashWebhookPayload(rawBody),
        }),
    );

    return {
        accepted: true,
        eventId: stored.id,
        status: stored.status,
    };
}
