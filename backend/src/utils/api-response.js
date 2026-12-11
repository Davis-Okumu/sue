import {
    ApiError,
    HTTP_STATUS,
    normalizeApiError,
    serializeApiError,
} from './api-error.js';

// ==================================================
// RESPONSE CONSTANTS
// ==================================================

export const RESPONSE_STATUS = Object.freeze({
    OK: HTTP_STATUS.OK,
    CREATED: HTTP_STATUS.CREATED,
    ACCEPTED: HTTP_STATUS.ACCEPTED,
    NO_CONTENT: HTTP_STATUS.NO_CONTENT,
});

// ==================================================
// RESPONSE VALIDATION
// ==================================================

function validateResponse(res) {
    if (
        !res
        || typeof res.status !== 'function'
        || typeof res.json !== 'function'
    ) {
        throw new TypeError(
            'A valid Express response object is required.',
        );
    }

    if (res.headersSent) {
        throw new Error(
            'The HTTP response has already been sent.',
        );
    }
}

function validateSuccessStatus(statusCode) {
    if (
        !Number.isInteger(statusCode)
        || statusCode < 200
        || statusCode > 299
        || statusCode === 204
        || statusCode === 205
    ) {
        throw new TypeError(
            'Invalid HTTP status for a JSON success response.',
        );
    }
}

// ==================================================
// REQUEST IDENTIFIER
// ==================================================

export function resolveRequestId(res, requestId) {
    const value = requestId
        ?? res?.req?.requestId
        ?? res?.locals?.requestId
        ?? res?.req?.id
        ?? null;

    if (
        typeof value !== 'string'
        || !/^[A-Za-z0-9_-]{1,128}$/.test(value)
    ) {
        return null;
    }

    return value;
}

// ==================================================
// RESPONSE MESSAGE NORMALIZATION
// ==================================================

function normalizeMessage(message) {
    if (typeof message !== 'string') {
        return null;
    }

    const normalized = message.trim();

    return normalized
        ? normalized.slice(0, 1000)
        : null;
}

// ==================================================
// RESPONSE METADATA
// ==================================================

function normalizeMetadata(metadata) {
    if (
        metadata === null
        || metadata === undefined
    ) {
        return null;
    }

    if (
        typeof metadata !== 'object'
        || Array.isArray(metadata)
    ) {
        throw new TypeError(
            'Response metadata must be an object.',
        );
    }

    return {
        ...metadata,
    };
}

// ==================================================
// BUILD SUCCESS RESPONSE
// ==================================================

export function buildSuccessResponse(
    data = null,
    {
        message = null,
        requestId = null,
        metadata = null,
    } = {},
) {
    const response = {
        success: true,

        data: data ?? null,

        requestId,
    };

    const normalizedMessage =
        normalizeMessage(message);

    if (normalizedMessage) {
        response.message = normalizedMessage;
    }

    const normalizedMetadata =
        normalizeMetadata(metadata);

    if (normalizedMetadata) {
        response.metadata = normalizedMetadata;
    }

    return response;
}

// ==================================================
// BUILD ERROR RESPONSE
// ==================================================

export function buildErrorResponse(
    error,
    {
        requestId = null,
    } = {},
) {
    return serializeApiError(
        error,
        {
            requestId,
        },
    );
}

// ==================================================
// CACHE CONTROL
// ==================================================

function applyCacheControl(
    res,
    cacheControl = 'no-store',
) {
    if (cacheControl === null) {
        return;
    }

    if (
        typeof cacheControl !== 'string'
        || !cacheControl.trim()
        || /[\r\n]/.test(cacheControl)
    ) {
        throw new TypeError(
            'Invalid Cache-Control configuration.',
        );
    }

    res.setHeader(
        'Cache-Control',
        cacheControl,
    );
}

// ==================================================
// RESOURCE LOCATION HEADER
// ==================================================

function applyLocationHeader(
    res,
    location,
) {
    if (
        location === null
        || location === undefined
    ) {
        return;
    }

    if (
        typeof location !== 'string'
        || !location.startsWith('/')
        || location.startsWith('//')
        || /[\r\n\\]/.test(location)
    ) {
        throw new TypeError(
            'Resource location must be a valid internal path.',
        );
    }

    res.setHeader(
        'Location',
        location,
    );
}

// ==================================================
// SEND SUCCESS RESPONSE
// ==================================================

export function sendSuccess(
    res,
    data = null,
    {
        statusCode = RESPONSE_STATUS.OK,
        message = null,
        requestId = null,
        metadata = null,
        cacheControl = 'no-store',
        location = null,
    } = {},
) {
    validateResponse(res);

    validateSuccessStatus(statusCode);

    const response = buildSuccessResponse(
        data,
        {
            message,

            requestId: resolveRequestId(
                res,
                requestId,
            ),

            metadata,
        },
    );

    applyCacheControl(
        res,
        cacheControl,
    );

    applyLocationHeader(
        res,
        location,
    );

    return res
        .status(statusCode)
        .json(response);
}

// ==================================================
// 200 - OK
// ==================================================

export function sendOk(
    res,
    data = null,
    options = {},
) {
    return sendSuccess(
        res,
        data,
        {
            ...options,
            statusCode: RESPONSE_STATUS.OK,
        },
    );
}

// ==================================================
// 201 - CREATED
// ==================================================

export function sendCreated(
    res,
    data = null,
    {
        message = 'Resource created successfully.',
        ...options
    } = {},
) {
    return sendSuccess(
        res,
        data,
        {
            ...options,

            message,

            statusCode:
                RESPONSE_STATUS.CREATED,
        },
    );
}

// ==================================================
// 202 - ACCEPTED
// ==================================================

export function sendAccepted(
    res,
    data = null,
    {
        message = 'The request has been accepted for processing.',
        ...options
    } = {},
) {
    return sendSuccess(
        res,
        data,
        {
            ...options,

            message,

            statusCode:
                RESPONSE_STATUS.ACCEPTED,
        },
    );
}

// ==================================================
// 204 - NO CONTENT
// ==================================================

export function sendNoContent(
    res,
    {
        cacheControl = 'no-store',
    } = {},
) {
    validateResponse(res);

    applyCacheControl(
        res,
        cacheControl,
    );

    return res
        .status(RESPONSE_STATUS.NO_CONTENT)
        .end();
}

// ==================================================
// PAGINATION VALIDATION
// ==================================================

function normalizeInteger(
    value,
    field,
    minimum = 0,
) {
    const normalized =
        typeof value === 'string'
            && /^\d+$/.test(value)
            ? Number(value)
            : value;

    if (
        !Number.isSafeInteger(normalized)
        || normalized < minimum
    ) {
        throw new TypeError(
            `Invalid pagination value: ${field}.`,
        );
    }

    return normalized;
}

// ==================================================
// PAGINATION METADATA
// ==================================================

export function buildPagination(
    {
        page = 1,
        limit = 12,
        total = 0,
    } = {},
) {
    const normalizedPage =
        normalizeInteger(
            page,
            'page',
            1,
        );

    const normalizedLimit =
        normalizeInteger(
            limit,
            'limit',
            1,
        );

    const normalizedTotal =
        normalizeInteger(
            total,
            'total',
            0,
        );

    const totalPages = Math.ceil(
        normalizedTotal / normalizedLimit,
    );

    const hasNextPage =
        normalizedPage < totalPages;

    const hasPreviousPage =
        normalizedPage > 1
        && totalPages > 0;

    const offset =
        (normalizedPage - 1)
        * normalizedLimit;

    if (!Number.isSafeInteger(offset)) {
        throw new TypeError(
            'Pagination offset exceeds the supported range.',
        );
    }

    return {
        page: normalizedPage,

        limit: normalizedLimit,

        total: normalizedTotal,

        totalPages,

        hasNextPage,

        hasPreviousPage,

        nextPage: hasNextPage
            ? normalizedPage + 1
            : null,

        previousPage: hasPreviousPage
            ? normalizedPage - 1
            : null,

        offset,
    };
}

// ==================================================
// COLLECTION KEY VALIDATION
// ==================================================

function validateCollectionKey(collectionKey) {
    const reservedKeys = new Set([
        '__proto__',
        'prototype',
        'constructor',
        'pagination',
        'metadata',
    ]);

    if (
        typeof collectionKey !== 'string'
        || !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(
            collectionKey,
        )
        || reservedKeys.has(collectionKey)
    ) {
        throw new TypeError(
            'Invalid response collection key.',
        );
    }

    return collectionKey;
}

// ==================================================
// BUILD COLLECTION DATA
// ==================================================

export function buildCollectionData(
    items = [],
    {
        collectionKey = 'items',
        metadata = null,
    } = {},
) {
    if (!Array.isArray(items)) {
        throw new TypeError(
            'Collection items must be an array.',
        );
    }

    const key =
        validateCollectionKey(
            collectionKey,
        );

    const data = {
        [key]: items,
    };

    const normalizedMetadata =
        normalizeMetadata(metadata);

    if (normalizedMetadata) {
        data.metadata = normalizedMetadata;
    }

    return data;
}

// ==================================================
// SEND COLLECTION RESPONSE
// ==================================================

export function sendCollection(
    res,
    items = [],
    {
        collectionKey = 'items',
        metadata = null,
        ...options
    } = {},
) {
    const data = buildCollectionData(
        items,
        {
            collectionKey,
            metadata,
        },
    );

    return sendOk(
        res,
        data,
        options,
    );
}

// ==================================================
// BUILD PAGINATED COLLECTION
// ==================================================

export function buildPaginatedData(
    items = [],
    {
        page = 1,
        limit = 12,
        total = 0,
        collectionKey = 'items',
        metadata = null,
    } = {},
) {
    const data = buildCollectionData(
        items,
        {
            collectionKey,
            metadata,
        },
    );

    const pagination = buildPagination({
        page,
        limit,
        total,
    });

    if (items.length > pagination.limit) {
        throw new TypeError(
            'Collection size exceeds the pagination limit.',
        );
    }

    if (
        items.length > Math.max(
            0,
            pagination.total - pagination.offset,
        )
    ) {
        throw new TypeError(
            'Collection size exceeds the remaining records.',
        );
    }

    return {
        ...data,

        pagination,
    };
}

// ==================================================
// SEND PAGINATED RESPONSE
// ==================================================

export function sendPaginated(
    res,
    items = [],
    {
        page = 1,
        limit = 12,
        total = 0,
        collectionKey = 'items',
        metadata = null,
        ...options
    } = {},
) {
    const data = buildPaginatedData(
        items,
        {
            page,
            limit,
            total,
            collectionKey,
            metadata,
        },
    );

    return sendOk(
        res,
        data,
        options,
    );
}

// ==================================================
// SEND SINGLE RESOURCE
// ==================================================

export function sendResource(
    res,
    resource,
    {
        resourceKey = null,
        notFoundMessage =
        'The requested resource was not found.',
        notFoundCode = 'RESOURCE_NOT_FOUND',
        ...options
    } = {},
) {
    if (
        resource === null
        || resource === undefined
    ) {
        throw ApiError.notFound(
            notFoundMessage,
            notFoundCode,
        );
    }

    if (resourceKey === null) {
        return sendOk(
            res,
            resource,
            options,
        );
    }

    const key =
        validateCollectionKey(resourceKey);

    return sendOk(
        res,
        {
            [key]: resource,
        },
        options,
    );
}

// ==================================================
// SEND UPDATED RESOURCE
// ==================================================

export function sendUpdated(
    res,
    data = null,
    {
        message = 'Resource updated successfully.',
        ...options
    } = {},
) {
    return sendOk(
        res,
        data,
        {
            ...options,
            message,
        },
    );
}

// ==================================================
// SEND DELETION CONFIRMATION
// ==================================================

export function sendDeleted(
    res,
    {
        id = null,
        message = 'Resource deleted successfully.',
        ...options
    } = {},
) {
    return sendOk(
        res,
        {
            deleted: true,
            id,
        },
        {
            ...options,
            message,
        },
    );
}

// ==================================================
// SEND OPERATION CONFIRMATION
// ==================================================

export function sendConfirmation(
    res,
    {
        confirmed = true,
        message = 'Operation completed successfully.',
        data = null,
        ...options
    } = {},
) {
    return sendOk(
        res,
        {
            confirmed: confirmed === true,

            result: data,
        },
        {
            ...options,
            message,
        },
    );
}

// ==================================================
// SEND ERROR RESPONSE
// ==================================================

export function sendError(
    res,
    error,
    {
        requestId = null,
    } = {},
) {
    validateResponse(res);

    const normalized =
        normalizeApiError(error);

    const response = buildErrorResponse(
        normalized,
        {
            requestId: resolveRequestId(
                res,
                requestId,
            ),
        },
    );

    applyCacheControl(
        res,
        'no-store',
    );

    if (
        normalized.retryAfter !== null
        && normalized.retryAfter !== undefined
    ) {
        res.setHeader(
            'Retry-After',
            String(normalized.retryAfter),
        );
    }

    return res
        .status(normalized.statusCode)
        .json(response);
}

// ==================================================
// CENTRAL RESPONSE MANAGER
// ==================================================

export const apiResponse = Object.freeze({
    buildSuccess:
        buildSuccessResponse,

    buildError:
        buildErrorResponse,

    buildPagination,

    buildCollection:
        buildCollectionData,

    buildPaginated:
        buildPaginatedData,

    success:
        sendSuccess,

    ok:
        sendOk,

    created:
        sendCreated,

    accepted:
        sendAccepted,

    noContent:
        sendNoContent,

    collection:
        sendCollection,

    paginated:
        sendPaginated,

    resource:
        sendResource,

    updated:
        sendUpdated,

    deleted:
        sendDeleted,

    confirmation:
        sendConfirmation,

    error:
        sendError,
});

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default apiResponse;
