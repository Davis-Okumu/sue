import {
    randomBytes,
    timingSafeEqual,
} from 'node:crypto';

import {
    securityConfig,
    corsConfig,
    appConfig,
} from '../config/env.js';

import {
    SESSION_KEYS,
    requireSession,
    saveSession,
} from '../config/session.js';

import {
    ApiError,
} from '../utils/api-error.js';

import {
    sendOk,
} from '../utils/api-response.js';

import {
    asyncHandler,
} from '../utils/async-handler.js';

// ==================================================
// CSRF CONSTANTS
// ==================================================

export const CSRF_HEADER_NAME =
    securityConfig.csrfHeaderName.toLowerCase();

export const CSRF_TOKEN_BYTES = 32;

export const CSRF_TOKEN_LENGTH =
    CSRF_TOKEN_BYTES * 2;

export const CSRF_SESSION_KEY =
    SESSION_KEYS.CSRF_TOKEN;

export const CSRF_ERROR_CODES = Object.freeze({
    INVALID_TOKEN: 'INVALID_CSRF_TOKEN',

    INVALID_ORIGIN: 'INVALID_REQUEST_ORIGIN',

    TOKEN_UNAVAILABLE: 'CSRF_TOKEN_UNAVAILABLE',
});

export const CSRF_SAFE_METHODS = Object.freeze([
    'GET',
    'HEAD',
    'OPTIONS',
]);

const safeMethods = new Set(
    CSRF_SAFE_METHODS,
);

// ==================================================
// ORIGIN NORMALIZATION
// ==================================================

export function normalizeCsrfOrigin(value) {
    if (
        typeof value !== 'string'
        || !value.trim()
        || value === 'null'
    ) {
        return null;
    }

    try {
        const url = new URL(value);

        if (
            !['http:', 'https:'].includes(url.protocol)
            || url.username
            || url.password
            || url.pathname !== '/'
            || url.search
            || url.hash
        ) {
            return null;
        }

        return url.origin;
    } catch {
        return null;
    }
}

// ==================================================
// TRUSTED ORIGINS
// ==================================================

const trustedOrigins = new Set(
    [
        ...corsConfig.allowedOrigins,
        new URL(appConfig.url).origin,
    ]
        .map(normalizeCsrfOrigin)
        .filter(Boolean),
);

export function getCsrfTrustedOrigins() {
    return [...trustedOrigins];
}

export function isTrustedCsrfOrigin(origin) {
    const normalized =
        normalizeCsrfOrigin(origin);

    return Boolean(
        normalized
        && trustedOrigins.has(normalized),
    );
}

// ==================================================
// TOKEN GENERATION
// ==================================================

export function generateCsrfToken() {
    return randomBytes(
        CSRF_TOKEN_BYTES,
    ).toString('hex');
}

// ==================================================
// TOKEN FORMAT VALIDATION
// ==================================================

export function isValidCsrfTokenFormat(token) {
    return (
        typeof token === 'string'
        && token.length === CSRF_TOKEN_LENGTH
        && /^[a-f0-9]+$/.test(token)
    );
}

// ==================================================
// CONSTANT-TIME TOKEN COMPARISON
// ==================================================

export function compareCsrfTokens(
    expectedToken,
    suppliedToken,
) {
    if (
        !isValidCsrfTokenFormat(expectedToken)
        || !isValidCsrfTokenFormat(suppliedToken)
    ) {
        return false;
    }

    const expectedBuffer = Buffer.from(
        expectedToken,
        'hex',
    );

    const suppliedBuffer = Buffer.from(
        suppliedToken,
        'hex',
    );

    return timingSafeEqual(
        expectedBuffer,
        suppliedBuffer,
    );
}

// ==================================================
// GET SESSION TOKEN
// ==================================================

export function getSessionCsrfToken(req) {
    const token =
        req?.session?.[CSRF_SESSION_KEY];

    return isValidCsrfTokenFormat(token)
        ? token
        : null;
}

// ==================================================
// GET REQUEST TOKEN
// ==================================================

export function getRequestCsrfToken(req) {
    const token =
        req?.headers?.[CSRF_HEADER_NAME];

    return isValidCsrfTokenFormat(token)
        ? token
        : null;
}

// ==================================================
// ENSURE SESSION TOKEN
// ==================================================

export async function ensureCsrfToken(req) {
    requireSession(req);

    const existingToken =
        getSessionCsrfToken(req);

    if (existingToken) {
        return existingToken;
    }

    const token =
        generateCsrfToken();

    req.session[CSRF_SESSION_KEY] =
        token;

    await saveSession(req);

    return token;
}

// ==================================================
// ROTATE SESSION TOKEN
// ==================================================

export async function rotateCsrfToken(req) {
    requireSession(req);

    const token =
        generateCsrfToken();

    req.session[CSRF_SESSION_KEY] =
        token;

    await saveSession(req);

    return token;
}

// ==================================================
// CLEAR SESSION TOKEN
// ==================================================

export async function clearCsrfToken(req) {
    if (!req?.session) {
        return false;
    }

    if (
        !Object.hasOwn(
            req.session,
            CSRF_SESSION_KEY,
        )
    ) {
        return false;
    }

    delete req.session[CSRF_SESSION_KEY];

    await saveSession(req);

    return true;
}

// ==================================================
// TOKEN AVAILABILITY
// ==================================================

export function hasCsrfToken(req) {
    return getSessionCsrfToken(req) !== null;
}

// ==================================================
// PROTECTED HTTP METHODS
// ==================================================

export function requiresCsrfProtection(method) {
    if (!securityConfig.csrfEnabled) {
        return false;
    }

    if (typeof method !== 'string') {
        return true;
    }

    return !safeMethods.has(
        method.toUpperCase(),
    );
}

// ==================================================
// REQUEST ORIGIN EXTRACTION
// ==================================================

export function getCsrfRequestOrigin(req) {
    const origin =
        req?.headers?.origin;

    if (origin !== undefined) {
        return normalizeCsrfOrigin(origin);
    }

    const referer =
        req?.headers?.referer;

    if (
        typeof referer !== 'string'
        || !referer.trim()
    ) {
        return null;
    }

    try {
        const url = new URL(referer);

        if (
            !['http:', 'https:'].includes(url.protocol)
            || url.username
            || url.password
        ) {
            return null;
        }

        return normalizeCsrfOrigin(
            url.origin,
        );
    } catch {
        return null;
    }
}

// ==================================================
// REQUEST ORIGIN VALIDATION
// ==================================================

export function validateCsrfRequestOrigin(req) {
    const originHeader =
        req?.headers?.origin;

    const refererHeader =
        req?.headers?.referer;

    // Non-browser clients may omit both headers.
    // They must still provide a valid session token.

    if (
        originHeader === undefined
        && refererHeader === undefined
    ) {
        return true;
    }

    const origin =
        getCsrfRequestOrigin(req);

    return Boolean(
        origin
        && isTrustedCsrfOrigin(origin),
    );
}

// ==================================================
// ASSERT TRUSTED REQUEST ORIGIN
// ==================================================

export function assertCsrfRequestOrigin(req) {
    if (!validateCsrfRequestOrigin(req)) {
        throw ApiError.forbidden(
            'The request origin could not be verified.',

            CSRF_ERROR_CODES.INVALID_ORIGIN,
        );
    }
}

// ==================================================
// VALIDATE SESSION TOKEN
// ==================================================

export function validateCsrfToken(req) {
    const sessionToken =
        getSessionCsrfToken(req);

    const requestToken =
        getRequestCsrfToken(req);

    return compareCsrfTokens(
        sessionToken,
        requestToken,
    );
}

// ==================================================
// ASSERT VALID CSRF TOKEN
// ==================================================

export function assertValidCsrfToken(req) {
    if (!validateCsrfToken(req)) {
        throw ApiError.forbidden(
            'The security token is missing or invalid. Please refresh and try again.',

            CSRF_ERROR_CODES.INVALID_TOKEN,
        );
    }
}

// ==================================================
// CENTRAL CSRF PROTECTION MIDDLEWARE
// ==================================================

export function csrfProtection(
    req,
    _res,
    next,
) {
    if (!requiresCsrfProtection(req.method)) {
        return next();
    }

    try {
        assertCsrfRequestOrigin(req);

        assertValidCsrfToken(req);

        return next();
    } catch (error) {
        return next(error);
    }
}

// ==================================================
// CSRF TOKEN CONTROLLER
// ==================================================

export const getCsrfTokenController = asyncHandler(
    async (req, res) => {
        assertCsrfRequestOrigin(req);

        const csrfToken =
            await ensureCsrfToken(req);

        res.setHeader(
            CSRF_HEADER_NAME,
            csrfToken,
        );

        return sendOk(
            res,
            {
                csrfToken,

                headerName:
                    CSRF_HEADER_NAME,
            },
            {
                cacheControl:
                    'no-store',
            },
        );
    },
);

// ==================================================
// CSRF CONFIGURATION SUMMARY
// ==================================================

export function getCsrfConfiguration() {
    return {
        enabled:
            securityConfig.csrfEnabled,

        headerName:
            CSRF_HEADER_NAME,

        sessionKey:
            CSRF_SESSION_KEY,

        tokenBytes:
            CSRF_TOKEN_BYTES,

        tokenLength:
            CSRF_TOKEN_LENGTH,

        tokenEncoding:
            'hex',

        tokenStrategy:
            'synchronizer-token',

        sessionBound:
            true,

        constantTimeComparison:
            true,

        safeMethods: [
            ...CSRF_SAFE_METHODS,
        ],

        trustedOrigins:
            getCsrfTrustedOrigins(),

        acceptsQueryToken:
            false,

        acceptsBodyToken:
            false,

        acceptsCookieToken:
            false,

        originValidation:
            true,

        requiresOriginHeader:
            false,
    };
}

// ==================================================
// CENTRAL CSRF MANAGER
// ==================================================

export const csrfManager = Object.freeze({
    middleware:
        csrfProtection,

    tokenController:
        getCsrfTokenController,

    generateToken:
        generateCsrfToken,

    ensureToken:
        ensureCsrfToken,

    rotateToken:
        rotateCsrfToken,

    clearToken:
        clearCsrfToken,

    hasToken:
        hasCsrfToken,

    getSessionToken:
        getSessionCsrfToken,

    getRequestToken:
        getRequestCsrfToken,

    validateToken:
        validateCsrfToken,

    compareTokens:
        compareCsrfTokens,

    assertToken:
        assertValidCsrfToken,

    validateOrigin:
        validateCsrfRequestOrigin,

    assertOrigin:
        assertCsrfRequestOrigin,

    requiresProtection:
        requiresCsrfProtection,

    getConfiguration:
        getCsrfConfiguration,
});

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default csrfProtection;
