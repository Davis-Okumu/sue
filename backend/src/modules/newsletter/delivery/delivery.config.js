import {
    CAMPAIGN_DELIVERY_ENABLED,
} from '../shared/newsletter.constants.js';

import {
    DELIVERY_LIMITS,
    DELIVERY_PROVIDER,
} from './delivery.constants.js';

const EMAIL_PATTERN =
    /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/u;

function normalizeEmail(value) {
    const email = String(value ?? '').trim().toLowerCase();

    if (
        email.length > DELIVERY_LIMITS.MAX_EMAIL_LENGTH
        || !EMAIL_PATTERN.test(email)
        || /[\r\n]/u.test(email)
    ) {
        return null;
    }

    return email;
}

function normalizeText(value, maximum) {
    const text = String(value ?? '').trim();

    if (
        !text
        || text.length > maximum
        || /[\r\n<>]/u.test(text)
    ) {
        return null;
    }

    return text;
}

function normalizeOrigin(value) {
    try {
        const url = new URL(String(value ?? ''));

        if (
            url.protocol !== 'https:'
            || url.username
            || url.password
            || url.search
            || url.hash
            || url.pathname !== '/'
        ) {
            return null;
        }

        return url.origin;
    } catch {
        return null;
    }
}

function normalizeTimeout(value) {
    if (value === undefined || value === '') {
        return DELIVERY_LIMITS.DEFAULT_TIMEOUT_MS;
    }

    const timeout = Number(value);

    if (
        !Number.isSafeInteger(timeout)
        || timeout < DELIVERY_LIMITS.MIN_TIMEOUT_MS
        || timeout > DELIVERY_LIMITS.MAX_TIMEOUT_MS
    ) {
        return null;
    }

    return timeout;
}

export function getCampaignDeliveryConfiguration(
    env = process.env,
) {
    const senderName = normalizeText(
        env.NEWSLETTER_CAMPAIGN_SENDER_NAME,
        150,
    );

    const senderEmail = normalizeEmail(
        env.NEWSLETTER_CAMPAIGN_SENDER_EMAIL,
    );

    const replyToEmail = env.NEWSLETTER_CAMPAIGN_REPLY_TO
        ? normalizeEmail(
            env.NEWSLETTER_CAMPAIGN_REPLY_TO,
        )
        : null;

    const publicOrigin = normalizeOrigin(
        env.NEWSLETTER_CAMPAIGN_PUBLIC_ORIGIN,
    );

    const postalAddress = normalizeText(
        env.NEWSLETTER_CAMPAIGN_POSTAL_ADDRESS,
        500,
    );

    const timeoutMs = normalizeTimeout(
        env.NEWSLETTER_CAMPAIGN_TIMEOUT_MS,
    );

    const requestedEnabled =
        env.NEWSLETTER_CAMPAIGN_ENABLED === 'true';

    const reasons = [];

    if (!senderName) {
        reasons.push('SENDER_NAME_REQUIRED');
    }

    if (!senderEmail) {
        reasons.push('SENDER_EMAIL_REQUIRED');
    }

    if (
        env.NEWSLETTER_CAMPAIGN_REPLY_TO
        && !replyToEmail
    ) {
        reasons.push('INVALID_REPLY_TO');
    }

    if (!publicOrigin) {
        reasons.push('HTTPS_PUBLIC_ORIGIN_REQUIRED');
    }

    if (!postalAddress) {
        reasons.push('POSTAL_ADDRESS_REQUIRED');
    }

    if (timeoutMs === null) {
        reasons.push('INVALID_TIMEOUT');
    }

    const configured = reasons.length === 0;

    return Object.freeze({
        provider: DELIVERY_PROVIDER,
        configured,
        requestedEnabled,

        enabled:
            CAMPAIGN_DELIVERY_ENABLED === true
            && requestedEnabled
            && configured,

        senderName,
        senderEmail,
        replyToEmail,
        publicOrigin,
        postalAddress,
        timeoutMs,
        reasons: Object.freeze(reasons),
    });
}

export function getCampaignDeliveryStatus() {
    const config = getCampaignDeliveryConfiguration();

    return {
        provider: config.provider,
        configured: config.configured,
        enabled: config.enabled,
        requestedEnabled: config.requestedEnabled,
        reasons: config.reasons,
        queueIntegrated: false,
        providerSubmissionIntegrated: false,
    };
}
