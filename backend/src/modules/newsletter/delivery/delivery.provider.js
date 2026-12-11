import {
    createHash,
} from 'node:crypto';

import {
    DELIVERY_CODES,
    DELIVERY_LIMITS,
    DELIVERY_OUTCOMES,
    DELIVERY_PROVIDER,
} from './delivery.constants.js';

const EMAIL_PATTERN =
    /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/u;

export function createDeliveryOutcome({
    outcome,
    code,
    providerMessageId = null,
    httpStatus = null,
}) {
    if (
        !Object.values(DELIVERY_OUTCOMES)
            .includes(outcome)
    ) {
        throw new TypeError('Invalid delivery outcome.');
    }

    if (
        typeof code !== 'string'
        || !/^[A-Z0-9_]{1,64}$/u.test(code)
    ) {
        throw new TypeError('Invalid delivery outcome code.');
    }

    if (
        outcome === DELIVERY_OUTCOMES.ACCEPTED
        && (
            typeof providerMessageId !== 'string'
            || !providerMessageId.trim()
            || providerMessageId.length > 255
        )
    ) {
        throw new TypeError(
            'Provider acceptance requires a message identifier.',
        );
    }

    return Object.freeze({
        provider: DELIVERY_PROVIDER,
        outcome,
        code,
        accepted: outcome === DELIVERY_OUTCOMES.ACCEPTED,
        retryable: outcome === DELIVERY_OUTCOMES.RETRYABLE,
        deliveryUnknown: outcome === DELIVERY_OUTCOMES.UNCERTAIN,
        providerMessageId:
            outcome === DELIVERY_OUTCOMES.ACCEPTED
                ? providerMessageId
                : null,
        httpStatus,
        inboxDeliveryVerified: false,
    });
}

export function createProviderIdempotencyKey(deliveryKey) {
    if (
        typeof deliveryKey !== 'string'
        || !/^[a-f0-9]{64}$/u.test(deliveryKey)
    ) {
        throw new TypeError(
            'A persisted delivery idempotency key is required.',
        );
    }

    return createHash('sha256')
        .update(`sue-newsletter-v1:${deliveryKey}`)
        .digest('hex');
}

export function classifyProviderHttpFailure(status) {
    if (status === 429) {
        return createDeliveryOutcome({
            outcome: DELIVERY_OUTCOMES.RETRYABLE,
            code: DELIVERY_CODES.PROVIDER_RATE_LIMITED,
            httpStatus: status,
        });
    }

    if (status === 401 || status === 403) {
        return createDeliveryOutcome({
            outcome: DELIVERY_OUTCOMES.PERMANENT,
            code: DELIVERY_CODES.PROVIDER_AUTHORIZATION,
            httpStatus: status,
        });
    }

    if ([400, 404, 413, 422].includes(status)) {
        return createDeliveryOutcome({
            outcome: DELIVERY_OUTCOMES.PERMANENT,
            code: DELIVERY_CODES.PROVIDER_REJECTED,
            httpStatus: status,
        });
    }

    // Ambiguous responses must be reconciled rather than
    // automatically retried.
    return createDeliveryOutcome({
        outcome: DELIVERY_OUTCOMES.UNCERTAIN,
        code: DELIVERY_CODES.PROVIDER_UNCERTAIN,
        httpStatus: Number.isInteger(status) ? status : null,
    });
}

export function validateCampaignProviderMessage(message) {
    if (!message || typeof message !== 'object') {
        throw new TypeError('Campaign message required.');
    }

    for (const email of [
        message.to,
        message.senderEmail,
        ...(message.replyToEmail
            ? [message.replyToEmail]
            : []),
    ]) {
        if (
            typeof email !== 'string'
            || email.length > DELIVERY_LIMITS.MAX_EMAIL_LENGTH
            || !EMAIL_PATTERN.test(email)
        ) {
            throw new TypeError('Invalid email address.');
        }
    }

    if (
        typeof message.senderName !== 'string'
        || !message.senderName.trim()
        || message.senderName.length > 150
        || /[\r\n<>]/u.test(message.senderName)
    ) {
        throw new TypeError('Invalid sender name.');
    }

    if (
        typeof message.subject !== 'string'
        || !message.subject.trim()
        || message.subject.length > DELIVERY_LIMITS.MAX_SUBJECT_LENGTH
        || /[\r\n]/u.test(message.subject)
    ) {
        throw new TypeError('Invalid email subject.');
    }

    for (const body of [message.html, message.text]) {
        if (
            typeof body !== 'string'
            || !body.trim()
            || Buffer.byteLength(body, 'utf8')
                > DELIVERY_LIMITS.MAX_BODY_BYTES
        ) {
            throw new TypeError('Invalid email body.');
        }
    }

    const unsubscribe = new URL(message.unsubscribeUrl);

    if (
        unsubscribe.protocol !== 'https:'
        || unsubscribe.username
        || unsubscribe.password
        || !message.text.includes(unsubscribe.href)
    ) {
        throw new TypeError('Invalid unsubscribe information.');
    }

    return true;
}

// No network request is performed in this implementation.
// Submission must be connected to durable attempt persistence.
export async function submitCampaignMessage() {
    return createDeliveryOutcome({
        outcome: DELIVERY_OUTCOMES.ABORTED,
        code: DELIVERY_CODES.QUEUE_REQUIRED,
    });
}
