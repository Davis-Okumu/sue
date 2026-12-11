import { Router } from 'express';

import {
    authConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    asyncHandler,
} from '../../utils/async-handler.js';

import {
    validateBody,
} from '../../middleware/validate-request.js';

import {
    authenticate,
} from '../../middleware/authenticate.js';

import {
    authRateLimiter,
    passwordResetRateLimiter,
} from '../../middleware/rate-limit.js';

import {
    registerController,
    loginController,
    getSessionController,
    refreshSessionController,
    logoutController,
    logoutAllController,
    verifyEmailController,
    resendVerificationController,
    forgotPasswordController,
    resetPasswordController,
    validateResetTokenController,
} from './auth.controller.js';

import {
    registerSchema,
    loginSchema,
    emailRequestSchema,
    verifyEmailSchema,
    resetPasswordSchema,
    resetTokenSchema,
} from './auth.validation.js';

// ==================================================
// ROUTER INITIALIZATION
// ==================================================

const router = Router();

// ==================================================
// AUTHENTICATION ROUTE PATHS
// ==================================================

export const AUTH_ROUTE_PATHS = Object.freeze({
    REGISTER: '/register',

    LOGIN: '/login',

    SESSION: '/session',

    REFRESH: '/refresh',

    LOGOUT: '/logout',

    LOGOUT_ALL: '/logout-all',

    VERIFY_EMAIL: '/verify-email',

    RESEND_VERIFICATION: '/resend-verification',

    FORGOT_PASSWORD: '/forgot-password',

    RESET_PASSWORD: '/reset-password',

    VALIDATE_RESET_TOKEN: '/validate-reset-token',
});

// ==================================================
// AUTHENTICATION ROUTE ERROR CODES
// ==================================================

export const AUTH_ROUTE_ERROR_CODES = Object.freeze({
    AUTH_DISABLED:
        'AUTH_DISABLED',

    REGISTRATION_DISABLED:
        'CUSTOMER_REGISTRATION_DISABLED',

    EMAIL_VERIFICATION_DISABLED:
        'EMAIL_VERIFICATION_DISABLED',

    PASSWORD_RESET_DISABLED:
        'PASSWORD_RESET_DISABLED',
});

// ==================================================
// ROUTER RESPONSE SECURITY
// ==================================================

function applyAuthRouteHeaders(_req, res, next) {
    res.setHeader(
        'Cache-Control',
        'no-store, no-cache, must-revalidate, private',
    );

    res.setHeader(
        'Pragma',
        'no-cache',
    );

    res.setHeader(
        'Expires',
        '0',
    );

    res.setHeader(
        'Referrer-Policy',
        'no-referrer',
    );

    res.setHeader(
        'X-Content-Type-Options',
        'nosniff',
    );

    res.vary('Cookie');

    next();
}

router.use(applyAuthRouteHeaders);

// ==================================================
// AUTHENTICATION FEATURE GUARD
// ==================================================

export function requireAuthenticationEnabled(
    _req,
    _res,
    next,
) {
    if (authConfig.enabled !== true) {
        return next(
            ApiError.featureDisabled(
                'Customer authentication is currently unavailable.',
                AUTH_ROUTE_ERROR_CODES.AUTH_DISABLED,
            ),
        );
    }

    return next();
}

// ==================================================
// REGISTRATION FEATURE GUARD
// ==================================================

export function requireRegistrationEnabled(
    _req,
    _res,
    next,
) {
    if (
        authConfig.enabled !== true
        || authConfig.registrationEnabled !== true
    ) {
        return next(
            ApiError.featureDisabled(
                'Customer registration is currently unavailable.',
                AUTH_ROUTE_ERROR_CODES
                    .REGISTRATION_DISABLED,
            ),
        );
    }

    return next();
}

// ==================================================
// EMAIL VERIFICATION FEATURE GUARD
// ==================================================

export function requireEmailVerificationEnabled(
    _req,
    _res,
    next,
) {
    if (
        authConfig.enabled !== true
        || authConfig.emailVerification.enabled !== true
    ) {
        return next(
            ApiError.featureDisabled(
                'Email verification is currently unavailable.',
                AUTH_ROUTE_ERROR_CODES
                    .EMAIL_VERIFICATION_DISABLED,
            ),
        );
    }

    return next();
}

// ==================================================
// PASSWORD RESET FEATURE GUARD
// ==================================================

export function requirePasswordResetEnabled(
    _req,
    _res,
    next,
) {
    if (
        authConfig.enabled !== true
        || authConfig.passwordReset.enabled !== true
    ) {
        return next(
            ApiError.featureDisabled(
                'Password recovery is currently unavailable.',
                AUTH_ROUTE_ERROR_CODES
                    .PASSWORD_RESET_DISABLED,
            ),
        );
    }

    return next();
}

// ==================================================
// CUSTOMER REGISTRATION
// ==================================================

/**
 * POST /api/v1/auth/register
 *
 * Access: Public
 *
 * Responsibilities:
 * - Enforce authentication and registration availability.
 * - Apply authentication rate limiting.
 * - Validate registration information.
 * - Create the customer account.
 * - Establish a session or require email verification.
 */

router.post(
    AUTH_ROUTE_PATHS.REGISTER,

    requireAuthenticationEnabled,

    requireRegistrationEnabled,

    authRateLimiter,

    validateBody(registerSchema),

    asyncHandler(registerController),
);

// ==================================================
// CUSTOMER LOGIN
// ==================================================

/**
 * POST /api/v1/auth/login
 *
 * Access: Public
 *
 * Responsibilities:
 * - Validate login credentials.
 * - Enforce authentication rate limits.
 * - Apply persistent account lockout protection.
 * - Establish a secure authenticated session.
 */

router.post(
    AUTH_ROUTE_PATHS.LOGIN,

    requireAuthenticationEnabled,

    authRateLimiter,

    validateBody(loginSchema),

    asyncHandler(loginController),
);

// ==================================================
// CURRENT CUSTOMER SESSION
// ==================================================

/**
 * GET /api/v1/auth/session
 *
 * Access: Public
 *
 * Returns the current authenticated customer session
 * or an anonymous session response.
 *
 * Authentication middleware is deliberately omitted
 * because anonymous visitors must also be supported.
 */

router.get(
    AUTH_ROUTE_PATHS.SESSION,

    asyncHandler(getSessionController),
);

// ==================================================
// REFRESH CUSTOMER SESSION
// ==================================================

/**
 * POST /api/v1/auth/refresh
 *
 * Access: Authenticated customer
 *
 * Refreshes the existing authenticated session.
 * Does not create a session for an anonymous visitor.
 */

router.post(
    AUTH_ROUTE_PATHS.REFRESH,

    requireAuthenticationEnabled,

    authenticate,

    asyncHandler(refreshSessionController),
);

// ==================================================
// LOGOUT CURRENT SESSION
// ==================================================

/**
 * POST /api/v1/auth/logout
 *
 * Access: Public
 *
 * Destroys the current session and clears its cookie.
 *
 * Authentication middleware is deliberately omitted
 * so expired or invalid sessions can also be cleared.
 */

router.post(
    AUTH_ROUTE_PATHS.LOGOUT,

    asyncHandler(logoutController),
);

// ==================================================
// LOGOUT ALL CUSTOMER SESSIONS
// ==================================================

/**
 * POST /api/v1/auth/logout-all
 *
 * Access: Authenticated customer
 *
 * Invalidates all sessions belonging to the
 * authenticated customer.
 */

router.post(
    AUTH_ROUTE_PATHS.LOGOUT_ALL,

    requireAuthenticationEnabled,

    authRateLimiter,

    authenticate,

    asyncHandler(logoutAllController),
);

// ==================================================
// EMAIL VERIFICATION
// ==================================================

/**
 * POST /api/v1/auth/verify-email
 *
 * Access: Public
 *
 * Validates an email verification code.
 *
 * An authenticated session is not required because
 * the customer may not yet have verified their email.
 */

router.post(
    AUTH_ROUTE_PATHS.VERIFY_EMAIL,

    requireAuthenticationEnabled,

    requireEmailVerificationEnabled,

    authRateLimiter,

    validateBody(verifyEmailSchema),

    asyncHandler(verifyEmailController),
);

// ==================================================
// RESEND EMAIL VERIFICATION CODE
// ==================================================

/**
 * POST /api/v1/auth/resend-verification
 *
 * Access: Public
 *
 * Requests another email verification code.
 * Additional resend cooldown enforcement belongs
 * to the verification service and repository.
 */

router.post(
    AUTH_ROUTE_PATHS.RESEND_VERIFICATION,

    requireAuthenticationEnabled,

    requireEmailVerificationEnabled,

    authRateLimiter,

    validateBody(emailRequestSchema),

    asyncHandler(resendVerificationController),
);

// ==================================================
// REQUEST PASSWORD RECOVERY
// ==================================================

/**
 * POST /api/v1/auth/forgot-password
 *
 * Access: Public
 *
 * Initiates password recovery without requiring
 * an authenticated customer session.
 */

router.post(
    AUTH_ROUTE_PATHS.FORGOT_PASSWORD,

    requireAuthenticationEnabled,

    requirePasswordResetEnabled,

    passwordResetRateLimiter,

    validateBody(emailRequestSchema),

    asyncHandler(forgotPasswordController),
);

// ==================================================
// VALIDATE PASSWORD RESET TOKEN
// ==================================================

/**
 * POST /api/v1/auth/validate-reset-token
 *
 * Access: Public
 *
 * Checks whether a password reset token remains valid.
 *
 * POST is used to avoid placing sensitive reset
 * tokens in request URLs.
 */

router.post(
    AUTH_ROUTE_PATHS.VALIDATE_RESET_TOKEN,

    requireAuthenticationEnabled,

    requirePasswordResetEnabled,

    passwordResetRateLimiter,

    validateBody(resetTokenSchema),

    asyncHandler(validateResetTokenController),
);

// ==================================================
// RESET CUSTOMER PASSWORD
// ==================================================

/**
 * POST /api/v1/auth/reset-password
 *
 * Access: Public
 *
 * Validates the reset token and replacement password.
 * Successful password recovery invalidates previous
 * authenticated sessions through auth version checks.
 */

router.post(
    AUTH_ROUTE_PATHS.RESET_PASSWORD,

    requireAuthenticationEnabled,

    requirePasswordResetEnabled,

    passwordResetRateLimiter,

    validateBody(resetPasswordSchema),

    asyncHandler(resetPasswordController),
);

// ==================================================
// AUTHENTICATION ROUTE DEFINITIONS
// ==================================================

const routeDefinitions = [
    {
        method: 'POST',
        path: AUTH_ROUTE_PATHS.REGISTER,
        access: 'public',
        feature: 'registration',
        validation: 'registerSchema',
        rateLimit: 'auth',
    },
    {
        method: 'POST',
        path: AUTH_ROUTE_PATHS.LOGIN,
        access: 'public',
        feature: 'authentication',
        validation: 'loginSchema',
        rateLimit: 'auth',
    },
    {
        method: 'GET',
        path: AUTH_ROUTE_PATHS.SESSION,
        access: 'public',
        feature: 'session',
        validation: null,
        rateLimit: 'general',
    },
    {
        method: 'POST',
        path: AUTH_ROUTE_PATHS.REFRESH,
        access: 'authenticated',
        feature: 'authentication',
        validation: null,
        rateLimit: 'general',
    },
    {
        method: 'POST',
        path: AUTH_ROUTE_PATHS.LOGOUT,
        access: 'public',
        feature: 'session',
        validation: null,
        rateLimit: 'general',
    },
    {
        method: 'POST',
        path: AUTH_ROUTE_PATHS.LOGOUT_ALL,
        access: 'authenticated',
        feature: 'authentication',
        validation: null,
        rateLimit: 'auth',
    },
    {
        method: 'POST',
        path: AUTH_ROUTE_PATHS.VERIFY_EMAIL,
        access: 'public',
        feature: 'emailVerification',
        validation: 'verifyEmailSchema',
        rateLimit: 'auth',
    },
    {
        method: 'POST',
        path: AUTH_ROUTE_PATHS.RESEND_VERIFICATION,
        access: 'public',
        feature: 'emailVerification',
        validation: 'emailRequestSchema',
        rateLimit: 'auth',
    },
    {
        method: 'POST',
        path: AUTH_ROUTE_PATHS.FORGOT_PASSWORD,
        access: 'public',
        feature: 'passwordReset',
        validation: 'emailRequestSchema',
        rateLimit: 'passwordReset',
    },
    {
        method: 'POST',
        path: AUTH_ROUTE_PATHS.VALIDATE_RESET_TOKEN,
        access: 'public',
        feature: 'passwordReset',
        validation: 'resetTokenSchema',
        rateLimit: 'passwordReset',
    },
    {
        method: 'POST',
        path: AUTH_ROUTE_PATHS.RESET_PASSWORD,
        access: 'public',
        feature: 'passwordReset',
        validation: 'resetPasswordSchema',
        rateLimit: 'passwordReset',
    },
];

export const AUTH_ROUTE_DEFINITIONS = Object.freeze(
    routeDefinitions.map((definition) => {
        return Object.freeze({
            ...definition,

            csrfProtected:
                definition.method === 'POST',
        });
    }),
);

// ==================================================
// ROUTE FEATURE AVAILABILITY
// ==================================================

export function isAuthenticationRouteFeatureEnabled(
    feature,
) {
    switch (feature) {
        case 'session':
            return true;

        case 'authentication':
            return authConfig.enabled === true;

        case 'registration':
            return (
                authConfig.enabled === true
                && authConfig.registrationEnabled === true
            );

        case 'emailVerification':
            return (
                authConfig.enabled === true
                && authConfig.emailVerification.enabled === true
            );

        case 'passwordReset':
            return (
                authConfig.enabled === true
                && authConfig.passwordReset.enabled === true
            );

        default:
            return false;
    }
}

// ==================================================
// AUTHENTICATION ROUTE INFORMATION
// ==================================================

export function getAuthenticationRouteDefinitions() {
    return AUTH_ROUTE_DEFINITIONS.map(
        (definition) => ({
            ...definition,

            enabled:
                isAuthenticationRouteFeatureEnabled(
                    definition.feature,
                ),
        }),
    );
}

// ==================================================
// AUTHENTICATION ROUTE STATISTICS
// ==================================================

export function getAuthenticationRouteStatistics() {
    const definitions =
        getAuthenticationRouteDefinitions();

    const enabled = definitions.filter(
        (definition) => definition.enabled,
    );

    const authenticated = definitions.filter(
        (definition) => {
            return definition.access === 'authenticated';
        },
    );

    const publicRoutes = definitions.filter(
        (definition) => {
            return definition.access === 'public';
        },
    );

    const validated = definitions.filter(
        (definition) => {
            return definition.validation !== null;
        },
    );

    return {
        totalRoutes:
            definitions.length,

        enabledRoutes:
            enabled.length,

        disabledRoutes:
            definitions.length - enabled.length,

        authenticatedRoutes:
            authenticated.length,

        publicRoutes:
            publicRoutes.length,

        validatedRoutes:
            validated.length,

        getRoutes:
            definitions.filter(
                (definition) => definition.method === 'GET',
            ).length,

        postRoutes:
            definitions.filter(
                (definition) => definition.method === 'POST',
            ).length,
    };
}

// ==================================================
// AUTHENTICATION ROUTER EXPORTS
// ==================================================

export const authRouter = router;

export default authRouter;
