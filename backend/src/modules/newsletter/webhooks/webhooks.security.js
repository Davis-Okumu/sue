import {
    createHmac,
    timingSafeEqual,
} from 'node:crypto';

export function hashWebhookPayload(rawBody) {
    if (!Buffer.isBuffer(rawBody)) {
        throw new TypeError('Raw webhook body required.');
    }

    return createHmac('sha256', 'sue-webhook-payload-v1')
        .update(rawBody)
        .digest('hex');
}

export function verifyWebhookSignature({
    rawBody,
    eventId,
    timestamp,
    signature,
    secret,
    toleranceSeconds = 300,
    now = Date.now(),
}) {
    if (
        !Buffer.isBuffer(rawBody)
        || rawBody.length > 1048576
        || typeof eventId !== 'string'
        || !/^[A-Za-z0-9_-]{1,255}$/u.test(eventId)
        || typeof timestamp !== 'string'
        || !/^\d{1,12}$/u.test(timestamp)
        || typeof signature !== 'string'
        || signature.length > 4096
        || typeof secret !== 'string'
        || !secret.startsWith('whsec_')
        || !Number.isInteger(toleranceSeconds)
        || toleranceSeconds < 1
        || toleranceSeconds > 300
    ) {
        return false;
    }

    const seconds = Number(timestamp);

    if (
        !Number.isSafeInteger(seconds)
        || Math.abs(Math.floor(now / 1000) - seconds)
            > toleranceSeconds
    ) {
        return false;
    }

    const encodedKey = secret.slice(6);

    if (!/^[A-Za-z0-9+/]+={0,2}$/u.test(encodedKey)) {
        return false;
    }

    const key = Buffer.from(encodedKey, 'base64');

    if (key.length < 16) return false;

    const expected = createHmac('sha256', key)
        .update(`${eventId}.${timestamp}.`)
        .update(rawBody)
        .digest();

    return signature.split(/\s+/u).some(candidate => {
        const [version, encoded] = candidate.split(',');

        if (
            version !== 'v1'
            || !encoded
            || !/^[A-Za-z0-9+/]+={0,2}$/u.test(encoded)
        ) {
            return false;
        }

        const actual = Buffer.from(encoded, 'base64');

        return actual.length === expected.length
            && timingSafeEqual(actual, expected);
    });
}
