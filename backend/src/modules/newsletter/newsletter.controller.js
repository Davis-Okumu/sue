import {
    ApiError,
} from '../../utils/api-error.js';

import {
    sendOk,
    sendAccepted,
} from '../../utils/api-response.js';

import {
    asyncHandler,
} from '../../utils/async-handler.js';

import {
    getNewsletterConfigurationFromRequest,
    subscribeNewsletterFromRequest,
    resendNewsletterConfirmationFromRequest,
    confirmNewsletterFromRequest,
    unsubscribeNewsletterFromRequest,
    listNewsletterSubscribersFromRequest,
    getNewsletterSubscriberFromRequest,
    getNewsletterStatisticsFromRequest,
    adminUnsubscribeNewsletterFromRequest,
} from './newsletter.service.js';


/* =========================================================
   1. CONTROLLER OPERATIONS
========================================================= */

export const NEWSLETTER_CONTROLLER_OPERATIONS =
    Object.freeze({
        CONFIGURATION: 'configuration',

        SUBSCRIBE: 'subscribe',

        RESEND_CONFIRMATION: 'resendConfirmation',

        CONFIRM: 'confirm',

        UNSUBSCRIBE: 'unsubscribe',

        LIST_SUBSCRIBERS: 'listSubscribers',

        GET_SUBSCRIBER: 'getSubscriber',

        STATISTICS: 'statistics',

        ADMIN_UNSUBSCRIBE: 'adminUnsubscribe',
    });


const OPERATIONS =
    NEWSLETTER_CONTROLLER_OPERATIONS;


/* =========================================================
   2. CONTROLLER ERROR CODES
========================================================= */

export const NEWSLETTER_CONTROLLER_ERROR_CODES =
    Object.freeze({
        INVALID_RESPONSE:
            'INVALID_NEWSLETTER_RESPONSE',

        INVALID_OPERATION:
            'INVALID_NEWSLETTER_OPERATION',

        REQUEST_FAILED:
            'NEWSLETTER_REQUEST_FAILED',

        VALIDATION_FAILED:
            'NEWSLETTER_VALIDATION_FAILED',

        UNAVAILABLE:
            'NEWSLETTER_UNAVAILABLE',

        FORBIDDEN:
            'NEWSLETTER_FORBIDDEN',
    });


const ERRORS =
    NEWSLETTER_CONTROLLER_ERROR_CODES;


/* =========================================================
   3. CONTROLLER RESPONSE HEADERS

   Newsletter responses must not be cached because
   they may contain subscription state or personal
   information.

   Tokens must never be returned in response headers.
========================================================= */

export const NEWSLETTER_RESPONSE_HEADERS =
    Object.freeze({
        'Cache-Control': 'no-store, private',

        'Pragma': 'no-cache',

        'Expires': '0',

        'Referrer-Policy': 'no-referrer',

        'X-Content-Type-Options': 'nosniff',
    });


export function applyNewsletterResponseHeaders(res) {
    for (
        const [name, value]
        of Object.entries(
            NEWSLETTER_RESPONSE_HEADERS,
        )
    ) {
        res.setHeader(name, value);
    }

    return res;
}


/* =========================================================
   4. RESPONSE VALIDATION
========================================================= */

function isPlainObject(value) {
    if (
        value === null
        || typeof value !== 'object'
        || Array.isArray(value)
    ) {
        return false;
    }

    const prototype =
        Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype
        || prototype === null
    );
}


function createInvalidResponseError() {
    return new ApiError(
        500,

        'The newsletter service returned an invalid response.',

        {
            code: ERRORS.INVALID_RESPONSE,

            expose: false,

            isOperational: false,
        },
    );
}


function assertObjectResponse(value) {
    if (!isPlainObject(value)) {
        throw createInvalidResponseError();
    }

    return value;
}


function normalizeOptionalText(
    value,
    maximumLength = 255,
) {
    if (value === null || value === undefined) {
        return null;
    }

    if (
        typeof value !== 'string'
        || value.length > maximumLength
    ) {
        throw createInvalidResponseError();
    }

    return value;
}


function normalizeRequiredText(
    value,
    maximumLength = 255,
) {
    const text =
        normalizeOptionalText(
            value,
            maximumLength,
        );

    if (!text || !text.trim()) {
        throw createInvalidResponseError();
    }

    return text;
}


function normalizeResponseCount(value) {
    const number =
        typeof value === 'string'
        && /^\d+$/u.test(value)
            ? Number(value)
            : value;

    if (
        !Number.isSafeInteger(number)
        || number < 0
    ) {
        throw createInvalidResponseError();
    }

    return number;
}


function normalizeSubscriberId(value) {
    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        throw createInvalidResponseError();
    }

    if (
        typeof value !== 'string'
        && typeof value !== 'number'
        && typeof value !== 'bigint'
    ) {
        throw createInvalidResponseError();
    }

    const id = String(value);

    if (!/^[1-9]\d{0,19}$/u.test(id)) {
        throw createInvalidResponseError();
    }

    if (BigInt(id) > 18446744073709551615n) {
        throw createInvalidResponseError();
    }

    return id;
}


function normalizeResponseDate(value) {
    if (value === null || value === undefined) {
        return null;
    }

    if (
        typeof value !== 'string'
        && !(value instanceof Date)
    ) {
        throw createInvalidResponseError();
    }

    const date =
        value instanceof Date
            ? value
            : new Date(value);

    if (Number.isNaN(date.getTime())) {
        throw createInvalidResponseError();
    }

    return date.toISOString();
}


/* =========================================================
   5. SAFE SERVICE ERROR MAPPING

   Never expose raw SQL errors, provider responses,
   stack traces, credentials or token values.
========================================================= */

const SERVICE_ERROR_DEFINITIONS =
    Object.freeze({
        NEWSLETTER_DISABLED: {
            status: 503,

            message:
                'Newsletter subscriptions are currently unavailable.',
        },

        NEWSLETTER_UNAVAILABLE: {
            status: 503,

            message:
                'Newsletter subscriptions are currently unavailable.',
        },

        NEWSLETTER_VALIDATION_FAILED: {
            status: 400,

            message:
                'Please correct the newsletter information.',
        },

        NEWSLETTER_PRIVACY_POLICY_UNAVAILABLE: {
            status: 503,

            message:
                'The newsletter privacy policy is currently unavailable.',
        },

        NEWSLETTER_PRIVACY_POLICY_CHANGED: {
            status: 409,

            message:
                'The privacy policy has changed. Please review it and consent again.',
        },

        NEWSLETTER_INVALID_TOKEN: {
            status: 400,

            message:
                'This newsletter link is invalid or has expired.',
        },

        NEWSLETTER_DELIVERY_FAILED: {
            status: 503,

            message:
                'Newsletter email delivery is currently unavailable.',
        },

        NEWSLETTER_FORBIDDEN: {
            status: 403,

            message:
                'You are not authorized to perform this operation.',
        },

        NEWSLETTER_SUBSCRIBER_NOT_FOUND: {
            status: 404,

            message:
                'Newsletter subscriber not found.',
        },
    });


export function normalizeNewsletterControllerError(
    error,
) {
    const code =
        typeof error?.code === 'string'
            ? error.code
            : null;

    const definition =
        code
        && Object.hasOwn(
            SERVICE_ERROR_DEFINITIONS,
            code,
        )
            ? SERVICE_ERROR_DEFINITIONS[code]
            : null;

    if (definition) {
        return new ApiError(
            definition.status,

            definition.message,

            {
                code,

                expose: true,

                retryable:
                    definition.status === 503,
            },
        );
    }

    /*
     * Preserve trusted HTTP status codes without
     * exposing arbitrary service error details.
     */

    if (error instanceof ApiError) {
        const status = error.statusCode;

        if (status === 400) {
            return new ApiError(
                400,

                'Please correct the newsletter information.',

                {
                    code: ERRORS.VALIDATION_FAILED,
                },
            );
        }

        if (status === 401) {
            return new ApiError(
                401,

                'Authentication is required.',

                {
                    code: 'UNAUTHENTICATED',
                },
            );
        }

        if (status === 403) {
            return new ApiError(
                403,

                'You are not authorized to perform this operation.',

                {
                    code: ERRORS.FORBIDDEN,
                },
            );
        }

        if (status === 429) {
            return new ApiError(
                429,

                'Too many requests. Please try again later.',

                {
                    code: 'RATE_LIMIT_EXCEEDED',

                    retryable: true,

                    retryAfter:
                        Number.isSafeInteger(
                            error.retryAfter,
                        )
                            ? error.retryAfter
                            : null,
                },
            );
        }

        if (status === 503) {
            return new ApiError(
                503,

                'The newsletter service is currently unavailable.',

                {
                    code: ERRORS.UNAVAILABLE,

                    expose: true,

                    retryable: true,
                },
            );
        }
    }

    return new ApiError(
        500,

        'The newsletter request could not be completed.',

        {
            code: ERRORS.REQUEST_FAILED,

            expose: false,

            isOperational: false,
        },
    );
}


/* =========================================================
   6. CONFIGURATION RESPONSE SERIALIZATION

   Return only public configuration properties.
========================================================= */

export function serializeNewsletterConfiguration(
    value,
) {
    const data =
        assertObjectResponse(value);

    const version =
        normalizeOptionalText(
            data.privacyPolicyVersion,
            50,
        );

    const privacyPolicyAvailable =
        data.privacyPolicyAvailable === true
        && Boolean(version)
        && /^[a-zA-Z0-9._-]{1,50}$/u.test(
            version,
        );

    const enabled =
        data.enabled === true;

    return {
        enabled,

        subscriptionEnabled:
            enabled
            && data.subscriptionEnabled === true
            && privacyPolicyAvailable,

        confirmationEnabled:
            enabled
            && data.confirmationEnabled === true,

        unsubscribeEnabled:
            data.unsubscribeEnabled === true,

        doubleOptIn: true,

        requireConsent: true,

        privacyPolicyAvailable,

        privacyPolicyVersion:
            privacyPolicyAvailable
                ? version
                : null,

        privacyPolicyPath:
            '/privacy-policy',

        confirmationExpiresInSeconds:
            normalizeResponseCount(
                data.confirmationExpiresInSeconds,
            ),

        fields: {
            email: {
                required: true,

                maxLength: 254,
            },

            name: {
                required: false,

                maxLength: 255,
            },

            consent: {
                required: true,
            },
        },
    };
}


/* =========================================================
   7. SUBSCRIPTION RESPONSE SERIALIZATION

   Identical responses for existing subscribers,
   pending subscribers and newly accepted requests.

   Never return subscriber IDs or token hashes.
========================================================= */

export function serializeNewsletterSubscription(
    value,
) {
    const data =
        assertObjectResponse(value);

    if (data.accepted !== true) {
        throw createInvalidResponseError();
    }

    return {
        accepted: true,

        doubleOptIn: true,

        message:
            'If confirmation is required, an email will be sent to the address provided.',
    };
}


/* =========================================================
   8. CONFIRMATION RESPONSE SERIALIZATION
========================================================= */

export function serializeNewsletterConfirmation(
    value,
) {
    const data =
        assertObjectResponse(value);

    if (data.confirmed !== true) {
        throw createInvalidResponseError();
    }

    return {
        confirmed: true,

        message:
            'Your newsletter subscription has been confirmed.',
    };
}


/* =========================================================
   9. UNSUBSCRIBE RESPONSE SERIALIZATION

   Do not disclose subscriber existence or status.
========================================================= */

export function serializeNewsletterUnsubscribe(
    value,
) {
    const data =
        assertObjectResponse(value);

    if (data.accepted !== true) {
        throw createInvalidResponseError();
    }

    return {
        accepted: true,

        message:
            'If this link belongs to an active subscription, it has been unsubscribed.',
    };
}


/* =========================================================
   10. ADMINISTRATIVE SUBSCRIBER SERIALIZATION

   Explicit allowlist.

   Never expose:
   - Confirmation tokens
   - Confirmation token hashes
   - Unsubscribe tokens
   - Unsubscribe token hashes
   - Internal database metadata
========================================================= */

export function serializeNewsletterSubscriber(
    value,
) {
    const data =
        assertObjectResponse(value);

    const allowedStatuses = [
        'pending',

        'subscribed',

        'unsubscribed',
    ];

    if (
        !allowedStatuses.includes(
            data.status,
        )
    ) {
        throw createInvalidResponseError();
    }

    return {
        id:
            normalizeSubscriberId(data.id),

        email:
            normalizeRequiredText(
                data.email,
                254,
            ),

        name:
            normalizeOptionalText(
                data.name,
                255,
            ),

        status:
            data.status,

        subscribedAt:
            normalizeResponseDate(
                data.subscribedAt
                ?? data.subscribed_at,
            ),

        unsubscribedAt:
            normalizeResponseDate(
                data.unsubscribedAt
                ?? data.unsubscribed_at,
            ),

        createdAt:
            normalizeResponseDate(
                data.createdAt
                ?? data.created_at,
            ),

        updatedAt:
            normalizeResponseDate(
                data.updatedAt
                ?? data.updated_at,
            ),

        consentAcceptedAt:
            normalizeResponseDate(
                data.consentAcceptedAt
                ?? data.consent_accepted_at,
            ),

        privacyPolicyVersion:
            normalizeOptionalText(
                data.privacyPolicyVersion
                ?? data.privacy_policy_version,
                50,
            ),

        consentVersion:
            normalizeOptionalText(
                data.consentVersion
                ?? data.consent_version,
                50,
            ),
    };
}


/* =========================================================
   11. PAGINATION SERIALIZATION
========================================================= */

export function serializeNewsletterPagination(
    value,
) {
    const data =
        assertObjectResponse(value);

    const page =
        normalizeResponseCount(data.page);

    const limit =
        normalizeResponseCount(
            data.limit
            ?? data.pageSize
            ?? data.perPage,
        );

    const total =
        normalizeResponseCount(
            data.total
            ?? data.totalItems
            ?? data.totalCount,
        );

    if (
        page < 1
        || limit < 1
        || limit > 1000
    ) {
        throw createInvalidResponseError();
    }

    const totalPages =
        Math.ceil(total / limit);

    return {
        page,

        limit,

        total,

        totalPages,

        hasPrevious:
            page > 1,

        hasNext:
            page < totalPages,
    };
}


/* =========================================================
   12. ADMINISTRATIVE COLLECTION SERIALIZATION
========================================================= */

export function serializeNewsletterSubscriberList(
    value,
) {
    const data =
        assertObjectResponse(value);

    const items =
        data.items
        ?? data.subscribers
        ?? data.rows;

    if (!Array.isArray(items)) {
        throw createInvalidResponseError();
    }

    const pagination =
        serializeNewsletterPagination(
            data.pagination
            ?? data,
        );

    if (items.length > pagination.limit) {
        throw createInvalidResponseError();
    }

    return {
        items:
            items.map(
                serializeNewsletterSubscriber,
            ),

        pagination,
    };
}


/* =========================================================
   13. ADMINISTRATIVE STATISTICS SERIALIZATION
========================================================= */

export function serializeNewsletterStatistics(
    value,
) {
    const data =
        assertObjectResponse(value);

    const counts =
        data.counts
        ?? data.byStatus
        ?? data;

    const pending =
        normalizeResponseCount(
            counts.pending
            ?? counts.pendingCount,
        );

    const subscribed =
        normalizeResponseCount(
            counts.subscribed
            ?? counts.subscribedCount,
        );

    const unsubscribed =
        normalizeResponseCount(
            counts.unsubscribed
            ?? counts.unsubscribedCount,
        );

    const total =
        normalizeResponseCount(
            data.total
            ?? data.totalCount
            ?? counts.total
            ?? pending + subscribed + unsubscribed,
        );

    return {
        total,

        pending,

        subscribed,

        unsubscribed,
    };
}


/* =========================================================
   14. ADMINISTRATIVE UNSUBSCRIBE SERIALIZATION
========================================================= */

export function serializeNewsletterAdminUnsubscribe(
    value,
) {
    const data =
        assertObjectResponse(value);

    if (data.accepted !== true) {
        throw createInvalidResponseError();
    }

    return {
        accepted: true,

        changed:
            data.changed === true,
    };
}


/* =========================================================
   15. SHARED CONTROLLER FACTORY

   Every operation uses its validated request adapter.

   Controllers do not read req.body directly and do
   not perform database queries.
========================================================= */

function createNewsletterController({
    service,
    serialize,
    statusCode = 200,
}) {
    if (
        typeof service !== 'function'
        || typeof serialize !== 'function'
        || ![200, 202].includes(statusCode)
    ) {
        throw new TypeError(
            'Invalid newsletter controller definition.',
        );
    }

    return asyncHandler(
        async (req, res) => {
            applyNewsletterResponseHeaders(res);

            let response;

            try {
                const result =
                    await service(req);

                response =
                    serialize(result);
            } catch (error) {
                throw normalizeNewsletterControllerError(
                    error,
                );
            }

            const options = {
                cacheControl: 'no-store, private',
            };

            if (statusCode === 202) {
                return sendAccepted(
                    res,

                    response,

                    options,
                );
            }

            return sendOk(
                res,

                response,

                options,
            );
        },
    );
}


/* =========================================================
   16. PUBLIC CONFIGURATION CONTROLLER
========================================================= */

export const getNewsletterConfigurationController =
    createNewsletterController({
        service:
            getNewsletterConfigurationFromRequest,

        serialize:
            serializeNewsletterConfiguration,
    });


/* =========================================================
   17. PUBLIC SUBSCRIPTION CONTROLLER
========================================================= */

export const subscribeNewsletterController =
    createNewsletterController({
        service:
            subscribeNewsletterFromRequest,

        serialize:
            serializeNewsletterSubscription,

        statusCode: 202,
    });


/* =========================================================
   18. RESEND CONFIRMATION CONTROLLER
========================================================= */

export const resendNewsletterConfirmationController =
    createNewsletterController({
        service:
            resendNewsletterConfirmationFromRequest,

        serialize:
            serializeNewsletterSubscription,

        statusCode: 202,
    });


/* =========================================================
   19. SUBSCRIPTION CONFIRMATION CONTROLLER
========================================================= */

export const confirmNewsletterController =
    createNewsletterController({
        service:
            confirmNewsletterFromRequest,

        serialize:
            serializeNewsletterConfirmation,
    });


/* =========================================================
   20. PUBLIC UNSUBSCRIBE CONTROLLER
========================================================= */

export const unsubscribeNewsletterController =
    createNewsletterController({
        service:
            unsubscribeNewsletterFromRequest,

        serialize:
            serializeNewsletterUnsubscribe,
    });


/* =========================================================
   21. ADMINISTRATIVE SUBSCRIBER LIST CONTROLLER
========================================================= */

export const listNewsletterSubscribersController =
    createNewsletterController({
        service:
            listNewsletterSubscribersFromRequest,

        serialize:
            serializeNewsletterSubscriberList,
    });


/* =========================================================
   22. ADMINISTRATIVE SUBSCRIBER DETAILS CONTROLLER
========================================================= */

export const getNewsletterSubscriberController =
    createNewsletterController({
        service:
            getNewsletterSubscriberFromRequest,

        serialize:
            serializeNewsletterSubscriber,
    });


/* =========================================================
   23. ADMINISTRATIVE STATISTICS CONTROLLER
========================================================= */

export const getNewsletterStatisticsController =
    createNewsletterController({
        service:
            getNewsletterStatisticsFromRequest,

        serialize:
            serializeNewsletterStatistics,
    });


/* =========================================================
   24. ADMINISTRATIVE UNSUBSCRIBE CONTROLLER
========================================================= */

export const adminUnsubscribeNewsletterController =
    createNewsletterController({
        service:
            adminUnsubscribeNewsletterFromRequest,

        serialize:
            serializeNewsletterAdminUnsubscribe,
    });


/* =========================================================
   25. CONTROLLER DEFINITIONS
========================================================= */

function defineController(
    operation,
    method,
    path,
    statusCode,
    options = {},
) {
    return Object.freeze({
        operation,

        method,

        path,

        statusCode,

        authenticationRequired:
            options.authenticationRequired === true,

        administratorRequired:
            options.administratorRequired === true,

        permission:
            options.permission ?? null,

        csrfRequired:
            method !== 'GET',

        cacheControl:
            'no-store, private',
    });
}


export const NEWSLETTER_CONTROLLER_DEFINITIONS =
    Object.freeze([
        defineController(
            OPERATIONS.CONFIGURATION,

            'GET',

            '/config',

            200,
        ),

        defineController(
            OPERATIONS.SUBSCRIBE,

            'POST',

            '/subscribe',

            202,
        ),

        defineController(
            OPERATIONS.RESEND_CONFIRMATION,

            'POST',

            '/resend-confirmation',

            202,
        ),

        defineController(
            OPERATIONS.CONFIRM,

            'POST',

            '/confirm',

            200,
        ),

        defineController(
            OPERATIONS.UNSUBSCRIBE,

            'POST',

            '/unsubscribe',

            200,
        ),

        defineController(
            OPERATIONS.LIST_SUBSCRIBERS,

            'GET',

            '/admin/subscribers',

            200,

            {
                authenticationRequired: true,

                administratorRequired: true,

                permission: 'newsletter.read',
            },
        ),

        defineController(
            OPERATIONS.GET_SUBSCRIBER,

            'GET',

            '/admin/subscribers/:id',

            200,

            {
                authenticationRequired: true,

                administratorRequired: true,

                permission: 'newsletter.read',
            },
        ),

        defineController(
            OPERATIONS.STATISTICS,

            'GET',

            '/admin/statistics',

            200,

            {
                authenticationRequired: true,

                administratorRequired: true,

                permission: 'newsletter.read',
            },
        ),

        defineController(
            OPERATIONS.ADMIN_UNSUBSCRIBE,

            'POST',

            '/admin/subscribers/:id/unsubscribe',

            200,

            {
                authenticationRequired: true,

                administratorRequired: true,

                permission: 'newsletter.manage',
            },
        ),
    ]);


/* =========================================================
   26. CONTROLLER HANDLER REGISTRY
========================================================= */

const NEWSLETTER_CONTROLLER_HANDLERS =
    Object.freeze({
        [OPERATIONS.CONFIGURATION]:
            getNewsletterConfigurationController,

        [OPERATIONS.SUBSCRIBE]:
            subscribeNewsletterController,

        [OPERATIONS.RESEND_CONFIRMATION]:
            resendNewsletterConfirmationController,

        [OPERATIONS.CONFIRM]:
            confirmNewsletterController,

        [OPERATIONS.UNSUBSCRIBE]:
            unsubscribeNewsletterController,

        [OPERATIONS.LIST_SUBSCRIBERS]:
            listNewsletterSubscribersController,

        [OPERATIONS.GET_SUBSCRIBER]:
            getNewsletterSubscriberController,

        [OPERATIONS.STATISTICS]:
            getNewsletterStatisticsController,

        [OPERATIONS.ADMIN_UNSUBSCRIBE]:
            adminUnsubscribeNewsletterController,
    });


export function getNewsletterControllerDefinition(
    operation,
) {
    const definition =
        NEWSLETTER_CONTROLLER_DEFINITIONS.find(
            (item) =>
                item.operation === operation,
        );

    if (!definition) {
        throw new ApiError(
            500,

            'Invalid newsletter controller operation.',

            {
                code: ERRORS.INVALID_OPERATION,

                expose: false,
            },
        );
    }

    return definition;
}


export function getNewsletterControllerHandler(
    operation,
) {
    getNewsletterControllerDefinition(
        operation,
    );

    const handler =
        NEWSLETTER_CONTROLLER_HANDLERS[
            operation
        ];

    if (typeof handler !== 'function') {
        throw new ApiError(
            500,

            'Newsletter controller is unavailable.',

            {
                code: ERRORS.INVALID_OPERATION,

                expose: false,
            },
        );
    }

    return handler;
}


export function getNewsletterControllerDefinitions() {
    return NEWSLETTER_CONTROLLER_DEFINITIONS.map(
        (definition) => ({
            ...definition,
        }),
    );
}


/* =========================================================
   27. CONTROLLER INTEGRATION METADATA
========================================================= */

export function getNewsletterControllerConfiguration() {
    return {
        operationCount:
            NEWSLETTER_CONTROLLER_DEFINITIONS.length,

        operations:
            getNewsletterControllerDefinitions(),

        responseHeaders: {
            ...NEWSLETTER_RESPONSE_HEADERS,
        },

        security: {
            publicSubscriberEnumeration: false,

            rawTokenResponses: false,

            tokenHashResponses: false,

            rawRequestBodyAccess: false,

            responseCaching: false,

            administrativeAuthorizationRequired:
                true,

            validatedRequestAdapters: true,
        },

        runtimeVerified: false,
    };
}


/* =========================================================
   28. CONTROLLER EXPORTS
========================================================= */

export const newsletterController =
    Object.freeze({
        getNewsletterConfigurationController,

        subscribeNewsletterController,

        resendNewsletterConfirmationController,

        confirmNewsletterController,

        unsubscribeNewsletterController,

        listNewsletterSubscribersController,

        getNewsletterSubscriberController,

        getNewsletterStatisticsController,

        adminUnsubscribeNewsletterController,

        getNewsletterControllerDefinition,

        getNewsletterControllerDefinitions,

        getNewsletterControllerHandler,

        getNewsletterControllerConfiguration,

        normalizeNewsletterControllerError,

        applyNewsletterResponseHeaders,

        serializeNewsletterConfiguration,

        serializeNewsletterSubscription,

        serializeNewsletterConfirmation,

        serializeNewsletterUnsubscribe,

        serializeNewsletterSubscriber,

        serializeNewsletterSubscriberList,

        serializeNewsletterPagination,

        serializeNewsletterStatistics,

        serializeNewsletterAdminUnsubscribe,
    });


export default newsletterController;
