/* =========================================================
   SUE - Shared Email Infrastructure

   File:
   src/services/email/providers/resend.provider.js
========================================================= */

const RESEND_API_ENDPOINT =
    'https://api.resend.com/emails';


export const RESEND_PROVIDER_LIMITS =
    Object.freeze({
        DEFAULT_TIMEOUT_MS: 15000,

        MIN_TIMEOUT_MS: 1000,

        MAX_TIMEOUT_MS: 60000,

        MAX_EMAIL_LENGTH: 254,

        MAX_SUBJECT_LENGTH: 998,

        MAX_BODY_BYTES: 1048576,
    });


/* =========================================================
   1. CONFIGURATION VALIDATION
========================================================= */

function normalizeApiKey(value) {
    if (
        typeof value !== 'string'
        || value.trim().length === 0
        || /[\r\n]/u.test(value)
    ) {
        throw new TypeError(
            'A valid Resend API key is required.',
        );
    }

    return value.trim();
}


function normalizeSender(value) {
    if (
        typeof value !== 'string'
        || value.trim().length === 0
        || value.length > 320
        || /[\r\n]/u.test(value)
    ) {
        throw new TypeError(
            'A valid email sender is required.',
        );
    }

    const sender = value.trim();

    const match =
        sender.match(/<([^<>]+)>$/u);

    const address =
        match ? match[1] : sender;

    if (
        !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/u
            .test(address)
    ) {
        throw new TypeError(
            'Invalid sender email address.',
        );
    }

    return sender;
}


function normalizeTimeout(value) {
    const timeout =
        value ??
        RESEND_PROVIDER_LIMITS.DEFAULT_TIMEOUT_MS;

    if (
        !Number.isSafeInteger(timeout)
        || timeout <
            RESEND_PROVIDER_LIMITS.MIN_TIMEOUT_MS
        || timeout >
            RESEND_PROVIDER_LIMITS.MAX_TIMEOUT_MS
    ) {
        throw new RangeError(
            'Invalid email provider timeout.',
        );
    }

    return timeout;
}


/* =========================================================
   2. SAFE DELIVERY RESULT
========================================================= */

function createFailure(
    code,
    retryable = false,
    deliveryUnknown = false,
) {
    return Object.freeze({
        accepted: false,

        provider: 'resend',

        code,

        retryable,

        deliveryUnknown,

        providerMessageId: null,
    });
}


/* =========================================================
   3. HTTP FAILURE CLASSIFICATION
========================================================= */

function classifyHttpFailure(status) {
    if (status === 429) {
        return createFailure(
            'EMAIL_RATE_LIMITED',
            true,
        );
    }

    if (
        status === 401
        || status === 403
    ) {
        return createFailure(
            'EMAIL_PROVIDER_AUTHORIZATION_FAILED',
        );
    }

    if (
        status === 400
        || status === 422
    ) {
        return createFailure(
            'EMAIL_PROVIDER_REJECTED_MESSAGE',
        );
    }

    if (status >= 500) {
        return createFailure(
            'EMAIL_PROVIDER_UNAVAILABLE',
            true,
            true,
        );
    }

    return createFailure(
        'EMAIL_PROVIDER_REQUEST_FAILED',
    );
}


/* =========================================================
   4. PROVIDER FACTORY
========================================================= */

export function createResendEmailProvider(
    options = {},
) {
    if (
        !options
        || typeof options !== 'object'
        || Array.isArray(options)
    ) {
        throw new TypeError(
            'Invalid Resend provider configuration.',
        );
    }

    const apiKey =
        normalizeApiKey(options.apiKey);

    const from =
        normalizeSender(options.from);

    const timeoutMs =
        normalizeTimeout(options.timeoutMs);


    /* =====================================================
       5. SEND EMAIL
    ===================================================== */

    async function send(message) {
        const controller =
            new AbortController();

        const timeout =
            setTimeout(
                () => controller.abort(),
                timeoutMs,
            );

        timeout.unref?.();

        try {
            const payload = {
                from,

                to: [message.to],

                subject: message.subject,

                text: message.text,

                html: message.html,
            };

            if (message.replyTo) {
                payload.reply_to =
                    message.replyTo;
            }

            const headers = {
                Authorization:
                    `Bearer ${apiKey}`,

                'Content-Type':
                    'application/json',

                Accept:
                    'application/json',
            };

            if (message.idempotencyKey) {
                headers['Idempotency-Key'] =
                    message.idempotencyKey;
            }

            const response =
                await fetch(
                    RESEND_API_ENDPOINT,
                    {
                        method: 'POST',

                        headers,

                        body:
                            JSON.stringify(payload),

                        signal:
                            controller.signal,

                        redirect: 'error',
                    },
                );

            if (!response.ok) {
                return classifyHttpFailure(
                    response.status,
                );
            }

            const result =
                await response.json();

            if (
                typeof result?.id !== 'string'
                || result.id.length === 0
                || result.id.length > 128
            ) {
                return createFailure(
                    'EMAIL_PROVIDER_INVALID_RESPONSE',
                    false,
                    true,
                );
            }

            return Object.freeze({
                accepted: true,

                provider: 'resend',

                code: 'EMAIL_ACCEPTED',

                retryable: false,

                deliveryUnknown: false,

                providerMessageId:
                    result.id,
            });
        } catch {
            if (controller.signal.aborted) {
                return createFailure(
                    'EMAIL_PROVIDER_TIMEOUT',
                    true,
                    true,
                );
            }

            return createFailure(
                'EMAIL_PROVIDER_CONNECTION_FAILED',
                true,
                true,
            );
        } finally {
            clearTimeout(timeout);
        }
    }


    /* =====================================================
       6. PUBLIC PROVIDER INTERFACE

       Credentials remain private inside the closure.
    ===================================================== */

    return Object.freeze({
        name: 'resend',

        send,
    });
}


export default createResendEmailProvider;
