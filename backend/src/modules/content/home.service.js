import {
    ApiError,
} from '../../utils/api-error.js';

import {
    parseHomepageContentDocument,
    parseHomepageSectionKey,
    selectSupportedHomepageSections,
} from './content.validation.js';

import {
    normalizePublicContent,
} from './content.repository.js';

import {
    buildHomepageSeo as buildDedicatedHomepageSeo,
    serializeSeoMetadata,
} from './seo.service.js';

import {
    getBooks,
    getBookById,
    getBookBySlug,
} from '../books/books.service.js';

import {
    getPrograms,
    getProgramById,
    getProgramBySlug,
} from '../programs/programs.service.js';

import {
    getArticles,
    getArticleById,
    getArticleBySlug,
} from '../blog/blog.service.js';

/* =========================================================
   SUE — HOMEPAGE SERVICE

   File:
   src/modules/content/home.service.js

   Responsibilities:
   - Published Homepage composition
   - Supported section selection
   - Homepage section ordering
   - Books collection hydration
   - Wellness Programs collection hydration
   - Blog article collection hydration
   - Manual collection selection
   - Collection failure isolation
   - Public response serialization
   - Dedicated SEO integration

   Dependencies:
   - Content repository normalization
   - Content validation
   - Books service
   - Programs service
   - Blog service
   - SEO service

   No direct SQL queries.
   No independent Homepage cache.
   No imports from content.service.js.
   No public preview or editing operations.
========================================================= */

/* =========================================================
   1. HOMEPAGE SECTION IDENTIFIERS
========================================================= */

export const HOME_SECTION_KEYS = Object.freeze({
    HERO: 'hero',

    BENEFITS: 'benefits',

    FEATURED_BOOKS: 'featuredBooks',

    WELLNESS_PROGRAMS: 'wellnessPrograms',

    LATEST_BLOG: 'latestBlog',

    ABOUT_PREVIEW: 'aboutPreview',

    NEWSLETTER: 'newsletter',
});

/* =========================================================
   2. HOMEPAGE SERVICE LIMITS
========================================================= */

export const HOME_SERVICE_LIMITS = Object.freeze({
    MAX_SELECTED_IDS: 100,

    MAX_IDENTIFIER_LENGTH: 200,

    MAX_COLLECTION_ITEMS: 20,

    MAX_MANUAL_CONCURRENCY: 4,

    COLLECTION_TIMEOUT_MS: 5000,

    MAX_RESPONSE_BYTES: 2 * 1024 * 1024,
});

/* =========================================================
   3. HOMEPAGE ERROR CODES
========================================================= */

export const HOME_SERVICE_ERROR_CODES = Object.freeze({
    INVALID_DOCUMENT:
        'INVALID_HOMEPAGE_DOCUMENT',

    INVALID_SECTION:
        'INVALID_HOMEPAGE_SECTION',

    SECTION_NOT_FOUND:
        'HOMEPAGE_SECTION_NOT_FOUND',

    INVALID_COLLECTION:
        'INVALID_HOMEPAGE_COLLECTION',

    INVALID_COLLECTION_RESPONSE:
        'INVALID_HOMEPAGE_COLLECTION_RESPONSE',

    COLLECTION_TIMEOUT:
        'HOMEPAGE_COLLECTION_TIMEOUT',

    INVALID_RESPONSE:
        'INVALID_HOMEPAGE_RESPONSE',

    RESPONSE_TOO_LARGE:
        'HOMEPAGE_RESPONSE_TOO_LARGE',
});

/* =========================================================
   4. HOMEPAGE SERVICE ERROR
========================================================= */

export class HomeServiceError extends ApiError {
    constructor(
        message,

        code =
        HOME_SERVICE_ERROR_CODES.INVALID_DOCUMENT,

        statusCode = 500,
    ) {
        super(statusCode, message, {
            code,

            isOperational:
                statusCode < 500
                || statusCode === 503
                || statusCode === 504,

            expose:
                statusCode < 500
                || statusCode === 503
                || statusCode === 504,
        });

        this.name = 'HomeServiceError';
    }
}

/* =========================================================
   5. COLLECTION DEFINITIONS
========================================================= */

export const HOME_COLLECTION_DEFINITIONS =
    Object.freeze({

        [HOME_SECTION_KEYS.FEATURED_BOOKS]:
            Object.freeze({
                domain: 'books',

                defaultSource: 'featured',

                defaultSort: 'featured',

                defaultLimit: 8,

                maximumLimit: 20,

                sources: Object.freeze([
                    'featured',
                    'manual',
                    'bestselling',
                    'newest',
                    'latest',
                    'all',
                ]),

                sorts: Object.freeze([
                    'featured',
                    'newest',
                    'bestselling',
                    'price_asc',
                    'price_desc',
                    'title_asc',
                    'title_desc',
                ]),
            }),

        [HOME_SECTION_KEYS.WELLNESS_PROGRAMS]:
            Object.freeze({
                domain: 'programs',

                defaultSource: 'featured',

                defaultSort: 'featured',

                defaultLimit: 3,

                maximumLimit: 12,

                sources: Object.freeze([
                    'featured',
                    'manual',
                    'upcoming',
                    'open',
                    'free',
                    'latest',
                    'newest',
                    'all',
                ]),
            }),

        [HOME_SECTION_KEYS.LATEST_BLOG]:
            Object.freeze({
                domain: 'blog',

                defaultSource: 'latest',

                defaultSort: 'latest',

                defaultLimit: 3,

                maximumLimit: 12,

                sources: Object.freeze([
                    'latest',
                    'featured',
                    'manual',
                    'all',
                ]),

                sorts: Object.freeze([
                    'latest',
                    'oldest',
                ]),
            }),
    });

/* =========================================================
   6. COLLECTION SERVICE REGISTRY

   All functions below are imported from the
   actual existing domain service modules.

   This registry is internal and immutable.

   No runtime adapter registration is required.
========================================================= */

const COLLECTION_SERVICES = Object.freeze({
    books: Object.freeze({
        list: getBooks,

        findById: getBookById,

        findBySlug: getBookBySlug,
    }),

    programs: Object.freeze({
        list: getPrograms,

        findById: getProgramById,

        findBySlug: getProgramBySlug,
    }),

    blog: Object.freeze({
        list: getArticles,

        findById: getArticleById,

        findBySlug: getArticleBySlug,
    }),
});

/* =========================================================
   7. GENERAL HELPERS
========================================================= */

function isObject(value) {
    return (
        value !== null

        && typeof value === 'object'

        && !Array.isArray(value)
    );
}

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : '';
}

function normalizeLowercaseText(value) {
    return normalizeText(value).toLowerCase();
}

function hasOwn(object, key) {
    return Object.prototype.hasOwnProperty.call(
        object,
        key,
    );
}

/* =========================================================
   8. BOOLEAN NORMALIZATION
========================================================= */

function isExplicitlyFalse(value) {
    return (
        value === false

        || value === 0

        || value === '0'

        || value === 'false'
    );
}

function isExplicitlyTrue(value) {
    return (
        value === true

        || value === 1

        || value === '1'

        || value === 'true'
    );
}

/* =========================================================
   9. HOMEPAGE VISIBILITY

   Content documents and sections are already
   validated by the existing Content module.

   This additional check protects composition
   against explicitly hidden collection entities.

   Domain-specific publication rules remain
   authoritative in the respective domain services.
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

export function isHomepageContentVisible(value) {
    if (!isObject(value)) {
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
        if (
            hasOwn(value, key)

            && isExplicitlyFalse(value[key])
        ) {
            return false;
        }
    }

    for (const key of negativeFlags) {
        if (
            hasOwn(value, key)

            && isExplicitlyTrue(value[key])
        ) {
            return false;
        }
    }

    const status = normalizeLowercaseText(
        value.status,
    );

    return !NONPUBLIC_STATUSES.has(status);
}

/* =========================================================
   10. PUBLISHED HOMEPAGE DOCUMENT VALIDATION

   Reuse the existing Content validation layer.

   Do not independently implement repository
   document schemas.
========================================================= */

export function assertPublishedHomepageDocument(
    document,
) {
    return parseHomepageContentDocument(
        document,
    );
}

/* =========================================================
   11. COLLECTION SECTION IDENTIFICATION
========================================================= */

export function isHomepageCollectionSection(
    sectionKey,
) {
    return hasOwn(
        HOME_COLLECTION_DEFINITIONS,

        sectionKey,
    );
}

function getCollectionDefinition(sectionKey) {
    if (!isHomepageCollectionSection(sectionKey)) {
        throw new HomeServiceError(
            'The requested Homepage collection is invalid.',

            HOME_SERVICE_ERROR_CODES.INVALID_COLLECTION,

            400,
        );
    }

    return HOME_COLLECTION_DEFINITIONS[
        sectionKey
    ];
}

/* =========================================================
   12. COLLECTION LIMIT NORMALIZATION
========================================================= */

function normalizeCollectionLimit(
    value,

    definition,
) {
    if (
        value === undefined

        || value === null

        || value === ''
    ) {
        return definition.defaultLimit;
    }

    if (
        typeof value !== 'number'

        && typeof value !== 'string'
    ) {
        return definition.defaultLimit;
    }

    const limit = Number(value);

    if (
        !Number.isFinite(limit)

        || limit < 1
    ) {
        return definition.defaultLimit;
    }

    return Math.min(
        Math.floor(limit),

        definition.maximumLimit,
    );
}

/* =========================================================
   13. MANUAL IDENTIFIER NORMALIZATION

   Preserve large numeric identifiers as strings.

   Never convert database BIGINT identifiers into
   potentially unsafe JavaScript numbers.
========================================================= */

function normalizeCollectionIdentifier(value) {
    if (
        typeof value === 'number'

        && Number.isSafeInteger(value)

        && value > 0
    ) {
        return String(value);
    }

    if (typeof value !== 'string') {
        return null;
    }

    const identifier = value.trim();

    if (
        !identifier

        || identifier.length >
        HOME_SERVICE_LIMITS.MAX_IDENTIFIER_LENGTH

        || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/u.test(
            identifier,
        )
    ) {
        return null;
    }

    return identifier;
}

/* =========================================================
   14. MANUAL SELECTION NORMALIZATION
========================================================= */

export function normalizeHomepageSelectedIds(
    values,
) {
    if (!Array.isArray(values)) {
        return [];
    }

    const selected = [];

    const seen = new Set();

    for (const value of values) {
        const identifier =
            normalizeCollectionIdentifier(
                value,
            );

        if (
            !identifier

            || seen.has(identifier)
        ) {
            continue;
        }

        seen.add(identifier);

        selected.push(identifier);

        if (
            selected.length >=
            HOME_SERVICE_LIMITS.MAX_SELECTED_IDS
        ) {
            break;
        }
    }

    return selected;
}

/* =========================================================
   15. COLLECTION SOURCE NORMALIZATION
========================================================= */

function normalizeCollectionSource(
    value,

    definition,
) {
    const source =
        normalizeLowercaseText(value);

    return definition.sources.includes(source)

        ? source

        : definition.defaultSource;
}

/* =========================================================
   16. BOOK SORT NORMALIZATION
========================================================= */

function normalizeBookCollectionSort(
    value,

    source,
) {
    if (source === 'bestselling') {
        return 'bestselling';
    }

    if (
        source === 'newest'

        || source === 'latest'
    ) {
        return 'newest';
    }

    const sort =
        normalizeLowercaseText(value);

    const definition =
        HOME_COLLECTION_DEFINITIONS[
            HOME_SECTION_KEYS.FEATURED_BOOKS
        ];

    return definition.sorts.includes(sort)

        ? sort

        : definition.defaultSort;
}

/* =========================================================
   17. PROGRAM SORT NORMALIZATION

   Use the supported Homepage sort modes.

   Do not forward arbitrary stored sort values
   into the strict Programs query validator.
========================================================= */

function normalizeProgramCollectionSort(
    value,

    source,
) {
    if (source === 'upcoming') {
        return 'upcoming';
    }

    if (
        source === 'newest'

        || source === 'latest'
    ) {
        return 'newest';
    }

    const sort =
        normalizeLowercaseText(value);

    const supported = new Set([
        'featured',

        'newest',

        'upcoming',

        'price_asc',

        'price_desc',
    ]);

    return supported.has(sort)

        ? sort

        : 'featured';
}

/* =========================================================
   18. BLOG SORT NORMALIZATION

   Match the frontend Homepage collection
   behavior: oldest when explicitly requested,
   latest otherwise.
========================================================= */

function normalizeBlogCollectionSort(value) {
    return normalizeLowercaseText(value) === 'oldest'

        ? 'oldest'

        : 'latest';
}

/* =========================================================
   19. DOMAIN SORT DISPATCH
========================================================= */

function normalizeCollectionSort(
    domain,

    value,

    source,
) {
    switch (domain) {
        case 'books':
            return normalizeBookCollectionSort(
                value,

                source,
            );

        case 'programs':
            return normalizeProgramCollectionSort(
                value,

                source,
            );

        case 'blog':
            return normalizeBlogCollectionSort(
                value,
            );

        default:
            throw new HomeServiceError(
                'The Homepage collection domain is invalid.',

                HOME_SERVICE_ERROR_CODES.INVALID_COLLECTION,
            );
    }
}

/* =========================================================
   20. COMPLETE COLLECTION SETTINGS

   Existing frontend contract:

   {
       limit: 8,
       collection: {
           source: 'featured',
           sort: 'featured',
           selectedIds: []
       }
   }
========================================================= */

export function normalizeHomepageCollectionSettings(
    sectionKey,

    content,
) {
    const definition =
        getCollectionDefinition(sectionKey);

    const sourceContent = isObject(content)
        ? content
        : {};

    const collection =
        isObject(sourceContent.collection)

            ? sourceContent.collection

            : {};

    const source = normalizeCollectionSource(
        collection.source,

        definition,
    );

    const limit = normalizeCollectionLimit(
        sourceContent.limit,

        definition,
    );

    const sort = normalizeCollectionSort(
        definition.domain,

        collection.sort,

        source,
    );

    const selectedIds =
        normalizeHomepageSelectedIds(
            collection.selectedIds

            ?? collection.selected_ids,
        );

    return Object.freeze({
        sectionKey,

        domain: definition.domain,

        source,

        sort,

        limit,

        selectedIds: Object.freeze(
            selectedIds.slice(0, limit),
        ),
    });
}

/* =========================================================
   21. BOOK COLLECTION QUERY BUILDER

   Supported query properties are confirmed
   against listBooksQuerySchema.
========================================================= */

export function buildHomepageBooksQuery(
    settings,
) {
    const query = {
        page: 1,

        limit: settings.limit,

        sort: settings.sort,
    };

    switch (settings.source) {
        case 'featured':
            query.featured = true;
            break;

        case 'bestselling':
            query.bestseller = true;

            query.sort = 'bestselling';
            break;

        case 'newest':
            query.newArrival = true;

            query.sort = 'newest';
            break;

        case 'latest':
            query.sort = 'newest';
            break;

        case 'all':
            break;

        default:
            throw new HomeServiceError(
                'The Books collection source is invalid.',

                HOME_SERVICE_ERROR_CODES.INVALID_COLLECTION,
            );
    }

    return query;
}

/* =========================================================
   22. PROGRAM COLLECTION QUERY BUILDER

   Supported query properties are confirmed
   against the Programs list query schema.
========================================================= */

export function buildHomepageProgramsQuery(
    settings,
) {
    const query = {
        page: 1,

        limit: settings.limit,

        sort: settings.sort,
    };

    switch (settings.source) {
        case 'featured':
            query.featured = true;
            break;

        case 'upcoming':
            query.upcoming = true;

            query.sort = 'upcoming';
            break;

        case 'open':
            query.registrationOpen = true;
            break;

        case 'free':
            query.free = true;
            break;

        case 'latest':

        case 'newest':
            query.sort = 'newest';
            break;

        case 'all':
            break;

        default:
            throw new HomeServiceError(
                'The Programs collection source is invalid.',

                HOME_SERVICE_ERROR_CODES.INVALID_COLLECTION,
            );
    }

    return query;
}

/* =========================================================
   23. BLOG COLLECTION QUERY BUILDER
========================================================= */

export function buildHomepageBlogQuery(
    settings,
) {
    const query = {
        page: 1,

        limit: settings.limit,

        sort: settings.sort,
    };

    switch (settings.source) {
        case 'featured':
            query.featured = true;
            break;

        case 'latest':

        case 'all':
            break;

        default:
            throw new HomeServiceError(
                'The Blog collection source is invalid.',

                HOME_SERVICE_ERROR_CODES.INVALID_COLLECTION,
            );
    }

    return query;
}

/* =========================================================
   24. COLLECTION QUERY DISPATCH
========================================================= */

export function buildHomepageCollectionQuery(
    settings,
) {
    switch (settings.domain) {
        case 'books':
            return buildHomepageBooksQuery(
                settings,
            );

        case 'programs':
            return buildHomepageProgramsQuery(
                settings,
            );

        case 'blog':
            return buildHomepageBlogQuery(
                settings,
            );

        default:
            throw new HomeServiceError(
                'The Homepage collection domain is invalid.',

                HOME_SERVICE_ERROR_CODES.INVALID_COLLECTION,
            );
    }
}

/* =========================================================
   25. DOMAIN SERVICE RESOLUTION
========================================================= */

function getCollectionService(domain) {
    if (!hasOwn(COLLECTION_SERVICES, domain)) {
        throw new HomeServiceError(
            'The Homepage collection service is unavailable.',

            HOME_SERVICE_ERROR_CODES.INVALID_COLLECTION,

            503,
        );
    }

    return COLLECTION_SERVICES[domain];
}

/* =========================================================
   26. COLLECTION TIMEOUT

   The existing domain services do not receive
   an AbortSignal through their list query schemas.

   This timeout bounds the Homepage wait time.

   It does not cancel an underlying database query.
========================================================= */

async function withCollectionTimeout(
    operation,

    timeoutMs =
    HOME_SERVICE_LIMITS.COLLECTION_TIMEOUT_MS,
) {
    let timeout;

    const state = {
        expired: false,
    };

    try {
        return await Promise.race([
            Promise.resolve().then(
                () => operation(state),
            ),

            new Promise((_, reject) => {
                timeout = setTimeout(() => {
                    state.expired = true;

                    reject(
                        new HomeServiceError(
                            'The Homepage collection timed out.',

                            HOME_SERVICE_ERROR_CODES
                                .COLLECTION_TIMEOUT,

                            504,
                        ),
                    );
                }, timeoutMs);
            }),
        ]);
    } finally {
        clearTimeout(timeout);
    }
}

/* =========================================================
   27. DOMAIN ERROR CLASSIFICATION
========================================================= */

function getErrorStatus(error) {
    const value =
        error?.statusCode

        ?? error?.status

        ?? error?.httpStatus;

    const status = Number(value);

    return Number.isInteger(status)

        ? status

        : null;
}

function isNotFoundError(error) {
    const status = getErrorStatus(error);

    if (status === 404) {
        return true;
    }

    return new Set([
        'BOOK_NOT_FOUND',

        'PROGRAM_NOT_FOUND',

        'ARTICLE_NOT_FOUND',
    ]).has(error?.code);
}

/* =========================================================
   28. MANUAL ENTITY RETRIEVAL

   Numeric identifiers use the existing ID lookup.

   Other supported identifiers use slug lookup.

   Missing or unpublished entities are skipped.

   Operational failures are propagated to the
   section-level error isolation handler.
========================================================= */

async function loadSelectedCollectionItem(
    domain,

    identifier,
) {
    const service =
        getCollectionService(domain);

    try {
        const item = /^\d+$/u.test(identifier)

            ? await service.findById(identifier)

            : await service.findBySlug(identifier);

        return isObject(item)

            ? item

            : null;

    } catch (error) {
        if (isNotFoundError(error)) {
            return null;
        }

        throw error;
    }
}

/* =========================================================
   29. BOUNDED MANUAL COLLECTION LOADING

   Preserve the configured selection order.

   Process no more than four concurrent lookups.

   Stop scheduling new lookups when the collection
   timeout has expired.
========================================================= */

async function loadManualCollection(
    settings,

    timeoutState,
) {
    const identifiers =
        settings.selectedIds.slice(
            0,

            settings.limit,
        );

    if (identifiers.length === 0) {
        return [];
    }

    const results =
        new Array(identifiers.length).fill(null);

    const concurrency =
        Math.min(
            HOME_SERVICE_LIMITS
                .MAX_MANUAL_CONCURRENCY,

            identifiers.length,
        );

    let cursor = 0;

    let failed = false;

    async function worker() {
        while (
            !failed

            && !timeoutState.expired
        ) {
            const index = cursor;

            cursor += 1;

            if (index >= identifiers.length) {
                return;
            }

            try {
                results[index] =
                    await loadSelectedCollectionItem(
                        settings.domain,

                        identifiers[index],
                    );

            } catch (error) {
                failed = true;

                throw error;
            }
        }
    }

    await Promise.all(
        Array.from(
            { length: concurrency },

            () => worker(),
        ),
    );

    return results.filter(
        (item) => item !== null,
    );
}

/* =========================================================
   30. COLLECTION RESPONSE EXTRACTION

   Confirmed domain list service response:

   {
       items: [],
       pagination: {}
   }

   Do not accept speculative alternative wrappers.
========================================================= */

function extractCollectionItems(result) {
    if (
        !isObject(result)

        || !Array.isArray(result.items)

        || isExplicitlyTrue(result.isMock)

        || isExplicitlyTrue(result.isPreview)
    ) {
        throw new HomeServiceError(
            'The Homepage collection returned an invalid response.',

            HOME_SERVICE_ERROR_CODES
                .INVALID_COLLECTION_RESPONSE,
        );
    }

    return result.items;
}

/* =========================================================
   31. COLLECTION ITEM IDENTIFIERS

   Use the normalized public entity identity.

   Keep numeric identifiers as strings.
========================================================= */

export function getHomepageCollectionItemIdentifiers(
    item,
) {
    if (!isObject(item)) {
        return [];
    }

    return [
        ...new Set(
            [
                item.id,

                item.slug,
            ]
                .map(
                    normalizeCollectionIdentifier,
                )
                .filter(Boolean),
        ),
    ];
}

/* =========================================================
   32. COLLECTION ITEM SERIALIZATION

   Domain services already return normalized
   public entity DTOs.

   Preserve those DTOs rather than reconstructing
   incomplete Books, Programs or Blog objects.

   The final Content controller performs the
   additional public response safety checks.
========================================================= */

function normalizeHomepageCollectionItem(item) {
    if (
        !isObject(item)

        || !isHomepageContentVisible(item)
    ) {
        return null;
    }

    const identifiers =
        getHomepageCollectionItemIdentifiers(
            item,
        );

    if (identifiers.length === 0) {
        throw new HomeServiceError(
            'A Homepage collection item has no public identifier.',

            HOME_SERVICE_ERROR_CODES
                .INVALID_COLLECTION_RESPONSE,
        );
    }

    return item;
}

/* =========================================================
   33. COLLECTION DEDUPLICATION

   Preserve service ordering and manual ordering.

   Deduplicate IDs and slugs separately so that
   an ID cannot accidentally collide with an
   unrelated entity's slug.
========================================================= */

export function normalizeHomepageCollectionItems(
    values,

    limit,
) {
    if (!Array.isArray(values)) {
        throw new HomeServiceError(
            'The Homepage collection items are invalid.',

            HOME_SERVICE_ERROR_CODES
                .INVALID_COLLECTION_RESPONSE,
        );
    }

    if (
        values.length >
        HOME_SERVICE_LIMITS.MAX_COLLECTION_ITEMS
    ) {
        throw new HomeServiceError(
            'The Homepage collection exceeds its supported limit.',

            HOME_SERVICE_ERROR_CODES
                .INVALID_COLLECTION_RESPONSE,
        );
    }

    const items = [];

    const seenIds = new Set();

    const seenSlugs = new Set();

    for (const value of values) {
        const item =
            normalizeHomepageCollectionItem(
                value,
            );

        if (!item) {
            continue;
        }

        const id =
            normalizeCollectionIdentifier(
                item.id,
            );

        const slug =
            normalizeCollectionIdentifier(
                item.slug,
            );

        if (
            (id && seenIds.has(id))

            || (slug && seenSlugs.has(slug))
        ) {
            continue;
        }

        if (id) {
            seenIds.add(id);
        }

        if (slug) {
            seenSlugs.add(slug);
        }

        items.push(item);

        if (items.length >= limit) {
            break;
        }
    }

    return items;
}

/* =========================================================
   34. AUTOMATIC COLLECTION LOADING
========================================================= */

async function loadAutomaticCollection(
    settings,
) {
    const service =
        getCollectionService(
            settings.domain,
        );

    const query =
        buildHomepageCollectionQuery(
            settings,
        );

    const result =
        await service.list(query);

    return extractCollectionItems(
        result,
    );
}

/* =========================================================
   35. COMPLETE COLLECTION LOADING
========================================================= */

export async function loadHomepageCollection(
    sectionKey,

    content,
) {
    const settings =
        normalizeHomepageCollectionSettings(
            sectionKey,

            content,
        );

    if (
        settings.source === 'manual'

        && settings.selectedIds.length === 0
    ) {
        return [];
    }

    return withCollectionTimeout(
        async (timeoutState) => {
            const items =
                settings.source === 'manual'

                    ? await loadManualCollection(
                        settings,

                        timeoutState,
                    )

                    : await loadAutomaticCollection(
                        settings,
                    );

            return normalizeHomepageCollectionItems(
                items,

                settings.limit,
            );
        },
    );
}

/* =========================================================
   36. FEATURED BOOKS LOADER
========================================================= */

export async function loadHomepageFeaturedBooks(
    content,
) {
    return loadHomepageCollection(
        HOME_SECTION_KEYS.FEATURED_BOOKS,

        content,
    );
}

/* =========================================================
   37. WELLNESS PROGRAMS LOADER
========================================================= */

export async function loadHomepageWellnessPrograms(
    content,
) {
    return loadHomepageCollection(
        HOME_SECTION_KEYS.WELLNESS_PROGRAMS,

        content,
    );
}

/* =========================================================
   38. LATEST BLOG LOADER
========================================================= */

export async function loadHomepageLatestBlog(
    content,
) {
    return loadHomepageCollection(
        HOME_SECTION_KEYS.LATEST_BLOG,

        content,
    );
}

/* =========================================================
   39. SECTION ORDERING

   Preserve original ordering when two sections
   share the same sortOrder.
========================================================= */

export function sortHomepageSections(sections) {
    if (!Array.isArray(sections)) {
        throw new HomeServiceError(
            'The Homepage sections are invalid.',

            HOME_SERVICE_ERROR_CODES.INVALID_SECTION,
        );
    }

    return sections
        .map((section, index) => ({
            section,

            index,
        }))
        .sort((first, second) => {
            return (
                first.section.sortOrder

                - second.section.sortOrder

                || first.index - second.index
            );
        })
        .map(
            ({ section }) => section,
        );
}

/* =========================================================
   40. STATIC CONTENT ITEM NORMALIZATION

   Reuse the existing repository's public content
   normalization instead of maintaining another
   recursive visibility implementation.
========================================================= */

function normalizeStaticContentItems(values) {
    if (!Array.isArray(values)) {
        return [];
    }

    const normalized =
        normalizePublicContent({
            items: values,
        });

    const items =
        Array.isArray(normalized?.items)

            ? normalized.items

            : [];

    return items
        .filter(
            (item) =>
                isObject(item)

                && isHomepageContentVisible(item),
        )
        .map((item, index) => ({
            item,

            index,

            order:
                Number.isFinite(
                    Number(item.sortOrder),
                )

                    ? Number(item.sortOrder)

                    : (index + 1) * 10,
        }))
        .sort((first, second) => {
            return (
                first.order - second.order

                || first.index - second.index
            );
        })
        .map(
            ({ item }) => item,
        );
}

/* =========================================================
   41. HOMEPAGE SECTION NORMALIZATION

   The repository already supplies:

   {
       id,
       key,
       enabled,
       sortOrder,
       content
   }

   Preserve this contract.
========================================================= */

export function normalizeHomepageSection(
    section,
) {
    if (
        !isObject(section)

        || !isObject(section.content)
    ) {
        throw new HomeServiceError(
            'The Homepage section is invalid.',

            HOME_SERVICE_ERROR_CODES.INVALID_SECTION,
        );
    }

    if (
        !isHomepageContentVisible(section)

        || !isHomepageContentVisible(
            section.content,
        )
    ) {
        return null;
    }

    const key =
        parseHomepageSectionKey(
            section.key,
        );

    const content =
        normalizePublicContent(
            section.content,
        );

    if (!isObject(content)) {
        return null;
    }

    const normalized = {
        id: section.id,

        key,

        enabled: true,

        sortOrder: section.sortOrder,

        content: {
            ...content,

            enabled: true,

            sortOrder: section.sortOrder,
        },
    };

    if (
        isHomepageCollectionSection(key)
    ) {
        /*
         * Collection items must originate from
         * the current domain service response.
         *
         * Never return stored or stale entity
         * snapshots from website_pages.content.
         */

        delete normalized.content.items;

        normalized.items = [];

        normalized.collectionError = false;
    }

    if (
        key === HOME_SECTION_KEYS.BENEFITS
    ) {
        normalized.content.items =
            normalizeStaticContentItems(
                section.items

                ?? content.items,
            );
    }

    return normalized;
}

/* =========================================================
   42. SUPPORTED HOMEPAGE SECTION SELECTION

   Reuse the existing strict Content validation
   helper for the section collection.
========================================================= */

export function getSupportedHomepageSections(
    document,
) {
    const sections =
        selectSupportedHomepageSections(
            document.sections,
        );

    const normalized = [];

    const seen = new Set();

    for (const section of sections) {
        const result =
            normalizeHomepageSection(
                section,
            );

        if (
            !result

            || seen.has(result.key)
        ) {
            continue;
        }

        seen.add(result.key);

        normalized.push(result);
    }

    return sortHomepageSections(
        normalized,
    );
}

/* =========================================================
   43. COLLECTION FAILURE DIAGNOSTICS

   Log only the section identifier and error code.

   Do not expose database errors, SQL statements,
   stack traces or selected entity identifiers
   in the public Homepage response.
========================================================= */

function reportCollectionFailure(
    sectionKey,

    error,
) {
    const rawCode =
        typeof error?.code === 'string'

            ? error.code

            : '';

    const code =
        /^[A-Z0-9_]{1,80}$/u.test(rawCode)

            ? rawCode

            : 'HOMEPAGE_COLLECTION_FAILED';

    console.warn(
        '[SUE Homepage] Collection unavailable.',

        {
            section: sectionKey,

            code,
        },
    );
}

/* =========================================================
   44. SECTION COLLECTION HYDRATION

   Each collection fails independently.

   An unavailable Books collection must not
   prevent Programs, Blog or static Homepage
   sections from being returned.
========================================================= */

export async function populateHomepageSection(
    section,
) {
    if (
        !isHomepageCollectionSection(
            section.key,
        )
    ) {
        return section;
    }

    try {
        const items =
            await loadHomepageCollection(
                section.key,

                section.content,
            );

        return {
            ...section,

            items,

            collectionError: false,
        };

    } catch (error) {
        reportCollectionFailure(
            section.key,

            error,
        );

        return {
            ...section,

            items: [],

            collectionError: true,
        };
    }
}

/* =========================================================
   45. JSON RESPONSE SIZE ENFORCEMENT

   Domain services and Content validation provide
   the normalized public data structures.

   The Content controller remains responsible
   for final HTTP response safety validation.
========================================================= */

function serializeBoundedJson(value) {
    let serialized;

    try {
        serialized = JSON.stringify(value);

    } catch {
        throw new HomeServiceError(
            'The Homepage response could not be serialized.',

            HOME_SERVICE_ERROR_CODES.INVALID_RESPONSE,
        );
    }

    if (typeof serialized !== 'string') {
        throw new HomeServiceError(
            'The Homepage response is invalid.',

            HOME_SERVICE_ERROR_CODES.INVALID_RESPONSE,
        );
    }

    if (
        Buffer.byteLength(
            serialized,

            'utf8',
        ) >
        HOME_SERVICE_LIMITS.MAX_RESPONSE_BYTES
    ) {
        throw new HomeServiceError(
            'The Homepage response exceeds its supported size.',

            HOME_SERVICE_ERROR_CODES.RESPONSE_TOO_LARGE,
        );
    }

    return JSON.parse(serialized);
}

/* =========================================================
   46. HOMEPAGE SEO NORMALIZATION

   Retain the previously established helper name.

   Delegate all SEO metadata processing to the
   dedicated SEO service.
========================================================= */

export function normalizeHomepageSeo(value) {
    return serializeSeoMetadata(value);
}

/* =========================================================
   47. HOMEPAGE SEO FROM PUBLISHED DOCUMENT
========================================================= */

export function buildHomepageSeo(document) {
    const publishedDocument =
        assertPublishedHomepageDocument(
            document,
        );

    return buildDedicatedHomepageSeo(
        publishedDocument,
    );
}

/* =========================================================
   48. INTERNAL HOMEPAGE RESPONSE BUILDER

   The document has already passed the existing
   strict Homepage document validation.
========================================================= */

function createHomepageResponse(
    document,

    sections,
) {
    return {
        seo:
            buildDedicatedHomepageSeo(
                document,
            ),

        sections,

        updatedAt:
            document.updatedAt ?? null,

        version:
            document.version ?? null,

        publishedAt:
            document.publishedAt ?? null,

        status:
            'published',

        published:
            true,

        isMock:
            false,

        isPreview:
            false,
    };
}

/* =========================================================
   49. PUBLIC HOMEPAGE RESPONSE SERIALIZATION
========================================================= */

export function serializeHomepageResponse(
    document,

    sections,
) {
    const publishedDocument =
        assertPublishedHomepageDocument(
            document,
        );

    if (!Array.isArray(sections)) {
        throw new HomeServiceError(
            'The composed Homepage sections are invalid.',

            HOME_SERVICE_ERROR_CODES.INVALID_SECTION,
        );
    }

    return serializeBoundedJson(
        createHomepageResponse(
            publishedDocument,

            sections,
        ),
    );
}

/* =========================================================
   50. COMPLETE HOMEPAGE COMPOSITION

   Called by content.service.js after authoritative
   document retrieval.

   Static sections are returned without domain
   queries.

   Collection sections are hydrated concurrently.
========================================================= */

export async function buildHomepageContent(
    document,
) {
    const publishedDocument =
        assertPublishedHomepageDocument(
            document,
        );

    const sections =
        getSupportedHomepageSections(
            publishedDocument,
        );

    const hydratedSections =
        await Promise.all(
            sections.map(
                populateHomepageSection,
            ),
        );

    const orderedSections =
        sortHomepageSections(
            hydratedSections,
        );

    return serializeBoundedJson(
        createHomepageResponse(
            publishedDocument,

            orderedSections,
        ),
    );
}

/* =========================================================
   51. INDIVIDUAL HOMEPAGE SECTION COMPOSITION

   Only hydrate the requested section.

   Do not query unrelated Homepage collections.
========================================================= */

export async function buildHomepageSection(
    document,

    sectionKey,
) {
    const publishedDocument =
        assertPublishedHomepageDocument(
            document,
        );

    const key =
        parseHomepageSectionKey(
            sectionKey,
        );

    const sections =
        getSupportedHomepageSections(
            publishedDocument,
        );

    const section = sections.find(
        (item) => item.key === key,
    );

    if (!section) {
        throw new HomeServiceError(
            'The requested Homepage section was not found.',

            HOME_SERVICE_ERROR_CODES.SECTION_NOT_FOUND,

            404,
        );
    }

    const populated =
        await populateHomepageSection(
            section,
        );

    return serializeBoundedJson({
        ...populated,

        page: 'home',

        pageKey: 'home',

        status: 'published',

        published: true,

        isMock: false,

        isPreview: false,
    });
}

/* =========================================================
   52. COLLECTION INTEGRATION DIAGNOSTICS

   Internal configuration information only.

   Imported functions are connected statically.

   This does not claim runtime verification.
========================================================= */

export function getHomepageCollectionIntegrationStatus() {
    return [
        {
            domain: 'books',

            configured: true,

            listService: 'getBooks',

            idService: 'getBookById',

            slugService: 'getBookBySlug',

            runtimeVerified: false,
        },

        {
            domain: 'programs',

            configured: true,

            listService: 'getPrograms',

            idService: 'getProgramById',

            slugService: 'getProgramBySlug',

            runtimeVerified: false,
        },

        {
            domain: 'blog',

            configured: true,

            listService: 'getArticles',

            idService: 'getArticleById',

            slugService: 'getArticleBySlug',

            runtimeVerified: false,
        },
    ];
}

/* =========================================================
   53. HOMEPAGE SERVICE CONFIGURATION

   Internal diagnostics only.

   No new public endpoint.
========================================================= */

export function getHomepageServiceConfiguration() {
    return {
        supportedSections:
            Object.values(
                HOME_SECTION_KEYS,
            ),

        collectionSections:
            Object.keys(
                HOME_COLLECTION_DEFINITIONS,
            ),

        collectionIntegrations:
            getHomepageCollectionIntegrationStatus(),

        requiresPublishedDocument: true,

        supportsManualCollections: true,

        supportsAutomaticCollections: true,

        supportsSectionOrdering: true,

        supportsCollectionErrorIsolation: true,

        supportsIndividualSections: true,

        supportsDedicatedSeo: true,

        supportsPublicPreview: false,

        supportsPublicMutations: false,

        supportsStoredCollectionSnapshots: false,

        supportsRuntimeAdapterRegistration: false,

        supportsDatabaseQueryCancellation: false,

        independentDocumentCache: false,

        directDatabaseAccess: false,

        runtimeVerified: false,

        limits: {
            ...HOME_SERVICE_LIMITS,
        },
    };
}

/* =========================================================
   54. DEFAULT HOMEPAGE SERVICE EXPORT
========================================================= */

const homeService = Object.freeze({
    HOME_SECTION_KEYS,

    HOME_SERVICE_LIMITS,

    HOME_COLLECTION_DEFINITIONS,

    assertPublishedHomepageDocument,

    isHomepageContentVisible,

    isHomepageCollectionSection,

    normalizeHomepageSelectedIds,

    normalizeHomepageCollectionSettings,

    buildHomepageBooksQuery,

    buildHomepageProgramsQuery,

    buildHomepageBlogQuery,

    buildHomepageCollectionQuery,

    getHomepageCollectionItemIdentifiers,

    normalizeHomepageCollectionItems,

    loadHomepageCollection,

    loadHomepageFeaturedBooks,

    loadHomepageWellnessPrograms,

    loadHomepageLatestBlog,

    sortHomepageSections,

    normalizeHomepageSection,

    getSupportedHomepageSections,

    populateHomepageSection,

    normalizeHomepageSeo,

    buildHomepageSeo,

    serializeHomepageResponse,

    buildHomepageContent,

    buildHomepageSection,

    getHomepageCollectionIntegrationStatus,

    getHomepageServiceConfiguration,
});

export default homeService;
