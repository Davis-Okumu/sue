import {
    contentConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import * as repository from './content.repository.js';

import * as validation from './content.validation.js';

import * as homeService from './home.service.js';

import * as footerService from './footer.service.js';

import * as navigationService from './navigation.service.js';

import * as seoService from './seo.service.js';

/* =========================================================
   SUE â€” CENTRAL CONTENT SERVICE

   File:
   src/modules/content/content.service.js

   Responsibilities:
   - Authoritative published document retrieval
   - Strict repository document validation
   - Bounded document caching
   - Cache refresh handling
   - Public page composition
   - Individual section retrieval
   - Legal publication requirements
   - Dedicated Homepage delegation
   - Dedicated Navigation delegation
   - Dedicated Footer delegation
   - Dedicated SEO delegation
   - Validated HTTP request adapters

   Public operations are read-only.

   No direct SQL queries.
   No draft previews.
   No public content mutations.
========================================================= */

/* =========================================================
   1. SERVICE CONSTANTS
========================================================= */

export const CONTENT_PAGE_KEYS =
    repository.CONTENT_PAGE_KEYS;

export const CONTENT_LEGAL_PAGE_KEYS =
    repository.CONTENT_LEGAL_PAGE_KEYS;

export const CONTENT_SERVICE_OPERATIONS =
    validation.CONTENT_VALIDATION_OPERATIONS;

export const CONTENT_SERVICE_LIMITS =
    Object.freeze({
        MAX_CACHE_ENTRIES: 128,

        MAX_CACHE_ENTRY_BYTES: 256 * 1024,

        MAX_CACHE_TOTAL_BYTES: 8 * 1024 * 1024,

        MAX_CACHE_TTL_SECONDS: 86400,

        MAX_RESPONSE_BYTES: 2 * 1024 * 1024,

        MAX_JSON_DEPTH: 32,

        MAX_JSON_NODES: 25000,
    });

/* =========================================================
   2. ERROR CODES
========================================================= */

export const CONTENT_SERVICE_ERROR_CODES =
    Object.freeze({
        INVALID_OPTIONS:
            'INVALID_CONTENT_SERVICE_OPTIONS',

        INVALID_DOCUMENT:
            'INVALID_CONTENT_DOCUMENT',

        INVALID_RESPONSE:
            'INVALID_CONTENT_RESPONSE',

        INVALID_SECTION:
            'INVALID_CONTENT_SECTION',

        SECTION_NOT_FOUND:
            'CONTENT_SECTION_NOT_FOUND',

        SERVICE_UNAVAILABLE:
            'CONTENT_SERVICE_UNAVAILABLE',

        UNSAFE_RESPONSE:
            'UNSAFE_CONTENT_RESPONSE',

        RESPONSE_TOO_LARGE:
            'CONTENT_RESPONSE_TOO_LARGE',

        MUTATION_UNSUPPORTED:
            'CONTENT_MUTATION_UNSUPPORTED',
    });

/* =========================================================
   3. SERVICE ERROR
========================================================= */

export class ContentServiceError extends ApiError {
    constructor(
        message,

        code =
        CONTENT_SERVICE_ERROR_CODES.INVALID_DOCUMENT,

        statusCode = 500,
    ) {
        super(statusCode, message, {
            code,

            isOperational:
                statusCode < 500
                || statusCode === 503,

            expose:
                statusCode < 500
                || statusCode === 503,
        });

        this.name = 'ContentServiceError';
    }
}

/* =========================================================
   4. GENERAL HELPERS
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

/* =========================================================
   5. SERVICE OPTIONS
========================================================= */

export function normalizeContentServiceOptions(
    options = {},
) {
    if (!isPlainObject(options)) {
        throw new ContentServiceError(
            'The Content service options are invalid.',

            CONTENT_SERVICE_ERROR_CODES.INVALID_OPTIONS,

            400,
        );
    }

    for (const key of Object.keys(options)) {
        if (key !== 'refresh') {
            throw new ContentServiceError(
                'An unsupported Content service option was supplied.',

                CONTENT_SERVICE_ERROR_CODES.INVALID_OPTIONS,

                400,
            );
        }
    }

    if (
        hasOwn(options, 'refresh')

        && typeof options.refresh !== 'boolean'
    ) {
        throw new ContentServiceError(
            'The refresh option must be a boolean.',

            CONTENT_SERVICE_ERROR_CODES.INVALID_OPTIONS,

            400,
        );
    }

    return {
        refresh: options.refresh === true,
    };
}

/* =========================================================
   6. HTTP REFRESH REQUEST DETECTION
========================================================= */

function getRequestHeader(req, name) {
    const value =
        typeof req?.get === 'function'

            ? req.get(name)

            : req?.headers?.[
                name.toLowerCase()
            ];

    if (Array.isArray(value)) {
        return value.join(',');
    }

    return typeof value === 'string'

        ? value

        : '';
}

export function resolveContentRefreshRequest(req) {
    const cacheControl =
        getRequestHeader(
            req,
            'Cache-Control',
        )
            .toLowerCase()
            .split(',')
            .map((value) => value.trim());

    const pragma =
        getRequestHeader(
            req,
            'Pragma',
        )
            .toLowerCase()
            .split(',')
            .map((value) => value.trim());

    return (
        cacheControl.includes('no-cache')

        || cacheControl.includes('no-store')

        || cacheControl.some(
            (directive) =>
                /^max-age\s*=\s*"?0"?$/u.test(
                    directive,
                ),
        )

        || pragma.includes('no-cache')
    );
}

export function getContentRequestOptions(req) {
    return {
        refresh:
            resolveContentRefreshRequest(req),
    };
}

/* =========================================================
   7. FEATURE ENFORCEMENT

   Delegate to the existing repository guards.
========================================================= */

export function assertContentServiceEnabled() {
    repository.assertContentEnabled();
}

export function assertContentPageServiceEnabled(
    pageKey,
) {
    repository.assertContentPageEnabled(
        pageKey,
    );
}

export function assertHomepageServiceEnabled() {
    repository.assertHomepageEnabled();
}

export function assertNavigationServiceEnabled() {
    repository.assertNavigationEnabled();
}

export function assertFooterServiceEnabled() {
    repository.assertFooterEnabled();
}

/* =========================================================
   8. LEGAL PAGE IDENTIFICATION
========================================================= */

export function isLegalContentPage(value) {
    const pageKey =
        validation.parseContentPageKey(value);

    return CONTENT_LEGAL_PAGE_KEYS.includes(
        pageKey,
    );
}

/* =========================================================
   9. CACHE STATE

   Cache only validated repository documents.

   Never cache expanded public DTOs or hydrated
   Homepage collections.
========================================================= */

const documentCache = new Map();

let totalCacheBytes = 0;

const cacheStatistics = {
    hits: 0,

    misses: 0,

    writes: 0,

    evictions: 0,

    invalidations: 0,

    refreshes: 0,

    bypasses: 0,
};

/* =========================================================
   10. CACHE CONFIGURATION
========================================================= */

function getCacheTtlMilliseconds() {
    const seconds =
        Number(contentConfig.cacheTtlSeconds);

    if (
        !Number.isFinite(seconds)
        || seconds <= 0
    ) {
        return 0;
    }

    return Math.min(
        Math.floor(seconds),

        CONTENT_SERVICE_LIMITS
            .MAX_CACHE_TTL_SECONDS,
    ) * 1000;
}

export function isContentCacheEnabled() {
    return getCacheTtlMilliseconds() > 0;
}

/* =========================================================
   11. CACHE ENTRY REMOVAL
========================================================= */

function removeCacheEntry(
    pageKey,

    reason = 'invalidation',
) {
    const entry =
        documentCache.get(pageKey);

    if (!entry) {
        return false;
    }

    documentCache.delete(pageKey);

    totalCacheBytes = Math.max(
        0,

        totalCacheBytes - entry.bytes,
    );

    if (reason === 'eviction') {
        cacheStatistics.evictions += 1;
    } else {
        cacheStatistics.invalidations += 1;
    }

    return true;
}

/* =========================================================
   12. EXPIRED ENTRY CLEANUP
========================================================= */

export function pruneExpiredContentCache() {
    const now = Date.now();

    let removed = 0;

    for (const [pageKey, entry] of documentCache) {
        if (entry.expiresAt <= now) {
            removeCacheEntry(
                pageKey,
                'eviction',
            );

            removed += 1;
        }
    }

    return removed;
}

/* =========================================================
   13. CACHE CAPACITY ENFORCEMENT
========================================================= */

function enforceCacheCapacity(incomingBytes) {
    while (
        documentCache.size >=
        CONTENT_SERVICE_LIMITS.MAX_CACHE_ENTRIES

        || totalCacheBytes + incomingBytes >
        CONTENT_SERVICE_LIMITS.MAX_CACHE_TOTAL_BYTES
    ) {
        const oldestKey =
            documentCache.keys().next().value;

        if (oldestKey === undefined) {
            break;
        }

        removeCacheEntry(
            oldestKey,

            'eviction',
        );
    }
}

/* =========================================================
   14. CACHE INVALIDATION
========================================================= */

export function invalidateContentPageCache(value) {
    const pageKey =
        validation.parseContentPageKey(value);

    return removeCacheEntry(pageKey);
}

export function clearContentCache() {
    const removed =
        documentCache.size;

    documentCache.clear();

    totalCacheBytes = 0;

    cacheStatistics.invalidations += removed;

    return removed;
}

/* =========================================================
   15. SAFE JSON SERIALIZATION

   Reject unsupported JavaScript values instead
   of silently converting them during serialization.

   Existing repository and validation utilities
   remain responsible for content visibility.
========================================================= */

const UNSAFE_OBJECT_KEYS = new Set([
    '__proto__',

    'prototype',

    'constructor',
]);

function assertSerializableJson(value) {
    const ancestors = new WeakSet();

    let nodes = 0;

    function visit(current, depth) {
        nodes += 1;

        if (
            depth >
            CONTENT_SERVICE_LIMITS.MAX_JSON_DEPTH

            || nodes >
            CONTENT_SERVICE_LIMITS.MAX_JSON_NODES
        ) {
            throw new ContentServiceError(
                'The Content response exceeds its structural limits.',

                CONTENT_SERVICE_ERROR_CODES
                    .RESPONSE_TOO_LARGE,
            );
        }

        if (
            current === null

            || typeof current === 'string'

            || typeof current === 'boolean'
        ) {
            return;
        }

        if (
            typeof current === 'number'

            && Number.isFinite(current)
        ) {
            return;
        }

        if (
            !Array.isArray(current)

            && !isPlainObject(current)
        ) {
            throw new ContentServiceError(
                'The Content response contains an unsupported value.',

                CONTENT_SERVICE_ERROR_CODES
                    .UNSAFE_RESPONSE,
            );
        }

        if (ancestors.has(current)) {
            throw new ContentServiceError(
                'The Content response contains a circular reference.',

                CONTENT_SERVICE_ERROR_CODES
                    .UNSAFE_RESPONSE,
            );
        }

        ancestors.add(current);

        try {
            for (
                const key of Reflect.ownKeys(current)
            ) {
                if (typeof key !== 'string') {
                    throw new ContentServiceError(
                        'The Content response contains an unsupported property.',

                        CONTENT_SERVICE_ERROR_CODES
                            .UNSAFE_RESPONSE,
                    );
                }

                if (
                    Array.isArray(current)

                    && key === 'length'
                ) {
                    continue;
                }

                if (UNSAFE_OBJECT_KEYS.has(key)) {
                    throw new ContentServiceError(
                        'The Content response contains an unsafe property.',

                        CONTENT_SERVICE_ERROR_CODES
                            .UNSAFE_RESPONSE,
                    );
                }

                const descriptor =
                    Object.getOwnPropertyDescriptor(
                        current,

                        key,
                    );

                if (
                    !descriptor

                    || !hasOwn(descriptor, 'value')
                ) {
                    throw new ContentServiceError(
                        'The Content response contains an unsupported accessor.',

                        CONTENT_SERVICE_ERROR_CODES
                            .UNSAFE_RESPONSE,
                    );
                }

                visit(
                    descriptor.value,

                    depth + 1,
                );
            }
        } finally {
            ancestors.delete(current);
        }
    }

    visit(value, 0);
}

/* =========================================================
   16. BOUNDED JSON ENCODING
========================================================= */

function encodeContentJson(value) {
    assertSerializableJson(value);

    const serialized =
        JSON.stringify(value);

    const bytes =
        Buffer.byteLength(
            serialized,

            'utf8',
        );

    if (
        bytes >
        CONTENT_SERVICE_LIMITS.MAX_RESPONSE_BYTES
    ) {
        throw new ContentServiceError(
            'The Content response exceeds its supported size.',

            CONTENT_SERVICE_ERROR_CODES
                .RESPONSE_TOO_LARGE,
        );
    }

    return {
        serialized,

        bytes,
    };
}

export function serializeContentResponse(value) {
    const { serialized } =
        encodeContentJson(value);

    return JSON.parse(serialized);
}

/* =========================================================
   17. AUTHORITATIVE DOCUMENT VALIDATION

   Validate the repository DTO before adding
   public response fields or expanded SEO data.
========================================================= */

export function validatePublishedPageDocument(
    document,
    pageKey,
) {
    const normalizedPageKey =
        validation.parseContentPageKey(
            pageKey,
        );

    return validation.parsePublicContentDocument(
        document,
        {
            expectedPageKey:
                normalizedPageKey,
        },
    );
}

/* =========================================================
   18. AUTHORITATIVE REPOSITORY RETRIEVAL
========================================================= */

async function loadPublishedPageDocument(
    pageKey,
) {
    try {
        const document =
            await repository.getPageDocument(
                pageKey,
            );

        return validatePublishedPageDocument(
            document,

            pageKey,
        );

    } catch (error) {
        /*
         * Never retain an old cached document
         * after an authoritative retrieval failure.
         */

        removeCacheEntry(pageKey);

        throw error;
    }
}

/* =========================================================
   19. CACHE ENTRY STORAGE
========================================================= */

function storeValidatedDocument(
    pageKey,

    encoded,
) {
    const ttl =
        getCacheTtlMilliseconds();

    if (
        ttl <= 0

        || encoded.bytes >
        CONTENT_SERVICE_LIMITS
            .MAX_CACHE_ENTRY_BYTES
    ) {
        removeCacheEntry(pageKey);

        cacheStatistics.bypasses += 1;

        return;
    }

    removeCacheEntry(pageKey);

    pruneExpiredContentCache();

    enforceCacheCapacity(
        encoded.bytes,
    );

    const now = Date.now();

    documentCache.set(
        pageKey,

        {
            serialized:
                encoded.serialized,

            bytes:
                encoded.bytes,

            createdAt:
                now,

            expiresAt:
                now + ttl,
        },
    );

    totalCacheBytes += encoded.bytes;

    cacheStatistics.writes += 1;
}

/* =========================================================
   20. CACHE REVALIDATION

   Compare the complete validated repository
   document with the cached representation.

   Never rely only on updatedAt, version or TTL
   to determine publication validity.
========================================================= */

function reconcileCachedDocument(
    pageKey,

    document,
) {
    const encoded =
        encodeContentJson(document);

    const entry =
        documentCache.get(pageKey);

    if (
        entry

        && entry.expiresAt > Date.now()

        && entry.serialized === encoded.serialized
    ) {
        /*
         * Move the entry to the end of the Map
         * to maintain LRU access ordering.
         */

        documentCache.delete(pageKey);

        documentCache.set(
            pageKey,

            entry,
        );

        cacheStatistics.hits += 1;

        return JSON.parse(
            entry.serialized,
        );
    }

    cacheStatistics.misses += 1;

    storeValidatedDocument(
        pageKey,

        encoded,
    );

    return JSON.parse(
        encoded.serialized,
    );
}

/* =========================================================
   21. GET PUBLISHED PAGE DOCUMENT

   Every request performs an authoritative
   repository read.

   Legal documents bypass caching.
========================================================= */

export async function getPageDocument(
    value,

    options = {},
) {
    assertContentServiceEnabled();

    const pageKey =
        validation.parseContentPageKey(
            value,
        );

    assertContentPageServiceEnabled(
        pageKey,
    );

    const normalizedOptions =
        normalizeContentServiceOptions(
            options,
        );

    if (normalizedOptions.refresh) {
        cacheStatistics.refreshes += 1;

        removeCacheEntry(pageKey);
    }

    const document =
        await loadPublishedPageDocument(
            pageKey,
        );

    if (
        isLegalContentPage(pageKey)

        || !isContentCacheEnabled()
    ) {
        removeCacheEntry(pageKey);

        cacheStatistics.bypasses += 1;

        return serializeContentResponse(
            document,
        );
    }

    return reconcileCachedDocument(
        pageKey,

        document,
    );
}

/* =========================================================
   22. DEDICATED SERVICE RESOLUTION

   Missing specialized exports must fail closed.

   Do not silently substitute unrelated functions
   or duplicate their implementation here.
========================================================= */

function requireDedicatedServiceMethod(
    service,

    method,

    serviceName,
) {
    const handler =
        service[method];

    if (typeof handler !== 'function') {
        throw new ContentServiceError(
            `${serviceName} integration is unavailable.`,

            CONTENT_SERVICE_ERROR_CODES
                .SERVICE_UNAVAILABLE,

            503,
        );
    }

    return handler;
}

/* =========================================================
   23. PUBLICATION RESPONSE FLAGS
========================================================= */

function getPublishedResponseFlags() {
    return {
        status: 'published',

        published: true,

        isMock: false,

        isPreview: false,
    };
}

/* =========================================================
   24. PUBLIC SEO METADATA

   Expand SEO only after strict repository
   document validation has completed.

   Do not pass the expanded DTO back through
   the repository's original strict SEO schema.
========================================================= */

export function serializeContentSeo(value) {
    const handler =
        requireDedicatedServiceMethod(
            seoService,

            'serializeSeoMetadata',

            'Content SEO',
        );

    return handler(value);
}

/* =========================================================
   25. PUBLIC SECTION SERIALIZATION
========================================================= */

export function serializeContentSectionRecord(
    section,
) {
    if (
        !isPlainObject(section)

        || typeof section.id !== 'string'

        || typeof section.key !== 'string'

        || section.enabled !== true

        || !Number.isFinite(section.sortOrder)

        || !isPlainObject(section.content)
    ) {
        throw new ContentServiceError(
            'The published Content section is invalid.',

            CONTENT_SERVICE_ERROR_CODES
                .INVALID_SECTION,
        );
    }

    const content =
        validation.parsePublicContentJson(
            section.content,
        );

    return {
        id: section.id,

        key: section.key,

        enabled: true,

        sortOrder: section.sortOrder,

        content,
    };
}

/* =========================================================
   26. PUBLIC PAGE RESPONSE

   Preserve the repository document fields.

   Also include the normalized section collection
   inside content.sections because the frontend
   extracts page sections from the content object.
========================================================= */

function serializeValidatedPageDocument(document) {
    const sections =
        document.sections.map(
            serializeContentSectionRecord,
        );

    const seo =
        seoService.buildPublishedPageSeo(document);

    const content =
        validation.parsePublicContentJson(
            document.content,
        );

    return serializeContentResponse({
        ...document,
        content,
        sections,
        seo,
        ...getPublishedResponseFlags(),
    });
}

/* =========================================================
   27. PUBLIC PAGE SERIALIZER
========================================================= */

export function serializeContentPageResponse(
    document,
) {
    const validated =
        validatePublishedPageDocument(
            document,

            document?.pageKey,
        );

    return serializeValidatedPageDocument(
        validated,
    );
}

/* =========================================================
   28. GET PAGE CONTENT
========================================================= */

export async function getPageContent(
    pageKey,

    options = {},
) {
    const document =
        await getPageDocument(
            pageKey,

            options,
        );

    return serializeValidatedPageDocument(
        document,
    );
}

export const getContentPage =
    getPageContent;

/* =========================================================
   29. GET PAGE SECTIONS
========================================================= */

export async function getPageSections(
    pageKey,

    options = {},
) {
    const document =
        await getPageDocument(
            pageKey,

            options,
        );

    return serializeContentResponse(
        document.sections.map(
            serializeContentSectionRecord,
        ),
    );
}

/* =========================================================
   30. FIND PUBLISHED SECTION

   Derive the section from the same validated
   parent document.

   Do not perform a separate repository read
   that could observe a different page version.
========================================================= */

function requirePublishedSection(
    document,

    sectionKey,
) {
    const section =
        document.sections.find(
            (item) =>
                item.key === sectionKey

                && item.enabled === true,
        );

    if (!section) {
        throw new ContentServiceError(
            'The requested Content section was not found.',

            CONTENT_SERVICE_ERROR_CODES
                .SECTION_NOT_FOUND,

            404,
        );
    }

    return section;
}

/* =========================================================
   31. GET INDIVIDUAL SECTION

   The controller supplies the HTTP section
   response wrapper.

   This service returns the section DTO.
========================================================= */

export async function getSectionContent(
    input,

    options = {},
) {
    const {
        pageKey,

        sectionKey,
    } =
        validation.parseInternalContentSectionInput(
            input,
        );

    const document =
        await getPageDocument(
            pageKey,

            options,
        );

    const section =
        requirePublishedSection(
            document,

            sectionKey,
        );

    return serializeContentResponse({
        ...serializeContentSectionRecord(
            section,
        ),

        page:
            pageKey,

        pageKey,

        ...getPublishedResponseFlags(),
    });
}

export const getContentSection =
    getSectionContent;

/* =========================================================
   32. GET PAGE SEO

   Derive SEO from the same authoritative
   published page document.
========================================================= */

export async function getPageSeo(
    pageKey,
    options = {},
) {
    const document =
        await getPageDocument(
            pageKey,
            options,
        );

    return serializeContentResponse(
        seoService.serializePageSeoResponse(document),
    );
}

export const getContentPageSeo =
    getPageSeo;

/* =========================================================
   33. GET LEGAL PAGE DOCUMENT
========================================================= */

export async function getLegalPageDocument(
    value,

    options = {},
) {
    const pageKey =
        validation.parseLegalContentPageKey(
            value,
        );

    const document =
        await getPageDocument(
            pageKey,

            options,
        );

    validation.assertLegalContentRequirements(
        document,
    );

    const requirements =
        validation.getLegalContentRequirements();

    return validation.parseInternalLegalContentDocument(
        {
            ...document,

            isLegalPage: true,

            publicationRequired:
                requirements.requirePublication !== false,
        },

        {
            expectedPageKey:
                pageKey,
        },
    );
}

/* =========================================================
   34. GET LEGAL PAGE CONTENT
========================================================= */

export async function getLegalPageContent(
    pageKey,

    options = {},
) {
    const document =
        await getLegalPageDocument(
            pageKey,

            options,
        );

    return serializeValidatedPageDocument(
        document,
    );
}

/* =========================================================
   35. PRIVACY POLICY
========================================================= */

export async function getPrivacyPolicyContent(
    options = {},
) {
    return getLegalPageContent(
        CONTENT_PAGE_KEYS.PRIVACY_POLICY,

        options,
    );
}

/* =========================================================
   36. TERMS AND CONDITIONS
========================================================= */

export async function getTermsContent(
    options = {},
) {
    return getLegalPageContent(
        CONTENT_PAGE_KEYS.TERMS,

        options,
    );
}

/* =========================================================
   37. DELIVERY AND RETURNS POLICY
========================================================= */

export async function getDeliveryReturnsContent(
    options = {},
) {
    return getLegalPageContent(
        CONTENT_PAGE_KEYS.DELIVERY_RETURNS,

        options,
    );
}

/* =========================================================
   38. GET HOMEPAGE DOCUMENT
========================================================= */

export async function getHomepageDocument(
    options = {},
) {
    assertHomepageServiceEnabled();

    const document =
        await getPageDocument(
            CONTENT_PAGE_KEYS.HOME,

            options,
        );

    return validation.parseHomepageContentDocument(
        document,
    );
}

/* =========================================================
   39. GET COMPOSED HOMEPAGE

   Collection hydration belongs exclusively
   to home.service.js.
========================================================= */

export async function getHomepageContent(
    options = {},
) {
    const document =
        await getHomepageDocument(
            options,
        );

    return homeService.buildHomepageContent(
        document,
    );
}

export const getHomePage =
    getHomepageContent;

/* =========================================================
   40. GET INDIVIDUAL HOMEPAGE SECTION
========================================================= */

export async function getHomepageSection(
    sectionKey,

    options = {},
) {
    const key =
        validation.parseHomepageSectionKey(
            sectionKey,
        );

    const document =
        await getHomepageDocument(
            options,
        );

    return homeService.buildHomepageSection(
        document,

        key,
    );
}

/* =========================================================
   41. GET HOMEPAGE SEO
========================================================= */

export async function getHomepageSeo(
    options = {},
) {
    const document =
        await getHomepageDocument(
            options,
        );

    return homeService.buildHomepageSeo(
        document,
    );
}

/* =========================================================
   42. GET NAVIGATION DOCUMENT
========================================================= */

export async function getNavigationDocument(
    options = {},
) {
    assertNavigationServiceEnabled();

    const document =
        await getPageDocument(
            CONTENT_PAGE_KEYS.NAVIGATION,

            options,
        );

    return validation.parseNavigationContentDocument(
        document,
    );
}

/* =========================================================
   43. NAVIGATION RESPONSE DELEGATION

   This integration requires the dedicated
   serializer to accept a published document.
========================================================= */

export function serializeNavigationResponse(document) {
    const validated =
        validation.parseNavigationContentDocument(
            document,
        );

    return serializeContentResponse(
        navigationService.serializeNavigationResponse(
            validated,
        ),
    );
}

/* =========================================================
   44. GET NAVIGATION CONTENT
========================================================= */

export async function getNavigationContent(
    options = {},
) {
    const document =
        await getNavigationDocument(
            options,
        );

    return serializeNavigationResponse(
        document,
    );
}

/* =========================================================
   45. GET FOOTER DOCUMENT
========================================================= */

export async function getFooterDocument(
    options = {},
) {
    assertFooterServiceEnabled();

    const document =
        await getPageDocument(
            CONTENT_PAGE_KEYS.FOOTER,

            options,
        );

    return validation.parseFooterContentDocument(
        document,
    );
}

/* =========================================================
   46. FOOTER RESPONSE DELEGATION
========================================================= */

export function serializeFooterResponse(document) {
    const validated =
        validation.parseFooterContentDocument(
            document,
        );

    return serializeContentResponse(
        footerService.serializeFooterResponse(
            validated,
        ),
    );
}

/* =========================================================
   47. GET FOOTER CONTENT
========================================================= */

export async function getFooterContent(
    options = {},
) {
    const document =
        await getFooterDocument(
            options,
        );

    return serializeFooterResponse(
        document,
    );
}

/* =========================================================
   48. VALIDATED REQUEST ADAPTER â€” PAGE

   Never consume req.params directly.

   Existing validation adapters enforce the
   operation-specific validated request envelope.
========================================================= */

export async function getContentPageFromRequest(
    req,
) {
    const pageKey =
        validation.toContentPageRepositoryInput(
            req,
        );

    return getPageContent(
        pageKey,

        getContentRequestOptions(req),
    );
}

/* =========================================================
   49. VALIDATED REQUEST ADAPTER â€” SECTION
========================================================= */

export async function getContentSectionFromRequest(
    req,
) {
    const input =
        validation.toContentSectionRepositoryInput(
            req,
        );

    return getSectionContent(
        input,

        getContentRequestOptions(req),
    );
}

/* =========================================================
   50. VALIDATED REQUEST ADAPTER â€” SEO
========================================================= */

export async function getContentSeoFromRequest(
    req,
) {
    const pageKey =
        validation.toContentSeoRepositoryInput(
            req,
        );

    return getPageSeo(
        pageKey,

        getContentRequestOptions(req),
    );
}

/* =========================================================
   51. VALIDATED REQUEST ADAPTER â€” HOMEPAGE
========================================================= */

export async function getHomepageFromRequest(
    req,
) {
    validation.toHomepageRepositoryInput(
        req,
    );

    return getHomepageContent(
        getContentRequestOptions(req),
    );
}

/* =========================================================
   52. VALIDATED REQUEST ADAPTER â€” NAVIGATION
========================================================= */

export async function getNavigationFromRequest(
    req,
) {
    validation.toNavigationRepositoryInput(
        req,
    );

    return getNavigationContent(
        getContentRequestOptions(req),
    );
}

/* =========================================================
   53. VALIDATED REQUEST ADAPTER â€” FOOTER
========================================================= */

export async function getFooterFromRequest(
    req,
) {
    validation.toFooterRepositoryInput(
        req,
    );

    return getFooterContent(
        getContentRequestOptions(req),
    );
}

/* =========================================================
   54. INTERNAL PUBLISHED PAGE LISTING

   Reuse the repository's internal listing
   operation and existing pagination validator.

   This is not a public HTTP endpoint.
========================================================= */

export async function listPublishedContentPages(
    options = {},
) {
    assertContentServiceEnabled();

    const input =
        validation.parseInternalContentPageListInput(
            options,
        );

    const result =
        await repository.listPublishedContentPages(
            input,
        );

    return serializeContentResponse(
        result,
    );
}

/* =========================================================
   55. INTERNAL PUBLISHED METADATA LISTING
========================================================= */

export async function listPublishedContentMetadata(
    options = {},
) {
    assertContentServiceEnabled();

    const input =
        validation.parseInternalContentPageListInput(
            options,
        );

    const result =
        await repository.listPublishedContentMetadata(
            input,
        );

    return serializeContentResponse(
        result,
    );
}

/* =========================================================
   56. PUBLIC PREVIEW RESTRICTION
========================================================= */

export function assertPublicContentPreviewSupported() {
    throw new ContentServiceError(
        'Public Content previews are not supported.',

        'CONTENT_PREVIEW_UNSUPPORTED',

        403,
    );
}

/* =========================================================
   57. PUBLIC MUTATION RESTRICTION
========================================================= */

export function assertPublicContentMutationSupported() {
    throw new ContentServiceError(
        'Public Content mutations are not supported.',

        CONTENT_SERVICE_ERROR_CODES
            .MUTATION_UNSUPPORTED,

        405,
    );
}

/* =========================================================
   58. CACHE STATISTICS

   Internal diagnostics only.
========================================================= */

export function getContentCacheStatistics() {
    pruneExpiredContentCache();

    const totalLookups =
        cacheStatistics.hits

        + cacheStatistics.misses;

    return {
        enabled:
            isContentCacheEnabled(),

        entries:
            documentCache.size,

        totalBytes:
            totalCacheBytes,

        ttlSeconds:
            getCacheTtlMilliseconds() / 1000,

        maximumEntries:
            CONTENT_SERVICE_LIMITS
                .MAX_CACHE_ENTRIES,

        maximumEntryBytes:
            CONTENT_SERVICE_LIMITS
                .MAX_CACHE_ENTRY_BYTES,

        maximumTotalBytes:
            CONTENT_SERVICE_LIMITS
                .MAX_CACHE_TOTAL_BYTES,

        ...cacheStatistics,

        hitRate:
            totalLookups > 0

                ? cacheStatistics.hits
                / totalLookups

                : null,

        authoritativeDatabaseRead:
            true,

        staleFallback:
            false,

        legalDocumentsCached:
            false,

        hydratedCollectionsCached:
            false,

        processLocal:
            true,
    };
}

/* =========================================================
   59. RESET CACHE STATISTICS
========================================================= */

export function resetContentCacheStatistics() {
    for (
        const key of Object.keys(cacheStatistics)
    ) {
        cacheStatistics[key] = 0;
    }

    return getContentCacheStatistics();
}

/* =========================================================
   60. SPECIALIZED INTEGRATION STATUS

   Check function availability without executing
   database queries or specialized services.

   Export availability does not prove runtime
   compatibility.
========================================================= */

export function getContentIntegrationStatus() {
    return {
        homepage: {
            compositionAvailable:
                typeof homeService.buildHomepageContent
                    === 'function',

            sectionAvailable:
                typeof homeService.buildHomepageSection
                    === 'function',

            seoAvailable:
                typeof homeService.buildHomepageSeo
                    === 'function',

            runtimeVerified: false,
        },

        navigation: {
            serializerAvailable:
                typeof navigationService.serializeNavigationResponse
                    === 'function',

            runtimeVerified: false,
        },

        footer: {
            serializerAvailable:
                typeof footerService.serializeFooterResponse
                    === 'function',

            runtimeVerified: false,
        },

        seo: {
            metadataSerializerAvailable:
                typeof seoService.serializeSeoMetadata
                    === 'function',

            documentBuilderAvailable:
                typeof seoService.buildPublishedPageSeo
                    === 'function',

            responseSerializerAvailable:
                typeof seoService.serializePageSeoResponse
                    === 'function',

            homepageBuilderAvailable:
                typeof seoService.buildHomepageSeo
                    === 'function',

            runtimeVerified: false,
        },
    };
}

/* =========================================================
   61. CONTENT SERVICE CONFIGURATION
========================================================= */

export function getContentServiceConfiguration() {
    return {
        enabled:
            contentConfig.enabled === true,

        homepageEnabled:
            contentConfig.homepageEnabled === true,

        navigationEnabled:
            contentConfig.navigationEnabled === true,

        footerEnabled:
            contentConfig.footerEnabled === true,

        publicPreviewSupported:
            false,

        publicMutationSupported:
            false,

        publishedContentOnly:
            true,

        legalRequirements:
            validation.getLegalContentRequirements(),

        supportedPageKeys:
            Object.values(
                CONTENT_PAGE_KEYS,
            ),

        legalPageKeys:
            [...CONTENT_LEGAL_PAGE_KEYS],

        integrations:
            getContentIntegrationStatus(),

        cache:
            getContentCacheStatistics(),

        limits: {
            ...CONTENT_SERVICE_LIMITS,
        },

        runtimeVerified:
            false,
    };
}

/* =========================================================
   62. DEFAULT CONTENT SERVICE EXPORT
========================================================= */

const contentService = Object.freeze({
    CONTENT_PAGE_KEYS,

    CONTENT_LEGAL_PAGE_KEYS,

    CONTENT_SERVICE_OPERATIONS,

    CONTENT_SERVICE_LIMITS,

    CONTENT_SERVICE_ERROR_CODES,

    /* Service options */

    normalizeContentServiceOptions,

    resolveContentRefreshRequest,

    getContentRequestOptions,

    /* Feature enforcement */

    assertContentServiceEnabled,

    assertContentPageServiceEnabled,

    assertHomepageServiceEnabled,

    assertNavigationServiceEnabled,

    assertFooterServiceEnabled,

    /* Document validation */

    validatePublishedPageDocument,

    isLegalContentPage,

    /* Serialization */

    serializeContentResponse,

    serializeContentSeo,

    serializeContentSectionRecord,

    serializeContentPageResponse,

    serializeNavigationResponse,

    serializeFooterResponse,

    /* Published pages */

    getPageDocument,

    getPageContent,

    getContentPage,

    getPageSections,

    getSectionContent,

    getContentSection,

    getPageSeo,

    getContentPageSeo,

    /* Legal pages */

    getLegalPageDocument,

    getLegalPageContent,

    getPrivacyPolicyContent,

    getTermsContent,

    getDeliveryReturnsContent,

    /* Homepage */

    getHomepageDocument,

    getHomepageContent,

    getHomePage,

    getHomepageSection,

    getHomepageSeo,

    /* Navigation */

    getNavigationDocument,

    getNavigationContent,

    /* Footer */

    getFooterDocument,

    getFooterContent,

    /* Validated request adapters */

    getContentPageFromRequest,

    getContentSectionFromRequest,

    getContentSeoFromRequest,

    getHomepageFromRequest,

    getNavigationFromRequest,

    getFooterFromRequest,

    /* Internal listing */

    listPublishedContentPages,

    listPublishedContentMetadata,

    /* Cache management */

    isContentCacheEnabled,

    pruneExpiredContentCache,

    invalidateContentPageCache,

    clearContentCache,

    getContentCacheStatistics,

    resetContentCacheStatistics,

    /* Public operation restrictions */

    assertPublicContentPreviewSupported,

    assertPublicContentMutationSupported,

    /* Internal diagnostics */

    getContentIntegrationStatus,

    getContentServiceConfiguration,
});

export default contentService;
