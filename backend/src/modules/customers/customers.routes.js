import { Router } from 'express';

import {
    authenticate,
} from '../../middleware/authenticate.js';

import {
    asyncHandler,
} from '../../utils/async-handler.js';

import {
    validateBody,
    validateParams,
    validateQuery,
} from '../../middleware/validate-request.js';

import {
    getRateLimiter,
} from '../../middleware/rate-limit.js';

import {
    getProfileController,
    updateProfileController,
    getPreferencesController,
    updatePreferencesController,
    changePasswordController,
    getSessionsController,
    revokeSessionController,
} from './customers.controller.js';

import {
    updateProfileSchema,
    updatePreferencesSchema,
    changePasswordSchema,
    revokeSessionParamsSchema,
    revokeSessionBodySchema,
    getProfileQuerySchema,
    getPreferencesQuerySchema,
    getSessionsQuerySchema,
    emptyCustomerQuerySchema,
} from './customers.validation.js';

// ==================================================
// CUSTOMER ROUTER INITIALIZATION
// ==================================================

const router = Router({
    caseSensitive: true,
    strict: false,
    mergeParams: false,
});

// ==================================================
// CUSTOMER ROUTE CONSTANTS
// ==================================================

export const CUSTOMER_ROUTE_PATHS = Object.freeze({
    PROFILE: '/profile',

    PREFERENCES: '/preferences',

    CHANGE_PASSWORD: '/change-password',

    SESSIONS: '/sessions',

    REVOKE_SESSION: '/sessions/:id/revoke',
});

export const CUSTOMER_ROUTE_BASE_PATH =
    '/account';

// ==================================================
// CUSTOMER RATE LIMITERS
// ==================================================

const customerSecurityRateLimiter =
    getRateLimiter('auth');

// ==================================================
// CUSTOMER AUTHENTICATION
// ==================================================

/**
 * Every endpoint registered on this router
 * requires an authenticated customer.
 *
 * Authentication middleware verifies:
 *
 * - Customer session availability.
 * - Session expiration.
 * - Customer account status.
 * - Authentication version.
 * - Customer identity.
 *
 * Customer identity must never be obtained
 * from a client-supplied request parameter.
 */

router.use(authenticate);

// ==================================================
// CUSTOMER PROFILE ROUTES
// ==================================================

/**
 * GET /api/v1/account/profile
 *
 * Retrieve the authenticated customer's profile.
 */

router.get(
    CUSTOMER_ROUTE_PATHS.PROFILE,

    validateQuery(
        getProfileQuerySchema,
    ),

    asyncHandler(
        getProfileController,
    ),
);

/**
 * PATCH /api/v1/account/profile
 *
 * Update supported customer profile fields.
 *
 * Supported fields:
 *
 * - firstName
 * - lastName
 * - phone
 *
 * Protected account fields cannot be modified
 * through this endpoint.
 */

router.patch(
    CUSTOMER_ROUTE_PATHS.PROFILE,

    validateQuery(
        emptyCustomerQuerySchema,
    ),

    validateBody(
        updateProfileSchema,
    ),

    asyncHandler(
        updateProfileController,
    ),
);

// ==================================================
// CUSTOMER PREFERENCE ROUTES
// ==================================================

/**
 * GET /api/v1/account/preferences
 *
 * Retrieve the authenticated customer's
 * notification and account preferences.
 */

router.get(
    CUSTOMER_ROUTE_PATHS.PREFERENCES,

    validateQuery(
        getPreferencesQuerySchema,
    ),

    asyncHandler(
        getPreferencesController,
    ),
);

/**
 * PATCH /api/v1/account/preferences
 *
 * Update one or more customer preferences.
 *
 * Supported fields:
 *
 * - newsletterSubscribed
 * - emailNotifications
 * - smsNotifications
 * - marketingEmails
 * - marketingSms
 * - orderNotifications
 * - programNotifications
 * - language
 * - timezone
 * - currency
 */

router.patch(
    CUSTOMER_ROUTE_PATHS.PREFERENCES,

    validateQuery(
        emptyCustomerQuerySchema,
    ),

    validateBody(
        updatePreferencesSchema,
    ),

    asyncHandler(
        updatePreferencesController,
    ),
);

// ==================================================
// CUSTOMER PASSWORD MANAGEMENT
// ==================================================

/**
 * POST /api/v1/account/change-password
 *
 * Change the authenticated customer's password.
 *
 * Required request body:
 *
 * {
 *     currentPassword: string,
 *     newPassword: string
 * }
 *
 * Additional authentication rate limiting
 * protects against repeated password attempts.
 *
 * Successful password changes invalidate
 * previous authentication versions and
 * require the customer to sign in again.
 */

router.post(
    CUSTOMER_ROUTE_PATHS.CHANGE_PASSWORD,

    customerSecurityRateLimiter,

    validateQuery(
        emptyCustomerQuerySchema,
    ),

    validateBody(
        changePasswordSchema,
    ),

    asyncHandler(
        changePasswordController,
    ),
);

// ==================================================
// CUSTOMER SESSION MANAGEMENT
// ==================================================

/**
 * GET /api/v1/account/sessions
 *
 * Retrieve active sessions belonging to the
 * authenticated customer.
 *
 * Raw session storage identifiers are never
 * exposed through the public API.
 */

router.get(
    CUSTOMER_ROUTE_PATHS.SESSIONS,

    validateQuery(
        getSessionsQuerySchema,
    ),

    asyncHandler(
        getSessionsController,
    ),
);

/**
 * POST /api/v1/account/sessions/:id/revoke
 *
 * Revoke a session belonging to the
 * authenticated customer.
 *
 * The session identifier must be a valid
 * public session reference:
 *
 * ses_ + 64 hexadecimal characters
 *
 * Session ownership is enforced by the
 * authentication session service.
 */

router.post(
    CUSTOMER_ROUTE_PATHS.REVOKE_SESSION,

    customerSecurityRateLimiter,

    validateQuery(
        emptyCustomerQuerySchema,
    ),

    validateParams(
        revokeSessionParamsSchema,
    ),

    validateBody(
        revokeSessionBodySchema,
    ),

    asyncHandler(
        revokeSessionController,
    ),
);

// ==================================================
// CUSTOMER ROUTE REGISTRY
// ==================================================

export const CUSTOMER_ROUTES = Object.freeze([
    Object.freeze({
        name: 'getProfile',

        method: 'GET',

        path:
            CUSTOMER_ROUTE_PATHS.PROFILE,

        authenticationRequired: true,

        csrfRequiredWhenEnabled: false,

        bodyValidation: false,

        queryValidation: true,

        paramsValidation: false,

        additionalRateLimit: null,
    }),

    Object.freeze({
        name: 'updateProfile',

        method: 'PATCH',

        path:
            CUSTOMER_ROUTE_PATHS.PROFILE,

        authenticationRequired: true,

        csrfRequiredWhenEnabled: true,

        bodyValidation: true,

        queryValidation: true,

        paramsValidation: false,

        additionalRateLimit: null,
    }),

    Object.freeze({
        name: 'getPreferences',

        method: 'GET',

        path:
            CUSTOMER_ROUTE_PATHS.PREFERENCES,

        authenticationRequired: true,

        csrfRequiredWhenEnabled: false,

        bodyValidation: false,

        queryValidation: true,

        paramsValidation: false,

        additionalRateLimit: null,
    }),

    Object.freeze({
        name: 'updatePreferences',

        method: 'PATCH',

        path:
            CUSTOMER_ROUTE_PATHS.PREFERENCES,

        authenticationRequired: true,

        csrfRequiredWhenEnabled: true,

        bodyValidation: true,

        queryValidation: true,

        paramsValidation: false,

        additionalRateLimit: null,
    }),

    Object.freeze({
        name: 'changePassword',

        method: 'POST',

        path:
            CUSTOMER_ROUTE_PATHS.CHANGE_PASSWORD,

        authenticationRequired: true,

        csrfRequiredWhenEnabled: true,

        bodyValidation: true,

        queryValidation: true,

        paramsValidation: false,

        additionalRateLimit: 'auth',
    }),

    Object.freeze({
        name: 'getSessions',

        method: 'GET',

        path:
            CUSTOMER_ROUTE_PATHS.SESSIONS,

        authenticationRequired: true,

        csrfRequiredWhenEnabled: false,

        bodyValidation: false,

        queryValidation: true,

        paramsValidation: false,

        additionalRateLimit: null,
    }),

    Object.freeze({
        name: 'revokeSession',

        method: 'POST',

        path:
            CUSTOMER_ROUTE_PATHS.REVOKE_SESSION,

        authenticationRequired: true,

        csrfRequiredWhenEnabled: true,

        bodyValidation: true,

        queryValidation: true,

        paramsValidation: true,

        additionalRateLimit: 'auth',
    }),
]);

// ==================================================
// CUSTOMER ROUTE INFORMATION
// ==================================================

/**
 * Internal diagnostic information.
 *
 * This function does not expose an additional
 * public HTTP endpoint.
 */

export function getCustomerRouteInformation() {
    return {
        module: 'customers',

        basePath:
            CUSTOMER_ROUTE_BASE_PATH,

        endpointCount:
            CUSTOMER_ROUTES.length,

        endpoints:
            CUSTOMER_ROUTES.map((route) => ({
                ...route,

                fullPath:
                    `${CUSTOMER_ROUTE_BASE_PATH}${route.path}`,
            })),

        authentication: {
            required: true,

            routerLevelAuthentication: true,

            customerIdentityFromMiddleware: true,

            publicEndpoints: false,
        },

        validation: {
            queryValidation: true,

            bodyValidation: true,

            routeParameterValidation: true,

            strictRequestSchemas: true,

            clientSuppliedCustomerIdAllowed: false,
        },

        security: {
            csrfProtection:
                'application-middleware',

            generalRateLimiting:
                'application-middleware',

            passwordChangeRateLimiting: true,

            sessionRevocationRateLimiting: true,

            rawSessionIdentifiersAllowed: false,
        },

        errorHandling: {
            asynchronousErrorHandling: true,

            centralizedErrorHandler: true,
        },

        routing: {
            caseSensitive: true,

            strictTrailingSlash: false,

            mergeParentParameters: false,
        },
    };
}

// ==================================================
// CUSTOMER ROUTER EXPORT
// ==================================================

export const customersRouter = router;

export default customersRouter;
