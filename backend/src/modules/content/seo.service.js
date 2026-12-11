import {
    normalizeContentInternalUrl,
    normalizeContentExternalUrl,
} from './content-url.utils.js';

import {
    contentConfig,
    seoConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

/* =========================================================
   SUE — SEO SERVICE

   File:
   src/modules/content/seo.service.js

   Responsibilities:
   - Published page SEO normalization
   - Page titles and descriptions
   - Default metadata configuration
   - Open Graph metadata
   - Canonical URL validation
   - Keywords normalization
   - Robots indexing and following directives
   - Homepage SEO compatibility
   - Explicit public response serialization

   No direct database queries.
   No independent document cache.
   No imports from content.service.js.
   No imports from home.service.js.
   No public editing or preview functionality.
========================================================= */

/* =========================================================
   1. SERVICE LIMITS
========================================================= */

export const SEO_SERVICE_LIMITS = Object.freeze({
    MAX_TITLE_LENGTH: 160,

    MAX_DESCRIPTION_LENGTH: 320,

    MAX_KEYWORDS: 30,

    MAX_KEYWORD_LENGTH: 100,

    MAX_URL_LENGTH: 2000,

    MAX_OPEN_GRAPH_TYPE_LENGTH: 40,

    MAX_LOCALE_LENGTH: 20,

    MAX_PAGE_KEY_LENGTH: 100,

    MAX_RESPONSE_BYTES: 64 * 1024,
});

/* =========================================================
   2. DEFAULT SEO VALUES
========================================================= */

export const SEO_DEFAULT_VALUES = Object.freeze({
    TITLE: 'SUE | Books, Wellness & Growth',

    DESCRIPTION:
        'Discover books, wellness programs and resources for personal growth.',

    OPEN_GRAPH_TYPE: 'website',

    OPEN_GRAPH_LOCALE: 'en_KE',
});

/* =========================================================
   3. ERROR CODES
========================================================= */

export const SEO_SERVICE_ERROR_CODES = Object.freeze({
    CONTENT_DISABLED:
        'CONTENT_DISABLED',

    INVALID_DOCUMENT:
        'INVALID_SEO_DOCUMENT',

    INVALID_PAGE:
        'INVALID_SEO_PAGE',

    PUBLICATION_REQUIRED:
        'SEO_PUBLICATION_REQUIRED',

    INVALID_METADATA:
        'INVALID_SEO_METADATA',

    INVALID_RESPONSE:
        'INVALID_SEO_RESPONSE',

    RESPONSE_TOO_LARGE:
        'SEO_RESPONSE_TOO_LARGE',
});

/* =========================================================
   4. SERVICE ERROR CLASS
========================================================= */

export class SeoServiceError extends ApiError {
    constructor(
        message,
        code = SEO_SERVICE_ERROR_CODES.INVALID_METADATA,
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

        this.name = 'SeoServiceError';
    }
}

/* =========================================================
   5. GENERAL HELPERS
========================================================= */

function isPlainObject(value) {
    if (
        value === null
        || typeof value !== 'object'
        || Array.isArray(value)
    ) {
        return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype
        || prototype === null
    );
}

function asObject(value) {
    return isPlainObject(value)
        ? value
        : {};
}

function firstNonEmptyText(...values) {
    for (const value of values) {
        if (
            typeof value === 'string'
            && value.trim()
        ) {
            return value;
        }
    }

    return '';
}

function truncateText(value, maximum) {
    return Array.from(value)
        .slice(0, maximum)
        .join('');
}

/* =========================================================
   6. CONTENT FEATURE GUARD
========================================================= */

export function assertSeoServiceEnabled() {
    if (contentConfig.enabled !== true) {
        throw new SeoServiceError(
            'Website SEO content is unavailable.',
            SEO_SERVICE_ERROR_CODES.CONTENT_DISABLED,
            503,
        );
    }

    return true;
}

/* =========================================================
   7. SEO TEXT NORMALIZATION

   Metadata is plain text.

   This is not an HTML sanitizer. The frontend
   must render metadata using safe DOM APIs.
========================================================= */

export function normalizeSeoText(
    value,
    fallback = '',
    maximum = SEO_SERVICE_LIMITS.MAX_TITLE_LENGTH,
) {
    const source = firstNonEmptyText(
        value,
        fallback,
    );

    const normalized = source
        .replace(/[\u0000-\u001f\u007f]/gu, ' ')
        .replace(/\s+/gu, ' ')
        .trim();

    return truncateText(
        normalized,
        maximum,
    );
}

/* =========================================================
   8. TITLE NORMALIZATION
========================================================= */

export function normalizeSeoTitle(
    value,
    fallback = seoConfig.defaultTitle,
) {
    return normalizeSeoText(
        value,

        firstNonEmptyText(
            fallback,
            SEO_DEFAULT_VALUES.TITLE,
        ),

        SEO_SERVICE_LIMITS.MAX_TITLE_LENGTH,
    );
}

/* =========================================================
   9. DESCRIPTION NORMALIZATION
========================================================= */

export function normalizeSeoDescription(
    value,
    fallback = seoConfig.defaultDescription,
) {
    return normalizeSeoText(
        value,

        fallback,

        SEO_SERVICE_LIMITS.MAX_DESCRIPTION_LENGTH,
    );
}

/* =========================================================
   10. PAGE KEY NORMALIZATION

   A page key identifies a stored document.

   It is not automatically treated as a
   frontend URL.
========================================================= */

export function normalizeSeoPageKey(value) {
    const key = typeof value === 'string'
        ? value.trim().toLowerCase()
        : '';

    if (
        !key

        || key.length >
        SEO_SERVICE_LIMITS.MAX_PAGE_KEY_LENGTH

        || !/^[a-z0-9_-]+$/u.test(key)
    ) {
        throw new SeoServiceError(
            'The SEO page identifier is invalid.',
            SEO_SERVICE_ERROR_CODES.INVALID_PAGE,
            400,
        );
    }

    return key;
}

/* =========================================================
   11. PUBLICATION VISIBILITY
========================================================= */

const NONPUBLIC_STATUSES = new Set([
    'draft',
    'unpublished',
    'archived',
    'hidden',
    'disabled',
    'inactive',
    'deleted',
]);

function isFalseFlag(value) {
    return (
        value === false
        || value === 0
        || value === '0'
        || value === 'false'
    );
}

function isTrueFlag(value) {
    return (
        value === true
        || value === 1
        || value === '1'
        || value === 'true'
    );
}

function isSeoContentVisible(value) {
    if (!isPlainObject(value)) {
        return false;
    }

    const positiveFlags = [
        'enabled',
        'visible',
        'published',
        'isPublished',
        'is_published',
        'isVisible',
        'is_visible',
        'isActive',
        'is_active',
    ];

    const negativeFlags = [
        'hidden',
        'isHidden',
        'isDraft',
        'isPreview',
        'isMock',
    ];

    for (const key of positiveFlags) {
        if (isFalseFlag(value[key])) {
            return false;
        }
    }

    for (const key of negativeFlags) {
        if (isTrueFlag(value[key])) {
            return false;
        }
    }

    const status = typeof value.status === 'string'
        ? value.status.trim().toLowerCase()
        : '';

    return !NONPUBLIC_STATUSES.has(status);
}

/* =========================================================
   12. AUTHORITATIVE DOCUMENT ENFORCEMENT

   The document must originate from the main
   Content service's published document loader.

   Publication markers alone do not establish
   database provenance.

   Legal publication and effective-date checks
   remain the responsibility of the existing
   Content repository and validation layers.
========================================================= */

export function assertPublishedSeoDocument(document) {
    assertSeoServiceEnabled();

    if (
        !isPlainObject(document)

        || !isPlainObject(document.content)

        || !isPlainObject(document.seo)
    ) {
        throw new SeoServiceError(
            'The SEO document is invalid.',
            SEO_SERVICE_ERROR_CODES.INVALID_DOCUMENT,
        );
    }

    normalizeSeoPageKey(document.pageKey);

    if (
        document.status !== 'published'

        || document.published !== true

        || document.isMock !== false

        || document.isPreview !== false

        || !isSeoContentVisible(document)
    ) {
        throw new SeoServiceError(
            'The SEO document is not publicly available.',
            SEO_SERVICE_ERROR_CODES.PUBLICATION_REQUIRED,
        );
    }

    return document;
}

/* =========================================================
   13. SEO URL INPUT VALIDATION

   Reject:
   - Control characters
   - Backslashes
   - Protocol-relative destinations
   - Embedded credentials
   - Unsupported URL schemes
   - Encoded control characters and backslashes
========================================================= */


/* =========================================================
   14. INTERNAL SEO URL NORMALIZATION

   Root-relative URLs are supported by the
   existing frontend SEO normalizer.
========================================================= */

export function normalizeSeoInternalUrl(value) {
    return normalizeContentInternalUrl(
        value,
        {
            allowFragment: false,
            maxLength: SEO_SERVICE_LIMITS.MAX_URL_LENGTH,
        },
    ) ?? '';
}

/* =========================================================
   15. EXTERNAL SEO URL NORMALIZATION

   The frontend SEO contract accepts HTTPS
   external URLs only.
========================================================= */

export function normalizeSeoExternalUrl(value) {
    return normalizeContentExternalUrl(
        value,
        {
            httpsOnly: true,
            maxLength: SEO_SERVICE_LIMITS.MAX_URL_LENGTH,
        },
    ) ?? '';
}

/* =========================================================
   16. GENERAL SEO URL NORMALIZATION
========================================================= */

export function normalizeSeoUrl(value) {
    return (
        normalizeSeoInternalUrl(value)
        || normalizeSeoExternalUrl(value)
        || ''
    );
}

/* =========================================================
   17. CONFIGURED SITE ORIGIN

   Never derive the canonical origin from
   request Host or forwarding headers.
========================================================= */

export function getConfiguredSeoSiteOrigin() {
    const siteUrl = normalizeSeoExternalUrl(
        seoConfig.siteUrl,
    );

    if (!siteUrl) {
        return '';
    }

    try {
        return new URL(siteUrl).origin;
    } catch {
        return '';
    }
}

/* =========================================================
   18. ABSOLUTE SEO URL RESOLUTION

   Resolve root-relative paths using the
   configured HTTPS site origin when available.

   Otherwise preserve the frontend-supported
   root-relative path.
========================================================= */

export function resolveSeoAbsoluteUrl(value) {
    const normalized = normalizeSeoUrl(value);

    if (!normalized) {
        return '';
    }

    if (!normalized.startsWith('/')) {
        return normalized;
    }

    const origin = getConfiguredSeoSiteOrigin();

    if (!origin) {
        return normalized;
    }

    try {
        const parsed = new URL(
            normalized,
            origin,
        );

        if (parsed.origin !== origin) {
            return '';
        }

        return normalizeSeoExternalUrl(
            parsed.href,
        );
    } catch {
        return '';
    }
}

/* =========================================================
   19. CANONICAL URL NORMALIZATION

   - Explicit canonical values only
   - Remove URL fragments
   - Preserve query parameters
   - Reject cross-origin canonical destinations
     when a trusted site origin is configured

   Cross-origin canonical rejection is a
   conservative application policy.
========================================================= */

export function normalizeSeoCanonicalUrl(value) {
    const normalized = resolveSeoAbsoluteUrl(
        value,
    );

    if (!normalized) {
        return '';
    }

    const origin = getConfiguredSeoSiteOrigin();

    if (normalized.startsWith('/')) {
        const parsed = new URL(
            normalized,
            'https://sue.invalid',
        );

        return normalizeSeoInternalUrl(
            parsed.pathname + parsed.search,
        );
    }

    try {
        const parsed = new URL(normalized);

        if (
            origin
            && parsed.origin !== origin
        ) {
            return '';
        }

        parsed.hash = '';

        return normalizeSeoExternalUrl(
            parsed.href,
        );
    } catch {
        return '';
    }
}

/* =========================================================
   20. OPEN GRAPH IMAGE NORMALIZATION

   Use the first valid configured image.

   External HTTPS images may be hosted on a CDN.
========================================================= */

export function normalizeSeoImageUrl(
    value,
    fallback = seoConfig.defaultOgImage,
) {
    return (
        resolveSeoAbsoluteUrl(value)

        || resolveSeoAbsoluteUrl(fallback)

        || ''
    );
}

/* =========================================================
   21. KEYWORDS NORMALIZATION

   Match the frontend's array-based keyword
   representation.

   No automatic keyword generation.
========================================================= */

export function normalizeSeoKeywords(values) {
    if (!Array.isArray(values)) {
        return [];
    }

    const keywords = [];

    const seen = new Set();

    for (const value of values) {
        if (typeof value !== 'string') {
            continue;
        }

        const keyword = normalizeSeoText(
            value,
            '',
            SEO_SERVICE_LIMITS.MAX_KEYWORD_LENGTH,
        );

        const identity = keyword.toLowerCase();

        if (
            !keyword
            || seen.has(identity)
        ) {
            continue;
        }

        seen.add(identity);

        keywords.push(keyword);

        if (
            keywords.length >=
            SEO_SERVICE_LIMITS.MAX_KEYWORDS
        ) {
            break;
        }
    }

    return keywords;
}

/* =========================================================
   22. OPEN GRAPH TYPE NORMALIZATION

   Website pages use website by default.

   Article and book are recognized standard
   Open Graph types relevant to SUE.

   No domain-specific metadata is fabricated.
========================================================= */

const SUPPORTED_OPEN_GRAPH_TYPES = new Set([
    'website',
    'article',
    'book',
]);

export function normalizeSeoOpenGraphType(value) {
    const type = normalizeSeoText(
        value,
        SEO_DEFAULT_VALUES.OPEN_GRAPH_TYPE,
        SEO_SERVICE_LIMITS.MAX_OPEN_GRAPH_TYPE_LENGTH,
    ).toLowerCase();

    return SUPPORTED_OPEN_GRAPH_TYPES.has(type)
        ? type
        : SEO_DEFAULT_VALUES.OPEN_GRAPH_TYPE;
}

/* =========================================================
   23. OPEN GRAPH LOCALE NORMALIZATION
========================================================= */

export function normalizeSeoLocale(value) {
    const locale = normalizeSeoText(
        value,
        SEO_DEFAULT_VALUES.OPEN_GRAPH_LOCALE,
        SEO_SERVICE_LIMITS.MAX_LOCALE_LENGTH,
    ).replace('-', '_');

    const match = /^([a-z]{2,3})_([a-z]{2})$/iu
        .exec(locale);

    if (!match) {
        return SEO_DEFAULT_VALUES.OPEN_GRAPH_LOCALE;
    }

    return (
        match[1].toLowerCase()
        + '_'
        + match[2].toUpperCase()
    );
}

/* =========================================================
   24. ROBOTS DIRECTIVES

   Global indexing permission is authoritative.

   Missing page-level permission remains false.

   Never infer indexing permission merely
   because a page is published.
========================================================= */

export function normalizeSeoRobots(value) {
    const source =
        value
        && typeof value === 'object'
        && !Array.isArray(value)
            ? value
            : {};

    const enabled =
        seoConfig.indexingEnabled === true
        && isSeoContentVisible(source);

    return {
        index: enabled && source.index === true,
        follow: enabled && source.follow === true,
    };
}

/* =========================================================
   25. ROBOTS META VALUE

   Internal rendering helper.

   The existing API response continues using
   the robots object, not this derived string.
========================================================= */

export function buildSeoRobotsMeta(value) {
    const robots = normalizeSeoRobots(value);

    return [
        robots.index
            ? 'index'
            : 'noindex',

        robots.follow
            ? 'follow'
            : 'nofollow',
    ].join(', ');
}

/* =========================================================
   26. OPEN GRAPH NORMALIZATION
========================================================= */

export function normalizeSeoOpenGraph(
    value,
    {
        title = '',
        description = '',
        image = '',
    } = {},
) {
    const candidate =
        value
        && typeof value === 'object'
        && !Array.isArray(value)
            ? value
            : {};

    const source =
        isSeoContentVisible(candidate)
            ? candidate
            : {};

    return {
        title: normalizeSeoTitle(
            source.title,
            title,
        ),

        description: normalizeSeoDescription(
            source.description,
            description,
        ),

        image: normalizeSeoImageUrl(
            source.image,
            image,
        ),

        type: normalizeSeoOpenGraphType(
            source.type,
        ),

        locale: normalizeSeoLocale(
            source.locale,
        ),
    };
}

/* =========================================================
   27. COMPLETE SEO METADATA NORMALIZATION

   Explicit public DTO.

   Do not spread arbitrary database JSON into
   the public SEO response.

   ogImage is retained as a compatibility
   alias for the existing backend contract.
========================================================= */

export function normalizePageSeo(value) {
    if (
        !value
        || typeof value !== 'object'
        || Array.isArray(value)
    ) {
        throw new ApiError(
            500,
            'The page SEO metadata is invalid.',
            {
                code: 'INVALID_SEO_METADATA',
            },
        );
    }

    if (!isSeoContentVisible(value)) {
        throw new ApiError(
            404,
            'The page SEO metadata is unavailable.',
            {
                code: 'SEO_METADATA_NOT_FOUND',
            },
        );
    }

    const title = normalizeSeoTitle(value.title);

    const description = normalizeSeoDescription(
        value.description,
        seoConfig.defaultDescription || '',
    );

    const candidate =
        value.openGraph
        && typeof value.openGraph === 'object'
        && !Array.isArray(value.openGraph)
            ? value.openGraph
            : {};

    const rawOpenGraph =
        isSeoContentVisible(candidate)
            ? candidate
            : {};

    const image =
        normalizeSeoUrl(rawOpenGraph.image)
        || normalizeSeoUrl(value.ogImage)
        || '';

    const openGraph = normalizeSeoOpenGraph(
        {
            ...rawOpenGraph,
            image,
        },
        {
            title,
            description,
            image: seoConfig.defaultOgImage || '',
        },
    );

    return {
        title,
        description,
        ogImage: openGraph.image,

        keywords: normalizeSeoKeywords(
            value.keywords,
        ),

        canonicalUrl: normalizeSeoCanonicalUrl(
            value.canonicalUrl ?? value.canonical,
        ),

        openGraph,

        robots: normalizeSeoRobots(
            value.robots,
        ),
    };
}

/* =========================================================
   28. DOCUMENT SEO EXTRACTION

   The existing repository provides normalized
   SQL-backed metadata through document.seo.

   Additional metadata may be supplied through
   the existing content JSON.

   content.seo is a proposed storage convention,
   not an additional database column.
========================================================= */

export function extractPublishedDocumentSeo(document) {
    assertPublishedSeoDocument(document);

    function visibleObject(value) {
        if (
            !value
            || typeof value !== 'object'
            || Array.isArray(value)
            || !isSeoContentVisible(value)
        ) {
            return {};
        }

        return value;
    }

    function firstText(...values) {
        for (const value of values) {
            if (
                typeof value === 'string'
                && value.trim()
            ) {
                return value.trim();
            }
        }

        return '';
    }

    const stored = visibleObject(document.seo);

    const jsonSeo = visibleObject(
        document.content.seo,
    );

    const storedOpenGraph = visibleObject(
        stored.openGraph,
    );

    const jsonOpenGraph = visibleObject(
        jsonSeo.openGraph,
    );

    const title = firstText(
        stored.title,
        jsonSeo.title,
        document.title,
        seoConfig.defaultTitle,
    );

    const description = firstText(
        stored.description,
        jsonSeo.description,
        seoConfig.defaultDescription,
    );

    const image =
        normalizeSeoUrl(stored.ogImage)
        || normalizeSeoUrl(storedOpenGraph.image)
        || normalizeSeoUrl(jsonOpenGraph.image)
        || normalizeSeoUrl(jsonSeo.ogImage)
        || normalizeSeoUrl(seoConfig.defaultOgImage);

    return {
        title,
        description,
        ogImage: image,

        keywords:
            jsonSeo.keywords
            ?? stored.keywords,

        canonicalUrl:
            jsonSeo.canonicalUrl
            ?? jsonSeo.canonical
            ?? stored.canonicalUrl
            ?? stored.canonical,

        openGraph: {
            title: firstText(
                jsonOpenGraph.title,
                storedOpenGraph.title,
                title,
            ),

            description: firstText(
                jsonOpenGraph.description,
                storedOpenGraph.description,
                description,
            ),

            image,

            type:
                jsonOpenGraph.type
                ?? storedOpenGraph.type,

            locale:
                jsonOpenGraph.locale
                ?? storedOpenGraph.locale,
        },

        robots:
            jsonSeo.robots
            ?? stored.robots,
    };
}

/* =========================================================
   29. BOUNDED RESPONSE SERIALIZATION
========================================================= */

function serializeBoundedSeoJson(value) {
    let serialized;

    try {
        serialized = JSON.stringify(value);
    } catch {
        throw new SeoServiceError(
            'The SEO response could not be serialized.',
            SEO_SERVICE_ERROR_CODES.INVALID_RESPONSE,
        );
    }

    if (
        typeof serialized !== 'string'

        || Buffer.byteLength(serialized, 'utf8') >
        SEO_SERVICE_LIMITS.MAX_RESPONSE_BYTES
    ) {
        throw new SeoServiceError(
            'The SEO response exceeds its supported size.',
            SEO_SERVICE_ERROR_CODES.RESPONSE_TOO_LARGE,
        );
    }

    return JSON.parse(serialized);
}

/* =========================================================
   30. PUBLIC SEO METADATA SERIALIZATION
========================================================= */

export function serializeSeoMetadata(value) {
    return serializeBoundedSeoJson(
        normalizePageSeo(value),
    );
}

/* =========================================================
   31. BUILD SEO FROM A PUBLISHED DOCUMENT
========================================================= */

export function buildPublishedPageSeo(document) {
    const source =
        extractPublishedDocumentSeo(document);

    return serializeSeoMetadata(source);
}

/* =========================================================
   32. RESPONSE TIMESTAMP NORMALIZATION
========================================================= */

function normalizeSeoTimestamp(value) {
    if (
        value === null
        || value === undefined
        || value === ''
    ) {
        return null;
    }

    if (
        typeof value !== 'string'
        && !(value instanceof Date)
    ) {
        throw new SeoServiceError(
            'The SEO document timestamp is invalid.',
            SEO_SERVICE_ERROR_CODES.INVALID_DOCUMENT,
        );
    }

    const date = value instanceof Date
        ? value
        : new Date(value);

    if (!Number.isFinite(date.getTime())) {
        throw new SeoServiceError(
            'The SEO document timestamp is invalid.',
            SEO_SERVICE_ERROR_CODES.INVALID_DOCUMENT,
        );
    }

    return date.toISOString();
}

/* =========================================================
   33. PUBLIC PAGE SEO RESPONSE

   Existing endpoint:

   GET /content/pages/:page/seo

   Preserve the existing response wrapper
   and publication markers.
========================================================= */

export function serializePageSeoResponse(document) {
    assertPublishedSeoDocument(document);

    return serializeBoundedSeoJson({
        page:
            normalizeSeoPageKey(
                document.pageKey,
            ),

        seo:
            buildPublishedPageSeo(document),

        status:
            'published',

        published:
            true,

        updatedAt:
            normalizeSeoTimestamp(
                document.updatedAt,
            ),

        isMock:
            false,

        isPreview:
            false,
    });
}

/* =========================================================
   34. HOMEPAGE SEO

   Homepage consumers require the SEO object
   itself, not the page SEO response wrapper.
========================================================= */

export function buildHomepageSeo(document) {
    assertPublishedSeoDocument(document);

    if (document.pageKey !== 'home') {
        throw new SeoServiceError(
            'The supplied document is not the Homepage.',
            SEO_SERVICE_ERROR_CODES.INVALID_DOCUMENT,
        );
    }

    return buildPublishedPageSeo(document);
}

/* =========================================================
   35. INTERNAL SEO CONFIGURATION

   Diagnostics only.

   No additional public endpoint is introduced.
========================================================= */

export function getSeoServiceConfiguration() {
    return {
        enabled:
            contentConfig.enabled === true,

        siteOriginConfigured:
            Boolean(
                getConfiguredSeoSiteOrigin(),
            ),

        defaultTitleConfigured:
            Boolean(
                seoConfig.defaultTitle,
            ),

        defaultDescriptionConfigured:
            Boolean(
                seoConfig.defaultDescription,
            ),

        defaultOgImageConfigured:
            Boolean(
                normalizeSeoUrl(
                    seoConfig.defaultOgImage,
                ),
            ),

        indexingEnabled:
            seoConfig.indexingEnabled === true,

        requiresPublishedDocument: true,

        requiresExplicitRobotsPermission: true,

        supportsPageTitles: true,

        supportsMetaDescriptions: true,

        supportsKeywords: true,

        supportsCanonicalUrls: true,

        supportsOpenGraph: true,

        supportsRobotsDirectives: true,

        supportsHomepageSeo: true,

        supportsTwitterSpecificMetadata: false,

        supportsStructuredDataGeneration: false,

        supportsSitemapGeneration: false,

        supportsPublicDraftPreview: false,

        supportsPublicMutations: false,

        supportsAutomaticCanonicalGeneration: false,

        independentDocumentCache: false,

        databaseAccess: false,

        runtimeVerified: false,

        limits: {
            ...SEO_SERVICE_LIMITS,
        },
    };
}

/* =========================================================
   36. DEFAULT SERVICE EXPORT
========================================================= */

const seoService = Object.freeze({
    SEO_SERVICE_LIMITS,

    SEO_DEFAULT_VALUES,

    assertSeoServiceEnabled,

    assertPublishedSeoDocument,

    normalizeSeoText,

    normalizeSeoTitle,

    normalizeSeoDescription,

    normalizeSeoPageKey,

    normalizeSeoInternalUrl,

    normalizeSeoExternalUrl,

    normalizeSeoUrl,

    getConfiguredSeoSiteOrigin,

    resolveSeoAbsoluteUrl,

    normalizeSeoCanonicalUrl,

    normalizeSeoImageUrl,

    normalizeSeoKeywords,

    normalizeSeoOpenGraphType,

    normalizeSeoLocale,

    normalizeSeoRobots,

    buildSeoRobotsMeta,

    normalizeSeoOpenGraph,

    normalizePageSeo,

    extractPublishedDocumentSeo,

    serializeSeoMetadata,

    buildPublishedPageSeo,

    serializePageSeoResponse,

    buildHomepageSeo,

    getSeoServiceConfiguration,
});

export default seoService;
