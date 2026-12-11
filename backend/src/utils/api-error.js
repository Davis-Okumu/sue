// ==================================================
// HTTP STATUS CODES
// ==================================================

export const HTTP_STATUS = Object.freeze({
    OK: 200,
    CREATED: 201,
    ACCEPTED: 202,
    NO_CONTENT: 204,

    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    METHOD_NOT_ALLOWED: 405,
    REQUEST_TIMEOUT: 408,
    CONFLICT: 409,
    GONE: 410,
    PRECONDITION_FAILED: 412,
    PAYLOAD_TOO_LARGE: 413,
    UNSUPPORTED_MEDIA_TYPE: 415,
    UNPROCESSABLE_ENTITY: 422,
    LOCKED: 423,
    TOO_MANY_REQUESTS: 429,

    INTERNAL_SERVER_ERROR: 500,
    NOT_IMPLEMENTED: 501,
    BAD_GATEWAY: 502,
    SERVICE_UNAVAILABLE: 503,
    GATEWAY_TIMEOUT: 504,
});

// ==================================================
// GENERAL ERROR CODES
// ==================================================

export const ERROR_CODES = Object.freeze({
    // General request errors

    BAD_REQUEST: 'BAD_REQUEST',
    INVALID_REQUEST: 'INVALID_REQUEST',
    VALIDATION_ERROR: 'VALIDATION_ERROR',
    INVALID_PARAMETERS: 'INVALID_PARAMETERS',
    INVALID_QUERY: 'INVALID_QUERY',
    INVALID_BODY: 'INVALID_BODY',
    INVALID_JSON: 'INVALID_JSON',
    INVALID_IDENTIFIER: 'INVALID_IDENTIFIER',
    METHOD_NOT_ALLOWED: 'METHOD_NOT_ALLOWED',
    REQUEST_TIMEOUT: 'REQUEST_TIMEOUT',
    PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
    UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
    UNPROCESSABLE_ENTITY: 'UNPROCESSABLE_ENTITY',

    // Authentication

    UNAUTHORIZED: 'UNAUTHORIZED',
    AUTH_REQUIRED: 'AUTH_REQUIRED',
    AUTH_DISABLED: 'AUTH_DISABLED',
    INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
    ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
    ACCOUNT_DISABLED: 'ACCOUNT_DISABLED',
    ACCOUNT_NOT_VERIFIED: 'ACCOUNT_NOT_VERIFIED',
    ACCOUNT_ALREADY_EXISTS: 'ACCOUNT_ALREADY_EXISTS',
    REGISTRATION_DISABLED: 'REGISTRATION_DISABLED',
    INVALID_PASSWORD: 'INVALID_PASSWORD',
    PASSWORD_MISMATCH: 'PASSWORD_MISMATCH',
    PASSWORD_RESET_DISABLED: 'PASSWORD_RESET_DISABLED',
    INVALID_RESET_TOKEN: 'INVALID_RESET_TOKEN',
    RESET_TOKEN_EXPIRED: 'RESET_TOKEN_EXPIRED',
    INVALID_VERIFICATION_CODE: 'INVALID_VERIFICATION_CODE',
    VERIFICATION_CODE_EXPIRED: 'VERIFICATION_CODE_EXPIRED',
    VERIFICATION_ATTEMPTS_EXCEEDED: 'VERIFICATION_ATTEMPTS_EXCEEDED',
    VERIFICATION_REQUIRED: 'VERIFICATION_REQUIRED',

    // Authorization and security

    FORBIDDEN: 'FORBIDDEN',
    ACCESS_DENIED: 'ACCESS_DENIED',
    INSUFFICIENT_PERMISSIONS: 'INSUFFICIENT_PERMISSIONS',
    CSRF_TOKEN_REQUIRED: 'CSRF_TOKEN_REQUIRED',
    INVALID_CSRF_TOKEN: 'INVALID_CSRF_TOKEN',
    CORS_ORIGIN_NOT_ALLOWED: 'CORS_ORIGIN_NOT_ALLOWED',

    // Sessions

    SESSION_REQUIRED: 'SESSION_REQUIRED',
    SESSION_EXPIRED: 'SESSION_EXPIRED',
    SESSION_INVALID: 'SESSION_INVALID',
    SESSION_REVOKED: 'SESSION_REVOKED',
    SESSION_NOT_FOUND: 'SESSION_NOT_FOUND',
    SESSION_STORE_UNAVAILABLE: 'SESSION_STORE_UNAVAILABLE',

    // Customers

    CUSTOMER_NOT_FOUND: 'CUSTOMER_NOT_FOUND',
    CUSTOMER_ALREADY_EXISTS: 'CUSTOMER_ALREADY_EXISTS',
    CUSTOMER_INACTIVE: 'CUSTOMER_INACTIVE',
    PROFILE_UPDATE_FAILED: 'PROFILE_UPDATE_FAILED',
    EMAIL_ALREADY_EXISTS: 'EMAIL_ALREADY_EXISTS',
    PHONE_ALREADY_EXISTS: 'PHONE_ALREADY_EXISTS',
    ADDRESS_NOT_FOUND: 'ADDRESS_NOT_FOUND',

    // Books

    BOOKS_DISABLED: 'BOOKS_DISABLED',
    BOOK_NOT_FOUND: 'BOOK_NOT_FOUND',
    BOOK_UNAVAILABLE: 'BOOK_UNAVAILABLE',
    BOOK_CATEGORY_NOT_FOUND: 'BOOK_CATEGORY_NOT_FOUND',
    BOOK_OUT_OF_STOCK: 'BOOK_OUT_OF_STOCK',
    INSUFFICIENT_STOCK: 'INSUFFICIENT_STOCK',
    INVALID_BOOK_QUANTITY: 'INVALID_BOOK_QUANTITY',

    // Wellness programs

    PROGRAMS_DISABLED: 'PROGRAMS_DISABLED',
    PROGRAM_NOT_FOUND: 'PROGRAM_NOT_FOUND',
    PROGRAM_UNAVAILABLE: 'PROGRAM_UNAVAILABLE',
    PROGRAM_CATEGORY_NOT_FOUND: 'PROGRAM_CATEGORY_NOT_FOUND',
    PROGRAM_FULL: 'PROGRAM_FULL',
    PROGRAM_REGISTRATION_DISABLED: 'PROGRAM_REGISTRATION_DISABLED',
    PROGRAM_REGISTRATION_CLOSED: 'PROGRAM_REGISTRATION_CLOSED',
    PROGRAM_REGISTRATION_NOT_FOUND: 'PROGRAM_REGISTRATION_NOT_FOUND',
    PROGRAM_ALREADY_REGISTERED: 'PROGRAM_ALREADY_REGISTERED',
    PROGRAM_REGISTRATION_EXPIRED: 'PROGRAM_REGISTRATION_EXPIRED',
    PROGRAM_CANCELLATION_NOT_ALLOWED: 'PROGRAM_CANCELLATION_NOT_ALLOWED',

    // Blog

    BLOG_DISABLED: 'BLOG_DISABLED',
    ARTICLE_NOT_FOUND: 'ARTICLE_NOT_FOUND',
    ARTICLE_UNAVAILABLE: 'ARTICLE_UNAVAILABLE',
    BLOG_CATEGORY_NOT_FOUND: 'BLOG_CATEGORY_NOT_FOUND',
    BLOG_AUTHOR_NOT_FOUND: 'BLOG_AUTHOR_NOT_FOUND',
    BLOG_TAG_NOT_FOUND: 'BLOG_TAG_NOT_FOUND',

    // Shopping cart

    CART_DISABLED: 'CART_DISABLED',
    CART_NOT_FOUND: 'CART_NOT_FOUND',
    CART_ITEM_NOT_FOUND: 'CART_ITEM_NOT_FOUND',
    CART_EMPTY: 'CART_EMPTY',
    CART_EXPIRED: 'CART_EXPIRED',
    CART_INVALID: 'CART_INVALID',
    CART_CHANGED: 'CART_CHANGED',
    CART_LIMIT_EXCEEDED: 'CART_LIMIT_EXCEEDED',
    CART_QUANTITY_EXCEEDED: 'CART_QUANTITY_EXCEEDED',
    CART_VALIDATION_FAILED: 'CART_VALIDATION_FAILED',
    CART_MERGE_FAILED: 'CART_MERGE_FAILED',
    CART_SYNC_DISABLED: 'CART_SYNC_DISABLED',

    // Checkout

    CHECKOUT_DISABLED: 'CHECKOUT_DISABLED',
    GUEST_CHECKOUT_DISABLED: 'GUEST_CHECKOUT_DISABLED',
    CHECKOUT_VALIDATION_FAILED: 'CHECKOUT_VALIDATION_FAILED',
    CHECKOUT_QUOTE_NOT_FOUND: 'CHECKOUT_QUOTE_NOT_FOUND',
    CHECKOUT_QUOTE_EXPIRED: 'CHECKOUT_QUOTE_EXPIRED',
    CHECKOUT_QUOTE_INVALID: 'CHECKOUT_QUOTE_INVALID',
    CHECKOUT_QUOTE_CHANGED: 'CHECKOUT_QUOTE_CHANGED',
    TERMS_ACCEPTANCE_REQUIRED: 'TERMS_ACCEPTANCE_REQUIRED',
    INVALID_BILLING_INFORMATION: 'INVALID_BILLING_INFORMATION',
    INVALID_DELIVERY_INFORMATION: 'INVALID_DELIVERY_INFORMATION',

    // Orders

    ORDERS_DISABLED: 'ORDERS_DISABLED',
    ORDER_CREATION_DISABLED: 'ORDER_CREATION_DISABLED',
    ORDER_NOT_FOUND: 'ORDER_NOT_FOUND',
    ORDER_ALREADY_EXISTS: 'ORDER_ALREADY_EXISTS',
    ORDER_EXPIRED: 'ORDER_EXPIRED',
    ORDER_ALREADY_CANCELLED: 'ORDER_ALREADY_CANCELLED',
    ORDER_CANCELLATION_NOT_ALLOWED: 'ORDER_CANCELLATION_NOT_ALLOWED',
    INVALID_ORDER_STATUS: 'INVALID_ORDER_STATUS',
    INVALID_ORDER_TRANSITION: 'INVALID_ORDER_TRANSITION',
    ORDER_TRACKING_UNAVAILABLE: 'ORDER_TRACKING_UNAVAILABLE',
    ORDER_INVENTORY_RESERVATION_FAILED: 'ORDER_INVENTORY_RESERVATION_FAILED',

    // Coupons

    COUPONS_DISABLED: 'COUPONS_DISABLED',
    COUPON_NOT_FOUND: 'COUPON_NOT_FOUND',
    COUPON_INVALID: 'COUPON_INVALID',
    COUPON_EXPIRED: 'COUPON_EXPIRED',
    COUPON_INACTIVE: 'COUPON_INACTIVE',
    COUPON_USAGE_LIMIT_REACHED: 'COUPON_USAGE_LIMIT_REACHED',
    COUPON_MINIMUM_NOT_MET: 'COUPON_MINIMUM_NOT_MET',
    COUPON_NOT_APPLICABLE: 'COUPON_NOT_APPLICABLE',

    // Delivery

    SHIPPING_DISABLED: 'SHIPPING_DISABLED',
    DELIVERY_METHOD_NOT_FOUND: 'DELIVERY_METHOD_NOT_FOUND',
    DELIVERY_METHOD_UNAVAILABLE: 'DELIVERY_METHOD_UNAVAILABLE',
    DELIVERY_AREA_UNSUPPORTED: 'DELIVERY_AREA_UNSUPPORTED',
    DELIVERY_QUOTE_EXPIRED: 'DELIVERY_QUOTE_EXPIRED',
    DELIVERY_QUOTE_INVALID: 'DELIVERY_QUOTE_INVALID',
    PICKUP_UNAVAILABLE: 'PICKUP_UNAVAILABLE',

    // Payments

    PAYMENTS_DISABLED: 'PAYMENTS_DISABLED',
    PAYMENT_NOT_FOUND: 'PAYMENT_NOT_FOUND',
    PAYMENT_METHOD_UNAVAILABLE: 'PAYMENT_METHOD_UNAVAILABLE',
    PAYMENT_ALREADY_COMPLETED: 'PAYMENT_ALREADY_COMPLETED',
    PAYMENT_EXPIRED: 'PAYMENT_EXPIRED',
    PAYMENT_FAILED: 'PAYMENT_FAILED',
    PAYMENT_CANCELLED: 'PAYMENT_CANCELLED',
    PAYMENT_RETRY_NOT_ALLOWED: 'PAYMENT_RETRY_NOT_ALLOWED',
    PAYMENT_CANCELLATION_NOT_ALLOWED: 'PAYMENT_CANCELLATION_NOT_ALLOWED',
    PAYMENT_SANDBOX_DISABLED: 'PAYMENT_SANDBOX_DISABLED',

    // Dynamic content

    CONTENT_DISABLED: 'CONTENT_DISABLED',
    CONTENT_NOT_FOUND: 'CONTENT_NOT_FOUND',
    CONTENT_UNAVAILABLE: 'CONTENT_UNAVAILABLE',
    PAGE_NOT_FOUND: 'PAGE_NOT_FOUND',
    SECTION_NOT_FOUND: 'SECTION_NOT_FOUND',
    CONTENT_NOT_PUBLISHED: 'CONTENT_NOT_PUBLISHED',
    CONTENT_PREVIEW_DISABLED: 'CONTENT_PREVIEW_DISABLED',
    LEGAL_CONTENT_UNAVAILABLE: 'LEGAL_CONTENT_UNAVAILABLE',
    LEGAL_CONTENT_INVALID: 'LEGAL_CONTENT_INVALID',

    // Support

    SUPPORT_DISABLED: 'SUPPORT_DISABLED',
    SUPPORT_CATEGORY_NOT_FOUND: 'SUPPORT_CATEGORY_NOT_FOUND',
    SUPPORT_ARTICLE_NOT_FOUND: 'SUPPORT_ARTICLE_NOT_FOUND',
    SUPPORT_TICKET_NOT_FOUND: 'SUPPORT_TICKET_NOT_FOUND',
    FAQ_DISABLED: 'FAQ_DISABLED',
    CONTACT_DISABLED: 'CONTACT_DISABLED',
    CONTACT_SUBMISSION_DISABLED: 'CONTACT_SUBMISSION_DISABLED',
    SUPPORT_ATTACHMENTS_DISABLED: 'SUPPORT_ATTACHMENTS_DISABLED',

    // Newsletter

    NEWSLETTER_DISABLED: 'NEWSLETTER_DISABLED',
    NEWSLETTER_ALREADY_SUBSCRIBED: 'NEWSLETTER_ALREADY_SUBSCRIBED',
    NEWSLETTER_SUBSCRIPTION_NOT_FOUND: 'NEWSLETTER_SUBSCRIPTION_NOT_FOUND',
    NEWSLETTER_CONFIRMATION_INVALID: 'NEWSLETTER_CONFIRMATION_INVALID',
    NEWSLETTER_CONFIRMATION_EXPIRED: 'NEWSLETTER_CONFIRMATION_EXPIRED',

    // Communication

    EMAIL_DISABLED: 'EMAIL_DISABLED',
    EMAIL_DELIVERY_FAILED: 'EMAIL_DELIVERY_FAILED',
    SMS_DISABLED: 'SMS_DISABLED',
    SMS_DELIVERY_FAILED: 'SMS_DELIVERY_FAILED',

    // File uploads

    UPLOADS_DISABLED: 'UPLOADS_DISABLED',
    FILE_REQUIRED: 'FILE_REQUIRED',
    FILE_TOO_LARGE: 'FILE_TOO_LARGE',
    INVALID_FILE_TYPE: 'INVALID_FILE_TYPE',
    FILE_UPLOAD_FAILED: 'FILE_UPLOAD_FAILED',
    FILE_NOT_FOUND: 'FILE_NOT_FOUND',

    // Database

    DATABASE_ERROR: 'DATABASE_ERROR',
    DATABASE_UNAVAILABLE: 'DATABASE_UNAVAILABLE',
    DATABASE_DUPLICATE_ENTRY: 'DATABASE_DUPLICATE_ENTRY',
    DATABASE_REFERENCE_NOT_FOUND: 'DATABASE_REFERENCE_NOT_FOUND',
    DATABASE_REFERENCE_CONFLICT: 'DATABASE_REFERENCE_CONFLICT',
    DATABASE_CONSTRAINT_ERROR: 'DATABASE_CONSTRAINT_ERROR',
    DATABASE_TRANSACTION_CONFLICT: 'DATABASE_TRANSACTION_CONFLICT',
    DATABASE_COMMIT_UNCONFIRMED: 'DATABASE_COMMIT_UNCONFIRMED',

    // Resource and application errors

    NOT_FOUND: 'NOT_FOUND',
    RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
    ROUTE_NOT_FOUND: 'ROUTE_NOT_FOUND',
    CONFLICT: 'CONFLICT',
    RESOURCE_ALREADY_EXISTS: 'RESOURCE_ALREADY_EXISTS',
    RESOURCE_EXPIRED: 'RESOURCE_EXPIRED',
    RESOURCE_LOCKED: 'RESOURCE_LOCKED',
    FEATURE_DISABLED: 'FEATURE_DISABLED',
    PRECONDITION_FAILED: 'PRECONDITION_FAILED',
    IDEMPOTENCY_CONFLICT: 'IDEMPOTENCY_CONFLICT',

    // Rate limiting

    TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
    RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
    AUTH_RATE_LIMIT_EXCEEDED: 'AUTH_RATE_LIMIT_EXCEEDED',

    // Server errors

    INTERNAL_ERROR: 'INTERNAL_ERROR',
    SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
    NOT_IMPLEMENTED: 'NOT_IMPLEMENTED',
    BAD_GATEWAY: 'BAD_GATEWAY',
    GATEWAY_TIMEOUT: 'GATEWAY_TIMEOUT',
    MAINTENANCE_MODE: 'MAINTENANCE_MODE',
    INVALID_CONFIGURATION: 'INVALID_CONFIGURATION',
});

// ==================================================
// DEFAULT HTTP ERROR MESSAGES
// ==================================================

const DEFAULT_ERROR_MESSAGES = Object.freeze({
    400: 'The request is invalid.',
    401: 'Authentication is required.',
    403: 'You do not have permission to perform this action.',
    404: 'The requested resource was not found.',
    405: 'The requested method is not allowed.',
    408: 'The request timed out.',
    409: 'The request conflicts with the current resource state.',
    410: 'The requested resource is no longer available.',
    412: 'A required precondition was not satisfied.',
    413: 'The request payload is too large.',
    415: 'The supplied media type is not supported.',
    422: 'The supplied information could not be processed.',
    423: 'The requested resource is locked.',
    429: 'Too many requests. Please try again later.',
    500: 'An unexpected server error occurred.',
    501: 'This functionality is not implemented.',
    502: 'An upstream service returned an invalid response.',
    503: 'The service is temporarily unavailable.',
    504: 'An upstream service did not respond in time.',
});

// ==================================================
// DEFAULT ERROR CODE MAPPING
// ==================================================

const DEFAULT_ERROR_CODES = Object.freeze({
    400: ERROR_CODES.BAD_REQUEST,
    401: ERROR_CODES.UNAUTHORIZED,
    403: ERROR_CODES.FORBIDDEN,
    404: ERROR_CODES.NOT_FOUND,
    405: ERROR_CODES.METHOD_NOT_ALLOWED,
    408: ERROR_CODES.REQUEST_TIMEOUT,
    409: ERROR_CODES.CONFLICT,
    410: ERROR_CODES.RESOURCE_EXPIRED,
    412: ERROR_CODES.PRECONDITION_FAILED,
    413: ERROR_CODES.PAYLOAD_TOO_LARGE,
    415: ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
    422: ERROR_CODES.UNPROCESSABLE_ENTITY,
    423: ERROR_CODES.RESOURCE_LOCKED,
    429: ERROR_CODES.TOO_MANY_REQUESTS,
    500: ERROR_CODES.INTERNAL_ERROR,
    501: ERROR_CODES.NOT_IMPLEMENTED,
    502: ERROR_CODES.BAD_GATEWAY,
    503: ERROR_CODES.SERVICE_UNAVAILABLE,
    504: ERROR_CODES.GATEWAY_TIMEOUT,
});

// ==================================================
// ERROR NORMALIZATION HELPERS
// ==================================================

function normalizeStatus(status) {
    if (
        !Number.isInteger(status)
        || status < 400
        || status > 599
    ) {
        return HTTP_STATUS.INTERNAL_SERVER_ERROR;
    }

    return status;
}

function normalizeCode(code, status) {
    if (
        typeof code === 'string'
        && /^[A-Z][A-Z0-9_]{1,127}$/.test(code)
    ) {
        return code;
    }

    return DEFAULT_ERROR_CODES[status]
        ?? ERROR_CODES.INTERNAL_ERROR;
}

function normalizeMessage(message, status) {
    if (
        typeof message === 'string'
        && message.trim()
    ) {
        return message.trim().slice(0, 1000);
    }

    return DEFAULT_ERROR_MESSAGES[status]
        ?? DEFAULT_ERROR_MESSAGES[500];
}

// ==================================================
// VALIDATION DETAIL NORMALIZATION
// ==================================================

export function normalizeValidationDetails(details) {
    if (!Array.isArray(details)) {
        return [];
    }

    return details
        .slice(0, 100)
        .filter(
            (detail) => detail
                && typeof detail === 'object',
        )
        .map((detail) => {
            const field = Array.isArray(detail.path)
                ? detail.path.map(String).join('.')
                : String(
                    detail.field
                    ?? detail.path
                    ?? '',
                );

            return {
                field: field.slice(0, 200),

                code: typeof detail.code === 'string'
                    ? detail.code.slice(0, 100)
                    : ERROR_CODES.VALIDATION_ERROR,

                message: typeof detail.message === 'string'
                    ? detail.message.slice(0, 500)
                    : 'The supplied value is invalid.',
            };
        });
}

// ==================================================
// CENTRAL API ERROR CLASS
// ==================================================

export class ApiError extends Error {
    constructor(
        statusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR,
        message,
        {
            code,
            details = null,
            cause,
            isOperational = true,
            expose,
            retryable = false,
            retryAfter = null,
        } = {},
    ) {
        const status = normalizeStatus(statusCode);

        super(
            normalizeMessage(message, status),
            { cause },
        );

        this.name = 'ApiError';

        this.status = status;
        this.statusCode = status;

        this.code = normalizeCode(code, status);

        this.details = details;

        this.isOperational =
            isOperational === true;

        this.expose = typeof expose === 'boolean'
            ? expose
            : status < 500;

        this.retryable =
            retryable === true;

        this.retryAfter =
            Number.isSafeInteger(retryAfter)
                && retryAfter >= 0
                ? retryAfter
                : null;

        Error.captureStackTrace?.(
            this,
            ApiError,
        );
    }

    // ==============================================
    // 400 - BAD REQUEST
    // ==============================================

    static badRequest(
        message,
        code = ERROR_CODES.BAD_REQUEST,
        details = null,
    ) {
        return new ApiError(
            HTTP_STATUS.BAD_REQUEST,
            message,
            {
                code,
                details,
            },
        );
    }

    // ==============================================
    // 400 - VALIDATION ERROR
    // ==============================================

    static validation(
        details = [],
        message = 'Please correct the invalid information.',
    ) {
        return new ApiError(
            HTTP_STATUS.BAD_REQUEST,
            message,
            {
                code: ERROR_CODES.VALIDATION_ERROR,

                details:
                    normalizeValidationDetails(details),
            },
        );
    }

    // ==============================================
    // 401 - UNAUTHORIZED
    // ==============================================

    static unauthorized(
        message,
        code = ERROR_CODES.UNAUTHORIZED,
    ) {
        return new ApiError(
            HTTP_STATUS.UNAUTHORIZED,
            message,
            {
                code,
            },
        );
    }

    // ==============================================
    // 403 - FORBIDDEN
    // ==============================================

    static forbidden(
        message,
        code = ERROR_CODES.FORBIDDEN,
    ) {
        return new ApiError(
            HTTP_STATUS.FORBIDDEN,
            message,
            {
                code,
            },
        );
    }

    // ==============================================
    // 404 - NOT FOUND
    // ==============================================

    static notFound(
        message,
        code = ERROR_CODES.NOT_FOUND,
    ) {
        return new ApiError(
            HTTP_STATUS.NOT_FOUND,
            message,
            {
                code,
            },
        );
    }

    // ==============================================
    // 405 - METHOD NOT ALLOWED
    // ==============================================

    static methodNotAllowed(message) {
        return new ApiError(
            HTTP_STATUS.METHOD_NOT_ALLOWED,
            message,
            {
                code: ERROR_CODES.METHOD_NOT_ALLOWED,
            },
        );
    }

    // ==============================================
    // 408 - REQUEST TIMEOUT
    // ==============================================

    static requestTimeout(message) {
        return new ApiError(
            HTTP_STATUS.REQUEST_TIMEOUT,
            message,
            {
                code: ERROR_CODES.REQUEST_TIMEOUT,
            },
        );
    }

    // ==============================================
    // 409 - CONFLICT
    // ==============================================

    static conflict(
        message,
        code = ERROR_CODES.CONFLICT,
        details = null,
    ) {
        return new ApiError(
            HTTP_STATUS.CONFLICT,
            message,
            {
                code,
                details,
            },
        );
    }

    // ==============================================
    // 410 - GONE
    // ==============================================

    static gone(
        message,
        code = ERROR_CODES.RESOURCE_EXPIRED,
    ) {
        return new ApiError(
            HTTP_STATUS.GONE,
            message,
            {
                code,
            },
        );
    }

    // ==============================================
    // 412 - PRECONDITION FAILED
    // ==============================================

    static preconditionFailed(
        message,
        code = ERROR_CODES.PRECONDITION_FAILED,
    ) {
        return new ApiError(
            HTTP_STATUS.PRECONDITION_FAILED,
            message,
            {
                code,
            },
        );
    }

    // ==============================================
    // 413 - PAYLOAD TOO LARGE
    // ==============================================

    static payloadTooLarge(
        message,
        code = ERROR_CODES.PAYLOAD_TOO_LARGE,
    ) {
        return new ApiError(
            HTTP_STATUS.PAYLOAD_TOO_LARGE,
            message,
            {
                code,
            },
        );
    }

    // ==============================================
    // 415 - UNSUPPORTED MEDIA TYPE
    // ==============================================

    static unsupportedMediaType(message) {
        return new ApiError(
            HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE,
            message,
            {
                code: ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
            },
        );
    }

    // ==============================================
    // 422 - UNPROCESSABLE ENTITY
    // ==============================================

    static unprocessable(
        message,
        code = ERROR_CODES.UNPROCESSABLE_ENTITY,
        details = null,
    ) {
        return new ApiError(
            HTTP_STATUS.UNPROCESSABLE_ENTITY,
            message,
            {
                code,
                details,
            },
        );
    }

    // ==============================================
    // 423 - LOCKED
    // ==============================================

    static locked(
        message,
        code = ERROR_CODES.RESOURCE_LOCKED,
    ) {
        return new ApiError(
            HTTP_STATUS.LOCKED,
            message,
            {
                code,
            },
        );
    }

    // ==============================================
    // 429 - TOO MANY REQUESTS
    // ==============================================

    static tooManyRequests(
        message,
        {
            code = ERROR_CODES.RATE_LIMIT_EXCEEDED,
            retryAfter = null,
        } = {},
    ) {
        return new ApiError(
            HTTP_STATUS.TOO_MANY_REQUESTS,
            message,
            {
                code,
                retryable: true,
                retryAfter,
            },
        );
    }

    // ==============================================
    // 500 - INTERNAL SERVER ERROR
    // ==============================================

    static internal(
        message,
        {
            code = ERROR_CODES.INTERNAL_ERROR,
            cause,
        } = {},
    ) {
        return new ApiError(
            HTTP_STATUS.INTERNAL_SERVER_ERROR,
            message,
            {
                code,
                cause,
                expose: false,
                isOperational: false,
            },
        );
    }

    // ==============================================
    // 501 - NOT IMPLEMENTED
    // ==============================================

    static notImplemented(message) {
        return new ApiError(
            HTTP_STATUS.NOT_IMPLEMENTED,
            message,
            {
                code: ERROR_CODES.NOT_IMPLEMENTED,
                expose: true,
            },
        );
    }

    // ==============================================
    // 502 - BAD GATEWAY
    // ==============================================

    static badGateway(
        message,
        {
            code = ERROR_CODES.BAD_GATEWAY,
            cause,
        } = {},
    ) {
        return new ApiError(
            HTTP_STATUS.BAD_GATEWAY,
            message,
            {
                code,
                cause,
                expose: false,
            },
        );
    }

    // ==============================================
    // 503 - SERVICE UNAVAILABLE
    // ==============================================

    static serviceUnavailable(
        message,
        {
            code = ERROR_CODES.SERVICE_UNAVAILABLE,
            cause,
            retryAfter = null,
            expose = false,
        } = {},
    ) {
        return new ApiError(
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            message,
            {
                code,
                cause,
                retryAfter,
                expose,
                retryable: true,
            },
        );
    }

    // ==============================================
    // 504 - GATEWAY TIMEOUT
    // ==============================================

    static gatewayTimeout(
        message,
        cause,
    ) {
        return new ApiError(
            HTTP_STATUS.GATEWAY_TIMEOUT,
            message,
            {
                code: ERROR_CODES.GATEWAY_TIMEOUT,
                cause,
                expose: false,
            },
        );
    }

    // ==============================================
    // FEATURE DISABLED
    // ==============================================

    static featureDisabled(
        message = 'This feature is currently unavailable.',
        code = ERROR_CODES.FEATURE_DISABLED,
    ) {
        return new ApiError(
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            message,
            {
                code,
                expose: true,
            },
        );
    }

    // ==============================================
    // MAINTENANCE MODE
    // ==============================================

    static maintenance(
        message = 'The service is temporarily undergoing maintenance.',
        retryAfter = null,
    ) {
        return new ApiError(
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            message,
            {
                code: ERROR_CODES.MAINTENANCE_MODE,
                expose: true,
                retryable: true,
                retryAfter,
            },
        );
    }
}

// ==================================================
// DATABASE ERROR MAPPING
// ==================================================

const DATABASE_ERROR_MAP = Object.freeze({
    DATABASE_UNAVAILABLE: {
        status: 503,
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'The service is temporarily unavailable.',
        retryable: true,
    },

    DATABASE_DUPLICATE_ENTRY: {
        status: 409,
        code: ERROR_CODES.DATABASE_DUPLICATE_ENTRY,
        message: 'The supplied information conflicts with an existing record.',
    },

    DATABASE_REFERENCE_NOT_FOUND: {
        status: 409,
        code: ERROR_CODES.DATABASE_REFERENCE_NOT_FOUND,
        message: 'A required related record does not exist.',
    },

    DATABASE_REFERENCE_CONFLICT: {
        status: 409,
        code: ERROR_CODES.DATABASE_REFERENCE_CONFLICT,
        message: 'The resource is currently associated with another record.',
    },

    DATABASE_CONSTRAINT_ERROR: {
        status: 422,
        code: ERROR_CODES.DATABASE_CONSTRAINT_ERROR,
        message: 'The supplied information violates a data constraint.',
    },

    DATABASE_TRANSACTION_CONFLICT: {
        status: 409,
        code: ERROR_CODES.DATABASE_TRANSACTION_CONFLICT,
        message: 'The resource was modified by another operation.',
        retryable: true,
    },

    DATABASE_COMMIT_UNCONFIRMED: {
        status: 503,
        code: ERROR_CODES.DATABASE_COMMIT_UNCONFIRMED,
        message: 'The operation outcome could not be confirmed.',
        retryable: false,
    },

    DATABASE_SHUTTING_DOWN: {
        status: 503,
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'The service is temporarily unavailable.',
        retryable: true,
    },
});

// ==================================================
// SESSION ERROR MAPPING
// ==================================================

const SESSION_ERROR_MAP = Object.freeze({
    SESSION_REQUIRED: {
        status: 401,
        code: ERROR_CODES.SESSION_REQUIRED,
        message: 'A valid session is required.',
    },

    SESSION_STORE_UNAVAILABLE: {
        status: 503,
        code: ERROR_CODES.SESSION_STORE_UNAVAILABLE,
        message: 'Session management is temporarily unavailable.',
    },

    SESSION_STORE_SHUTTING_DOWN: {
        status: 503,
        code: ERROR_CODES.SESSION_STORE_UNAVAILABLE,
        message: 'Session management is temporarily unavailable.',
    },

    SESSION_MIDDLEWARE_UNAVAILABLE: {
        status: 503,
        code: ERROR_CODES.SESSION_STORE_UNAVAILABLE,
        message: 'Session management is temporarily unavailable.',
    },

    AUTH_DISABLED: {
        status: 503,
        code: ERROR_CODES.AUTH_DISABLED,
        message: 'Authentication is currently unavailable.',
    },
});

// ==================================================
// ERROR IDENTIFICATION
// ==================================================

export function isApiError(error) {
    return error instanceof ApiError;
}

export function isOperationalError(error) {
    return (
        isApiError(error)
        && error.isOperational === true
    );
}

export function isClientError(error) {
    const status = error?.statusCode;

    return (
        Number.isInteger(status)
        && status >= 400
        && status < 500
    );
}

export function isServerError(error) {
    const status = error?.statusCode;

    return (
        Number.isInteger(status)
        && status >= 500
        && status <= 599
    );
}

// ==================================================
// CONVERT MAPPED ERRORS
// ==================================================

function createMappedError(mapping, cause) {
    return new ApiError(
        mapping.status,
        mapping.message,
        {
            code: mapping.code,
            cause,

            expose: true,

            retryable:
                mapping.retryable === true,
        },
    );
}

// ==================================================
// ZOD VALIDATION ERRORS
// ==================================================

function isZodValidationError(error) {
    return (
        error?.name === 'ZodError'
        && Array.isArray(error.issues)
    );
}

export function fromZodError(error) {
    return ApiError.validation(
        error?.issues ?? [],
    );
}

// ==================================================
// NORMALIZE EXTERNAL ERRORS
// ==================================================

export function normalizeApiError(error) {
    // Already standardized.

    if (isApiError(error)) {
        return error;
    }

    // Zod validation errors.

    if (isZodValidationError(error)) {
        return fromZodError(error);
    }

    // Malformed JSON from Express.

    if (error?.type === 'entity.parse.failed') {
        return ApiError.badRequest(
            'The request contains malformed JSON.',
            ERROR_CODES.INVALID_JSON,
        );
    }

    // Oversized request payload.

    if (error?.type === 'entity.too.large') {
        return ApiError.payloadTooLarge();
    }

    // Unsupported content encoding or charset.

    if (
        error?.type === 'encoding.unsupported'
        || error?.type === 'charset.unsupported'
    ) {
        return ApiError.unsupportedMediaType();
    }

    // Aborted request.

    if (error?.type === 'request.aborted') {
        return ApiError.badRequest(
            'The request was interrupted.',
            ERROR_CODES.INVALID_REQUEST,
        );
    }

    // CORS errors from config/cors.js.

    if (
        error?.name === 'CorsError'
        && error?.code === ERROR_CODES.CORS_ORIGIN_NOT_ALLOWED
    ) {
        return ApiError.forbidden(
            'The request origin is not permitted.',
            ERROR_CODES.CORS_ORIGIN_NOT_ALLOWED,
        );
    }

    // Database errors from config/database.js.

    if (error?.name === 'DatabaseError') {
        const mapping = Object.hasOwn(
            DATABASE_ERROR_MAP,
            error.code,
        )
            ? DATABASE_ERROR_MAP[error.code]
            : null;

        if (mapping) {
            return createMappedError(
                mapping,
                error,
            );
        }

        return ApiError.internal(
            'A database operation failed.',
            {
                code: ERROR_CODES.DATABASE_ERROR,
                cause: error,
            },
        );
    }

    // Session errors from config/session.js.

    if (error?.name === 'SessionError') {
        const mapping = Object.hasOwn(
            SESSION_ERROR_MAP,
            error.code,
        )
            ? SESSION_ERROR_MAP[error.code]
            : null;

        if (mapping) {
            return createMappedError(
                mapping,
                error,
            );
        }

        const status = normalizeStatus(
            error.statusCode ?? error.status,
        );

        return new ApiError(
            status,
            undefined,
            {
                cause: error,
                expose: false,
            },
        );
    }

    // Known HTTP errors from external middleware.
    // Do not expose arbitrary third-party messages.

    const status = error?.statusCode
        ?? error?.status;

    if (
        Number.isInteger(status)
        && status >= 400
        && status < 500
    ) {
        return new ApiError(
            status,
            undefined,
            {
                cause: error,
                expose: true,
            },
        );
    }

    // Unknown programming and runtime errors.

    return ApiError.internal(
        'An unexpected server error occurred.',
        {
            cause: error,
        },
    );
}

// ==================================================
// PUBLIC ERROR RESPONSE
// ==================================================

export function serializeApiError(
    error,
    {
        requestId = null,
    } = {},
) {
    const normalized = normalizeApiError(error);

    const message = normalized.expose
        ? normalized.message
        : DEFAULT_ERROR_MESSAGES[
            normalized.statusCode
        ] ?? DEFAULT_ERROR_MESSAGES[500];

    return {
        success: false,

        error: {
            code: normalized.expose
                ? normalized.code
                : DEFAULT_ERROR_CODES[
                    normalized.statusCode
                ] ?? ERROR_CODES.INTERNAL_ERROR,

            message,

            details:
                normalized.expose
                    && normalized.code === ERROR_CODES.VALIDATION_ERROR
                    ? normalizeValidationDetails(
                        normalized.details,
                    )
                    : null,
        },

        requestId: typeof requestId === 'string'
            ? requestId
            : null,
    };
}

// ==================================================
// SAFE ERROR LOGGING SUMMARY
// ==================================================

export function getErrorSummary(error) {
    const normalized = normalizeApiError(error);

    return {
        name: normalized.name,

        code: normalized.code,

        statusCode: normalized.statusCode,

        isOperational: normalized.isOperational,

        retryable: normalized.retryable,

        retryAfter: normalized.retryAfter,

        originalErrorName:
            normalized.cause?.name ?? null,
    };
}

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default ApiError;
