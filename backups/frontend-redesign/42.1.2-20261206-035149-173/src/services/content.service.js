
/* =========================================================
   SUE — Books, Wellness & Growth
   Website Content Service
   File: src/services/content.service.js
   ========================================================= */

import {
    apiGet,
    ApiError,
    USE_MOCK_DATA,
    isRequestCancelled,
} from './api.js'

import {
    getPageContent as getMockPageContent,
    getSectionContent as getMockSectionContent,
    getPageSeo as getMockPageSeo,
} from '../data/content.js'

/* =========================================================
   SERVICE CONFIGURATION
   ========================================================= */

const CONTENT_ENABLED =
    import.meta.env.VITE_DYNAMIC_CONTENT_ENABLED !== 'false'

const HOMEPAGE_ENABLED =
    import.meta.env.VITE_DYNAMIC_HOMEPAGE_ENABLED !== 'false'

const NAVIGATION_ENABLED =
    import.meta.env.VITE_DYNAMIC_NAVIGATION_ENABLED === 'true'

const FOOTER_ENABLED =
    import.meta.env.VITE_DYNAMIC_FOOTER_ENABLED === 'true'

const DEVELOPMENT_MODE =
    import.meta.env.DEV === true

const MOCK_MODE =
    DEVELOPMENT_MODE && USE_MOCK_DATA

/* =========================================================
   PAGE IDENTIFIERS
   ========================================================= */

export const CONTENT_PAGES = Object.freeze({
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
})

/* =========================================================
   CONTENT ENDPOINTS
   ========================================================= */

const CONTENT_ENDPOINTS = Object.freeze({
    page: (page) =>
        `/content/pages/${encodeURIComponent(page)}`,

    section: (page, section) =>
        `/content/pages/${encodeURIComponent(page)}` +
        `/sections/${encodeURIComponent(section)}`,

    seo: (page) =>
        `/content/pages/${encodeURIComponent(page)}/seo`,

    navigation: '/content/navigation',

    footer: '/content/footer',
})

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

function hasOwnProperty(object, key) {
    return (
        object != null &&
        Object.prototype.hasOwnProperty.call(
            object,
            key
        )
    )
}

function normalizeText(
    value,
    fallback = '',
    maximumLength = 5000
) {
    return typeof value === 'string'
        ? value.trim().slice(0, maximumLength)
        : fallback
}

function normalizeSortOrder(value, fallback = 0) {
    if (
        value === null ||
        value === undefined ||
        value === '' ||
        typeof value === 'boolean'
    ) {
        return fallback
    }

    const number = Number(value)

    return Number.isFinite(number)
        ? number
        : fallback
}

function normalizeBoolean(value, fallback = true) {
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

/* =========================================================
   IDENTIFIER VALIDATION
   ========================================================= */

function normalizeIdentifier(value, label) {
    const identifier =
        typeof value === 'string'
            ? value.trim()
            : ''

    if (!identifier) {
        throw new ApiError(
            `${label} is required.`,
            {
                status: 400,

                code: 'CONTENT_IDENTIFIER_REQUIRED',
            }
        )
    }

    if (
        !/^[a-zA-Z0-9_-]{1,128}$/.test(identifier)
    ) {
        throw new ApiError(
            `${label} is invalid.`,
            {
                status: 400,

                code: 'INVALID_CONTENT_IDENTIFIER',
            }
        )
    }

    return identifier
}

function normalizePageIdentifier(page) {
    return normalizeIdentifier(
        page,
        'Page identifier'
    ).toLowerCase()
}

function normalizeSectionIdentifier(section) {
    return normalizeIdentifier(
        section,
        'Section identifier'
    )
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
   CONTENT AVAILABILITY
   ========================================================= */

function isContentVisible(content) {
    if (!isObject(content)) {
        return false
    }

    if (
        !normalizeBoolean(content.enabled) ||
        !normalizeBoolean(content.visible) ||
        !normalizeBoolean(content.published)
    ) {
        return false
    }

    const status = normalizeText(
        content.status,
        '',
        40
    ).toLowerCase()

    if (
        status &&
        !['published', 'active'].includes(status)
    ) {
        return false
    }

    return true
}

function requirePublishedContent(
    content,
    message = 'The requested content is unavailable.'
) {
    if (!isContentVisible(content)) {
        throw new ApiError(message, {
            status: 404,

            code: 'CONTENT_UNAVAILABLE',
        })
    }

    return content
}

/* =========================================================
   CONTENT RESPONSE VALIDATION
   ========================================================= */

function validateContent(payload) {
    if (!isObject(payload)) {
        throw new ApiError(
            'The server returned invalid website content.',
            {
                code: 'INVALID_CONTENT_RESPONSE',
            }
        )
    }

    return payload
}

/* =========================================================
   SERVICE AVAILABILITY
   ========================================================= */

function requireContentService(page = '') {
    if (!CONTENT_ENABLED) {
        throw new ApiError(
            'Website content services are disabled.',
            {
                code: 'CONTENT_SERVICE_DISABLED',
            }
        )
    }

    if (
        page === CONTENT_PAGES.HOME &&
        !HOMEPAGE_ENABLED
    ) {
        throw new ApiError(
            'Dynamic homepage content is disabled.',
            {
                code: 'HOMEPAGE_CONTENT_DISABLED',
            }
        )
    }

    if (USE_MOCK_DATA && !DEVELOPMENT_MODE) {
        throw new ApiError(
            'Development content is unavailable in production.',
            {
                code: 'MOCK_CONTENT_NOT_ALLOWED',
            }
        )
    }
}

/* =========================================================
   REQUEST OPTIONS
   ========================================================= */

function getRequestOptions(options = {}) {
    checkAborted(options.signal)

    return {
        signal: options.signal,

        headers: {
            ...(options.refresh === true
                ? {
                    'Cache-Control': 'no-cache',
                }
                : {}),
        },
    }
}

/* =========================================================
   CONTENT NOT FOUND ERRORS
   ========================================================= */

function createPageNotFoundError() {
    return new ApiError(
        'The requested page content was not found.',
        {
            status: 404,

            code: 'PAGE_CONTENT_NOT_FOUND',
        }
    )
}

function createSectionNotFoundError() {
    return new ApiError(
        'The requested section was not found.',
        {
            status: 404,

            code: 'SECTION_CONTENT_NOT_FOUND',
        }
    )
}

/* =========================================================
   PAGE RESPONSE EXTRACTION

   Supports both:

   {
       hero: {},
       benefits: {}
   }

   and:

   {
       slug: 'home',
       status: 'published',
       content: {}
   }
   ========================================================= */

function extractPageContent(payload) {
    const response = validateContent(payload)

    requirePublishedContent(response)

    const page = isObject(response.page)
        ? response.page
        : response

    requirePublishedContent(page)

    const content = validateContent(
        page.content ?? page
    )

    requirePublishedContent(content)

    return content
}

/* =========================================================
   SECTION RESPONSE EXTRACTION
   ========================================================= */

function extractSectionContent(payload) {
    const response = validateContent(payload)

    requirePublishedContent(response)

    const section = validateContent(
        response.section ??
        response.content ??
        response
    )

    requirePublishedContent(section)

    if (isObject(section.content)) {
        requirePublishedContent(section.content)

        const {
            content,
            ...metadata
        } = section

        return {
            ...metadata,
            ...content,
        }
    }

    return section
}

/* =========================================================
   GET PAGE CONTENT

   Preserves the original service interface.
   ========================================================= */

export async function getPageContent(
    page,
    options = {}
) {
    const normalizedPage =
        normalizePageIdentifier(page)

    requireContentService(normalizedPage)

    checkAborted(options.signal)

    if (MOCK_MODE) {
        const content = getMockPageContent(
            normalizedPage
        )

        if (!content) {
            throw createPageNotFoundError()
        }

        checkAborted(options.signal)

        return extractPageContent(content)
    }

    const payload = await apiGet(
        CONTENT_ENDPOINTS.page(normalizedPage),

        getRequestOptions(options)
    )

    checkAborted(options.signal)

    return extractPageContent(payload)
}

/* =========================================================
   GET SECTION CONTENT

   Preserves the original service interface.
   ========================================================= */

export async function getSectionContent(
    page,
    section,
    options = {}
) {
    const normalizedPage =
        normalizePageIdentifier(page)

    const normalizedSection =
        normalizeSectionIdentifier(section)

    requireContentService(normalizedPage)

    checkAborted(options.signal)

    if (MOCK_MODE) {
        const pageContent = getMockPageContent(
            normalizedPage
        )

        if (!pageContent) {
            throw createPageNotFoundError()
        }

        requirePublishedContent(pageContent)

        const content = getMockSectionContent(
            normalizedPage,
            normalizedSection
        )

        if (!content) {
            throw createSectionNotFoundError()
        }

        checkAborted(options.signal)

        return extractSectionContent(content)
    }

    const payload = await apiGet(
        CONTENT_ENDPOINTS.section(
            normalizedPage,
            normalizedSection
        ),

        getRequestOptions(options)
    )

    checkAborted(options.signal)

    return extractSectionContent(payload)
}

/* =========================================================
   SECTION NORMALIZATION
   ========================================================= */

function normalizeSection(
    section,
    fallbackKey,
    index
) {
    if (!isObject(section)) {
        return null
    }

    const key = normalizeText(
        section.key ||
        section.slug ||
        fallbackKey ||
        section.id,
        '',
        128
    )

    if (
        !key ||
        !/^[a-zA-Z0-9_-]{1,128}$/.test(key)
    ) {
        return null
    }

    const content = isObject(section.content)
        ? section.content
        : section

    return {
        key,

        id: normalizeText(
            section.id ?? content.id,
            key,
            128
        ),

        enabled:
            isContentVisible(section) &&
            isContentVisible(content),

        sortOrder: normalizeSortOrder(
            section.sortOrder ??
            content.sortOrder,

            (index + 1) * 10
        ),

        content,
    }
}

/* =========================================================
   EXTRACT PAGE SECTIONS
   ========================================================= */

export function extractPageSections(
    pageContent,
    options = {}
) {
    if (!isObject(pageContent)) {
        return []
    }

    const includeDisabled =
        MOCK_MODE &&
        options.includeDisabled === true

    const reservedKeys = new Set([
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
    ])

    const source =
        pageContent.sections ?? pageContent

    let sections = []

    if (Array.isArray(source)) {
        sections = source.map(
            (section, index) =>
                normalizeSection(
                    section,
                    '',
                    index
                )
        )
    } else if (isObject(source)) {
        sections = Object.entries(source)
            .filter(
                ([key, content]) =>
                    !reservedKeys.has(key) &&
                    (
                        isObject(content) ||
                        Array.isArray(content)
                    )
            )
            .map(([key, content], index) => {
                const sectionContent =
                    Array.isArray(content)
                        ? {
                            id: key,

                            enabled: true,

                            items: content,
                        }
                        : content

                return normalizeSection(
                    sectionContent,
                    key,
                    index
                )
            })
    }

    const seen = new Set()

    return sections
        .filter(Boolean)
        .filter((section) => {
            if (seen.has(section.key)) {
                return false
            }

            seen.add(section.key)

            return (
                includeDisabled ||
                section.enabled
            )
        })
        .sort(
            (first, second) =>
                first.sortOrder -
                second.sortOrder
        )
}

/* =========================================================
   GET PAGE SECTIONS
   ========================================================= */

export async function getPageSections(
    page,
    options = {}
) {
    const content = await getPageContent(
        page,
        options
    )

    return extractPageSections(
        content,
        options
    )
}

/* =========================================================
   FIND SECTION IN EXISTING PAGE CONTENT

   Avoids an additional API request when the page
   content has already been retrieved.
   ========================================================= */

export function findPageSection(
    pageContent,
    sectionKey
) {
    const normalizedSection =
        normalizeSectionIdentifier(sectionKey)

    const sections = extractPageSections(
        pageContent
    )

    return sections.find(
        (section) =>
            section.key === normalizedSection
    ) ?? null
}

/* =========================================================
   CONTENT COLLECTION ITEMS
   ========================================================= */

export function getEnabledContentItems(
    items = []
) {
    if (!Array.isArray(items)) {
        return []
    }

    return items
        .filter(isContentVisible)
        .map((item, index) => ({
            item,

            sortOrder: normalizeSortOrder(
                item.sortOrder,
                (index + 1) * 10
            ),
        }))
        .sort(
            (first, second) =>
                first.sortOrder -
                second.sortOrder
        )
        .map(({ item }) => item)
}

/* =========================================================
   SEO NORMALIZATION
   ========================================================= */

function normalizeKeywords(value) {
    const keywords = Array.isArray(value)
        ? value
        : typeof value === 'string'
            ? value.split(',')
            : []

    return [
        ...new Set(
            keywords
                .filter(
                    (keyword) =>
                        typeof keyword === 'string'
                )
                .map(
                    (keyword) =>
                        normalizeText(
                            keyword,
                            '',
                            100
                        )
                )
                .filter(Boolean)
        ),
    ].slice(0, 30)
}

function normalizeSeoUrl(value) {
    const url = normalizeText(
        value,
        '',
        2000
    )

    if (!url) {
        return ''
    }

    if (
        url.includes('\\') ||
        Array.from(url).some(
            (character) =>
                character.charCodeAt(0) < 32 ||
                character.charCodeAt(0) === 127
        )
    ) {
        return ''
    }

    try {
        if (
            url.startsWith('/') &&
            !url.startsWith('//')
        ) {
            const parsed = new URL(
                url,
                'https://sue.invalid'
            )

            return parsed.origin ===
                'https://sue.invalid'
                ? parsed.pathname +
                parsed.search +
                parsed.hash
                : ''
        }

        const parsed = new URL(url)

        if (
            parsed.protocol !== 'https:' ||
            parsed.username ||
            parsed.password
        ) {
            return ''
        }

        return parsed.href
    } catch {
        return ''
    }
}

export function normalizePageSeo(value) {
    const source = isObject(value)
        ? value
        : {}

    const openGraph = isObject(source.openGraph)
        ? source.openGraph
        : {}

    const robots = isObject(source.robots)
        ? source.robots
        : {}

    const indexingEnabled =
        !DEVELOPMENT_MODE &&
        !USE_MOCK_DATA &&
        import.meta.env
            .VITE_SEARCH_ENGINE_INDEXING === 'true'

    const title = normalizeText(
        source.title,
        'SUE — Books, Wellness & Growth',
        160
    )

    const description = normalizeText(
        source.description,
        '',
        320
    )

    return {
        title,

        description,

        keywords: normalizeKeywords(
            source.keywords
        ),

        canonicalUrl: normalizeSeoUrl(
            source.canonicalUrl ??
            source.canonical
        ),

        openGraph: {
            title: normalizeText(
                openGraph.title,
                title,
                160
            ),

            description: normalizeText(
                openGraph.description,
                description,
                320
            ),

            image: normalizeSeoUrl(
                openGraph.image
            ),

            type: normalizeText(
                openGraph.type,
                'website',
                40
            ),

            locale: normalizeText(
                openGraph.locale,
                'en_KE',
                20
            ),
        },

        robots: {
            index:
                indexingEnabled &&
                normalizeBoolean(
                    robots.index,
                    false
                ),

            follow:
                indexingEnabled &&
                normalizeBoolean(
                    robots.follow,
                    false
                ),
        },
    }
}

/* =========================================================
   GET PAGE SEO
   ========================================================= */

export async function getPageSeo(
    page,
    options = {}
) {
    const normalizedPage =
        normalizePageIdentifier(page)

    requireContentService(normalizedPage)

    checkAborted(options.signal)

    if (MOCK_MODE) {
        const content = getMockPageContent(
            normalizedPage
        )

        if (content) {
            requirePublishedContent(content)
        }

        const seo =
            content?.seo ??
            getMockPageSeo(normalizedPage)

        if (!seo) {
            throw new ApiError(
                'SEO configuration was not found.',
                {
                    status: 404,

                    code: 'PAGE_SEO_NOT_FOUND',
                }
            )
        }

        checkAborted(options.signal)

        return normalizePageSeo(seo)
    }

    const payload = await apiGet(
        CONTENT_ENDPOINTS.seo(normalizedPage),

        getRequestOptions(options)
    )

    checkAborted(options.signal)

    const response = validateContent(payload)

    requirePublishedContent(response)

    return normalizePageSeo(
        validateContent(
            response.seo ?? response
        )
    )
}

/* =========================================================
   PAGE METADATA
   ========================================================= */

function normalizeDate(value) {
    if (
        typeof value !== 'string' ||
        !value.trim()
    ) {
        return null
    }

    const timestamp = Date.parse(value)

    return Number.isFinite(timestamp)
        ? new Date(timestamp).toISOString()
        : null
}

function normalizePageMetadata(
    source,
    page
) {
    const metadata = isObject(source.metadata)
        ? source.metadata
        : {}

    return {
        id: normalizeText(
            source.id ?? metadata.id,
            '',
            128
        ) || null,

        slug: page,

        title: normalizeText(
            source.title ??
            metadata.title ??
            source.seo?.title,
            '',
            200
        ),

        version: normalizeText(
            String(
                source.version ??
                metadata.version ??
                ''
            ),
            '',
            100
        ) || null,

        status: normalizeText(
            source.status ?? metadata.status,
            '',
            40
        ) || null,

        createdAt: normalizeDate(
            source.createdAt ??
            metadata.createdAt
        ),

        updatedAt: normalizeDate(
            source.updatedAt ??
            metadata.updatedAt
        ),

        publishedAt: normalizeDate(
            source.publishedAt ??
            metadata.publishedAt
        ),

        effectiveAt: normalizeDate(
            source.effectiveAt ??
            source.effectiveDate ??
            metadata.effectiveAt
        ),

        isMock: MOCK_MODE,

        source: MOCK_MODE
            ? 'development'
            : 'api',
    }
}

/* =========================================================
   GET PAGE DOCUMENT

   Provides content, sections, metadata and SEO
   together for reusable page hooks.
   ========================================================= */

export async function getPageDocument(
    page,
    options = {}
) {
    const normalizedPage =
        normalizePageIdentifier(page)

    requireContentService(normalizedPage)

    checkAborted(options.signal)

    let source

    let content

    if (MOCK_MODE) {
        source = getMockPageContent(
            normalizedPage
        )

        if (!source) {
            throw createPageNotFoundError()
        }

        content = extractPageContent(source)
    } else {
        const payload = await apiGet(
            CONTENT_ENDPOINTS.page(normalizedPage),

            getRequestOptions(options)
        )

        const response = validateContent(payload)

        requirePublishedContent(response)

        source = isObject(response.page)
            ? response.page
            : response

        content = extractPageContent(response)
    }

    checkAborted(options.signal)

    const rawSeo =
        source.seo ??
        content.seo ??
        (
            MOCK_MODE
                ? getMockPageSeo(normalizedPage)
                : null
        )

    return {
        page: normalizedPage,

        content,

        sections: extractPageSections(
            content,
            options
        ),

        seo: normalizePageSeo(rawSeo),

        metadata: normalizePageMetadata(
            source,
            normalizedPage
        ),

        isMock: MOCK_MODE,

        isPreview: MOCK_MODE,
    }
}

/* =========================================================
   HOMEPAGE CONTENT

   Original export retained.
   ========================================================= */

export function getHomePageContent(options = {}) {
    return getPageContent(
        CONTENT_PAGES.HOME,
        options
    )
}

export function getHomePageSections(options = {}) {
    return getPageSections(
        CONTENT_PAGES.HOME,
        options
    )
}

/* =========================================================
   ABOUT PREVIEW

   Original export retained.
   ========================================================= */

export function getAboutPreviewContent(
    options = {}
) {
    return getSectionContent(
        CONTENT_PAGES.HOME,
        'aboutPreview',
        options
    )
}

/* =========================================================
   INFORMATIONAL PAGE SERVICES
   ========================================================= */

export function getAboutPageContent(
    options = {}
) {
    return getPageContent(
        CONTENT_PAGES.ABOUT,
        options
    )
}

export function getContactPageContent(
    options = {}
) {
    return getPageContent(
        CONTENT_PAGES.CONTACT,
        options
    )
}

export function getFAQPageContent(
    options = {}
) {
    return getPageContent(
        CONTENT_PAGES.FAQ,
        options
    )
}

export function getDeliveryReturnsPageContent(
    options = {}
) {
    return getPageContent(
        CONTENT_PAGES.DELIVERY_RETURNS,
        options
    )
}

export function getPrivacyPolicyPageContent(
    options = {}
) {
    return getPageContent(
        CONTENT_PAGES.PRIVACY_POLICY,
        options
    )
}

export function getTermsPageContent(
    options = {}
) {
    return getPageContent(
        CONTENT_PAGES.TERMS,
        options
    )
}

export function getSupportPageContent(
    options = {}
) {
    return getPageContent(
        CONTENT_PAGES.SUPPORT,
        options
    )
}

export function getNotFoundPageContent(
    options = {}
) {
    return getPageContent(
        CONTENT_PAGES.NOT_FOUND,
        options
    )
}

/* =========================================================
   CATALOGUE PAGE CONTENT
   ========================================================= */

export function getBooksPageContent(
    options = {}
) {
    return getPageContent(
        CONTENT_PAGES.BOOKS,
        options
    )
}

export function getProgramsPageContent(
    options = {}
) {
    return getPageContent(
        CONTENT_PAGES.PROGRAMS,
        options
    )
}

export function getBlogPageContent(
    options = {}
) {
    return getPageContent(
        CONTENT_PAGES.BLOG,
        options
    )
}

/* =========================================================
   DYNAMIC NAVIGATION
   ========================================================= */

export async function getNavigationContent(
    options = {}
) {
    requireContentService()

    checkAborted(options.signal)

    if (!NAVIGATION_ENABLED) {
        throw new ApiError(
            'Dynamic navigation is disabled.',
            {
                code: 'NAVIGATION_CONTENT_DISABLED',
            }
        )
    }

    if (MOCK_MODE) {
        throw new ApiError(
            'Navigation preview content has not been configured.',
            {
                code: 'NAVIGATION_PREVIEW_UNAVAILABLE',
            }
        )
    }

    const payload = await apiGet(
        CONTENT_ENDPOINTS.navigation,

        getRequestOptions(options)
    )

    checkAborted(options.signal)

    const response = validateContent(payload)

    requirePublishedContent(response)

    const navigation = validateContent(
        response.navigation ??
        response.content ??
        response
    )

    return requirePublishedContent(navigation)
}

/* =========================================================
   DYNAMIC FOOTER
   ========================================================= */

export async function getFooterContent(
    options = {}
) {
    requireContentService()

    checkAborted(options.signal)

    if (!FOOTER_ENABLED) {
        throw new ApiError(
            'Dynamic footer content is disabled.',
            {
                code: 'FOOTER_CONTENT_DISABLED',
            }
        )
    }

    if (MOCK_MODE) {
        throw new ApiError(
            'Footer preview content has not been configured.',
            {
                code: 'FOOTER_PREVIEW_UNAVAILABLE',
            }
        )
    }

    const payload = await apiGet(
        CONTENT_ENDPOINTS.footer,

        getRequestOptions(options)
    )

    checkAborted(options.signal)

    const response = validateContent(payload)

    requirePublishedContent(response)

    const footer = validateContent(
        response.footer ??
        response.content ??
        response
    )

    return requirePublishedContent(footer)
}

/* =========================================================
   MULTIPLE PAGE CONTENT REQUESTS
   ========================================================= */

export async function getMultiplePageContents(
    pages = [],
    options = {}
) {
    if (!Array.isArray(pages)) {
        throw new ApiError(
            'Page identifiers must be provided as an array.',
            {
                status: 400,

                code: 'INVALID_CONTENT_PAGE_LIST',
            }
        )
    }

    checkAborted(options.signal)

    const normalizedPages = [
        ...new Set(
            pages.map(normalizePageIdentifier)
        ),
    ]

    if (normalizedPages.length > 20) {
        throw new ApiError(
            'Too many page content requests.',
            {
                status: 400,

                code: 'CONTENT_REQUEST_LIMIT_EXCEEDED',
            }
        )
    }

    const results = await Promise.allSettled(
        normalizedPages.map(
            (page) =>
                getPageContent(page, options)
        )
    )

    checkAborted(options.signal)

    const content = Object.create(null)

    const errors = Object.create(null)

    results.forEach((result, index) => {
        const page = normalizedPages[index]

        if (result.status === 'fulfilled') {
            content[page] = result.value

            return
        }

        if (isRequestCancelled(result.reason)) {
            throw result.reason
        }

        errors[page] = {
            code:
                result.reason?.code ??
                'CONTENT_REQUEST_FAILED',

            message: getContentErrorMessage(
                result.reason
            ),
        }
    })

    return {
        content,

        errors,

        requestedCount:
            normalizedPages.length,

        loadedCount:
            Object.keys(content).length,

        failedCount:
            Object.keys(errors).length,

        success:
            Object.keys(errors).length === 0,

        isMock: MOCK_MODE,
    }
}

/* =========================================================
   CONTENT PROPERTY ACCESS
   ========================================================= */

export function getContentValue(
    content,
    path,
    fallback = null
) {
    if (
        !isObject(content) ||
        typeof path !== 'string'
    ) {
        return fallback
    }

    const keys = path
        .split('.')
        .filter(Boolean)

    if (!keys.length || keys.length > 20) {
        return fallback
    }

    const restrictedKeys = new Set([
        '__proto__',
        'prototype',
        'constructor',
    ])

    let value = content

    for (const key of keys) {
        if (
            restrictedKeys.has(key) ||
            !hasOwnProperty(value, key)
        ) {
            return fallback
        }

        value = value[key]
    }

    return value ?? fallback
}

/* =========================================================
   CONTENT ERROR MESSAGES
   ========================================================= */

export function getContentErrorMessage(error) {
    if (isRequestCancelled(error)) {
        return 'The content request was cancelled.'
    }

    switch (error?.code) {
        case 'CONTENT_SERVICE_DISABLED':
            return 'Website content services are currently disabled.'

        case 'HOMEPAGE_CONTENT_DISABLED':
            return 'Dynamic homepage content is currently disabled.'

        case 'PAGE_CONTENT_NOT_FOUND':
        case 'CONTENT_UNAVAILABLE':
            return 'The requested page content is currently unavailable.'

        case 'SECTION_CONTENT_NOT_FOUND':
            return 'The requested content section is unavailable.'

        case 'PAGE_SEO_NOT_FOUND':
            return 'Page SEO information is unavailable.'

        case 'INVALID_CONTENT_RESPONSE':
            return 'The website received an invalid content response.'

        case 'NAVIGATION_CONTENT_DISABLED':
            return 'Dynamic navigation is currently disabled.'

        case 'FOOTER_CONTENT_DISABLED':
            return 'Dynamic footer content is currently disabled.'

        case 'MOCK_CONTENT_NOT_ALLOWED':
            return 'Development content cannot be used in production.'

        default:
            break
    }

    if (error?.status === 404) {
        return 'The requested content could not be found.'
    }

    if (error?.status === 429) {
        return 'Too many requests. Please try again shortly.'
    }

    if (error?.status >= 500) {
        return 'Website content is temporarily unavailable.'
    }

    return 'Unable to load website content. Please try again.'
}

/* =========================================================
   CONTENT SERVICE STATUS
   ========================================================= */

export function getContentServiceStatus() {
    const productionMockBlocked =
        USE_MOCK_DATA && !DEVELOPMENT_MODE

    return {
        mode: MOCK_MODE
            ? 'mock'
            : productionMockBlocked
                ? 'unavailable'
                : 'api',

        contentEnabled:
            CONTENT_ENABLED,

        homepageEnabled:
            CONTENT_ENABLED &&
            HOMEPAGE_ENABLED,

        navigationEnabled:
            CONTENT_ENABLED &&
            NAVIGATION_ENABLED,

        footerEnabled:
            CONTENT_ENABLED &&
            FOOTER_ENABLED,

        isDevelopment:
            DEVELOPMENT_MODE,

        usesMockData:
            MOCK_MODE,

        isMock:
            MOCK_MODE,

        isAvailable:
            CONTENT_ENABLED &&
            !productionMockBlocked,

        supportsPageContent:
            CONTENT_ENABLED &&
            !productionMockBlocked,

        supportsSectionContent:
            CONTENT_ENABLED &&
            !productionMockBlocked,

        supportsPageSeo:
            CONTENT_ENABLED &&
            !productionMockBlocked,

        supportsPageDocuments:
            CONTENT_ENABLED &&
            !productionMockBlocked,

        supportsDynamicNavigation:
            CONTENT_ENABLED &&
            NAVIGATION_ENABLED &&
            !USE_MOCK_DATA,

        supportsDynamicFooter:
            CONTENT_ENABLED &&
            FOOTER_ENABLED &&
            !USE_MOCK_DATA,

        supportsContentEditing: false,

        requiresBackendPublicationValidation:
            true,
    }
}

/* =========================================================
   DEFAULT SERVICE EXPORT
   ========================================================= */

const contentService = {
    CONTENT_PAGES,

    getPageContent,

    getSectionContent,

    getPageSections,

    getPageSeo,

    getPageDocument,

    extractPageSections,

    findPageSection,

    getEnabledContentItems,

    normalizePageSeo,

    getHomePageContent,

    getHomePageSections,

    getAboutPreviewContent,

    getAboutPageContent,

    getContactPageContent,

    getFAQPageContent,

    getDeliveryReturnsPageContent,

    getPrivacyPolicyPageContent,

    getTermsPageContent,

    getSupportPageContent,

    getNotFoundPageContent,

    getBooksPageContent,

    getProgramsPageContent,

    getBlogPageContent,

    getNavigationContent,

    getFooterContent,

    getMultiplePageContents,

    getContentValue,

    getContentErrorMessage,

    getContentServiceStatus,
}

export default contentService