const EVENT_TYPES = Object.freeze({
    'email.sent': 'accepted',
    'email.delivered': 'delivered',
    'email.delivery_delayed': 'delivery_delayed',
    'email.bounced': 'bounced',
    'email.complained': 'complained',
    'email.opened': 'opened',
    'email.clicked': 'clicked',
    'email.failed': 'failed',
});

export function normalizeProviderEvent(rawBody) {
    if (!Buffer.isBuffer(rawBody)) {
        throw new TypeError('Raw webhook body required.');
    }

    const payload = JSON.parse(rawBody.toString('utf8'));

    if (
        !payload
        || typeof payload !== 'object'
        || typeof payload.type !== 'string'
        || payload.type.length > 100
    ) {
        throw new Error('INVALID_PROVIDER_EVENT');
    }

    const eventType = EVENT_TYPES[payload.type] ?? null;

    if (!eventType) {
        return {
            supported: false,
            providerEventType: payload.type,
        };
    }

    const providerMessageId = payload.data?.email_id;

    if (
        typeof providerMessageId !== 'string'
        || !providerMessageId
        || providerMessageId.length > 255
    ) {
        throw new Error('INVALID_PROVIDER_MESSAGE_ID');
    }

    const occurred = new Date(payload.created_at);

    if (!Number.isFinite(occurred.getTime())) {
        throw new Error('INVALID_PROVIDER_EVENT_TIMESTAMP');
    }

    let bounceType = null;

    if (eventType === 'bounced') {
        const classification = String(
            payload.data?.bounce?.type ?? '',
        ).toLowerCase();

        bounceType = ['hard', 'permanent'].includes(classification)
            ? 'hard'
            : ['soft', 'transient'].includes(classification)
                ? 'soft'
                : 'unknown';
    }

    return {
        supported: true,
        providerEventType: payload.type,
        eventType,
        providerMessageId,
        bounceType,
        occurredAt: occurred.toISOString()
            .slice(0, 23)
            .replace('T', ' '),
    };
}
