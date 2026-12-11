
/* =========================================================
   SUE — Books, Wellness & Growth
   Central Homepage Service
   File: src/services/home.service.js
   ========================================================= */

import {
    apiGet,
    ApiError,
    USE_MOCK_DATA,
    isRequestCancelled,
} from './api.js'

import {
    getHomeContent as getMockHomeContent,
    getEnabledContentItems,
} from '../data/content.js'

import {
    getBooks,
    getBookById,
} from './books.service.js'

import {
    getPrograms,
    getProgramById,
} from './programs.service.js'

import {
    getArticles,
} from './blog.service.js'

/* =========================================================
   API ENDPOINTS
   ========================================================= */

const HOME_ENDPOINTS = {
    home: '/home',
}

/* =========================================================
   SUPPORTED HOMEPAGE SECTIONS
   ========================================================= */

export const HOME_SECTION_KEYS = Object.freeze({
    HERO: 'hero',

    BENEFITS: 'benefits',

    FEATURED_BOOKS: 'featuredBooks',

    WELLNESS_PROGRAMS: 'wellnessPrograms',

    LATEST_BLOG: 'latestBlog',

    ABOUT_PREVIEW: 'aboutPreview',

    NEWSLETTER: 'newsletter',
})

const SUPPORTED_SECTIONS = new Set(
    Object.values(HOME_SECTION_KEYS)
)

const COLLECTION_SECTIONS = new Set([
    HOME_SECTION_KEYS.FEATURED_BOOKS,
    HOME_SECTION_KEYS.WELLNESS_PROGRAMS,
    HOME_SECTION_KEYS.LATEST_BLOG,
])

/* =========================================================
   DEFAULT SEO
   ========================================================= */

const DEFAULT_SEO = {
    title: 'SUE — Books, Wellness & Growth',

    description:
        'Discover inspiring books, wellness programs ' +
        'and meaningful reflections for personal growth.',

    robots: {
        index: true,
        follow: true,
    },
}

/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function normalizeText(value) {
    return String(value ?? '').trim()
}

function normalizeBoolean(
    value,
    fallback = true
) {
    if (
        value === false ||
        value === 0 ||
        value === '0' ||
        value === 'false'
    ) {
        return false
    }

    if (
        value === true ||
        value === 1 ||
        value === '1' ||
        value === 'true'
    ) {
        return true
    }

    return fallback
}

function normalizePositiveInteger(
    value,
    fallback,
    maximum = 100
) {
    const number = Number(value)

    if (
        !Number.isFinite(number) ||
        number < 1
    ) {
        return fallback
    }

    return Math.min(
        Math.floor(number),
        maximum
    )
}

function normalizeSortOrder(
    value,
    fallback
) {
    if (
        value == null ||
        value === ''
    ) {
        return fallback
    }

    const number = Number(value)

    return Number.isFinite(number)
        ? number
        : fallback
}

/* =========================================================
   REQUEST CANCELLATION
   ========================================================= */

function checkAborted(signal) {
    if (signal?.aborted) {
        throw new DOMException(
            'The request was cancelled.',
            'AbortError'
        )
    }
}

/* =========================================================
   NORMALIZE SELECTED ITEM IDENTIFIERS
   ========================================================= */

function normalizeSelectedIds(ids) {
    if (!Array.isArray(ids)) {
        return []
    }

    const normalizedIds = ids
        .filter(
            (id) =>
                typeof id === 'string' ||
                typeof id === 'number'
        )
        .map(
            (id) => normalizeText(id)
        )
        .filter(Boolean)

    return [
        ...new Set(normalizedIds),
    ]
}

/* =========================================================
   NORMALIZE COLLECTION SETTINGS
   ========================================================= */

function normalizeCollectionSettings(
    content,
    defaults = {}
) {
    const collection = isObject(
        content?.collection
    )
        ? content.collection
        : {}

    return {
        source: normalizeText(
            collection.source ||
            defaults.source ||
            'featured'
        ).toLowerCase(),

        sort: normalizeText(
            collection.sort ||
            defaults.sort ||
            'featured'
        ).toLowerCase(),

        selectedIds: normalizeSelectedIds(
            collection.selectedIds ??
            collection.selected_ids
        ),

        limit: normalizePositiveInteger(
            content?.limit,
            defaults.limit || 3,
            defaults.maximum || 20
        ),
    }
}

/* =========================================================
   NORMALIZE COLLECTION ITEMS
   ========================================================= */

function normalizeItems(items) {
    if (!Array.isArray(items)) {
        return []
    }

    const seen = new Set()

    return items.filter((item) => {
        if (!isObject(item)) {
            return false
        }

        const identifier =
            item.id ??
            item.publicId ??
            item.public_id ??
            item.slug

        if (
            identifier == null ||
            identifier === ''
        ) {
            return false
        }

        const key = String(identifier)

        if (seen.has(key)) {
            return false
        }

        seen.add(key)

        return true
    })
}

/* =========================================================
   NORMALIZE SEO
   ========================================================= */

function normalizeSeo(seo) {
    const source = isObject(seo)
        ? seo
        : {}

    const openGraph = isObject(
        source.openGraph ?? source.open_graph
    )
        ? source.openGraph ?? source.open_graph
        : {}

    const robots = isObject(source.robots)
        ? source.robots
        : {}

    const title =
        normalizeText(source.title) ||
        DEFAULT_SEO.title

    const description =
        normalizeText(source.description) ||
        DEFAULT_SEO.description

    return {
        title,

        description,

        keywords: Array.isArray(source.keywords)
            ? source.keywords
                .filter(
                    (keyword) =>
                        typeof keyword === 'string'
                )
                .map(normalizeText)
                .filter(Boolean)
            : [],

        canonicalUrl: normalizeText(
            source.canonicalUrl ??
            source.canonical_url
        ) || null,

        openGraph: {
            title:
                normalizeText(openGraph.title) ||
                title,

            description:
                normalizeText(
                    openGraph.description
                ) || description,

            image:
                normalizeText(openGraph.image) ||
                null,

            type:
                normalizeText(openGraph.type) ||
                'website',

            locale:
                normalizeText(openGraph.locale) ||
                'en_KE',
        },

        robots: {
            index: normalizeBoolean(
                robots.index,
                true
            ),

            follow: normalizeBoolean(
                robots.follow,
                true
            ),
        },
    }
}

/* =========================================================
   NORMALIZE HOMEPAGE SECTION
   ========================================================= */

function normalizeSection(section, index) {
    if (!isObject(section)) {
        return null
    }

    const key = normalizeText(
        section.key ??
        section.sectionKey ??
        section.section_key
    )

    if (!SUPPORTED_SECTIONS.has(key)) {
        return null
    }

    const content = isObject(section.content)
        ? structuredClone(section.content)
        : {}

    const enabled = normalizeBoolean(
        section.enabled ??
        content.enabled,
        true
    )

    const sortOrder = normalizeSortOrder(
        section.sortOrder ??
        section.sort_order ??
        content.sortOrder,
        (index + 1) * 10
    )

    const normalizedSection = {
        key,

        id:
            section.id ??
            content.id ??
            `home-${key}`,

        enabled,

        sortOrder,

        content: {
            ...content,

            enabled,

            sortOrder,
        },
    }

    /* Normalize catalogue collections. */

    if (COLLECTION_SECTIONS.has(key)) {
        normalizedSection.items = normalizeItems(
            section.items
        )

        normalizedSection.collectionError =
            normalizeBoolean(
                section.collectionError,
                false
            )
    }

    /* Normalize repeatable benefits. */

    if (key === HOME_SECTION_KEYS.BENEFITS) {
        normalizedSection.content.items =
            getEnabledContentItems(
                section.items ??
                content.items
            )
    }

    return normalizedSection
}

/* =========================================================
   NORMALIZE HOMEPAGE RESPONSE
   ========================================================= */

function normalizeHomeResponse(
    payload,
    options = {}
) {
    const home = payload?.home ?? payload

    if (
        !isObject(home) ||
        !Array.isArray(home.sections)
    ) {
        throw new ApiError(
            'The server returned invalid homepage information.',
            {
                code: 'INVALID_HOME_RESPONSE',
            }
        )
    }

    const seenSections = new Set()

    const sections = home.sections
        .map(normalizeSection)
        .filter(Boolean)
        .filter((section) => {
            if (seenSections.has(section.key)) {
                return false
            }

            seenSections.add(section.key)

            return true
        })
        .filter(
            (section) =>
                options.includeDisabled === true ||
                section.enabled
        )
        .sort(
            (first, second) =>
                first.sortOrder -
                second.sortOrder
        )

    return {
        seo: normalizeSeo(home.seo),

        sections,

        updatedAt:
            home.updatedAt ??
            home.updated_at ??
            null,

        version:
            home.version ?? null,
    }
}

/* =========================================================
   LOAD MANUALLY SELECTED ITEMS

   Missing or unpublished items are skipped.
   Other request failures are propagated.
   ========================================================= */

async function loadSelectedItems(
    ids,
    loader,
    options = {}
) {
    const results = await Promise.all(
        ids.map(async (id) => {
            checkAborted(options.signal)

            try {
                return await loader(
                    id,
                    {
                        signal: options.signal,
                    }
                )
            } catch (error) {
                if (error?.status === 404) {
                    return null
                }

                throw error
            }
        })
    )

    return normalizeItems(results)
}

/* =========================================================
   LOAD FEATURED BOOK COLLECTION
   ========================================================= */

async function loadBookCollection(
    content,
    options = {}
) {
    const settings = normalizeCollectionSettings(
        content,
        {
            source: 'featured',

            sort: 'featured',

            limit: 8,

            maximum: 20,
        }
    )

    const query = {
        page: 1,

        limit: settings.limit,

        sort: settings.sort,

        signal: options.signal,
    }

    switch (settings.source) {
        case 'manual': {
            return loadSelectedItems(
                settings.selectedIds.slice(
                    0,
                    settings.limit
                ),
                getBookById,
                options
            )
        }

        case 'bestselling':
            query.bestseller = true
            query.sort = 'bestselling'
            break

        case 'newest':
            query.newArrival = true
            query.sort = 'newest'
            break

        case 'latest':
            query.sort = 'newest'
            break

        case 'all':
            break

        case 'featured':
        default:
            query.featured = true
            break
    }

    const result = await getBooks(query)

    return normalizeItems(
        result.items
    )
}

/* =========================================================
   LOAD WELLNESS PROGRAM COLLECTION
   ========================================================= */

async function loadProgramCollection(
    content,
    options = {}
) {
    const settings = normalizeCollectionSettings(
        content,
        {
            source: 'featured',

            sort: 'featured',

            limit: 3,

            maximum: 12,
        }
    )

    const query = {
        page: 1,

        limit: settings.limit,

        sort: settings.sort,

        signal: options.signal,
    }

    switch (settings.source) {
        case 'manual': {
            return loadSelectedItems(
                settings.selectedIds.slice(
                    0,
                    settings.limit
                ),
                getProgramById,
                options
            )
        }

        case 'upcoming':
            query.upcoming = true
            query.sort = 'upcoming'
            break

        case 'open':
            query.registrationOpen = true
            break

        case 'free':
            query.free = true
            break

        case 'latest':
        case 'newest':
            query.sort = 'newest'
            break

        case 'all':
            break

        case 'featured':
        default:
            query.featured = true
            break
    }

    const result = await getPrograms(query)

    return normalizeItems(
        result.items
    )
}

/* =========================================================
   LOAD MANUALLY SELECTED ARTICLES

   Uses the existing published articles service.
   Supports collections spanning multiple pages.
   ========================================================= */

async function loadSelectedArticles(
    selectedIds,
    options = {}
) {
    if (selectedIds.length === 0) {
        return []
    }

    const selected = new Set(selectedIds)

    const matches = new Map()

    const limit = 100

    let page = 1

    const maximumPages = 100

    while (page <= maximumPages) {
        checkAborted(options.signal)

        const result = await getArticles({
            page,

            limit,

            sort: 'latest',

            signal: options.signal,
        })

        const items = normalizeItems(
            result.items
        )

        for (const article of items) {
            const identifiers = [
                article.id,
                article.publicId,
                article.public_id,
                article.slug,
            ]
                .filter(
                    (value) =>
                        value != null
                )
                .map(String)

            for (const identifier of identifiers) {
                if (selected.has(identifier)) {
                    matches.set(
                        identifier,
                        article
                    )
                }
            }
        }

        if (
            matches.size === selected.size ||
            items.length === 0
        ) {
            break
        }

        const pagination = result.pagination

        const hasNextPage =
            typeof pagination?.hasNextPage === 'boolean'
                ? pagination.hasNextPage
                : pagination?.totalPages != null
                    ? page < Number(
                        pagination.totalPages
                    )
                    : items.length === limit

        if (!hasNextPage) {
            break
        }

        page += 1
    }

    return normalizeItems(
        selectedIds
            .map(
                (id) => matches.get(id)
            )
            .filter(Boolean)
    )
}

/* =========================================================
   LOAD BLOG ARTICLE COLLECTION
   ========================================================= */

async function loadArticleCollection(
    content,
    options = {}
) {
    const settings = normalizeCollectionSettings(
        content,
        {
            source: 'latest',

            sort: 'latest',

            limit: 3,

            maximum: 12,
        }
    )

    if (settings.source === 'manual') {
        return loadSelectedArticles(
            settings.selectedIds.slice(
                0,
                settings.limit
            ),
            options
        )
    }

    const result = await getArticles({
        page: 1,

        limit: settings.limit,

        featured:
            settings.source === 'featured'
                ? true
                : undefined,

        sort:
            settings.sort === 'oldest'
                ? 'oldest'
                : 'latest',

        signal: options.signal,
    })

    return normalizeItems(
        result.items
    )
}

/* =========================================================
   COLLECTION LOADERS
   ========================================================= */

const COLLECTION_LOADERS = {
    [HOME_SECTION_KEYS.FEATURED_BOOKS]:
        loadBookCollection,

    [HOME_SECTION_KEYS.WELLNESS_PROGRAMS]:
        loadProgramCollection,

    [HOME_SECTION_KEYS.LATEST_BLOG]:
        loadArticleCollection,
}

/* =========================================================
   POPULATE HOMEPAGE SECTION

   A collection failure should not prevent the
   rest of the homepage from being displayed.
   ========================================================= */

async function populateSection(
    section,
    options = {}
) {
    checkAborted(options.signal)

    const loader =
        COLLECTION_LOADERS[section.key]

    if (!loader) {
        return section
    }

    if (!section.enabled) {
        return {
            ...section,

            items: [],

            collectionError: false,
        }
    }

    try {
        const items = await loader(
            section.content,
            options
        )

        checkAborted(options.signal)

        return {
            ...section,

            items,

            collectionError: false,
        }
    } catch (error) {
        if (
            options.signal?.aborted ||
            isRequestCancelled(error)
        ) {
            throw error
        }

        return {
            ...section,

            items: [],

            collectionError: true,
        }
    }
}

/* =========================================================
   GET MOCK HOMEPAGE

   Collections are loaded concurrently through
   their existing dedicated services.
   ========================================================= */

async function getMockHomePage(
    options = {}
) {
    checkAborted(options.signal)

    const home = normalizeHomeResponse(
        getMockHomeContent({
            includeDisabled:
                options.includeDisabled === true,
        }),
        options
    )

    const sections = await Promise.all(
        home.sections.map(
            (section) =>
                populateSection(
                    section,
                    options
                )
        )
    )

    checkAborted(options.signal)

    return {
        ...home,

        sections,
    }
}

/* =========================================================
   GET LIVE HOMEPAGE

   The backend is responsible for returning
   published sections and populated collections.

   No additional catalogue requests are required.
   ========================================================= */

async function getLiveHomePage(
    options = {}
) {
    checkAborted(options.signal)

    const payload = await apiGet(
        HOME_ENDPOINTS.home,
        {
            signal: options.signal,
        }
    )

    checkAborted(options.signal)

    return normalizeHomeResponse(
        payload,
        options
    )
}

/* =========================================================
   GET COMPLETE HOMEPAGE
   ========================================================= */

export async function getHomePage(
    options = {}
) {
    checkAborted(options.signal)

    if (USE_MOCK_DATA) {
        return getMockHomePage(options)
    }

    return getLiveHomePage(options)
}

/* =========================================================
   GET HOMEPAGE SECTIONS
   ========================================================= */

export async function getHomeSections(
    options = {}
) {
    const home = await getHomePage(
        options
    )

    return home.sections
}

/* =========================================================
   FIND SECTION IN LOADED HOMEPAGE

   Does not initiate another API request.
   ========================================================= */

export function findHomeSection(
    home,
    sectionKey
) {
    if (!Array.isArray(home?.sections)) {
        return null
    }

    const key = normalizeText(
        sectionKey
    )

    return home.sections.find(
        (section) =>
            section.key === key
    ) || null
}

/* =========================================================
   GET INDIVIDUAL HOMEPAGE SECTION
   ========================================================= */

export async function getHomeSection(
    sectionKey,
    options = {}
) {
    const key = normalizeText(
        sectionKey
    )

    if (!SUPPORTED_SECTIONS.has(key)) {
        throw new ApiError(
            'The requested homepage section is not supported.',
            {
                status: 400,

                code: 'INVALID_HOME_SECTION',
            }
        )
    }

    const home = await getHomePage(
        options
    )

    return findHomeSection(
        home,
        key
    )
}

/* =========================================================
   GET HOMEPAGE SEO
   ========================================================= */

export async function getHomeSeo(
    options = {}
) {
    const home = await getHomePage(
        options
    )

    return home.seo
}

/* =========================================================
   CHECK FOR COLLECTION ERRORS
   ========================================================= */

export function hasHomeCollectionErrors(home) {
    if (!Array.isArray(home?.sections)) {
        return false
    }

    return home.sections.some(
        (section) =>
            section.collectionError === true
    )
}

/* =========================================================
   DEFAULT SERVICE EXPORT
   ========================================================= */

const homeService = {
    getHomePage,
    getHomeSections,
    getHomeSection,
    getHomeSeo,
    findHomeSection,
    hasHomeCollectionErrors,
}

export default homeService
