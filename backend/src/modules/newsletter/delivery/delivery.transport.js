import {
    getCampaignDeliveryConfiguration,
} from './delivery.config.js';

import {
    validateCampaignProviderMessage,
} from './delivery.provider.js';

export async function submitPreparedMessage({
    message,
    idempotencyKey,
    authorization,
}) {
    const configuration = getCampaignDeliveryConfiguration();

    if (
        !configuration.enabled
        || authorization?.submissionRecorded !== true
        || authorization?.consentVerified !== true
        || authorization?.leaseVerified !== true
    ) {
        return {
            status: 'aborted',
            code: 'DELIVERY_NOT_AUTHORIZED',
        };
    }

    validateCampaignProviderMessage(message);

    if (!/^[a-f0-9]{64}$/u.test(idempotencyKey)) {
        throw new Error('INVALID_IDEMPOTENCY_KEY');
    }

    const apiKey = process.env.RESEND_API_KEY;

    if (typeof apiKey !== 'string' || !apiKey.trim()) {
        throw new Error('EMAIL_PROVIDER_NOT_CONFIGURED');
    }

    const payload = {
        from: `${message.senderName} <${message.senderEmail}>`,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
        headers: {
            'List-Unsubscribe': `<${message.unsubscribeUrl}>`,
        },
    };

    if (message.replyToEmail) {
        payload.reply_to = message.replyToEmail;
    }

    let response;

    try {
        response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            redirect: 'error',
            headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
                'Idempotency-Key': idempotencyKey,
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(configuration.timeoutMs),
        });
    } catch {
        return {
            status: 'uncertain',
            code: 'PROVIDER_NETWORK_UNCONFIRMED',
        };
    }

    if (response.ok) {
        let body;

        try {
            body = await response.json();
        } catch {
            return {
                status: 'uncertain',
                code: 'PROVIDER_RESPONSE_UNCONFIRMED',
                httpStatus: response.status,
            };
        }

        if (
            typeof body.id !== 'string'
            || !body.id
            || body.id.length > 255
        ) {
            return {
                status: 'uncertain',
                code: 'PROVIDER_MESSAGE_ID_UNAVAILABLE',
                httpStatus: response.status,
            };
        }

        return {
            status: 'accepted',
            providerMessageId: body.id,
            httpStatus: response.status,
        };
    }

    if (response.status === 429) {
        return {
            status: 'retryable_failure',
            code: 'PROVIDER_RATE_LIMITED',
            httpStatus: response.status,
        };
    }

    if ([400, 401, 403, 404, 413, 422].includes(response.status)) {
        return {
            status: 'permanent_failure',
            code: 'PROVIDER_REQUEST_REJECTED',
            httpStatus: response.status,
        };
    }

    return {
        status: 'uncertain',
        code: 'PROVIDER_OUTCOME_UNCONFIRMED',
        httpStatus: response.status,
    };
}
