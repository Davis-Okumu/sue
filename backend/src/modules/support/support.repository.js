import { createHash } from 'node:crypto';

import {
    queryMany,
    queryOne,
    queryScalar,
    executeMutation,
    withTransaction,
} from '../../config/database.js';

import {
    supportConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';


/* =========================================================
   1. REPOSITORY CONSTANTS
========================================================= */

export const SUPPORT_TABLES = Object.freeze({
    CATEGORIES: 'support_categories',

    ARTICLES: 'support_articles',

    FAQS: 'faqs',

    CONTACT_MESSAGES: 'contact_messages',
});


export const SUPPORT_ARTICLE_STATUSES = Object.freeze({
    DRAFT: 'draft',

    PUBLISHED: 'published',

    ARCHIVED: 'archived',
});


export const CONTACT_MESSAGE_STATUSES = Object.freeze({
    NEW: 'new',

    READ: 'read',

    RESOLVED: 'resolved',
});


export const SUPPORT_SORT_OPTIONS = Object.freeze({
    DEFAULT: 'default',

    RELEVANCE: 'relevance',

    NEWEST: 'newest',

    OLDEST: 'oldest',

    TITLE_ASC: 'title-asc',

    TITLE_DESC: 'title-desc',
});


export const SUPPORT_REPOSITORY_LIMITS = Object.freeze({
    MAX_IDENTIFIER_LENGTH: 128,

    MAX_PAGE: 10000,

    MAX_PAGE_SIZE: 100,

    MAX_SEARCH_LENGTH: 200,

    DEFAULT_FEATURED_LIMIT: 6,

    MAX_FEATURED_LIMIT: 30,

    DEFAULT_RELATED_LIMIT: 4,

    MAX_RELATED_LIMIT: 20,

    MAX_CATEGORY_TITLE_LENGTH: 200,

    MAX_CATEGORY_DESCRIPTION_LENGTH: 1000,

    MAX_CATEGORY_ICON_LENGTH: 50,

    MAX_ARTICLE_TITLE_LENGTH: 300,

    MAX_ARTICLE_QUESTION_LENGTH: 500,

    MAX_ARTICLE_ANSWER_LENGTH: 20000,

    MAX_ARTICLE_EXCERPT_LENGTH: 500,

    MAX_PARAGRAPHS: 100,

    MAX_PARAGRAPH_LENGTH: 5000,

    MAX_KEYWORDS: 50,

    MAX_KEYWORD_LENGTH: 100,

    MAX_TAGS: 30,

    MAX_TAG_LENGTH: 100,

    MAX_ACTION_LABEL_LENGTH: 100,

    MAX_ACTION_URL_LENGTH: 2048,

    MAX_CONTACT_NAME_LENGTH: 255,

    MAX_CONTACT_EMAIL_LENGTH: 254,

    MAX_CONTACT_PHONE_LENGTH: 30,

    MAX_CONTACT_CATEGORY_LENGTH: 150,

    MAX_CONTACT_SUBJECT_LENGTH: 150,

    MAX_CONTACT_MESSAGE_LENGTH: 3000,

    MAX_PRIVACY_VERSION_LENGTH: 50,
});


const MAX_UNSIGNED_BIGINT =
    18446744073709551615n;


const IDENTIFIER_PATTERN =
    /^[a-zA-Z0-9_-]{1,128}$/;


const SUPPORTED_SORTS = new Set(
    Object.values(SUPPORT_SORT_OPTIONS),
);


/* =========================================================
   2. REPOSITORY ERROR CODES
========================================================= */

export const SUPPORT_REPOSITORY_ERROR_CODES =
    Object.freeze({
        SUPPORT_DISABLED:
            'SUPPORT_SERVICE_DISABLED',

        KNOWLEDGE_BASE_DISABLED:
            'SUPPORT_KNOWLEDGE_BASE_DISABLED',

        FAQ_DISABLED:
            'SUPPORT_FAQ_DISABLED',

        CONTACT_DISABLED:
            'SUPPORT_CONTACT_DISABLED',

        CONTACT_SUBMISSION_DISABLED:
            'SUPPORT_CONTACT_SUBMISSION_DISABLED',

        INVALID_IDENTIFIER:
            'INVALID_SUPPORT_IDENTIFIER',

        INVALID_FILTERS:
            'INVALID_SUPPORT_FILTERS',

        INVALID_PAGINATION:
            'INVALID_SUPPORT_PAGINATION',

        INVALID_SORT:
            'INVALID_SUPPORT_SORT',

        INVALID_SEARCH:
            'INVALID_SUPPORT_SEARCH',

        INVALID_DATABASE_RECORD:
            'INVALID_SUPPORT_DATABASE_RECORD',

        INVALID_CONTACT_MESSAGE:
            'INVALID_CONTACT_MESSAGE',

        PRIVACY_ACKNOWLEDGEMENT_REQUIRED:
            'CONTACT_PRIVACY_ACKNOWLEDGEMENT_REQUIRED',

        PRIVACY_VERSION_REQUIRED:
            'CONTACT_PRIVACY_VERSION_REQUIRED',

        CATEGORY_NOT_FOUND:
            'SUPPORT_CATEGORY_NOT_FOUND',

        ARTICLE_NOT_FOUND:
            'SUPPORT_ARTICLE_NOT_FOUND',

        CONTACT_CREATION_FAILED:
            'CONTACT_MESSAGE_CREATION_FAILED',
    });


/* =========================================================
   3. ERROR HELPERS
========================================================= */

function createSupportError(
    statusCode,
    message,
    code,
    details = null,
) {
    return new ApiError(
        statusCode,

        message,

        {
            code,

            details,

            isOperational: true,

            expose: statusCode < 500,
        },
    );
}


function invalidRecord() {
    return createSupportError(
        500,

        'A stored support record is invalid.',

        SUPPORT_REPOSITORY_ERROR_CODES
            .INVALID_DATABASE_RECORD,
    );
}


/* =========================================================
   4. FEATURE GUARDS
========================================================= */

export function assertSupportEnabled() {
    if (supportConfig.enabled !== true) {
        throw createSupportError(
            503,

            'Customer support is currently unavailable.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .SUPPORT_DISABLED,
        );
    }
}


export function assertKnowledgeBaseEnabled() {
    assertSupportEnabled();

    if (supportConfig.knowledgeBaseEnabled !== true) {
        throw createSupportError(
            503,

            'The support knowledge base is unavailable.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .KNOWLEDGE_BASE_DISABLED,
        );
    }
}


export function assertFAQEnabled() {
    assertSupportEnabled();

    if (supportConfig.faqEnabled !== true) {
        throw createSupportError(
            503,

            'Frequently asked questions are unavailable.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .FAQ_DISABLED,
        );
    }
}


export function assertContactEnabled() {
    assertSupportEnabled();

    if (supportConfig.contactEnabled !== true) {
        throw createSupportError(
            503,

            'Contact services are currently unavailable.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .CONTACT_DISABLED,
        );
    }
}


export function assertContactSubmissionEnabled() {
    assertContactEnabled();

    if (supportConfig.contactSubmissionEnabled !== true) {
        throw createSupportError(
            503,

            'Contact submissions are currently unavailable.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .CONTACT_SUBMISSION_DISABLED,
        );
    }
}


/* =========================================================
   5. GENERAL VALUE HELPERS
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


function normalizeText(
    value,
    fallback = '',
    maximumLength = 1000,
) {
    if (typeof value !== 'string') {
        return fallback;
    }

    const normalized =
        value.trim().slice(0, maximumLength);

    return normalized || fallback;
}


function normalizeDatabaseBoolean(value) {
    return (
        value === true
        || value === 1
        || value === '1'
        || value === 'true'
    );
}


function normalizeDatabaseInteger(
    value,
    fallback = 0,
) {
    if (
        value === null
        || value === undefined
        || value === ''
    ) {
        return fallback;
    }

    const normalized = Number(value);

    return Number.isSafeInteger(normalized)
        ? normalized
        : fallback;
}


function normalizeNonNegativeInteger(
    value,
    fallback = 0,
) {
    const normalized =
        normalizeDatabaseInteger(
            value,

            fallback,
        );

    return normalized >= 0
        ? normalized
        : fallback;
}


function normalizeDatabaseCount(value) {
    const count = Number(value);

    if (
        !Number.isSafeInteger(count)
        || count < 0
    ) {
        throw invalidRecord();
    }

    return count;
}


/* =========================================================
   6. DATABASE DATE NORMALIZATION
========================================================= */

function normalizeDatabaseDate(value) {
    if (
        value === null
        || value === undefined
        || value === ''
    ) {
        return null;
    }

    const date = value instanceof Date
        ? value
        : new Date(value);

    if (!Number.isFinite(date.getTime())) {
        return null;
    }

    return date.toISOString();
}


/* =========================================================
   7. DATABASE JSON NORMALIZATION
========================================================= */

function parseDatabaseJson(
    value,
    fallback = null,
) {
    if (
        value === null
        || value === undefined
    ) {
        return fallback;
    }

    if (Buffer.isBuffer(value)) {
        return parseDatabaseJson(
            value.toString('utf8'),

            fallback,
        );
    }

    if (typeof value === 'string') {
        try {
            return JSON.parse(value);
        } catch {
            return fallback;
        }
    }

    if (
        Array.isArray(value)
        || isPlainObject(value)
    ) {
        return value;
    }

    return fallback;
}


function normalizeStringArray(
    value,
    maximumItems,
    maximumLength,
) {
    const parsed =
        parseDatabaseJson(value, []);

    if (!Array.isArray(parsed)) {
        return [];
    }

    const result = [];

    const seen = new Set();

    for (const item of parsed) {
        if (typeof item !== 'string') {
            continue;
        }

        const normalized =
            normalizeText(
                item,

                '',

                maximumLength,
            );

        if (
            !normalized
            || seen.has(normalized)
        ) {
            continue;
        }

        seen.add(normalized);

        result.push(normalized);

        if (result.length >= maximumItems) {
            break;
        }
    }

    return result;
}


/* =========================================================
   8. PUBLIC IDENTIFIER NORMALIZATION
========================================================= */

export function normalizeSupportIdentifier(value) {
    if (
        typeof value !== 'string'
        && typeof value !== 'number'
        && typeof value !== 'bigint'
    ) {
        throw createSupportError(
            400,

            'The support identifier is invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_IDENTIFIER,
        );
    }

    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        throw createSupportError(
            400,

            'The support identifier is invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_IDENTIFIER,
        );
    }

    const identifier =
        String(value).trim();

    if (!IDENTIFIER_PATTERN.test(identifier)) {
        throw createSupportError(
            400,

            'The support identifier is invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_IDENTIFIER,
        );
    }

    return identifier;
}


/* =========================================================
   9. DATABASE BIGINT IDENTIFIERS

   Preserve identifiers as strings to avoid losing
   precision when BIGINT values exceed JavaScript's
   safe integer range.
========================================================= */

function normalizeUnsignedDatabaseId(
    value,
    {
        nullable = false,
    } = {},
) {
    if (
        nullable
        && (
            value === null
            || value === undefined
        )
    ) {
        return null;
    }

    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        throw createSupportError(
            400,

            'The database identifier is invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_IDENTIFIER,
        );
    }

    if (
        typeof value !== 'string'
        && typeof value !== 'number'
        && typeof value !== 'bigint'
    ) {
        throw createSupportError(
            400,

            'The database identifier is invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_IDENTIFIER,
        );
    }

    const normalized =
        String(value).trim();

    if (!/^[0-9]{1,20}$/.test(normalized)) {
        throw createSupportError(
            400,

            'The database identifier is invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_IDENTIFIER,
        );
    }

    const integer = BigInt(normalized);

    if (
        integer <= 0n
        || integer > MAX_UNSIGNED_BIGINT
    ) {
        throw createSupportError(
            400,

            'The database identifier is invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_IDENTIFIER,
        );
    }

    return integer.toString();
}


function isNumericDatabaseIdentifier(value) {
    if (!/^[0-9]{1,20}$/.test(value)) {
        return false;
    }

    const integer = BigInt(value);

    return (
        integer > 0n
        && integer <= MAX_UNSIGNED_BIGINT
    );
}


function serializeDatabaseId(value) {
    try {
        return normalizeUnsignedDatabaseId(value);
    } catch {
        throw invalidRecord();
    }
}


/* =========================================================
   10. PAGINATION NORMALIZATION
========================================================= */

function parseBoundedInteger(
    value,
    fallback,
    minimum,
    maximum,
) {
    if (
        value === undefined
        || value === null
        || value === ''
    ) {
        return fallback;
    }

    if (
        typeof value !== 'number'
        && typeof value !== 'string'
    ) {
        throw createSupportError(
            400,

            'The pagination value is invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_PAGINATION,
        );
    }

    if (
        typeof value === 'string'
        && !/^[0-9]+$/.test(value)
    ) {
        throw createSupportError(
            400,

            'The pagination value is invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_PAGINATION,
        );
    }

    const normalized = Number(value);

    if (
        !Number.isSafeInteger(normalized)
        || normalized < minimum
        || normalized > maximum
    ) {
        throw createSupportError(
            400,

            'The pagination value is outside the supported range.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_PAGINATION,
        );
    }

    return normalized;
}


export function getSupportMaximumPageSize() {
    return Math.max(
        1,

        Math.min(
            supportConfig.maxPageSize,

            SUPPORT_REPOSITORY_LIMITS
                .MAX_PAGE_SIZE,
        ),
    );
}


export function getSupportDefaultPageSize() {
    return Math.min(
        supportConfig.defaultPageSize,

        getSupportMaximumPageSize(),
    );
}


export function normalizeSupportPagination(
    options = {},
) {
    if (!isPlainObject(options)) {
        throw createSupportError(
            400,

            'Support pagination options are invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_PAGINATION,
        );
    }

    const page = parseBoundedInteger(
        options.page,

        1,

        1,

        SUPPORT_REPOSITORY_LIMITS.MAX_PAGE,
    );

    const pageSize = parseBoundedInteger(
        options.pageSize,

        getSupportDefaultPageSize(),

        1,

        getSupportMaximumPageSize(),
    );

    return {
        page,

        pageSize,

        limit: pageSize,

        offset: (page - 1) * pageSize,
    };
}


export function createSupportPagination(
    page,
    pageSize,
    totalItems,
) {
    const total =
        normalizeDatabaseCount(totalItems);

    const totalPages =
        Math.ceil(total / pageSize);

    return {
        page,

        pageSize,

        totalItems: total,

        totalPages,

        hasPreviousPage:
            page > 1,

        hasNextPage:
            page < totalPages,
    };
}


/* =========================================================
   11. BOOLEAN FILTER NORMALIZATION
========================================================= */

function normalizeBooleanFilter(
    value,
    fallback = false,
) {
    if (
        value === undefined
        || value === null
        || value === ''
    ) {
        return fallback;
    }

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

    throw createSupportError(
        400,

        'A support filter is invalid.',

        SUPPORT_REPOSITORY_ERROR_CODES
            .INVALID_FILTERS,
    );
}


/* =========================================================
   12. SEARCH NORMALIZATION
========================================================= */

export function getSupportMaximumSearchLength() {
    return Math.min(
        supportConfig.searchMaxLength,

        SUPPORT_REPOSITORY_LIMITS
            .MAX_SEARCH_LENGTH,
    );
}


export function normalizeSupportSearch(value) {
    if (
        value === undefined
        || value === null
        || value === ''
    ) {
        return '';
    }

    if (typeof value !== 'string') {
        throw createSupportError(
            400,

            'The support search query is invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_SEARCH,
        );
    }

    if (/[\u0000-\u001f\u007f]/u.test(value)) {
        throw createSupportError(
            400,

            'The support search query contains invalid characters.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_SEARCH,
        );
    }

    const normalized =
        value.trim().replace(/\s+/gu, ' ');

    if (
        normalized.length
        > getSupportMaximumSearchLength()
    ) {
        throw createSupportError(
            400,

            'The support search query is too long.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_SEARCH,
        );
    }

    return normalized;
}


/* =========================================================
   13. SQL LIKE PATTERN ESCAPING

   Use an explicit escape character rather than
   depending on MySQL backslash escaping modes.
========================================================= */

function escapeLikePattern(value) {
    return value
        .replace(/!/gu, '!!')
        .replace(/%/gu, '!%')
        .replace(/_/gu, '!_');
}


function createContainsPattern(value) {
    return `%${escapeLikePattern(value)}%`;
}


/* =========================================================
   14. SORT NORMALIZATION
========================================================= */

export function normalizeSupportSort(value) {
    if (
        value === undefined
        || value === null
        || value === ''
    ) {
        return SUPPORT_SORT_OPTIONS.DEFAULT;
    }

    if (
        typeof value !== 'string'
        || !SUPPORTED_SORTS.has(value)
    ) {
        throw createSupportError(
            400,

            'The requested support sort is invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_SORT,
        );
    }

    return value;
}


/* =========================================================
   15. ARTICLE FILTER NORMALIZATION

   The frontend sends:
     search
     categoryId
     featured
     popular
     sort
     page
     pageSize

   query is supported as an internal alias.
========================================================= */

export function normalizeSupportArticleFilters(
    options = {},
) {
    if (!isPlainObject(options)) {
        throw createSupportError(
            400,

            'The support article filters are invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_FILTERS,
        );
    }

    if (
        hasOwn(options, 'search')
        && hasOwn(options, 'query')
        && options.search !== options.query
    ) {
        throw createSupportError(
            400,

            'Conflicting support search filters were supplied.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_SEARCH,
        );
    }

    const pagination =
        normalizeSupportPagination(options);

    const search =
        normalizeSupportSearch(
            options.search
            ?? options.query,
        );

    const categoryId =
        options.categoryId === undefined
            || options.categoryId === null
            || options.categoryId === ''
            ? null
            : normalizeSupportIdentifier(
                options.categoryId,
            );

    return {
        ...pagination,

        search,

        categoryId,

        featured:
            normalizeBooleanFilter(
                options.featured,
            ),

        popular:
            normalizeBooleanFilter(
                options.popular,
            ),

        sort:
            normalizeSupportSort(
                options.sort,
            ),
    };
}


/* =========================================================
   16. SAFE ARTICLE ACTION DESTINATIONS

   The frontend accepts internal action paths.

   This helper deliberately returns only safe
   root-relative destinations and never exposes
   arbitrary stored JSON action properties.
========================================================= */

function normalizeSupportActionPath(value) {
    if (typeof value !== 'string') {
        return null;
    }

    if (
        value.length >
        SUPPORT_REPOSITORY_LIMITS
            .MAX_ACTION_URL_LENGTH

        || /[\u0000-\u0020\u007f\\]/u.test(value)

        || /%(?![0-9a-f]{2})/iu.test(value)
    ) {
        return null;
    }

    if (
        !value.startsWith('/')
        || value.startsWith('//')
    ) {
        return null;
    }

    try {
        const decoded = decodeURIComponent(value);

        if (
            decoded.startsWith('//')

            || /[\u0000-\u001f\u007f\\]/u.test(
                decoded,
            )
        ) {
            return null;
        }

        const base =
            'https://sue.invalid';

        const url =
            new URL(value, base);

        if (
            url.origin !== base
            || url.pathname.startsWith('//')
        ) {
            return null;
        }

        const result =
            url.pathname
            + url.search
            + url.hash;

        if (
            result.length >
            SUPPORT_REPOSITORY_LIMITS
                .MAX_ACTION_URL_LENGTH
        ) {
            return null;
        }

        return result;
    } catch {
        return null;
    }
}


/* =========================================================
   17. ARTICLE ACTION DTO
========================================================= */

export function normalizeSupportArticleAction(value) {
    const action =
        parseDatabaseJson(value);

    if (!isPlainObject(action)) {
        return null;
    }

    const visibilityFields = [
        'enabled',

        'visible',

        'published',

        'isActive',

        'isPublished',

        'isVisible',

        'is_active',

        'is_published',

        'is_visible',
    ];

    for (const field of visibilityFields) {
        if (
            hasOwn(action, field)
            && !normalizeDatabaseBoolean(
                action[field],
            )
        ) {
            return null;
        }
    }

    const excludedFields = [
        'hidden',

        'isHidden',

        'isDraft',

        'isMock',

        'isPreview',

        'is_hidden',

        'is_draft',

        'is_mock',

        'is_preview',
    ];

    for (const field of excludedFields) {
        if (
            hasOwn(action, field)
            && ![
                false,
                0,
                '0',
                'false',
            ].includes(action[field])
        ) {
            return null;
        }
    }

    if (
        hasOwn(action, 'status')
        && ![
            'published',
            'active',
        ].includes(
            String(action.status)
                .trim()
                .toLowerCase(),
        )
    ) {
        return null;
    }

    const label =
        normalizeText(
            action.label
            ?? action.title,

            '',

            SUPPORT_REPOSITORY_LIMITS
                .MAX_ACTION_LABEL_LENGTH,
        );

    const href =
        normalizeSupportActionPath(
            action.href
            ?? action.path
            ?? action.url,
        );

    if (!label || !href) {
        return null;
    }

    return {
        label,

        href,

        path: href,

        enabled: true,

        visible: true,
    };
}


/* =========================================================
   18. CATEGORY DTO MAPPING
========================================================= */

export function mapSupportCategoryRow(row) {
    if (!row) {
        return null;
    }

    const id =
        serializeDatabaseId(row.id);

    const slug =
        normalizeText(
            row.slug,

            '',

            SUPPORT_REPOSITORY_LIMITS
                .MAX_IDENTIFIER_LENGTH,
        );

    const title =
        normalizeText(
            row.title,

            '',

            SUPPORT_REPOSITORY_LIMITS
                .MAX_CATEGORY_TITLE_LENGTH,
        );

    if (
        !title
        || !IDENTIFIER_PATTERN.test(slug)
        || !normalizeDatabaseBoolean(
            row.is_active,
        )
    ) {
        throw invalidRecord();
    }

    return {
        id,

        slug,

        title,

        name: title,

        description:
            normalizeText(
                row.description,

                '',

                SUPPORT_REPOSITORY_LIMITS
                    .MAX_CATEGORY_DESCRIPTION_LENGTH,
            ),

        icon:
            normalizeText(
                row.icon,

                'help',

                SUPPORT_REPOSITORY_LIMITS
                    .MAX_CATEGORY_ICON_LENGTH,
            ),

        articleCount:
            normalizeDatabaseCount(
                row.article_count ?? 0,
            ),

        featured:
            normalizeDatabaseBoolean(
                row.is_featured,
            ),

        sortOrder:
            normalizeDatabaseInteger(
                row.sort_order,
            ),

        enabled: true,

        visible: true,

        published: true,

        status: 'published',

        createdAt:
            normalizeDatabaseDate(
                row.created_at,
            ),

        updatedAt:
            normalizeDatabaseDate(
                row.updated_at,
            ),

        isMock: false,

        isPreview: false,
    };
}


/* =========================================================
   19. ARTICLE DTO MAPPING
========================================================= */

export function mapSupportArticleRow(row) {
    if (!row) {
        return null;
    }

    const id =
        serializeDatabaseId(row.id);

    const categoryId =
        serializeDatabaseId(row.category_id);

    const slug =
        normalizeText(
            row.slug,

            '',

            SUPPORT_REPOSITORY_LIMITS
                .MAX_IDENTIFIER_LENGTH,
        );

    const title =
        normalizeText(
            row.title,

            '',

            SUPPORT_REPOSITORY_LIMITS
                .MAX_ARTICLE_TITLE_LENGTH,
        );

    const answer =
        normalizeText(
            row.answer,

            '',

            SUPPORT_REPOSITORY_LIMITS
                .MAX_ARTICLE_ANSWER_LENGTH,
        );

    const paragraphs =
        normalizeStringArray(
            row.paragraphs,

            SUPPORT_REPOSITORY_LIMITS
                .MAX_PARAGRAPHS,

            SUPPORT_REPOSITORY_LIMITS
                .MAX_PARAGRAPH_LENGTH,
        );

    const publishedAt =
        normalizeDatabaseDate(
            row.published_at,
        );

    if (
        !title

        || !IDENTIFIER_PATTERN.test(slug)

        || (!answer && !paragraphs.length)

        || row.status !==
        SUPPORT_ARTICLE_STATUSES.PUBLISHED

        || !publishedAt

        || !normalizeDatabaseBoolean(
            row.category_is_active,
        )
    ) {
        throw invalidRecord();
    }

    const fallbackExcerpt =
        (
            answer
            || paragraphs.join(' ')
        ).slice(0, 250);

    return {
        id,

        slug,

        categoryId,

        categoryTitle:
            normalizeText(
                row.category_title,

                '',

                SUPPORT_REPOSITORY_LIMITS
                    .MAX_CATEGORY_TITLE_LENGTH,
            ),

        title,

        question:
            normalizeText(
                row.question,

                title,

                SUPPORT_REPOSITORY_LIMITS
                    .MAX_ARTICLE_QUESTION_LENGTH,
            ),

        answer,

        paragraphs,

        excerpt:
            normalizeText(
                row.excerpt,

                fallbackExcerpt,

                SUPPORT_REPOSITORY_LIMITS
                    .MAX_ARTICLE_EXCERPT_LENGTH,
            ),

        keywords:
            normalizeStringArray(
                row.keywords,

                SUPPORT_REPOSITORY_LIMITS
                    .MAX_KEYWORDS,

                SUPPORT_REPOSITORY_LIMITS
                    .MAX_KEYWORD_LENGTH,
            ),

        tags:
            normalizeStringArray(
                row.tags,

                SUPPORT_REPOSITORY_LIMITS
                    .MAX_TAGS,

                SUPPORT_REPOSITORY_LIMITS
                    .MAX_TAG_LENGTH,
            ),

        action:
            normalizeSupportArticleAction(
                row.action,
            ),

        featured:
            normalizeDatabaseBoolean(
                row.is_featured,
            ),

        popular:
            normalizeDatabaseBoolean(
                row.is_popular,
            ),

        sortOrder:
            normalizeDatabaseInteger(
                row.sort_order,
            ),

        viewCount:
            normalizeNonNegativeInteger(
                row.view_count,
            ),

        enabled: true,

        visible: true,

        published: true,

        status: 'published',

        createdAt:
            normalizeDatabaseDate(
                row.created_at,
            ),

        updatedAt:
            normalizeDatabaseDate(
                row.updated_at,
            ),

        publishedAt,

        isMock: false,

        isPreview: false,
    };
}


/* =========================================================
   20. PUBLICATION SQL CONDITIONS

   All public knowledge base article queries
   must enforce these conditions.
========================================================= */

const PUBLIC_ARTICLE_CONDITIONS = `
    c.is_active = TRUE

    AND a.status = 'published'

    AND a.published_at IS NOT NULL

    AND a.published_at <= CURRENT_TIMESTAMP
`;


const PUBLIC_ARTICLE_COUNT_CONDITIONS = `
    counted_article.status = 'published'

    AND counted_article.published_at IS NOT NULL

    AND counted_article.published_at
        <= CURRENT_TIMESTAMP
`;


/* =========================================================
   21. CATEGORY SELECT SQL
========================================================= */

const CATEGORY_SELECT_SQL = `
    SELECT
        c.id,

        c.slug,

        c.title,

        c.description,

        c.icon,

        c.is_active,

        c.is_featured,

        c.sort_order,

        c.created_at,

        c.updated_at,

        (
            SELECT COUNT(*)

            FROM support_articles
                AS counted_article

            WHERE
                counted_article.category_id = c.id

                AND ${PUBLIC_ARTICLE_COUNT_CONDITIONS}
        ) AS article_count

    FROM support_categories AS c
`;


/* =========================================================
   22. ARTICLE SELECT SQL

   Explicit columns only.

   Never use SELECT * for public Support DTOs.
========================================================= */

const ARTICLE_COLUMNS_SQL = `
    a.id,

    a.category_id,

    a.slug,

    a.title,

    a.question,

    a.excerpt,

    a.answer,

    a.paragraphs,

    a.keywords,

    a.tags,

    a.action,

    a.is_featured,

    a.is_popular,

    a.sort_order,

    a.view_count,

    a.status,

    a.published_at,

    a.created_at,

    a.updated_at,

    c.title AS category_title,

    c.slug AS category_slug,

    c.is_active AS category_is_active
`;


const ARTICLE_FROM_SQL = `
    FROM support_articles AS a

    INNER JOIN support_categories AS c
        ON c.id = a.category_id
`;


/* =========================================================
   23. CATEGORY LISTING
========================================================= */

export async function listSupportCategories() {
    assertKnowledgeBaseEnabled();

    const rows = await queryMany(
        `
            ${CATEGORY_SELECT_SQL}

            WHERE c.is_active = TRUE

            ORDER BY
                c.sort_order ASC,

                c.id ASC
        `,
    );

    return rows.map(
        mapSupportCategoryRow,
    );
}


/* =========================================================
   24. FEATURED CATEGORY LISTING
========================================================= */

export async function listFeaturedSupportCategories(
    limit = 6,
) {
    assertKnowledgeBaseEnabled();

    const normalizedLimit =
        parseBoundedInteger(
            limit,

            6,

            1,

            30,
        );

    const rows = await queryMany(
        `
            ${CATEGORY_SELECT_SQL}

            WHERE
                c.is_active = TRUE

                AND c.is_featured = TRUE

            ORDER BY
                c.sort_order ASC,

                c.id ASC

            LIMIT ?
        `,

        [normalizedLimit],
    );

    return rows.map(
        mapSupportCategoryRow,
    );
}


/* =========================================================
   25. CATEGORY LOOKUP BY DATABASE ID
========================================================= */

export async function findSupportCategoryById(value) {
    assertKnowledgeBaseEnabled();

    const id =
        normalizeUnsignedDatabaseId(value);

    const row = await queryOne(
        `
            ${CATEGORY_SELECT_SQL}

            WHERE
                c.id = ?

                AND c.is_active = TRUE

            LIMIT 1
        `,

        [id],
    );

    return mapSupportCategoryRow(row);
}


/* =========================================================
   26. CATEGORY LOOKUP BY SLUG
========================================================= */

export async function findSupportCategoryBySlug(value) {
    assertKnowledgeBaseEnabled();

    const slug =
        normalizeSupportIdentifier(value);

    const row = await queryOne(
        `
            ${CATEGORY_SELECT_SQL}

            WHERE
                c.slug = ?

                AND c.is_active = TRUE

            LIMIT 1
        `,

        [slug],
    );

    return mapSupportCategoryRow(row);
}


/* =========================================================
   27. CATEGORY LOOKUP BY PUBLIC IDENTIFIER

   Numeric identifiers use ID lookup first.

   Slug lookup remains available as a fallback.
========================================================= */

export async function findSupportCategory(value) {
    assertKnowledgeBaseEnabled();

    const identifier =
        normalizeSupportIdentifier(value);

    if (
        isNumericDatabaseIdentifier(identifier)
    ) {
        const category =
            await findSupportCategoryById(
                identifier,
            );

        if (category) {
            return category;
        }
    }

    return findSupportCategoryBySlug(
        identifier,
    );
}


/* =========================================================
   28. REQUIRED CATEGORY LOOKUP
========================================================= */

export async function requireSupportCategory(value) {
    const category =
        await findSupportCategory(value);

    if (!category) {
        throw createSupportError(
            404,

            'The support category was not found.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .CATEGORY_NOT_FOUND,
        );
    }

    return category;
}


/* =========================================================
   29. FULLTEXT SEARCH EXPRESSION

   Matches the exact FULLTEXT index introduced in:

   015_support_knowledge_base.sql
========================================================= */

const ARTICLE_FULLTEXT_EXPRESSION = `
    MATCH(
        a.title,

        a.question,

        a.excerpt,

        a.answer
    )
    AGAINST (
        ? IN NATURAL LANGUAGE MODE
    )
`;


/* =========================================================
   30. COMPLEMENTARY ARTICLE SEARCH

   FULLTEXT does not directly index JSON fields.

   Complement it with:
     title substring matching
     question substring matching
     excerpt substring matching
     answer substring matching
     JSON paragraph matching
     JSON keyword matching
     JSON tag matching
========================================================= */

function buildArticleSearch(search) {
    if (!search) {
        return {
            scoreSql:
                '0 AS relevance',

            scoreParameters:
                [],

            conditionSql:
                '',

            conditionParameters:
                [],
        };
    }

    const pattern =
        createContainsPattern(search);

    const scoreSql = `
        (
            COALESCE(
                ${ARTICLE_FULLTEXT_EXPRESSION},
                0
            )

            + CASE
                WHEN a.title LIKE ?
                    ESCAPE '!'
                THEN 8
                ELSE 0
            END

            + CASE
                WHEN a.question LIKE ?
                    ESCAPE '!'
                THEN 5
                ELSE 0
            END

            + CASE
                WHEN JSON_SEARCH(
                    a.keywords,
                    'one',
                    ?,
                    '!'
                ) IS NOT NULL
                THEN 4
                ELSE 0
            END

            + CASE
                WHEN JSON_SEARCH(
                    a.tags,
                    'one',
                    ?,
                    '!'
                ) IS NOT NULL
                THEN 3
                ELSE 0
            END

            + CASE
                WHEN a.excerpt LIKE ?
                    ESCAPE '!'
                THEN 2
                ELSE 0
            END

            + CASE
                WHEN a.answer LIKE ?
                    ESCAPE '!'
                THEN 1
                ELSE 0
            END

            + CASE
                WHEN JSON_SEARCH(
                    a.paragraphs,
                    'one',
                    ?,
                    '!'
                ) IS NOT NULL
                THEN 1
                ELSE 0
            END
        ) AS relevance
    `;

    const conditionSql = `
        (
            ${ARTICLE_FULLTEXT_EXPRESSION} > 0

            OR a.title LIKE ?
                ESCAPE '!'

            OR a.question LIKE ?
                ESCAPE '!'

            OR a.excerpt LIKE ?
                ESCAPE '!'

            OR a.answer LIKE ?
                ESCAPE '!'

            OR JSON_SEARCH(
                a.paragraphs,
                'one',
                ?,
                '!'
            ) IS NOT NULL

            OR JSON_SEARCH(
                a.keywords,
                'one',
                ?,
                '!'
            ) IS NOT NULL

            OR JSON_SEARCH(
                a.tags,
                'one',
                ?,
                '!'
            ) IS NOT NULL
        )
    `;

    return {
        scoreSql,

        scoreParameters: [
            search,

            pattern,

            pattern,

            pattern,

            pattern,

            pattern,

            pattern,

            pattern,
        ],

        conditionSql,

        conditionParameters: [
            search,

            pattern,

            pattern,

            pattern,

            pattern,

            pattern,

            pattern,

            pattern,
        ],
    };
}


/* =========================================================
   31. CATEGORY FILTER RESOLUTION

   Resolve public identifiers before constructing
   article queries.

   Unknown categories produce empty collections
   rather than exposing unrelated articles.
========================================================= */

async function resolveArticleCategoryFilter(
    categoryIdentifier,
) {
    if (!categoryIdentifier) {
        return {
            requested: false,

            found: true,

            categoryId: null,
        };
    }

    const category =
        await findSupportCategory(
            categoryIdentifier,
        );

    return {
        requested: true,

        found: Boolean(category),

        categoryId:
            category?.id ?? null,
    };
}


/* =========================================================
   32. ARTICLE WHERE CLAUSE BUILDER
========================================================= */

function buildArticleWhere(
    filters,
    categoryFilter,
    searchDefinition,
) {
    const conditions = [
        PUBLIC_ARTICLE_CONDITIONS,
    ];

    const parameters = [];

    if (categoryFilter.requested) {
        if (!categoryFilter.found) {
            conditions.push('1 = 0');
        } else {
            conditions.push(
                'a.category_id = ?',
            );

            parameters.push(
                categoryFilter.categoryId,
            );
        }
    }

    if (filters.featured) {
        conditions.push(
            'a.is_featured = TRUE',
        );
    }

    if (filters.popular) {
        conditions.push(
            'a.is_popular = TRUE',
        );
    }

    if (searchDefinition.conditionSql) {
        conditions.push(
            searchDefinition.conditionSql,
        );

        parameters.push(
            ...searchDefinition
                .conditionParameters,
        );
    }

    return {
        sql:
            conditions.join('\n AND '),

        parameters,
    };
}


/* =========================================================
   33. ARTICLE ORDER BY BUILDER

   Only predefined SQL expressions are returned.

   Request values are never interpolated directly
   into ORDER BY clauses.
========================================================= */

function buildArticleOrderBy(
    sort,
    hasSearch = false,
) {
    switch (sort) {
        case SUPPORT_SORT_OPTIONS.RELEVANCE:
            if (hasSearch) {
                return `
                    relevance DESC,

                    a.sort_order ASC,

                    a.id ASC
                `;
            }

            return `
                a.sort_order ASC,

                a.id ASC
            `;

        case SUPPORT_SORT_OPTIONS.NEWEST:
            return `
                a.published_at DESC,

                a.id DESC
            `;

        case SUPPORT_SORT_OPTIONS.OLDEST:
            return `
                a.published_at ASC,

                a.id ASC
            `;

        case SUPPORT_SORT_OPTIONS.TITLE_ASC:
            return `
                a.title ASC,

                a.id ASC
            `;

        case SUPPORT_SORT_OPTIONS.TITLE_DESC:
            return `
                a.title DESC,

                a.id DESC
            `;

        case SUPPORT_SORT_OPTIONS.DEFAULT:
        default:
            return `
                a.sort_order ASC,

                a.id ASC
            `;
    }
}


/* =========================================================
   34. ARTICLE QUERY PREPARATION
========================================================= */

async function prepareArticleQuery(
    options = {},
) {
    const filters =
        normalizeSupportArticleFilters(
            options,
        );

    const categoryFilter =
        await resolveArticleCategoryFilter(
            filters.categoryId,
        );

    const searchDefinition =
        buildArticleSearch(
            filters.search,
        );

    const where =
        buildArticleWhere(
            filters,

            categoryFilter,

            searchDefinition,
        );

    const orderBy =
        buildArticleOrderBy(
            filters.sort,

            Boolean(filters.search),
        );

    return {
        filters,

        categoryFilter,

        searchDefinition,

        where,

        orderBy,
    };
}


/* =========================================================
   35. COUNT PUBLISHED SUPPORT ARTICLES
========================================================= */

export async function countSupportArticles(
    options = {},
) {
    assertKnowledgeBaseEnabled();

    const prepared =
        await prepareArticleQuery(options);

    if (
        prepared.categoryFilter.requested
        && !prepared.categoryFilter.found
    ) {
        return 0;
    }

    const total = await queryScalar(
        `
            SELECT COUNT(*)

            ${ARTICLE_FROM_SQL}

            WHERE
                ${prepared.where.sql}
        `,

        prepared.where.parameters,
    );

    return normalizeDatabaseCount(total);
}


/* =========================================================
   36. EMPTY ARTICLE COLLECTION
========================================================= */

function createEmptyArticleCollection(filters) {
    return {
        items: [],

        pagination:
            createSupportPagination(
                filters.page,

                filters.pageSize,

                0,
            ),

        isMock: false,

        isPreview: false,
    };
}


/* =========================================================
   37. LIST PUBLISHED SUPPORT ARTICLES

   Count and collection queries execute within a
   REPEATABLE READ transaction for a consistent
   database snapshot.
========================================================= */

export async function listSupportArticles(
    options = {},
) {
    assertKnowledgeBaseEnabled();

    const prepared =
        await prepareArticleQuery(options);

    const {
        filters,

        categoryFilter,

        searchDefinition,

        where,

        orderBy,
    } = prepared;

    if (
        categoryFilter.requested
        && !categoryFilter.found
    ) {
        return createEmptyArticleCollection(
            filters,
        );
    }

    return withTransaction(
        async (transaction) => {
            const rawTotal =
                await transaction.queryScalar(
                    `
                        SELECT COUNT(*)

                        ${ARTICLE_FROM_SQL}

                        WHERE
                            ${where.sql}
                    `,

                    where.parameters,
                );

            const totalItems =
                normalizeDatabaseCount(
                    rawTotal,
                );

            if (
                totalItems === 0
                || filters.offset >= totalItems
            ) {
                return {
                    items: [],

                    pagination:
                        createSupportPagination(
                            filters.page,

                            filters.pageSize,

                            totalItems,
                        ),

                    isMock: false,

                    isPreview: false,
                };
            }

            const rows =
                await transaction.queryMany(
                    `
                        SELECT
                            ${ARTICLE_COLUMNS_SQL},

                            ${searchDefinition.scoreSql}

                        ${ARTICLE_FROM_SQL}

                        WHERE
                            ${where.sql}

                        ORDER BY
                            ${orderBy}

                        LIMIT ?

                        OFFSET ?
                    `,

                    [
                        ...searchDefinition
                            .scoreParameters,

                        ...where.parameters,

                        filters.limit,

                        filters.offset,
                    ],
                );

            return {
                items:
                    rows.map(
                        mapSupportArticleRow,
                    ),

                pagination:
                    createSupportPagination(
                        filters.page,

                        filters.pageSize,

                        totalItems,
                    ),

                isMock: false,

                isPreview: false,
            };
        },

        {
            isolationLevel:
                'REPEATABLE READ',
        },
    );
}


/* =========================================================
   38. SEARCH SUPPORT ARTICLES
========================================================= */

export async function searchSupportArticles(
    options = {},
) {
    assertKnowledgeBaseEnabled();

    if (typeof options === 'string') {
        options = {
            search: options,
        };
    }

    if (!isPlainObject(options)) {
        throw createSupportError(
            400,

            'The support search options are invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_SEARCH,
        );
    }

    const search =
        normalizeSupportSearch(
            options.search
            ?? options.query,
        );

    if (!search) {
        const filters =
            normalizeSupportArticleFilters(
                options,
            );

        return createEmptyArticleCollection(
            filters,
        );
    }

    return listSupportArticles({
        ...options,

        search,

        ...(hasOwn(options, 'query')
            ? {
                query: search,
            }
            : {}),

        sort:
            options.sort
            ?? SUPPORT_SORT_OPTIONS.RELEVANCE,
    });
}


/* =========================================================
   39. ARTICLE LOOKUP BY DATABASE ID
========================================================= */

export async function findSupportArticleById(value) {
    assertKnowledgeBaseEnabled();

    const id =
        normalizeUnsignedDatabaseId(value);

    const row = await queryOne(
        `
            SELECT
                ${ARTICLE_COLUMNS_SQL}

            ${ARTICLE_FROM_SQL}

            WHERE
                ${PUBLIC_ARTICLE_CONDITIONS}

                AND a.id = ?

            LIMIT 1
        `,

        [id],
    );

    return mapSupportArticleRow(row);
}


/* =========================================================
   40. ARTICLE LOOKUP BY SLUG
========================================================= */

export async function findSupportArticleBySlug(value) {
    assertKnowledgeBaseEnabled();

    const slug =
        normalizeSupportIdentifier(value);

    const row = await queryOne(
        `
            SELECT
                ${ARTICLE_COLUMNS_SQL}

            ${ARTICLE_FROM_SQL}

            WHERE
                ${PUBLIC_ARTICLE_CONDITIONS}

                AND a.slug = ?

            LIMIT 1
        `,

        [slug],
    );

    return mapSupportArticleRow(row);
}


/* =========================================================
   41. ARTICLE LOOKUP BY PUBLIC IDENTIFIER
========================================================= */

export async function findSupportArticle(value) {
    assertKnowledgeBaseEnabled();

    const identifier =
        normalizeSupportIdentifier(value);

    if (
        isNumericDatabaseIdentifier(identifier)
    ) {
        const article =
            await findSupportArticleById(
                identifier,
            );

        if (article) {
            return article;
        }
    }

    return findSupportArticleBySlug(
        identifier,
    );
}


/* =========================================================
   42. REQUIRED ARTICLE LOOKUP
========================================================= */

export async function requireSupportArticle(value) {
    const article =
        await findSupportArticle(value);

    if (!article) {
        throw createSupportError(
            404,

            'The support article was not found.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .ARTICLE_NOT_FOUND,
        );
    }

    return article;
}


/* =========================================================
   43. FEATURED SUPPORT ARTICLES
========================================================= */

export async function listFeaturedSupportArticles(
    limit =
    SUPPORT_REPOSITORY_LIMITS
        .DEFAULT_FEATURED_LIMIT,
) {
    assertKnowledgeBaseEnabled();

    const normalizedLimit =
        parseBoundedInteger(
            limit,

            SUPPORT_REPOSITORY_LIMITS
                .DEFAULT_FEATURED_LIMIT,

            1,

            SUPPORT_REPOSITORY_LIMITS
                .MAX_FEATURED_LIMIT,
        );

    const rows = await queryMany(
        `
            SELECT
                ${ARTICLE_COLUMNS_SQL}

            ${ARTICLE_FROM_SQL}

            WHERE
                ${PUBLIC_ARTICLE_CONDITIONS}

                AND a.is_featured = TRUE

            ORDER BY
                a.sort_order ASC,

                a.id ASC

            LIMIT ?
        `,

        [normalizedLimit],
    );

    return rows.map(
        mapSupportArticleRow,
    );
}


/* =========================================================
   44. POPULAR SUPPORT ARTICLES

   Popularity is explicitly controlled through
   is_popular rather than inferred from view_count.
========================================================= */

export async function listPopularSupportArticles(
    limit = 6,
) {
    assertKnowledgeBaseEnabled();

    const normalizedLimit =
        parseBoundedInteger(
            limit,

            6,

            1,

            30,
        );

    const rows = await queryMany(
        `
            SELECT
                ${ARTICLE_COLUMNS_SQL}

            ${ARTICLE_FROM_SQL}

            WHERE
                ${PUBLIC_ARTICLE_CONDITIONS}

                AND a.is_popular = TRUE

            ORDER BY
                a.sort_order ASC,

                a.id ASC

            LIMIT ?
        `,

        [normalizedLimit],
    );

    return rows.map(
        mapSupportArticleRow,
    );
}


/* =========================================================
   45. RELATED SUPPORT ARTICLES

   Related articles must:
     belong to the same category
     be published
     belong to an active category
     exclude the current article
========================================================= */

export async function listRelatedSupportArticles(
    articleIdentifier,

    limit =
    SUPPORT_REPOSITORY_LIMITS
        .DEFAULT_RELATED_LIMIT,
) {
    assertKnowledgeBaseEnabled();

    const normalizedLimit =
        parseBoundedInteger(
            limit,

            SUPPORT_REPOSITORY_LIMITS
                .DEFAULT_RELATED_LIMIT,

            1,

            SUPPORT_REPOSITORY_LIMITS
                .MAX_RELATED_LIMIT,
        );

    const article =
        await requireSupportArticle(
            articleIdentifier,
        );

    const rows = await queryMany(
        `
            SELECT
                ${ARTICLE_COLUMNS_SQL}

            ${ARTICLE_FROM_SQL}

            WHERE
                ${PUBLIC_ARTICLE_CONDITIONS}

                AND a.category_id = ?

                AND a.id <> ?

                AND EXISTS (
                    SELECT 1

                    FROM support_articles
                        AS current_article

                    WHERE
                        current_article.id = ?

                        AND current_article.category_id
                            = a.category_id

                        AND current_article.status
                            = 'published'

                        AND current_article.published_at
                            <= CURRENT_TIMESTAMP
                )

            ORDER BY
                a.sort_order ASC,

                a.id ASC

            LIMIT ?
        `,

        [
            article.categoryId,

            article.id,

            article.id,

            normalizedLimit,
        ],
    );

    return rows.map(
        mapSupportArticleRow,
    );
}


/* =========================================================
   46. ARTICLES BY CATEGORY
========================================================= */

export async function listSupportArticlesByCategory(
    categoryIdentifier,

    options = {},
) {
    assertKnowledgeBaseEnabled();

    if (!isPlainObject(options)) {
        throw createSupportError(
            400,

            'The support article filters are invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_FILTERS,
        );
    }

    const category =
        await requireSupportCategory(
            categoryIdentifier,
        );

    return listSupportArticles({
        ...options,

        categoryId:
            category.id,
    });
}


/* =========================================================
   47. ARTICLE VIEW COUNT

   Explicit internal mutation.

   Ordinary article reads do not automatically
   increment view counts.

   The future service layer must control when
   this operation is permitted.
========================================================= */

export async function incrementSupportArticleViewCount(
    articleIdentifier,
) {
    assertKnowledgeBaseEnabled();

    const article =
        await requireSupportArticle(
            articleIdentifier,
        );

    const result =
        await executeMutation(
            `
                UPDATE support_articles AS a

                INNER JOIN support_categories AS c
                    ON c.id = a.category_id

                SET
                    a.view_count =
                        a.view_count + 1

                WHERE
                    a.id = ?

                    AND ${PUBLIC_ARTICLE_CONDITIONS}

                    AND a.view_count
                        < 18446744073709551615
            `,

            [article.id],
        );

    return {
        articleId:
            article.id,

        updated:
            result.affectedRows === 1,
    };
}


/* =========================================================
   48. FAQ CATEGORY IDENTIFIERS

   The existing faqs table stores category names
   rather than category IDs.

   Generate deterministic public identifiers from
   the stored category name.

   No additional database columns are assumed.
========================================================= */

export function createFAQCategoryIdentifier(
    categoryName,
) {
    const normalized =
        normalizeText(
            categoryName,

            '',

            150,
        );

    if (!normalized) {
        throw invalidRecord();
    }

    const hash =
        createHash('sha256')
            .update(
                normalized
                    .normalize('NFC')
                    .toLowerCase(),

                'utf8',
            )
            .digest('hex');

    return `faq-${hash}`;
}


/* =========================================================
   49. FAQ CATEGORY DTO MAPPING
========================================================= */

export function mapFAQCategoryRow(row) {
    if (!row) {
        return null;
    }

    const title =
        normalizeText(
            row.category,

            '',

            150,
        );

    if (!title) {
        throw invalidRecord();
    }

    const id =
        createFAQCategoryIdentifier(
            title,
        );

    return {
        id,

        slug: id,

        title,

        name: title,

        description: '',

        icon: 'help',

        articleCount:
            normalizeDatabaseCount(
                row.article_count ?? 0,
            ),

        featured: false,

        sortOrder:
            normalizeDatabaseInteger(
                row.sort_order,
            ),

        enabled: true,

        visible: true,

        published: true,

        status: 'published',

        createdAt:
            normalizeDatabaseDate(
                row.created_at,
            ),

        updatedAt:
            normalizeDatabaseDate(
                row.updated_at,
            ),

        isMock: false,

        isPreview: false,
    };
}


/* =========================================================
   50. FAQ QUESTION DTO MAPPING

   The frontend passes FAQ questions through
   normalizeSupportArticle().

   Therefore FAQ responses must include the
   compatible article fields even though the
   underlying database table is different.
========================================================= */

export function mapFAQQuestionRow(
    row,

    categoryName = null,
) {
    if (!row) {
        return null;
    }

    const id =
        serializeDatabaseId(row.id);

    const categoryTitle =
        normalizeText(
            categoryName
            ?? row.category,

            '',

            150,
        );

    const question =
        normalizeText(
            row.question,

            '',

            SUPPORT_REPOSITORY_LIMITS
                .MAX_ARTICLE_QUESTION_LENGTH,
        );

    const title =
        question.slice(
            0,

            SUPPORT_REPOSITORY_LIMITS
                .MAX_ARTICLE_TITLE_LENGTH,
        );

    const answer =
        normalizeText(
            row.answer,

            '',

            SUPPORT_REPOSITORY_LIMITS
                .MAX_ARTICLE_ANSWER_LENGTH,
        );

    if (
        !categoryTitle

        || !question

        || !answer

        || !normalizeDatabaseBoolean(
            row.is_published,
        )
    ) {
        throw invalidRecord();
    }

    return {
        id,

        slug:
            `faq-${id}`,

        categoryId:
            createFAQCategoryIdentifier(
                categoryTitle,
            ),

        categoryTitle,

        title,

        question,

        answer,

        paragraphs: [],

        excerpt:
            answer.slice(0, 250),

        keywords: [],

        tags: [],

        action: null,

        featured: false,

        popular: false,

        viewCount: 0,

        sortOrder:
            normalizeDatabaseInteger(
                row.sort_order,
            ),

        enabled: true,

        visible: true,

        published: true,

        status: 'published',

        createdAt:
            normalizeDatabaseDate(
                row.created_at,
            ),

        updatedAt:
            normalizeDatabaseDate(
                row.updated_at,
            ),

        publishedAt: null,

        isMock: false,

        isPreview: false,
    };
}


/* =========================================================
   51. FAQ SELECT SQL
========================================================= */

const FAQ_COLUMNS_SQL = `
    f.id,

    f.category,

    f.question,

    f.answer,

    f.sort_order,

    f.is_published,

    f.created_at,

    f.updated_at
`;


/* =========================================================
   52. LIST PUBLISHED FAQ CATEGORY ROWS

   MIN(category COLLATE utf8mb4_bin) establishes
   a deterministic representative category name
   for case-insensitive database groups.
========================================================= */

async function listFAQCategoryRows(
    database = { queryMany },
) {
    return database.queryMany(
        `
            SELECT
                MIN(
                    f.category
                    COLLATE utf8mb4_bin
                ) AS category,

                COUNT(*) AS article_count,

                MIN(f.sort_order) AS sort_order,

                MIN(f.created_at) AS created_at,

                MAX(f.updated_at) AS updated_at

            FROM faqs AS f

            WHERE
                f.is_published = TRUE

                AND CHAR_LENGTH(
                    TRIM(f.category)
                ) > 0

            GROUP BY
                f.category

            ORDER BY
                sort_order ASC,

                category ASC
        `,
    );
}


/* =========================================================
   53. LIST PUBLISHED FAQ CATEGORIES
========================================================= */

export async function listFAQCategories() {
    assertFAQEnabled();

    const rows =
        await listFAQCategoryRows();

    return rows.map(
        mapFAQCategoryRow,
    );
}


/* =========================================================
   54. FAQ CATEGORY LOOKUP
========================================================= */

export async function findFAQCategory(value) {
    assertFAQEnabled();

    const identifier =
        normalizeSupportIdentifier(value);

    const categories =
        await listFAQCategories();

    return categories.find(
        (category) =>
            category.id === identifier

            || category.slug === identifier,
    ) ?? null;
}


/* =========================================================
   55. FAQ CATEGORY FILTER RESOLUTION
========================================================= */

function resolveFAQCategoryFromRows(
    categoryIdentifier,

    categoryRows,
) {
    if (!categoryIdentifier) {
        return {
            requested: false,

            found: true,

            categoryName: null,
        };
    }

    const row =
        categoryRows.find(
            (categoryRow) =>
                createFAQCategoryIdentifier(
                    categoryRow.category,
                ) === categoryIdentifier,
        );

    return {
        requested: true,

        found: Boolean(row),

        categoryName:
            row?.category ?? null,
    };
}


/* =========================================================
   56. FAQ WHERE CLAUSE BUILDER

   The existing FAQ schema has no featured or
   popular columns.

   Requests requiring either flag return no
   matches instead of inventing those attributes.
========================================================= */

function buildFAQWhere(
    filters,

    categoryFilter,
) {
    const conditions = [
        'f.is_published = TRUE',
    ];

    const parameters = [];

    if (
        filters.featured
        || filters.popular
    ) {
        conditions.push('1 = 0');
    }

    if (categoryFilter.requested) {
        if (!categoryFilter.found) {
            conditions.push('1 = 0');
        } else {
            conditions.push(
                'f.category = ?',
            );

            parameters.push(
                categoryFilter.categoryName,
            );
        }
    }

    if (filters.search) {
        const pattern =
            createContainsPattern(
                filters.search,
            );

        conditions.push(`
            (
                f.question LIKE ?
                    ESCAPE '!'

                OR f.answer LIKE ?
                    ESCAPE '!'

                OR f.category LIKE ?
                    ESCAPE '!'
            )
        `);

        parameters.push(
            pattern,

            pattern,

            pattern,
        );
    }

    return {
        sql:
            conditions.join('\n AND '),

        parameters,
    };
}


/* =========================================================
   57. FAQ SEARCH RELEVANCE

   The existing faqs table has no FULLTEXT index.

   Use bounded substring matching and explicit
   relevance weights without inventing an index.
========================================================= */

function buildFAQRelevance(search) {
    if (!search) {
        return {
            sql:
                '0 AS relevance',

            parameters: [],
        };
    }

    const pattern =
        createContainsPattern(search);

    return {
        sql: `
            (
                CASE
                    WHEN f.question LIKE ?
                        ESCAPE '!'
                    THEN 5
                    ELSE 0
                END

                + CASE
                    WHEN f.category LIKE ?
                        ESCAPE '!'
                    THEN 2
                    ELSE 0
                END

                + CASE
                    WHEN f.answer LIKE ?
                        ESCAPE '!'
                    THEN 1
                    ELSE 0
                END
            ) AS relevance
        `,

        parameters: [
            pattern,

            pattern,

            pattern,
        ],
    };
}


/* =========================================================
   58. FAQ ORDER BY BUILDER
========================================================= */

function buildFAQOrderBy(
    sort,

    hasSearch,
) {
    switch (sort) {
        case SUPPORT_SORT_OPTIONS.RELEVANCE:
            if (hasSearch) {
                return `
                    relevance DESC,

                    f.sort_order ASC,

                    f.id ASC
                `;
            }

            return `
                f.sort_order ASC,

                f.id ASC
            `;

        case SUPPORT_SORT_OPTIONS.NEWEST:
            return `
                f.created_at DESC,

                f.id DESC
            `;

        case SUPPORT_SORT_OPTIONS.OLDEST:
            return `
                f.created_at ASC,

                f.id ASC
            `;

        case SUPPORT_SORT_OPTIONS.TITLE_ASC:
            return `
                f.question ASC,

                f.id ASC
            `;

        case SUPPORT_SORT_OPTIONS.TITLE_DESC:
            return `
                f.question DESC,

                f.id DESC
            `;

        case SUPPORT_SORT_OPTIONS.DEFAULT:
        default:
            return `
                f.sort_order ASC,

                f.id ASC
            `;
    }
}


/* =========================================================
   59. LIST PUBLISHED FAQ QUESTIONS
========================================================= */

export async function listFAQQuestions(
    options = {},
) {
    assertFAQEnabled();

    const filters =
        normalizeSupportArticleFilters(
            options,
        );

    return withTransaction(
        async (transaction) => {
            const categoryRows =
                await listFAQCategoryRows(
                    transaction,
                );

            const categoryFilter =
                resolveFAQCategoryFromRows(
                    filters.categoryId,

                    categoryRows,
                );

            const where =
                buildFAQWhere(
                    filters,

                    categoryFilter,
                );

            const relevance =
                buildFAQRelevance(
                    filters.search,
                );

            const orderBy =
                buildFAQOrderBy(
                    filters.sort,

                    Boolean(filters.search),
                );

            const total =
                await transaction.queryScalar(
                    `
                        SELECT COUNT(*)

                        FROM faqs AS f

                        WHERE
                            ${where.sql}
                    `,

                    where.parameters,
                );

            const totalItems =
                normalizeDatabaseCount(total);

            const pagination =
                createSupportPagination(
                    filters.page,

                    filters.pageSize,

                    totalItems,
                );

            if (
                totalItems === 0

                || filters.offset >= totalItems
            ) {
                return {
                    items: [],

                    pagination,

                    isMock: false,

                    isPreview: false,
                };
            }

            const rows =
                await transaction.queryMany(
                    `
                        SELECT
                            ${FAQ_COLUMNS_SQL},

                            ${relevance.sql},

                            (
                                SELECT MIN(
                                    category_faq.category
                                    COLLATE utf8mb4_bin
                                )

                                FROM faqs
                                    AS category_faq

                                WHERE
                                    category_faq.category
                                        = f.category

                                    AND category_faq.is_published
                                        = TRUE
                            ) AS canonical_category

                        FROM faqs AS f

                        WHERE
                            ${where.sql}

                        ORDER BY
                            ${orderBy}

                        LIMIT ?

                        OFFSET ?
                    `,

                    [
                        ...relevance.parameters,

                        ...where.parameters,

                        filters.limit,

                        filters.offset,
                    ],
                );

            return {
                items:
                    rows.map(
                        (row) =>
                            mapFAQQuestionRow(
                                row,

                                row.canonical_category,
                            ),
                    ),

                pagination,

                isMock: false,

                isPreview: false,
            };
        },

        {
            isolationLevel:
                'REPEATABLE READ',
        },
    );
}


/* =========================================================
   60. COUNT PUBLISHED FAQ QUESTIONS
========================================================= */

export async function countFAQQuestions(
    options = {},
) {
    assertFAQEnabled();

    const filters =
        normalizeSupportArticleFilters(
            options,
        );

    return withTransaction(
        async (transaction) => {
            const categoryRows =
                await listFAQCategoryRows(
                    transaction,
                );

            const categoryFilter =
                resolveFAQCategoryFromRows(
                    filters.categoryId,

                    categoryRows,
                );

            const where =
                buildFAQWhere(
                    filters,

                    categoryFilter,
                );

            const total =
                await transaction.queryScalar(
                    `
                        SELECT COUNT(*)

                        FROM faqs AS f

                        WHERE
                            ${where.sql}
                    `,

                    where.parameters,
                );

            return normalizeDatabaseCount(
                total,
            );
        },

        {
            isolationLevel:
                'REPEATABLE READ',
        },
    );
}


/* =========================================================
   61. FAQ QUESTION LOOKUP
========================================================= */

export async function findFAQById(value) {
    assertFAQEnabled();

    const id =
        normalizeUnsignedDatabaseId(value);

    const row = await queryOne(
        `
            SELECT
                ${FAQ_COLUMNS_SQL},

                (
                    SELECT MIN(
                        category_faq.category
                        COLLATE utf8mb4_bin
                    )

                    FROM faqs AS category_faq

                    WHERE
                        category_faq.category
                            = f.category

                        AND category_faq.is_published
                            = TRUE
                ) AS canonical_category

            FROM faqs AS f

            WHERE
                f.id = ?

                AND f.is_published = TRUE

            LIMIT 1
        `,

        [id],
    );

    return row
        ? mapFAQQuestionRow(
            row,

            row.canonical_category,
        )
        : null;
}


/* =========================================================
   62. FAQ QUESTIONS BY CATEGORY
========================================================= */

export async function listFAQQuestionsByCategory(
    categoryIdentifier,

    options = {},
) {
    assertFAQEnabled();

    if (!isPlainObject(options)) {
        throw createSupportError(
            400,

            'The FAQ filters are invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_FILTERS,
        );
    }

    return listFAQQuestions({
        ...options,

        categoryId:
            normalizeSupportIdentifier(
                categoryIdentifier,
            ),
    });
}


/* =========================================================
   63. FAQ SEARCH
========================================================= */

export async function searchFAQQuestions(
    options = {},
) {
    assertFAQEnabled();

    if (typeof options === 'string') {
        options = {
            search: options,
        };
    }

    if (!isPlainObject(options)) {
        throw createSupportError(
            400,

            'The FAQ search options are invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_SEARCH,
        );
    }

    const search =
        normalizeSupportSearch(
            options.search
            ?? options.query,
        );

    if (!search) {
        const filters =
            normalizeSupportArticleFilters(
                options,
            );

        return createEmptyArticleCollection(
            filters,
        );
    }

    return listFAQQuestions({
        ...options,

        search,

        ...(hasOwn(options, 'query')
            ? {
                query: search,
            }
            : {}),

        sort:
            options.sort
            ?? SUPPORT_SORT_OPTIONS.RELEVANCE,
    });
}


/* =========================================================
   64. CONTACT MESSAGE VALIDATION HELPERS

   Repository validation is defensive.

   Full request validation, published category
   resolution, privacy policy verification and
   authentication remain service responsibilities.
========================================================= */

function createContactValidationError(
    field,

    message,
) {
    return createSupportError(
        400,

        message,

        SUPPORT_REPOSITORY_ERROR_CODES
            .INVALID_CONTACT_MESSAGE,

        [
            {
                field,

                code:
                    'INVALID_CONTACT_FIELD',

                message,
            },
        ],
    );
}


function requireContactText(
    value,

    field,

    maximumLength,

    {
        allowMultiline = false,
    } = {},
) {
    if (typeof value !== 'string') {
        throw createContactValidationError(
            field,

            'The supplied contact field is invalid.',
        );
    }

    const invalidCharacters =
        allowMultiline
            ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u
            : /[\u0000-\u001f\u007f]/u;

    if (invalidCharacters.test(value)) {
        throw createContactValidationError(
            field,

            'The supplied contact field contains invalid characters.',
        );
    }

    const normalized =
        value.trim();

    if (
        !normalized
        || normalized.length > maximumLength
    ) {
        throw createContactValidationError(
            field,

            'The supplied contact field has an invalid length.',
        );
    }

    return normalized;
}


/* =========================================================
   65. CONTACT NAME NORMALIZATION
========================================================= */

function normalizeContactName(input) {
    if (
        hasOwn(input, 'firstName')
        || hasOwn(input, 'lastName')
    ) {
        const firstName =
            requireContactText(
                input.firstName,

                'firstName',

                80,
            );

        const lastName =
            requireContactText(
                input.lastName,

                'lastName',

                80,
            );

        return requireContactText(
            `${firstName} ${lastName}`,

            'name',

            SUPPORT_REPOSITORY_LIMITS
                .MAX_CONTACT_NAME_LENGTH,
        );
    }

    return requireContactText(
        input.name,

        'name',

        SUPPORT_REPOSITORY_LIMITS
            .MAX_CONTACT_NAME_LENGTH,
    );
}


/* =========================================================
   66. CONTACT EMAIL NORMALIZATION
========================================================= */

function normalizeContactEmail(value) {
    const email =
        requireContactText(
            value,

            'email',

            SUPPORT_REPOSITORY_LIMITS
                .MAX_CONTACT_EMAIL_LENGTH,
        ).toLowerCase();

    if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(
            email,
        )
    ) {
        throw createContactValidationError(
            'email',

            'The contact email address is invalid.',
        );
    }

    return email;
}


/* =========================================================
   67. CONTACT PHONE NORMALIZATION
========================================================= */

function normalizeContactPhone(value) {
    if (
        value === undefined
        || value === null
        || value === ''
    ) {
        return null;
    }

    if (
        typeof value === 'string'
        && !value.trim()
    ) {
        return null;
    }

    const phone =
        requireContactText(
            value,

            'phone',

            SUPPORT_REPOSITORY_LIMITS
                .MAX_CONTACT_PHONE_LENGTH,
        );

    if (!/^\+?[0-9 ().-]+$/u.test(phone)) {
        throw createContactValidationError(
            'phone',

            'The contact phone number is invalid.',
        );
    }

    const digits =
        phone.replace(/\D/gu, '');

    if (
        digits.length < 3
        || digits.length > 15
    ) {
        throw createContactValidationError(
            'phone',

            'The contact phone number is invalid.',
        );
    }

    return phone;
}


/* =========================================================
   68. CONTACT CATEGORY NORMALIZATION

   Contact category identifiers are separate from
   knowledge base category identifiers.

   Existence must be verified against published
   Contact configuration by contact.service.js.
========================================================= */

function normalizeContactCategory(value) {
    const category =
        requireContactText(
            value,

            'category',

            SUPPORT_REPOSITORY_LIMITS
                .MAX_CONTACT_CATEGORY_LENGTH,
        );

    if (!IDENTIFIER_PATTERN.test(category)) {
        throw createContactValidationError(
            'category',

            'The contact enquiry category is invalid.',
        );
    }

    return category;
}


/* =========================================================
   69. PRIVACY ACKNOWLEDGEMENT VALIDATION
========================================================= */

function normalizeContactPrivacy(input) {
    if (input.acceptedPrivacy !== true) {
        throw createSupportError(
            400,

            'Privacy policy acknowledgement is required.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .PRIVACY_ACKNOWLEDGEMENT_REQUIRED,
        );
    }

    if (
        typeof input.privacyPolicyVersion
        !== 'string'

        || !input.privacyPolicyVersion.trim()
    ) {
        throw createSupportError(
            400,

            'The acknowledged privacy policy version is required.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .PRIVACY_VERSION_REQUIRED,
        );
    }

    const privacyPolicyVersion =
        requireContactText(
            input.privacyPolicyVersion,

            'privacyPolicyVersion',

            SUPPORT_REPOSITORY_LIMITS
                .MAX_PRIVACY_VERSION_LENGTH,
        );

    return {
        acceptedPrivacy: true,

        privacyPolicyVersion,
    };
}


/* =========================================================
   70. CONTACT HONEYPOT VALIDATION

   The honeypot is never persisted.
========================================================= */

function assertContactHoneypotEmpty(input) {
    if (!hasOwn(input, 'website')) {
        return;
    }

    if (input.website !== '') {
        throw createContactValidationError(
            'website',

            'The contact submission is invalid.',
        );
    }
}


/* =========================================================
   71. CONTACT MESSAGE INPUT NORMALIZATION

   customerId must be provided separately through
   trusted server-side authentication context.

   Client-supplied customer IDs, timestamps and
   statuses are rejected.
========================================================= */

export function normalizeContactMessageInput(
    input,

    context,
) {
    if (!isPlainObject(input)) {
        throw createSupportError(
            400,

            'The contact message is invalid.',

            SUPPORT_REPOSITORY_ERROR_CODES
                .INVALID_CONTACT_MESSAGE,
        );
    }

    if (
        !isPlainObject(context)
        || !hasOwn(context, 'customerId')
    ) {
        throw createSupportError(
            500,

            'Contact authentication context is unavailable.',

            'CONTACT_CONTEXT_REQUIRED',
        );
    }

    const forbiddenProperties = [
        'id',

        'customerId',

        'customer_id',

        'status',

        'createdAt',

        'created_at',

        'updatedAt',

        'updated_at',

        'privacyAcceptedAt',

        'privacy_accepted_at',

        'privacy_policy_version',
    ];

    for (const property of forbiddenProperties) {
        if (hasOwn(input, property)) {
            throw createContactValidationError(
                property,

                'The supplied contact field is not permitted.',
            );
        }
    }

    assertContactHoneypotEmpty(input);

    const customerId =
        normalizeUnsignedDatabaseId(
            context.customerId,

            {
                nullable: true,
            },
        );

    const privacy =
        normalizeContactPrivacy(input);

    return {
        customerId,

        name:
            normalizeContactName(input),

        email:
            normalizeContactEmail(
                input.email,
            ),

        phone:
            normalizeContactPhone(
                input.phone,
            ),

        category:
            normalizeContactCategory(
                input.category,
            ),

        subject:
            requireContactText(
                input.subject,

                'subject',

                SUPPORT_REPOSITORY_LIMITS
                    .MAX_CONTACT_SUBJECT_LENGTH,
            ),

        message:
            requireContactText(
                input.message,

                'message',

                SUPPORT_REPOSITORY_LIMITS
                    .MAX_CONTACT_MESSAGE_LENGTH,

                {
                    allowMultiline: true,
                },
            ),

        privacyPolicyVersion:
            privacy.privacyPolicyVersion,
    };
}


/* =========================================================
   72. CONTACT MESSAGE CREATION

   Requires migrations:
     012_support.sql
     016_contact_message_updates.sql

   This operation must only be invoked after the
   service has verified:

     contact submission availability
     authenticated or guest visitor context
     published contact category
     explicit privacy acknowledgement
     acknowledged privacy policy version
     anti-spam requirements

   The database generates the acknowledgement
   timestamp and initial message status.
========================================================= */

export async function createContactMessage(
    input,

    context,
) {
    assertContactSubmissionEnabled();

    const message =
        normalizeContactMessageInput(
            input,

            context,
        );

    return withTransaction(
        async (transaction) => {
            const result =
                await transaction.execute(
                    `
                        INSERT INTO contact_messages (
                            customer_id,

                            name,

                            email,

                            phone,

                            category,

                            subject,

                            message,

                            privacy_accepted_at,

                            privacy_policy_version,

                            status
                        )

                        VALUES (
                            ?,

                            ?,

                            ?,

                            ?,

                            ?,

                            ?,

                            ?,

                            CURRENT_TIMESTAMP,

                            ?,

                            'new'
                        )
                    `,

                    [
                        message.customerId,

                        message.name,

                        message.email,

                        message.phone,

                        message.category,

                        message.subject,

                        message.message,

                        message.privacyPolicyVersion,
                    ],
                );

            if (
                !result

                || result.affectedRows !== 1
            ) {
                throw createSupportError(
                    500,

                    'The contact message could not be saved.',

                    SUPPORT_REPOSITORY_ERROR_CODES
                        .CONTACT_CREATION_FAILED,
                );
            }

            /*
             * LAST_INSERT_ID() is connection-specific.
             *
             * Read it within the same transaction
             * and cast to CHAR to preserve BIGINT
             * identifier precision.
             */

            const insertedId =
                await transaction.queryScalar(
                    `
                        SELECT CAST(
                            LAST_INSERT_ID()
                            AS CHAR
                        )
                    `,
                );

            const id =
                serializeDatabaseId(
                    insertedId,
                );

            const row =
                await transaction.queryOne(
                    `
                        SELECT
                            id,

                            status,

                            created_at

                        FROM contact_messages

                        WHERE id = ?

                        LIMIT 1
                    `,

                    [id],
                );

            if (
                !row

                || row.status !==
                CONTACT_MESSAGE_STATUSES.NEW
            ) {
                throw createSupportError(
                    500,

                    'The contact message could not be confirmed.',

                    SUPPORT_REPOSITORY_ERROR_CODES
                        .CONTACT_CREATION_FAILED,
                );
            }

            /*
             * Return a minimal internal acknowledgement.
             *
             * Do not return contact email, phone,
             * message contents or customer ID.
             */

            return {
                id,

                status:
                    CONTACT_MESSAGE_STATUSES.NEW,

                createdAt:
                    normalizeDatabaseDate(
                        row.created_at,
                    ),

                accepted: true,
            };
        },
    );
}


/* =========================================================
   73. REPOSITORY CONFIGURATION DIAGNOSTICS

   Contains no database credentials, contact
   information or environment secrets.
========================================================= */

export function getSupportRepositoryConfiguration() {
    return {
        enabled:
            supportConfig.enabled === true,

        knowledgeBaseEnabled:
            supportConfig.knowledgeBaseEnabled
            === true,

        faqEnabled:
            supportConfig.faqEnabled === true,

        contactEnabled:
            supportConfig.contactEnabled === true,

        contactSubmissionEnabled:
            supportConfig.contactSubmissionEnabled
            === true,

        ticketsEnabled:
            supportConfig.ticketsEnabled === true,

        attachmentsEnabled:
            supportConfig.attachmentsEnabled === true,

        liveChatEnabled:
            supportConfig.liveChatEnabled === true,

        pagination: {
            defaultPageSize:
                getSupportDefaultPageSize(),

            maxPageSize:
                getSupportMaximumPageSize(),

            maxPage:
                SUPPORT_REPOSITORY_LIMITS.MAX_PAGE,
        },

        search: {
            maxLength:
                getSupportMaximumSearchLength(),

            fullText:
                true,

            complementaryJsonSearch:
                true,
        },

        publication: {
            activeCategoriesOnly:
                true,

            publishedArticlesOnly:
                true,

            publicationDateRequired:
                true,

            publishedFAQsOnly:
                true,
        },

        storage: {
            categories:
                SUPPORT_TABLES.CATEGORIES,

            articles:
                SUPPORT_TABLES.ARTICLES,

            faqs:
                SUPPORT_TABLES.FAQS,

            contactMessages:
                SUPPORT_TABLES.CONTACT_MESSAGES,
        },

        requiredMigrations: [
            '012_support.sql',

            '015_support_knowledge_base.sql',

            '016_contact_message_updates.sql',
        ],

        runtimeVerified:
            false,
    };
}


/* =========================================================
   74. DEFAULT REPOSITORY EXPORT
========================================================= */

const supportRepository = Object.freeze({
    SUPPORT_TABLES,

    SUPPORT_ARTICLE_STATUSES,

    CONTACT_MESSAGE_STATUSES,

    SUPPORT_SORT_OPTIONS,

    SUPPORT_REPOSITORY_LIMITS,

    SUPPORT_REPOSITORY_ERROR_CODES,

    assertSupportEnabled,

    assertKnowledgeBaseEnabled,

    assertFAQEnabled,

    assertContactEnabled,

    assertContactSubmissionEnabled,

    normalizeSupportIdentifier,

    normalizeSupportPagination,

    normalizeSupportSearch,

    normalizeSupportSort,

    normalizeSupportArticleFilters,

    normalizeSupportArticleAction,

    normalizeContactMessageInput,

    createSupportPagination,

    getSupportMaximumPageSize,

    getSupportDefaultPageSize,

    getSupportMaximumSearchLength,

    mapSupportCategoryRow,

    mapSupportArticleRow,

    mapFAQCategoryRow,

    mapFAQQuestionRow,

    listSupportCategories,

    listFeaturedSupportCategories,

    findSupportCategoryById,

    findSupportCategoryBySlug,

    findSupportCategory,

    requireSupportCategory,

    countSupportArticles,

    listSupportArticles,

    searchSupportArticles,

    findSupportArticleById,

    findSupportArticleBySlug,

    findSupportArticle,

    requireSupportArticle,

    listFeaturedSupportArticles,

    listPopularSupportArticles,

    listRelatedSupportArticles,

    listSupportArticlesByCategory,

    incrementSupportArticleViewCount,

    createFAQCategoryIdentifier,

    listFAQCategories,

    findFAQCategory,

    listFAQQuestions,

    countFAQQuestions,

    findFAQById,

    listFAQQuestionsByCategory,

    searchFAQQuestions,

    createContactMessage,

    getSupportRepositoryConfiguration,
});


export default supportRepository;
