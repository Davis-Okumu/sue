import { randomUUID } from 'node:crypto';

import {
    AsyncLocalStorage,
} from 'node:async_hooks';

import {
    securityConfig,
} from '../config/env.js';

// ==================================================
// REQUEST CONTEXT STORAGE
// ==================================================

const requestContextStorage =
    new AsyncLocalStorage();

// ==================================================
// REQUEST ID CONSTANTS
// ==================================================

export const REQUEST_ID_HEADER =
    securityConfig.requestIdHeader.toLowerCase();

export const REQUEST_ID_PREFIX = 'req_';

export const REQUEST_ID_MAX_LENGTH = 128;

// ==================================================
// REQUEST ID GENERATION
// ==================================================

export function generateRequestId() {
    return `${REQUEST_ID_PREFIX}${randomUUID()}`;
}

// ==================================================
// REQUEST ID VALIDATION
// ==================================================

export function isValidRequestId(value) {
    return (
        typeof value === 'string'
        && value.length > 0
        && value.length <= REQUEST_ID_MAX_LENGTH
        && /^[A-Za-z0-9_-]+$/.test(value)
    );
}

// ==================================================
// INCOMING REQUEST ID
// ==================================================

export function getIncomingRequestId(req) {
    const value =
        req?.headers?.[REQUEST_ID_HEADER];

    if (!isValidRequestId(value)) {
        return null;
    }

    return value;
}

// ==================================================
// REQUEST ID RESOLUTION
// ==================================================

export function resolveRequestId(req) {
    if (isValidRequestId(req?.requestId)) {
        return req.requestId;
    }

    return generateRequestId();
}

// ==================================================
// REQUEST CONTEXT CREATION
// ==================================================

function createRequestContext(
    req,
    requestId,
) {
    return Object.freeze({
        requestId,

        incomingRequestId:
            getIncomingRequestId(req),

        method:
            req.method ?? null,

        startedAt:
            new Date().toISOString(),

        startedAtMs:
            Date.now(),

        startedAtPerformance:
            performance.now(),
    });
}

// ==================================================
// REQUEST IDENTIFICATION MIDDLEWARE
// ==================================================

export function requestIdMiddleware(
    req,
    res,
    next,
) {
    // Generate a server-controlled identifier.
    //
    // Client-supplied identifiers are retained
    // separately for optional correlation.

    const requestId =
        generateRequestId();

    const context =
        createRequestContext(
            req,
            requestId,
        );

    // Attach request identification to Express.

    req.id = requestId;

    req.requestId = requestId;

    req.incomingRequestId =
        context.incomingRequestId;

    req.requestStartedAt =
        context.startedAt;

    req.requestStartedAtMs =
        context.startedAtMs;

    // Make request information available
    // through Express response locals.

    res.locals.requestId =
        requestId;

    res.locals.requestStartedAt =
        context.startedAt;

    // Return the server-generated identifier
    // to the requesting client.

    res.setHeader(
        REQUEST_ID_HEADER,
        requestId,
    );

    // Preserve request context throughout
    // asynchronous downstream operations.

    return requestContextStorage.run(
        context,
        () => next(),
    );
}

// ==================================================
// CURRENT REQUEST CONTEXT
// ==================================================

export function getRequestContext() {
    return requestContextStorage.getStore()
        ?? null;
}

// ==================================================
// CURRENT REQUEST ID
// ==================================================

export function getCurrentRequestId() {
    return getRequestContext()?.requestId
        ?? null;
}

// ==================================================
// CURRENT INCOMING REQUEST ID
// ==================================================

export function getCurrentIncomingRequestId() {
    return getRequestContext()?.incomingRequestId
        ?? null;
}

// ==================================================
// CURRENT REQUEST METHOD
// ==================================================

export function getCurrentRequestMethod() {
    return getRequestContext()?.method
        ?? null;
}

// ==================================================
// REQUEST START TIME
// ==================================================

export function getRequestStartedAt() {
    return getRequestContext()?.startedAt
        ?? null;
}

// ==================================================
// REQUEST DURATION
// ==================================================

export function getRequestDurationMs() {
    const context =
        getRequestContext();

    if (!context) {
        return null;
    }

    return Math.max(
        0,
        Math.round(
            performance.now()
            - context.startedAtPerformance,
        ),
    );
}

// ==================================================
// REQUEST CONTEXT AVAILABILITY
// ==================================================

export function hasRequestContext() {
    return getRequestContext() !== null;
}

// ==================================================
// REQUEST CONTEXT SUMMARY
// ==================================================

export function getRequestContextSummary() {
    const context =
        getRequestContext();

    if (!context) {
        return null;
    }

    return {
        requestId:
            context.requestId,

        method:
            context.method,

        startedAt:
            context.startedAt,

        durationMs:
            getRequestDurationMs(),
    };
}

// ==================================================
// REQUEST LOG CONTEXT
// ==================================================

export function getRequestLogContext() {
    const context =
        getRequestContext();

    if (!context) {
        return {};
    }

    return {
        requestId:
            context.requestId,

        method:
            context.method,

        durationMs:
            getRequestDurationMs(),
    };
}

// ==================================================
// REQUEST IDENTIFICATION CONFIGURATION
// ==================================================

export function getRequestIdConfiguration() {
    return {
        headerName:
            REQUEST_ID_HEADER,

        prefix:
            REQUEST_ID_PREFIX,

        generator:
            'crypto.randomUUID',

        maxLength:
            REQUEST_ID_MAX_LENGTH,

        serverGenerated:
            true,

        acceptsClientCorrelationId:
            true,

        trustsClientRequestId:
            false,

        asynchronousContextEnabled:
            true,
    };
}

// ==================================================
// CENTRAL REQUEST CONTEXT MANAGER
// ==================================================

export const requestContext = Object.freeze({
    middleware:
        requestIdMiddleware,

    generateId:
        generateRequestId,

    isValidId:
        isValidRequestId,

    resolveId:
        resolveRequestId,

    getIncomingId:
        getIncomingRequestId,

    getContext:
        getRequestContext,

    getCurrentId:
        getCurrentRequestId,

    getCurrentIncomingId:
        getCurrentIncomingRequestId,

    getMethod:
        getCurrentRequestMethod,

    getStartedAt:
        getRequestStartedAt,

    getDuration:
        getRequestDurationMs,

    hasContext:
        hasRequestContext,

    getSummary:
        getRequestContextSummary,

    getLogContext:
        getRequestLogContext,

    getConfiguration:
        getRequestIdConfiguration,
});

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default requestIdMiddleware;
