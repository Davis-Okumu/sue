import {
    ApiError,
} from '../../utils/api-error.js';

import {
    supportConfig,
    contentConfig,
} from '../../config/env.js';

import * as supportRepository
    from './support.repository.js';

import * as supportValidation
    from './support.validation.js';

import * as contentService
    from '../content/content.service.js';


/* =========================================================
   1. SERVICE CONSTANTS
========================================================= */

export const SUPPORT_SERVICE_OPERATIONS = Object.freeze({
    CONFIGURATION:
        'getSupportConfiguration',

    CATEGORIES:
        'getSupportCategories',

    CATEGORY:
        'getSupportCategory',

    ARTICLES:
        'getSupportArticles',

    ARTICLE:
        'getSupportArticle',

    FEATURED_ARTICLES:
        'getFeaturedSupportArticles',

    RELATED_ARTICLES:
        'getRelatedSupportArticles',

    SEARCH:
        'searchSupportArticles',
});


export const SUPPORT_SERVICE_LIMITS = Object.freeze({
    MAX_IDENTIFIER_LENGTH: 128,

    MAX_CATEGORY_TITLE_LENGTH: 200,

    MAX_CATEGORY_DESCRIPTION_LENGTH: 1000,

    MAX_ARTICLE_TITLE_LENGTH: 300,

    MAX_ARTICLE_ANSWER_LENGTH: 20000,

    MAX_ARTICLE_EXCERPT_LENGTH: 500,

    DEFAULT_ARTICLE_EXCERPT_LENGTH: 250,

    MAX_PARAGRAPHS: 100,

    MAX_PARAGRAPH_LENGTH: 5000,

    MAX_KEYWORDS: 50,

    MAX_KEYWORD_LENGTH: 100,

    MAX_TAGS: 30,

    MAX_TAG_LENGTH: 100,

    MAX_ICON_LENGTH: 50,

    MAX_ACTION_LABEL_LENGTH: 100,

    MAX_ACTION_URL_LENGTH: 2048,

    MAX_CONFIGURATION_TEXT_LENGTH: 2000,

    MAX_RESPONSE_BYTES: 2 * 1024 * 1024,

    MAX_RESPONSE_DEPTH: 24,

    MAX_RESPONSE_NODES: 30000,
});


export const SUPPORT_CONTENT_PAGE_KEYS = Object.freeze({
    SUPPORT:
        'support',

    FAQ:
        'faq',

    CONTACT:
        'contact',

    PRIVACY_POLICY:
        'privacy-policy',
});


export const SUPPORT_SERVICE_ERROR_CODES =
    Object.freeze({
        SUPPORT_DISABLED:
            'SUPPORT_DISABLED',

        KNOWLEDGE_BASE_DISABLED:
            'SUPPORT_KNOWLEDGE_BASE_DISABLED',

        CONFIGURATION_UNAVAILABLE:
            'SUPPORT_CONFIGURATION_UNAVAILABLE',

        CONTENT_UNAVAILABLE:
            'SUPPORT_CONTENT_UNAVAILABLE',

        CONTENT_NOT_PUBLISHED:
            'SUPPORT_CONTENT_NOT_PUBLISHED',

        CATEGORY_NOT_FOUND:
            'SUPPORT_CATEGORY_NOT_FOUND',

        ARTICLE_NOT_FOUND:
            'SUPPORT_ARTICLE_NOT_FOUND',

        INVALID_CATEGORY:
            'INVALID_SUPPORT_CATEGORY',

        INVALID_ARTICLE:
            'INVALID_SUPPORT_ARTICLE',

        INVALID_COLLECTION:
            'INVALID_SUPPORT_COLLECTION',

        INVALID_PAGINATION:
            'INVALID_SUPPORT_PAGINATION',

        INVALID_RESPONSE:
            'INVALID_SUPPORT_RESPONSE',

        RESPONSE_TOO_LARGE:
            'SUPPORT_RESPONSE_TOO_LARGE',

        INTEGRATION_UNAVAILABLE:
            'SUPPORT_INTEGRATION_UNAVAILABLE',

        INVALID_OPTIONS:
            'INVALID_SUPPORT_SERVICE_OPTIONS',

        INVALID_CONTENT_PAGE:
            'INVALID_SUPPORT_CONTENT_PAGE',
    });


const SUPPORT_CONTENT_PAGE_KEY_SET = new Set(
    Object.values(
        SUPPORT_CONTENT_PAGE_KEYS,
    ),
);


const IDENTIFIER_PATTERN =
    /^[a-zA-Z0-9_-]{1,128}$/u;


const UNSAFE_URL_PATTERN =
    /[\u0000-\u0020\u007f\\]/u;


const UNSAFE_ENCODED_URL_PATTERN =
    /%(?:0[0-9a-f]|1[0-9a-f]|7f|5c)/iu;


const MALFORMED_PERCENT_PATTERN =
    /%(?![0-9a-f]{2})/iu;


const UNSAFE_TEXT_PATTERN =
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu;


/* =========================================================
   2. SERVICE ERROR CLASS
========================================================= */

export class SupportServiceError extends ApiError {
    constructor(
        statusCode,

        message,

        code =
        SUPPORT_SERVICE_ERROR_CODES
            .INVALID_RESPONSE,

        details = null,
    ) {
        super(
            statusCode,

            message,

            {
                code,

                details,

                isOperational: true,

                expose: statusCode < 500,
            },
        );

        this.name = 'SupportServiceError';
    }
}


/* =========================================================
   3. ERROR HELPERS
========================================================= */

function createIntegrationError(
    message =
    'A required support integration is unavailable.',
) {
    return new SupportServiceError(
        503,

        message,

        SUPPORT_SERVICE_ERROR_CODES
            .INTEGRATION_UNAVAILABLE,
    );
}


function createInvalidResponseError(
    message =
    'The support service produced an invalid response.',

    code =
    SUPPORT_SERVICE_ERROR_CODES
        .INVALID_RESPONSE,
) {
    return new SupportServiceError(
        500,

        message,

        code,
    );
}


function createCategoryNotFoundError() {
    return new SupportServiceError(
        404,

        'The support category was not found.',

        SUPPORT_SERVICE_ERROR_CODES
            .CATEGORY_NOT_FOUND,
    );
}


function createArticleNotFoundError() {
    return new SupportServiceError(
        404,

        'The support article was not found.',

        SUPPORT_SERVICE_ERROR_CODES
            .ARTICLE_NOT_FOUND,
    );
}


/* =========================================================
   4. GENERAL OBJECT HELPERS
========================================================= */

function isObject(value) {
    return (
        value !== null

        && typeof value === 'object'

        && !Array.isArray(value)
    );
}


function isPlainObject(value) {
    if (!isObject(value)) {
        return false;
    }

    const prototype =
        Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype

        || prototype === null
    );
}


function hasOwn(object, property) {
    return Object.prototype.hasOwnProperty.call(
        object,

        property,
    );
}


/* =========================================================
   5. INTEGRATION RESOLUTION

   Resolve only the explicitly established
   repository and Content service contracts.

   Do not silently substitute mock content.
========================================================= */

function requireIntegrationMethod(
    integration,

    methodName,

    integrationName,
) {
    const method =
        integration[methodName];

    if (typeof method !== 'function') {
        throw createIntegrationError(
            `${integrationName} integration is unavailable.`,
        );
    }

    return method;
}


function requireRepositoryMethod(methodName) {
    return requireIntegrationMethod(
        supportRepository,

        methodName,

        'Support repository',
    );
}


function requireContentServiceMethod(methodName) {
    return requireIntegrationMethod(
        contentService,

        methodName,

        'Published Content service',
    );
}


/* =========================================================
   6. FEATURE GUARDS
========================================================= */

export function assertSupportServiceEnabled() {
    return requireRepositoryMethod(
        'assertSupportEnabled',
    )();
}


export function assertKnowledgeBaseServiceEnabled() {
    assertSupportServiceEnabled();

    return requireRepositoryMethod(
        'assertKnowledgeBaseEnabled',
    )();
}


export function assertFAQServiceEnabled() {
    assertSupportServiceEnabled();

    return requireRepositoryMethod(
        'assertFAQEnabled',
    )();
}


export function assertContactServiceEnabled() {
    assertSupportServiceEnabled();

    return requireRepositoryMethod(
        'assertContactEnabled',
    )();
}


export function assertContactSubmissionServiceEnabled() {
    assertContactServiceEnabled();

    return requireRepositoryMethod(
        'assertContactSubmissionEnabled',
    )();
}


/* =========================================================
   7. SERVICE OPTIONS

   Refresh is relevant to published Content
   service requests.

   Knowledge base queries remain database-backed.
========================================================= */

export function normalizeSupportServiceOptions(
    options = {},
) {
    if (!isPlainObject(options)) {
        throw new SupportServiceError(
            422,

            'The support service options are invalid.',

            SUPPORT_SERVICE_ERROR_CODES
                .INVALID_OPTIONS,
        );
    }

    const allowedKeys = new Set([
        'refresh',
    ]);

    for (const key of Reflect.ownKeys(options)) {
        if (
            typeof key !== 'string'

            || !allowedKeys.has(key)
        ) {
            throw new SupportServiceError(
                422,

                'Unsupported support service options were supplied.',

                SUPPORT_SERVICE_ERROR_CODES
                    .INVALID_OPTIONS,
            );
        }
    }

    if (
        options.refresh !== undefined

        && typeof options.refresh !== 'boolean'
    ) {
        throw new SupportServiceError(
            422,

            'The support refresh option must be a boolean.',

            SUPPORT_SERVICE_ERROR_CODES
                .INVALID_OPTIONS,
        );
    }

    return Object.freeze({
        refresh:
            options.refresh === true,
    });
}


/* =========================================================
   8. HTTP CACHE REFRESH OPTIONS
========================================================= */

export function getSupportRequestOptions(req) {
    const cacheControl =
        typeof req?.headers?.['cache-control']
            === 'string'

            ? req.headers['cache-control']

            : '';

    const pragma =
        typeof req?.headers?.pragma === 'string'

            ? req.headers.pragma

            : '';

    const directives =
        cacheControl
            .toLowerCase()
            .split(',')
            .map(
                (value) => value.trim(),
            );

    const refresh =
        directives.includes('no-cache')

        || directives.includes('no-store')

        || directives.some(
            (value) =>
                /^max-age\s*=\s*0$/u.test(value),
        )

        || pragma
            .toLowerCase()
            .split(',')
            .some(
                (value) =>
                    value.trim() === 'no-cache',
            );

    return normalizeSupportServiceOptions({
        refresh,
    });
}


/* =========================================================
   9. BOOLEAN NORMALIZATION
========================================================= */

function normalizeBoolean(
    value,

    fallback = false,
) {
    if (
        value === true

        || value === 1

        || value === '1'

        || value === 'true'
    ) {
        return true;
    }

    if (
        value === false

        || value === 0

        || value === '0'

        || value === 'false'
    ) {
        return false;
    }

    return fallback;
}


/* =========================================================
   10. INTEGER NORMALIZATION
========================================================= */

function normalizeNonNegativeInteger(
    value,

    fallback = 0,
) {
    if (
        typeof value !== 'number'

        && typeof value !== 'string'
    ) {
        return fallback;
    }

    if (
        typeof value === 'string'

        && !/^[0-9]+$/u.test(value)
    ) {
        return fallback;
    }

    const normalized =
        Number(value);

    return (
        Number.isSafeInteger(normalized)

        && normalized >= 0
    )
        ? normalized

        : fallback;
}


function normalizeSortOrder(value) {
    if (
        typeof value !== 'number'

        && typeof value !== 'string'
    ) {
        return 0;
    }

    if (
        typeof value === 'string'

        && !/^-?[0-9]+$/u.test(value)
    ) {
        return 0;
    }

    const normalized =
        Number(value);

    return Number.isSafeInteger(normalized)

        ? normalized

        : 0;
}


/* =========================================================
   11. PUBLIC IDENTIFIER NORMALIZATION

   Preserve BIGINT identifiers as strings.
========================================================= */

export function normalizePublicSupportIdentifier(
    value,
) {
    let normalized;

    if (typeof value === 'string') {
        normalized =
            value.trim();
    } else if (
        typeof value === 'number'

        && Number.isSafeInteger(value)

        && value > 0
    ) {
        normalized =
            String(value);
    } else if (
        typeof value === 'bigint'

        && value > 0n
    ) {
        normalized =
            value.toString();
    } else {
        return null;
    }

    if (
        normalized.length >
        SUPPORT_SERVICE_LIMITS
            .MAX_IDENTIFIER_LENGTH

        || !IDENTIFIER_PATTERN.test(normalized)
    ) {
        return null;
    }

    return normalized;
}


/* =========================================================
   12. PUBLIC TEXT NORMALIZATION

   Text is returned as plain text.

   This is not an HTML sanitizer.
========================================================= */

export function normalizeSupportText(
    value,

    maximumLength,

    fallback = '',
) {
    if (typeof value !== 'string') {
        return fallback;
    }

    const normalized =
        value
            .replace(UNSAFE_TEXT_PATTERN, '')
            .replace(/\r\n?/gu, '\n')
            .trim();

    if (!normalized) {
        return fallback;
    }

    return normalized.slice(
        0,

        maximumLength,
    );
}


/* =========================================================
   13. PUBLIC STRING ARRAY NORMALIZATION
========================================================= */

export function normalizeSupportStringArray(
    value,

    maximumItems,

    maximumItemLength,
) {
    if (!Array.isArray(value)) {
        return [];
    }

    const result = [];

    const seen = new Set();

    for (const item of value) {
        const normalized =
            normalizeSupportText(
                item,

                maximumItemLength,
            );

        if (!normalized) {
            continue;
        }

        if (seen.has(normalized)) {
            continue;
        }

        seen.add(normalized);

        result.push(normalized);

        if (
            result.length >= maximumItems
        ) {
            break;
        }
    }

    return result;
}


/* =========================================================
   14. DATE NORMALIZATION
========================================================= */

export function normalizeSupportDate(value) {
    if (
        value === null

        || value === undefined

        || value === ''
    ) {
        return null;
    }

    if (
        !(value instanceof Date)

        && typeof value !== 'string'
    ) {
        return null;
    }

    const date =
        value instanceof Date

            ? value

            : new Date(value);

    if (
        !Number.isFinite(date.getTime())
    ) {
        return null;
    }

    return date.toISOString();
}


/* =========================================================
   15. PUBLICATION FLAGS
========================================================= */

export function getSupportPublicationFlags() {
    return {
        status:
            'published',

        published:
            true,

        enabled:
            true,

        visible:
            true,

        isMock:
            false,

        isPreview:
            false,
    };
}


/* =========================================================
   16. PUBLICATION ENFORCEMENT

   Reject explicitly unpublished, disabled,
   hidden, draft, mock and preview content.

   The repository remains responsible for
   filtering published records in SQL.
========================================================= */

export function isPublicSupportContent(
    value,

    {
        requirePublication = false,

        requirePublishedAt = false,
    } = {},
) {
    if (!isPlainObject(value)) {
        return false;
    }

    const positiveFlags = [
        'enabled',

        'visible',

        'published',

        'isPublished',

        'is_published',

        'isActive',

        'is_active',

        'isVisible',

        'is_visible',
    ];

    for (const key of positiveFlags) {
        if (
            hasOwn(value, key)

            && !normalizeBoolean(
                value[key],

                false,
            )
        ) {
            return false;
        }
    }

    const negativeFlags = [
        'hidden',

        'isHidden',

        'is_hidden',

        'isDraft',

        'is_draft',

        'isPreview',

        'is_preview',

        'isMock',

        'is_mock',
    ];

    for (const key of negativeFlags) {
        if (
            hasOwn(value, key)

            && normalizeBoolean(
                value[key],

                true,
            )
        ) {
            return false;
        }
    }

    let status = null;

    if (hasOwn(value, 'status')) {
        if (typeof value.status !== 'string') {
            return false;
        }

        status =
            value.status
                .trim()
                .toLowerCase();

        if (
            status !== 'published'

            && status !== 'active'
        ) {
            return false;
        }
    }

    if (requirePublication) {
        const explicitlyPublished =
            status === 'published'

            || normalizeBoolean(
                value.published,
            )

            || normalizeBoolean(
                value.isPublished,
            )

            || normalizeBoolean(
                value.is_published,
            );

        if (!explicitlyPublished) {
            return false;
        }
    }

    const publishedAt =
        value.publishedAt

        ?? value.published_at

        ?? null;

    if (publishedAt !== null) {
        const normalizedDate =
            normalizeSupportDate(
                publishedAt,
            );

        if (
            !normalizedDate

            || new Date(normalizedDate).getTime()
            > Date.now()
        ) {
            return false;
        }
    } else if (requirePublishedAt) {
        return false;
    }

    return true;
}


/* =========================================================
   17. SAFE INTERNAL ACTION DESTINATIONS

   Only root-relative storefront paths are
   permitted for article actions.

   External URLs and protocol-relative URLs
   are rejected.
========================================================= */

export function normalizeSupportInternalPath(
    value,
) {
    if (typeof value !== 'string') {
        return null;
    }

    if (
        UNSAFE_URL_PATTERN.test(value)

        || UNSAFE_ENCODED_URL_PATTERN.test(value)

        || MALFORMED_PERCENT_PATTERN.test(value)
    ) {
        return null;
    }

    const path =
        value.trim();

    if (
        !path

        || path.length >
        SUPPORT_SERVICE_LIMITS
            .MAX_ACTION_URL_LENGTH

        || !path.startsWith('/')

        || path.startsWith('//')
    ) {
        return null;
    }

    try {
        const origin =
            'https://support.invalid';

        const parsed =
            new URL(
                path,

                origin,
            );

        if (
            parsed.origin !== origin

            || parsed.username

            || parsed.password
        ) {
            return null;
        }

        const decodedPath =
            decodeURIComponent(
                parsed.pathname,
            );

        if (
            !decodedPath.startsWith('/')

            || decodedPath.startsWith('//')

            || UNSAFE_URL_PATTERN.test(decodedPath)
        ) {
            return null;
        }

        const normalized =
            parsed.pathname

            + parsed.search

            + parsed.hash;

        if (
            normalized.startsWith('//')

            || normalized.length >
            SUPPORT_SERVICE_LIMITS
                .MAX_ACTION_URL_LENGTH
        ) {
            return null;
        }

        return normalized;
    } catch {
        return null;
    }
}


/* =========================================================
   18. ARTICLE ACTION SERIALIZATION
========================================================= */

export function serializeSupportAction(value) {
    if (
        !isPublicSupportContent(value)
    ) {
        return null;
    }

    const label =
        normalizeSupportText(
            value.label ?? value.title,

            SUPPORT_SERVICE_LIMITS
                .MAX_ACTION_LABEL_LENGTH,
        );

    const href =
        normalizeSupportInternalPath(
            value.href

            ?? value.path

            ?? value.url,
        );

    if (!label || !href) {
        return null;
    }

    return {
        label,

        href,

        path:
            href,

        enabled:
            true,
    };
}


/* =========================================================
   19. CATEGORY DTO SERIALIZATION

   Do not expose raw database rows, internal
   editorial fields or arbitrary JSON.
========================================================= */

export function serializeSupportCategory(value) {
    if (
        !isPublicSupportContent(value)
    ) {
        throw createCategoryNotFoundError();
    }

    const id =
        normalizePublicSupportIdentifier(
            value.publicId

            ?? value.id

            ?? value.slug,
        );

    const slug =
        normalizePublicSupportIdentifier(
            value.slug ?? id,
        );

    const title =
        normalizeSupportText(
            value.title ?? value.name,

            SUPPORT_SERVICE_LIMITS
                .MAX_CATEGORY_TITLE_LENGTH,
        );

    if (
        !id

        || !slug

        || !title
    ) {
        throw createInvalidResponseError(
            'A support category contains invalid public fields.',

            SUPPORT_SERVICE_ERROR_CODES
                .INVALID_CATEGORY,
        );
    }

    return {
        id,

        slug,

        title,

        name:
            title,

        description:
            normalizeSupportText(
                value.description,

                SUPPORT_SERVICE_LIMITS
                    .MAX_CATEGORY_DESCRIPTION_LENGTH,
            ),

        icon:
            normalizeSupportText(
                value.icon,

                SUPPORT_SERVICE_LIMITS
                    .MAX_ICON_LENGTH,

                'help',
            ),

        articleCount:
            normalizeNonNegativeInteger(
                value.articleCount,
            ),

        featured:
            normalizeBoolean(
                value.featured,
            ),

        sortOrder:
            normalizeSortOrder(
                value.sortOrder,
            ),

        createdAt:
            normalizeSupportDate(
                value.createdAt,
            ),

        updatedAt:
            normalizeSupportDate(
                value.updatedAt,
            ),

        ...getSupportPublicationFlags(),
    };
}


/* =========================================================
   20. ARTICLE PARAGRAPH SERIALIZATION
========================================================= */

function serializeArticleParagraphs(value) {
    return normalizeSupportStringArray(
        value,

        SUPPORT_SERVICE_LIMITS
            .MAX_PARAGRAPHS,

        SUPPORT_SERVICE_LIMITS
            .MAX_PARAGRAPH_LENGTH,
    );
}


/* =========================================================
   21. ARTICLE EXCERPT SERIALIZATION
========================================================= */

function serializeArticleExcerpt(
    value,

    answer,

    paragraphs,
) {
    const fallback =
        (
            answer

            || paragraphs.join(' ')
        )
            .replace(/\s+/gu, ' ')
            .slice(
                0,

                SUPPORT_SERVICE_LIMITS
                    .DEFAULT_ARTICLE_EXCERPT_LENGTH,
            );

    return normalizeSupportText(
        value,

        SUPPORT_SERVICE_LIMITS
            .MAX_ARTICLE_EXCERPT_LENGTH,

        fallback,
    );
}


/* =========================================================
   22. ARTICLE DTO SERIALIZATION

   The repository must already have checked
   article and parent-category publication.
========================================================= */

export function serializeSupportArticle(value) {
    if (
        !isPublicSupportContent(value)
    ) {
        throw createArticleNotFoundError();
    }

    if (
        value.category !== undefined

        && value.category !== null

        && !isPublicSupportContent(
            value.category,
        )
    ) {
        throw createArticleNotFoundError();
    }

    const id =
        normalizePublicSupportIdentifier(
            value.publicId

            ?? value.id

            ?? value.slug,
        );

    const slug =
        normalizePublicSupportIdentifier(
            value.slug ?? id,
        );

    const categoryId =
        normalizePublicSupportIdentifier(
            value.categoryId

            ?? value.category?.publicId

            ?? value.category?.id,
        );

    const title =
        normalizeSupportText(
            value.title

            ?? value.question

            ?? value.heading,

            SUPPORT_SERVICE_LIMITS
                .MAX_ARTICLE_TITLE_LENGTH,
        );

    const answer =
        normalizeSupportText(
            value.answer

            ?? value.body

            ?? (
                typeof value.content === 'string'

                    ? value.content

                    : undefined
            ),

            SUPPORT_SERVICE_LIMITS
                .MAX_ARTICLE_ANSWER_LENGTH,
        );

    const paragraphs =
        serializeArticleParagraphs(
            value.paragraphs

            ?? value.content?.paragraphs,
        );

    if (
        !id

        || !slug

        || !categoryId

        || !title

        || (
            !answer

            && !paragraphs.length
        )
    ) {
        throw createInvalidResponseError(
            'A support article contains invalid public fields.',

            SUPPORT_SERVICE_ERROR_CODES
                .INVALID_ARTICLE,
        );
    }

    return {
        id,

        slug,

        categoryId,

        categoryTitle:
            normalizeSupportText(
                value.categoryTitle

                ?? value.category?.title

                ?? value.category?.name,

                SUPPORT_SERVICE_LIMITS
                    .MAX_CATEGORY_TITLE_LENGTH,
            ),

        title,

        question:
            title,

        answer,

        paragraphs,

        excerpt:
            serializeArticleExcerpt(
                value.excerpt,

                answer,

                paragraphs,
            ),

        keywords:
            normalizeSupportStringArray(
                value.keywords,

                SUPPORT_SERVICE_LIMITS
                    .MAX_KEYWORDS,

                SUPPORT_SERVICE_LIMITS
                    .MAX_KEYWORD_LENGTH,
            ),

        tags:
            normalizeSupportStringArray(
                value.tags,

                SUPPORT_SERVICE_LIMITS
                    .MAX_TAGS,

                SUPPORT_SERVICE_LIMITS
                    .MAX_TAG_LENGTH,
            ),

        action:
            serializeSupportAction(
                value.action,
            ),

        featured:
            normalizeBoolean(
                value.featured,
            ),

        popular:
            normalizeBoolean(
                value.popular,
            ),

        sortOrder:
            normalizeSortOrder(
                value.sortOrder,
            ),

        viewCount:
            normalizeNonNegativeInteger(
                value.viewCount,
            ),

        createdAt:
            normalizeSupportDate(
                value.createdAt,
            ),

        updatedAt:
            normalizeSupportDate(
                value.updatedAt,
            ),

        publishedAt:
            normalizeSupportDate(
                value.publishedAt,
            ),

        ...getSupportPublicationFlags(),
    };
}


/* =========================================================
   23. REPOSITORY COLLECTION EXTRACTION

   Support repository collection results may
   be arrays or explicitly named collections.
========================================================= */

function extractRepositoryCollection(
    result,

    collectionKey,
) {
    if (Array.isArray(result)) {
        return result;
    }

    if (!isPlainObject(result)) {
        throw createInvalidResponseError(
            'The support repository returned an invalid collection.',

            SUPPORT_SERVICE_ERROR_CODES
                .INVALID_COLLECTION,
        );
    }

    if (Array.isArray(result.items)) {
        return result.items;
    }

    if (
        Array.isArray(
            result[collectionKey],
        )
    ) {
        return result[collectionKey];
    }

    throw createInvalidResponseError(
        'The support repository collection is unavailable.',

        SUPPORT_SERVICE_ERROR_CODES
            .INVALID_COLLECTION,
    );
}


/* =========================================================
   24. CATEGORY COLLECTION SERIALIZATION
========================================================= */

export function serializeSupportCategories(
    result,
) {
    const categories =
        extractRepositoryCollection(
            result,

            'categories',
        );

    const items = [];

    const seen = new Set();

    for (const category of categories) {
        const item =
            serializeSupportCategory(
                category,
            );

        if (seen.has(item.id)) {
            throw createInvalidResponseError(
                'Duplicate support categories were returned.',

                SUPPORT_SERVICE_ERROR_CODES
                    .INVALID_COLLECTION,
            );
        }

        seen.add(item.id);

        items.push(item);
    }

    /*
     * Preserve repository ordering.
     *
     * The repository owns deterministic
     * sort-order and identifier tie-breaking.
     */

    return items;
}


/* =========================================================
   25. ARTICLE COLLECTION SERIALIZATION

   Never re-sort paginated results in memory.

   Preserve FULLTEXT relevance, database
   filtering and stable repository ordering.
========================================================= */

export function serializeSupportArticles(
    result,
) {
    const articles =
        extractRepositoryCollection(
            result,

            'articles',
        );

    const items = [];

    const seen = new Set();

    for (const article of articles) {
        const item =
            serializeSupportArticle(
                article,
            );

        if (seen.has(item.id)) {
            throw createInvalidResponseError(
                'Duplicate support articles were returned.',

                SUPPORT_SERVICE_ERROR_CODES
                    .INVALID_COLLECTION,
            );
        }

        seen.add(item.id);

        items.push(item);
    }

    return items;
}


/* =========================================================
   26. PAGINATION SERIALIZATION

   Do not invent a total when the repository
   fails to return its count.
========================================================= */

export function serializeSupportPagination(
    pagination,

    itemCount,
) {
    if (!isPlainObject(pagination)) {
        throw createInvalidResponseError(
            'Support pagination information is unavailable.',

            SUPPORT_SERVICE_ERROR_CODES
                .INVALID_PAGINATION,
        );
    }

    const page =
        normalizeNonNegativeInteger(
            pagination.page,

            null,
        );

    const pageSize =
        normalizeNonNegativeInteger(
            pagination.pageSize,

            null,
        );

    const totalItems =
        normalizeNonNegativeInteger(
            pagination.totalItems

            ?? pagination.total,

            null,
        );

    const maximumPageSize =
        supportValidation
            .SUPPORT_VALIDATION_LIMITS
            .MAX_PAGE_SIZE;

    const maximumPage =
        supportValidation
            .SUPPORT_VALIDATION_LIMITS
            .MAX_PAGE;

    if (
        page === null

        || page < 1

        || page > maximumPage

        || pageSize === null

        || pageSize < 1

        || pageSize > maximumPageSize

        || totalItems === null

        || !Number.isSafeInteger(itemCount)

        || itemCount < 0

        || itemCount > pageSize

        || itemCount > totalItems
    ) {
        throw createInvalidResponseError(
            'The support pagination information is invalid.',

            SUPPORT_SERVICE_ERROR_CODES
                .INVALID_PAGINATION,
        );
    }

    const totalPages =
        Math.ceil(
            totalItems / pageSize,
        );

    const offset =
        (page - 1) * pageSize;

    const remainingItems =
        Math.max(
            0,

            totalItems - offset,
        );

    if (
        itemCount >
        Math.min(
            pageSize,

            remainingItems,
        )
    ) {
        throw createInvalidResponseError(
            'The support pagination count is inconsistent.',

            SUPPORT_SERVICE_ERROR_CODES
                .INVALID_PAGINATION,
        );
    }

    return {
        page,

        pageSize,

        totalItems,

        totalPages,

        hasPreviousPage:
            page > 1,

        hasNextPage:
            page < totalPages,
    };
}


/* =========================================================
   27. PUBLIC FILTER SERIALIZATION
========================================================= */

export function serializeSupportFilters(
    filters,
) {
    if (!isPlainObject(filters)) {
        throw createInvalidResponseError(
            'The support filters are invalid.',
        );
    }

    const search =
        filters.search

        ?? filters.query

        ?? '';

    return {
        page:
            filters.page,

        pageSize:
            filters.pageSize,

        categoryId:
            filters.categoryId ?? null,

        search,

        query:
            search,

        sort:
            filters.sort,

        featured:
            filters.featured === true,

        popular:
            filters.popular === true,
    };
}


/* =========================================================
   28. PAGINATED ARTICLE RESPONSE
========================================================= */

export function serializeSupportArticlePage(
    result,

    filters,
) {
    if (!isPlainObject(result)) {
        throw createInvalidResponseError(
            'The support article page is invalid.',

            SUPPORT_SERVICE_ERROR_CODES
                .INVALID_COLLECTION,
        );
    }

    const items =
        serializeSupportArticles(
            result,
        );

    const pagination =
        serializeSupportPagination(
            result.pagination,

            items.length,
        );

    if (
        pagination.page !== filters.page

        || pagination.pageSize !== filters.pageSize
    ) {
        throw createInvalidResponseError(
            'The repository returned unexpected support pagination.',

            SUPPORT_SERVICE_ERROR_CODES
                .INVALID_PAGINATION,
        );
    }

    return {
        items,

        pagination,

        filters:
            serializeSupportFilters(
                filters,
            ),

        ...getSupportPublicationFlags(),
    };
}


/* =========================================================
   29. SAFE RESPONSE PROPERTY PROTECTION
========================================================= */

const UNSAFE_RESPONSE_PROPERTIES = new Set([
    '__proto__',

    'constructor',

    'prototype',
]);


const PRIVATE_RESPONSE_PROPERTIES = new Set([
    'password',

    'passwordhash',

    'passwordsalt',

    'accesstoken',

    'refreshtoken',

    'sessiontoken',

    'resettoken',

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

    'customerid',

    'customeremail',

    'customerphone',
]);


function normalizeResponsePropertyName(value) {
    return String(value)
        .toLowerCase()
        .replace(/[^a-z0-9]/gu, '');
}


/* =========================================================
   30. SAFE JSON RESPONSE INSPECTION
========================================================= */

function assertSafeSupportResponse(value) {
    const activeObjects =
        new WeakSet();

    let nodes = 0;

    function visit(current, depth) {
        nodes += 1;

        if (
            depth >
            SUPPORT_SERVICE_LIMITS
                .MAX_RESPONSE_DEPTH

            || nodes >
            SUPPORT_SERVICE_LIMITS
                .MAX_RESPONSE_NODES
        ) {
            throw createInvalidResponseError(
                'The support response is too complex.',
            );
        }

        if (
            current === null

            || typeof current === 'string'

            || typeof current === 'boolean'
        ) {
            return;
        }

        if (typeof current === 'number') {
            if (!Number.isFinite(current)) {
                throw createInvalidResponseError(
                    'The support response contains an invalid number.',
                );
            }

            return;
        }

        if (
            typeof current !== 'object'

            || (
                !Array.isArray(current)

                && !isPlainObject(current)
            )
        ) {
            throw createInvalidResponseError(
                'The support response contains an unsupported value.',
            );
        }

        if (activeObjects.has(current)) {
            throw createInvalidResponseError(
                'The support response contains a circular reference.',
            );
        }

        activeObjects.add(current);

        try {
            if (Array.isArray(current)) {
                for (
                    let index = 0;

                    index < current.length;

                    index += 1
                ) {
                    if (!hasOwn(current, index)) {
                        throw createInvalidResponseError(
                            'The support response contains an invalid array.',
                        );
                    }
                }
            }

            for (
                const key
                of Reflect.ownKeys(current)
            ) {
                if (typeof key !== 'string') {
                    throw createInvalidResponseError(
                        'The support response contains unsupported properties.',
                    );
                }

                if (
                    Array.isArray(current)

                    && key === 'length'
                ) {
                    continue;
                }

                if (
                    UNSAFE_RESPONSE_PROPERTIES.has(key)

                    || PRIVATE_RESPONSE_PROPERTIES.has(
                        normalizeResponsePropertyName(
                            key,
                        ),
                    )
                ) {
                    throw createInvalidResponseError(
                        'The support response contains a prohibited property.',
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

                    || descriptor.enumerable !== true
                ) {
                    throw createInvalidResponseError(
                        'The support response contains unsupported properties.',
                    );
                }

                visit(
                    descriptor.value,

                    depth + 1,
                );
            }
        } finally {
            activeObjects.delete(current);
        }
    }

    visit(value, 0);

    return value;
}


/* =========================================================
   31. SAFE RESPONSE SERIALIZATION

   Return an independent JSON-compatible
   snapshot with a bounded response size.
========================================================= */

export function serializeSupportResponse(value) {
    assertSafeSupportResponse(value);

    const serialized =
        JSON.stringify(value);

    if (
        typeof serialized !== 'string'
    ) {
        throw createInvalidResponseError();
    }

    if (
        Buffer.byteLength(
            serialized,

            'utf8',
        ) >
        SUPPORT_SERVICE_LIMITS
            .MAX_RESPONSE_BYTES
    ) {
        throw new SupportServiceError(
            500,

            'The support response exceeds its permitted size.',

            SUPPORT_SERVICE_ERROR_CODES
                .RESPONSE_TOO_LARGE,
        );
    }

    return JSON.parse(serialized);
}


/* =========================================================
   32. PUBLISHED CONTENT PAGE KEY VALIDATION
========================================================= */

export function normalizeSupportContentPageKey(
    value,
) {
    if (typeof value !== 'string') {
        throw new SupportServiceError(
            422,

            'The support content page is invalid.',

            SUPPORT_SERVICE_ERROR_CODES
                .INVALID_CONTENT_PAGE,
        );
    }

    const pageKey =
        value.trim()
            .toLowerCase();

    if (
        !SUPPORT_CONTENT_PAGE_KEY_SET.has(
            pageKey,
        )
    ) {
        throw new SupportServiceError(
            422,

            'The requested page is not a supported content page.',

            SUPPORT_SERVICE_ERROR_CODES
                .INVALID_CONTENT_PAGE,
        );
    }

    return pageKey;
}


/* =========================================================
   33. CONTENT PAGE FEATURE GUARDS
========================================================= */

function assertSupportContentPageEnabled(
    pageKey,
) {
    assertSupportServiceEnabled();

    if (contentConfig.enabled !== true) {
        throw new SupportServiceError(
            503,

            'Published support content is unavailable.',

            SUPPORT_SERVICE_ERROR_CODES
                .CONTENT_UNAVAILABLE,
        );
    }

    if (
        pageKey ===
        SUPPORT_CONTENT_PAGE_KEYS.FAQ
    ) {
        assertFAQServiceEnabled();
    }

    if (
        pageKey ===
        SUPPORT_CONTENT_PAGE_KEYS.CONTACT
    ) {
        assertContactServiceEnabled();
    }
}


/* =========================================================
   34. PUBLISHED CONTENT DOCUMENT ENFORCEMENT
========================================================= */

function assertPublishedSupportContentDocument(
    document,

    expectedPageKey,
) {
    if (
        !isPublicSupportContent(
            document,

            {
                requirePublication:
                    true,
            },
        )
    ) {
        throw new SupportServiceError(
            404,

            'The requested support content is unavailable.',

            SUPPORT_SERVICE_ERROR_CODES
                .CONTENT_NOT_PUBLISHED,
        );
    }

    if (
        document.pageKey !== expectedPageKey
    ) {
        throw createInvalidResponseError(
            'The Content service returned an unexpected page.',
        );
    }

    if (
        !isPlainObject(document.content)

        || !isPublicSupportContent(
            document.content,
        )
    ) {
        throw new SupportServiceError(
            404,

            'The requested support content is unavailable.',

            SUPPORT_SERVICE_ERROR_CODES
                .CONTENT_NOT_PUBLISHED,
        );
    }

    return document;
}


/* =========================================================
   35. PUBLISHED CONTENT SERVICE INTEGRATION

   Use the existing central Content service.

   Do not query website_pages independently.
   Do not import frontend mock content.
   Do not fall back to unpublished documents.
========================================================= */

export async function getPublishedSupportContentDocument(
    value,

    options = {},
) {
    const pageKey =
        normalizeSupportContentPageKey(
            value,
        );

    const serviceOptions =
        normalizeSupportServiceOptions(
            options,
        );

    assertSupportContentPageEnabled(
        pageKey,
    );

    const getPageContent =
        requireContentServiceMethod(
            'getPageContent',
        );

    const document =
        await getPageContent(
            pageKey,

            serviceOptions,
        );

    return assertPublishedSupportContentDocument(
        document,

        pageKey,
    );
}


/* =========================================================
   36. PUBLISHED SUPPORT PAGE
========================================================= */

export async function getPublishedSupportPage(
    options = {},
) {
    return getPublishedSupportContentDocument(
        SUPPORT_CONTENT_PAGE_KEYS.SUPPORT,

        options,
    );
}


/* =========================================================
   37. PUBLISHED FAQ PAGE

   Shared integration for faq.service.js.
========================================================= */

export async function getPublishedFAQPage(
    options = {},
) {
    assertFAQServiceEnabled();

    return getPublishedSupportContentDocument(
        SUPPORT_CONTENT_PAGE_KEYS.FAQ,

        options,
    );
}


/* =========================================================
   38. PUBLISHED CONTACT PAGE

   Shared integration for contact.service.js.
========================================================= */

export async function getPublishedContactPage(
    options = {},
) {
    assertContactServiceEnabled();

    return getPublishedSupportContentDocument(
        SUPPORT_CONTENT_PAGE_KEYS.CONTACT,

        options,
    );
}


/* =========================================================
   39. PUBLISHED PRIVACY POLICY

   The Content service remains responsible
   for legal publication requirements.

   The Contact service will compare the
   submitted version against this document.
========================================================= */

export async function getPublishedSupportPrivacyPolicy(
    options = {},
) {
    assertContactServiceEnabled();

    return getPublishedSupportContentDocument(
        SUPPORT_CONTENT_PAGE_KEYS.PRIVACY_POLICY,

        options,
    );
}


/* =========================================================
   40. PUBLISHED SUPPORT SETTINGS EXTRACTION

   The frontend Support contract uses
   content.settings.

   Also support the normalized settings
   section returned by the Content module.
========================================================= */

export function extractPublishedSupportSettings(
    document,
) {
    assertPublishedSupportContentDocument(
        document,

        SUPPORT_CONTENT_PAGE_KEYS.SUPPORT,
    );

    if (
        hasOwn(
            document.content,

            'settings',
        )
    ) {
        const settings =
            document.content.settings;

        if (
            !isPublicSupportContent(
                settings,
            )
        ) {
            return {
                showSearch:
                    false,
            };
        }

        return settings;
    }

    if (Array.isArray(document.sections)) {
        const section =
            document.sections.find(
                (item) =>
                    item?.key === 'settings',
            );

        if (section) {
            if (
                !isPublicSupportContent(section)

                || !isPublicSupportContent(
                    section.content,
                )
            ) {
                return {
                    showSearch:
                        false,
                };
            }

            return section.content;
        }
    }

    return {};
}


/* =========================================================
   41. SUPPORT FEATURE AVAILABILITY

   Environment configuration establishes
   the maximum available functionality.

   Published page settings may further
   restrict supported features.

   Tickets, live chat and attachments remain
   unavailable until implemented.
========================================================= */

export function resolveSupportFeatureAvailability(
    settings = {},
) {
    assertSupportServiceEnabled();

    if (!isPlainObject(settings)) {
        throw createInvalidResponseError(
            'Published support settings are invalid.',
        );
    }

    const knowledgeBaseEnabled =
        supportConfig.knowledgeBaseEnabled === true

        && normalizeBoolean(
            settings.knowledgeBaseEnabled,

            true,
        );

    const faqEnabled =
        supportConfig.faqEnabled === true

        && normalizeBoolean(
            settings.faqEnabled,

            true,
        );

    const contactEnabled =
        supportConfig.contactEnabled === true

        && normalizeBoolean(
            settings.contactEnabled,

            true,
        );

    const searchEnabled =
        knowledgeBaseEnabled

        && normalizeBoolean(
            settings.showSearch,

            true,
        )

        && normalizeBoolean(
            settings.searchEnabled,

            true,
        );

    return {
        knowledgeBaseEnabled,

        faqEnabled,

        contactEnabled,

        searchEnabled,

        /*
         * These features must not be advertised
         * simply because environment flags exist.
         */

        ticketSubmissionEnabled:
            false,

        liveChatEnabled:
            false,

        attachmentsEnabled:
            false,

        /*
         * Contact submission is deliberately
         * unavailable until its dedicated
         * service and route are implemented.
         */

        contactSubmissionEnabled:
            false,
    };
}


/* =========================================================
   42. PUBLIC SUPPORT SETTINGS SERIALIZATION

   Explicit allowlist of configuration fields.

   Do not spread arbitrary stored JSON into
   the public configuration response.
========================================================= */

export function serializeSupportSettings(
    settings,

    features,
) {
    if (
        !isPlainObject(settings)

        || !isPlainObject(features)
    ) {
        throw createInvalidResponseError(
            'The support configuration settings are invalid.',
        );
    }

    return {
        showSearch:
            features.searchEnabled,

        showCategories:
            features.knowledgeBaseEnabled

            && normalizeBoolean(
                settings.showCategories,

                true,
            ),

        showFeaturedArticles:
            features.knowledgeBaseEnabled

            && normalizeBoolean(
                settings.showFeaturedArticles,

                true,
            ),

        showPopularArticles:
            features.knowledgeBaseEnabled

            && normalizeBoolean(
                settings.showPopularArticles,

                true,
            ),

        showQuickLinks:
            normalizeBoolean(
                settings.showQuickLinks,

                true,
            ),

        showFAQ:
            features.faqEnabled

            && normalizeBoolean(
                settings.showFAQ,

                true,
            ),

        showContact:
            features.contactEnabled

            && normalizeBoolean(
                settings.showContact,

                true,
            ),

        knowledgeBaseEnabled:
            features.knowledgeBaseEnabled,

        faqEnabled:
            features.faqEnabled,

        contactEnabled:
            features.contactEnabled,

        searchEnabled:
            features.searchEnabled,

        ticketSubmissionEnabled:
            false,

        contactSubmissionEnabled:
            false,

        liveChatEnabled:
            false,

        attachmentsEnabled:
            false,
    };
}


/* =========================================================
   43. SUPPORT CONFIGURATION RESPONSE
========================================================= */

export function serializeSupportConfiguration(
    document,
) {
    const settings =
        extractPublishedSupportSettings(
            document,
        );

    const features =
        resolveSupportFeatureAvailability(
            settings,
        );

    return {
        ...getSupportPublicationFlags(),

        ...features,

        settings:
            serializeSupportSettings(
                settings,

                features,
            ),

        updatedAt:
            normalizeSupportDate(
                document.updatedAt,
            ),

        publishedAt:
            normalizeSupportDate(
                document.publishedAt,
            ),
    };
}


/* =========================================================
   44. GET SUPPORT CONFIGURATION
========================================================= */

export async function getSupportConfiguration(
    options = {},
) {
    assertSupportServiceEnabled();

    const document =
        await getPublishedSupportPage(
            options,
        );

    const configuration =
        serializeSupportConfiguration(
            document,
        );

    return serializeSupportResponse({
        configuration,

        ...getSupportPublicationFlags(),
    });
}


/* =========================================================
   45. GET PUBLISHED SUPPORT CATEGORIES
========================================================= */

export async function getSupportCategories() {
    assertKnowledgeBaseServiceEnabled();

    const listSupportCategories =
        requireRepositoryMethod(
            'listSupportCategories',
        );

    const result =
        await listSupportCategories();

    const categories =
        serializeSupportCategories(
            result,
        );

    return serializeSupportResponse({
        categories,

        ...getSupportPublicationFlags(),
    });
}


/* =========================================================
   46. GET PUBLISHED SUPPORT CATEGORY
========================================================= */

export async function getSupportCategory(
    identifier,
) {
    assertKnowledgeBaseServiceEnabled();

    const id =
        supportValidation
            .parseSupportIdentifier(
                identifier,
            );

    const requireSupportCategory =
        requireRepositoryMethod(
            'requireSupportCategory',
        );

    const result =
        await requireSupportCategory(
            id,
        );

    if (!result) {
        throw createCategoryNotFoundError();
    }

    const category =
        serializeSupportCategory(
            result,
        );

    return serializeSupportResponse({
        category,

        ...getSupportPublicationFlags(),
    });
}


/* =========================================================
   47. INTERNAL CATEGORY RESOLUTION

   Return the category DTO without its HTTP
   response wrapper.
========================================================= */

export async function requirePublicSupportCategory(
    identifier,
) {
    const response =
        await getSupportCategory(
            identifier,
        );

    return response.category;
}


/* =========================================================
   48. ARTICLE FILTER PREPARATION

   Validate internal callers through the
   same validation layer used by controllers.
========================================================= */

export function prepareSupportArticleFilters(
    input = {},
) {
    const filters =
        supportValidation
            .parseInternalSupportArticleFilters(
                input,
            );

    if (!isPlainObject(filters)) {
        throw createInvalidResponseError(
            'The normalized support filters are invalid.',
        );
    }

    return filters;
}


/* =========================================================
   49. GET PUBLISHED SUPPORT ARTICLES
========================================================= */

export async function getSupportArticles(
    input = {},
) {
    assertKnowledgeBaseServiceEnabled();

    const filters =
        prepareSupportArticleFilters(
            input,
        );

    const listSupportArticles =
        requireRepositoryMethod(
            'listSupportArticles',
        );

    const result =
        await listSupportArticles(
            filters,
        );

    return serializeSupportResponse(
        serializeSupportArticlePage(
            result,

            filters,
        ),
    );
}


/* =========================================================
   50. GET ARTICLES BY CATEGORY

   Convenience method for internal services.

   Resolve the published category before
   querying its articles.
========================================================= */

export async function getCategoryArticles(
    identifier,

    input = {},
) {
    assertKnowledgeBaseServiceEnabled();

    const category =
        await requirePublicSupportCategory(
            identifier,
        );

    const filters =
        prepareSupportArticleFilters(
            input,
        );

    if (
        filters.categoryId !== undefined

        && filters.categoryId !== null

        && filters.categoryId !== category.id

        && filters.categoryId !== category.slug
    ) {
        throw new SupportServiceError(
            422,

            'Conflicting support category filters were supplied.',

            'INVALID_SUPPORT_FILTERS',
        );
    }

    /*
     * Pass only the public filter contract.
     * Repository-computed properties such as
     * offset must not enter strict HTTP schemas.
     */

    const categoryFilters = {
        page:
            filters.page,

        pageSize:
            filters.pageSize,

        categoryId:
            category.id,

        search:
            filters.search

            ?? filters.query

            ?? '',

        sort:
            filters.sort,

        featured:
            filters.featured === true,

        popular:
            filters.popular === true,
    };

    const response =
        await getSupportArticles(
            categoryFilters,
        );

    return serializeSupportResponse({
        ...response,

        category,
    });
}


/* =========================================================
   51. GET PUBLISHED SUPPORT ARTICLE

   No implicit view-count mutation.

   GET and HEAD requests remain read-only.
========================================================= */

export async function getSupportArticle(
    identifier,
) {
    assertKnowledgeBaseServiceEnabled();

    const id =
        supportValidation
            .parseSupportIdentifier(
                identifier,
            );

    const requireSupportArticle =
        requireRepositoryMethod(
            'requireSupportArticle',
        );

    const result =
        await requireSupportArticle(
            id,
        );

    if (!result) {
        throw createArticleNotFoundError();
    }

    const article =
        serializeSupportArticle(
            result,
        );

    return serializeSupportResponse({
        article,

        ...getSupportPublicationFlags(),
    });
}


/* =========================================================
   52. INTERNAL ARTICLE RESOLUTION
========================================================= */

export async function requirePublicSupportArticle(
    identifier,
) {
    const response =
        await getSupportArticle(
            identifier,
        );

    return response.article;
}


/* =========================================================
   53. GET FEATURED SUPPORT ARTICLES

   The repository owns featured filtering
   and deterministic ordering.
========================================================= */

export async function getFeaturedSupportArticles(
    limit,
) {
    assertKnowledgeBaseServiceEnabled();

    const normalizedLimit =
        supportValidation
            .parseSupportFeaturedLimit(
                limit,
            );

    const listFeaturedSupportArticles =
        requireRepositoryMethod(
            'listFeaturedSupportArticles',
        );

    const result =
        await listFeaturedSupportArticles(
            normalizedLimit,
        );

    const articles =
        serializeSupportArticles(
            result,
        );

    if (
        articles.length > normalizedLimit

        || articles.some(
            (article) =>
                article.featured !== true,
        )
    ) {
        throw createInvalidResponseError(
            'The featured article collection is inconsistent.',

            SUPPORT_SERVICE_ERROR_CODES
                .INVALID_COLLECTION,
        );
    }

    return serializeSupportResponse({
        articles,

        limit:
            normalizedLimit,

        ...getSupportPublicationFlags(),
    });
}


/* =========================================================
   54. GET POPULAR SUPPORT ARTICLES

   Internal convenience method using the
   existing article filter contract.

   No separate public endpoint is required.
========================================================= */

export async function getPopularSupportArticles(
    input = {},
) {
    assertKnowledgeBaseServiceEnabled();

    const filters =
        prepareSupportArticleFilters(
            input,
        );

    return getSupportArticles({
        page:
            filters.page,

        pageSize:
            filters.pageSize,

        ...(
            filters.categoryId

                ? {
                    categoryId:
                        filters.categoryId,
                }

                : {}
        ),

        search:
            filters.search

            ?? filters.query

            ?? '',

        sort:
            filters.sort,

        featured:
            filters.featured === true,

        popular:
            true,
    });
}


/* =========================================================
   55. GET RELATED SUPPORT ARTICLES

   Resolve the current article first.

   Verify that related results:
     exclude the current article
     belong to the same category
     respect the requested limit
========================================================= */

export async function getRelatedSupportArticles(
    identifier,

    limit,
) {
    assertKnowledgeBaseServiceEnabled();

    const normalizedIdentifier =
        supportValidation
            .parseSupportIdentifier(
                identifier,
            );

    const normalizedLimit =
        supportValidation
            .parseSupportRelatedLimit(
                limit,
            );

    const currentArticle =
        await requirePublicSupportArticle(
            normalizedIdentifier,
        );

    const listRelatedSupportArticles =
        requireRepositoryMethod(
            'listRelatedSupportArticles',
        );

    const result =
        await listRelatedSupportArticles(
            normalizedIdentifier,

            normalizedLimit,
        );

    const articles =
        serializeSupportArticles(
            result,
        );

    if (
        articles.length > normalizedLimit
    ) {
        throw createInvalidResponseError(
            'The related article collection exceeds its limit.',

            SUPPORT_SERVICE_ERROR_CODES
                .INVALID_COLLECTION,
        );
    }

    for (const article of articles) {
        if (
            article.id === currentArticle.id

            || article.slug === currentArticle.slug

            || article.categoryId !==
            currentArticle.categoryId
        ) {
            throw createInvalidResponseError(
                'The related article collection is inconsistent.',

                SUPPORT_SERVICE_ERROR_CODES
                    .INVALID_COLLECTION,
            );
        }
    }

    return serializeSupportResponse({
        articles,

        articleId:
            currentArticle.id,

        limit:
            normalizedLimit,

        ...getSupportPublicationFlags(),
    });
}


/* =========================================================
   56. SEARCH FILTER PREPARATION
========================================================= */

export function prepareSupportSearchFilters(
    input = {},
) {
    if (!isPlainObject(input)) {
        throw new SupportServiceError(
            422,

            'The support search filters are invalid.',

            'INVALID_SUPPORT_FILTERS',
        );
    }

    const filters =
        prepareSupportArticleFilters({
            ...input,

            sort:
                input.sort ?? 'relevance',
        });

    const search =
        supportValidation.parseSupportSearch(
            filters.search

            ?? filters.query,

            {
                required:
                    true,
            },
        );

    return {
        ...filters,

        search,
    };
}


/* =========================================================
   57. SEARCH PUBLISHED SUPPORT ARTICLES

   FULLTEXT, complementary JSON search,
   parameter binding and relevance ranking
   remain repository responsibilities.
========================================================= */

export async function searchSupportArticles(
    input = {},
) {
    assertKnowledgeBaseServiceEnabled();

    const filters =
        prepareSupportSearchFilters(
            input,
        );

    const searchRepository =
        requireRepositoryMethod(
            'searchSupportArticles',
        );

    const result =
        await searchRepository(
            filters,
        );

    const response =
        serializeSupportArticlePage(
            result,

            filters,
        );

    return serializeSupportResponse({
        ...response,

        query:
            filters.search,
    });
}


/* =========================================================
   58. SUPPORT CONFIGURATION REQUEST ADAPTER
========================================================= */

export async function getSupportConfigurationFromRequest(
    req,
) {
    supportValidation
        .toSupportConfigurationInput(
            req,
        );

    return getSupportConfiguration(
        getSupportRequestOptions(
            req,
        ),
    );
}


/* =========================================================
   59. CATEGORY LIST REQUEST ADAPTER
========================================================= */

export async function getSupportCategoriesFromRequest(
    req,
) {
    supportValidation
        .toSupportCategoriesRepositoryInput(
            req,
        );

    return getSupportCategories();
}


/* =========================================================
   60. CATEGORY DETAIL REQUEST ADAPTER
========================================================= */

export async function getSupportCategoryFromRequest(
    req,
) {
    const identifier =
        supportValidation
            .toSupportCategoryRepositoryInput(
                req,
            );

    return getSupportCategory(
        identifier,
    );
}


/* =========================================================
   61. ARTICLE LIST REQUEST ADAPTER
========================================================= */

export async function getSupportArticlesFromRequest(
    req,
) {
    const input =
        supportValidation
            .toSupportArticlesRepositoryInput(
                req,
            );

    return getSupportArticles(
        input,
    );
}


/* =========================================================
   62. ARTICLE DETAIL REQUEST ADAPTER
========================================================= */

export async function getSupportArticleFromRequest(
    req,
) {
    const identifier =
        supportValidation
            .toSupportArticleRepositoryInput(
                req,
            );

    return getSupportArticle(
        identifier,
    );
}


/* =========================================================
   63. FEATURED ARTICLE REQUEST ADAPTER
========================================================= */

export async function getFeaturedSupportArticlesFromRequest(
    req,
) {
    const limit =
        supportValidation
            .toFeaturedSupportArticlesRepositoryInput(
                req,
            );

    return getFeaturedSupportArticles(
        limit,
    );
}


/* =========================================================
   64. RELATED ARTICLE REQUEST ADAPTER
========================================================= */

export async function getRelatedSupportArticlesFromRequest(
    req,
) {
    const {
        articleIdentifier,

        limit,
    } =
        supportValidation
            .toRelatedSupportArticlesRepositoryInput(
                req,
            );

    return getRelatedSupportArticles(
        articleIdentifier,

        limit,
    );
}


/* =========================================================
   65. SUPPORT SEARCH REQUEST ADAPTER
========================================================= */

export async function searchSupportArticlesFromRequest(
    req,
) {
    const input =
        supportValidation
            .toSupportSearchRepositoryInput(
                req,
            );

    return searchSupportArticles(
        input,
    );
}


/* =========================================================
   66. SERVICE REQUEST ADAPTER REGISTRY
========================================================= */

export const SUPPORT_SERVICE_REQUEST_ADAPTERS =
    Object.freeze({
        [SUPPORT_SERVICE_OPERATIONS.CONFIGURATION]:
            getSupportConfigurationFromRequest,

        [SUPPORT_SERVICE_OPERATIONS.CATEGORIES]:
            getSupportCategoriesFromRequest,

        [SUPPORT_SERVICE_OPERATIONS.CATEGORY]:
            getSupportCategoryFromRequest,

        [SUPPORT_SERVICE_OPERATIONS.ARTICLES]:
            getSupportArticlesFromRequest,

        [SUPPORT_SERVICE_OPERATIONS.ARTICLE]:
            getSupportArticleFromRequest,

        [SUPPORT_SERVICE_OPERATIONS.FEATURED_ARTICLES]:
            getFeaturedSupportArticlesFromRequest,

        [SUPPORT_SERVICE_OPERATIONS.RELATED_ARTICLES]:
            getRelatedSupportArticlesFromRequest,

        [SUPPORT_SERVICE_OPERATIONS.SEARCH]:
            searchSupportArticlesFromRequest,
    });


/* =========================================================
   67. SERVICE ADAPTER LOOKUP
========================================================= */

export function getSupportServiceRequestAdapter(
    operation,
) {
    if (
        typeof operation !== 'string'

        || !hasOwn(
            SUPPORT_SERVICE_REQUEST_ADAPTERS,

            operation,
        )
    ) {
        throw createIntegrationError(
            'The requested support service operation is unavailable.',
        );
    }

    const adapter =
        SUPPORT_SERVICE_REQUEST_ADAPTERS[
            operation
        ];

    if (typeof adapter !== 'function') {
        throw createIntegrationError(
            'The support service request adapter is unavailable.',
        );
    }

    return adapter;
}


/* =========================================================
   68. REQUIRED REPOSITORY CONTRACTS
========================================================= */

const REQUIRED_REPOSITORY_METHODS =
    Object.freeze([
        'assertSupportEnabled',

        'assertKnowledgeBaseEnabled',

        'assertFAQEnabled',

        'assertContactEnabled',

        'assertContactSubmissionEnabled',

        'listSupportCategories',

        'requireSupportCategory',

        'listSupportArticles',

        'requireSupportArticle',

        'listFeaturedSupportArticles',

        'listRelatedSupportArticles',

        'searchSupportArticles',
    ]);


/* =========================================================
   69. REQUIRED VALIDATION CONTRACTS
========================================================= */

const REQUIRED_VALIDATION_METHODS =
    Object.freeze([
        'parseSupportIdentifier',

        'parseSupportSearch',

        'parseInternalSupportArticleFilters',

        'parseSupportFeaturedLimit',

        'parseSupportRelatedLimit',

        'toSupportConfigurationInput',

        'toSupportCategoriesRepositoryInput',

        'toSupportCategoryRepositoryInput',

        'toSupportArticlesRepositoryInput',

        'toSupportArticleRepositoryInput',

        'toFeaturedSupportArticlesRepositoryInput',

        'toRelatedSupportArticlesRepositoryInput',

        'toSupportSearchRepositoryInput',

        'requireValidatedSupportRequest',
    ]);


/* =========================================================
   70. REQUIRED CONTENT SERVICE CONTRACTS
========================================================= */

const REQUIRED_CONTENT_SERVICE_METHODS =
    Object.freeze([
        'getPageContent',
    ]);


/* =========================================================
   71. INTEGRATION STATUS INSPECTION

   Inspect export availability only.

   Do not perform database queries, HTTP
   requests or migration execution.
========================================================= */

function inspectIntegrationMethods(
    integration,

    requiredMethods,
) {
    const available = [];

    const missing = [];

    for (const method of requiredMethods) {
        if (
            typeof integration[method]
            === 'function'
        ) {
            available.push(method);
        } else {
            missing.push(method);
        }
    }

    return {
        compatible:
            missing.length === 0,

        available,

        missing,
    };
}


/* =========================================================
   72. SUPPORT INTEGRATION STATUS
========================================================= */

export function getSupportIntegrationStatus() {
    const repository =
        inspectIntegrationMethods(
            supportRepository,

            REQUIRED_REPOSITORY_METHODS,
        );

    const validation =
        inspectIntegrationMethods(
            supportValidation,

            REQUIRED_VALIDATION_METHODS,
        );

    const content =
        inspectIntegrationMethods(
            contentService,

            REQUIRED_CONTENT_SERVICE_METHODS,
        );

    const adapters =
        Object.values(
            SUPPORT_SERVICE_OPERATIONS,
        ).every(
            (operation) =>
                typeof SUPPORT_SERVICE_REQUEST_ADAPTERS[
                    operation
                ] === 'function',
        );

    return {
        compatible:
            repository.compatible

            && validation.compatible

            && content.compatible

            && adapters,

        repository,

        validation,

        content,

        requestAdapters: {
            compatible:
                adapters,

            operations:
                Object.values(
                    SUPPORT_SERVICE_OPERATIONS,
                ),
        },

        runtimeVerified:
            false,
    };
}


/* =========================================================
   73. STATIC SERVICE COMPATIBILITY ASSERTION

   Intended for future route initialization
   and comprehensive integration verification.

   Not invoked automatically in this file.
========================================================= */

export function assertSupportServiceCompatibility() {
    const status =
        getSupportIntegrationStatus();

    if (!status.compatible) {
        throw createIntegrationError(
            'The support service integrations are incomplete.',
        );
    }

    return true;
}


/* =========================================================
   74. SERVICE CONFIGURATION DIAGNOSTICS

   Internal diagnostics only.

   Do not register a public route exposing
   this configuration.
========================================================= */

export function getSupportServiceConfiguration() {
    return {
        enabled:
            supportConfig.enabled === true,

        configuredFeatures: {
            knowledgeBase:
                supportConfig.knowledgeBaseEnabled
                === true,

            faq:
                supportConfig.faqEnabled
                === true,

            contact:
                supportConfig.contactEnabled
                === true,

            contactSubmission:
                supportConfig.contactSubmissionEnabled
                === true,

            tickets:
                supportConfig.ticketsEnabled
                === true,

            attachments:
                supportConfig.attachmentsEnabled
                === true,

            liveChat:
                supportConfig.liveChatEnabled
                === true,
        },

        implementedFeatures: {
            supportConfiguration:
                true,

            categoryListing:
                true,

            categoryLookup:
                true,

            articleListing:
                true,

            articleLookup:
                true,

            articleSearch:
                true,

            featuredArticles:
                true,

            relatedArticles:
                true,

            popularArticleFiltering:
                true,

            faqService:
                false,

            contactSubmission:
                false,

            tickets:
                false,

            attachments:
                false,

            liveChat:
                false,
        },

        pagination: {
            defaultPageSize:
                supportConfig.defaultPageSize,

            maxPageSize:
                supportConfig.maxPageSize,
        },

        search: {
            maxLength:
                supportConfig.searchMaxLength,

            rankingOwner:
                'repository',

            databaseBacked:
                true,
        },

        content: {
            enabled:
                contentConfig.enabled === true,

            pageKeys:
                Object.values(
                    SUPPORT_CONTENT_PAGE_KEYS,
                ),

            publishedContentOnly:
                true,

            frontendMockFallback:
                false,

            staleFallback:
                false,
        },

        responses: {
            explicitDTOs:
                true,

            maximumBytes:
                SUPPORT_SERVICE_LIMITS
                    .MAX_RESPONSE_BYTES,

            maximumDepth:
                SUPPORT_SERVICE_LIMITS
                    .MAX_RESPONSE_DEPTH,

            maximumNodes:
                SUPPORT_SERVICE_LIMITS
                    .MAX_RESPONSE_NODES,
        },

        security: {
            trustedValidatedRequests:
                true,

            publicationEnforcement:
                true,

            internalActionUrlsOnly:
                true,

            rawDatabaseRowsExposed:
                false,

            readRequestsMutateViewCount:
                false,
        },

        integration:
            getSupportIntegrationStatus(),

        runtimeVerified:
            false,
    };
}


/* =========================================================
   75. DEFAULT SERVICE EXPORT
========================================================= */

const supportService = Object.freeze({
    SUPPORT_SERVICE_OPERATIONS,

    SUPPORT_SERVICE_LIMITS,

    SUPPORT_CONTENT_PAGE_KEYS,

    SUPPORT_SERVICE_ERROR_CODES,

    SUPPORT_SERVICE_REQUEST_ADAPTERS,

    SupportServiceError,

    assertSupportServiceEnabled,

    assertKnowledgeBaseServiceEnabled,

    assertFAQServiceEnabled,

    assertContactServiceEnabled,

    assertContactSubmissionServiceEnabled,

    normalizeSupportServiceOptions,

    getSupportRequestOptions,

    normalizePublicSupportIdentifier,

    normalizeSupportText,

    normalizeSupportStringArray,

    normalizeSupportDate,

    getSupportPublicationFlags,

    isPublicSupportContent,

    normalizeSupportInternalPath,

    serializeSupportAction,

    serializeSupportCategory,

    serializeSupportArticle,

    serializeSupportCategories,

    serializeSupportArticles,

    serializeSupportPagination,

    serializeSupportFilters,

    serializeSupportArticlePage,

    serializeSupportResponse,

    normalizeSupportContentPageKey,

    getPublishedSupportContentDocument,

    getPublishedSupportPage,

    getPublishedFAQPage,

    getPublishedContactPage,

    getPublishedSupportPrivacyPolicy,

    extractPublishedSupportSettings,

    resolveSupportFeatureAvailability,

    serializeSupportSettings,

    serializeSupportConfiguration,

    getSupportConfiguration,

    getSupportCategories,

    getSupportCategory,

    requirePublicSupportCategory,

    prepareSupportArticleFilters,

    getSupportArticles,

    getCategoryArticles,

    getSupportArticle,

    requirePublicSupportArticle,

    getFeaturedSupportArticles,

    getPopularSupportArticles,

    getRelatedSupportArticles,

    prepareSupportSearchFilters,

    searchSupportArticles,

    getSupportConfigurationFromRequest,

    getSupportCategoriesFromRequest,

    getSupportCategoryFromRequest,

    getSupportArticlesFromRequest,

    getSupportArticleFromRequest,

    getFeaturedSupportArticlesFromRequest,

    getRelatedSupportArticlesFromRequest,

    searchSupportArticlesFromRequest,

    getSupportServiceRequestAdapter,

    getSupportIntegrationStatus,

    assertSupportServiceCompatibility,

    getSupportServiceConfiguration,
});


export default supportService;
