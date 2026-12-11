/* =========================================================
   SUE - Shared Email Delivery Service

   File:
   src/services/email/email.service.js
========================================================= */

import {
    createResendEmailProvider,
} from './providers/resend.provider.js';


/* =========================================================
   1. SUPPORTED PROVIDERS
========================================================= */

export const EMAIL_PROVIDERS =
    Object.freeze({
        RESEND: 'resend',
    });


/* =========================================================
   2. EMAIL MESSAGE TYPES
========================================================= */

export const EMAIL_MESSAGE_TYPES =
    Object.freeze({
        NEWSLETTER_CONFIRMATION:
            'newsletter_confirmation',

        NEWSLETTER_WELCOME:
            'newsletter_welcome',

        CUSTOMER_EMAIL_VERIFICATION:
            'customer_email_verification',

        PASSWORD_RESET:
            'password_reset',

        ORDER_CONFIRMATION:
            'order_confirmation',

        PAYMENT_CONFIRMATION:
            'payment_confirmation',

        SHIPPING_UPDATE:
            'shipping_update',

        CONTACT_ACKNOWLEDGEMENT:
            'contact_acknowledgement',

        SUPPORT_NOTIFICATION:
            'support_notification',

        ADMIN_NOTIFICATION:
            'admin_notification',
    });


/* =========================================================
   3. SERVICE LIMITS
========================================================= */

export const EMAIL_SERVICE_LIMITS =
    Object.freeze({
        MAX_EMAIL_LENGTH: 254,

        MAX_SUBJECT_LENGTH: 998,

        MAX_BODY_BYTES: 1048576,

        MAX_IDEMPOTENCY_KEY_LENGTH: 128,
    });


/* =========================================================
   4. SERVICE ERROR CODES
========================================================= */

export const EMAIL_ERROR_CODES =
    Object.freeze({
        DISABLED:
            'EMAIL_SERVICE_DISABLED',

        UNAVAILABLE:
            'EMAIL_SERVICE_UNAVAILABLE',

        INVALID_MESSAGE:
            'EMAIL_INVALID_MESSAGE',

        DELIVERY_FAILED:
            'EMAIL_DELIVERY_FAILED',

        INVALID_PROVIDER_RESPONSE:
            'EMAIL_INVALID_PROVIDER_RESPONSE',
    });


/* =========================================================
   5. PRIVATE SERVICE STATE
========================================================= */

let serviceState = Object.freeze({
    configured: false,

    enabled: false,

    providerName: null,

    provider: null,
});


/* =========================================================
   6. VALIDATION HELPERS
========================================================= */

export function isValidEmailAddress(value) {
    return (
        typeof value === 'string'
        && value.length > 0
        && value.length <=
            EMAIL_SERVICE_LIMITS.MAX_EMAIL_LENGTH
        && !/[\r\n]/u.test(value)
        && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/u
            .test(value)
    );
}


function normalizeEmailAddress(value) {
    const email =
        typeof value === 'string'
            ? value.trim()
            : '';

    if (!isValidEmailAddress(email)) {
        throw new TypeError(
            'Invalid email address.',
        );
    }

    return email;
}


function normalizeMessageType(value) {
    if (
        !Object.values(
            EMAIL_MESSAGE_TYPES,
        ).includes(value)
    ) {
        throw new TypeError(
            'Unsupported email message type.',
        );
    }

    return value;
}


function normalizeSubject(value) {
    if (
        typeof value !== 'string'
        || value.trim().length === 0
        || value.length >
            EMAIL_SERVICE_LIMITS.MAX_SUBJECT_LENGTH
        || /[\r\n]/u.test(value)
    ) {
        throw new TypeError(
            'Invalid email subject.',
        );
    }

    return value.trim();
}


function normalizeBody(value) {
    if (
        value === undefined
        || value === null
    ) {
        return undefined;
    }

    if (
        typeof value !== 'string'
        || Buffer.byteLength(value, 'utf8') >
            EMAIL_SERVICE_LIMITS.MAX_BODY_BYTES
    ) {
        throw new TypeError(
            'Invalid email body.',
        );
    }

    return value.trim().length > 0
        ? value
        : undefined;
}


function normalizeIdempotencyKey(value) {
    if (
        value === undefined
        || value === null
    ) {
        return undefined;
    }

    if (
        typeof value !== 'string'
        || value.length === 0
        || value.length >
            EMAIL_SERVICE_LIMITS
                .MAX_IDEMPOTENCY_KEY_LENGTH
        || !/^[a-zA-Z0-9._:/-]+$/u.test(value)
    ) {
        throw new TypeError(
            'Invalid email idempotency key.',
        );
    }

    return value;
}


/* =========================================================
   7. MESSAGE NORMALIZATION
========================================================= */

export function normalizeEmailMessage(input) {
    if (
        !input
        || typeof input !== 'object'
        || Array.isArray(input)
    ) {
        throw new TypeError(
            'Invalid email message.',
        );
    }

    const type =
        normalizeMessageType(input.type);

    const to =
        normalizeEmailAddress(input.to);

    const subject =
        normalizeSubject(input.subject);

    const text =
        normalizeBody(input.text);

    const html =
        normalizeBody(input.html);

    if (!text && !html) {
        throw new TypeError(
            'Email content is required.',
        );
    }

    const replyTo =
        input.replyTo
            ? normalizeEmailAddress(
                input.replyTo,
            )
            : undefined;

    const idempotencyKey =
        normalizeIdempotencyKey(
            input.idempotencyKey,
        );

    return Object.freeze({
        type,

        to,

        subject,

        text,

        html,

        replyTo,

        idempotencyKey,
    });
}


/* =========================================================
   8. SAFE FAILURE RESULT
========================================================= */

function createFailure(
    code,
    options = {},
) {
    return Object.freeze({
        accepted: false,

        provider:
            options.provider ?? null,

        code,

        retryable:
            options.retryable === true,

        deliveryUnknown:
            options.deliveryUnknown === true,

        providerMessageId: null,
    });
}


/* =========================================================
   9. PROVIDER REGISTRY
========================================================= */

function createEmailProvider(
    providerName,
    options,
) {
    switch (providerName) {
        case EMAIL_PROVIDERS.RESEND:
            return createResendEmailProvider(
                options,
            );

        default:
            throw new TypeError(
                'Unsupported email provider.',
            );
    }
}


/* =========================================================
   10. CONFIGURE EMAIL SERVICE

   Called by trusted application startup code only.

   Never accept provider credentials from HTTP requests.
========================================================= */

export function configureEmailService(
    options = {},
) {
    if (
        !options
        || typeof options !== 'object'
        || Array.isArray(options)
    ) {
        throw new TypeError(
            'Invalid email service configuration.',
        );
    }

    const enabled =
        options.enabled === true;

    if (!enabled) {
        serviceState = Object.freeze({
            configured: true,

            enabled: false,

            providerName: null,

            provider: null,
        });

        return getEmailServiceStatus();
    }

    const providerName =
        options.provider ??
        EMAIL_PROVIDERS.RESEND;

    const provider =
        createEmailProvider(
            providerName,
            options.providerOptions ?? {},
        );

    serviceState = Object.freeze({
        configured: true,

        enabled: true,

        providerName,

        provider,
    });

    return getEmailServiceStatus();
}


/* =========================================================
   11. SERVICE AVAILABILITY
========================================================= */

export function getEmailServiceAvailability() {
    if (serviceState.enabled !== true) {
        return {
            available: false,

            code: EMAIL_ERROR_CODES.DISABLED,
        };
    }

    if (
        !serviceState.provider
        || typeof serviceState.provider.send
            !== 'function'
    ) {
        return {
            available: false,

            code: EMAIL_ERROR_CODES.UNAVAILABLE,
        };
    }

    return {
        available: true,

        code: null,
    };
}


/* =========================================================
   12. SAFE SERVICE STATUS

   Does not expose credentials or recipient information.
========================================================= */

export function getEmailServiceStatus() {
    return {
        configured:
            serviceState.configured,

        enabled:
            serviceState.enabled,

        provider:
            serviceState.providerName,

        ...getEmailServiceAvailability(),
    };
}


/* =========================================================
   13. SEND EMAIL

   No automatic retries are performed.

   An ambiguous timeout must not automatically trigger
   another delivery without an idempotency strategy.
========================================================= */

export async function sendEmail(input) {
    const availability =
        getEmailServiceAvailability();

    if (!availability.available) {
        return createFailure(
            availability.code,
        );
    }

    let message;

    try {
        message =
            normalizeEmailMessage(input);
    } catch {
        return createFailure(
            EMAIL_ERROR_CODES.INVALID_MESSAGE,
        );
    }

    const provider =
        serviceState.provider;

    try {
        const result =
            await provider.send(message);

        if (
            !result
            || typeof result.accepted !== 'boolean'
        ) {
            return createFailure(
                EMAIL_ERROR_CODES
                    .INVALID_PROVIDER_RESPONSE,
                {
                    provider: provider.name,

                    deliveryUnknown: true,
                },
            );
        }

        return Object.freeze({
            accepted:
                result.accepted,

            provider:
                provider.name,

            code:
                result.code,

            retryable:
                result.retryable === true,

            deliveryUnknown:
                result.deliveryUnknown === true,

            providerMessageId:
                result.accepted === true
                    ? result.providerMessageId
                    : null,
        });
    } catch {
        return createFailure(
            EMAIL_ERROR_CODES.DELIVERY_FAILED,
            {
                provider: provider.name,

                deliveryUnknown: true,
            },
        );
    }
}


/* =========================================================
   14. NEWSLETTER TRANSPORT ADAPTER

   Matches the existing newsletter bootstrap contract.
========================================================= */

export function createNewsletterEmailTransport() {
    if (
        !getEmailServiceAvailability().available
    ) {
        return null;
    }

    return async function sendNewsletterEmail(
        message,
    ) {
        if (
            ![
                EMAIL_MESSAGE_TYPES
                    .NEWSLETTER_CONFIRMATION,

                EMAIL_MESSAGE_TYPES
                    .NEWSLETTER_WELCOME,
            ].includes(message?.type)
        ) {
            return createFailure(
                EMAIL_ERROR_CODES.INVALID_MESSAGE,
            );
        }

        return sendEmail(message);
    };
}


/* =========================================================
   15. SHUTDOWN
========================================================= */

export function shutdownEmailService() {
    return configureEmailService({
        enabled: false,
    });
}


/* =========================================================
   16. PUBLIC EXPORTS
========================================================= */

export const emailService =
    Object.freeze({
        configureEmailService,

        shutdownEmailService,

        getEmailServiceStatus,

        getEmailServiceAvailability,

        normalizeEmailMessage,

        isValidEmailAddress,

        sendEmail,

        createNewsletterEmailTransport,
    });


export default emailService;
