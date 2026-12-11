import {
    queryOne,
    queryMany,
} from '../../config/database.js';

import {
    contentConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

/* =========================================================
   SUE â€” DYNAMIC WEBSITE CONTENT REPOSITORY

   File:
   src/modules/content/content.repository.js

   Database:
   website_pages

   Migration:
   011_content.sql

   Responsibilities:
   - Published website pages
   - Homepage content
   - Individual content sections
   - Content visibility
   - Content ordering
   - SEO metadata
   - Legal page metadata
   - Navigation content
   - Footer content
   - Safe JSON normalization

   Public operations are read-only.

   Draft content is never returned by public queries.
========================================================= */

/* =========================================================
   1. REPOSITORY LIMITS
========================================================= */

export const CONTENT_REPOSITORY_LIMITS =
    Object.freeze({
        PAGE_KEY_MAX_LENGTH: 100,

        SECTION_KEY_MAX_LENGTH: 128,

        TITLE_MAX_LENGTH: 255,

        SEO_TITLE_MAX_LENGTH: 255,

        SEO_DESCRIPTION_MAX_LENGTH: 500,

        IMAGE_URL_MAX_LENGTH: 1000,

        VERSION_MAX_LENGTH: 50,

        MAX_JSON_BYTES: 2097152,

        MAX_JSON_DEPTH: 32,

        MAX_JSON_NODES: 50000,

        MAX_SECTIONS: 500,

        DEFAULT_PAGE_LIMIT: 50,

        MAX_PAGE_LIMIT: 100,
    });

/* =========================================================
   2. PAGE IDENTIFIERS
========================================================= */

export const CONTENT_PAGE_KEYS =
    Object.freeze({
        HOME: 'home',

        ABOUT: 'about',

        CONTACT: 'contact',

        BOOKS: 'books',

        PROGRAMS: 'programs',

        BLOG: 'blog',

        FAQ: 'faq',

        DELIVERY_RETURNS: 'delivery-returns',

        PRIVACY_POLICY: 'privacy-policy',

        TERMS: 'terms',

        SUPPORT: 'support',

        NOT_FOUND: 'not-found',

        NAVIGATION: 'navigation',

        FOOTER: 'footer',
    });

export const CONTENT_PAGE_STATUSES =
    Object.freeze({
        DRAFT: 'draft',

        PUBLISHED: 'published',
    });

export const CONTENT_LEGAL_PAGE_KEYS =
    Object.freeze([
        CONTENT_PAGE_KEYS.PRIVACY_POLICY,

        CONTENT_PAGE_KEYS.TERMS,

        CONTENT_PAGE_KEYS.DELIVERY_RETURNS,
    ]);

/* =========================================================
   3. REPOSITORY ERROR CODES
========================================================= */

export const CONTENT_REPOSITORY_ERROR_CODES =
    Object.freeze({
        CONTENT_DISABLED:
            'CONTENT_DISABLED',

        HOMEPAGE_DISABLED:
            'HOMEPAGE_CONTENT_DISABLED',

        NAVIGATION_DISABLED:
            'NAVIGATION_CONTENT_DISABLED',

        FOOTER_DISABLED:
            'FOOTER_CONTENT_DISABLED',

        INVALID_PAGE_KEY:
            'INVALID_CONTENT_PAGE_KEY',

        INVALID_SECTION_KEY:
            'INVALID_CONTENT_SECTION_KEY',

        INVALID_PAGE_ID:
            'INVALID_CONTENT_PAGE_ID',

        PAGE_NOT_FOUND:
            'CONTENT_PAGE_NOT_FOUND',

        SECTION_NOT_FOUND:
            'CONTENT_SECTION_NOT_FOUND',

        INVALID_CONTENT_RECORD:
            'INVALID_CONTENT_RECORD',

        INVALID_CONTENT_JSON:
            'INVALID_CONTENT_JSON',

        INVALID_CONTENT_DATE:
            'INVALID_CONTENT_DATE',

        CONTENT_LIMIT_EXCEEDED:
            'CONTENT_LIMIT_EXCEEDED',

        INVALID_PAGINATION:
            'INVALID_CONTENT_PAGINATION',

        PREVIEW_UNAVAILABLE:
            'CONTENT_PREVIEW_UNAVAILABLE',
    });

/* =========================================================
   4. REPOSITORY ERROR CLASS
========================================================= */

export class ContentRepositoryError extends ApiError {
    constructor(
        message,

        code =
        CONTENT_REPOSITORY_ERROR_CODES
            .INVALID_CONTENT_RECORD,

        statusCode = 500,
    ) {
        super(
            statusCode,

            message,

            {
                code,

                isOperational:
                    statusCode < 500
                    || statusCode === 503,

                expose:
                    statusCode < 500
                    || statusCode === 503,
            },
        );

        this.name =
            'ContentRepositoryError';
    }
}

/* =========================================================
   5. GENERAL HELPERS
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

function hasOwn(object, key) {
    return (
        object !== null

        && object !== undefined

        && Object.prototype.hasOwnProperty.call(
            object,
            key,
        )
    );
}

function createInvalidRecordError() {
    return new ContentRepositoryError(
        'The stored website content is invalid.',

        CONTENT_REPOSITORY_ERROR_CODES
            .INVALID_CONTENT_RECORD,
    );
}

function createInvalidJsonError() {
    return new ContentRepositoryError(
        'The stored website content could not be processed.',

        CONTENT_REPOSITORY_ERROR_CODES
            .INVALID_CONTENT_JSON,
    );
}

/* =========================================================
   6. FEATURE CONFIGURATION
========================================================= */

export function assertContentEnabled() {
    if (contentConfig.enabled !== true) {
        throw new ContentRepositoryError(
            'Website content is currently unavailable.',

            CONTENT_REPOSITORY_ERROR_CODES
                .CONTENT_DISABLED,

            503,
        );
    }
}

export function assertHomepageEnabled() {
    assertContentEnabled();

    if (contentConfig.homepageEnabled !== true) {
        throw new ContentRepositoryError(
            'Dynamic homepage content is currently unavailable.',

            CONTENT_REPOSITORY_ERROR_CODES
                .HOMEPAGE_DISABLED,

            503,
        );
    }
}

export function assertNavigationEnabled() {
    assertContentEnabled();

    if (contentConfig.navigationEnabled !== true) {
        throw new ContentRepositoryError(
            'Dynamic navigation content is currently unavailable.',

            CONTENT_REPOSITORY_ERROR_CODES
                .NAVIGATION_DISABLED,

            503,
        );
    }
}

export function assertFooterEnabled() {
    assertContentEnabled();

    if (contentConfig.footerEnabled !== true) {
        throw new ContentRepositoryError(
            'Dynamic footer content is currently unavailable.',

            CONTENT_REPOSITORY_ERROR_CODES
                .FOOTER_DISABLED,

            503,
        );
    }
}

/* =========================================================
   7. PAGE KEY NORMALIZATION

   Frontend identifiers are case-insensitive.

   Database page_key is limited to 100 characters.
========================================================= */

export function normalizeContentPageKey(value) {
    if (typeof value !== 'string') {
        throw new ContentRepositoryError(
            'A valid page identifier is required.',

            CONTENT_REPOSITORY_ERROR_CODES
                .INVALID_PAGE_KEY,

            422,
        );
    }

    const key =
        value.trim().toLowerCase();

    if (
        key.length === 0

        || key.length >
        CONTENT_REPOSITORY_LIMITS
            .PAGE_KEY_MAX_LENGTH

        || !/^[a-z0-9_-]+$/.test(key)
    ) {
        throw new ContentRepositoryError(
            'The page identifier is invalid.',

            CONTENT_REPOSITORY_ERROR_CODES
                .INVALID_PAGE_KEY,

            422,
        );
    }

    return key;
}

/* =========================================================
   8. SECTION KEY NORMALIZATION

   Preserve case for frontend identifiers
   such as aboutPreview and featuredBooks.
========================================================= */

export function normalizeContentSectionKey(value) {
    if (typeof value !== 'string') {
        throw new ContentRepositoryError(
            'A valid section identifier is required.',

            CONTENT_REPOSITORY_ERROR_CODES
                .INVALID_SECTION_KEY,

            422,
        );
    }

    const key =
        value.trim();

    if (
        key.length === 0

        || key.length >
        CONTENT_REPOSITORY_LIMITS
            .SECTION_KEY_MAX_LENGTH

        || !/^[a-zA-Z0-9_-]+$/.test(key)
    ) {
        throw new ContentRepositoryError(
            'The section identifier is invalid.',

            CONTENT_REPOSITORY_ERROR_CODES
                .INVALID_SECTION_KEY,

            422,
        );
    }

    return key;
}

/* =========================================================
   9. DATABASE ID NORMALIZATION

   Preserve BIGINT precision.
========================================================= */

export function normalizeContentId(value) {
    let normalized;

    if (typeof value === 'bigint') {
        normalized = value.toString();
    } else if (
        typeof value === 'number'

        && Number.isSafeInteger(value)
    ) {
        normalized = String(value);
    } else if (typeof value === 'string') {
        normalized = value.trim();
    } else {
        throw createInvalidRecordError();
    }

    if (
        !/^[1-9]\d{0,19}$/.test(normalized)

        || BigInt(normalized) >
        18446744073709551615n
    ) {
        throw new ContentRepositoryError(
            'The content identifier is invalid.',

            CONTENT_REPOSITORY_ERROR_CODES
                .INVALID_PAGE_ID,
        );
    }

    return normalized;
}

/* =========================================================
   10. TEXT NORMALIZATION
========================================================= */

function normalizeOptionalText(
    value,

    maximumLength,
) {
    if (
        value === undefined

        || value === null
    ) {
        return null;
    }

    if (typeof value !== 'string') {
        throw createInvalidRecordError();
    }

    const text =
        value.trim();

    if (text.length > maximumLength) {
        throw createInvalidRecordError();
    }

    return text || null;
}

function normalizeRequiredText(
    value,

    maximumLength,
) {
    const text =
        normalizeOptionalText(
            value,

            maximumLength,
        );

    if (text === null) {
        throw createInvalidRecordError();
    }

    return text;
}

/* =========================================================
   11. BOOLEAN NORMALIZATION
========================================================= */

export function normalizeContentBoolean(
    value,

    fallback = true,
) {
    if (
        value === false

        || value === 0

        || value === '0'

        || value === 'false'
    ) {
        return false;
    }

    if (
        value === true

        || value === 1

        || value === '1'

        || value === 'true'
    ) {
        return true;
    }

    return fallback;
}

/* =========================================================
   12. CONTENT VISIBILITY

   Explicitly hidden, disabled or unpublished
   content must not appear in public responses.
========================================================= */

export function isContentVisible(value) {
    if (!isObject(value)) {
        return true;
    }

    const positiveFlags = [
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

    const negativeFlags = [
        'hidden',
        'isHidden',
        'isDraft',
        'isPreview',
        'isMock',
        'is_hidden',
        'is_draft',
        'is_preview',
        'is_mock',
    ];

    for (const field of positiveFlags) {
        if (
            hasOwn(value, field)
            && !normalizeContentBoolean(
                value[field],
                false,
            )
        ) {
            return false;
        }
    }

    for (const field of negativeFlags) {
        if (
            hasOwn(value, field)
            && normalizeContentBoolean(
                value[field],
                true,
            )
        ) {
            return false;
        }
    }

    if (hasOwn(value, 'status')) {
        const status =
            typeof value.status === 'string'
                ? value.status.trim().toLowerCase()
                : '';

        if (
            [
                'draft',
                'hidden',
                'disabled',
                'inactive',
                'archived',
                'unpublished',
                'deleted',
                'preview',
                'mock',
            ].includes(status)
        ) {
            return false;
        }
    }

    return true;
}

/* =========================================================
   13. SORT ORDER NORMALIZATION
========================================================= */

export function normalizeContentSortOrder(
    value,

    fallback = 0,
) {
    if (
        value === null

        || value === undefined

        || value === ''

        || typeof value === 'boolean'
    ) {
        return fallback;
    }

    const number =
        Number(value);

    return Number.isSafeInteger(number)
        ? number
        : fallback;
}

/* =========================================================
   14. DATETIME NORMALIZATION

   SQL datetime strings are interpreted as UTC.

   Database timezone configuration must remain
   consistent with this convention.
========================================================= */

export function normalizeContentDateTime(value) {
    if (
        value === null

        || value === undefined
    ) {
        return null;
    }

    let date;

    if (value instanceof Date) {
        date = new Date(value.getTime());
    } else if (typeof value === 'string') {
        const normalized =
            value.trim();

        const sqlDateTime =
            /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d{1,3})?$/;

        date = new Date(
            sqlDateTime.test(normalized)

                ? `${normalized.replace(' ', 'T')}Z`

                : normalized,
        );
    } else {
        throw createInvalidRecordError();
    }

    if (Number.isNaN(date.getTime())) {
        throw new ContentRepositoryError(
            'The stored content date is invalid.',

            CONTENT_REPOSITORY_ERROR_CODES
                .INVALID_CONTENT_DATE,
        );
    }

    return date.toISOString();
}

/* =========================================================
   15. DATE-ONLY NORMALIZATION

   effective_date is a SQL DATE, not a timestamp.
========================================================= */

export function normalizeContentEffectiveDate(value) {
    if (
        value === null

        || value === undefined
    ) {
        return null;
    }

    const normalized =
        value instanceof Date

            ? normalizeContentDateTime(value).slice(0, 10)

            : value;

    if (
        typeof normalized !== 'string'

        || !/^\d{4}-\d{2}-\d{2}$/.test(normalized)
    ) {
        throw createInvalidRecordError();
    }

    const date =
        new Date(`${normalized}T00:00:00.000Z`);

    if (
        Number.isNaN(date.getTime())

        || date.toISOString().slice(0, 10)
        !== normalized
    ) {
        throw createInvalidRecordError();
    }

    return normalized;
}

/* =========================================================
   16. SAFE JSON PROPERTY NAMES
========================================================= */

const UNSAFE_JSON_KEYS =
    new Set([
        '__proto__',

        'prototype',

        'constructor',
    ]);

const PRIVATE_JSON_KEYS =
    new Set([
        'internal',

        'internalnotes',

        'adminnotes',

        'private',

        'privatecontent',

        'password',

        'passwordhash',

        'apikey',

        'apisecret',

        'accesstoken',

        'refreshtoken',

        'sessiontoken',

        'secret',
    ]);

function normalizeJsonPropertyName(key) {
    return key
        .replace(/[^a-zA-Z0-9]/g, '')
        .toLowerCase();
}

function isUnsafeJsonKey(key) {
    return (
        UNSAFE_JSON_KEYS.has(key)

        || PRIVATE_JSON_KEYS.has(
            normalizeJsonPropertyName(key),
        )
    );
}

/* =========================================================
   17. SAFE JSON CLONING

   Reject:
   - Circular structures
   - Unsupported JavaScript objects
   - Non-finite numbers
   - Excessive nesting
   - Excessive node counts

   Remove known unsafe and private property names.

   This is structural normalization, not an
   HTML sanitizer or comprehensive secret detector.
========================================================= */

function cloneContentJson(
    value,

    state,

    depth = 0,
) {
    state.nodes += 1;

    if (
        depth >
        CONTENT_REPOSITORY_LIMITS.MAX_JSON_DEPTH

        || state.nodes >
        CONTENT_REPOSITORY_LIMITS.MAX_JSON_NODES
    ) {
        throw new ContentRepositoryError(
            'The stored content exceeds supported limits.',

            CONTENT_REPOSITORY_ERROR_CODES
                .CONTENT_LIMIT_EXCEEDED,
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
            throw createInvalidJsonError();
        }

        return value;
    }

    if (
        !Array.isArray(value)

        && !isPlainObject(value)
    ) {
        throw createInvalidJsonError();
    }

    if (state.visited.has(value)) {
        throw createInvalidJsonError();
    }

    state.visited.add(value);

    try {
        if (Array.isArray(value)) {
            return value.map(
                (item) =>
                    cloneContentJson(
                        item,

                        state,

                        depth + 1,
                    ),
            );
        }

        const result = {};

        for (const [key, child] of Object.entries(value)) {
            if (isUnsafeJsonKey(key)) {
                continue;
            }

            result[key] =
                cloneContentJson(
                    child,

                    state,

                    depth + 1,
                );
        }

        return result;
    } finally {
        state.visited.delete(value);
    }
}

/* =========================================================
   18. DATABASE JSON NORMALIZATION

   Supports JSON returned by MySQL as:
   - JavaScript object
   - JSON string
   - Buffer
   - NULL

   Page content must have an object root.
========================================================= */

export function normalizeContentJson(value) {
    if (
        value === null

        || value === undefined
    ) {
        return {};
    }

    let parsed = value;

    if (Buffer.isBuffer(parsed)) {
        if (
            parsed.length >
            CONTENT_REPOSITORY_LIMITS.MAX_JSON_BYTES
        ) {
            throw createInvalidJsonError();
        }

        parsed =
            parsed.toString('utf8');
    }

    if (typeof parsed === 'string') {
        if (
            Buffer.byteLength(parsed, 'utf8') >
            CONTENT_REPOSITORY_LIMITS.MAX_JSON_BYTES
        ) {
            throw createInvalidJsonError();
        }

        try {
            parsed =
                JSON.parse(parsed);
        } catch {
            throw createInvalidJsonError();
        }
    }

    if (parsed === null) {
        return {};
    }

    if (!isPlainObject(parsed)) {
        throw createInvalidJsonError();
    }

    const normalized =
        cloneContentJson(
            parsed,

            {
                nodes: 0,

                visited: new WeakSet(),
            },
        );

    const serialized =
        JSON.stringify(normalized);

    if (
        Buffer.byteLength(serialized, 'utf8') >
        CONTENT_REPOSITORY_LIMITS.MAX_JSON_BYTES
    ) {
        throw createInvalidJsonError();
    }

    return normalized;
}

/* =========================================================
   19. RECURSIVE PUBLIC VISIBILITY FILTERING

   Remove hidden nested content while preserving
   ordinary scalar values and array ordering.
========================================================= */

const OMIT_CONTENT =
    Symbol('OMIT_CONTENT');

function filterPublicContent(value) {
    if (Array.isArray(value)) {
        return value
            .map(filterPublicContent)
            .filter(
                (item) =>
                    item !== OMIT_CONTENT,
            );
    }

    if (!isObject(value)) {
        return value;
    }

    if (!isContentVisible(value)) {
        return OMIT_CONTENT;
    }

    const result = {};

    for (const [key, child] of Object.entries(value)) {
        if (isUnsafeJsonKey(key)) {
            continue;
        }

        const normalized =
            filterPublicContent(child);

        if (normalized !== OMIT_CONTENT) {
            result[key] = normalized;
        }
    }

    return result;
}

export function normalizePublicContent(value) {
    const normalized =
        normalizeContentJson(value);

    const filtered =
        filterPublicContent(normalized);

    if (filtered === OMIT_CONTENT) {
        return null;
    }

    return filtered;
}

/* =========================================================
   20. RESERVED PAGE CONTENT KEYS

   These keys describe page metadata rather
   than independent content sections.
========================================================= */

const RESERVED_PAGE_CONTENT_KEYS =
    new Set([
        'id',

        'slug',

        'key',

        'title',

        'description',

        'seo',

        'metadata',

        'settings',

        'status',

        'enabled',

        'visible',

        'published',

        'version',

        'createdAt',

        'updatedAt',

        'publishedAt',

        'effectiveAt',

        'effectiveDate',

        'sections',

        'isMock',

        'isPreview',
    ]);

/* =========================================================
   21. SECTION NORMALIZATION
========================================================= */

function normalizeSectionRecord(
    section,
    fallbackKey,
    index,
) {
    if (
        !isObject(section)
        || !isContentVisible(section)
    ) {
        return null;
    }

    const candidate =
        section.key
        || section.sectionKey
        || section.section_key
        || section.slug
        || fallbackKey
        || section.id;

    let key;

    try {
        key = normalizeContentSectionKey(
            candidate,
        );
    } catch {
        return null;
    }

    const content =
        isObject(section.content)
            ? section.content
            : section;

    if (!isContentVisible(content)) {
        return null;
    }

    const publicContent =
        filterPublicContent(content);

    if (publicContent === OMIT_CONTENT) {
        return null;
    }

    const rawId =
        section.id
        ?? content.id
        ?? key;

    const id =
        typeof rawId === 'string'
        && rawId.trim().length > 0
        && rawId.trim().length <=
            CONTENT_REPOSITORY_LIMITS
                .SECTION_KEY_MAX_LENGTH
            ? rawId.trim()
            : key;

    const sortOrder =
        normalizeContentSortOrder(
            section.sortOrder
            ?? section.sort_order
            ?? content.sortOrder
            ?? content.sort_order,

            (index + 1) * 10,
        );

    return {
        id,
        key,
        enabled: true,
        sortOrder,
        content: publicContent,
    };
}

/* =========================================================
   22. EXTRACT PAGE SECTIONS

   Supports:

   {
       sections: [
           { key: 'hero', content: {...} }
       ]
   }

   {
       sections: {
           hero: {...}
       }
   }

   {
       hero: {...},
       aboutPreview: {...}
   }
========================================================= */

export function extractContentSections(pageContent) {
    if (!isObject(pageContent)) {
        return [];
    }

    const source =
        pageContent.sections

        ?? pageContent;

    let candidates;

    if (Array.isArray(source)) {
        candidates =
            source.map(
                (section, index) =>
                    ({
                        section,

                        fallbackKey: '',

                        index,
                    }),
            );
    } else if (isObject(source)) {
        candidates =
            Object.entries(source)
                .filter(
                    ([key, value]) =>
                        !RESERVED_PAGE_CONTENT_KEYS.has(key)

                        && !isUnsafeJsonKey(key)

                        && (
                            isObject(value)

                            || Array.isArray(value)
                        ),
                )
                .map(
                    ([key, value], index) =>
                        ({
                            section:
                            Array.isArray(value)

                                ? {
                                    id: key,

                                    enabled: true,

                                    items: value,
                                }

                                : value,

                            fallbackKey: key,

                            index,
                        }),
                );
    } else {
        return [];
    }

    if (
        candidates.length >
        CONTENT_REPOSITORY_LIMITS.MAX_SECTIONS
    ) {
        throw new ContentRepositoryError(
            'The page contains too many content sections.',

            CONTENT_REPOSITORY_ERROR_CODES
                .CONTENT_LIMIT_EXCEEDED,
        );
    }

    const seen =
        new Set();

    const sections = [];

    for (const candidate of candidates) {
        const section =
            normalizeSectionRecord(
                candidate.section,

                candidate.fallbackKey,

                candidate.index,
            );

        if (
            section === null

            || seen.has(section.key)
        ) {
            continue;
        }

        seen.add(section.key);

        sections.push(section);
    }

    return sections.sort(
        (first, second) =>
            first.sortOrder - second.sortOrder,
    );
}

/* =========================================================
   23. PUBLIC SEO IMAGE URL NORMALIZATION

   Accept:
   - HTTP URLs
   - HTTPS URLs
   - Root-relative website paths

   Reject executable schemes and protocol-relative
   URLs.
========================================================= */

function normalizePublicImageUrl(value) {
    const normalized =
        normalizeOptionalText(
            value,

            CONTENT_REPOSITORY_LIMITS
                .IMAGE_URL_MAX_LENGTH,
        );

    if (normalized === null) {
        return null;
    }

    if (/[\u0000-\u001F\u007F\\]/.test(normalized)) {
        return null;
    }

    if (
        normalized.startsWith('/')

        && !normalized.startsWith('//')
    ) {
        return normalized;
    }

    try {
        const url =
            new URL(normalized);

        if (
            !['http:', 'https:'].includes(
                url.protocol,
            )

            || url.username

            || url.password
        ) {
            return null;
        }

        return normalized;
    } catch {
        return null;
    }
}

/* =========================================================
   24. SEO METADATA MAPPING

   Dedicated database columns remain authoritative.

   Do not invent unsupported SEO database columns.
========================================================= */

function mapPageSeo(row) {
    const title =
        normalizeOptionalText(
            row.seo_title,

            CONTENT_REPOSITORY_LIMITS
                .SEO_TITLE_MAX_LENGTH,
        )

        ?? normalizeRequiredText(
            row.title,

            CONTENT_REPOSITORY_LIMITS
                .TITLE_MAX_LENGTH,
        );

    const description =
        normalizeOptionalText(
            row.seo_description,

            CONTENT_REPOSITORY_LIMITS
                .SEO_DESCRIPTION_MAX_LENGTH,
        )

        ?? '';

    const image =
        normalizePublicImageUrl(
            row.og_image,
        );

    return {
        title,

        description,

        ogImage: image,

        openGraph: {
            title,

            description,

            image,
        },
    };
}

/* =========================================================
   25. PAGE METADATA MAPPING
========================================================= */

function mapPageMetadata(row) {
    const effectiveDate =
        normalizeContentEffectiveDate(
            row.effective_date,
        );

    return {
        id:
            normalizeContentId(
                row.id,
            ),

        slug:
            normalizeContentPageKey(
                row.page_key,
            ),

        title:
            normalizeRequiredText(
                row.title,

                CONTENT_REPOSITORY_LIMITS
                    .TITLE_MAX_LENGTH,
            ),

        version:
            normalizeOptionalText(
                row.version,

                CONTENT_REPOSITORY_LIMITS
                    .VERSION_MAX_LENGTH,
            ),

        status:
            CONTENT_PAGE_STATUSES.PUBLISHED,

        effectiveDate,

        effectiveAt:
            effectiveDate === null

                ? null

                : `${effectiveDate}T00:00:00.000Z`,

        publishedAt:
            normalizeContentDateTime(
                row.published_at,
            ),

        createdAt:
            normalizeContentDateTime(
                row.created_at,
            ),

        updatedAt:
            normalizeContentDateTime(
                row.updated_at,
            ),
    };
}

/* =========================================================
   26. PUBLISHED PAGE RECORD MAPPING
========================================================= */

export function mapPublishedContentPage(row) {
    if (
        row === null

        || row === undefined
    ) {
        return null;
    }

    if (!isObject(row)) {
        throw createInvalidRecordError();
    }

    if (
        row.status !==
        CONTENT_PAGE_STATUSES.PUBLISHED
    ) {
        return null;
    }

    const storedContent =
        normalizeContentJson(
            row.content,
        );

    const pageKey =
        normalizeContentPageKey(
            row.page_key,
        );

    if (!isContentVisible(storedContent)) {
        return null;
    }

    if (
        pageKey === CONTENT_PAGE_KEYS.NAVIGATION
        || pageKey === CONTENT_PAGE_KEYS.FOOTER
    ) {
        if (hasOwn(storedContent, pageKey)) {
            const wrapper = storedContent[pageKey];

            const validWrapper =
                pageKey === CONTENT_PAGE_KEYS.NAVIGATION
                    ? (
                        isObject(wrapper)
                        || Array.isArray(wrapper)
                    )
                    : isObject(wrapper);

            if (!validWrapper) {
                return null;
            }

            if (
                isObject(wrapper)
                && !isContentVisible(wrapper)
            ) {
                return null;
            }
        }
    }

    const content =
        normalizePublicContent(
            storedContent,
        );

    if (content === null) {
        return null;
    }

    const metadata =
        mapPageMetadata(row);

    const seo =
        mapPageSeo(row);

    const sections =
        extractContentSections(content);

    return {
        id:
            metadata.id,

        key:
            metadata.slug,

        pageKey:
            metadata.slug,

        slug:
            metadata.slug,

        title:
            metadata.title,

        content,

        sections,

        seo,

        metadata,

        version:
            metadata.version,

        effectiveDate:
            metadata.effectiveDate,

        effectiveAt:
            metadata.effectiveAt,

        publishedAt:
            metadata.publishedAt,

        createdAt:
            metadata.createdAt,

        updatedAt:
            metadata.updatedAt,

        status:
            CONTENT_PAGE_STATUSES.PUBLISHED,

        published: true,

        enabled: true,

        visible: true,

        isMock: false,

        isPreview: false,
    };
}

/* =========================================================
   27. PAGE-SPECIFIC FEATURE ENFORCEMENT
========================================================= */

export function assertContentPageEnabled(value) {
    assertContentEnabled();

    const pageKey =
        normalizeContentPageKey(value);

    switch (pageKey) {
        case CONTENT_PAGE_KEYS.HOME:
            assertHomepageEnabled();
            break;

        case CONTENT_PAGE_KEYS.NAVIGATION:
            assertNavigationEnabled();
            break;

        case CONTENT_PAGE_KEYS.FOOTER:
            assertFooterEnabled();
            break;

        default:
            break;
    }

    return pageKey;
}

/* =========================================================
   28. PUBLISHED CONTENT SQL

   Only actual website_pages columns are used.

   Public visibility requires:
   - Published status
   - No future publication timestamp
   - No future effective date

   A NULL published_at is permitted because
   the migration does not require that field
   for published records.
========================================================= */

const PUBLISHED_PAGE_COLUMNS = `
    CAST(id AS CHAR) AS id,
    page_key,
    title,
    content,
    seo_title,
    seo_description,
    og_image,
    version,
    DATE_FORMAT(
        effective_date,
        '%Y-%m-%d'
    ) AS effective_date,
    status,
    published_at,
    created_at,
    updated_at
`;

const PUBLISHED_PAGE_CONDITIONS = `
    status = 'published'

    AND (
        published_at IS NULL

        OR published_at <= UTC_TIMESTAMP()
    )

    AND (
        effective_date IS NULL

        OR effective_date <= UTC_DATE()
    )
`;

/* =========================================================
   29. FIND PUBLISHED PAGE BY KEY

   Returns:
   - Published page DTO
   - null when unavailable

   Parameterized SQL prevents identifier
   injection into the query.
========================================================= */

export async function findPublishedContentPage(value) {
    const pageKey =
        assertContentPageEnabled(value);

    const row =
        await queryOne(
            `
                SELECT
                    ${PUBLISHED_PAGE_COLUMNS}

                FROM website_pages

                WHERE page_key = ?

                    AND ${PUBLISHED_PAGE_CONDITIONS}

                LIMIT 1
            `,

            [pageKey],
        );

    return mapPublishedContentPage(row);
}

/* =========================================================
   30. REQUIRE PUBLISHED PAGE
========================================================= */

export async function requirePublishedContentPage(value) {
    const page =
        await findPublishedContentPage(value);

    if (page === null) {
        throw new ContentRepositoryError(
            'The requested website page was not found.',

            CONTENT_REPOSITORY_ERROR_CODES
                .PAGE_NOT_FOUND,

            404,
        );
    }

    return page;
}

/* =========================================================
   31. GET PAGE CONTENT

   Preserve the original JSON content structure
   expected by the frontend.
========================================================= */

export async function getPageContent(value) {
    const page =
        await requirePublishedContentPage(value);

    return page.content;
}

/* =========================================================
   32. GET COMPLETE PAGE DOCUMENT
========================================================= */

export async function getPageDocument(value) {
    return requirePublishedContentPage(value);
}

/* =========================================================
   33. GET PAGE SECTIONS
========================================================= */

export async function getPageSections(value) {
    const page =
        await requirePublishedContentPage(value);

    return page.sections;
}

/* =========================================================
   34. FIND INDIVIDUAL CONTENT SECTION
========================================================= */

export async function findContentSection({
    pageKey,

    sectionKey,
}) {
    const normalizedSection =
        normalizeContentSectionKey(
            sectionKey,
        );

    const page =
        await requirePublishedContentPage(
            pageKey,
        );

    const section =
        page.sections.find(
            (item) =>
                item.key === normalizedSection,
        );

    if (!section) {
        return null;
    }

    return {
        ...section,

        page:
            page.pageKey,

        pageKey:
            page.pageKey,

        published: true,

        isMock: false,

        isPreview: false,
    };
}

/* =========================================================
   35. REQUIRE INDIVIDUAL CONTENT SECTION
========================================================= */

export async function requireContentSection(input) {
    const section =
        await findContentSection(input);

    if (section === null) {
        throw new ContentRepositoryError(
            'The requested website section was not found.',

            CONTENT_REPOSITORY_ERROR_CODES
                .SECTION_NOT_FOUND,

            404,
        );
    }

    return section;
}

/* =========================================================
   36. GET SECTION CONTENT
========================================================= */

export async function getSectionContent(input) {
    const section =
        await requireContentSection(input);

    return section.content;
}

/* =========================================================
   37. GET PAGE SEO
========================================================= */

export async function getPageSeo(value) {
    const page =
        await requirePublishedContentPage(value);

    return {
        page:
            page.pageKey,

        seo:
            page.seo,

        status:
            page.status,

        published:
            true,

        updatedAt:
            page.updatedAt,

        isMock:
            false,

        isPreview:
            false,
    };
}

/* =========================================================
   38. GET PAGE METADATA
========================================================= */

export async function getPageMetadata(value) {
    const page =
        await requirePublishedContentPage(value);

    return page.metadata;
}

/* =========================================================
   39. HOMEPAGE OPERATIONS
========================================================= */

export async function getHomepageDocument() {
    assertHomepageEnabled();

    return requirePublishedContentPage(
        CONTENT_PAGE_KEYS.HOME,
    );
}

export async function getHomepageContent() {
    const page =
        await getHomepageDocument();

    return page.content;
}

export async function getHomepageSections() {
    const page =
        await getHomepageDocument();

    return page.sections;
}

export async function getHomepageSection(sectionKey) {
    assertHomepageEnabled();

    return requireContentSection({
        pageKey:
            CONTENT_PAGE_KEYS.HOME,

        sectionKey,
    });
}

/* =========================================================
   40. NAVIGATION CONTENT

   Proposed storage convention:

   website_pages.page_key = 'navigation'

   The existing migration supports this convention
   without requiring additional tables.

   No navigation row is assumed to exist.
========================================================= */

export async function getNavigationDocument() {
    assertNavigationEnabled();

    return requirePublishedContentPage(
        CONTENT_PAGE_KEYS.NAVIGATION,
    );
}

export async function getNavigationContent() {
    const page =
        await getNavigationDocument();

    return page.content;
}

/* =========================================================
   41. FOOTER CONTENT

   Proposed storage convention:

   website_pages.page_key = 'footer'
========================================================= */

export async function getFooterDocument() {
    assertFooterEnabled();

    return requirePublishedContentPage(
        CONTENT_PAGE_KEYS.FOOTER,
    );
}

export async function getFooterContent() {
    const page =
        await getFooterDocument();

    return page.content;
}

/* =========================================================
   42. LEGAL PAGE IDENTIFICATION
========================================================= */

export function isLegalContentPage(value) {
    const pageKey =
        normalizeContentPageKey(value);

    return CONTENT_LEGAL_PAGE_KEYS.includes(
        pageKey,
    );
}

/* =========================================================
   43. LEGAL PAGE DOCUMENT

   Public legal content must be published.

   Disabling the legal publication configuration
   does not grant public draft access.
========================================================= */

export async function getLegalPageDocument(value) {
    const pageKey =
        normalizeContentPageKey(value);

    if (!isLegalContentPage(pageKey)) {
        throw new ContentRepositoryError(
            'The requested legal page is invalid.',

            CONTENT_REPOSITORY_ERROR_CODES
                .INVALID_PAGE_KEY,

            422,
        );
    }

    const page =
        await requirePublishedContentPage(
            pageKey,
        );

    return {
        ...page,

        isLegalPage: true,

        publicationRequired:
            contentConfig.legal?.requirePublication
            !== false,
    };
}

/* =========================================================
   44. LEGAL PAGE CONVENIENCE OPERATIONS
========================================================= */

export async function getPrivacyPolicyContent() {
    return getLegalPageDocument(
        CONTENT_PAGE_KEYS.PRIVACY_POLICY,
    );
}

export async function getTermsContent() {
    return getLegalPageDocument(
        CONTENT_PAGE_KEYS.TERMS,
    );
}

export async function getDeliveryReturnsContent() {
    return getLegalPageDocument(
        CONTENT_PAGE_KEYS.DELIVERY_RETURNS,
    );
}

/* =========================================================
   45. INTERNAL PAGE LIST LIMIT
========================================================= */

function normalizePageListLimit(
    value =
    CONTENT_REPOSITORY_LIMITS.DEFAULT_PAGE_LIMIT,
) {
    if (
        !Number.isSafeInteger(value)

        || value < 1

        || value >
        CONTENT_REPOSITORY_LIMITS.MAX_PAGE_LIMIT
    ) {
        throw new ContentRepositoryError(
            'The content list limit is invalid.',

            CONTENT_REPOSITORY_ERROR_CODES
                .INVALID_PAGINATION,

            422,
        );
    }

    return value;
}

/* =========================================================
   46. INTERNAL PAGE LIST OFFSET
========================================================= */

function normalizePageListOffset(value = 0) {
    if (
        !Number.isSafeInteger(value)

        || value < 0
    ) {
        throw new ContentRepositoryError(
            'The content list offset is invalid.',

            CONTENT_REPOSITORY_ERROR_CODES
                .INVALID_PAGINATION,

            422,
        );
    }

    return value;
}

/* =========================================================
   47. FEATURE-BASED PAGE EXCLUSIONS

   Internal published page lists must respect
   the same feature settings as page lookups.
========================================================= */

function getDisabledPageKeys() {
    const excluded = [];

    if (contentConfig.homepageEnabled !== true) {
        excluded.push(
            CONTENT_PAGE_KEYS.HOME,
        );
    }

    if (contentConfig.navigationEnabled !== true) {
        excluded.push(
            CONTENT_PAGE_KEYS.NAVIGATION,
        );
    }

    if (contentConfig.footerEnabled !== true) {
        excluded.push(
            CONTENT_PAGE_KEYS.FOOTER,
        );
    }

    return excluded;
}

/* =========================================================
   48. INTERNAL PUBLISHED PAGE LIST

   Intended for trusted internal operations,
   future sitemap generation and diagnostics.

   This function does not establish a public
   GET /content/pages endpoint.
========================================================= */

export async function listPublishedContentPages({
    limit =
    CONTENT_REPOSITORY_LIMITS.DEFAULT_PAGE_LIMIT,

    offset = 0,
} = {}) {
    assertContentEnabled();

    const normalizedLimit =
        normalizePageListLimit(limit);

    const normalizedOffset =
        normalizePageListOffset(offset);

    const excluded =
        getDisabledPageKeys();

    const conditions = [
        PUBLISHED_PAGE_CONDITIONS,
    ];

    const parameters = [];

    if (excluded.length > 0) {
        conditions.push(
            `page_key NOT IN (${excluded.map(() => '?').join(', ')
            })`,
        );

        parameters.push(
            ...excluded,
        );
    }

    parameters.push(
        normalizedLimit,

        normalizedOffset,
    );

    const rows =
        await queryMany(
            `
                SELECT
                    ${PUBLISHED_PAGE_COLUMNS}

                FROM website_pages

                WHERE ${conditions.join(' AND ')}

                ORDER BY
                    page_key ASC,
                    id ASC

                LIMIT ?

                OFFSET ?
            `,

            parameters,
        );

    if (!Array.isArray(rows)) {
        throw createInvalidRecordError();
    }

    return rows
        .map(mapPublishedContentPage)
        .filter(Boolean);
}

/* =========================================================
   49. INTERNAL PUBLISHED PAGE METADATA LIST
========================================================= */

export async function listPublishedContentMetadata(
    options = {},
) {
    const pages =
        await listPublishedContentPages(
            options,
        );

    return pages.map(
        (page) =>
            ({
                ...page.metadata,

                seo:
                page.seo,
            }),
    );
}

/* =========================================================
   50. PAGE EXISTENCE CHECK

   Does not disclose whether an unavailable page
   exists as a draft.
========================================================= */

export async function publishedContentPageExists(value) {
    const page =
        await findPublishedContentPage(value);

    return page !== null;
}

/* =========================================================
   51. PREVIEW INTEGRATION GUARD

   The existing configuration includes a preview
   feature flag.

   A flag alone does not establish administrator
   authentication or preview authorization.

   Public draft access remains unavailable.
========================================================= */

export function assertContentPreviewAvailable() {
    throw new ContentRepositoryError(
        'Content preview is not available through this repository.',

        CONTENT_REPOSITORY_ERROR_CODES
            .PREVIEW_UNAVAILABLE,

        503,
    );
}

/* =========================================================
   52. REPOSITORY CONFIGURATION
========================================================= */

export function getContentRepositoryConfiguration() {
    return {
        enabled:
            contentConfig.enabled === true,

        homepageEnabled:
            contentConfig.homepageEnabled === true,

        navigationEnabled:
            contentConfig.navigationEnabled === true,

        footerEnabled:
            contentConfig.footerEnabled === true,

        previewConfigured:
            contentConfig.previewEnabled === true,

        publicPreviewAvailable:
            false,

        cacheTtlSeconds:
            contentConfig.cacheTtlSeconds,

        legalPublicationRequired:
            contentConfig.legal?.requirePublication
            !== false,

        publicPublishedContentOnly:
            true,

        databaseTable:
            'website_pages',

        contentStorage:
            'json',

        navigationStorage:
            'website_pages:navigation',

        footerStorage:
            'website_pages:footer',

        pageStatuses: [
            ...Object.values(
                CONTENT_PAGE_STATUSES,
            ),
        ],

        limits: {
            ...CONTENT_REPOSITORY_LIMITS,
        },

        capabilities: {
            publishedPages: true,

            pageSections: true,

            homepageContent: true,

            pageSeo: true,

            legalMetadata: true,

            navigationContent: true,

            footerContent: true,

            sectionOrdering: true,

            sectionVisibility: true,

            separateSectionTable: false,

            separateNavigationTable: false,

            separateFooterTable: false,

            publicDraftAccess: false,

            contentRevisionHistory: false,

            contentAdministration: false,

            repositoryCaching: false,

            publicContentMutation: false,
        },
    };
}

/* =========================================================
   53. DEFAULT REPOSITORY EXPORT
========================================================= */

const contentRepository =
    Object.freeze({
        CONTENT_REPOSITORY_LIMITS,

        CONTENT_REPOSITORY_ERROR_CODES,

        CONTENT_PAGE_KEYS,

        CONTENT_PAGE_STATUSES,

        CONTENT_LEGAL_PAGE_KEYS,

        /* Feature enforcement */

        assertContentEnabled,

        assertHomepageEnabled,

        assertNavigationEnabled,

        assertFooterEnabled,

        assertContentPageEnabled,

        /* Normalization */

        normalizeContentPageKey,

        normalizeContentSectionKey,

        normalizeContentId,

        normalizeContentBoolean,

        normalizeContentSortOrder,

        normalizeContentDateTime,

        normalizeContentEffectiveDate,

        normalizeContentJson,

        normalizePublicContent,

        isContentVisible,

        extractContentSections,

        mapPublishedContentPage,

        /* Published pages */

        findPublishedContentPage,

        requirePublishedContentPage,

        publishedContentPageExists,

        getPageContent,

        getPageDocument,

        getPageMetadata,

        /* Sections */

        getPageSections,

        findContentSection,

        requireContentSection,

        getSectionContent,

        /* SEO */

        getPageSeo,

        /* Homepage */

        getHomepageDocument,

        getHomepageContent,

        getHomepageSections,

        getHomepageSection,

        /* Navigation */

        getNavigationDocument,

        getNavigationContent,

        /* Footer */

        getFooterDocument,

        getFooterContent,

        /* Legal content */

        isLegalContentPage,

        getLegalPageDocument,

        getPrivacyPolicyContent,

        getTermsContent,

        getDeliveryReturnsContent,

        /* Internal operations */

        listPublishedContentPages,

        listPublishedContentMetadata,

        /* Integration guards */

        assertContentPreviewAvailable,

        /* Configuration */

        getContentRepositoryConfiguration,
    });

export default contentRepository;
