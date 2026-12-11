import {
    authConfig,
    cartConfig,
} from '../config/env.js';

import {
    SESSION_KEYS,
} from '../config/session.js';

import {
    AUTHENTICATION_ERROR_CODES,
    hasCustomerSessionMarkers,
    resolveAuthenticatedCustomer,
    clearRequestAuthentication,
    isCustomerAuthenticated,
    getAuthenticatedCustomer,
    getAuthenticatedCustomerId,
} from './authenticate.js';

import {
    ApiError,
} from '../utils/api-error.js';

import {
    asyncHandler,
} from '../utils/async-handler.js';

// ==================================================
// OPTIONAL AUTHENTICATION CONSTANTS
// ==================================================

export const VISITOR_TYPES = Object.freeze({
    GUEST: 'guest',

    CUSTOMER: 'customer',
});

export const OPTIONAL_AUTH_STATUSES = Object.freeze({
    ANONYMOUS: 'anonymous',

    AUTHENTICATED: 'authenticated',

    SESSION_REJECTED: 'session_rejected',

    AUTH_DISABLED: 'auth_disabled',
});

// ==================================================
// RECOVERABLE AUTHENTICATION ERRORS
// ==================================================

const recoverableAuthenticationErrors = new Set([
    AUTHENTICATION_ERROR_CODES.AUTH_REQUIRED,

    AUTHENTICATION_ERROR_CODES.INVALID_SESSION,

    AUTHENTICATION_ERROR_CODES.SESSION_EXPIRED,

    AUTHENTICATION_ERROR_CODES.SESSION_REVOKED,

    AUTHENTICATION_ERROR_CODES.CUSTOMER_NOT_FOUND,
]);

// ==================================================
// CHECK RECOVERABLE AUTHENTICATION ERROR
// ==================================================

export function isRecoverableAuthenticationError(
    error,
) {
    return (
        error instanceof ApiError
        && error.statusCode === 401
        && recoverableAuthenticationErrors.has(
            error.code,
        )
    );
}

// ==================================================
// BUILD GUEST VISITOR
// ==================================================

export function buildGuestVisitor({
    authenticationStatus =
    OPTIONAL_AUTH_STATUSES.ANONYMOUS,
} = {}) {
    return Object.freeze({
        type:
            VISITOR_TYPES.GUEST,

        authenticated:
            false,

        isGuest:
            true,

        customerId:
            null,

        authenticationStatus,
    });
}

// ==================================================
// BUILD AUTHENTICATED VISITOR
// ==================================================

export function buildCustomerVisitor(req) {
    const customerId =
        getAuthenticatedCustomerId(req);

    return Object.freeze({
        type:
            VISITOR_TYPES.CUSTOMER,

        authenticated:
            true,

        isGuest:
            false,

        customerId,

        authenticationStatus:
            OPTIONAL_AUTH_STATUSES.AUTHENTICATED,
    });
}

// ==================================================
// ATTACH VISITOR CONTEXT
// ==================================================

export function attachVisitorContext(
    req,
    res,
    visitor,
) {
    req.visitor =
        visitor;

    res.locals.visitorType =
        visitor.type;

    res.locals.isGuest =
        visitor.isGuest;

    res.locals.authenticated =
        visitor.authenticated;

    return visitor;
}

// ==================================================
// ATTACH GUEST CONTEXT
// ==================================================

export function attachGuestContext(
    req,
    res,
    {
        authenticationStatus =
        OPTIONAL_AUTH_STATUSES.ANONYMOUS,
    } = {},
) {
    clearRequestAuthentication(
        req,
        res,
    );

    const visitor =
        buildGuestVisitor({
            authenticationStatus,
        });

    return attachVisitorContext(
        req,
        res,
        visitor,
    );
}

// ==================================================
// ATTACH CUSTOMER CONTEXT
// ==================================================

export function attachCustomerContext(
    req,
    res,
) {
    const visitor =
        buildCustomerVisitor(req);

    return attachVisitorContext(
        req,
        res,
        visitor,
    );
}

// ==================================================
// CLEAR VISITOR CONTEXT
// ==================================================

export function clearVisitorContext(
    req,
    res,
) {
    clearRequestAuthentication(
        req,
        res,
    );

    req.visitor = null;

    res.locals.visitorType = null;

    res.locals.isGuest = false;
}

// ==================================================
// RESOLVE OPTIONAL AUTHENTICATION
// ==================================================

export async function resolveOptionalAuthentication(
    req,
    res,
    {
        allowExpiredSessionAsGuest = true,
    } = {},
) {
    clearVisitorContext(
        req,
        res,
    );

    // Authentication may be disabled during
    // initial backend development.

    if (!authConfig.enabled) {
        return attachGuestContext(
            req,
            res,
            {
                authenticationStatus:
                    OPTIONAL_AUTH_STATUSES.AUTH_DISABLED,
            },
        );
    }

    // Requests without customer session markers
    // are treated as anonymous visitors.

    if (!hasCustomerSessionMarkers(req)) {
        return attachGuestContext(
            req,
            res,
        );
    }

    try {
        // Reuse the complete authentication
        // pipeline from authenticate.js.

        await resolveAuthenticatedCustomer(
            req,
            res,
        );

        return attachCustomerContext(
            req,
            res,
        );
    } catch (error) {
        clearVisitorContext(
            req,
            res,
        );

        const method =
            String(req.method ?? '').toUpperCase();

        const isReadOnlyRequest =
            method === 'GET'
            || method === 'HEAD';

        // Only read-only requests may fall back
        // to anonymous access after session rejection.
        //
        // Mutating requests must not silently switch
        // from customer ownership to guest ownership.

        if (
            allowExpiredSessionAsGuest
            && isReadOnlyRequest
            && isRecoverableAuthenticationError(error)
        ) {
            return attachGuestContext(
                req,
                res,
                {
                    authenticationStatus:
                        OPTIONAL_AUTH_STATUSES.SESSION_REJECTED,
                },
            );
        }

        // Suspended accounts, database failures,
        // resolver failures and unexpected errors
        // must not be silently ignored.

        throw error;
    }
}

// ==================================================
// CREATE OPTIONAL AUTHENTICATION MIDDLEWARE
// ==================================================

export function createOptionalAuthMiddleware({
    allowExpiredSessionAsGuest = true,
} = {}) {
    if (
        typeof allowExpiredSessionAsGuest
        !== 'boolean'
    ) {
        throw new TypeError(
            'allowExpiredSessionAsGuest must be a boolean.',
        );
    }

    return asyncHandler(
        async (req, res, next) => {
            await resolveOptionalAuthentication(
                req,
                res,
                {
                    allowExpiredSessionAsGuest,
                },
            );

            return next();
        },
    );
}

// ==================================================
// DEFAULT OPTIONAL AUTHENTICATION
// ==================================================

export const optionalAuth =
    createOptionalAuthMiddleware();

// ==================================================
// STRICT OPTIONAL AUTHENTICATION
// ==================================================

export const strictOptionalAuth =
    createOptionalAuthMiddleware({
        allowExpiredSessionAsGuest: false,
    });

// ==================================================
// CHECK VISITOR CONTEXT
// ==================================================

export function hasVisitorContext(req) {
    const visitor =
        req?.visitor;

    if (!visitor) {
        return false;
    }

    if (
        visitor.type
        === VISITOR_TYPES.GUEST
    ) {
        return (
            visitor.authenticated === false
            && visitor.isGuest === true
            && visitor.customerId === null
        );
    }

    if (
        visitor.type
        === VISITOR_TYPES.CUSTOMER
    ) {
        return (
            visitor.authenticated === true
            && visitor.isGuest === false
            && isCustomerAuthenticated(req)
            && visitor.customerId === req.customerId
        );
    }

    return false;
}

// ==================================================
// GET VISITOR CONTEXT
// ==================================================

export function getVisitorContext(req) {
    if (!hasVisitorContext(req)) {
        throw ApiError.internal(
            'Visitor context has not been initialized.',
        );
    }

    return req.visitor;
}

// ==================================================
// CHECK GUEST VISITOR
// ==================================================

export function isGuestVisitor(req) {
    return (
        hasVisitorContext(req)
        && req.visitor.type === VISITOR_TYPES.GUEST
    );
}

// ==================================================
// CHECK CUSTOMER VISITOR
// ==================================================

export function isCustomerVisitor(req) {
    return (
        hasVisitorContext(req)
        && req.visitor.type === VISITOR_TYPES.CUSTOMER
        && isCustomerAuthenticated(req)
    );
}

// ==================================================
// GET OPTIONAL CUSTOMER
// ==================================================

export function getOptionalCustomer(req) {
    if (!isCustomerVisitor(req)) {
        return null;
    }

    return getAuthenticatedCustomer(req);
}

// ==================================================
// GET OPTIONAL CUSTOMER IDENTIFIER
// ==================================================

export function getOptionalCustomerId(req) {
    if (!isCustomerVisitor(req)) {
        return null;
    }

    return getAuthenticatedCustomerId(req);
}

// ==================================================
// GET VISITOR TYPE
// ==================================================

export function getVisitorType(req) {
    return getVisitorContext(req).type;
}

// ==================================================
// GUEST CART AVAILABILITY
// ==================================================

export function isGuestCartAvailable() {
    return (
        cartConfig.enabled
        && cartConfig.guestEnabled
    );
}

// ==================================================
// REQUIRE CUSTOMER OR GUEST CART ACCESS
// ==================================================

export function requireCartAccess(
    req,
    _res,
    next,
) {
    try {
        const visitor =
            getVisitorContext(req);

        if (!cartConfig.enabled) {
            throw ApiError.featureDisabled(
                'The shopping cart is currently unavailable.',

                'CART_DISABLED',
            );
        }

        if (
            visitor.authenticationStatus
            === OPTIONAL_AUTH_STATUSES.SESSION_REJECTED
        ) {
            throw ApiError.unauthorized(
                'Your session is no longer valid. Please sign in again.',

                AUTHENTICATION_ERROR_CODES.INVALID_SESSION,
            );
        }

        if (isCustomerVisitor(req)) {
            return next();
        }

        if (
            isGuestVisitor(req)
            && isGuestCartAvailable()
        ) {
            return next();
        }

        throw ApiError.unauthorized(
            'Please sign in to access your shopping cart.',

            AUTHENTICATION_ERROR_CODES.AUTH_REQUIRED,
        );
    } catch (error) {
        return next(error);
    }
}

// ==================================================
// GET EXISTING GUEST CART TOKEN
// ==================================================

export function getSessionGuestCartToken(req) {
    const token =
        req?.session?.[
            SESSION_KEYS.GUEST_CART_TOKEN
        ];

    if (
        typeof token !== 'string'
        || !/^[a-f0-9]{64}$/.test(token)
    ) {
        return null;
    }

    return token;
}

// ==================================================
// CHECK EXISTING GUEST CART
// ==================================================

export function hasSessionGuestCart(req) {
    return (
        getSessionGuestCartToken(req)
        !== null
    );
}

// ==================================================
// GET CART OWNERSHIP CONTEXT
// ==================================================

export function getCartOwnershipContext(req) {
    const visitor =
        getVisitorContext(req);

    if (!cartConfig.enabled) {
        throw ApiError.featureDisabled(
            'The shopping cart is currently unavailable.',

            'CART_DISABLED',
        );
    }

    if (
        visitor.authenticationStatus
        === OPTIONAL_AUTH_STATUSES.SESSION_REJECTED
    ) {
        throw ApiError.unauthorized(
            'Please sign in again to access your cart.',

            AUTHENTICATION_ERROR_CODES.INVALID_SESSION,
        );
    }

    if (isCustomerVisitor(req)) {
        return Object.freeze({
            type:
                VISITOR_TYPES.CUSTOMER,

            customerId:
                getAuthenticatedCustomerId(req),

            guestCartToken:
                null,
        });
    }

    if (!isGuestCartAvailable()) {
        throw ApiError.unauthorized(
            'Please sign in to access your shopping cart.',

            AUTHENTICATION_ERROR_CODES.AUTH_REQUIRED,
        );
    }

    return Object.freeze({
        type:
            VISITOR_TYPES.GUEST,

        customerId:
            null,

        guestCartToken:
            getSessionGuestCartToken(req),
    });
}

// ==================================================
// GUEST CART MERGE ELIGIBILITY
// ==================================================

export function canMergeGuestCart(req) {
    return (
        cartConfig.enabled
        && cartConfig.serverSyncEnabled
        && cartConfig.guestEnabled
        && cartConfig.guestMergeEnabled
        && isCustomerVisitor(req)
        && hasSessionGuestCart(req)
    );
}

// ==================================================
// VISITOR SUMMARY
// ==================================================

export function getVisitorSummary(req) {
    const visitor =
        getVisitorContext(req);

    return {
        type:
            visitor.type,

        authenticated:
            visitor.authenticated,

        isGuest:
            visitor.isGuest,

        authenticationStatus:
            visitor.authenticationStatus,

        customer:
            getOptionalCustomer(req),
    };
}

// ==================================================
// OPTIONAL AUTHENTICATION CONFIGURATION
// ==================================================

export function getOptionalAuthConfiguration() {
    return {
        authenticationEnabled:
            authConfig.enabled,

        strategy:
            'server-side-session',

        guestVisitorsSupported:
            true,

        authenticatedVisitorsSupported:
            true,

        readOnlySessionFallback:
            true,

        writeRequestSessionFallback:
            false,

        strictOptionalAuthSupported:
            true,

        databaseErrorsIgnored:
            false,

        restrictedAccountsIgnored:
            false,

        guestCartEnabled:
            isGuestCartAvailable(),

        guestCartMergeEnabled:
            cartConfig.enabled
            && cartConfig.serverSyncEnabled
            && cartConfig.guestEnabled
            && cartConfig.guestMergeEnabled,

        acceptsClientCustomerId:
            false,

        acceptsUnverifiedGuestToken:
            false,
    };
}

// ==================================================
// OPTIONAL AUTHENTICATION MANAGER
// ==================================================

export const optionalAuthManager = Object.freeze({
    middleware:
        optionalAuth,

    strictMiddleware:
        strictOptionalAuth,

    createMiddleware:
        createOptionalAuthMiddleware,

    resolve:
        resolveOptionalAuthentication,

    hasVisitor:
        hasVisitorContext,

    getVisitor:
        getVisitorContext,

    getVisitorType,

    isGuest:
        isGuestVisitor,

    isCustomer:
        isCustomerVisitor,

    getCustomer:
        getOptionalCustomer,

    getCustomerId:
        getOptionalCustomerId,

    requireCartAccess,

    getCartOwnership:
        getCartOwnershipContext,

    getGuestCartToken:
        getSessionGuestCartToken,

    hasGuestCart:
        hasSessionGuestCart,

    canMergeGuestCart,

    getSummary:
        getVisitorSummary,

    getConfiguration:
        getOptionalAuthConfiguration,
});

// ==================================================
// NAMED ALIAS
// ==================================================

export const optionalCustomerAuth =
    optionalAuth;

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default optionalAuth;
