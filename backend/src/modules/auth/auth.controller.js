import {
    authConfig,
    securityConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    sendOk,
    sendCreated,
    sendAccepted,
} from '../../utils/api-response.js';

import {
    getValidatedBody,
} from '../../middleware/validate-request.js';

import {
    register,
    login,
    getCurrentSession,
    refreshSession,
    logout,
    logoutAll,
    verifyEmail,
    resendVerificationCode,
    requestPasswordReset,
    validatePasswordResetToken,
    resetPassword,
} from './auth.service.js';

// ==================================================
// AUTHENTICATION CONTROLLER CONSTANTS
// ==================================================

export const AUTH_CONTROLLER_OPERATIONS = Object.freeze({
    REGISTER: 'register',

    LOGIN: 'login',

    SESSION: 'session',

    REFRESH: 'refresh',

    LOGOUT: 'logout',

    LOGOUT_ALL: 'logout_all',

    VERIFY_EMAIL: 'verify_email',

    RESEND_VERIFICATION: 'resend_verification',

    FORGOT_PASSWORD: 'forgot_password',

    RESET_PASSWORD: 'reset_password',

    VALIDATE_RESET_TOKEN: 'validate_reset_token',
});

export const AUTH_CONTROLLER_ERROR_CODES = Object.freeze({
    INVALID_SERVICE_RESPONSE:
        'INVALID_AUTH_SERVICE_RESPONSE',

    INVALID_REQUEST_BODY:
        'INVALID_AUTH_REQUEST_BODY',

    INVALID_SECURITY_TOKEN:
        'INVALID_AUTH_SECURITY_TOKEN',
});

// ==================================================
// AUTHENTICATION RESPONSE HEADERS
// ==================================================

export function applyAuthenticationResponseHeaders(res) {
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
        'X-Content-Type-Options',
        'nosniff',
    );

    res.setHeader(
        'Referrer-Policy',
        'no-referrer',
    );

    res.vary('Cookie');

    return res;
}

// ==================================================
// REQUEST IDENTIFIER
// ==================================================

function getAuthenticationRequestId(req) {
    const requestId =
        req.requestId
        ?? req.id
        ?? null;

    return (
        typeof requestId === 'string'
        && requestId.length > 0
    )
        ? requestId
        : null;
}

// ==================================================
// VALIDATED REQUEST BODY
// ==================================================

function getAuthenticationRequestBody(req) {
    const body =
        getValidatedBody(req);

    if (
        !body
        || typeof body !== 'object'
        || Array.isArray(body)
    ) {
        throw ApiError.badRequest(
            'A valid request body is required.',
            AUTH_CONTROLLER_ERROR_CODES
                .INVALID_REQUEST_BODY,
        );
    }

    return body;
}

// ==================================================
// SERVICE RESPONSE VALIDATION
// ==================================================

export function assertAuthenticationServiceResponse(
    result,
    operation,
) {
    if (
        !result
        || typeof result !== 'object'
        || Array.isArray(result)
    ) {
        throw ApiError.internal(
            'The authentication operation returned an invalid response.',
            {
                code:
                    AUTH_CONTROLLER_ERROR_CODES
                        .INVALID_SERVICE_RESPONSE,
            },
        );
    }

    const sessionOperations = new Set([
        AUTH_CONTROLLER_OPERATIONS.REGISTER,

        AUTH_CONTROLLER_OPERATIONS.LOGIN,

        AUTH_CONTROLLER_OPERATIONS.SESSION,

        AUTH_CONTROLLER_OPERATIONS.REFRESH,

        AUTH_CONTROLLER_OPERATIONS.LOGOUT,

        AUTH_CONTROLLER_OPERATIONS.LOGOUT_ALL,
    ]);

    if (sessionOperations.has(operation)) {
        if (
            typeof result.authenticated
            !== 'boolean'
        ) {
            throw ApiError.internal(
                'The authentication response is missing its session state.',
                {
                    code:
                        AUTH_CONTROLLER_ERROR_CODES
                            .INVALID_SERVICE_RESPONSE,
                },
            );
        }

        if (
            result.authenticated === true
            && (
                !result.customer
                || !result.session
            )
        ) {
            throw ApiError.internal(
                'The authenticated session response is incomplete.',
                {
                    code:
                        AUTH_CONTROLLER_ERROR_CODES
                            .INVALID_SERVICE_RESPONSE,
                },
            );
        }
    }

    return result;
}

// ==================================================
// CUSTOMER RESPONSE SANITIZATION
// ==================================================

function sanitizeCustomer(customer) {
    if (
        !customer
        || typeof customer !== 'object'
    ) {
        return null;
    }

    return {
        id:
            String(customer.id),

        firstName:
            customer.firstName ?? '',

        lastName:
            customer.lastName ?? '',

        fullName:
            customer.fullName
            ?? `${customer.firstName ?? ''} ${customer.lastName ?? ''}`.trim(),

        email:
            customer.email ?? '',

        phone:
            customer.phone ?? '',

        status:
            customer.status ?? null,

        emailVerified:
            customer.emailVerified === true,

        phoneVerified:
            customer.phoneVerified === true,

        createdAt:
            customer.createdAt ?? null,

        updatedAt:
            customer.updatedAt ?? null,

        lastLoginAt:
            customer.lastLoginAt ?? null,
    };
}

// ==================================================
// SESSION RESPONSE SANITIZATION
// ==================================================

function sanitizeSession(session) {
    if (
        !session
        || typeof session !== 'object'
    ) {
        return null;
    }

    if (
        typeof session.id !== 'string'
        || !/^ses_[a-f0-9]{64}$/u.test(session.id)
    ) {
        throw ApiError.internal(
            'The session reference is invalid.',
            {
                code:
                    AUTH_CONTROLLER_ERROR_CODES
                        .INVALID_SERVICE_RESPONSE,
            },
        );
    }

    return {
        id:
            session.id,

        current:
            session.current === true,

        isCurrent:
            session.isCurrent === true
            || session.current === true,

        status:
            session.status ?? 'authenticated',

        authenticatedAt:
            session.authenticatedAt ?? null,

        lastActivityAt:
            session.lastActivityAt ?? null,

        expiresAt:
            session.expiresAt ?? null,

        rememberMe:
            session.rememberMe === true,
    };
}

// ==================================================
// CUSTOMER PREFERENCES SANITIZATION
// ==================================================

function sanitizePreferences(preferences) {
    if (
        !preferences
        || typeof preferences !== 'object'
    ) {
        return null;
    }

    return {
        newsletterSubscribed:
            preferences.newsletterSubscribed === true,

        marketingEmails:
            preferences.marketingEmails === true,

        marketingSms:
            preferences.marketingSms === true,

        orderNotifications:
            preferences.orderNotifications === true,

        programNotifications:
            preferences.programNotifications === true,

        emailNotifications:
            preferences.emailNotifications === true,

        smsNotifications:
            preferences.smsNotifications === true,

        language:
            preferences.language ?? null,

        timezone:
            preferences.timezone ?? null,

        currency:
            preferences.currency ?? null,
    };
}

// ==================================================
// VERIFICATION METADATA SANITIZATION
// ==================================================

function sanitizeVerification(verification) {
    if (
        !verification
        || typeof verification !== 'object'
    ) {
        return null;
    }

    return {
        sent:
            verification.sent === true,

        codeLength:
            verification.codeLength ?? null,

        expiresInSeconds:
            verification.expiresInSeconds ?? null,

        resendAfterSeconds:
            verification.resendAfterSeconds ?? null,
    };
}

// ==================================================
// OPTIONAL RESPONSE FIELD HELPERS
// ==================================================

function copyBooleanFields(
    source,
    destination,
    fields,
) {
    for (const field of fields) {
        if (typeof source[field] === 'boolean') {
            destination[field] = source[field];
        }
    }
}

function copyStringFields(
    source,
    destination,
    fields,
) {
    for (const field of fields) {
        if (typeof source[field] === 'string') {
            destination[field] = source[field];
        }
    }
}

function copyIntegerFields(
    source,
    destination,
    fields,
) {
    for (const field of fields) {
        if (
            Number.isSafeInteger(source[field])
            && source[field] >= 0
        ) {
            destination[field] = source[field];
        }
    }
}

// ==================================================
// AUTHENTICATION RESPONSE SERIALIZATION
// ==================================================

export function serializeAuthenticationResponse(
    result,
) {
    const response = {};

    copyBooleanFields(
        result,
        response,
        [
            'authenticated',
            'registered',
            'requiresEmailVerification',
            'requiresLogin',
            'loggedOut',
            'allSessionsRevoked',
            'sessionsInvalidated',
            'accepted',
            'sent',
            'verified',
            'emailVerified',
            'valid',
            'reset',
            'passwordReset',
        ],
    );

    copyStringFields(
        result,
        response,
        [
            'status',
            'message',
        ],
    );

    copyIntegerFields(
        result,
        response,
        [
            'codeLength',
            'expiresInSeconds',
            'resendAfterSeconds',
            'revokedSessions',
        ],
    );

    if (Object.hasOwn(result, 'customer')) {
        response.customer =
            sanitizeCustomer(result.customer);
    }

    if (Object.hasOwn(result, 'session')) {
        response.session =
            sanitizeSession(result.session);
    }

    if (Object.hasOwn(result, 'preferences')) {
        response.preferences =
            sanitizePreferences(
                result.preferences,
            );
    }

    if (Object.hasOwn(result, 'verification')) {
        response.verification =
            sanitizeVerification(
                result.verification,
            );
    }

    if (Object.hasOwn(result, 'csrfToken')) {
        if (
            typeof result.csrfToken !== 'string'
            || !/^[a-f0-9]{64}$/u.test(
                result.csrfToken,
            )
        ) {
            throw ApiError.internal(
                'The authentication security token is invalid.',
                {
                    code:
                        AUTH_CONTROLLER_ERROR_CODES
                            .INVALID_SECURITY_TOKEN,
                },
            );
        }

        response.csrfToken =
            result.csrfToken;
    }

    return response;
}

// ==================================================
// CSRF RESPONSE HEADER
// ==================================================

function applyAuthenticationSecurityHeaders(
    res,
    response,
) {
    if (
        typeof response.csrfToken === 'string'
        && securityConfig.csrfEnabled === true
    ) {
        res.setHeader(
            securityConfig.csrfHeaderName,
            response.csrfToken,
        );
    }
}

// ==================================================
// STANDARD AUTHENTICATION RESPONSE
// ==================================================

function sendAuthenticationResponse(
    req,
    res,
    result,
    {
        operation,
        statusCode = 200,
    },
) {
    assertAuthenticationServiceResponse(
        result,
        operation,
    );

    const response =
        serializeAuthenticationResponse(
            result,
        );

    applyAuthenticationResponseHeaders(res);

    applyAuthenticationSecurityHeaders(
        res,
        response,
    );

    const options = {
        requestId:
            getAuthenticationRequestId(req),

        cacheControl:
            'no-store',
    };

    switch (statusCode) {
        case 201:
            return sendCreated(
                res,
                response,
                options,
            );

        case 202:
            return sendAccepted(
                res,
                response,
                options,
            );

        default:
            return sendOk(
                res,
                response,
                options,
            );
    }
}

// ==================================================
// REGISTER CUSTOMER
// POST /api/v1/auth/register
// ==================================================

export async function registerController(
    req,
    res,
) {
    applyAuthenticationResponseHeaders(res);

    const body =
        getAuthenticationRequestBody(req);

    const result =
        await register(req, body);

    return sendAuthenticationResponse(
        req,
        res,
        result,
        {
            operation:
                AUTH_CONTROLLER_OPERATIONS.REGISTER,

            statusCode: 201,
        },
    );
}

// ==================================================
// LOGIN CUSTOMER
// POST /api/v1/auth/login
// ==================================================

export async function loginController(
    req,
    res,
) {
    applyAuthenticationResponseHeaders(res);

    const body =
        getAuthenticationRequestBody(req);

    const result =
        await login(req, body);

    return sendAuthenticationResponse(
        req,
        res,
        result,
        {
            operation:
                AUTH_CONTROLLER_OPERATIONS.LOGIN,
        },
    );
}

// ==================================================
// GET CURRENT SESSION
// GET /api/v1/auth/session
// ==================================================

export async function getSessionController(
    req,
    res,
) {
    applyAuthenticationResponseHeaders(res);

    const result =
        await getCurrentSession(req, res);

    return sendAuthenticationResponse(
        req,
        res,
        result,
        {
            operation:
                AUTH_CONTROLLER_OPERATIONS.SESSION,
        },
    );
}

// ==================================================
// REFRESH CUSTOMER SESSION
// POST /api/v1/auth/refresh
// ==================================================

export async function refreshSessionController(
    req,
    res,
) {
    applyAuthenticationResponseHeaders(res);

    const result =
        await refreshSession(req, res);

    return sendAuthenticationResponse(
        req,
        res,
        result,
        {
            operation:
                AUTH_CONTROLLER_OPERATIONS.REFRESH,
        },
    );
}

// ==================================================
// LOGOUT CURRENT SESSION
// POST /api/v1/auth/logout
// ==================================================

export async function logoutController(
    req,
    res,
) {
    applyAuthenticationResponseHeaders(res);

    const result =
        await logout(req, res);

    return sendAuthenticationResponse(
        req,
        res,
        result,
        {
            operation:
                AUTH_CONTROLLER_OPERATIONS.LOGOUT,
        },
    );
}

// ==================================================
// LOGOUT ALL CUSTOMER SESSIONS
// POST /api/v1/auth/logout-all
// ==================================================

export async function logoutAllController(
    req,
    res,
) {
    applyAuthenticationResponseHeaders(res);

    const result =
        await logoutAll(req, res);

    return sendAuthenticationResponse(
        req,
        res,
        result,
        {
            operation:
                AUTH_CONTROLLER_OPERATIONS.LOGOUT_ALL,
        },
    );
}

// ==================================================
// VERIFY CUSTOMER EMAIL
// POST /api/v1/auth/verify-email
// ==================================================

export async function verifyEmailController(
    req,
    res,
) {
    applyAuthenticationResponseHeaders(res);

    const body =
        getAuthenticationRequestBody(req);

    const result =
        await verifyEmail(body);

    return sendAuthenticationResponse(
        req,
        res,
        result,
        {
            operation:
                AUTH_CONTROLLER_OPERATIONS.VERIFY_EMAIL,
        },
    );
}

// ==================================================
// RESEND EMAIL VERIFICATION CODE
// POST /api/v1/auth/resend-verification
// ==================================================

export async function resendVerificationController(
    req,
    res,
) {
    applyAuthenticationResponseHeaders(res);

    const body =
        getAuthenticationRequestBody(req);

    const result =
        await resendVerificationCode(body);

    return sendAuthenticationResponse(
        req,
        res,
        result,
        {
            operation:
                AUTH_CONTROLLER_OPERATIONS
                    .RESEND_VERIFICATION,

            statusCode: 202,
        },
    );
}

// ==================================================
// REQUEST PASSWORD RECOVERY
// POST /api/v1/auth/forgot-password
// ==================================================

export async function forgotPasswordController(
    req,
    res,
) {
    applyAuthenticationResponseHeaders(res);

    const body =
        getAuthenticationRequestBody(req);

    const result =
        await requestPasswordReset(body);

    return sendAuthenticationResponse(
        req,
        res,
        result,
        {
            operation:
                AUTH_CONTROLLER_OPERATIONS
                    .FORGOT_PASSWORD,

            statusCode: 202,
        },
    );
}

// ==================================================
// VALIDATE PASSWORD RESET TOKEN
// POST /api/v1/auth/validate-reset-token
// ==================================================

export async function validateResetTokenController(
    req,
    res,
) {
    applyAuthenticationResponseHeaders(res);

    const body =
        getAuthenticationRequestBody(req);

    const result =
        await validatePasswordResetToken(body);

    return sendAuthenticationResponse(
        req,
        res,
        result,
        {
            operation:
                AUTH_CONTROLLER_OPERATIONS
                    .VALIDATE_RESET_TOKEN,
        },
    );
}

// ==================================================
// RESET CUSTOMER PASSWORD
// POST /api/v1/auth/reset-password
// ==================================================

export async function resetPasswordController(
    req,
    res,
) {
    applyAuthenticationResponseHeaders(res);

    const body =
        getAuthenticationRequestBody(req);

    const result =
        await resetPassword(body);

    return sendAuthenticationResponse(
        req,
        res,
        result,
        {
            operation:
                AUTH_CONTROLLER_OPERATIONS
                    .RESET_PASSWORD,
        },
    );
}

// ==================================================
// AUTHENTICATION CONTROLLER METADATA
// ==================================================

export function getAuthenticationControllerInformation() {
    return {
        enabled:
            authConfig.enabled === true,

        registrationEnabled:
            authConfig.registrationEnabled === true,

        operations:
            Object.values(
                AUTH_CONTROLLER_OPERATIONS,
            ),

        responseFormat:
            'standard-api-envelope',

        cacheable: false,

        validatedRequestBodies: true,

        explicitResponseSerialization: true,

        sessionReferencesExposed: true,

        rawSessionIdentifiersExposed: false,

        passwordHashesExposed: false,

        authenticationVersionsExposed: false,

        passwordResetTokensExposed: false,

        verificationCodesExposed: false,
    };
}

// ==================================================
// CENTRAL AUTHENTICATION CONTROLLER EXPORT
// ==================================================

export const authController = Object.freeze({
    registerController,

    loginController,

    getSessionController,

    refreshSessionController,

    logoutController,

    logoutAllController,

    verifyEmailController,

    resendVerificationController,

    forgotPasswordController,

    validateResetTokenController,

    resetPasswordController,

    getAuthenticationControllerInformation,
});

export default authController;
