import {
    listArticlesWithPagination,
    findArticleBySlug,
    findArticleById,
    listBlogCategories,
    listBlogAuthors,
    listBlogTags,
    findRelatedArticles,
    getBlogStatistics as getRepositoryStatistics,
    BlogRepositoryError,
} from './blog.repository.js';

import {
    BLOG_VALIDATION_LIMITS,
    BLOG_SORT_OPTIONS,
    BLOG_PUBLICATION_PERIODS,
    validateListArticlesQuery,
    validateArticleSlug,
    validateArticleId,
    validateArticleSearch,
    validateRelatedArticlesLimit,
    articleCategoryFilterSchema,
    articleAuthorFilterSchema,
    articleTagFilterSchema,
    formatBlogValidationErrors,
} from './blog.validation.js';

/* =========================================================
   SUE — BLOG SERVICE

   File:
   src/modules/blog/blog.service.js

   Responsibilities:
   - Blog business logic
   - Article retrieval
   - Article response normalization
   - Public visibility enforcement
   - Search and filtering
   - Pagination
   - Category, author and tag lookups
   - Structured article content
   - Related articles
   - Reading-time estimation
   - Business error handling

   This module does not handle HTTP requests directly
   and does not execute SQL queries.
========================================================= */

/* =========================================================
   SERVICE CONSTANTS
========================================================= */

export const BLOG_SERVICE_LIMITS = Object.freeze({
    DEFAULT_PAGE:
        BLOG_VALIDATION_LIMITS.DEFAULT_PAGE,

    DEFAULT_LIMIT:
        BLOG_VALIDATION_LIMITS.DEFAULT_LIMIT,

    MAX_LIMIT:
        BLOG_VALIDATION_LIMITS.MAX_LIMIT,

    DEFAULT_FEATURED_LIMIT: 4,

    DEFAULT_LATEST_LIMIT: 3,

    DEFAULT_POPULAR_LIMIT: 4,

    DEFAULT_RELATED_LIMIT:
        BLOG_VALIDATION_LIMITS.DEFAULT_RELATED_LIMIT,

    MAX_RELATED_LIMIT:
        BLOG_VALIDATION_LIMITS.MAX_RELATED_LIMIT,

    WORDS_PER_MINUTE: 220,

    DEFAULT_EXCERPT_LENGTH: 220,
});

/* =========================================================
   HIDDEN ARTICLE STATUSES
========================================================= */

const HIDDEN_STATUSES = new Set([
    'draft',

    'archived',

    'deleted',

    'private',

    'scheduled',

    'unpublished',

    'inactive',
]);

/* =========================================================
   BLOG SERVICE ERROR
========================================================= */

export class BlogServiceError extends Error {
    constructor(
        message,
        statusCode = 500,
        code = 'BLOG_SERVICE_ERROR',
        details = undefined,
    ) {
        super(message);

        this.name = 'BlogServiceError';

        this.status = statusCode;

        this.statusCode = statusCode;

        this.code = code;

        this.details = details;

        this.isOperational =
            statusCode < 500;

        Error.captureStackTrace?.(
            this,
            BlogServiceError,
        );
    }
}

/* =========================================================
   SERVICE ERROR NORMALIZATION
========================================================= */

function normalizeServiceError(error) {
    if (error instanceof BlogServiceError) {
        return error;
    }

    if (error?.name === 'ZodError') {
        return new BlogServiceError(
            'The submitted blog information is invalid.',

            400,

            'VALIDATION_ERROR',

            formatBlogValidationErrors(error),
        );
    }

    if (error instanceof BlogRepositoryError) {
        if (
            error.statusCode >= 400
            && error.statusCode < 500
        ) {
            return new BlogServiceError(
                error.message,

                error.statusCode,

                error.code,

                error.details,
            );
        }

        const serviceError =
            new BlogServiceError(
                'Unable to retrieve blog information.',

                500,

                'BLOG_REPOSITORY_ERROR',
            );

        serviceError.cause = error;

        return serviceError;
    }

    const serviceError =
        new BlogServiceError(
            'An unexpected blog service error occurred.',

            500,

            'BLOG_SERVICE_ERROR',
        );

    serviceError.cause = error;

    return serviceError;
}

/* =========================================================
   EXECUTE SERVICE OPERATION
========================================================= */

async function executeServiceOperation(operation) {
    try {
        return await operation();
    } catch (error) {
        throw normalizeServiceError(error);
    }
}

/* =========================================================
   TEXT NORMALIZATION
========================================================= */

function normalizeText(value) {
    if (
        typeof value !== 'string'
        && typeof value !== 'number'
        && typeof value !== 'bigint'
    ) {
        return '';
    }

    return String(value).trim();
}

/* =========================================================
   IDENTIFIER NORMALIZATION
========================================================= */

function normalizeIdentifier(value) {
    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        return '';
    }

    return normalizeText(value);
}

/* =========================================================
   SLUG NORMALIZATION
========================================================= */

function normalizeSlug(value) {
    return normalizeText(value)
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '');
}

/* =========================================================
   NUMBER NORMALIZATION
========================================================= */

function normalizeNumber(
    value,
    fallback = null,
) {
    if (
        value === null
        || value === undefined
        || value === ''
        || typeof value === 'boolean'
    ) {
        return fallback;
    }

    if (
        typeof value !== 'number'
        && typeof value !== 'string'
    ) {
        return fallback;
    }

    const number = Number(value);

    return Number.isFinite(number)
        ? number
        : fallback;
}

/* =========================================================
   NON-NEGATIVE NUMBER NORMALIZATION
========================================================= */

function normalizeNonNegativeNumber(
    value,
    fallback = null,
) {
    const number = normalizeNumber(
        value,
    );

    if (
        number === null
        || number < 0
    ) {
        return fallback;
    }

    return number;
}

/* =========================================================
   INTEGER NORMALIZATION
========================================================= */

function normalizeInteger(
    value,
    fallback = 0,
    minimum = 0,
) {
    const number =
        normalizeNumber(value);

    if (
        number === null
        || !Number.isSafeInteger(number)
        || number < minimum
    ) {
        return fallback;
    }

    return number;
}

/* =========================================================
   BOOLEAN NORMALIZATION
========================================================= */

function normalizeBoolean(
    value,
    fallback = null,
) {
    if (typeof value === 'boolean') {
        return value;
    }

    if (
        value === 1
        || value === '1'
    ) {
        return true;
    }

    if (
        value === 0
        || value === '0'
    ) {
        return false;
    }

    if (typeof value === 'string') {
        const normalized =
            value.trim().toLowerCase();

        if (normalized === 'true') {
            return true;
        }

        if (normalized === 'false') {
            return false;
        }
    }

    return fallback;
}

/* =========================================================
   DATE NORMALIZATION

   Database timestamps without timezone information
   are interpreted as UTC.
========================================================= */

function normalizeDate(value) {
    if (
        value === null
        || value === undefined
        || value === ''
    ) {
        return null;
    }

    let date;

    if (value instanceof Date) {
        date = value;
    } else if (typeof value === 'string') {
        let normalized = value.trim();

        if (
            /^\d{4}-\d{2}-\d{2}$/.test(
                normalized,
            )
        ) {
            normalized += 'T00:00:00Z';
        } else if (
            /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(
                normalized,
            )
        ) {
            normalized =
                normalized.replace(' ', 'T')
                + 'Z';
        }

        date = new Date(normalized);
    } else {
        return null;
    }

    if (
        !Number.isFinite(date.getTime())
    ) {
        return null;
    }

    return date.toISOString();
}

/* =========================================================
   IMAGE URL NORMALIZATION

   Supports:
   - HTTPS URLs
   - HTTP URLs
   - Root-relative application paths
   - Relative image paths

   Rejects unsupported URL protocols.
========================================================= */

function normalizeImage(value) {
    const raw =
        typeof value === 'string'
            ? value
            : (
                value?.url
                ?? value?.src
                ?? value?.imageUrl
                ?? value?.path
            );

    const image = normalizeText(raw);

    if (!image) {
        return '';
    }

    if (
        /[\x00-\x20\x7F\\]/u.test(image)
        || image.startsWith('//')
    ) {
        return '';
    }

    if (
        /^[a-z][a-z0-9+.-]*:/i.test(image)
    ) {
        try {
            const url = new URL(image);

            if (
                !['https:', 'http:'].includes(
                    url.protocol,
                )
                || url.username
                || url.password
            ) {
                return '';
            }

            return url.href;
        } catch {
            return '';
        }
    }

    return image;
}

/* =========================================================
   JSON NORMALIZATION
========================================================= */

function parseJson(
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
        return parseJson(
            value.toString('utf8'),

            fallback,
        );
    }

    if (typeof value === 'object') {
        return value;
    }

    if (typeof value !== 'string') {
        return fallback;
    }

    try {
        return JSON.parse(value);
    } catch {
        return fallback;
    }
}

/* =========================================================
   OBJECT NORMALIZATION
========================================================= */

function isObject(value) {
    return (
        value !== null
        && typeof value === 'object'
        && !Array.isArray(value)
    );
}

/* =========================================================
   LOOKUP COUNT NORMALIZATION
========================================================= */

function normalizeLookupCount(raw) {
    return normalizeNonNegativeNumber(
        raw?.count
        ?? raw?.articleCount
        ?? raw?.article_count,
    );
}

/* =========================================================
   CATEGORY NORMALIZATION
========================================================= */

export function normalizeBlogCategory(raw) {
    if (typeof raw === 'string') {
        raw = {
            name: raw,
        };
    }

    if (!isObject(raw)) {
        return null;
    }

    if (
        normalizeBoolean(
            raw.isActive
            ?? raw.is_active,
        ) === false
    ) {
        return null;
    }

    const name = normalizeText(
        raw.name
        ?? raw.label
        ?? raw.title,
    );

    if (!name) {
        return null;
    }

    const slug =
        normalizeText(
            raw.slug
            ?? raw.value,
        )
        || normalizeSlug(name);

    if (!slug) {
        return null;
    }

    const count =
        normalizeLookupCount(raw);

    return {
        id:
            normalizeIdentifier(raw.id),

        name,

        label: name,

        slug,

        value: slug,

        description:
            normalizeText(
                raw.description,
            ),

        image:
            normalizeImage(
                raw.image
                ?? raw.coverImage,
            ),

        count,

        articleCount: count,

        isActive: true,

        sortOrder:
            normalizeInteger(
                raw.sortOrder
                ?? raw.sort_order,
            ),

        createdAt:
            normalizeDate(
                raw.createdAt
                ?? raw.created_at,
            ),
    };
}

/* =========================================================
   AUTHOR NORMALIZATION
========================================================= */

export function normalizeBlogAuthor(raw) {
    if (typeof raw === 'string') {
        raw = {
            name: raw,
        };
    }

    if (!isObject(raw)) {
        return null;
    }

    const name =
        normalizeText(
            raw.name
            ?? raw.fullName
            ?? raw.full_name
            ?? raw.label,
        )
        || [
            normalizeText(
                raw.firstName
                ?? raw.first_name,
            ),

            normalizeText(
                raw.lastName
                ?? raw.last_name,
            ),
        ]
            .filter(Boolean)
            .join(' ');

    if (!name) {
        return null;
    }

    const slug =
        normalizeText(
            raw.slug
            ?? raw.value,
        )
        || normalizeSlug(name);

    if (!slug) {
        return null;
    }

    const count =
        normalizeLookupCount(raw);

    return {
        id:
            normalizeIdentifier(
                raw.id,
            )
            || slug,

        name,

        label: name,

        slug,

        value: slug,

        image:
            normalizeImage(
                raw.image
                ?? raw.avatar
                ?? raw.profileImage
                ?? raw.profile_image,
            ),

        role:
            normalizeText(
                raw.role
                ?? raw.position
                ?? raw.title,
            ),

        biography:
            normalizeText(
                raw.biography
                ?? raw.bio
                ?? raw.description,
            ),

        count,

        articleCount: count,

        latestPublication:
            normalizeDate(
                raw.latestPublication
                ?? raw.latest_publication,
            ),
    };
}

/* =========================================================
   TAG NORMALIZATION
========================================================= */

export function normalizeBlogTag(raw) {
    if (typeof raw === 'string') {
        raw = {
            name: raw,
        };
    }

    if (!isObject(raw)) {
        return null;
    }

    const name = normalizeText(
        raw.name
        ?? raw.label
        ?? raw.title
        ?? raw.slug,
    );

    if (!name) {
        return null;
    }

    const slug =
        normalizeText(
            raw.slug
            ?? raw.value,
        )
        || normalizeSlug(name);

    if (!slug) {
        return null;
    }

    const count =
        normalizeLookupCount(raw);

    return {
        id:
            normalizeIdentifier(
                raw.id,
            )
            || slug,

        name,

        label: name,

        slug,

        value: slug,

        count,

        articleCount: count,
    };
}

/* =========================================================
   LOOKUP COLLECTION NORMALIZATION
========================================================= */

function normalizeLookupCollection(
    source,
    normalizer,
) {
    if (!Array.isArray(source)) {
        throw new BlogServiceError(
            'The repository returned an invalid lookup collection.',

            500,

            'INVALID_BLOG_LOOKUP_RESPONSE',
        );
    }

    const seen = new Set();

    const result = [];

    for (const entry of source) {
        const item =
            normalizer(entry);

        if (
            !item
            || !item.slug
            || seen.has(item.slug)
        ) {
            continue;
        }

        seen.add(item.slug);

        result.push(item);
    }

    return result;
}

/* =========================================================
   ARTICLE TAG COLLECTION
========================================================= */

export function normalizeArticleTags(raw) {
    let source = raw;

    if (typeof source === 'string') {
        const parsed =
            parseJson(source);

        source =
            Array.isArray(parsed)
                ? parsed
                : source.split(',');
    }

    if (!Array.isArray(source)) {
        return [];
    }

    return normalizeLookupCollection(
        source,

        normalizeBlogTag,
    );
}

/* =========================================================
   NORMALIZE LIST ITEM
========================================================= */

function normalizeListItem(value) {
    if (typeof value === 'string') {
        return normalizeText(value);
    }

    return normalizeText(
        value?.text
        ?? value?.content
        ?? value?.value,
    );
}

/* =========================================================
   NORMALIZE INDIVIDUAL CONTENT BLOCK
========================================================= */

function normalizeContentBlock(raw) {
    if (typeof raw === 'string') {
        raw = {
            type: 'paragraph',

            text: raw,
        };
    }

    if (!isObject(raw)) {
        return null;
    }

    const type =
        normalizeText(raw.type)
            .toLowerCase()
        || 'paragraph';

    const text = normalizeText(
        raw.text
        ?? raw.content
        ?? raw.value,
    );

    /* -------------------------------------------------
       HEADINGS
    ------------------------------------------------- */

    if (
        [
            'heading',
            'h2',
            'h3',
            'h4',
        ].includes(type)
    ) {
        if (!text) {
            return null;
        }

        const level = Number(
            raw.level
            ?? type.slice(1),
        );

        return {
            type: 'heading',

            level:
                [2, 3, 4].includes(level)
                    ? level
                    : 2,

            text,
        };
    }

    /* -------------------------------------------------
       PARAGRAPHS
    ------------------------------------------------- */

    if (
        [
            'paragraph',
            'text',
            'p',
        ].includes(type)
    ) {
        return text
            ? {
                type: 'paragraph',

                text,
            }
            : null;
    }

    /* -------------------------------------------------
       QUOTATIONS
    ------------------------------------------------- */

    if (
        [
            'quote',
            'blockquote',
        ].includes(type)
    ) {
        return text
            ? {
                type: 'quote',

                text,

                attribution:
                    normalizeText(
                        raw.attribution
                        ?? raw.author,
                    ),
            }
            : null;
    }

    /* -------------------------------------------------
       LISTS
    ------------------------------------------------- */

    if (
        [
            'list',
            'ordered_list',
            'unordered_list',
            'ol',
            'ul',
        ].includes(type)
    ) {
        const items =
            Array.isArray(raw.items)
                ? raw.items
                    .map(normalizeListItem)
                    .filter(Boolean)
                : [];

        if (items.length === 0) {
            return null;
        }

        const ordered =
            type === 'ordered_list'
            || type === 'ol'
            || raw.style === 'ordered'
            || normalizeBoolean(
                raw.ordered,
                false,
            );

        return {
            type: 'list',

            ordered,

            style:
                ordered
                    ? 'ordered'
                    : 'unordered',

            items,
        };
    }

    /* -------------------------------------------------
       IMAGES
    ------------------------------------------------- */

    if (
        [
            'image',
            'figure',
        ].includes(type)
    ) {
        const image = normalizeImage(
            raw.url
            ?? raw.src
            ?? raw.image
            ?? raw.imageUrl,
        );

        if (!image) {
            return null;
        }

        return {
            type: 'image',

            url: image,

            src: image,

            image,

            alt:
                normalizeText(
                    raw.alt
                    ?? raw.imageAlt,
                ),

            caption:
                normalizeText(
                    raw.caption
                    ?? raw.imageCaption,
                ),
        };
    }

    /* -------------------------------------------------
       DIVIDERS
    ------------------------------------------------- */

    if (
        [
            'divider',
            'separator',
            'hr',
        ].includes(type)
    ) {
        return {
            type: 'divider',
        };
    }

    /* -------------------------------------------------
       UNSUPPORTED TEXT BLOCK FALLBACK
    ------------------------------------------------- */

    return text
        ? {
            type: 'paragraph',

            text,
        }
        : null;
}

/* =========================================================
   STRUCTURED ARTICLE CONTENT

   Supports:
   - Plain text
   - JSON arrays
   - Serialized JSON
   - Objects containing blocks
   - Objects containing sections

   Text is returned as text, not executable HTML.
========================================================= */

export function normalizeContentBlocks(raw) {
    let source = raw;

    if (Buffer.isBuffer(source)) {
        source =
            source.toString('utf8');
    }

    if (typeof source === 'string') {
        const parsed =
            parseJson(source);

        if (
            Array.isArray(parsed)
            || isObject(parsed)
        ) {
            source = parsed;
        }
    }

    if (isObject(source)) {
        source =
            source.blocks
            ?? source.sections
            ?? source.contentBlocks
            ?? source.content
            ?? (
                source.type
                    ? [source]
                    : []
            );
    }

    if (typeof source === 'string') {
        source = source
            .split(/\n\s*\n/)
            .map((text) => ({
                type: 'paragraph',

                text,
            }));
    }

    if (!Array.isArray(source)) {
        return [];
    }

    return source
        .map(normalizeContentBlock)
        .filter(Boolean);
}

/* =========================================================
   EXTRACT TEXT FROM CONTENT BLOCKS
========================================================= */

function extractContentText(blocks) {
    if (!Array.isArray(blocks)) {
        return '';
    }

    const parts = [];

    for (const block of blocks) {
        if (block.text) {
            parts.push(block.text);
        }

        if (Array.isArray(block.items)) {
            parts.push(
                ...block.items,
            );
        }

        if (block.caption) {
            parts.push(
                block.caption,
            );
        }
    }

    return parts
        .filter(Boolean)
        .join(' ')
        .trim();
}

/* =========================================================
   READING TIME ESTIMATION
========================================================= */

export function calculateReadingTime(
    contentBlocks,
) {
    const text =
        extractContentText(
            contentBlocks,
        );

    if (!text) {
        return null;
    }

    const wordCount =
        text.split(/\s+/).length;

    return Math.max(
        1,

        Math.ceil(
            wordCount
            / BLOG_SERVICE_LIMITS.WORDS_PER_MINUTE,
        ),
    );
}

/* =========================================================
   STORED READING TIME NORMALIZATION
========================================================= */

function normalizeReadingTime(value) {
    if (typeof value === 'string') {
        const match =
            value.trim().match(
                /^(\d+(?:\.\d+)?)\s*(?:min(?:ute)?s?(?:\s+read)?)?$/i,
            );

        if (!match) {
            return null;
        }

        value = match[1];
    }

    const minutes =
        normalizeNumber(value);

    if (
        minutes === null
        || minutes <= 0
    ) {
        return null;
    }

    return Math.ceil(minutes);
}

/* =========================================================
   ARTICLE EXCERPT GENERATION
========================================================= */

function generateExcerpt(
    contentBlocks,
    maximumLength =
    BLOG_SERVICE_LIMITS.DEFAULT_EXCERPT_LENGTH,
) {
    const firstParagraph =
        contentBlocks.find(
            (block) =>
                block.type === 'paragraph'
                && block.text,
        );

    const text =
        normalizeText(
            firstParagraph?.text,
        )
        || extractContentText(
            contentBlocks,
        );

    if (
        !text
        || text.length <= maximumLength
    ) {
        return text;
    }

    const truncated =
        text.slice(
            0,
            maximumLength - 1,
        );

    const lastSpace =
        truncated.lastIndexOf(' ');

    return (
        lastSpace > maximumLength * 0.7
            ? truncated.slice(0, lastSpace)
            : truncated
    ).trimEnd() + '…';
}

/* =========================================================
   PUBLIC ARTICLE VISIBILITY

   The repository already applies publication
   conditions. This provides a second layer of
   protection against accidental exposure.
========================================================= */

export function isPublicArticle(raw) {
    if (!isObject(raw)) {
        return false;
    }

    const status =
        normalizeText(raw.status)
            .toLowerCase();

    if (
        HIDDEN_STATUSES.has(status)
        || status !== 'published'
    ) {
        return false;
    }

    if (
        normalizeBoolean(
            raw.isPublished
            ?? raw.is_published,
        ) === false
    ) {
        return false;
    }

    if (
        normalizeBoolean(
            raw.isVisible
            ?? raw.is_visible,
        ) === false
    ) {
        return false;
    }

    if (
        normalizeBoolean(
            raw.category?.isActive
            ?? raw.category?.is_active,
        ) === false
    ) {
        return false;
    }

    const publishedAt =
        normalizeDate(
            raw.publishedAt
            ?? raw.published_at
            ?? raw.publicationDate
            ?? raw.date,
        );

    if (!publishedAt) {
        return false;
    }

    return (
        Date.parse(publishedAt)
        <= Date.now()
    );
}

/* =========================================================
   ARTICLE SEO NORMALIZATION

   Missing metadata remains empty because the
   current database has no dedicated SEO columns.
========================================================= */

function normalizeArticleSeo(raw) {
    const seo =
        isObject(raw.seo)
            ? raw.seo
            : {};

    return {
        title:
            normalizeText(
                seo.title
                ?? raw.metaTitle
                ?? raw.meta_title,
            ),

        description:
            normalizeText(
                seo.description
                ?? raw.metaDescription
                ?? raw.meta_description,
            ),

        image:
            normalizeImage(
                seo.image
                ?? raw.ogImage
                ?? raw.og_image,
            ),

        keywords:
            Array.isArray(seo.keywords)
                ? seo.keywords
                    .map(normalizeText)
                    .filter(Boolean)
                : [],
    };
}

/* =========================================================
   ARTICLE RESPONSE NORMALIZATION
========================================================= */

export function normalizeArticle(raw) {
    if (!isPublicArticle(raw)) {
        return null;
    }

    const id = normalizeIdentifier(
        raw.id
        ?? raw.publicId
        ?? raw.public_id,
    );

    const title = normalizeText(
        raw.title
        ?? raw.name,
    );

    const slug = normalizeText(
        raw.slug,
    );

    if (
        !id
        || !title
        || !slug
    ) {
        return null;
    }

    /* -------------------------------------------------
       CATEGORY
    ------------------------------------------------- */

    const category =
        normalizeBlogCategory(
            raw.category
            ?? (
                raw.categoryName
                    || raw.category_name
                    ? {
                        id:
                            raw.categoryId
                            ?? raw.category_id,

                        name:
                            raw.categoryName
                            ?? raw.category_name,

                        slug:
                            raw.categorySlug
                            ?? raw.category_slug,
                    }
                    : null
            ),
        );

    /* -------------------------------------------------
       AUTHOR
    ------------------------------------------------- */

    const author =
        normalizeBlogAuthor(
            raw.author
            ?? (
                raw.authorName
                    ? {
                        name:
                            raw.authorName,

                        slug:
                            raw.authorSlug,

                        image:
                            raw.authorImage,

                        biography:
                            raw.authorBiography,
                    }
                    : null
            ),
        );

    /* -------------------------------------------------
       ARTICLE IMAGE
    ------------------------------------------------- */

    const image =
        normalizeImage(
            raw.featuredImage
            ?? raw.featured_image
            ?? raw.coverImage
            ?? raw.cover_image
            ?? raw.image
            ?? raw.imageUrl
            ?? raw.image_url,
        );

    const imageAlt =
        normalizeText(
            raw.imageAlt
            ?? raw.image_alt
            ?? raw.featuredImage?.alt,
        );

    const imageCaption =
        normalizeText(
            raw.imageCaption
            ?? raw.image_caption
            ?? raw.featuredImage?.caption,
        );

    /* -------------------------------------------------
       ARTICLE CONTENT
    ------------------------------------------------- */

    const contentBlocks =
        normalizeContentBlocks(
            raw.contentBlocks
            ?? raw.content_blocks
            ?? raw.blocks
            ?? raw.content
            ?? raw.body
            ?? raw.sections,
        );

    /* -------------------------------------------------
       EXCERPT
    ------------------------------------------------- */

    const excerpt =
        normalizeText(
            raw.excerpt
            ?? raw.summary
            ?? raw.shortDescription
            ?? raw.description,
        )
        || generateExcerpt(
            contentBlocks,
        );

    /* -------------------------------------------------
       PUBLICATION DATES
    ------------------------------------------------- */

    const publishedAt =
        normalizeDate(
            raw.publishedAt
            ?? raw.published_at
            ?? raw.publicationDate
            ?? raw.date,
        );

    const createdAt =
        normalizeDate(
            raw.createdAt
            ?? raw.created_at,
        );

    const updatedAt =
        normalizeDate(
            raw.updatedAt
            ?? raw.updated_at,
        );

    /* -------------------------------------------------
       READING TIME
    ------------------------------------------------- */

    const readingTimeMinutes =
        normalizeReadingTime(
            raw.readingTimeMinutes
            ?? raw.reading_time_minutes
            ?? raw.readingTime,
        )
        ?? calculateReadingTime(
            contentBlocks,
        );

    /* -------------------------------------------------
       FEATURED STATUS
    ------------------------------------------------- */

    const featured =
        normalizeBoolean(
            raw.featured
            ?? raw.isFeatured
            ?? raw.is_featured,

            false,
        );

    /* -------------------------------------------------
       ARTICLE ANALYTICS

       Zero is a frontend compatibility default.
       Real view counts are not currently stored.
    ------------------------------------------------- */

    const viewCount =
        normalizeInteger(
            raw.viewCount
            ?? raw.view_count
            ?? raw.views,

            0,

            0,
        );

    /* -------------------------------------------------
       NORMALIZED ARTICLE
    ------------------------------------------------- */

    return {
        id,

        slug,

        title,

        excerpt,

        description: excerpt,

        summary: excerpt,

        categoryId:
            category?.id
            || normalizeIdentifier(
                raw.categoryId
                ?? raw.category_id,
            )
            || null,

        category,

        categoryName:
            category?.name ?? '',

        categorySlug:
            category?.slug ?? '',

        author,

        authorName:
            author?.name ?? '',

        authorSlug:
            author?.slug ?? '',

        image,

        imageUrl: image,

        coverImage: image,

        featuredImage:
            image
                ? {
                    url: image,

                    alt: imageAlt,

                    caption: imageCaption,
                }
                : null,

        imageAlt,

        imageCaption,

        publishedAt,

        createdAt,

        updatedAt,

        date: publishedAt,

        readingTimeMinutes,

        readingTime:
            readingTimeMinutes,

        contentBlocks,

        content:
            contentBlocks,

        tags:
            normalizeArticleTags(
                raw.tags,
            ),

        featured,

        isFeatured: featured,

        isPublished: true,

        isVisible: true,

        status: 'published',

        viewCount,

        views: viewCount,

        sortOrder:
            normalizeInteger(
                raw.sortOrder
                ?? raw.sort_order,
            ),

        seo:
            normalizeArticleSeo(raw),

        settings: {},
    };
}

/* =========================================================
   ARTICLE COLLECTION NORMALIZATION
========================================================= */

export function normalizeArticles(source) {
    if (!Array.isArray(source)) {
        throw new BlogServiceError(
            'The repository returned an invalid article collection.',

            500,

            'INVALID_ARTICLE_COLLECTION',
        );
    }

    const seenIds = new Set();

    const seenSlugs = new Set();

    const articles = [];

    for (const entry of source) {
        const article =
            normalizeArticle(entry);

        if (
            !article
            || seenIds.has(article.id)
            || seenSlugs.has(article.slug)
        ) {
            continue;
        }

        seenIds.add(article.id);

        seenSlugs.add(article.slug);

        articles.push(article);
    }

    return articles;
}

/* =========================================================
   PAGINATION NORMALIZATION
========================================================= */

function normalizePagination(
    pagination,
    query,
) {
    if (!isObject(pagination)) {
        throw new BlogServiceError(
            'The repository returned invalid pagination information.',

            500,

            'INVALID_BLOG_PAGINATION',
        );
    }

    const page = normalizeInteger(
        pagination.page,

        null,

        1,
    );

    const limit = normalizeInteger(
        pagination.limit,

        null,

        1,
    );

    const total = normalizeInteger(
        pagination.total,

        null,

        0,
    );

    if (
        page === null
        || limit === null
        || total === null
        || page !== query.page
        || limit !== query.limit
    ) {
        throw new BlogServiceError(
            'The repository returned inconsistent pagination information.',

            500,

            'INVALID_BLOG_PAGINATION',
        );
    }

    const totalPages =
        Math.ceil(total / limit);

    return {
        page,

        limit,

        total,

        totalPages,

        hasNextPage:
            page < totalPages,

        hasPreviousPage:
            page > 1,
    };
}

/* =========================================================
   ARTICLE NOT FOUND ERROR
========================================================= */

function createArticleNotFoundError() {
    return new BlogServiceError(
        'Blog article not found.',

        404,

        'BLOG_ARTICLE_NOT_FOUND',
    );
}

/* =========================================================
   REQUIRE NORMALIZED ARTICLE
========================================================= */

function requireNormalizedArticle(raw) {
    if (!raw) {
        throw createArticleNotFoundError();
    }

    const article =
        normalizeArticle(raw);

    if (!article) {
        throw createArticleNotFoundError();
    }

    return article;
}

/* =========================================================
   GET PUBLIC ARTICLES

   GET /api/v1/blog/articles
========================================================= */

export async function getArticles(
    options = {},
) {
    return executeServiceOperation(
        async () => {
            const query =
                validateListArticlesQuery(
                    options,
                );

            const result =
                await listArticlesWithPagination(
                    query,
                );

            if (!isObject(result)) {
                throw new BlogServiceError(
                    'The repository returned an invalid article response.',

                    500,

                    'INVALID_ARTICLE_RESPONSE',
                );
            }

            const items =
                normalizeArticles(
                    result.items,
                );

            const pagination =
                normalizePagination(
                    result.pagination,

                    query,
                );

            if (
                items.length > pagination.limit
                || items.length > pagination.total
            ) {
                throw new BlogServiceError(
                    'The article collection exceeds its pagination boundaries.',

                    500,

                    'INVALID_ARTICLE_PAGINATION',
                );
            }

            return {
                items,

                pagination,
            };
        },
    );
}

/* =========================================================
   GET ARTICLE BY SLUG

   GET /api/v1/blog/articles/:slug
========================================================= */

export async function getArticleBySlug(
    slug,
) {
    return executeServiceOperation(
        async () => {
            const normalizedSlug =
                validateArticleSlug(
                    slug,
                );

            const result =
                await findArticleBySlug(
                    normalizedSlug,
                );

            return requireNormalizedArticle(
                result,
            );
        },
    );
}

/* =========================================================
   GET ARTICLE BY ID

   GET /api/v1/blog/articles/id/:id
========================================================= */

export async function getArticleById(
    id,
) {
    return executeServiceOperation(
        async () => {
            const articleId =
                validateArticleId(id);

            const result =
                await findArticleById(
                    articleId,
                );

            return requireNormalizedArticle(
                result,
            );
        },
    );
}

/* =========================================================
   GET FEATURED ARTICLES
========================================================= */

export async function getFeaturedArticles(
    limit =
    BLOG_SERVICE_LIMITS.DEFAULT_FEATURED_LIMIT,

    options = {},
) {
    const result = await getArticles({
        ...options,

        page: 1,

        limit,

        featured: true,

        sort: 'featured',
    });

    return result.items;
}

/* =========================================================
   GET LATEST ARTICLES
========================================================= */

export async function getLatestArticles(
    limit =
    BLOG_SERVICE_LIMITS.DEFAULT_LATEST_LIMIT,

    options = {},
) {
    const result = await getArticles({
        ...options,

        page: 1,

        limit,

        sort: 'newest',
    });

    return result.items;
}

/* =========================================================
   GET POPULAR ARTICLES

   The repository currently uses publication date
   as a fallback until article analytics exist.
========================================================= */

export async function getPopularArticles(
    limit =
    BLOG_SERVICE_LIMITS.DEFAULT_POPULAR_LIMIT,

    options = {},
) {
    const result = await getArticles({
        ...options,

        page: 1,

        limit,

        sort: 'popular',
    });

    return result.items;
}

/* =========================================================
   SEARCH ARTICLES
========================================================= */

export async function searchArticles(
    search,
    options = {},
) {
    return executeServiceOperation(
        async () => {
            const normalizedSearch =
                validateArticleSearch(
                    search,
                );

            return getArticles({
                ...options,

                search:
                    normalizedSearch,
            });
        },
    );
}

/* =========================================================
   GET ARTICLES BY CATEGORY
========================================================= */

export async function getArticlesByCategory(
    category,
    options = {},
) {
    return executeServiceOperation(
        async () => {
            const identifier =
                articleCategoryFilterSchema.parse(
                    category,
                );

            if (!identifier) {
                throw new BlogServiceError(
                    'A blog category is required.',

                    400,

                    'BLOG_CATEGORY_REQUIRED',
                );
            }

            return getArticles({
                ...options,

                category:
                    identifier,
            });
        },
    );
}

/* =========================================================
   GET ARTICLES BY AUTHOR
========================================================= */

export async function getArticlesByAuthor(
    author,
    options = {},
) {
    return executeServiceOperation(
        async () => {
            const identifier =
                articleAuthorFilterSchema.parse(
                    author,
                );

            if (!identifier) {
                throw new BlogServiceError(
                    'A blog author is required.',

                    400,

                    'BLOG_AUTHOR_REQUIRED',
                );
            }

            return getArticles({
                ...options,

                author:
                    identifier,
            });
        },
    );
}

/* =========================================================
   GET ARTICLES BY TAG
========================================================= */

export async function getArticlesByTag(
    tag,
    options = {},
) {
    return executeServiceOperation(
        async () => {
            const identifier =
                articleTagFilterSchema.parse(
                    tag,
                );

            if (!identifier) {
                throw new BlogServiceError(
                    'An article tag is required.',

                    400,

                    'BLOG_TAG_REQUIRED',
                );
            }

            return getArticles({
                ...options,

                tag:
                    identifier,
            });
        },
    );
}

/* =========================================================
   GET ARTICLES BY READING TIME
========================================================= */

export async function getArticlesByReadingTime(
    minReadingTime,
    maxReadingTime,
    options = {},
) {
    return getArticles({
        ...options,

        minReadingTime,

        maxReadingTime,
    });
}

/* =========================================================
   GET ARTICLES BY PUBLICATION PERIOD
========================================================= */

export async function getArticlesByPublicationPeriod(
    publicationPeriod,
    options = {},
) {
    return getArticles({
        ...options,

        publicationPeriod,
    });
}

/* =========================================================
   GET ARTICLES BY PUBLICATION DATE RANGE
========================================================= */

export async function getArticlesByDateRange(
    publishedFrom,
    publishedTo,
    options = {},
) {
    return getArticles({
        ...options,

        publishedFrom,

        publishedTo,
    });
}

/* =========================================================
   GET BLOG CATEGORIES

   GET /api/v1/blog/categories
========================================================= */

export async function getBlogCategories() {
    return executeServiceOperation(
        async () => {
            const result =
                await listBlogCategories();

            return normalizeLookupCollection(
                result,

                normalizeBlogCategory,
            );
        },
    );
}

/* =========================================================
   GET BLOG AUTHORS

   GET /api/v1/blog/authors
========================================================= */

export async function getBlogAuthors() {
    return executeServiceOperation(
        async () => {
            const result =
                await listBlogAuthors();

            return normalizeLookupCollection(
                result,

                normalizeBlogAuthor,
            );
        },
    );
}

/* =========================================================
   GET BLOG TAGS

   GET /api/v1/blog/tags
========================================================= */

export async function getBlogTags() {
    return executeServiceOperation(
        async () => {
            const result =
                await listBlogTags();

            return normalizeLookupCollection(
                result,

                normalizeBlogTag,
            );
        },
    );
}

/* =========================================================
   LOOKUP IDENTIFIER MATCHING

   Supports:
   - ID
   - Name
   - Slug
   - Label
   - Value
========================================================= */

function matchesLookup(
    item,
    identifier,
) {
    const requested =
        normalizeIdentifier(
            identifier,
        ).toLowerCase();

    if (!requested) {
        return false;
    }

    const requestedSlug =
        normalizeSlug(requested);

    const values = [
        item.id,

        item.name,

        item.slug,

        item.label,

        item.value,
    ]
        .map(
            (value) =>
                normalizeIdentifier(value)
                    .toLowerCase(),
        )
        .filter(Boolean);

    return values.some(
        (value) =>
            value === requested
            || (
                requestedSlug
                && normalizeSlug(value)
                === requestedSlug
            ),
    );
}

/* =========================================================
   GET INDIVIDUAL BLOG CATEGORY
========================================================= */

export async function getBlogCategory(
    identifier,
) {
    return executeServiceOperation(
        async () => {
            const normalizedIdentifier =
                articleCategoryFilterSchema.parse(
                    identifier,
                );

            if (!normalizedIdentifier) {
                throw new BlogServiceError(
                    'A blog category identifier is required.',

                    400,

                    'BLOG_CATEGORY_REQUIRED',
                );
            }

            const categories =
                await getBlogCategories();

            const category =
                categories.find(
                    (item) =>
                        matchesLookup(
                            item,

                            normalizedIdentifier,
                        ),
                );

            if (!category) {
                throw new BlogServiceError(
                    'Blog category not found.',

                    404,

                    'BLOG_CATEGORY_NOT_FOUND',
                );
            }

            return category;
        },
    );
}

/* =========================================================
   GET INDIVIDUAL BLOG AUTHOR
========================================================= */

export async function getBlogAuthor(
    identifier,
) {
    return executeServiceOperation(
        async () => {
            const normalizedIdentifier =
                articleAuthorFilterSchema.parse(
                    identifier,
                );

            if (!normalizedIdentifier) {
                throw new BlogServiceError(
                    'A blog author identifier is required.',

                    400,

                    'BLOG_AUTHOR_REQUIRED',
                );
            }

            const authors =
                await getBlogAuthors();

            const author =
                authors.find(
                    (item) =>
                        matchesLookup(
                            item,

                            normalizedIdentifier,
                        ),
                );

            if (!author) {
                throw new BlogServiceError(
                    'Blog author not found.',

                    404,

                    'BLOG_AUTHOR_NOT_FOUND',
                );
            }

            return author;
        },
    );
}

/* =========================================================
   GET INDIVIDUAL BLOG TAG
========================================================= */

export async function getBlogTag(
    identifier,
) {
    return executeServiceOperation(
        async () => {
            const normalizedIdentifier =
                articleTagFilterSchema.parse(
                    identifier,
                );

            if (!normalizedIdentifier) {
                throw new BlogServiceError(
                    'A blog tag identifier is required.',

                    400,

                    'BLOG_TAG_REQUIRED',
                );
            }

            const tags =
                await getBlogTags();

            const tag =
                tags.find(
                    (item) =>
                        matchesLookup(
                            item,

                            normalizedIdentifier,
                        ),
                );

            if (!tag) {
                throw new BlogServiceError(
                    'Blog tag not found.',

                    404,

                    'BLOG_TAG_NOT_FOUND',
                );
            }

            return tag;
        },
    );
}

/* =========================================================
   GET COMBINED BLOG LOOKUPS
========================================================= */

export async function getBlogLookups() {
    return executeServiceOperation(
        async () => {
            const [
                categories,

                authors,

                tags,
            ] = await Promise.all([
                getBlogCategories(),

                getBlogAuthors(),

                getBlogTags(),
            ]);

            return {
                categories,

                authors,

                tags,
            };
        },
    );
}

/* =========================================================
   NORMALIZE RELATED ARTICLE COLLECTION
========================================================= */

function normalizeRelatedArticles(
    source,
    article,
    limit,
) {
    return normalizeArticles(source)
        .filter(
            (item) =>
                item.id !== article.id
                && item.slug !== article.slug,
        )
        .slice(
            0,

            limit,
        );
}

/* =========================================================
   GET RELATED ARTICLES

   GET /api/v1/blog/articles/:slug/related
========================================================= */

export async function getRelatedArticles(
    slug,
    limit = undefined,
) {
    return executeServiceOperation(
        async () => {
            const normalizedSlug =
                validateArticleSlug(
                    slug,
                );

            const normalizedLimit =
                validateRelatedArticlesLimit(
                    limit,
                );

            const source =
                await findArticleBySlug(
                    normalizedSlug,
                );

            const article =
                requireNormalizedArticle(
                    source,
                );

            const articleId =
                validateArticleId(
                    article.id,
                );

            const related =
                await findRelatedArticles(
                    articleId,

                    normalizedLimit,
                );

            return normalizeRelatedArticles(
                related,

                article,

                normalizedLimit,
            );
        },
    );
}

/* =========================================================
   GET RELATED ARTICLES BY ID

   Internal service convenience function.
========================================================= */

export async function getRelatedArticlesById(
    id,
    limit = undefined,
) {
    return executeServiceOperation(
        async () => {
            const articleId =
                validateArticleId(id);

            const normalizedLimit =
                validateRelatedArticlesLimit(
                    limit,
                );

            const source =
                await findArticleById(
                    articleId,
                );

            const article =
                requireNormalizedArticle(
                    source,
                );

            const related =
                await findRelatedArticles(
                    articleId,

                    normalizedLimit,
                );

            return normalizeRelatedArticles(
                related,

                article,

                normalizedLimit,
            );
        },
    );
}

/* =========================================================
   GET BLOG STATISTICS

   Internal statistics based on published articles.
========================================================= */

export async function getBlogStatistics() {
    return executeServiceOperation(
        async () => {
            const statistics =
                await getRepositoryStatistics();

            if (!isObject(statistics)) {
                throw new BlogServiceError(
                    'The repository returned invalid blog statistics.',

                    500,

                    'INVALID_BLOG_STATISTICS',
                );
            }

            const averageReadingTime =
                normalizeNonNegativeNumber(
                    statistics.averageReadingTime,

                    0,
                );

            return {
                totalArticles:
                    normalizeInteger(
                        statistics.totalArticles,
                    ),

                featuredArticles:
                    normalizeInteger(
                        statistics.featuredArticles,
                    ),

                categoriesWithArticles:
                    normalizeInteger(
                        statistics.categoriesWithArticles,
                    ),

                totalAuthors:
                    normalizeInteger(
                        statistics.totalAuthors,
                    ),

                averageReadingTime:
                    Math.round(
                        averageReadingTime * 100,
                    ) / 100,

                latestPublication:
                    normalizeDate(
                        statistics.latestPublication,
                    ),

                analyticsEnabled: false,
            };
        },
    );
}

/* =========================================================
   PUBLICATION PERIOD OPTIONS
========================================================= */

const PUBLICATION_PERIOD_LABELS =
    Object.freeze({
        today:
            'Today',

        this_week:
            'This Week',

        this_month:
            'This Month',

        this_year:
            'This Year',

        last_7_days:
            'Last 7 Days',

        last_30_days:
            'Last 30 Days',

        last_90_days:
            'Last 90 Days',

        last_365_days:
            'Last 12 Months',
    });

export function getBlogPublicationPeriods() {
    return BLOG_PUBLICATION_PERIODS.map(
        (value) => ({
            value,

            label:
                PUBLICATION_PERIOD_LABELS[
                    value
                ]
                ?? value,
        }),
    );
}

/* =========================================================
   SORT OPTIONS
========================================================= */

const SORT_LABELS = Object.freeze({
    newest:
        'Newest First',

    oldest:
        'Oldest First',

    featured:
        'Featured',

    popular:
        'Most Popular',

    title_asc:
        'Title: A–Z',

    title_desc:
        'Title: Z–A',

    reading_time_asc:
        'Shortest Read',

    reading_time_desc:
        'Longest Read',
});

export function getBlogSortOptions() {
    return BLOG_SORT_OPTIONS
        .filter(
            (value) =>
                value !== 'latest'
                && value !== 'most_read',
        )
        .map(
            (value) => ({
                value,

                label:
                    SORT_LABELS[value]
                    ?? value,
            }),
        );
}

/* =========================================================
   READING TIME OPTIONS

   These are service-level convenience options.
   The public articles endpoint accepts custom
   minimum and maximum reading times.
========================================================= */

export function getBlogReadingTimeOptions() {
    return [
        {
            value: 'all',

            label: 'All Reading Times',

            minReadingTime: null,

            maxReadingTime: null,
        },

        {
            value: 'short',

            label: '5 Minutes or Less',

            minReadingTime: null,

            maxReadingTime: 5,
        },

        {
            value: 'medium',

            label: '6–10 Minutes',

            minReadingTime: 6,

            maxReadingTime: 10,
        },

        {
            value: 'long',

            label: '11–20 Minutes',

            minReadingTime: 11,

            maxReadingTime: 20,
        },

        {
            value: 'extended',

            label: '21 Minutes or More',

            minReadingTime: 21,

            maxReadingTime: null,
        },
    ];
}

/* =========================================================
   BLOG SERVICE CAPABILITIES

   Describes implementation capabilities rather
   than claiming that the database is connected
   or that runtime tests have passed.
========================================================= */

export function getBlogServiceStatus() {
    return {
        mode: 'api',

        isMock: false,

        defaultPageSize:
            BLOG_SERVICE_LIMITS.DEFAULT_LIMIT,

        maximumPageSize:
            BLOG_SERVICE_LIMITS.MAX_LIMIT,

        latestArticlesLimit:
            BLOG_SERVICE_LIMITS.DEFAULT_LATEST_LIMIT,

        relatedArticlesLimit:
            BLOG_SERVICE_LIMITS.DEFAULT_RELATED_LIMIT,

        maximumRelatedArticlesLimit:
            BLOG_SERVICE_LIMITS.MAX_RELATED_LIMIT,

        supportsArticleDiscovery: true,

        supportsArticleSearch: true,

        supportsCategoryFiltering: true,

        supportsAuthorFiltering: true,

        supportsTagFiltering: true,

        supportsPublicationFiltering: true,

        supportsReadingTimeFiltering: true,

        supportsFeaturedArticles: true,

        supportsRelatedArticles: true,

        supportsStructuredContent: true,

        commentsEnabled: false,

        analyticsEnabled: false,

        popularityRankingAvailable: false,

        popularitySortFallback: 'newest',
    };
}

/* =========================================================
   COMPATIBILITY EXPORTS
========================================================= */

export {
    getArticles
    as getBlogArticles,

    getArticleBySlug
    as getBlogArticle,

    getArticleBySlug
    as getBlogArticleBySlug,

    getArticleById
    as getBlogArticleById,

    getBlogCategories
    as getArticleCategories,

    getBlogAuthors
    as getArticleAuthors,

    getBlogTags
    as getArticleTags,

    getRelatedArticles
    as getRelatedBlogArticles,
};

/* =========================================================
   DEFAULT BLOG SERVICE EXPORT
========================================================= */

const blogService = Object.freeze({
    /* -------------------------------------------------
       ARTICLES
    ------------------------------------------------- */

    getArticles,

    getBlogArticles:
        getArticles,

    getArticleBySlug,

    getArticleById,

    getBlogArticle:
        getArticleBySlug,

    getBlogArticleBySlug:
        getArticleBySlug,

    getBlogArticleById:
        getArticleById,

    /* -------------------------------------------------
       ARTICLE DISCOVERY
    ------------------------------------------------- */

    getFeaturedArticles,

    getLatestArticles,

    getPopularArticles,

    getRelatedArticles,

    getRelatedArticlesById,

    getRelatedBlogArticles:
        getRelatedArticles,

    /* -------------------------------------------------
       SEARCH AND FILTERING
    ------------------------------------------------- */

    searchArticles,

    getArticlesByCategory,

    getArticlesByAuthor,

    getArticlesByTag,

    getArticlesByReadingTime,

    getArticlesByPublicationPeriod,

    getArticlesByDateRange,

    /* -------------------------------------------------
       BLOG LOOKUPS
    ------------------------------------------------- */

    getBlogCategories,

    getBlogAuthors,

    getBlogTags,

    getArticleCategories:
        getBlogCategories,

    getArticleAuthors:
        getBlogAuthors,

    getArticleTags:
        getBlogTags,

    getBlogCategory,

    getBlogAuthor,

    getBlogTag,

    getBlogLookups,

    /* -------------------------------------------------
       NORMALIZATION
    ------------------------------------------------- */

    normalizeArticle,

    normalizeArticles,

    normalizeBlogCategory,

    normalizeBlogAuthor,

    normalizeBlogTag,

    normalizeArticleTags,

    normalizeContentBlocks,

    calculateReadingTime,

    isPublicArticle,

    /* -------------------------------------------------
       CONFIGURATION AND STATISTICS
    ------------------------------------------------- */

    getBlogStatistics,

    getBlogPublicationPeriods,

    getBlogReadingTimeOptions,

    getBlogSortOptions,

    getBlogServiceStatus,
});

export default blogService;
