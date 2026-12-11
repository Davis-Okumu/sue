import {
    authConfig,
    sessionConfig,
} from '../config/env.js';

import {
    SESSION_KEYS,
    getSessionCustomerId,
    isAuthenticatedSession,
    getSessionMetadata,
    updateSessionActivity,
    destroySession,
} from '../config/session.js';

import {
    ApiError,
} from '../utils/api-error.js';

import {
    asyncHandler,
} from '../utils/async-handler.js';

// ==================================================
// AUTHENTICATION CONSTANTS
// ==================================================

export const AUTHENTICATION_ERROR_CODES = Object.freeze({
    AUTH_DISABLED: 'AUTH_DISABLED',

    AUTH_REQUIRED: 'AUTH_REQUIRED',

    INVALID_SESSION: 'INVALID_SESSION',

    SESSION_EXPIRED: 'SESSION_EXPIRED',

    SESSION_REVOKED: 'SESSION_REVOKED',

    CUSTOMER_NOT_FOUND: 'CUSTOMER_NOT_FOUND',

    ACCOUNT_SUSPENDED: 'ACCOUNT_SUSPENDED',

    ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',

    ACCOUNT_DEACTIVATED: 'ACCOUNT_DEACTIVATED',

    EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',

    PHONE_NOT_VERIFIED: 'PHONE_NOT_VERIFIED',

    AUTH_UNAVAILABLE: 'AUTH_UNAVAILABLE',
});

// ==================================================
// CUSTOMER ACCOUNT STATUSES
// ==================================================

export const CUSTOMER_ACCOUNT_STATUSES = Object.freeze({
    ACTIVE: 'active',

    PENDING: 'pending',

    SUSPENDED: 'suspended',

    LOCKED: 'locked',

    DEACTIVATED: 'deactivated',

    DELETED: 'deleted',
});

// ==================================================
// AUTHENTICATION CONFIGURATION ERROR
// ==================================================

export class AuthenticationConfigurationError extends Error {
    constructor(message) {
        super(message);

        this.name =
            'AuthenticationConfigurationError';

        this.code =
            'INVALID_AUTHENTICATION_CONFIGURATION';

        Error.captureStackTrace?.(
            this,
            AuthenticationConfigurationError,
        );
    }
}

// ==================================================
// CUSTOMER AUTHENTICATION RESOLVER
// ==================================================

let customerAuthResolver = null;

// ==================================================
// REGISTER CUSTOMER RESOLVER
// ==================================================

export function configureCustomerAuthResolver(
    resolver,
) {
    if (typeof resolver !== 'function') {
        throw new AuthenticationConfigurationError(
            'The customer authentication resolver must be a function.',
        );
    }

    if (
        customerAuthResolver
        && customerAuthResolver !== resolver
    ) {
        throw new AuthenticationConfigurationError(
            'The customer authentication resolver has already been configured.',
        );
    }

    customerAuthResolver = resolver;
}

// ==================================================
// RESOLVER AVAILABILITY
// ==================================================

export function hasCustomerAuthResolver() {
    return typeof customerAuthResolver === 'function';
}

// ==================================================
// CUSTOMER IDENTIFIER NORMALIZATION
// ==================================================

export function normalizeAuthCustomerId(value) {
    if (typeof value === 'bigint') {
        if (value <= 0n) {
            return null;
        }

        value = value.toString();
    }

    if (typeof value === 'number') {
        if (
            !Number.isSafeInteger(value)
            || value <= 0
        ) {
            return null;
        }

        value = String(value);
    }

    if (
        typeof value !== 'string'
        || !value
        || value.length > 128
        || !/^[A-Za-z0-9_-]+$/.test(value)
    ) {
        return null;
    }

    if (
        /^-?\d+$/.test(value)
        && BigInt(value) <= 0n
    ) {
        return null;
    }

    return value;
}

// ==================================================
// AUTHENTICATION VERSION NORMALIZATION
// ==================================================

export function normalizeAuthVersion(value) {
    if (
        typeof value === 'string'
        && /^\d+$/.test(value)
    ) {
        value = Number(value);
    }

    if (
        !Number.isSafeInteger(value)
        || value < 1
    ) {
        return null;
    }

    return value;
}

// ==================================================
// DATE NORMALIZATION
// ==================================================

function normalizeTimestamp(value) {
    if (
        value === null
        || value === undefined
        || value === ''
    ) {
        return null;
    }

    const timestamp =
        typeof value === 'number'
            ? value
            : new Date(value).getTime();

    return Number.isFinite(timestamp)
        ? timestamp
        : null;
}

// ==================================================
// BOOLEAN NORMALIZATION
// ==================================================

function normalizeBoolean(value) {
    return (
        value === true
        || value === 1
        || value === '1'
    );
}

// ==================================================
// AUTHENTICATION FEATURE AVAILABILITY
// ==================================================

export function assertAuthenticationEnabled() {
    if (!authConfig.enabled) {
        throw ApiError.featureDisabled(
            'Customer authentication is currently unavailable.',

            AUTHENTICATION_ERROR_CODES.AUTH_DISABLED,
        );
    }
}

// ==================================================
// SESSION AUTHENTICATION MARKERS
// ==================================================

export function hasCustomerSessionMarkers(req) {
    const currentSession = req?.session;

    if (!currentSession) {
        return false;
    }

    return [
        SESSION_KEYS.CUSTOMER_ID,
        SESSION_KEYS.AUTHENTICATED_AT,
        SESSION_KEYS.AUTH_VERSION,
    ].some((key) => (
        Object.hasOwn(currentSession, key)
    ));
}

// ==================================================
// SESSION EXPIRATION VALIDATION
// ==================================================

export function isCustomerSessionExpired(
    req,
    now = Date.now(),
) {
    const currentSession =
        req?.session;

    if (!currentSession) {
        return true;
    }

    const authenticatedAt =
        normalizeTimestamp(
            currentSession[
                SESSION_KEYS.AUTHENTICATED_AT
            ],
        );

    const lastActivityAt =
        normalizeTimestamp(
            currentSession[
                SESSION_KEYS.LAST_ACTIVITY_AT
            ],
        );

    if (
        authenticatedAt === null
        || lastActivityAt === null
        || authenticatedAt > now
        || lastActivityAt > now
        || lastActivityAt < authenticatedAt
    ) {
        return true;
    }

    const rememberMe =
        currentSession[
            SESSION_KEYS.REMEMBER_ME
        ] === true;

    const maximumIdleTime =
        rememberMe
            ? sessionConfig.rememberMeMaxAgeMs
            : sessionConfig.maxAgeMs;

    if (
        now - lastActivityAt
        >= maximumIdleTime
    ) {
        return true;
    }

    const cookieExpiration =
        normalizeTimestamp(
            currentSession.cookie?.expires,
        );

    if (
        cookieExpiration !== null
        && cookieExpiration <= now
    ) {
        return true;
    }

    return false;
}

// ==================================================
// SESSION AUTHENTICATION VERSION
// ==================================================

export function getSessionAuthVersion(req) {
    return normalizeAuthVersion(
        req?.session?.[
            SESSION_KEYS.AUTH_VERSION
        ],
    );
}

// ==================================================
// CUSTOMER AUTHENTICATION RECORD
// ==================================================

export async function resolveCustomerAuthRecord(
    customerId,
) {
    const normalizedId =
        normalizeAuthCustomerId(customerId);

    if (!normalizedId) {
        throw ApiError.unauthorized(
            'The customer session is invalid.',

            AUTHENTICATION_ERROR_CODES.INVALID_SESSION,
        );
    }

    if (!hasCustomerAuthResolver()) {
        throw ApiError.serviceUnavailable(
            'Customer authentication is temporarily unavailable.',
            {
                code:
                    AUTHENTICATION_ERROR_CODES.AUTH_UNAVAILABLE,

                expose: true,
            },
        );
    }

    const customer =
        await customerAuthResolver(
            normalizedId,
        );

    return customer ?? null;
}

// ==================================================
// CUSTOMER ACCOUNT STATUS
// ==================================================

export function assertCustomerAccountStatus(
    customer,
) {
    if (!customer) {
        throw ApiError.unauthorized(
            'The customer session is no longer valid.',

            AUTHENTICATION_ERROR_CODES.CUSTOMER_NOT_FOUND,
        );
    }

    switch (customer.status) {
        case CUSTOMER_ACCOUNT_STATUSES.ACTIVE:
            return;

        case CUSTOMER_ACCOUNT_STATUSES.SUSPENDED:
            throw ApiError.forbidden(
                'This customer account has been suspended.',

                AUTHENTICATION_ERROR_CODES.ACCOUNT_SUSPENDED,
            );

        case CUSTOMER_ACCOUNT_STATUSES.LOCKED:
            throw ApiError.forbidden(
                'This customer account is currently locked.',

                AUTHENTICATION_ERROR_CODES.ACCOUNT_LOCKED,
            );

        case CUSTOMER_ACCOUNT_STATUSES.DEACTIVATED:
        case CUSTOMER_ACCOUNT_STATUSES.DELETED:
            throw ApiError.forbidden(
                'This customer account is unavailable.',

                AUTHENTICATION_ERROR_CODES.ACCOUNT_DEACTIVATED,
            );

        case CUSTOMER_ACCOUNT_STATUSES.PENDING:
            throw ApiError.forbidden(
                'This customer account is not yet active.',

                AUTHENTICATION_ERROR_CODES.EMAIL_NOT_VERIFIED,
            );

        default:
            throw ApiError.forbidden(
                'This customer account is unavailable.',

                AUTHENTICATION_ERROR_CODES.ACCOUNT_DEACTIVATED,
            );
    }
}

// ==================================================
// AUTHENTICATION VERSION VALIDATION
// ==================================================

export function assertCustomerAuthVersion(
    req,
    customer,
) {
    const sessionVersion =
        getSessionAuthVersion(req);

    const customerVersion =
        normalizeAuthVersion(
            customer?.authVersion
            ?? customer?.auth_version,
        );

    if (
        sessionVersion === null
        || customerVersion === null
        || sessionVersion !== customerVersion
    ) {
        throw ApiError.unauthorized(
            'Your session is no longer valid. Please sign in again.',

            AUTHENTICATION_ERROR_CODES.SESSION_REVOKED,
        );
    }
}

// ==================================================
// CUSTOMER EMAIL VERIFICATION
// ==================================================

export function isCustomerEmailVerified(
    customer,
) {
    return (
        normalizeBoolean(
            customer?.emailVerified
            ?? customer?.email_verified,
        )
        || normalizeTimestamp(
            customer?.emailVerifiedAt
            ?? customer?.email_verified_at,
        ) !== null
    );
}

// ==================================================
// CUSTOMER PHONE VERIFICATION
// ==================================================

export function isCustomerPhoneVerified(
    customer,
) {
    return (
        normalizeBoolean(
            customer?.phoneVerified
            ?? customer?.phone_verified,
        )
        || normalizeTimestamp(
            customer?.phoneVerifiedAt
            ?? customer?.phone_verified_at,
        ) !== null
    );
}

// ==================================================
// SAFE CUSTOMER IDENTITY
// ==================================================

export function buildAuthenticatedCustomer(
    customer,
) {
    const id =
        normalizeAuthCustomerId(
            customer?.id,
        );

    if (!id) {
        throw ApiError.internal(
            'The authentication resolver returned an invalid customer identifier.',
        );
    }

    return Object.freeze({
        id,

        publicId:
            customer.publicId
            ?? customer.public_id
            ?? null,

        firstName:
            customer.firstName
            ?? customer.first_name
            ?? null,

        lastName:
            customer.lastName
            ?? customer.last_name
            ?? null,

        email:
            customer.email
            ?? null,

        status:
            customer.status,

        emailVerified:
            isCustomerEmailVerified(
                customer,
            ),

        phoneVerified:
            isCustomerPhoneVerified(
                customer,
            ),
    });
}

// ==================================================
// CLEAR REQUEST AUTHENTICATION
// ==================================================

export function clearRequestAuthentication(
    req,
    res,
) {
    req.customer = null;

    req.customerId = null;

    req.auth = null;

    if (res?.locals) {
        res.locals.customerId = null;

        res.locals.authenticated = false;
    }
}

// ==================================================
// ATTACH AUTHENTICATED CUSTOMER
// ==================================================

export function attachAuthenticatedCustomer(
    req,
    res,
    customer,
) {
    const identity =
        buildAuthenticatedCustomer(
            customer,
        );

    req.customer =
        identity;

    req.customerId =
        identity.id;

    req.auth = Object.freeze({
        authenticated: true,

        type: 'customer',

        customerId:
            identity.id,

        authVersion:
            getSessionAuthVersion(req),
    });

    res.locals.customerId =
        identity.id;

    res.locals.authenticated =
        true;

    return identity;
}

// ==================================================
// INVALIDATE CUSTOMER SESSION
// ==================================================

export async function invalidateCustomerSession(
    req,
    res,
) {
    clearRequestAuthentication(
        req,
        res,
    );

    await destroySession(
        req,
        res,
    );
}

// ==================================================
// SESSION VALIDATION
// ==================================================

export function assertCustomerSession(req) {
    if (!isAuthenticatedSession(req)) {
        throw ApiError.unauthorized(
            'Please sign in to continue.',

            AUTHENTICATION_ERROR_CODES.AUTH_REQUIRED,
        );
    }

    const customerId =
        normalizeAuthCustomerId(
            getSessionCustomerId(req),
        );

    if (!customerId) {
        throw ApiError.unauthorized(
            'The customer session is invalid.',

            AUTHENTICATION_ERROR_CODES.INVALID_SESSION,
        );
    }

    if (isCustomerSessionExpired(req)) {
        throw ApiError.unauthorized(
            'Your session has expired. Please sign in again.',

            AUTHENTICATION_ERROR_CODES.SESSION_EXPIRED,
        );
    }

    if (getSessionAuthVersion(req) === null) {
        throw ApiError.unauthorized(
            'The customer session is invalid.',

            AUTHENTICATION_ERROR_CODES.INVALID_SESSION,
        );
    }

    return customerId;
}

// ==================================================
// SESSION INVALIDATION ERRORS
// ==================================================

const invalidatingErrorCodes = new Set([
    AUTHENTICATION_ERROR_CODES.AUTH_REQUIRED,

    AUTHENTICATION_ERROR_CODES.INVALID_SESSION,

    AUTHENTICATION_ERROR_CODES.SESSION_EXPIRED,

    AUTHENTICATION_ERROR_CODES.SESSION_REVOKED,

    AUTHENTICATION_ERROR_CODES.CUSTOMER_NOT_FOUND,

    AUTHENTICATION_ERROR_CODES.ACCOUNT_SUSPENDED,

    AUTHENTICATION_ERROR_CODES.ACCOUNT_LOCKED,

    AUTHENTICATION_ERROR_CODES.ACCOUNT_DEACTIVATED,
]);

export function shouldInvalidateCustomerSession(
    error,
) {
    return invalidatingErrorCodes.has(
        error?.code,
    );
}

// ==================================================
// RESOLVE AUTHENTICATED CUSTOMER
// ==================================================

export async function resolveAuthenticatedCustomer(
    req,
    res,
) {
    assertAuthenticationEnabled();

    try {
        const customerId =
            assertCustomerSession(req);

        const customer =
            await resolveCustomerAuthRecord(
                customerId,
            );

        assertCustomerAccountStatus(
            customer,
        );

        const resolvedId =
            normalizeAuthCustomerId(
                customer.id,
            );

        if (resolvedId !== customerId) {
            throw ApiError.internal(
                'The authentication resolver returned an inconsistent customer identifier.',
            );
        }

        assertCustomerAuthVersion(
            req,
            customer,
        );

        await updateSessionActivity(req);

        return attachAuthenticatedCustomer(
            req,
            res,
            customer,
        );
    } catch (error) {
        clearRequestAuthentication(
            req,
            res,
        );

        if (
            hasCustomerSessionMarkers(req)
            && shouldInvalidateCustomerSession(error)
        ) {
            await invalidateCustomerSession(
                req,
                res,
            );
        }

        throw error;
    }
}

// ==================================================
// REQUIRED CUSTOMER AUTHENTICATION
// ==================================================

export const authenticate = asyncHandler(
    async (req, res, next) => {
        clearRequestAuthentication(
            req,
            res,
        );

        await resolveAuthenticatedCustomer(
            req,
            res,
        );

        return next();
    },
);

// ==================================================
// AUTHENTICATION AVAILABILITY
// ==================================================

export function isCustomerAuthenticated(req) {
    return Boolean(
        req?.auth?.authenticated === true
        && req.auth.type === 'customer'
        && req.customer
        && req.customerId
        && req.customer.id === req.customerId
        && req.auth.customerId === req.customerId,
    );
}

// ==================================================
// GET AUTHENTICATED CUSTOMER
// ==================================================

export function getAuthenticatedCustomer(req) {
    if (!isCustomerAuthenticated(req)) {
        throw ApiError.unauthorized(
            'Please sign in to continue.',

            AUTHENTICATION_ERROR_CODES.AUTH_REQUIRED,
        );
    }

    return req.customer;
}

// ==================================================
// GET AUTHENTICATED CUSTOMER ID
// ==================================================

export function getAuthenticatedCustomerId(req) {
    return getAuthenticatedCustomer(req).id;
}

// ==================================================
// REQUIRE VERIFIED EMAIL
// ==================================================

export function requireVerifiedEmail(
    req,
    _res,
    next,
) {
    try {
        const customer =
            getAuthenticatedCustomer(req);

        if (!customer.emailVerified) {
            throw ApiError.forbidden(
                'Please verify your email address to continue.',

                AUTHENTICATION_ERROR_CODES.EMAIL_NOT_VERIFIED,
            );
        }

        return next();
    } catch (error) {
        return next(error);
    }
}

// ==================================================
// REQUIRE VERIFIED PHONE
// ==================================================

export function requireVerifiedPhone(
    req,
    _res,
    next,
) {
    try {
        const customer =
            getAuthenticatedCustomer(req);

        if (!customer.phoneVerified) {
            throw ApiError.forbidden(
                'Please verify your phone number to continue.',

                AUTHENTICATION_ERROR_CODES.PHONE_NOT_VERIFIED,
            );
        }

        return next();
    } catch (error) {
        return next(error);
    }
}

// ==================================================
// AUTHENTICATION SUMMARY
// ==================================================

export function getAuthenticationSummary(req) {
    if (!isCustomerAuthenticated(req)) {
        return {
            authenticated: false,

            customer: null,

            session: null,
        };
    }

    return {
        authenticated: true,

        customer:
            getAuthenticatedCustomer(req),

        session:
            getSessionMetadata(req),
    };
}

// ==================================================
// AUTHENTICATION CONFIGURATION SUMMARY
// ==================================================

export function getAuthenticationConfiguration() {
    return {
        enabled:
            authConfig.enabled,

        strategy:
            'server-side-session',

        customerResolverConfigured:
            hasCustomerAuthResolver(),

        accountStatusValidation:
            true,

        authVersionValidation:
            true,

        idleSessionExpiration:
            true,

        absoluteSessionExpiration:
            false,

        sessionActivityTracking:
            true,

        invalidSessionDestruction:
            true,

        emailVerificationEnabled:
            authConfig.emailVerification.enabled,

        phoneVerificationEnabled:
            authConfig.phoneVerificationEnabled,

        standardSessionMaxAgeMs:
            sessionConfig.maxAgeMs,

        rememberedSessionMaxAgeMs:
            sessionConfig.rememberMeMaxAgeMs,

        bearerTokenAuthentication:
            false,
    };
}

// ==================================================
// CENTRAL AUTHENTICATION MANAGER
// ==================================================

export const authenticationManager = Object.freeze({
    middleware:
        authenticate,

    configureResolver:
        configureCustomerAuthResolver,

    hasResolver:
        hasCustomerAuthResolver,

    resolveCustomer:
        resolveAuthenticatedCustomer,

    resolveCustomerRecord:
        resolveCustomerAuthRecord,

    isAuthenticated:
        isCustomerAuthenticated,

    getCustomer:
        getAuthenticatedCustomer,

    getCustomerId:
        getAuthenticatedCustomerId,

    getSummary:
        getAuthenticationSummary,

    getConfiguration:
        getAuthenticationConfiguration,

    requireVerifiedEmail,

    requireVerifiedPhone,

    invalidateSession:
        invalidateCustomerSession,

    clearAuthentication:
        clearRequestAuthentication,
});

// ==================================================
// NAMED ALIAS
// ==================================================

export const authenticateCustomer =
    authenticate;

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default authenticate;
