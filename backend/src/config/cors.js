import cors from 'cors';

import {
    corsConfig,
    securityConfig,
    IS_PRODUCTION,
} from './env.js';

// ==================================================
// TRUSTED ORIGINS
// ==================================================

const allowedOrigins = new Set(
    corsConfig.allowedOrigins,
);

// ==================================================
// CORS ERROR
// ==================================================

export class CorsError extends Error {
    constructor(
        message = 'The request origin is not permitted.',
    ) {
        super(message);

        this.name = 'CorsError';
        this.code = 'CORS_ORIGIN_NOT_ALLOWED';
        this.status = 403;
        this.statusCode = 403;
        this.isOperational = true;

        Error.captureStackTrace?.(
            this,
            CorsError,
        );
    }
}

// ==================================================
// ORIGIN NORMALIZATION
// ==================================================

export function normalizeOrigin(origin) {
    if (
        typeof origin !== 'string'
        || !origin.trim()
        || origin === 'null'
    ) {
        return null;
    }

    try {
        const url = new URL(origin);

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

        if (
            IS_PRODUCTION
            && url.protocol !== 'https:'
        ) {
            return null;
        }

        return url.origin;
    } catch {
        return null;
    }
}

// ==================================================
// ORIGIN VALIDATION
// ==================================================

export function isOriginAllowed(origin) {
    const normalizedOrigin =
        normalizeOrigin(origin);

    if (!normalizedOrigin) {
        return false;
    }

    return allowedOrigins.has(
        normalizedOrigin,
    );
}

// ==================================================
// TRUSTED ORIGIN ACCESS
// ==================================================

export function getAllowedOrigins() {
    return [...allowedOrigins];
}

// ==================================================
// DYNAMIC ORIGIN HANDLER
// ==================================================

export function resolveCorsOrigin(
    origin,
    callback,
) {
    // Requests without an Origin header may come from
    // server-side clients, health checks or CLI tools.
    //
    // These requests do not require CORS headers.
    // Authentication and authorization still apply.

    if (origin === undefined) {
        return callback(null, false);
    }

    // Reject unknown, malformed and untrusted origins.

    if (!isOriginAllowed(origin)) {
        return callback(
            new CorsError(),
        );
    }

    // Reflect only explicitly trusted origins.

    return callback(
        null,
        true,
    );
}

// ==================================================
// ALLOWED REQUEST HEADERS
// ==================================================

export const CORS_ALLOWED_HEADERS = Object.freeze([
    ...new Set([
        'Accept',
        'Accept-Language',
        'Content-Type',
        'Authorization',
        'Cache-Control',
        'If-None-Match',
        'If-Modified-Since',
        'Idempotency-Key',
        'X-Requested-With',
        'X-Cart-Token',
        securityConfig.csrfHeaderName,
        securityConfig.requestIdHeader,
    ].map((header) => header.toLowerCase())),
]);

// ==================================================
// EXPOSED RESPONSE HEADERS
// ==================================================

export const CORS_EXPOSED_HEADERS = Object.freeze([
    ...new Set([
        'Content-Type',
        'Content-Length',
        'Content-Disposition',
        'ETag',
        'Last-Modified',
        'Location',
        'Retry-After',
        'RateLimit',
        'RateLimit-Policy',
        'RateLimit-Limit',
        'RateLimit-Remaining',
        'RateLimit-Reset',
        securityConfig.csrfHeaderName,
        securityConfig.requestIdHeader,
    ].map((header) => header.toLowerCase())),
]);

// ==================================================
// ALLOWED HTTP METHODS
// ==================================================

export const CORS_ALLOWED_METHODS = Object.freeze([
    ...new Set(
        corsConfig.allowedMethods.map(
            (method) => method.toUpperCase(),
        ),
    ),
]);

// ==================================================
// CORS OPTIONS
// ==================================================

export const corsOptions = Object.freeze({
    origin: resolveCorsOrigin,

    credentials:
        corsConfig.allowCredentials,

    methods:
        CORS_ALLOWED_METHODS,

    allowedHeaders:
        CORS_ALLOWED_HEADERS,

    exposedHeaders:
        CORS_EXPOSED_HEADERS,

    maxAge:
        corsConfig.maxAgeSeconds,

    preflightContinue: false,

    optionsSuccessStatus: 204,
});

// ==================================================
// CORS MIDDLEWARE
// ==================================================

export const corsMiddleware = cors(
    corsOptions,
);

// ==================================================
// CORS ERROR IDENTIFICATION
// ==================================================

export function isCorsError(error) {
    return (
        error instanceof CorsError
        || error?.code === 'CORS_ORIGIN_NOT_ALLOWED'
    );
}

// ==================================================
// CORS CONFIGURATION SUMMARY
// ==================================================

export function getCorsConfiguration() {
    return {
        environment: IS_PRODUCTION
            ? 'production'
            : 'non-production',

        allowedOrigins:
            getAllowedOrigins(),

        credentials:
            corsConfig.allowCredentials,

        allowedMethods: [
            ...CORS_ALLOWED_METHODS,
        ],

        allowedHeaders: [
            ...CORS_ALLOWED_HEADERS,
        ],

        exposedHeaders: [
            ...CORS_EXPOSED_HEADERS,
        ],

        maxAgeSeconds:
            corsConfig.maxAgeSeconds,

        preflightSuccessStatus: 204,

        wildcardOriginsEnabled: false,

        nullOriginsAllowed: false,
    };
}

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default corsMiddleware;
