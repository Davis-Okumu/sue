/* =========================================================
   SUE - Notification Provider Registry
========================================================= */

import {
    sendEmail,

    getEmailServiceAvailability,
} from '../email/email.service.js';

import {
    NOTIFICATION_CHANNELS,

    NOTIFICATION_ERROR_CODES,

    NOTIFICATION_LIMITS,
} from './notification.constants.js';


const CHANNELS =
    NOTIFICATION_CHANNELS;

const CODES =
    NOTIFICATION_ERROR_CODES;

const LIMITS =
    NOTIFICATION_LIMITS;


export class NotificationProviderError extends Error {
    constructor(code) {
        super(
            'Notification provider operation failed.',
        );

        this.name =
            'NotificationProviderError';

        this.code = code;
    }
}


function fail(code) {
    throw new NotificationProviderError(code);
}


/* =========================================================
   RECIPIENT VALIDATION
========================================================= */

export function normalizeNotificationEmail(value) {
    if (typeof value !== 'string') {
        fail(CODES.INVALID_RECIPIENT);
    }

    const email = value.trim();

    if (
        email.length < 3

        || email.length > LIMITS.MAX_EMAIL_LENGTH

        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)

        || /[\u0000-\u001f\u007f]/u.test(email)
    ) {
        fail(CODES.INVALID_RECIPIENT);
    }

    return email;
}


export function normalizeNotificationPhone(value) {
    if (typeof value !== 'string') {
        fail(CODES.INVALID_RECIPIENT);
    }

    const phone = value.trim();

    if (
        !/^\+[1-9][0-9]{7,14}$/u.test(phone)
    ) {
        fail(CODES.INVALID_RECIPIENT);
    }

    return phone;
}


/* =========================================================
   SAFE PROVIDER RESPONSE
========================================================= */

export function normalizeNotificationProviderResult(
    result,
) {
    if (
        !result

        || typeof result !== 'object'

        || typeof result.accepted !== 'boolean'
    ) {
        return {
            accepted: false,

            retryable: false,

            deliveryUnknown: true,

            providerMessageId: null,

            code:
                CODES.PROVIDER_RESPONSE_INVALID,
        };
    }

    const providerMessageId =
        typeof result.providerMessageId === 'string'

        && result.providerMessageId.length <=
            LIMITS.MAX_PROVIDER_REFERENCE_LENGTH

        && !/[\u0000-\u001f\u007f]/u.test(
            result.providerMessageId,
        )

            ? result.providerMessageId

            : null;

    if (result.accepted === true) {
        return {
            accepted: true,

            retryable: false,

            deliveryUnknown: false,

            providerMessageId,

            code: null,
        };
    }

    return {
        accepted: false,

        retryable:
            result.retryable === true,

        deliveryUnknown:
            result.deliveryUnknown !== false,

        providerMessageId: null,

        code:
            result.deliveryUnknown !== false

                ? CODES.DELIVERY_UNKNOWN

                : CODES.DELIVERY_REJECTED,
    };
}


/* =========================================================
   EXISTING EMAIL SERVICE ADAPTER
========================================================= */

export function createEmailNotificationProvider() {
    return Object.freeze({
        channel:
            CHANNELS.EMAIL,

        isAvailable() {
            return (
                getEmailServiceAvailability()
                    ?.available === true
            );
        },

        async send(message) {
            const result = await sendEmail({
                type:
                    message.type,

                to:
                    normalizeNotificationEmail(
                        message.recipient,
                    ),

                subject:
                    message.subject,

                text:
                    message.text,

                html:
                    message.html,

                idempotencyKey:
                    message.idempotencyKey,
            });

            return normalizeNotificationProviderResult(
                result,
            );
        },
    });
}


/* =========================================================
   CONFIGURABLE SMS ADAPTER

   The adapter must return:

   {
       accepted: boolean,
       retryable: boolean,
       deliveryUnknown: boolean,
       providerMessageId: string | null
   }

   An accepted result means the provider accepted
   the request, not that the handset received it.
========================================================= */

export function createSmsNotificationProvider(
    adapter,
) {
    if (
        !adapter

        || typeof adapter.sendSms !== 'function'

        || typeof adapter.isAvailable !== 'function'
    ) {
        fail(CODES.INVALID_PROVIDER);
    }

    return Object.freeze({
        channel:
            CHANNELS.SMS,

        isAvailable() {
            return (
                adapter.isAvailable() === true
            );
        },

        async send(message, { signal } = {}) {
            const result = await adapter.sendSms({
                to:
                    normalizeNotificationPhone(
                        message.recipient,
                    ),

                text:
                    message.text,

                idempotencyKey:
                    message.idempotencyKey,

                signal,
            });

            return normalizeNotificationProviderResult(
                result,
            );
        },
    });
}


/* =========================================================
   PROVIDER REGISTRY
========================================================= */

export function createNotificationProviderRegistry({
    emailEnabled = true,

    smsAdapter = null,
} = {}) {
    if (typeof emailEnabled !== 'boolean') {
        fail(CODES.INVALID_CONFIGURATION);
    }

    const providers = new Map();

    if (emailEnabled) {
        providers.set(
            CHANNELS.EMAIL,

            createEmailNotificationProvider(),
        );
    }

    if (smsAdapter !== null) {
        providers.set(
            CHANNELS.SMS,

            createSmsNotificationProvider(
                smsAdapter,
            ),
        );
    }

    function isAvailable(channel) {
        const provider =
            providers.get(channel);

        if (!provider) {
            return false;
        }

        try {
            return provider.isAvailable() === true;
        } catch {
            return false;
        }
    }

    return Object.freeze({
        get(channel) {
            return providers.get(channel) ?? null;
        },

        isAvailable,

        listAvailableChannels() {
            return Array.from(
                providers.keys(),
            ).filter(isAvailable);
        },

        getStatus() {
            return {
                emailConfigured:
                    providers.has(CHANNELS.EMAIL),

                emailAvailable:
                    isAvailable(CHANNELS.EMAIL),

                smsConfigured:
                    providers.has(CHANNELS.SMS),

                smsAvailable:
                    isAvailable(CHANNELS.SMS),
            };
        },
    });
}


export default createNotificationProviderRegistry;
