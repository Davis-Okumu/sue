import {
    IS_PRODUCTION,
    securityConfig,
    loggingConfig,
} from '../config/env.js';

import {
    ApiError,
    normalizeApiError,
} from '../utils/api-error.js';

import {
    sendError,
} from '../utils/api-response.js';

import {
    getCurrentRequestId,
    getRequestDurationMs,
    isValidRequestId,
} from './request-id.js';

// ==================================================
// ERROR HANDLING CONSTANTS
// ==================================================

export const ERROR_LOG_LEVELS = Object.freeze({
    DEBUG: 'debug',
    INFO: 'info',
    WARN: 'warn',
    ERROR: 'error',
    SILENT: 'silent',
});

export const ERROR_CATEGORIES = Object.freeze({
    VALIDATION: 'validation',
    AUTHENTICATION: 'authentication',
    AUTHORIZATION: 'authorization',
    NOT_FOUND: 'not_found',
    CONFLICT: 'conflict',
    RATE_LIMIT: 'rate_limit',
    CLIENT: 'client',
    DATABASE: 'database',
    SESSION: 'session',
    SERVICE_UNAVAILABLE: 'service_unavailable',
    SERVER: 'server',
});

const logLevelPriority = Object.freeze({
    debug: 10,
    info: 20,
    warn: 30,
    error: 40,
    silent: 100,
});

const allowedHttpMethods = new Set([
    'GET',
    'HEAD',
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
    'OPTIONS',
    'CONNECT',
    'TRACE',
]);

// ==================================================
// SAFE ERROR CODE NORMALIZATION
// ==================================================

export function normalizeErrorCode(value) {
    if (
        typeof value !== 'string'
        || value.length > 100
        || !/^[A-Z][A-Z0-9_]*$/.test(value)
        || value.trim() !== value
    ) {
        return 'UNKNOWN_ERROR';
    }

    return value;
}

// ==================================================
// SAFE HTTP METHOD
// ==================================================

export function getSafeRequestMethod(req) {
    const method =
        typeof req?.method === 'string'
            ? req.method.toUpperCase()
            : null;

    return allowedHttpMethods.has(method)
        ? method
        : 'UNKNOWN';
}

// ==================================================
// RESOLVE ERROR REQUEST IDENTIFIER
// ==================================================

export function resolveErrorRequestId(
    req,
    res,
) {
    const candidates = [
        req?.requestId,
        res?.locals?.requestId,
        req?.id,
        getCurrentRequestId(),
    ];

    for (const candidate of candidates) {
        if (isValidRequestId(candidate)) {
            return candidate;
        }
    }

    return null;
}

// ==================================================
// NORMALIZE REQUEST DURATION
// ==================================================

export function resolveErrorRequestDuration(req) {
    const contextDuration =
        getRequestDurationMs();

    if (
        Number.isFinite(contextDuration)
        && contextDuration >= 0
    ) {
        return Math.round(
            contextDuration,
        );
    }

    const startedAt =
        req?.requestStartedAtMs;

    if (
        Number.isFinite(startedAt)
        && startedAt > 0
    ) {
        return Math.max(
            0,
            Date.now() - startedAt,
        );
    }

    return null;
}

// ==================================================
// ERROR CATEGORY RESOLUTION
// ==================================================

export function resolveErrorCategory(error) {
    const statusCode =
        error?.statusCode ?? 500;

    const code =
        normalizeErrorCode(error?.code);

    if (code.startsWith('DATABASE_')) {
        return ERROR_CATEGORIES.DATABASE;
    }

    if (
        code.startsWith('SESSION_STORE_')
        || code === 'SESSION_SHUTTING_DOWN'
        || code === 'SESSION_MIDDLEWARE_UNAVAILABLE'
    ) {
        return ERROR_CATEGORIES.SESSION;
    }

    if (
        code === 'VALIDATION_ERROR'
        || statusCode === 422
    ) {
        return ERROR_CATEGORIES.VALIDATION;
    }

    switch (statusCode) {
        case 401:
            return ERROR_CATEGORIES.AUTHENTICATION;

        case 403:
            return ERROR_CATEGORIES.AUTHORIZATION;

        case 404:
            return ERROR_CATEGORIES.NOT_FOUND;

        case 409:
            return ERROR_CATEGORIES.CONFLICT;

        case 429:
            return ERROR_CATEGORIES.RATE_LIMIT;

        case 503:
            return ERROR_CATEGORIES.SERVICE_UNAVAILABLE;

        default:
            if (statusCode >= 500) {
                return ERROR_CATEGORIES.SERVER;
            }

            return ERROR_CATEGORIES.CLIENT;
    }
}

// ==================================================
// ERROR LOG LEVEL RESOLUTION
// ==================================================

export function resolveErrorLogLevel(error) {
    const statusCode =
        error?.statusCode ?? 500;

    if (
        statusCode >= 500
        || error?.isOperational === false
    ) {
        return ERROR_LOG_LEVELS.ERROR;
    }

    if (
        statusCode === 401
        || statusCode === 403
        || statusCode === 429
    ) {
        return ERROR_LOG_LEVELS.WARN;
    }

    if (statusCode === 404) {
        return ERROR_LOG_LEVELS.DEBUG;
    }

    return ERROR_LOG_LEVELS.INFO;
}

// ==================================================
// CHECK LOG LEVEL AVAILABILITY
// ==================================================

export function shouldLogError(level) {
    const configuredLevel =
        loggingConfig.level;

    if (
        configuredLevel === ERROR_LOG_LEVELS.SILENT
        || level === ERROR_LOG_LEVELS.SILENT
    ) {
        return false;
    }

    const configuredPriority =
        logLevelPriority[configuredLevel]
        ?? logLevelPriority.info;

    const requestedPriority =
        logLevelPriority[level]
        ?? logLevelPriority.error;

    return (
        requestedPriority
        >= configuredPriority
    );
}

// ==================================================
// SAFE ERROR TYPE
// ==================================================

export function resolveSafeErrorType(error) {
    if (error instanceof ApiError) {
        return 'ApiError';
    }

    if (error instanceof TypeError) {
        return 'TypeError';
    }

    if (error instanceof SyntaxError) {
        return 'SyntaxError';
    }

    if (error instanceof RangeError) {
        return 'RangeError';
    }

    if (error instanceof ReferenceError) {
        return 'ReferenceError';
    }

    if (error instanceof Error) {
        return 'Error';
    }

    return 'UnknownError';
}

// ==================================================
// SAFE STACK TRACE EXTRACTION
// ==================================================

export function getSafeErrorStack(error) {
    if (
        IS_PRODUCTION
        || !loggingConfig.errorStackEnabled
        || typeof error?.stack !== 'string'
    ) {
        return null;
    }

    // Exclude the first stack line because it
    // normally contains the original error message.
    //
    // Do not include arbitrary exception messages,
    // request data or database query contents.

    const frames = error.stack
        .split('\n')
        .slice(1)
        .filter((line) => (
            line.trim().startsWith('at ')
        ))
        .slice(0, 10)
        .map((line) => {
            const match = line.match(
                /:(\d+):(\d+)\)?$/,
            );

            if (!match) {
                return null;
            }

            return {
                line: Number(match[1]),
                column: Number(match[2]),
            };
        })
        .filter(Boolean);

    return frames.length > 0
        ? frames
        : null;
}

// ==================================================
// BUILD STRUCTURED ERROR LOG
// ==================================================

export function buildErrorLog(
    originalError,
    normalizedError,
    req,
    res,
) {
    const level =
        resolveErrorLogLevel(
            normalizedError,
        );

    const entry = {
        timestamp:
            new Date().toISOString(),

        level,

        event:
            'http_request_error',

        requestId:
            resolveErrorRequestId(
                req,
                res,
            ),

        method:
            getSafeRequestMethod(req),

        statusCode:
            normalizedError.statusCode,

        code:
            normalizeErrorCode(
                normalizedError.code,
            ),

        category:
            resolveErrorCategory(
                normalizedError,
            ),

        errorType:
            resolveSafeErrorType(
                originalError,
            ),

        operational:
            normalizedError.isOperational === true,

        retryable:
            normalizedError.retryable === true,

        retryAfter:
            normalizedError.retryAfter ?? null,

        durationMs:
            resolveErrorRequestDuration(req),

        headersSent:
            res?.headersSent === true,
    };

    const stack =
        getSafeErrorStack(
            originalError,
        );

    if (stack) {
        entry.stackFrames = stack;
    }

    return entry;
}

// ==================================================
// DEFAULT ERROR LOGGER
// ==================================================

export function defaultErrorLogger(entry) {
    const serialized =
        JSON.stringify(entry);

    switch (entry.level) {
        case ERROR_LOG_LEVELS.ERROR:
            console.error(serialized);
            break;

        case ERROR_LOG_LEVELS.WARN:
            console.warn(serialized);
            break;

        case ERROR_LOG_LEVELS.DEBUG:
            console.debug(serialized);
            break;

        default:
            console.info(serialized);
            break;
    }
}

// ==================================================
// LOG APPLICATION ERROR
// ==================================================

export function logApplicationError(
    originalError,
    normalizedError,
    req,
    res,
    {
        logger = defaultErrorLogger,
    } = {},
) {
    const entry =
        buildErrorLog(
            originalError,
            normalizedError,
            req,
            res,
        );

    if (!shouldLogError(entry.level)) {
        return entry;
    }

    try {
        logger(entry);
    } catch {
        // Logging failures must not prevent
        // the API from returning an error response.

        try {
            console.error(
                JSON.stringify({
                    timestamp:
                        new Date().toISOString(),

                    level: 'error',

                    event: 'error_logger_failure',

                    requestId:
                        entry.requestId,
                }),
            );
        } catch {
            // The fallback logger is best-effort.
        }
    }

    return entry;
}

// ==================================================
// NORMALIZE APPLICATION ERROR
// ==================================================

export function normalizeApplicationError(error) {
    try {
        const normalized =
            normalizeApiError(error);

        if (
            !(normalized instanceof ApiError)
            || !Number.isInteger(
                normalized.statusCode,
            )
            || normalized.statusCode < 400
            || normalized.statusCode > 599
        ) {
            return ApiError.internal();
        }

        return normalized;
    } catch {
        return ApiError.internal();
    }
}

// ==================================================
// BUILD EMERGENCY ERROR RESPONSE
// ==================================================

export function buildEmergencyErrorResponse(
    requestId = null,
) {
    return {
        success: false,

        error: {
            code: 'INTERNAL_ERROR',

            message:
                'An unexpected server error occurred.',

            details: null,
        },

        requestId:
            isValidRequestId(requestId)
                ? requestId
                : null,
    };
}

// ==================================================
// SEND EMERGENCY ERROR RESPONSE
// ==================================================

export function sendEmergencyErrorResponse(
    req,
    res,
) {
    const requestId =
        resolveErrorRequestId(
            req,
            res,
        );

    // Remove response headers that may no longer
    // apply after a failed response operation.

    res.removeHeader('Content-Length');
    res.removeHeader('Content-Encoding');
    res.removeHeader('Content-Disposition');
    res.removeHeader('Location');
    res.removeHeader('ETag');
    res.removeHeader('Retry-After');

    res.setHeader(
        'Cache-Control',
        'no-store',
    );

    return res
        .status(500)
        .json(
            buildEmergencyErrorResponse(
                requestId,
            ),
        );
}

// ==================================================
// CREATE CENTRALIZED ERROR HANDLER
// ==================================================

export function createErrorHandler({
    logger = defaultErrorLogger,
} = {}) {
    if (typeof logger !== 'function') {
        throw new TypeError(
            'The error logger must be a function.',
        );
    }

    // Express identifies error middleware by
    // its four-argument function signature.

    return function centralizedErrorHandler(
        error,
        req,
        res,
        next,
    ) {
        const normalizedError =
            normalizeApplicationError(
                error,
            );

        try {
            logApplicationError(
                error,
                normalizedError,
                req,
                res,
                {
                    logger,
                },
            );
        } catch {
            // A diagnostic failure must not
            // prevent error response handling.
        }

        // Once response headers have been sent,
        // another JSON response cannot be written.

        if (res.headersSent) {
            return next(
                normalizedError,
            );
        }

        const requestId =
            resolveErrorRequestId(
                req,
                res,
            );

        try {
            return sendError(
                res,
                normalizedError,
                {
                    requestId,
                },
            );
        } catch {
            if (res.headersSent) {
                return next(
                    ApiError.internal(),
                );
            }

            try {
                return sendEmergencyErrorResponse(
                    req,
                    res,
                );
            } catch {
                return next(
                    ApiError.internal(),
                );
            }
        }
    };
}

// ==================================================
// DEFAULT CENTRALIZED ERROR HANDLER
// ==================================================

export const errorHandler =
    createErrorHandler();

// ==================================================
// ERROR HANDLING CONFIGURATION SUMMARY
// ==================================================

export function getErrorHandlerConfiguration() {
    return {
        responseFormat:
            'json',

        centralizedErrorHandling:
            true,

        standardizedErrorResponses:
            true,

        requestIdSupported:
            true,

        structuredLogging:
            true,

        logLevel:
            loggingConfig.level,

        production:
            IS_PRODUCTION,

        stackLoggingEnabled:
            !IS_PRODUCTION
            && loggingConfig.errorStackEnabled,

        stackResponseEnabled:
            false,

        configuredExposeErrorStack:
            securityConfig.exposeErrorStack,

        rawErrorMessageLogging:
            false,

        requestBodyLogging:
            false,

        requestHeaderLogging:
            false,

        queryParameterLogging:
            false,

        requestUrlLogging:
            false,

        cookieLogging:
            false,

        sessionTokenLogging:
            false,

        databaseQueryLogging:
            false,

        emergencyResponseSupported:
            true,

        automaticErrorRetry:
            false,
    };
}

// ==================================================
// CENTRAL ERROR HANDLING MANAGER
// ==================================================

export const errorHandlerManager = Object.freeze({
    middleware:
        errorHandler,

    createMiddleware:
        createErrorHandler,

    normalizeError:
        normalizeApplicationError,

    normalizeErrorCode,

    resolveCategory:
        resolveErrorCategory,

    resolveLogLevel:
        resolveErrorLogLevel,

    resolveRequestId:
        resolveErrorRequestId,

    resolveRequestDuration:
        resolveErrorRequestDuration,

    buildLog:
        buildErrorLog,

    logError:
        logApplicationError,

    shouldLog:
        shouldLogError,

    buildEmergencyResponse:
        buildEmergencyErrorResponse,

    getConfiguration:
        getErrorHandlerConfiguration,
});

// ==================================================
// NAMED ALIASES
// ==================================================

export const errorHandlerMiddleware =
    errorHandler;

export const globalErrorHandler =
    errorHandler;

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default errorHandler;
