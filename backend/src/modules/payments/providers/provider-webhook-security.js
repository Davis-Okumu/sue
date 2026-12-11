import { createHmac, timingSafeEqual } from 'node:crypto';

function matches(expected, candidate) {
    return typeof candidate === 'string' && /^[a-f0-9]{128}$/.test(candidate)
        && timingSafeEqual(expected, Buffer.from(candidate, 'hex'));
}

export function verifyPaystackWebhook({ rawBody, signature, legacySignature, signingSecret, testSecret,
    now = Math.floor(Date.now() / 1000) }) {
    if (!Buffer.isBuffer(rawBody) || rawBody.length > 262144) return false;
    if (signature !== undefined) {
        if (typeof signature !== 'string' || signature.length > 4096
            || typeof signingSecret !== 'string' || !signingSecret.startsWith('whsec_')) return false;
        const parts = signature.split(',').map(part => part.trim());
        const times = parts.filter(part => part.startsWith('t='));
        if (times.length !== 1) return false;
        const time = times[0].slice(2);
        if (!/^\d{1,12}$/.test(time) || Math.abs(now - Number(time)) > 300) return false;
        const mac = createHmac('sha512', signingSecret).update(time + '.').update(rawBody).digest();
        return parts.some(part => {
            const match = /^v1=whk_[A-Za-z0-9]+:([a-f0-9]{128})$/.exec(part);
            return match !== null && matches(mac, match[1]);
        });
    }
    // No downgrade if signing-secret mode is configured.
    if (signingSecret || typeof testSecret !== 'string' || !testSecret.startsWith('sk_test_')) return false;
    return matches(createHmac('sha512', testSecret).update(rawBody).digest(), legacySignature);
}

export function readMpesaCallbackHint(body) {
    const callback = body?.Body?.stkCallback;
    if (typeof callback?.CheckoutRequestID !== 'string'
        || !/^[A-Za-z0-9._=-]{1,191}$/.test(callback.CheckoutRequestID)) return null;
    return { providerReference: callback.CheckoutRequestID, verificationRequired: true };
}
