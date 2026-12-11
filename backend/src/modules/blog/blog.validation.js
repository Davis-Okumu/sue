import { z } from 'zod';

/* =========================================================
   SUE — BLOG VALIDATION

   File:
   src/modules/blog/blog.validation.js

   Responsibilities:
   - Validate public blog requests
   - Normalize query parameters
   - Validate article identifiers
   - Validate pagination
   - Validate publication dates
   - Validate reading-time filters
   - Validate sorting options
   - Support frontend parameter aliases
   - Reject unsupported request parameters

   This module does not perform database operations.
========================================================= */

/* =========================================================
   VALIDATION LIMITS
========================================================= */

export const BLOG_VALIDATION_LIMITS = Object.freeze({
    DEFAULT_PAGE: 1,

    MAX_PAGE: 100000,

    DEFAULT_LIMIT: 9,

    MAX_LIMIT: 100,

    DEFAULT_RELATED_LIMIT: 4,

    MAX_RELATED_LIMIT: 24,

    MAX_SEARCH_LENGTH: 250,

    MAX_SLUG_LENGTH: 255,

    MAX_CATEGORY_LENGTH: 255,

    MAX_AUTHOR_LENGTH: 255,

    MAX_TAG_LENGTH: 255,

    MAX_READING_TIME: 1440,

    MAX_UNSIGNED_BIGINT:
        '18446744073709551615',
});

/* =========================================================
   SUPPORTED ARTICLE SORT OPTIONS
========================================================= */

export const BLOG_SORT_OPTIONS = Object.freeze([
    'featured',

    'newest',

    'latest',

    'oldest',

    'popular',

    'most_read',

    'title_asc',

    'title_desc',

    'reading_time_asc',

    'reading_time_desc',
]);

/* =========================================================
   SUPPORTED PUBLICATION PERIODS
========================================================= */

export const BLOG_PUBLICATION_PERIODS = Object.freeze([
    'today',

    'this_week',

    'this_month',

    'this_year',

    'last_7_days',

    'last_30_days',

    'last_90_days',

    'last_365_days',
]);

/* =========================================================
   QUERY PARAMETER ALIASES

   Canonical names correspond to blog.repository.js.
========================================================= */

export const BLOG_QUERY_ALIASES = Object.freeze({
    pageSize:
        'limit',

    q:
        'search',

    categorySlug:
        'category',

    categoryId:
        'category',

    authorSlug:
        'author',

    authorId:
        'author',

    tagSlug:
        'tag',

    isFeatured:
        'featured',

    sortBy:
        'sort',

    publishedPeriod:
        'publicationPeriod',

    period:
        'publicationPeriod',

    dateRange:
        'publicationPeriod',

    dateFrom:
        'publishedFrom',

    dateTo:
        'publishedTo',

    minReadingTimeMinutes:
        'minReadingTime',

    maxReadingTimeMinutes:
        'maxReadingTime',
});

/* =========================================================
   VALIDATION HELPERS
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

/* =========================================================
   NORMALIZE OPTIONAL VALUES

   Blank optional query parameters are treated
   as omitted parameters.
========================================================= */

function normalizeOptionalValue(value) {
    if (
        value === undefined
        || value === null
    ) {
        return undefined;
    }

    if (typeof value === 'string') {
        const normalized = value.trim();

        return normalized === ''
            ? undefined
            : normalized;
    }

    return value;
}

/* =========================================================
   NORMALIZE OPTIONAL TEXT
========================================================= */

function normalizeOptionalText(value) {
    return normalizeOptionalValue(value);
}

/* =========================================================
   NORMALIZE OPTIONAL IDENTIFIER

   Preserve numeric identifiers as strings.
========================================================= */

function normalizeOptionalIdentifier(value) {
    const normalized =
        normalizeOptionalValue(value);

    if (normalized === undefined) {
        return undefined;
    }

    if (
        typeof normalized === 'number'
        && Number.isSafeInteger(normalized)
        && normalized > 0
    ) {
        return String(normalized);
    }

    if (
        typeof normalized === 'bigint'
        && normalized > 0n
    ) {
        return normalized.toString();
    }

    return normalized;
}

/* =========================================================
   NORMALIZE NUMERIC INPUT

   Reject arrays, objects, booleans, hexadecimal
   notation and scientific notation.
========================================================= */

function normalizeNumericInput(value) {
    const normalized =
        normalizeOptionalValue(value);

    if (normalized === undefined) {
        return undefined;
    }

    if (typeof normalized === 'number') {
        return normalized;
    }

    if (
        typeof normalized === 'string'
        && /^\d+(?:\.\d+)?$/.test(normalized)
    ) {
        return Number(normalized);
    }

    return normalized;
}

/* =========================================================
   NORMALIZE INTEGER INPUT
========================================================= */

function normalizeIntegerInput(value) {
    const normalized =
        normalizeOptionalValue(value);

    if (normalized === undefined) {
        return undefined;
    }

    if (typeof normalized === 'number') {
        return normalized;
    }

    if (
        typeof normalized === 'string'
        && /^\d+$/.test(normalized)
    ) {
        return Number(normalized);
    }

    return normalized;
}

/* =========================================================
   NORMALIZE BOOLEAN INPUT

   Accepted:
   true, false, 1, 0,
   "true", "false", "1", "0"
========================================================= */

function normalizeBooleanInput(value) {
    const normalized =
        normalizeOptionalValue(value);

    if (normalized === undefined) {
        return undefined;
    }

    if (typeof normalized === 'boolean') {
        return normalized;
    }

    if (normalized === 1) {
        return true;
    }

    if (normalized === 0) {
        return false;
    }

    if (typeof normalized === 'string') {
        const lower =
            normalized.toLowerCase();

        if (
            lower === 'true'
            || lower === '1'
        ) {
            return true;
        }

        if (
            lower === 'false'
            || lower === '0'
        ) {
            return false;
        }
    }

    return normalized;
}

/* =========================================================
   NORMALIZE ENUM INPUT
========================================================= */

function normalizeEnumInput(value) {
    const normalized =
        normalizeOptionalValue(value);

    return typeof normalized === 'string'
        ? normalized.toLowerCase()
        : normalized;
}

/* =========================================================
   CONTROL CHARACTER VALIDATION
========================================================= */

function containsControlCharacters(value) {
    return /[\x00-\x1F\x7F-\x9F]/u.test(
        value,
    );
}

/* =========================================================
   VALIDATE CALENDAR DATE

   Reject invalid dates such as:
   - 2026-02-30
   - 2026-13-01
   - 2026-00-15
========================================================= */

function isValidCalendarDate(value) {
    if (
        typeof value !== 'string'
        || !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        return false;
    }

    const [
        year,
        month,
        day,
    ] = value
        .split('-')
        .map(Number);

    if (
        year < 1000
        || year > 9999
        || month < 1
        || month > 12
        || day < 1
        || day > 31
    ) {
        return false;
    }

    const date = new Date(
        Date.UTC(
            year,
            month - 1,
            day,
        ),
    );

    return (
        date.getUTCFullYear() === year
        && date.getUTCMonth() === month - 1
        && date.getUTCDate() === day
    );
}

/* =========================================================
   VALIDATE PUBLICATION DATE OR TIMESTAMP

   Accepted:
   - YYYY-MM-DD
   - YYYY-MM-DD HH:mm:ss
   - ISO 8601 timestamps with explicit timezone

   SQL-style timestamps are interpreted as UTC.
========================================================= */

function isValidPublicationDate(value) {
    if (typeof value !== 'string') {
        return false;
    }

    if (isValidCalendarDate(value)) {
        return true;
    }

    const sqlTimestampPattern =
        /^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?$/;

    const isoTimestampPattern =
        /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

    const sqlMatch =
        value.match(sqlTimestampPattern);

    const isoMatch =
        value.match(isoTimestampPattern);

    const match =
        sqlMatch ?? isoMatch;

    if (!match) {
        return false;
    }

    const [
        ,
        datePart,
        hours,
        minutes,
        seconds,
    ] = match;

    if (!isValidCalendarDate(datePart)) {
        return false;
    }

    if (
        Number(hours) > 23
        || Number(minutes) > 59
        || Number(seconds) > 59
    ) {
        return false;
    }

    const normalizedTimestamp =
        sqlMatch
            ? `${value.replace(' ', 'T')}Z`
            : value;

    const timestamp =
        Date.parse(normalizedTimestamp);

    if (!Number.isFinite(timestamp)) {
        return false;
    }

    const utcYear =
        new Date(timestamp).getUTCFullYear();

    return (
        utcYear >= 1000
        && utcYear <= 9999
    );
}

/* =========================================================
   NORMALIZE PUBLICATION DATE

   Preserve date-only values so that the repository
   can include the entire final publication day.

   Convert timestamps to MySQL-compatible UTC.
========================================================= */

function normalizePublicationDate(value) {
    if (value === undefined) {
        return undefined;
    }

    if (isValidCalendarDate(value)) {
        return value;
    }

    const timestamp =
        value.includes('T')
            ? value
            : `${value.replace(' ', 'T')}Z`;

    return new Date(timestamp)
        .toISOString()
        .replace('T', ' ')
        .replace(/Z$/, '');
}

/* =========================================================
   GET PUBLICATION DATE BOUNDARY

   Date-only end values represent the end of the day.
========================================================= */

function getPublicationDateBoundary(
    value,
    endOfDay = false,
) {
    if (!value) {
        return null;
    }

    if (isValidCalendarDate(value)) {
        const suffix = endOfDay
            ? 'T23:59:59.999Z'
            : 'T00:00:00.000Z';

        return Date.parse(
            `${value}${suffix}`,
        );
    }

    return Date.parse(
        value.includes('T')
            ? value
            : `${value.replace(' ', 'T')}Z`,
    );
}

/* =========================================================
   OPTIONAL TEXT SCHEMA FACTORY
========================================================= */

function createOptionalTextSchema(
    maximumLength,
    fieldName,
) {
    return z.preprocess(
        normalizeOptionalText,

        z.string()
            .min(
                1,
                `${fieldName} cannot be empty.`,
            )
            .max(
                maximumLength,
                `${fieldName} cannot exceed ${maximumLength} characters.`,
            )
            .refine(
                (value) =>
                    !containsControlCharacters(value),

                `${fieldName} contains invalid characters.`,
            )
            .optional(),
    );
}

/* =========================================================
   OPTIONAL IDENTIFIER SCHEMA FACTORY
========================================================= */

function createOptionalIdentifierSchema(
    maximumLength,
    fieldName,
) {
    return z.preprocess(
        normalizeOptionalIdentifier,

        z.string()
            .min(
                1,
                `${fieldName} cannot be empty.`,
            )
            .max(
                maximumLength,
                `${fieldName} cannot exceed ${maximumLength} characters.`,
            )
            .refine(
                (value) =>
                    !containsControlCharacters(value),

                `${fieldName} contains invalid characters.`,
            )
            .optional(),
    );
}

/* =========================================================
   PAGINATION — PAGE SCHEMA
========================================================= */

export const blogPageSchema = z.preprocess(
    normalizeIntegerInput,

    z.number()
        .int('Page must be an integer.')
        .min(
            1,
            'Page must be at least 1.',
        )
        .max(
            BLOG_VALIDATION_LIMITS.MAX_PAGE,
            'Page exceeds the maximum allowed value.',
        )
        .default(
            BLOG_VALIDATION_LIMITS.DEFAULT_PAGE,
        ),
);

/* =========================================================
   PAGINATION — LIMIT SCHEMA
========================================================= */

export const blogLimitSchema = z.preprocess(
    normalizeIntegerInput,

    z.number()
        .int('Limit must be an integer.')
        .min(
            1,
            'Limit must be at least 1.',
        )
        .max(
            BLOG_VALIDATION_LIMITS.MAX_LIMIT,
            `Limit cannot exceed ${BLOG_VALIDATION_LIMITS.MAX_LIMIT}.`,
        )
        .default(
            BLOG_VALIDATION_LIMITS.DEFAULT_LIMIT,
        ),
);

/* =========================================================
   RELATED ARTICLES LIMIT SCHEMA
========================================================= */

export const relatedArticlesLimitSchema =
    z.preprocess(
        normalizeIntegerInput,

        z.number()
            .int(
                'Related articles limit must be an integer.',
            )
            .min(
                1,
                'Related articles limit must be at least 1.',
            )
            .max(
                BLOG_VALIDATION_LIMITS.MAX_RELATED_LIMIT,

                `Related articles limit cannot exceed ${BLOG_VALIDATION_LIMITS.MAX_RELATED_LIMIT}.`,
            )
            .default(
                BLOG_VALIDATION_LIMITS.DEFAULT_RELATED_LIMIT,
            ),
    );

/* =========================================================
   ARTICLE SEARCH SCHEMA
========================================================= */

export const articleSearchSchema =
    createOptionalTextSchema(
        BLOG_VALIDATION_LIMITS.MAX_SEARCH_LENGTH,

        'Search term',
    );

/* =========================================================
   REQUIRED ARTICLE SEARCH SCHEMA
========================================================= */

export const requiredArticleSearchSchema =
    z.string()
        .trim()
        .min(
            1,
            'A search term is required.',
        )
        .max(
            BLOG_VALIDATION_LIMITS.MAX_SEARCH_LENGTH,

            `Search term cannot exceed ${BLOG_VALIDATION_LIMITS.MAX_SEARCH_LENGTH} characters.`,
        )
        .refine(
            (value) =>
                !containsControlCharacters(value),

            'Search term contains invalid characters.',
        );

/* =========================================================
   CATEGORY FILTER SCHEMA

   Supports:
   - Category name
   - Category slug
   - Numeric category ID
========================================================= */

export const articleCategoryFilterSchema =
    createOptionalIdentifierSchema(
        BLOG_VALIDATION_LIMITS.MAX_CATEGORY_LENGTH,

        'Category',
    );

/* =========================================================
   AUTHOR FILTER SCHEMA

   Supports author names and derived author slugs.
========================================================= */

export const articleAuthorFilterSchema =
    createOptionalIdentifierSchema(
        BLOG_VALIDATION_LIMITS.MAX_AUTHOR_LENGTH,

        'Author',
    );

/* =========================================================
   TAG FILTER SCHEMA
========================================================= */

export const articleTagFilterSchema =
    createOptionalIdentifierSchema(
        BLOG_VALIDATION_LIMITS.MAX_TAG_LENGTH,

        'Tag',
    );

/* =========================================================
   FEATURED BOOLEAN SCHEMA
========================================================= */

export const optionalArticleBooleanSchema =
    z.preprocess(
        normalizeBooleanInput,

        z.boolean().optional(),
    );

/* =========================================================
   ARTICLE SORT SCHEMA

   Normalize equivalent frontend sort aliases.
========================================================= */

export const articleSortSchema =
    z.preprocess(
        normalizeEnumInput,

        z.enum(BLOG_SORT_OPTIONS)
            .default('newest'),
    )
        .transform((value) => {
            if (value === 'latest') {
                return 'newest';
            }

            if (value === 'most_read') {
                return 'popular';
            }

            return value;
        });

/* =========================================================
   PUBLICATION PERIOD SCHEMA
========================================================= */

export const articlePublicationPeriodSchema =
    z.preprocess(
        normalizeEnumInput,

        z.enum(
            BLOG_PUBLICATION_PERIODS,
        ).optional(),
    );

/* =========================================================
   PUBLICATION DATE SCHEMA
========================================================= */

export const articlePublicationDateSchema =
    z.preprocess(
        normalizeOptionalText,

        z.string()
            .max(
                40,
                'Publication date is too long.',
            )
            .refine(
                isValidPublicationDate,

                'Publication date must be a valid YYYY-MM-DD date or timestamp.',
            )
            .optional(),
    )
        .transform(
            normalizePublicationDate,
        );

/* =========================================================
   READING TIME SCHEMA

   Decimal thresholds are accepted because the
   frontend supports numeric reading-time filters.
========================================================= */

export const articleReadingTimeSchema =
    z.preprocess(
        normalizeNumericInput,

        z.number()
            .finite(
                'Reading time must be a finite number.',
            )
            .min(
                0,
                'Reading time cannot be negative.',
            )
            .max(
                BLOG_VALIDATION_LIMITS.MAX_READING_TIME,

                `Reading time cannot exceed ${BLOG_VALIDATION_LIMITS.MAX_READING_TIME} minutes.`,
            )
            .optional(),
    );

/* =========================================================
   ARTICLE SLUG SCHEMA

   Supports URL-safe letters, numbers and hyphens,
   including Unicode letters and numbers.
========================================================= */

export const articleSlugSchema =
    z.string()
        .trim()
        .min(
            1,
            'Article slug is required.',
        )
        .max(
            BLOG_VALIDATION_LIMITS.MAX_SLUG_LENGTH,

            `Article slug cannot exceed ${BLOG_VALIDATION_LIMITS.MAX_SLUG_LENGTH} characters.`,
        )
        .regex(
            /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u,

            'Article slug must contain valid letters, numbers and hyphens.',
        );

/* =========================================================
   ARTICLE ID SCHEMA

   MySQL BIGINT UNSIGNED identifiers are preserved
   as strings to prevent precision loss.
========================================================= */

export const articleIdSchema =
    z.preprocess(
        normalizeOptionalIdentifier,

        z.string()
            .min(
                1,
                'Article ID is required.',
            )
            .max(
                20,
                'Article ID is too long.',
            )
            .regex(
                /^[1-9][0-9]{0,19}$/,

                'Article ID must be a positive integer.',
            )
            .refine(
                (value) => {
                    if (
                        !/^[1-9][0-9]{0,19}$/.test(
                            value,
                        )
                    ) {
                        return false;
                    }

                    return (
                        BigInt(value)
                        <= BigInt(
                            BLOG_VALIDATION_LIMITS.MAX_UNSIGNED_BIGINT,
                        )
                    );
                },

                'Article ID exceeds the supported database range.',
            ),
    );

/* =========================================================
   CATEGORY SLUG SCHEMA
========================================================= */

export const blogCategorySlugSchema =
    z.string()
        .trim()
        .min(
            1,
            'Category slug is required.',
        )
        .max(
            BLOG_VALIDATION_LIMITS.MAX_CATEGORY_LENGTH,
        )
        .regex(
            /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u,

            'Category slug is invalid.',
        );

/* =========================================================
   AUTHOR SLUG SCHEMA
========================================================= */

export const blogAuthorSlugSchema =
    z.string()
        .trim()
        .min(
            1,
            'Author slug is required.',
        )
        .max(
            BLOG_VALIDATION_LIMITS.MAX_AUTHOR_LENGTH,
        )
        .regex(
            /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u,

            'Author slug is invalid.',
        );

/* =========================================================
   TAG SLUG SCHEMA
========================================================= */

export const blogTagSlugSchema =
    z.string()
        .trim()
        .min(
            1,
            'Tag slug is required.',
        )
        .max(
            BLOG_VALIDATION_LIMITS.MAX_TAG_LENGTH,
        )
        .regex(
            /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u,

            'Tag slug is invalid.',
        );

/* =========================================================
   QUERY ALIAS VALUE COMPARISON

   Used to detect conflicting canonical parameters
   and their aliases.
========================================================= */

function normalizeComparableValue(
    key,
    value,
) {
    if (key === 'featured') {
        return normalizeBooleanInput(
            value,
        );
    }

    if (
        key === 'page'
        || key === 'limit'
    ) {
        return normalizeIntegerInput(
            value,
        );
    }

    if (
        key === 'minReadingTime'
        || key === 'maxReadingTime'
    ) {
        return normalizeNumericInput(
            value,
        );
    }

    if (
        key === 'category'
        || key === 'author'
        || key === 'tag'
    ) {
        return normalizeOptionalIdentifier(
            value,
        );
    }

    if (key === 'sort') {
        const normalized =
            normalizeEnumInput(value);

        if (normalized === 'latest') {
            return 'newest';
        }

        if (normalized === 'most_read') {
            return 'popular';
        }

        return normalized;
    }

    if (key === 'publicationPeriod') {
        return normalizeEnumInput(
            value,
        );
    }

    if (
        key === 'publishedFrom'
        || key === 'publishedTo'
    ) {
        const normalized =
            normalizeOptionalValue(value);

        if (
            isValidPublicationDate(
                normalized,
            )
        ) {
            return normalizePublicationDate(
                normalized,
            );
        }

        return normalized;
    }

    return normalizeOptionalValue(
        value,
    );
}

/* =========================================================
   NORMALIZE QUERY PARAMETER ALIASES

   Reject conflicting aliases and repeated values.

   Example:
   limit=10&pageSize=20

   Unknown parameters are preserved temporarily so
   that the strict Zod schema can reject them.
========================================================= */

function normalizeQueryAliases(
    value,
    context,
    aliases = BLOG_QUERY_ALIASES,
) {
    if (value === undefined) {
        return {};
    }

    if (!isPlainObject(value)) {
        return value;
    }

    const normalized =
        Object.create(null);

    for (
        const [key, rawValue]
        of Object.entries(value)
    ) {
        if (
            key === '__proto__'
            || key === 'prototype'
            || key === 'constructor'
        ) {
            context.addIssue({
                code: z.ZodIssueCode.custom,

                path: [key],

                message:
                    'Unsupported query parameter.',
            });

            continue;
        }

        const canonicalKey =
            Object.hasOwn(aliases, key)
                ? aliases[key]
                : key;

        if (
            Array.isArray(rawValue)
            || (
                rawValue !== null
                && typeof rawValue === 'object'
            )
        ) {
            context.addIssue({
                code: z.ZodIssueCode.custom,

                path: [key],

                message:
                    'Query parameter must contain a single scalar value.',
            });

            continue;
        }

        const normalizedValue =
            normalizeOptionalValue(
                rawValue,
            );

        if (normalizedValue === undefined) {
            // Preserve unknown keys so strict validation
            // rejects them even when their values are blank.
            if (
                !Object.hasOwn(
                    ARTICLE_QUERY_FIELDS,
                    canonicalKey,
                )
                && !Object.hasOwn(
                    normalized,
                    canonicalKey,
                )
            ) {
                normalized[canonicalKey] =
                    undefined;
            }

            continue;
        }

        if (
            Object.hasOwn(
                normalized,
                canonicalKey,
            )
        ) {
            const existingValue =
                normalizeComparableValue(
                    canonicalKey,

                    normalized[canonicalKey],
                );

            const incomingValue =
                normalizeComparableValue(
                    canonicalKey,

                    normalizedValue,
                );

            if (
                existingValue !== undefined
                && incomingValue !== existingValue
            ) {
                context.addIssue({
                    code: z.ZodIssueCode.custom,

                    path: [canonicalKey],

                    message:
                        `Conflicting values were supplied for "${canonicalKey}".`,
                });

                continue;
            }
        }

        normalized[canonicalKey] =
            normalizedValue;
    }

    return normalized;
}

/* =========================================================
   ARTICLE QUERY FIELDS
========================================================= */

const ARTICLE_QUERY_FIELDS = {
    page:
        blogPageSchema,

    limit:
        blogLimitSchema,

    search:
        articleSearchSchema,

    category:
        articleCategoryFilterSchema,

    author:
        articleAuthorFilterSchema,

    tag:
        articleTagFilterSchema,

    featured:
        optionalArticleBooleanSchema,

    publicationPeriod:
        articlePublicationPeriodSchema,

    publishedFrom:
        articlePublicationDateSchema,

    publishedTo:
        articlePublicationDateSchema,

    minReadingTime:
        articleReadingTimeSchema,

    maxReadingTime:
        articleReadingTimeSchema,

    sort:
        articleSortSchema,
};

/* =========================================================
   REMOVE UNDEFINED QUERY VALUES
========================================================= */

function removeUndefinedValues(value) {
    return Object.fromEntries(
        Object.entries(value)
            .filter(
                ([, entry]) =>
                    entry !== undefined,
            ),
    );
}

/* =========================================================
   VALIDATE ARTICLE FILTER RANGES
========================================================= */

function validateArticleFilterRanges(
    value,
    context,
) {
    /* -------------------------------------------------
       READING TIME RANGE
    ------------------------------------------------- */

    if (
        value.minReadingTime !== undefined
        && value.maxReadingTime !== undefined
        && value.minReadingTime > value.maxReadingTime
    ) {
        context.addIssue({
            code: z.ZodIssueCode.custom,

            path: ['maxReadingTime'],

            message:
                'The minimum reading time cannot exceed the maximum.',
        });
    }

    /* -------------------------------------------------
       PUBLICATION DATE RANGE
    ------------------------------------------------- */

    if (
        value.publishedFrom
        && value.publishedTo
    ) {
        const from =
            getPublicationDateBoundary(
                value.publishedFrom,
            );

        const to =
            getPublicationDateBoundary(
                value.publishedTo,

                true,
            );

        if (
            from !== null
            && to !== null
            && from > to
        ) {
            context.addIssue({
                code: z.ZodIssueCode.custom,

                path: ['publishedTo'],

                message:
                    'The publication start date cannot exceed the end date.',
            });
        }
    }
}

/* =========================================================
   LIST ARTICLES QUERY SCHEMA

   GET /blog/articles
========================================================= */

export const listArticlesQuerySchema =
    z.preprocess(
        (value, context) =>
            normalizeQueryAliases(
                value,

                context,
            ),

        z.object(
            ARTICLE_QUERY_FIELDS,
        )
            .strict()
            .superRefine(
                validateArticleFilterRanges,
            ),
    )
        .transform(
            removeUndefinedValues,
        );

/* =========================================================
   EMPTY QUERY SCHEMA

   Used by endpoints that do not accept filters.
========================================================= */

export const emptyBlogQuerySchema =
    z.object({})
        .strict()
        .default({});

/* =========================================================
   LIST BLOG CATEGORIES QUERY SCHEMA

   GET /blog/categories
========================================================= */

export const listBlogCategoriesQuerySchema =
    emptyBlogQuerySchema;

/* =========================================================
   LIST BLOG AUTHORS QUERY SCHEMA

   GET /blog/authors
========================================================= */

export const listBlogAuthorsQuerySchema =
    emptyBlogQuerySchema;

/* =========================================================
   LIST BLOG TAGS QUERY SCHEMA

   GET /blog/tags
========================================================= */

export const listBlogTagsQuerySchema =
    emptyBlogQuerySchema;

/* =========================================================
   GET ARTICLE QUERY SCHEMA

   GET /blog/articles/:slug
   GET /blog/articles/id/:id
========================================================= */

export const getArticleQuerySchema =
    emptyBlogQuerySchema;

/* =========================================================
   ARTICLE SLUG PARAMETERS
========================================================= */

export const articleSlugParamsSchema =
    z.object({
        slug:
            articleSlugSchema,
    }).strict();

/* =========================================================
   ARTICLE ID PARAMETERS
========================================================= */

export const articleIdParamsSchema =
    z.object({
        id:
            articleIdSchema,
    }).strict();

/* =========================================================
   CATEGORY SLUG PARAMETERS

   Available for internal service validation and
   future category-specific routes.
========================================================= */

export const blogCategoryParamsSchema =
    z.object({
        category:
            blogCategorySlugSchema,
    }).strict();

/* =========================================================
   AUTHOR SLUG PARAMETERS
========================================================= */

export const blogAuthorParamsSchema =
    z.object({
        author:
            blogAuthorSlugSchema,
    }).strict();

/* =========================================================
   TAG SLUG PARAMETERS
========================================================= */

export const blogTagParamsSchema =
    z.object({
        tag:
            blogTagSlugSchema,
    }).strict();

/* =========================================================
   RELATED ARTICLES PARAMETERS
========================================================= */

export const relatedArticlesParamsSchema =
    articleSlugParamsSchema;

/* =========================================================
   RELATED ARTICLES QUERY SCHEMA

   GET /blog/articles/:slug/related
========================================================= */

export const relatedArticlesQuerySchema =
    z.preprocess(
        (value, context) =>
            normalizeQueryAliases(
                value,

                context,

                {
                    pageSize: 'limit',
                },
            ),

        z.object({
            limit:
                relatedArticlesLimitSchema,
        }).strict(),
    );

/* =========================================================
   EMPTY REQUEST PARAMETERS
========================================================= */

const emptyParamsSchema =
    z.object({})
        .strict()
        .default({});

/* =========================================================
   LIST ARTICLES REQUEST SCHEMA

   GET /blog/articles
========================================================= */

export const listArticlesRequestSchema =
    z.object({
        params:
            emptyParamsSchema,

        query:
            listArticlesQuerySchema,
    }).strict();

/* =========================================================
   LIST BLOG CATEGORIES REQUEST SCHEMA

   GET /blog/categories
========================================================= */

export const listBlogCategoriesRequestSchema =
    z.object({
        params:
            emptyParamsSchema,

        query:
            listBlogCategoriesQuerySchema,
    }).strict();

/* =========================================================
   LIST BLOG AUTHORS REQUEST SCHEMA

   GET /blog/authors
========================================================= */

export const listBlogAuthorsRequestSchema =
    z.object({
        params:
            emptyParamsSchema,

        query:
            listBlogAuthorsQuerySchema,
    }).strict();

/* =========================================================
   LIST BLOG TAGS REQUEST SCHEMA

   GET /blog/tags
========================================================= */

export const listBlogTagsRequestSchema =
    z.object({
        params:
            emptyParamsSchema,

        query:
            listBlogTagsQuerySchema,
    }).strict();

/* =========================================================
   GET ARTICLE BY SLUG REQUEST SCHEMA

   GET /blog/articles/:slug
========================================================= */

export const getArticleBySlugRequestSchema =
    z.object({
        params:
            articleSlugParamsSchema,

        query:
            getArticleQuerySchema,
    }).strict();

/* =========================================================
   GET ARTICLE BY ID REQUEST SCHEMA

   GET /blog/articles/id/:id
========================================================= */

export const getArticleByIdRequestSchema =
    z.object({
        params:
            articleIdParamsSchema,

        query:
            getArticleQuerySchema,
    }).strict();

/* =========================================================
   GET RELATED ARTICLES REQUEST SCHEMA

   GET /blog/articles/:slug/related
========================================================= */

export const getRelatedArticlesRequestSchema =
    z.object({
        params:
            relatedArticlesParamsSchema,

        query:
            relatedArticlesQuerySchema,
    }).strict();

/* =========================================================
   DIRECT QUERY VALIDATION FUNCTIONS

   These functions return parsed and normalized data.

   Invalid input throws a ZodError for handling
   by the service or centralized error middleware.
========================================================= */

export function validateListArticlesQuery(
    query = {},
) {
    return listArticlesQuerySchema.parse(
        query,
    );
}

export function validateListBlogCategoriesQuery(
    query = {},
) {
    return listBlogCategoriesQuerySchema.parse(
        query,
    );
}

export function validateListBlogAuthorsQuery(
    query = {},
) {
    return listBlogAuthorsQuerySchema.parse(
        query,
    );
}

export function validateListBlogTagsQuery(
    query = {},
) {
    return listBlogTagsQuerySchema.parse(
        query,
    );
}

export function validateGetArticleQuery(
    query = {},
) {
    return getArticleQuerySchema.parse(
        query,
    );
}

export function validateRelatedArticlesQuery(
    query = {},
) {
    return relatedArticlesQuerySchema.parse(
        query,
    );
}

/* =========================================================
   DIRECT PARAMETER VALIDATION FUNCTIONS
========================================================= */

export function validateArticleSlugParams(
    params,
) {
    return articleSlugParamsSchema.parse(
        params,
    );
}

export function validateArticleIdParams(
    params,
) {
    return articleIdParamsSchema.parse(
        params,
    );
}

export function validateBlogCategoryParams(
    params,
) {
    return blogCategoryParamsSchema.parse(
        params,
    );
}

export function validateBlogAuthorParams(
    params,
) {
    return blogAuthorParamsSchema.parse(
        params,
    );
}

export function validateBlogTagParams(
    params,
) {
    return blogTagParamsSchema.parse(
        params,
    );
}

export function validateRelatedArticlesParams(
    params,
) {
    return relatedArticlesParamsSchema.parse(
        params,
    );
}

/* =========================================================
   DIRECT VALUE VALIDATION FUNCTIONS
========================================================= */

export function validateArticleSlug(
    slug,
) {
    return articleSlugSchema.parse(
        slug,
    );
}

export function validateArticleId(
    id,
) {
    return articleIdSchema.parse(
        id,
    );
}

export function validateArticleSearch(
    search,
) {
    return requiredArticleSearchSchema.parse(
        search,
    );
}

export function validateArticleSort(
    sort,
) {
    return articleSortSchema.parse(
        sort,
    );
}

export function validateArticlePublicationPeriod(
    period,
) {
    return articlePublicationPeriodSchema.parse(
        period,
    );
}

export function validateArticlePublicationDate(
    date,
) {
    return articlePublicationDateSchema.parse(
        date,
    );
}

export function validateArticleReadingTime(
    readingTime,
) {
    return articleReadingTimeSchema.parse(
        readingTime,
    );
}

export function validateRelatedArticlesLimit(
    limit,
) {
    return relatedArticlesLimitSchema.parse(
        limit,
    );
}

/* =========================================================
   COMPLETE REQUEST VALIDATION FUNCTIONS
========================================================= */

export function validateListArticlesRequest(
    request = {},
) {
    return listArticlesRequestSchema.parse(
        request,
    );
}

export function validateListBlogCategoriesRequest(
    request = {},
) {
    return listBlogCategoriesRequestSchema.parse(
        request,
    );
}

export function validateListBlogAuthorsRequest(
    request = {},
) {
    return listBlogAuthorsRequestSchema.parse(
        request,
    );
}

export function validateListBlogTagsRequest(
    request = {},
) {
    return listBlogTagsRequestSchema.parse(
        request,
    );
}

export function validateGetArticleBySlugRequest(
    request,
) {
    return getArticleBySlugRequestSchema.parse(
        request,
    );
}

export function validateGetArticleByIdRequest(
    request,
) {
    return getArticleByIdRequestSchema.parse(
        request,
    );
}

export function validateGetRelatedArticlesRequest(
    request,
) {
    return getRelatedArticlesRequestSchema.parse(
        request,
    );
}

/* =========================================================
   SAFE VALIDATION FUNCTIONS

   Return:
   { success: true, data }

   or:

   { success: false, error }
========================================================= */

export function safeValidateListArticlesQuery(
    query = {},
) {
    return listArticlesQuerySchema.safeParse(
        query,
    );
}

export function safeValidateArticleSlug(
    slug,
) {
    return articleSlugSchema.safeParse(
        slug,
    );
}

export function safeValidateArticleId(
    id,
) {
    return articleIdSchema.safeParse(
        id,
    );
}

export function safeValidateRelatedArticlesQuery(
    query = {},
) {
    return relatedArticlesQuerySchema.safeParse(
        query,
    );
}

/* =========================================================
   VALIDATION ERROR FORMATTING

   Converts Zod issues into consistent field-level
   validation details without exposing request values.
========================================================= */

export function formatBlogValidationErrors(
    error,
) {
    if (
        !error
        || !Array.isArray(error.issues)
    ) {
        return [];
    }

    return error.issues.map(
        (issue) => ({
            field:
                Array.isArray(issue.path)
                    && issue.path.length > 0
                    ? issue.path.join('.')
                    : 'request',

            message:
                issue.message
                ?? 'Invalid request value.',

            code:
                issue.code
                ?? 'invalid_value',
        }),
    );
}

/* =========================================================
   COMPATIBILITY EXPORTS
========================================================= */

export {
    listArticlesQuerySchema
    as listBlogArticlesQuerySchema,

    listArticlesRequestSchema
    as listBlogArticlesRequestSchema,

    articleSlugSchema
    as blogArticleSlugSchema,

    articleIdSchema
    as blogArticleIdSchema,

    articleSortSchema
    as blogSortSchema,

    articlePublicationPeriodSchema
    as blogPublicationPeriodSchema,

    articlePublicationDateSchema
    as blogPublicationDateSchema,

    articleReadingTimeSchema
    as blogReadingTimeSchema,

    validateListArticlesQuery
    as validateListBlogArticlesQuery,

    validateListArticlesRequest
    as validateListBlogArticlesRequest,

    validateArticleSlugParams
    as validateBlogArticleSlugParams,

    validateArticleIdParams
    as validateBlogArticleIdParams,

    validateGetArticleBySlugRequest
    as validateGetBlogArticleBySlugRequest,

    validateGetArticleByIdRequest
    as validateGetBlogArticleByIdRequest,
};

/* =========================================================
   DEFAULT VALIDATION EXPORT
========================================================= */

const blogValidation = Object.freeze({
    limits:
        BLOG_VALIDATION_LIMITS,

    sortOptions:
        BLOG_SORT_OPTIONS,

    publicationPeriods:
        BLOG_PUBLICATION_PERIODS,

    queryAliases:
        BLOG_QUERY_ALIASES,

    /* -------------------------------------------------
       VALUE SCHEMAS
    ------------------------------------------------- */

    blogPageSchema,

    blogLimitSchema,

    relatedArticlesLimitSchema,

    articleSearchSchema,

    requiredArticleSearchSchema,

    articleCategoryFilterSchema,

    articleAuthorFilterSchema,

    articleTagFilterSchema,

    optionalArticleBooleanSchema,

    articleSortSchema,

    articlePublicationPeriodSchema,

    articlePublicationDateSchema,

    articleReadingTimeSchema,

    articleSlugSchema,

    articleIdSchema,

    blogCategorySlugSchema,

    blogAuthorSlugSchema,

    blogTagSlugSchema,

    /* -------------------------------------------------
       QUERY SCHEMAS
    ------------------------------------------------- */

    listArticlesQuerySchema,

    emptyBlogQuerySchema,

    listBlogCategoriesQuerySchema,

    listBlogAuthorsQuerySchema,

    listBlogTagsQuerySchema,

    getArticleQuerySchema,

    relatedArticlesQuerySchema,

    /* -------------------------------------------------
       PARAMETER SCHEMAS
    ------------------------------------------------- */

    articleSlugParamsSchema,

    articleIdParamsSchema,

    blogCategoryParamsSchema,

    blogAuthorParamsSchema,

    blogTagParamsSchema,

    relatedArticlesParamsSchema,

    /* -------------------------------------------------
       REQUEST SCHEMAS
    ------------------------------------------------- */

    listArticlesRequestSchema,

    listBlogCategoriesRequestSchema,

    listBlogAuthorsRequestSchema,

    listBlogTagsRequestSchema,

    getArticleBySlugRequestSchema,

    getArticleByIdRequestSchema,

    getRelatedArticlesRequestSchema,

    /* -------------------------------------------------
       QUERY VALIDATORS
    ------------------------------------------------- */

    validateListArticlesQuery,

    validateListBlogCategoriesQuery,

    validateListBlogAuthorsQuery,

    validateListBlogTagsQuery,

    validateGetArticleQuery,

    validateRelatedArticlesQuery,

    /* -------------------------------------------------
       PARAMETER VALIDATORS
    ------------------------------------------------- */

    validateArticleSlugParams,

    validateArticleIdParams,

    validateBlogCategoryParams,

    validateBlogAuthorParams,

    validateBlogTagParams,

    validateRelatedArticlesParams,

    /* -------------------------------------------------
       VALUE VALIDATORS
    ------------------------------------------------- */

    validateArticleSlug,

    validateArticleId,

    validateArticleSearch,

    validateArticleSort,

    validateArticlePublicationPeriod,

    validateArticlePublicationDate,

    validateArticleReadingTime,

    validateRelatedArticlesLimit,

    /* -------------------------------------------------
       REQUEST VALIDATORS
    ------------------------------------------------- */

    validateListArticlesRequest,

    validateListBlogCategoriesRequest,

    validateListBlogAuthorsRequest,

    validateListBlogTagsRequest,

    validateGetArticleBySlugRequest,

    validateGetArticleByIdRequest,

    validateGetRelatedArticlesRequest,

    /* -------------------------------------------------
       SAFE VALIDATORS
    ------------------------------------------------- */

    safeValidateListArticlesQuery,

    safeValidateArticleSlug,

    safeValidateArticleId,

    safeValidateRelatedArticlesQuery,

    /* -------------------------------------------------
       ERROR UTILITIES
    ------------------------------------------------- */

    formatBlogValidationErrors,
});

export default blogValidation;
