import {
    ApiError,
} from '../../utils/api-error.js';

import {
    sendOk,
} from '../../utils/api-response.js';

import {
    CONTENT_VALIDATION_OPERATIONS,
    HOME_CONTENT_SECTION_KEYS,
    requireValidatedContentRequest,
} from './content.validation.js';

import * as contentService from './content.service.js';

/* =========================================================
   SUE — CONTENT CONTROLLER

   Responsibilities:
   - Trusted request validation
   - Published page responses
   - Published section responses
   - Page SEO responses
   - Homepage composition responses
   - Navigation responses
   - Footer responses
   - Response structure enforcement
   - JSON response safety
   - HTTP cache-control
   - Centralized error forwarding

   Database access and content composition remain
   the responsibility of content.service.js.
========================================================= */

/* =========================================================
   1. CONTROLLER LIMITS
========================================================= */

export const CONTENT_CONTROLLER_LIMITS =
    Object.freeze({
        MAX_RESPONSE_BYTES:
            2 * 1024 * 1024,

        MAX_JSON_DEPTH:
            32,

        MAX_JSON_NODES:
            25000,
    });

/* =========================================================
   2. CONTROLLER OPERATIONS
========================================================= */

export const CONTENT_CONTROLLER_OPERATIONS =
    Object.freeze({
        PAGE: 'page',

        SECTION: 'section',

        SEO: 'seo',

        HOMEPAGE: 'homepage',

        NAVIGATION: 'navigation',

        FOOTER: 'footer',
    });

/* =========================================================
   3. CONTROLLER ERROR CODES
========================================================= */

export const CONTENT_CONTROLLER_ERROR_CODES =
    Object.freeze({
        INVALID_OPERATION:
            'INVALID_CONTENT_CONTROLLER_OPERATION',

        VALIDATED_REQUEST_REQUIRED:
            'VALIDATED_CONTENT_REQUEST_REQUIRED',

        SERVICE_UNAVAILABLE:
            'CONTENT_SERVICE_UNAVAILABLE',

        INVALID_RESPONSE:
            'INVALID_CONTENT_RESPONSE',

        PUBLICATION_REQUIRED:
            'CONTENT_PUBLICATION_REQUIRED',

        UNSAFE_RESPONSE:
            'UNSAFE_CONTENT_RESPONSE',

        RESPONSE_TOO_LARGE:
            'CONTENT_RESPONSE_TOO_LARGE',
    });

/* =========================================================
   4. CONTROLLER ERROR CLASS
========================================================= */

export class ContentControllerError extends ApiError {
    constructor(
        message,

        code =
        CONTENT_CONTROLLER_ERROR_CODES.INVALID_RESPONSE,

        statusCode = 500,

        details = [],
    ) {
        super(
            statusCode,

            message,

            {
                code,

                details,

                isOperational:
                    statusCode < 500
                    || statusCode === 503,

                expose:
                    statusCode < 500
                    || statusCode === 503,
            },
        );

        this.name = 'ContentControllerError';
    }
}

/* =========================================================
   5. OPERATION MAPPINGS
========================================================= */

const OPERATIONS =
    CONTENT_CONTROLLER_OPERATIONS;

const VALIDATION_OPERATIONS =
    CONTENT_VALIDATION_OPERATIONS;

const CONTENT_SERVICE_ADAPTERS =
    Object.freeze({
        [OPERATIONS.PAGE]:
            'getContentPageFromRequest',

        [OPERATIONS.SECTION]:
            'getContentSectionFromRequest',

        [OPERATIONS.SEO]:
            'getContentSeoFromRequest',

        [OPERATIONS.HOMEPAGE]:
            'getHomepageFromRequest',

        [OPERATIONS.NAVIGATION]:
            'getNavigationFromRequest',

        [OPERATIONS.FOOTER]:
            'getFooterFromRequest',
    });

const CONTENT_REQUEST_OPERATIONS =
    Object.freeze({
        [OPERATIONS.PAGE]:
            VALIDATION_OPERATIONS.PAGE,

        [OPERATIONS.SECTION]:
            VALIDATION_OPERATIONS.SECTION,

        [OPERATIONS.SEO]:
            VALIDATION_OPERATIONS.SEO,

        [OPERATIONS.HOMEPAGE]:
            VALIDATION_OPERATIONS.HOMEPAGE,

        [OPERATIONS.NAVIGATION]:
            VALIDATION_OPERATIONS.NAVIGATION,

        [OPERATIONS.FOOTER]:
            VALIDATION_OPERATIONS.FOOTER,
    });

/* =========================================================
   6. GENERAL HELPERS
========================================================= */

function isPlainObject(value) {
    if (
        value === null
        || typeof value !== 'object'
        || Array.isArray(value)
    ) {
        return false;
    }

    const prototype =
        Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype
        || prototype === null
    );
}

function hasOwn(object, key) {
    return Object.prototype.hasOwnProperty.call(
        object,
        key,
    );
}

function isNonEmptyString(value) {
    return (
        typeof value === 'string'
        && value.trim().length > 0
    );
}

function createControllerError(
    message,

    code =
    CONTENT_CONTROLLER_ERROR_CODES.INVALID_RESPONSE,

    statusCode = 500,
) {
    return new ContentControllerError(
        message,
        code,
        statusCode,
    );
}

/* =========================================================
   7. HTTP CACHE HEADERS
========================================================= */

export function setContentResponseHeaders(res) {
    res.setHeader(
        'Cache-Control',

        'private, no-store, no-cache, must-revalidate, max-age=0',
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
        'Surrogate-Control',
        'no-store',
    );

    return res;
}

export function contentResponseHeaders(
    _req,
    res,
    next,
) {
    try {
        setContentResponseHeaders(res);

        return next();
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   8. TRUSTED REQUEST ENFORCEMENT

   The validation module owns the private WeakMap
   containing trusted validation envelopes.

   A manually constructed request property is
   not sufficient to authorize an operation.
========================================================= */

export function assertValidatedContentRequest(
    req,
    operation,
) {
    const expectedOperation =
        CONTENT_REQUEST_OPERATIONS[operation];

    if (!expectedOperation) {
        throw createControllerError(
            'The requested content operation is invalid.',

            CONTENT_CONTROLLER_ERROR_CODES.INVALID_OPERATION,
        );
    }

    return requireValidatedContentRequest(
        req,
        expectedOperation,
    );
}

/* =========================================================
   9. SERVICE ADAPTER RESOLUTION
========================================================= */

function resolveContentServiceAdapter(operation) {
    const adapterName =
        CONTENT_SERVICE_ADAPTERS[operation];

    if (!adapterName) {
        throw createControllerError(
            'The requested content operation is invalid.',

            CONTENT_CONTROLLER_ERROR_CODES.INVALID_OPERATION,
        );
    }

    const adapter =
        contentService[adapterName];

    if (typeof adapter !== 'function') {
        throw createControllerError(
            'The content service is unavailable.',

            CONTENT_CONTROLLER_ERROR_CODES.SERVICE_UNAVAILABLE,

            503,
        );
    }

    return adapter;
}

/* =========================================================
   10. CONTROLLER COMPATIBILITY ASSERTION

   Internal startup contract check.

   No database queries or application requests
   are performed here.
========================================================= */

export function assertContentControllerCompatibility() {
    for (const operation of Object.values(OPERATIONS)) {
        resolveContentServiceAdapter(operation);

        if (
            !isNonEmptyString(
                CONTENT_REQUEST_OPERATIONS[operation],
            )
        ) {
            throw createControllerError(
                'Content validation is not configured correctly.',

                CONTENT_CONTROLLER_ERROR_CODES.SERVICE_UNAVAILABLE,

                503,
            );
        }
    }

    return true;
}

/* =========================================================
   11. PUBLISHED RESPONSE ENFORCEMENT
========================================================= */

function assertPublishedResponse(
    value,

    {
        requireStatus = true,
    } = {},
) {
    if (!isPlainObject(value)) {
        throw createControllerError(
            'The content service returned an invalid response.',
        );
    }

    const validStatus =
        requireStatus
            ? value.status === 'published'
            : (
                !hasOwn(value, 'status')
                || value.status === 'published'
            );

    if (
        !validStatus

        || value.published !== true

        || value.isMock !== false

        || value.isPreview !== false

        || value.isDraft === true

        || value.enabled === false

        || value.visible === false
    ) {
        throw createControllerError(
            'The requested content is not publicly available.',

            CONTENT_CONTROLLER_ERROR_CODES.PUBLICATION_REQUIRED,

            404,
        );
    }

    return value;
}

/* =========================================================
   12. RESPONSE PROPERTY PROTECTION
========================================================= */

const UNSAFE_PROPERTY_NAMES =
    new Set([
        '__proto__',

        'prototype',

        'constructor',
    ]);

const PRIVATE_PROPERTY_NAMES =
    new Set([
        'password',

        'passwordhash',

        'passwordsalt',

        'accesstoken',

        'refreshtoken',

        'resettoken',

        'sessiontoken',

        'csrftoken',

        'apikey',

        'apisecret',

        'clientsecret',

        'privatekey',

        'secretkey',

        'internalnotes',

        'adminnotes',

        'draftcontent',

        'previewtoken',
    ]);

function normalizePropertyName(value) {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9]/gu, '');
}

/* =========================================================
   13. EXPLICIT UNPUBLISHED CONTENT PROTECTION

   Do not interpret every nested enabled:false
   property as unpublished content.

   Some legitimate configuration objects use
   disabled settings.

   Explicit publication and preview markers
   remain prohibited.
========================================================= */

function isExplicitTrue(value) {
    return (
        value === true
        || value === 1
        || value === '1'
        || (
            typeof value === 'string'
            && value.trim().toLowerCase() === 'true'
        )
    );
}

function isExplicitFalse(value) {
    return (
        value === false
        || value === 0
        || value === '0'
        || (
            typeof value === 'string'
            && value.trim().toLowerCase() === 'false'
        )
    );
}

function readOwnDataProperty(object, key) {
    const descriptor =
        Object.getOwnPropertyDescriptor(
            object,
            key,
        );

    if (!descriptor) {
        return undefined;
    }

    if (!hasOwn(descriptor, 'value')) {
        throw createControllerError(
            'The content response contains an unsafe property.',

            CONTENT_CONTROLLER_ERROR_CODES.UNSAFE_RESPONSE,
        );
    }

    return descriptor.value;
}

function assertNoExplicitDraftContent(value) {
    const rawStatus =
        readOwnDataProperty(value, 'status');

    const status =
        typeof rawStatus === 'string'
            ? rawStatus.trim().toLowerCase()
            : '';

    if (
        [
            'draft',
            'unpublished',
            'preview',
            'mock',
        ].includes(status)
    ) {
        throw createControllerError(
            'The response contains unpublished content.',

            CONTENT_CONTROLLER_ERROR_CODES.PUBLICATION_REQUIRED,
        );
    }

    const negativeFlags = [
        'isDraft',

        'isPreview',

        'isMock',

        'is_draft',

        'is_preview',

        'is_mock',
    ];

    for (const flag of negativeFlags) {
        if (
            isExplicitTrue(
                readOwnDataProperty(value, flag),
            )
        ) {
            throw createControllerError(
                'The response contains non-public content.',

                CONTENT_CONTROLLER_ERROR_CODES.PUBLICATION_REQUIRED,
            );
        }
    }

    const publicationFlags = [
        'published',

        'isPublished',

        'is_published',
    ];

    for (const flag of publicationFlags) {
        if (
            isExplicitFalse(
                readOwnDataProperty(value, flag),
            )
        ) {
            throw createControllerError(
                'The response contains unpublished content.',

                CONTENT_CONTROLLER_ERROR_CODES.PUBLICATION_REQUIRED,
            );
        }
    }
}

/* =========================================================
   14. BOUNDED JSON RESPONSE CLONING

   Protect against:
   - Circular references
   - Unsafe object prototypes
   - Accessor properties
   - Non-JSON values
   - Non-finite numbers
   - Prototype pollution keys
   - Known private fields
   - Excessive response depth
   - Excessive response complexity

   Construct a clean JSON-compatible copy rather
   than serializing the original service object.
========================================================= */

function cloneSafeJsonValue(
    value,

    state,

    depth = 0,
) {
    state.nodes += 1;

    if (
        depth >
        CONTENT_CONTROLLER_LIMITS.MAX_JSON_DEPTH

        || state.nodes >
        CONTENT_CONTROLLER_LIMITS.MAX_JSON_NODES
    ) {
        throw createControllerError(
            'The content response exceeds its structural limits.',

            CONTENT_CONTROLLER_ERROR_CODES.RESPONSE_TOO_LARGE,
        );
    }

    if (
        value === null

        || typeof value === 'string'

        || typeof value === 'boolean'
    ) {
        return value;
    }

    if (typeof value === 'number') {
        if (!Number.isFinite(value)) {
            throw createControllerError(
                'The response contains an invalid number.',

                CONTENT_CONTROLLER_ERROR_CODES.UNSAFE_RESPONSE,
            );
        }

        return value;
    }

    if (typeof value !== 'object') {
        throw createControllerError(
            'The response contains a non-JSON value.',

            CONTENT_CONTROLLER_ERROR_CODES.UNSAFE_RESPONSE,
        );
    }

    if (state.active.has(value)) {
        throw createControllerError(
            'The response contains a circular reference.',

            CONTENT_CONTROLLER_ERROR_CODES.UNSAFE_RESPONSE,
        );
    }

    state.active.add(value);

    try {
        if (Array.isArray(value)) {
            const remainingNodes =
                CONTENT_CONTROLLER_LIMITS.MAX_JSON_NODES
                - state.nodes;

            if (value.length > remainingNodes) {
                throw createControllerError(
                    'The response contains an oversized collection.',

                    CONTENT_CONTROLLER_ERROR_CODES.RESPONSE_TOO_LARGE,
                );
            }

            const result = [];

            for (
                let index = 0;
                index < value.length;
                index += 1
            ) {
                const descriptor =
                    Object.getOwnPropertyDescriptor(
                        value,
                        String(index),
                    );

                if (
                    !descriptor
                    || !hasOwn(descriptor, 'value')
                ) {
                    throw createControllerError(
                        'The response contains an invalid array entry.',

                        CONTENT_CONTROLLER_ERROR_CODES.UNSAFE_RESPONSE,
                    );
                }

                result.push(
                    cloneSafeJsonValue(
                        descriptor.value,

                        state,

                        depth + 1,
                    ),
                );
            }

            return result;
        }

        if (!isPlainObject(value)) {
            throw createControllerError(
                'The response contains an unsupported object.',

                CONTENT_CONTROLLER_ERROR_CODES.UNSAFE_RESPONSE,
            );
        }

        assertNoExplicitDraftContent(value);

        const result =
            Object.create(null);

        for (const key of Object.keys(value)) {
            if (
                UNSAFE_PROPERTY_NAMES.has(key)

                || PRIVATE_PROPERTY_NAMES.has(
                    normalizePropertyName(key),
                )
            ) {
                throw createControllerError(
                    'The response contains a prohibited property.',

                    CONTENT_CONTROLLER_ERROR_CODES.UNSAFE_RESPONSE,
                );
            }

            const descriptor =
                Object.getOwnPropertyDescriptor(
                    value,
                    key,
                );

            if (
                !descriptor
                || !hasOwn(descriptor, 'value')
            ) {
                throw createControllerError(
                    'The response contains an unsafe accessor.',

                    CONTENT_CONTROLLER_ERROR_CODES.UNSAFE_RESPONSE,
                );
            }

            result[key] =
                cloneSafeJsonValue(
                    descriptor.value,

                    state,

                    depth + 1,
                );
        }

        return result;

    } finally {
        state.active.delete(value);
    }
}

/* =========================================================
   15. PUBLIC RESPONSE SERIALIZATION
========================================================= */

export function serializeContentResponse(value) {
    if (!isPlainObject(value)) {
        throw createControllerError(
            'The content response must be an object.',
        );
    }

    const normalized =
        cloneSafeJsonValue(
            value,

            {
                nodes: 0,

                active: new WeakSet(),
            },
        );

    const serialized =
        JSON.stringify(normalized);

    if (
        Buffer.byteLength(
            serialized,
            'utf8',
        ) >
        CONTENT_CONTROLLER_LIMITS.MAX_RESPONSE_BYTES
    ) {
        throw createControllerError(
            'The content response exceeds its maximum size.',

            CONTENT_CONTROLLER_ERROR_CODES.RESPONSE_TOO_LARGE,
        );
    }

    return JSON.parse(serialized);
}

/* =========================================================
   16. SEO RESPONSE ASSERTION

   The public SEO DTO may contain additional
   metadata beyond the strict repository schema.

   Do not pass expanded public SEO through the
   original internal repository SEO schema.
========================================================= */

function assertSeoResponse(value) {
    if (
        !isPlainObject(value)

        || !isPlainObject(value.openGraph)

        || typeof value.title !== 'string'

        || typeof value.description !== 'string'

        || typeof value.ogImage !== 'string'
    ) {
        throw createControllerError(
            'The content service returned invalid SEO information.',
        );
    }

    const openGraph = value.openGraph;

    if (
        typeof openGraph.title !== 'string'

        || typeof openGraph.description !== 'string'

        || typeof openGraph.image !== 'string'
    ) {
        throw createControllerError(
            'The content service returned invalid Open Graph metadata.',
        );
    }

    if (
        hasOwn(value, 'keywords')

        && (
            !Array.isArray(value.keywords)

            || value.keywords.some(
                (keyword) =>
                    typeof keyword !== 'string',
            )
        )
    ) {
        throw createControllerError(
            'The content service returned invalid SEO keywords.',
        );
    }

    if (
        hasOwn(value, 'canonicalUrl')

        && typeof value.canonicalUrl !== 'string'
    ) {
        throw createControllerError(
            'The content service returned an invalid canonical URL.',
        );
    }

    if (hasOwn(value, 'robots')) {
        if (
            !isPlainObject(value.robots)

            || typeof value.robots.index !== 'boolean'

            || typeof value.robots.follow !== 'boolean'
        ) {
            throw createControllerError(
                'The content service returned invalid robots metadata.',
            );
        }
    }

    return value;
}

/* =========================================================
   17. SECTION RESPONSE ASSERTION
========================================================= */

function assertSectionResponse(value) {
    if (
        !isPlainObject(value)

        || !isNonEmptyString(value.key)

        || value.enabled !== true

        || !Number.isSafeInteger(value.sortOrder)

        || !isPlainObject(value.content)
    ) {
        throw createControllerError(
            'The content service returned an invalid section.',
        );
    }

    return value;
}

/* =========================================================
   18. SECTION COLLECTION ASSERTION
========================================================= */

function assertSectionCollection(sections) {
    if (!Array.isArray(sections)) {
        throw createControllerError(
            'The content service returned invalid sections.',
        );
    }

    const seen = new Set();

    for (const section of sections) {
        assertSectionResponse(section);

        if (seen.has(section.key)) {
            throw createControllerError(
                'The content response contains duplicate sections.',
            );
        }

        seen.add(section.key);
    }

    return sections;
}

/* =========================================================
   19. PAGE RESPONSE SERIALIZATION
========================================================= */

export function serializeContentPageResponse(result) {
    const response =
        serializeContentResponse(result);

    assertPublishedResponse(response);

    if (
        !isNonEmptyString(response.pageKey)

        || !isPlainObject(response.content)

        || !isPlainObject(response.metadata)
    ) {
        throw createControllerError(
            'The content service returned an invalid page document.',
        );
    }

    assertSeoResponse(response.seo);

    assertSectionCollection(response.sections);

    return response;
}

/* =========================================================
   20. SECTION RESPONSE SERIALIZATION

   Preserve the explicit section wrapper required
   by the frontend Content API.
========================================================= */

export function serializeContentSectionResponse(result) {
    const section =
        serializeContentResponse(result);

    assertPublishedResponse(
        section,

        {
            requireStatus: false,
        },
    );

    assertSectionResponse(section);

    if (!isNonEmptyString(section.pageKey)) {
        throw createControllerError(
            'The content section is missing its parent page identifier.',
        );
    }

    return serializeContentResponse({
        section: {
            ...section,

            status: 'published',
        },

        status: 'published',

        published: true,

        isMock: false,

        isPreview: false,
    });
}

/* =========================================================
   21. PAGE SEO RESPONSE SERIALIZATION
========================================================= */

export function serializeContentSeoResponse(result) {
    const response =
        serializeContentResponse(result);

    assertPublishedResponse(response);

    if (!isNonEmptyString(response.page)) {
        throw createControllerError(
            'The SEO response is missing its page identifier.',
        );
    }

    assertSeoResponse(response.seo);

    return response;
}

/* =========================================================
   22. HOMEPAGE SECTION CONTRACTS
========================================================= */

const SUPPORTED_HOMEPAGE_SECTION_KEYS =
    new Set(
        Object.values(HOME_CONTENT_SECTION_KEYS),
    );

const HOMEPAGE_COLLECTION_SECTION_KEYS =
    new Set([
        'featuredBooks',

        'wellnessPrograms',

        'latestBlog',
    ]);

/* =========================================================
   23. HOMEPAGE COLLECTION ASSERTION

   Individual collection failures must not
   invalidate an otherwise published Homepage.
========================================================= */

function assertHomepageCollectionResponse(section) {
    if (
        !HOMEPAGE_COLLECTION_SECTION_KEYS.has(
            section.key,
        )
    ) {
        return;
    }

    if (
        !Array.isArray(section.items)

        || typeof section.collectionError !== 'boolean'

        || (
            section.collectionError === true

            && section.items.length > 0
        )
    ) {
        throw createControllerError(
            'The homepage contains an invalid collection response.',
        );
    }
}

/* =========================================================
   24. HOMEPAGE RESPONSE SERIALIZATION
========================================================= */

export function serializeHomepageResponse(result) {
    const response =
        serializeContentResponse(result);

    assertPublishedResponse(response);

    assertSeoResponse(response.seo);

    assertSectionCollection(response.sections);

    for (const section of response.sections) {
        if (
            !SUPPORTED_HOMEPAGE_SECTION_KEYS.has(
                section.key,
            )
        ) {
            throw createControllerError(
                'The homepage contains an unsupported section.',
            );
        }

        assertHomepageCollectionResponse(section);
    }

    return response;
}

/* =========================================================
   25. NAVIGATION RESPONSE SERIALIZATION
========================================================= */

export function serializeNavigationResponse(result) {
    const response =
        serializeContentResponse(result);

    assertPublishedResponse(response);

    assertPublishedResponse(
        response.navigation,
    );

    if (
        hasOwn(response.navigation, 'items')

        && !Array.isArray(response.navigation.items)
    ) {
        throw createControllerError(
            'The navigation response contains an invalid items collection.',
        );
    }

    return response;
}

/* =========================================================
   26. FOOTER RESPONSE SERIALIZATION
========================================================= */

export function serializeFooterResponse(result) {
    const response =
        serializeContentResponse(result);

    assertPublishedResponse(response);

    assertPublishedResponse(
        response.footer,
    );

    return response;
}

/* =========================================================
   27. RESPONSE SERIALIZER MAPPING
========================================================= */

const CONTENT_RESPONSE_SERIALIZERS =
    Object.freeze({
        [OPERATIONS.PAGE]:
            serializeContentPageResponse,

        [OPERATIONS.SECTION]:
            serializeContentSectionResponse,

        [OPERATIONS.SEO]:
            serializeContentSeoResponse,

        [OPERATIONS.HOMEPAGE]:
            serializeHomepageResponse,

        [OPERATIONS.NAVIGATION]:
            serializeNavigationResponse,

        [OPERATIONS.FOOTER]:
            serializeFooterResponse,
    });

function resolveContentResponseSerializer(operation) {
    const serializer =
        CONTENT_RESPONSE_SERIALIZERS[operation];

    if (typeof serializer !== 'function') {
        throw createControllerError(
            'The content response serializer is unavailable.',

            CONTENT_CONTROLLER_ERROR_CODES.INVALID_OPERATION,
        );
    }

    return serializer;
}

/* =========================================================
   28. REQUEST EXECUTION PIPELINE
========================================================= */

async function executeContentRequest(
    req,

    res,

    next,

    operation,
) {
    try {
        setContentResponseHeaders(res);

        assertValidatedContentRequest(
            req,
            operation,
        );

        const adapter =
            resolveContentServiceAdapter(
                operation,
            );

        const serializer =
            resolveContentResponseSerializer(
                operation,
            );

        const result =
            await adapter(req);

        const response =
            serializer(result);

        if (res.headersSent) {
            throw createControllerError(
                'The content response has already been sent.',
            );
        }

        res.status(200);

        return sendOk(
            res,
            response,
        );

    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   29. GET PAGE CONTENT

   GET /content/pages/:page
========================================================= */

export async function getContentPageController(
    req,
    res,
    next,
) {
    return executeContentRequest(
        req,
        res,
        next,
        OPERATIONS.PAGE,
    );
}

/* =========================================================
   30. GET PAGE SECTION

   GET /content/pages/:page/sections/:section
========================================================= */

export async function getContentSectionController(
    req,
    res,
    next,
) {
    return executeContentRequest(
        req,
        res,
        next,
        OPERATIONS.SECTION,
    );
}

/* =========================================================
   31. GET PAGE SEO

   GET /content/pages/:page/seo
========================================================= */

export async function getContentSeoController(
    req,
    res,
    next,
) {
    return executeContentRequest(
        req,
        res,
        next,
        OPERATIONS.SEO,
    );
}

/* =========================================================
   32. GET HOMEPAGE

   GET /home
========================================================= */

export async function getHomepageController(
    req,
    res,
    next,
) {
    return executeContentRequest(
        req,
        res,
        next,
        OPERATIONS.HOMEPAGE,
    );
}

/* =========================================================
   33. GET NAVIGATION

   GET /content/navigation
========================================================= */

export async function getNavigationController(
    req,
    res,
    next,
) {
    return executeContentRequest(
        req,
        res,
        next,
        OPERATIONS.NAVIGATION,
    );
}

/* =========================================================
   34. GET FOOTER

   GET /content/footer
========================================================= */

export async function getFooterController(
    req,
    res,
    next,
) {
    return executeContentRequest(
        req,
        res,
        next,
        OPERATIONS.FOOTER,
    );
}

/* =========================================================
   35. EXISTING CONTROLLER ALIASES

   Preserve the original named exports.
========================================================= */

export const getPageContentController =
    getContentPageController;

export const getSectionContentController =
    getContentSectionController;

export const getPageSeoController =
    getContentSeoController;

export const getHomePageController =
    getHomepageController;

export const getHomepageContentController =
    getHomepageController;

export const getNavigationContentController =
    getNavigationController;

export const getFooterContentController =
    getFooterController;

/* =========================================================
   36. DEFAULT EXPORT
========================================================= */

const contentController =
    Object.freeze({
        getContentPageController,

        getContentSectionController,

        getContentSeoController,

        getHomepageController,

        getNavigationController,

        getFooterController,

        getPageContentController,

        getSectionContentController,

        getPageSeoController,

        getHomePageController,

        getHomepageContentController,

        getNavigationContentController,

        getFooterContentController,

        contentResponseHeaders,
    });

export default contentController;
