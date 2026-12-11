import {
    sendOk,
} from '../../utils/api-response.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    getAuthenticatedCustomer,
    getAuthenticatedCustomerId,
    clearRequestAuthentication,
} from '../../middleware/authenticate.js';

import {
    getValidatedBody,
    getValidatedParams,
} from '../../middleware/validate-request.js';

import {
    SESSION_KEYS,
    destroySession,
    clearSessionCookie,
} from '../../config/session.js';

import {
    getCustomerProfile,
    changeCustomerProfile,
    getCustomerPreferences,
    changeCustomerPreferences,
    changeCustomerPassword,
} from './customers.service.js';

import {
    listCustomerSessions,
    revokeCustomerSession,
} from '../auth/session.service.js';

// ==================================================
// CUSTOMER CONTROLLER ERROR CODES
// ==================================================

export const CUSTOMER_CONTROLLER_ERROR_CODES = Object.freeze({
    AUTH_REQUIRED:
        'AUTH_REQUIRED',

    SESSION_REVOKED:
        'SESSION_REVOKED',

    INVALID_AUTH_VERSION:
        'INVALID_AUTH_VERSION',

    INVALID_SERVICE_RESPONSE:
        'INVALID_CUSTOMER_SERVICE_RESPONSE',

    SESSION_CLEANUP_FAILED:
        'SESSION_CLEANUP_FAILED',
});

// ==================================================
// RESPONSE MESSAGES
// ==================================================

export const CUSTOMER_RESPONSE_MESSAGES = Object.freeze({
    PROFILE_UPDATED:
        'Your profile has been updated successfully.',

    PREFERENCES_UPDATED:
        'Your preferences have been updated successfully.',

    PASSWORD_CHANGED:
        'Your password has been changed successfully. Please sign in again.',

    SESSION_REVOKED:
        'The selected session has been revoked successfully.',

    CURRENT_SESSION_REVOKED:
        'Your current session has been revoked. Please sign in again.',
});

// ==================================================
// AUTHENTICATED CUSTOMER CONTEXT
// ==================================================

/**
 * Customer identity must originate exclusively
 * from the authentication middleware.
 *
 * Never obtain the acting customer's identifier
 * from request bodies, query parameters or
 * route parameters.
 */

function getCustomerRequestContext(req) {
    const customer =
        getAuthenticatedCustomer(req);

    const customerId =
        getAuthenticatedCustomerId(req);

    const authVersion = Number(
        req.session?.[SESSION_KEYS.AUTH_VERSION],
    );

    if (
        !Number.isSafeInteger(authVersion)
        || authVersion < 1
        || authVersion > 4294967295
    ) {
        throw ApiError.unauthorized(
            'Your session is no longer valid. Please sign in again.',

            CUSTOMER_CONTROLLER_ERROR_CODES
                .INVALID_AUTH_VERSION,
        );
    }

    return Object.freeze({
        customer,

        customerId,

        authVersion,
    });
}

// ==================================================
// SERVICE RESPONSE VALIDATION
// ==================================================

function assertServiceObject(
    value,
    operation,
) {
    if (
        !value
        || typeof value !== 'object'
        || Array.isArray(value)
    ) {
        throw ApiError.internal(
            'Unable to complete the customer account operation.',
            {
                code:
                    CUSTOMER_CONTROLLER_ERROR_CODES
                        .INVALID_SERVICE_RESPONSE,

                cause: new Error(
                    `Invalid response from ${operation}.`,
                ),
            },
        );
    }

    return value;
}

// ==================================================
// CUSTOMER RESPONSE OWNERSHIP CHECK
// ==================================================

function assertCustomerResponseOwnership(
    customer,
    customerId,
) {
    assertServiceObject(
        customer,
        'customer profile service',
    );

    if (
        String(customer.id)
        !== String(customerId)
    ) {
        throw ApiError.internal(
            'Unable to retrieve the customer account.',
            {
                code:
                    CUSTOMER_CONTROLLER_ERROR_CODES
                        .INVALID_SERVICE_RESPONSE,
            },
        );
    }

    return customer;
}

// ==================================================
// CURRENT SESSION CLEANUP
// ==================================================

/**
 * Used after a committed password change.
 *
 * The password transaction has already incremented
 * the authentication version. Previous sessions
 * must therefore fail subsequent authentication.
 *
 * A session storage cleanup failure must not be
 * reported as a failed password replacement.
 */

async function cleanupCurrentCustomerSession(
    req,
    res,
) {
    let sessionCleanupCompleted = true;

    try {
        await destroySession(
            req,
            res,
        );
    } catch {
        sessionCleanupCompleted = false;

        // Do not log session IDs, credentials,
        // cookies or raw database errors.

        console.error(
            '[customers] Current session cleanup failed.',
            {
                code:
                    CUSTOMER_CONTROLLER_ERROR_CODES
                        .SESSION_CLEANUP_FAILED,
            },
        );
    } finally {
        clearSessionCookie(res);

        clearRequestAuthentication(req);
    }

    return {
        sessionCleanupCompleted,
    };
}

// ==================================================
// GET CUSTOMER PROFILE
// ==================================================

/**
 * GET /api/v1/account/profile
 *
 * Returns the authenticated customer's profile.
 */

export async function getProfileController(
    req,
    res,
) {
    const {
        customerId,
    } = getCustomerRequestContext(req);

    const customer =
        await getCustomerProfile(customerId);

    assertCustomerResponseOwnership(
        customer,
        customerId,
    );

    return sendOk(
        res,
        {
            customer,
        },
    );
}

// ==================================================
// UPDATE CUSTOMER PROFILE
// ==================================================

/**
 * PATCH /api/v1/account/profile
 *
 * Only validated profile fields are passed
 * to the customer service.
 */

export async function updateProfileController(
    req,
    res,
) {
    const {
        customerId,
    } = getCustomerRequestContext(req);

    const payload =
        getValidatedBody(req);

    const customer =
        await changeCustomerProfile(
            customerId,
            payload,
        );

    assertCustomerResponseOwnership(
        customer,
        customerId,
    );

    return sendOk(
        res,
        {
            customer,

            updated: true,

            message:
                CUSTOMER_RESPONSE_MESSAGES
                    .PROFILE_UPDATED,
        },
    );
}

// ==================================================
// GET CUSTOMER PREFERENCES
// ==================================================

/**
 * GET /api/v1/account/preferences
 */

export async function getPreferencesController(
    req,
    res,
) {
    const {
        customerId,
    } = getCustomerRequestContext(req);

    const preferences =
        await getCustomerPreferences(
            customerId,
        );

    assertServiceObject(
        preferences,
        'getCustomerPreferences',
    );

    return sendOk(
        res,
        {
            preferences,
        },
    );
}

// ==================================================
// UPDATE CUSTOMER PREFERENCES
// ==================================================

/**
 * PATCH /api/v1/account/preferences
 *
 * Supports partial preference updates.
 */

export async function updatePreferencesController(
    req,
    res,
) {
    const {
        customerId,
    } = getCustomerRequestContext(req);

    const payload =
        getValidatedBody(req);

    const preferences =
        await changeCustomerPreferences(
            customerId,
            payload,
        );

    assertServiceObject(
        preferences,
        'changeCustomerPreferences',
    );

    return sendOk(
        res,
        {
            preferences,

            updated: true,

            message:
                CUSTOMER_RESPONSE_MESSAGES
                    .PREFERENCES_UPDATED,
        },
    );
}

// ==================================================
// CHANGE CUSTOMER PASSWORD
// ==================================================

/**
 * POST /api/v1/account/change-password
 *
 * The service verifies the current password,
 * hashes the replacement and updates credentials
 * transactionally.
 *
 * After a successful change, the controller
 * destroys the current session and clears
 * the browser's authentication cookie.
 */

export async function changePasswordController(
    req,
    res,
) {
    const {
        customerId,

        authVersion,
    } = getCustomerRequestContext(req);

    const payload =
        getValidatedBody(req);

    const result =
        await changeCustomerPassword(
            customerId,
            payload,
            {
                expectedAuthVersion:
                    authVersion,
            },
        );

    assertServiceObject(
        result,
        'changeCustomerPassword',
    );

    if (result.changed !== true) {
        throw ApiError.internal(
            'Unable to confirm the password change.',
            {
                code:
                    CUSTOMER_CONTROLLER_ERROR_CODES
                        .INVALID_SERVICE_RESPONSE,
            },
        );
    }

    const cleanup =
        await cleanupCurrentCustomerSession(
            req,
            res,
        );

    return sendOk(
        res,
        {
            changed: true,

            passwordChanged: true,

            authenticated: false,

            customer: null,

            session: null,

            requiresLogin: true,

            sessionsInvalidated:
                result.sessionsInvalidated === true,

            sessionCleanupCompleted:
                cleanup.sessionCleanupCompleted,

            message:
                CUSTOMER_RESPONSE_MESSAGES
                    .PASSWORD_CHANGED,
        },
    );
}

// ==================================================
// GET CUSTOMER SESSIONS
// ==================================================

/**
 * GET /api/v1/account/sessions
 *
 * Returns public session representations.
 *
 * Session ownership and authentication version
 * checks are delegated to the session service.
 */

export async function getSessionsController(
    req,
    res,
) {
    getCustomerRequestContext(req);

    const sessions =
        await listCustomerSessions(req);

    if (!Array.isArray(sessions)) {
        throw ApiError.internal(
            'Unable to retrieve customer sessions.',
            {
                code:
                    CUSTOMER_CONTROLLER_ERROR_CODES
                        .INVALID_SERVICE_RESPONSE,
            },
        );
    }

    return sendOk(
        res,
        {
            sessions,
        },
    );
}

// ==================================================
// REVOKE CUSTOMER SESSION
// ==================================================

/**
 * POST /api/v1/account/sessions/:id/revoke
 *
 * The route parameter contains a public session
 * reference rather than a raw session identifier.
 *
 * The session service is responsible for ensuring
 * that the target belongs to the authenticated
 * customer.
 */

export async function revokeSessionController(
    req,
    res,
) {
    getCustomerRequestContext(req);

    const {
        id,
    } = getValidatedParams(req);

    const result =
        await revokeCustomerSession(
            req,
            res,
            id,
        );

    assertServiceObject(
        result,
        'revokeCustomerSession',
    );

    if (
        typeof result.currentSessionRevoked
        !== 'boolean'
    ) {
        throw ApiError.internal(
            'Unable to confirm session revocation.',
            {
                code:
                    CUSTOMER_CONTROLLER_ERROR_CODES
                        .INVALID_SERVICE_RESPONSE,
            },
        );
    }

    const currentSessionRevoked =
        result.currentSessionRevoked;

    if (currentSessionRevoked) {
        clearSessionCookie(res);

        clearRequestAuthentication(req);
    }

    return sendOk(
        res,
        {
            revoked: true,

            sessionId: id,

            currentSessionRevoked,

            authenticated:
                !currentSessionRevoked,

            requiresLogin:
                currentSessionRevoked,

            message: currentSessionRevoked
                ? CUSTOMER_RESPONSE_MESSAGES
                    .CURRENT_SESSION_REVOKED
                : CUSTOMER_RESPONSE_MESSAGES
                    .SESSION_REVOKED,
        },
    );
}

// ==================================================
// CUSTOMER CONTROLLER REGISTRY
// ==================================================

export const CUSTOMER_CONTROLLER_ENDPOINTS = Object.freeze({
    getProfile: Object.freeze({
        method: 'GET',

        path: '/account/profile',

        authenticationRequired: true,

        controller: 'getProfileController',
    }),

    updateProfile: Object.freeze({
        method: 'PATCH',

        path: '/account/profile',

        authenticationRequired: true,

        controller: 'updateProfileController',
    }),

    getPreferences: Object.freeze({
        method: 'GET',

        path: '/account/preferences',

        authenticationRequired: true,

        controller: 'getPreferencesController',
    }),

    updatePreferences: Object.freeze({
        method: 'PATCH',

        path: '/account/preferences',

        authenticationRequired: true,

        controller: 'updatePreferencesController',
    }),

    changePassword: Object.freeze({
        method: 'POST',

        path: '/account/change-password',

        authenticationRequired: true,

        controller: 'changePasswordController',
    }),

    getSessions: Object.freeze({
        method: 'GET',

        path: '/account/sessions',

        authenticationRequired: true,

        controller: 'getSessionsController',
    }),

    revokeSession: Object.freeze({
        method: 'POST',

        path: '/account/sessions/:id/revoke',

        authenticationRequired: true,

        controller: 'revokeSessionController',
    }),
});

// ==================================================
// CUSTOMER CONTROLLER INFORMATION
// ==================================================

export function getCustomerControllerInformation() {
    return {
        module: 'customers',

        endpointCount:
            Object.keys(
                CUSTOMER_CONTROLLER_ENDPOINTS,
            ).length,

        endpoints:
            Object.values(
                CUSTOMER_CONTROLLER_ENDPOINTS,
            ).map((endpoint) => ({
                ...endpoint,
            })),

        authentication: {
            required: true,

            customerIdentityFromMiddleware: true,

            authenticationVersionRequired: true,

            acceptsClientSuppliedCustomerId: false,
        },

        validation: {
            validatedRequestBodies: true,

            validatedRouteParameters: true,

            rawRequestBodiesUsed: false,
        },

        responses: {
            standardizedApiEnvelope: true,

            explicitResponseFields: true,

            profileOwnershipChecked: true,

            exposesPasswordHashes: false,

            exposesRawSessionIdentifiers: false,
        },

        passwordChanges: {
            currentPasswordRequired: true,

            authenticationVersionForwarded: true,

            currentSessionCleanup: true,

            browserCookieCleanup: true,

            requiresLoginAfterChange: true,
        },

        sessionManagement: {
            listing: true,

            individualRevocation: true,

            currentSessionRevocation: true,

            ownershipDelegatedToSessionService: true,
        },

        directDatabaseAccess: false,
    };
}

// ==================================================
// CENTRAL CUSTOMER CONTROLLER EXPORT
// ==================================================

export const customersController = Object.freeze({
    getProfileController,

    updateProfileController,

    getPreferencesController,

    updatePreferencesController,

    changePasswordController,

    getSessionsController,

    revokeSessionController,

    getCustomerControllerInformation,
});

export default customersController;
