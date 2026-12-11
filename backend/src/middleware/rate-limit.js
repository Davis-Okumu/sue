import {
    rateLimit,
    ipKeyGenerator,
} from 'express-rate-limit';

import {
    rateLimitConfig,
} from '../config/env.js';

import {
    sendError,
} from '../utils/api-response.js';

import {
    ApiError,
} from '../utils/api-error.js';

import {
    getRequestLogContext,
} from './request-id.js';

// ==================================================
// RATE LIMIT TYPES
// ==================================================

export const RATE_LIMIT_TYPES = Object.freeze({
    GENERAL: 'general',
    AUTH: 'auth',
    PASSWORD_RESET: 'passwordReset',
    CONTACT: 'contact',
    NEWSLETTER: 'newsletter',
});

// ==================================================
// RATE LIMIT POLICIES
// ==================================================

const rateLimitPolicies = Object.freeze({
    [RATE_LIMIT_TYPES.GENERAL]: {
        ...rateLimitConfig.general,

        message:
            'Too many requests. Please try again later.',
    },

    [RATE_LIMIT_TYPES.AUTH]: {
        ...rateLimitConfig.auth,

        message:
            'Too many authentication attempts. Please try again later.',
    },

    [RATE_LIMIT_TYPES.PASSWORD_RESET]: {
        ...rateLimitConfig.passwordReset,

        message:
            'Too many password reset requests. Please try again later.',
    },

    [RATE_LIMIT_TYPES.CONTACT]: {
        ...rateLimitConfig.contact,

        message:
            'Too many contact requests. Please try again later.',
    },

    [RATE_LIMIT_TYPES.NEWSLETTER]: {
        ...rateLimitConfig.newsletter,

        message:
            'Too many newsletter subscription requests. Please try again later.',
    },
});

// ==================================================
// RATE LIMIT CONFIGURATION ERROR
// ==================================================

export class RateLimitConfigurationError extends Error {
    constructor(message) {
        super(message);

        this.name = 'RateLimitConfigurationError';

        this.code =
            'INVALID_RATE_LIMIT_CONFIGURATION';

        Error.captureStackTrace?.(
            this,
            RateLimitConfigurationError,
        );
    }
}

// ==================================================
// VALIDATE RATE LIMIT POLICY
// ==================================================

function validatePolicy(policy) {
    if (
        !policy
        || typeof policy !== 'object'
    ) {
        throw new RateLimitConfigurationError(
            'A valid rate limit policy is required.',
        );
    }

    if (
        !Number.isSafeInteger(policy.windowMs)
        || policy.windowMs < 1000
        || policy.windowMs > 2147483647
    ) {
        throw new RateLimitConfigurationError(
            'Invalid rate limit window.',
        );
    }

    if (
        !Number.isSafeInteger(policy.maxRequests)
        || policy.maxRequests < 1
    ) {
        throw new RateLimitConfigurationError(
            'Invalid maximum request count.',
        );
    }

    if (
        typeof policy.message !== 'string'
        || !policy.message.trim()
    ) {
        throw new RateLimitConfigurationError(
            'A rate limit error message is required.',
        );
    }

    return policy;
}

// ==================================================
// RESOLVE RATE LIMIT POLICY
// ==================================================

export function getRateLimitPolicy(type) {
    if (
        !Object.hasOwn(
            rateLimitPolicies,
            type,
        )
    ) {
        throw new RateLimitConfigurationError(
            `Unsupported rate limit type: ${type}.`,
        );
    }

    return {
        ...validatePolicy(
            rateLimitPolicies[type],
        ),
    };
}

// ==================================================
// RATE LIMIT KEY GENERATION
// ==================================================

export function generateRateLimitKey(req) {
    const ip =
        req.ip
        ?? req.socket?.remoteAddress;

    if (
        typeof ip !== 'string'
        || !ip.trim()
    ) {
        throw new Error(
            'Unable to determine the request IP address.',
        );
    }

    // Group IPv6 addresses by subnet to prevent
    // excessive requests using rotating addresses.

    return ipKeyGenerator(
        ip,
        56,
    );
}

// ==================================================
// RATE LIMIT RETRY CALCULATION
// ==================================================

export function getRetryAfterSeconds(
    resetTime,
    windowMs,
) {
    const resetTimestamp =
        resetTime instanceof Date
            ? resetTime.getTime()
            : NaN;

    if (Number.isFinite(resetTimestamp)) {
        return Math.max(
            1,
            Math.ceil(
                (resetTimestamp - Date.now())
                / 1000,
            ),
        );
    }

    return Math.max(
        1,
        Math.ceil(windowMs / 1000),
    );
}

// ==================================================
// RATE LIMIT REQUEST EXEMPTIONS
// ==================================================

export function shouldSkipRateLimit(req) {
    if (!rateLimitConfig.enabled) {
        return true;
    }

    // Browser CORS preflight requests should
    // not consume application request quotas.

    if (req.method === 'OPTIONS') {
        return true;
    }

    return false;
}

// ==================================================
// RATE LIMIT EVENT LOGGING
// ==================================================

function logRateLimitExceeded(
    type,
    retryAfter,
) {
    console.warn(
        JSON.stringify({
            level: 'warn',

            component: 'rate-limit',

            event: 'RATE_LIMIT_EXCEEDED',

            policy: type,

            retryAfter,

            timestamp:
                new Date().toISOString(),

            ...getRequestLogContext(),
        }),
    );
}

// ==================================================
// RATE LIMIT ERROR RESPONSE
// ==================================================

function handleRateLimitExceeded(
    req,
    res,
    type,
    policy,
    propertyName,
) {
    const information =
        req[propertyName];

    const retryAfter =
        getRetryAfterSeconds(
            information?.resetTime,
            policy.windowMs,
        );

    logRateLimitExceeded(
        type,
        retryAfter,
    );

    res.setHeader(
        'Retry-After',
        String(retryAfter),
    );

    const error =
        ApiError.tooManyRequests(
            policy.message,
            {
                retryAfter,
            },
        );

    return sendError(
        res,
        error,
    );
}

// ==================================================
// CREATE RATE LIMITER
// ==================================================

export function createRateLimiter(
    type,
    {
        store,
    } = {},
) {
    const policy =
        getRateLimitPolicy(type);

    const propertyName =
        `sueRateLimit_${type}`;

    return rateLimit({
        windowMs:
            policy.windowMs,

        limit:
            policy.maxRequests,

        identifier:
            `sue-${type}`,

        standardHeaders:
            'draft-8',

        legacyHeaders:
            false,

        requestPropertyName:
            propertyName,

        keyGenerator:
            generateRateLimitKey,

        skip:
            shouldSkipRateLimit,

        skipSuccessfulRequests:
            false,

        skipFailedRequests:
            false,

        passOnStoreError:
            false,

        ...(store
            ? { store }
            : {}),

        handler: (req, res) => {
            return handleRateLimitExceeded(
                req,
                res,
                type,
                policy,
                propertyName,
            );
        },
    });
}

// ==================================================
// GENERAL API RATE LIMITER
// ==================================================

export const generalRateLimiter =
    createRateLimiter(
        RATE_LIMIT_TYPES.GENERAL,
    );

// ==================================================
// AUTHENTICATION RATE LIMITER
// ==================================================

export const authRateLimiter =
    createRateLimiter(
        RATE_LIMIT_TYPES.AUTH,
    );

// ==================================================
// PASSWORD RESET RATE LIMITER
// ==================================================

export const passwordResetRateLimiter =
    createRateLimiter(
        RATE_LIMIT_TYPES.PASSWORD_RESET,
    );

// ==================================================
// CONTACT FORM RATE LIMITER
// ==================================================

export const contactRateLimiter =
    createRateLimiter(
        RATE_LIMIT_TYPES.CONTACT,
    );

// ==================================================
// NEWSLETTER RATE LIMITER
// ==================================================

export const newsletterRateLimiter =
    createRateLimiter(
        RATE_LIMIT_TYPES.NEWSLETTER,
    );

// ==================================================
// RATE LIMITER REGISTRY
// ==================================================

const rateLimiters = Object.freeze({
    [RATE_LIMIT_TYPES.GENERAL]:
        generalRateLimiter,

    [RATE_LIMIT_TYPES.AUTH]:
        authRateLimiter,

    [RATE_LIMIT_TYPES.PASSWORD_RESET]:
        passwordResetRateLimiter,

    [RATE_LIMIT_TYPES.CONTACT]:
        contactRateLimiter,

    [RATE_LIMIT_TYPES.NEWSLETTER]:
        newsletterRateLimiter,
});

// ==================================================
// RESOLVE RATE LIMITER
// ==================================================

export function getRateLimiter(type) {
    if (
        !Object.hasOwn(
            rateLimiters,
            type,
        )
    ) {
        throw new RateLimitConfigurationError(
            `Unsupported rate limiter: ${type}.`,
        );
    }

    return rateLimiters[type];
}

// ==================================================
// RATE LIMIT INFORMATION
// ==================================================

export function getRateLimitInformation(
    req,
    type = RATE_LIMIT_TYPES.GENERAL,
) {
    getRateLimitPolicy(type);

    const propertyName =
        `sueRateLimit_${type}`;

    const information =
        req?.[propertyName];

    if (!information) {
        return null;
    }

    return {
        type,

        limit:
            information.limit,

        used:
            information.used,

        remaining:
            information.remaining,

        resetTime:
            information.resetTime instanceof Date
                ? information.resetTime.toISOString()
                : null,

        exceeded:
            information.used > information.limit,
    };
}

// ==================================================
// RATE LIMIT CONFIGURATION SUMMARY
// ==================================================

export function getRateLimitConfiguration() {
    const policies = {};

    for (
        const type
        of Object.values(RATE_LIMIT_TYPES)
    ) {
        const policy =
            getRateLimitPolicy(type);

        policies[type] = {
            windowMs:
                policy.windowMs,

            windowSeconds:
                policy.windowMs / 1000,

            maxRequests:
                policy.maxRequests,
        };
    }

    return {
        enabled:
            rateLimitConfig.enabled,

        defaultStore:
            'memory',

        customStoreSupported:
            true,

        standardHeaders:
            'draft-8',

        legacyHeaders:
            false,

        ipv6Subnet:
            56,

        skipPreflightRequests:
            true,

        countSuccessfulRequests:
            true,

        countFailedRequests:
            true,

        passOnStoreError:
            false,

        policies,
    };
}

// ==================================================
// CENTRAL RATE LIMIT MANAGER
// ==================================================

export const rateLimitManager = Object.freeze({
    general:
        generalRateLimiter,

    auth:
        authRateLimiter,

    passwordReset:
        passwordResetRateLimiter,

    contact:
        contactRateLimiter,

    newsletter:
        newsletterRateLimiter,

    create:
        createRateLimiter,

    get:
        getRateLimiter,

    getPolicy:
        getRateLimitPolicy,

    getInformation:
        getRateLimitInformation,

    getConfiguration:
        getRateLimitConfiguration,
});

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default generalRateLimiter;
