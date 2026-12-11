/* =========================================================
   SUE - Notification Processing Service
========================================================= */

import {
    createHash,
} from 'node:crypto';

import {
    NOTIFICATION_CHANNELS,

    NOTIFICATION_TYPES,

    NOTIFICATION_OUTCOMES,

    NOTIFICATION_ERROR_CODES,

    NOTIFICATION_LIMITS,
} from './notification.constants.js';

import {
    createNotificationProviderRegistry,

    normalizeNotificationEmail,

    normalizeNotificationPhone,

    normalizeNotificationProviderResult,
} from './notification.providers.js';


const CHANNELS =
    NOTIFICATION_CHANNELS;

const OUTCOMES =
    NOTIFICATION_OUTCOMES;

const CODES =
    NOTIFICATION_ERROR_CODES;

const LIMITS =
    NOTIFICATION_LIMITS;


const SUPPORTED_CHANNELS = new Set(
    Object.values(CHANNELS),
);


const SUPPORTED_TYPES = new Set(
    Object.values(NOTIFICATION_TYPES),
);


/*
 * These types must not enter a general-purpose
 * persistent plaintext notification queue.
 *
 * They require a dedicated authentication delivery
 * mechanism with expiry and secure secret handling.
 */

const SENSITIVE_TYPES = new Set([
    NOTIFICATION_TYPES.CUSTOMER_EMAIL_VERIFICATION,

    NOTIFICATION_TYPES.CUSTOMER_PHONE_VERIFICATION,

    NOTIFICATION_TYPES.CUSTOMER_PASSWORD_RESET,

    NOTIFICATION_TYPES.ADMIN_AUTHENTICATION,
]);


/*
 * Existing email service message types supported
 * by this notification processor.
 */

const EMAIL_TYPE_MAP = Object.freeze({
    order_confirmation:
        'order_confirmation',

    payment_confirmation:
        'payment_confirmation',

    shipping_update:
        'shipping_update',

    contact_acknowledgement:
        'contact_acknowledgement',

    support_notification:
        'support_notification',

    support_reply:
        'support_notification',

    delivery_confirmation:
        'shipping_update',

    order_cancellation:
        'order_confirmation',

    refund_confirmation:
        'payment_confirmation',

    security_alert:
        'admin_notification',

    admin_notification:
        'admin_notification',
});


export class NotificationProcessingError extends Error {
    constructor(code) {
        super(
            'Notification processing could not complete.',
        );

        this.name =
            'NotificationProcessingError';

        this.code = code;
    }
}


function fail(code) {
    throw new NotificationProcessingError(code);
}


/* =========================================================
   VALIDATION
========================================================= */

function normalizeInteger(
    value,
    minimum,
    maximum,
) {
    if (
        !Number.isSafeInteger(value)

        || value < minimum

        || value > maximum
    ) {
        fail(CODES.INVALID_CONFIGURATION);
    }

    return value;
}


function normalizeIdentifier(value) {
    const id = String(value ?? '');

    if (
        !/^[a-zA-Z0-9_-]{1,128}$/u.test(id)
    ) {
        fail(CODES.INVALID_NOTIFICATION);
    }

    return id;
}


function normalizeBody(value, maximumBytes) {
    if (
        typeof value !== 'string'

        || value.trim().length === 0

        || Buffer.byteLength(
            value,
            'utf8',
        ) > maximumBytes
    ) {
        fail(CODES.INVALID_NOTIFICATION);
    }

    return value;
}


function normalizeExpiry(value) {
    if (value === null || value === undefined) {
        return null;
    }

    const timestamp =
        new Date(value).getTime();

    if (!Number.isFinite(timestamp)) {
        fail(CODES.INVALID_NOTIFICATION);
    }

    return timestamp;
}


function assertExecutionContext(context) {
    if (
        !context

        || typeof context.throwIfCancelled !== 'function'

        || typeof context.assertLockOwnership !== 'function'
    ) {
        fail(CODES.INVALID_CONFIGURATION);
    }

    context.throwIfCancelled();
}


/* =========================================================
   PERSISTENCE CONTRACT

   All state mutations must validate the current
   claim token and reject expired or stale claims.
========================================================= */

export function validateNotificationPersistence(
    persistence,
) {
    const required = [
        'listCandidates',

        'claimNotification',

        'recordAttempt',

        'markAccepted',

        'scheduleRetry',

        'markFailed',

        'markExpired',

        'markReviewRequired',

        'releaseClaim',
    ];

    if (
        !persistence

        || typeof persistence !== 'object'
    ) {
        fail(CODES.PERSISTENCE_UNAVAILABLE);
    }

    for (const operation of required) {
        if (
            typeof persistence[operation] !== 'function'
        ) {
            fail(CODES.PERSISTENCE_UNAVAILABLE);
        }
    }

    return persistence;
}


/* =========================================================
   NOTIFICATION NORMALIZATION
========================================================= */

export function normalizeQueuedNotification(input) {
    if (
        !input

        || typeof input !== 'object'

        || !SUPPORTED_CHANNELS.has(input.channel)

        || !SUPPORTED_TYPES.has(input.type)

        || SENSITIVE_TYPES.has(input.type)
    ) {
        fail(CODES.INVALID_NOTIFICATION);
    }

    const channel =
        input.channel;

    const recipient =
        channel === CHANNELS.EMAIL

            ? normalizeNotificationEmail(
                input.recipient,
            )

            : normalizeNotificationPhone(
                input.recipient,
            );

    let subject = null;

    let text = null;

    let html = null;

    if (channel === CHANNELS.EMAIL) {
        if (
            typeof input.subject !== 'string'

            || input.subject.trim().length === 0

            || input.subject.length >
                LIMITS.MAX_SUBJECT_LENGTH

            || /[\r\n]/u.test(input.subject)

            || !Object.hasOwn(
                EMAIL_TYPE_MAP,
                input.type,
            )
        ) {
            fail(CODES.INVALID_NOTIFICATION);
        }

        subject =
            input.subject;

        text =
            normalizeBody(
                input.text,

                LIMITS.MAX_EMAIL_BODY_BYTES,
            );

        html =
            input.html == null

                ? null

                : normalizeBody(
                    input.html,

                    LIMITS.MAX_EMAIL_BODY_BYTES,
                );
    } else {
        text =
            normalizeBody(
                input.text,

                LIMITS.MAX_SMS_LENGTH * 4,
            );

        if (
            Array.from(text).length >
                LIMITS.MAX_SMS_LENGTH
        ) {
            fail(CODES.INVALID_NOTIFICATION);
        }
    }

    return Object.freeze({
        notificationId:
            normalizeIdentifier(
                input.notificationId,
            ),

        channel,

        type:
            input.type,

        recipient,

        subject,

        text,

        html,

        expiresAt:
            normalizeExpiry(
                input.expiresAt,
            ),

        attemptCount:
            normalizeInteger(
                input.attemptCount ?? 0,

                0,

                100000,
            ),
    });
}


/* =========================================================
   STABLE DELIVERY IDENTIFIER
========================================================= */

export function createNotificationDeliveryKey(
    notification,
) {
    const hash = createHash('sha256')
        .update(
            JSON.stringify([
                'sue-notification-v1',

                notification.notificationId,

                notification.channel,

                notification.type,
            ]),

            'utf8',
        )
        .digest('hex');

    return `notification:${hash}`;
}


/* =========================================================
   RETRY POLICY
========================================================= */

export function calculateNotificationRetryDelay(
    attemptCount,
) {
    normalizeInteger(
        attemptCount,

        0,

        100000,
    );

    return Math.min(
        LIMITS.DEFAULT_RETRY_DELAY_SECONDS
            * (2 ** Math.min(attemptCount, 10)),

        LIMITS.MAX_RETRY_DELAY_SECONDS,
    );
}


/* =========================================================
   PROCESSOR FACTORY
========================================================= */

export function createNotificationProcessor({
    persistence,

    emailEnabled = true,

    smsAdapter = null,

    maxAttempts =
    LIMITS.DEFAULT_MAX_ATTEMPTS,
} = {}) {
    const storage =
        validateNotificationPersistence(
            persistence,
        );

    const providers =
        createNotificationProviderRegistry({
            emailEnabled,

            smsAdapter,
        });

    normalizeInteger(
        maxAttempts,

        1,

        LIMITS.MAX_CONFIGURABLE_ATTEMPTS,
    );


    function getStatus() {
        const availableChannels =
            providers.listAvailableChannels();

        return {
            available:
                availableChannels.length > 0,

            persistenceConfigured: true,

            availableChannels,

            maxAttempts,

            providers:
                providers.getStatus(),
        };
    }


    async function assertMutation(result) {
        if (result?.applied !== true) {
            fail(CODES.INVALID_CLAIM);
        }
    }


    /* ==============================================
       PROCESS ONE NOTIFICATION
    ============================================== */

    async function processNotification(
        candidate,
        context,
    ) {
        assertExecutionContext(context);

        const notificationId =
            normalizeIdentifier(
                candidate?.notificationId,
            );

        if (
            !SUPPORTED_CHANNELS.has(
                candidate?.channel,
            )

            || !providers.isAvailable(
                candidate.channel,
            )
        ) {
            return {
                outcome:
                    OUTCOMES.SKIPPED,
            };
        }

        await context.assertLockOwnership();

        context.throwIfCancelled();

        const claim =
            await storage.claimNotification({
                notificationId,

                channel:
                    candidate.channel,

                signal:
                    context.signal,
            });

        if (claim?.claimed !== true) {
            return {
                outcome:
                    OUTCOMES.SKIPPED,
            };
        }

        const claimToken =
            claim.claimToken;

        if (
            typeof claimToken !== 'string'

            || claimToken.length === 0
        ) {
            fail(CODES.INVALID_CLAIM);
        }

        const claimContext = {
            notificationId,

            claimToken,
        };

        try {
            context.throwIfCancelled();

            await context.assertLockOwnership();

            let notification;

            try {
                notification =
                    normalizeQueuedNotification(
                        claim.notification,
                    );
            } catch {
                await assertMutation(
                    await storage.markFailed({
                        ...claimContext,

                        reason:
                            CODES.INVALID_NOTIFICATION,
                    }),
                );

                return {
                    outcome:
                        OUTCOMES.FAILED,
                };
            }

            if (
                notification.notificationId !==
                    notificationId

                || notification.channel !==
                    candidate.channel
            ) {
                fail(CODES.INVALID_CLAIM);
            }

            if (
                notification.expiresAt !== null

                && notification.expiresAt <= Date.now()
            ) {
                await assertMutation(
                    await storage.markExpired({
                        ...claimContext,

                        reason:
                            CODES.EXPIRED,
                    }),
                );

                return {
                    outcome:
                        OUTCOMES.EXPIRED,
                };
            }

            if (
                notification.attemptCount >=
                    maxAttempts
            ) {
                await assertMutation(
                    await storage.markFailed({
                        ...claimContext,

                        reason:
                            CODES.ATTEMPT_LIMIT_REACHED,
                    }),
                );

                return {
                    outcome:
                        OUTCOMES.FAILED,
                };
            }

            const provider =
                providers.get(
                    notification.channel,
                );

            if (
                !provider

                || !providers.isAvailable(
                    notification.channel,
                )
            ) {
                await assertMutation(
                    await storage.scheduleRetry({
                        ...claimContext,

                        retryAfterSeconds: 60,

                        reason:
                            CODES.PROVIDER_UNAVAILABLE,
                    }),
                );

                return {
                    outcome:
                        OUTCOMES.DEFERRED,
                };
            }

            const idempotencyKey =
                createNotificationDeliveryKey(
                    notification,
                );

            await context.assertLockOwnership();

            context.throwIfCancelled();

            /*
             * The persistence adapter must atomically
             * record the attempt before external delivery.
             */

            await assertMutation(
                await storage.recordAttempt({
                    ...claimContext,

                    idempotencyKey,

                    maxAttempts,
                }),
            );

            let delivery;

            try {
                context.throwIfCancelled();

                await context.assertLockOwnership();

                if (
                    notification.expiresAt !== null

                    && notification.expiresAt <= Date.now()
                ) {
                    await assertMutation(
                        await storage.markExpired({
                            ...claimContext,

                            reason:
                                CODES.EXPIRED,
                        }),
                    );

                    return {
                        outcome:
                            OUTCOMES.EXPIRED,
                    };
                }

                delivery =
                    normalizeNotificationProviderResult(
                        await provider.send(
                            {
                                ...notification,

                                type:
                                    notification.channel ===
                                        CHANNELS.EMAIL

                                        ? EMAIL_TYPE_MAP[
                                            notification.type
                                        ]

                                        : notification.type,

                                idempotencyKey,
                            },

                            {
                                signal:
                                    context.signal,
                            },
                        ),
                    );
            } catch {
                /*
                 * An interrupted provider request may
                 * already have been accepted.
                 *
                 * Never blindly resend an uncertain
                 * delivery.
                 */

                delivery = {
                    accepted: false,

                    retryable: false,

                    deliveryUnknown: true,

                    providerMessageId: null,

                    code:
                        CODES.DELIVERY_UNKNOWN,
                };
            }

            await context.assertLockOwnership();

            if (delivery.accepted) {
                await assertMutation(
                    await storage.markAccepted({
                        ...claimContext,

                        idempotencyKey,

                        providerMessageId:
                            delivery.providerMessageId,
                    }),
                );

                return {
                    outcome:
                        OUTCOMES.ACCEPTED,
                };
            }

            if (delivery.deliveryUnknown) {
                await assertMutation(
                    await storage.markReviewRequired({
                        ...claimContext,

                        reason:
                            CODES.DELIVERY_UNKNOWN,
                    }),
                );

                return {
                    outcome:
                        OUTCOMES.REVIEW_REQUIRED,
                };
            }

            const attempts =
                notification.attemptCount + 1;

            if (
                delivery.retryable

                && attempts < maxAttempts
            ) {
                await assertMutation(
                    await storage.scheduleRetry({
                        ...claimContext,

                        retryAfterSeconds:
                            calculateNotificationRetryDelay(
                                notification.attemptCount,
                            ),

                        reason:
                            delivery.code
                            ?? CODES.DELIVERY_FAILED,
                    }),
                );

                return {
                    outcome:
                        OUTCOMES.DEFERRED,
                };
            }

            await assertMutation(
                await storage.markFailed({
                    ...claimContext,

                    reason:
                        attempts >= maxAttempts

                            ? CODES.ATTEMPT_LIMIT_REACHED

                            : CODES.DELIVERY_REJECTED,
                }),
            );

            return {
                outcome:
                    OUTCOMES.FAILED,
            };
        } finally {
            await storage.releaseClaim(
                claimContext,
            );
        }
    }


    /* ==============================================
       PROCESS NOTIFICATION BATCH
    ============================================== */

    async function processBatch(context) {
        assertExecutionContext(context);

        const status =
            getStatus();

        if (!status.available) {
            fail(CODES.PROCESSOR_UNAVAILABLE);
        }

        const batchSize =
            normalizeInteger(
                context.batchSize,

                1,

                LIMITS.MAX_BATCH_SIZE,
            );

        await context.assertLockOwnership();

        const candidates =
            await storage.listCandidates({
                channels:
                    status.availableChannels,

                limit:
                    batchSize,

                signal:
                    context.signal,
            });

        if (
            !Array.isArray(candidates)

            || candidates.length > batchSize
        ) {
            fail(CODES.INVALID_NOTIFICATION);
        }

        const result = {
            completed: true,

            scanned: 0,

            accepted: 0,

            deferred: 0,

            failed: 0,

            expired: 0,

            skipped: 0,

            reviewRequired: 0,

            processingErrors: 0,
        };

        for (const candidate of candidates) {
            context.throwIfCancelled();

            await context.assertLockOwnership();

            result.scanned += 1;

            try {
                const item =
                    await processNotification(
                        candidate,

                        context,
                    );

                switch (item.outcome) {
                    case OUTCOMES.ACCEPTED:
                        result.accepted += 1;
                        break;

                    case OUTCOMES.DEFERRED:
                        result.deferred += 1;
                        break;

                    case OUTCOMES.FAILED:
                        result.failed += 1;
                        break;

                    case OUTCOMES.EXPIRED:
                        result.expired += 1;
                        break;

                    case OUTCOMES.REVIEW_REQUIRED:
                        result.reviewRequired += 1;
                        break;

                    default:
                        result.skipped += 1;
                }
            } catch {
                context.throwIfCancelled();

                await context.assertLockOwnership();

                result.processingErrors += 1;
            }
        }

        return result;
    }


    return Object.freeze({
        getStatus,

        processNotification,

        processBatch,
    });
}


export default createNotificationProcessor;
