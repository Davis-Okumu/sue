import {
    ApiError,
} from '../utils/api-error.js';

// ==================================================
// NOT FOUND ERROR CODES
// ==================================================

export const NOT_FOUND_ERROR_CODES = Object.freeze({
    ROUTE_NOT_FOUND: 'ROUTE_NOT_FOUND',

    RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',

    METHOD_NOT_ALLOWED: 'METHOD_NOT_ALLOWED',
});

// ==================================================
// HTTP METHODS
// ==================================================

const supportedHttpMethods = new Set([
    'GET',
    'HEAD',
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
    'OPTIONS',
]);

// ==================================================
// NORMALIZE HTTP METHOD
// ==================================================

export function normalizeHttpMethod(method) {
    if (typeof method !== 'string') {
        return null;
    }

    const normalized =
        method.trim().toUpperCase();

    return supportedHttpMethods.has(normalized)
        ? normalized
        : null;
}

// ==================================================
// CREATE ROUTE NOT FOUND ERROR
// ==================================================

export function createRouteNotFoundError() {
    return ApiError.notFound(
        'The requested API endpoint was not found.',

        NOT_FOUND_ERROR_CODES.ROUTE_NOT_FOUND,
    );
}

// ==================================================
// CREATE RESOURCE NOT FOUND ERROR
// ==================================================

export function createResourceNotFoundError(
    message = 'The requested resource was not found.',
    code = NOT_FOUND_ERROR_CODES.RESOURCE_NOT_FOUND,
) {
    return ApiError.notFound(
        message,
        code,
    );
}

// ==================================================
// NORMALIZE ALLOWED METHODS
// ==================================================

export function normalizeAllowedMethods(methods) {
    if (
        !Array.isArray(methods)
        || methods.length === 0
    ) {
        throw new TypeError(
            'At least one allowed HTTP method is required.',
        );
    }

    const normalizedMethods = new Set();

    for (const method of methods) {
        const normalized =
            normalizeHttpMethod(method);

        if (!normalized) {
            throw new TypeError(
                'An unsupported HTTP method was provided.',
            );
        }

        normalizedMethods.add(normalized);
    }

    // Express automatically supports HEAD for
    // GET routes unless explicitly overridden.

    if (normalizedMethods.has('GET')) {
        normalizedMethods.add('HEAD');
    }

    return [...normalizedMethods];
}

// ==================================================
// CREATE METHOD NOT ALLOWED ERROR
// ==================================================

export function createMethodNotAllowedError() {
    return ApiError.methodNotAllowed(
        'The requested HTTP method is not allowed for this endpoint.',

        NOT_FOUND_ERROR_CODES.METHOD_NOT_ALLOWED,
    );
}

// ==================================================
// METHOD NOT ALLOWED MIDDLEWARE FACTORY
// ==================================================

export function methodNotAllowed(allowedMethods) {
    const methods =
        normalizeAllowedMethods(
            allowedMethods,
        );

    const allowHeader =
        methods.join(', ');

    return function methodNotAllowedMiddleware(
        req,
        res,
        next,
    ) {
        if (res.headersSent) {
            return next();
        }

        const requestMethod =
            normalizeHttpMethod(req.method);

        // This middleware is intended to be mounted
        // after all supported handlers for a route.

        if (
            requestMethod
            && methods.includes(requestMethod)
        ) {
            return next();
        }

        res.setHeader(
            'Allow',
            allowHeader,
        );

        return next(
            createMethodNotAllowedError(),
        );
    };
}

// ==================================================
// ASSERT RESOURCE EXISTS
// ==================================================

export function assertResourceExists(
    resource,
    {
        message =
        'The requested resource was not found.',

        code =
        NOT_FOUND_ERROR_CODES.RESOURCE_NOT_FOUND,
    } = {},
) {
    if (
        resource === null
        || resource === undefined
    ) {
        throw createResourceNotFoundError(
            message,
            code,
        );
    }

    return resource;
}

// ==================================================
// ASSERT COLLECTION RESOURCE EXISTS
// ==================================================

export function assertCollectionResourceExists(
    collection,
    {
        message =
        'The requested resource was not found.',

        code =
        NOT_FOUND_ERROR_CODES.RESOURCE_NOT_FOUND,
    } = {},
) {
    if (!Array.isArray(collection)) {
        throw new TypeError(
            'The resource collection must be an array.',
        );
    }

    if (collection.length === 0) {
        throw createResourceNotFoundError(
            message,
            code,
        );
    }

    return collection;
}

// ==================================================
// CENTRAL NOT FOUND MIDDLEWARE
// ==================================================

export function notFound(
    _req,
    res,
    next,
) {
    if (res.headersSent) {
        return next();
    }

    return next(
        createRouteNotFoundError(),
    );
}

// ==================================================
// CHECK NOT FOUND ERROR
// ==================================================

export function isNotFoundError(error) {
    return (
        error instanceof ApiError
        && error.statusCode === 404
    );
}

// ==================================================
// CHECK ROUTE NOT FOUND ERROR
// ==================================================

export function isRouteNotFoundError(error) {
    return (
        isNotFoundError(error)
        && error.code
        === NOT_FOUND_ERROR_CODES.ROUTE_NOT_FOUND
    );
}

// ==================================================
// CHECK METHOD NOT ALLOWED ERROR
// ==================================================

export function isMethodNotAllowedError(error) {
    return (
        error instanceof ApiError
        && error.statusCode === 405
    );
}

// ==================================================
// NOT FOUND CONFIGURATION SUMMARY
// ==================================================

export function getNotFoundConfiguration() {
    return {
        routeNotFoundStatus: 404,

        resourceNotFoundStatus: 404,

        methodNotAllowedStatus: 405,

        responseFormat: 'json',

        centralizedErrorHandling: true,

        automaticMethodDetection: false,

        explicitMethodHandling: true,

        exposesRequestUrl: false,

        exposesQueryParameters: false,

        exposesRequestBody: false,

        exposesStackTrace: false,

        supportedHttpMethods: [
            ...supportedHttpMethods,
        ],
    };
}

// ==================================================
// CENTRAL NOT FOUND MANAGER
// ==================================================

export const notFoundManager = Object.freeze({
    middleware:
        notFound,

    methodNotAllowed,

    createRouteError:
        createRouteNotFoundError,

    createResourceError:
        createResourceNotFoundError,

    createMethodError:
        createMethodNotAllowedError,

    assertResourceExists,

    assertCollectionResourceExists,

    isNotFoundError,

    isRouteNotFoundError,

    isMethodNotAllowedError,

    normalizeHttpMethod,

    normalizeAllowedMethods,

    getConfiguration:
        getNotFoundConfiguration,
});

// ==================================================
// NAMED ALIASES
// ==================================================

export const notFoundMiddleware =
    notFound;

export const routeNotFound =
    notFound;

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default notFound;
