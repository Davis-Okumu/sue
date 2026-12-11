import { supportConfig, IS_DEVELOPMENT } from '../config/env.js'

/* =========================================================
   SUE — Books, Wellness & Growth
   Customer Support Service
   File: src/services/support.service.js
   ========================================================= */

import {
    apiGet,
    ApiError,
    USE_MOCK_DATA,
    isRequestCancelled,
} from './api.js'

import {
    getPageContent,
} from './content.service.js'

import {
    supportKnowledgeBase,
} from '../data/informationalContent.js'

/* =========================================================
   SERVICE CONFIGURATION
   ========================================================= */

const DEVELOPMENT_MODE =
    IS_DEVELOPMENT

const MOCK_MODE =
    DEVELOPMENT_MODE && USE_MOCK_DATA

const SUPPORT_ENABLED =
    supportConfig.enabled

const KNOWLEDGE_BASE_ENABLED =
    supportConfig.knowledgeBaseEnabled

const FAQ_ENABLED =
    supportConfig.faqEnabled

const CONTACT_ENABLED =
    supportConfig.contactEnabled

const DEFAULT_PAGE_SIZE = 12

const MAX_PAGE_SIZE = 100

const MAX_SEARCH_LENGTH = 200

/* =========================================================
   SUPPORT ENDPOINTS
   ========================================================= */

const ENDPOINTS = Object.freeze({
    configuration: '/support/config',

    categories: '/support/categories',

    category: (id) =>
        `/support/categories/${encodeURIComponent(id)}`,

    articles: '/support/articles',

    article: (id) =>
        `/support/articles/${encodeURIComponent(id)}`,

    relatedArticles: (id) =>
        `/support/articles/${encodeURIComponent(id)}/related`,

    featuredArticles: '/support/articles/featured',

    search: '/support/search',

    faqCategories: '/support/faq/categories',

    faqQuestions: '/support/faq/questions',

    contactConfiguration: '/support/contact/config',

    contactCategories: '/support/contact/categories',

    channels: '/support/channels',
})

/* =========================================================
   SUPPORT CONSTANTS
   ========================================================= */

export const SUPPORT_SORT_OPTIONS = Object.freeze({
    DEFAULT: 'default',

    RELEVANCE: 'relevance',

    NEWEST: 'newest',

    OLDEST: 'oldest',

    TITLE_ASC: 'title-asc',

    TITLE_DESC: 'title-desc',
})

export const SUPPORT_TICKET_STATUS = Object.freeze({
    OPEN: 'open',

    PENDING: 'pending',

    IN_PROGRESS: 'in_progress',

    AWAITING_CUSTOMER: 'awaiting_customer',

    RESOLVED: 'resolved',

    CLOSED: 'closed',
})

export const SUPPORT_TICKET_PRIORITY = Object.freeze({
    LOW: 'low',

    NORMAL: 'normal',

    HIGH: 'high',

    URGENT: 'urgent',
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

function normalizeText(
    value,
    fallback = '',
    maximumLength = 5000
) {
    return typeof value === 'string'
        ? value.trim().slice(0, maximumLength)
        : fallback
}

function normalizeBoolean(
    value,
    fallback = false
) {
    if (
        value === true ||
        value === 1 ||
        value === '1' ||
        value === 'true'
    ) {
        return true
    }

    if (
        value === false ||
        value === 0 ||
        value === '0' ||
        value === 'false'
    ) {
        return false
    }

    return fallback
}

function normalizeInteger(
    value,
    fallback = 0,
    minimum = 0,
    maximum = Number.MAX_SAFE_INTEGER
) {
    if (
        value === null ||
        value === undefined ||
        value === '' ||
        typeof value === 'boolean' ||
        !['string', 'number'].includes(typeof value)
    ) {
        return fallback
    }

    const number = Number(value)

    if (!Number.isInteger(number)) {
        return fallback
    }

    return Math.min(
        maximum,
        Math.max(minimum, number)
    )
}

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

function normalizeIdentifier(value) {
    if (
        typeof value !== 'string' &&
        typeof value !== 'number'
    ) {
        return ''
    }

    const identifier = String(value).trim()

    return /^[a-zA-Z0-9_-]{1,128}$/.test(
        identifier
    )
        ? identifier
        : ''
}

function requireIdentifier(
    value,
    label = 'Identifier'
) {
    const identifier =
        normalizeIdentifier(value)

    if (!identifier) {
        throw new ApiError(
            `${label} is invalid.`,
            {
                status: 400,

                code: 'INVALID_SUPPORT_IDENTIFIER',
            }
        )
    }

    return identifier
}

function normalizeStringArray(
    values,
    maximumItems = 50,
    maximumLength = 200
) {
    if (!Array.isArray(values)) {
        return []
    }

    return [
        ...new Set(
            values
                .filter(
                    (value) =>
                        typeof value === 'string'
                )
                .map(
                    (value) =>
                        normalizeText(
                            value,
                            '',
                            maximumLength
                        )
                )
                .filter(Boolean)
        ),
    ].slice(0, maximumItems)
}

/* =========================================================
   REQUEST CANCELLATION
   ========================================================= */

function checkAborted(signal) {
    if (signal?.aborted) {
        throw new DOMException(
            'The support request was cancelled.',
            'AbortError'
        )
    }
}

/* =========================================================
   SERVICE AVAILABILITY
   ========================================================= */

function requireSupportService(
    feature = 'support'
) {
    if (!SUPPORT_ENABLED) {
        throw new ApiError(
            'Customer support services are disabled.',
            {
                code: 'SUPPORT_SERVICE_DISABLED',
            }
        )
    }

    if (
        USE_MOCK_DATA &&
        !DEVELOPMENT_MODE
    ) {
        throw new ApiError(
            'Development support content is unavailable in production.',
            {
                code: 'SUPPORT_MOCK_NOT_ALLOWED',
            }
        )
    }

    if (
        feature === 'knowledge-base' &&
        !KNOWLEDGE_BASE_ENABLED
    ) {
        throw new ApiError(
            'The support knowledge base is disabled.',
            {
                code: 'KNOWLEDGE_BASE_DISABLED',
            }
        )
    }

    if (
        feature === 'faq' &&
        !FAQ_ENABLED
    ) {
        throw new ApiError(
            'Frequently asked questions are disabled.',
            {
                code: 'FAQ_SERVICE_DISABLED',
            }
        )
    }

    if (
        feature === 'contact' &&
        !CONTACT_ENABLED
    ) {
        throw new ApiError(
            'Contact services are disabled.',
            {
                code: 'CONTACT_SERVICE_DISABLED',
            }
        )
    }
}

/* =========================================================
   REQUEST OPTIONS
   ========================================================= */

function getRequestOptions(
    options = {},
    params = {}
) {
    checkAborted(options.signal)

    return {
        signal: options.signal,

        params,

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
   PUBLICATION VALIDATION
   ========================================================= */

function isPublishedContent(content) {
    if (!isObject(content)) {
        return false
    }

    if (
        !normalizeBoolean(content.enabled, true) ||
        !normalizeBoolean(content.visible, true) ||
        !normalizeBoolean(content.published, true)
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

    if (content.publishedAt) {
        const publishedAt = Date.parse(
            content.publishedAt
        )

        if (
            !Number.isFinite(publishedAt) ||
            publishedAt > Date.now()
        ) {
            return false
        }
    }

    return true
}

/* =========================================================
   INTERNAL LINK NORMALIZATION
   ========================================================= */

function normalizeInternalPath(value) {
    const path = normalizeText(
        value,
        '',
        2000
    )

    if (
        !path.startsWith('/') ||
        path.startsWith('//') ||
        path.includes('\\') ||
        Array.from(path).some(
            (character) =>
                character.charCodeAt(0) < 32 ||
                character.charCodeAt(0) === 127
        )
    ) {
        return ''
    }

    try {
        const url = new URL(
            path,
            'https://sue.invalid'
        )

        if (
            url.origin !== 'https://sue.invalid'
        ) {
            return ''
        }

        return (
            url.pathname +
            url.search +
            url.hash
        )
    } catch {
        return ''
    }
}

function normalizeAction(action) {
    if (
        !isObject(action) ||
        !isPublishedContent(action)
    ) {
        return null
    }

    const label = normalizeText(
        action.label ?? action.title,
        '',
        100
    )

    const href = normalizeInternalPath(
        action.href ??
        action.path ??
        action.url
    )

    if (!label || !href) {
        return null
    }

    return {
        label,

        href,

        path: href,

        enabled: true,
    }
}

/* =========================================================
   COLLECTION EXTRACTION
   ========================================================= */

function extractCollection(
    payload,
    collectionKeys = []
) {
    if (Array.isArray(payload)) {
        return payload
    }

    if (!isObject(payload)) {
        throw new ApiError(
            'Invalid support collection response.',
            {
                code: 'INVALID_SUPPORT_RESPONSE',
            }
        )
    }

    for (const key of collectionKeys) {
        if (Array.isArray(payload[key])) {
            return payload[key]
        }
    }

    if (Array.isArray(payload.items)) {
        return payload.items
    }

    if (Array.isArray(payload.results)) {
        return payload.results
    }

    throw new ApiError(
        'The support collection is missing.',
        {
            code: 'INVALID_SUPPORT_COLLECTION',
        }
    )
}

function uniqueById(items) {
    const seen = new Set()

    return items.filter((item) => {
        if (
            !item?.id ||
            seen.has(item.id)
        ) {
            return false
        }

        seen.add(item.id)

        return true
    })
}

/* =========================================================
   SUPPORT CATEGORY NORMALIZATION
   ========================================================= */

export function normalizeSupportCategory(
    category,
    index = 0
) {
    if (
        !isObject(category) ||
        !isPublishedContent(category)
    ) {
        return null
    }

    const id = normalizeIdentifier(
        category.publicId ??
        category.public_id ??
        category.id ??
        category.slug
    )

    const title = normalizeText(
        category.title ??
        category.name ??
        category.label,
        '',
        200
    )

    if (!id || !title) {
        return null
    }

    const articleCount =
        Array.isArray(category.articles)
            ? category.articles.filter(
                isPublishedContent
            ).length
            : normalizeInteger(
                category.articleCount ??
                category.article_count,
                0
            )

    return {
        id,

        slug: normalizeIdentifier(
            category.slug ?? id
        ) || id,

        title,

        name: title,

        description: normalizeText(
            category.description,
            '',
            1000
        ),

        icon: normalizeText(
            category.icon,
            'help',
            50
        ),

        articleCount,

        enabled: true,

        visible: true,

        featured: normalizeBoolean(
            category.featured
        ),

        sortOrder: normalizeInteger(
            category.sortOrder ??
            category.sort_order,
            (index + 1) * 10
        ),

        createdAt: normalizeDate(
            category.createdAt ??
            category.created_at
        ),

        updatedAt: normalizeDate(
            category.updatedAt ??
            category.updated_at
        ),
    }
}

function normalizeSupportCategories(categories) {
    if (!Array.isArray(categories)) {
        return []
    }

    return uniqueById(
        categories
            .map(normalizeSupportCategory)
            .filter(Boolean)
    ).sort(
        (first, second) =>
            first.sortOrder -
            second.sortOrder
    )
}

/* =========================================================
   SUPPORT ARTICLE NORMALIZATION
   ========================================================= */

export function normalizeSupportArticle(
    article,
    index = 0
) {
    if (
        !isObject(article) ||
        !isPublishedContent(article)
    ) {
        return null
    }

    const id = normalizeIdentifier(
        article.publicId ??
        article.public_id ??
        article.id ??
        article.slug
    )

    const categoryId = normalizeIdentifier(
        article.categoryId ??
        article.category_id ??
        article.category?.id
    )

    const title = normalizeText(
        article.title ??
        article.question ??
        article.heading,
        '',
        300
    )

    const answer = normalizeText(
        article.answer ??
        article.body ??
        article.content ??
        article.description,
        '',
        20000
    )

    const paragraphs = normalizeStringArray(
        article.paragraphs ??
        article.content?.paragraphs,
        100,
        5000
    )

    if (
        !id ||
        !categoryId ||
        !title ||
        (!answer && !paragraphs.length)
    ) {
        return null
    }

    return {
        id,

        slug: normalizeIdentifier(
            article.slug ?? id
        ) || id,

        categoryId,

        categoryTitle: normalizeText(
            article.categoryTitle ??
            article.category?.title ??
            article.category?.name,
            '',
            200
        ),

        title,

        question: title,

        answer,

        paragraphs,

        excerpt: normalizeText(
            article.excerpt,
            (
                answer ||
                paragraphs.join(' ')
            ).slice(0, 250),
            500
        ),

        keywords: normalizeStringArray(
            article.keywords,
            50,
            100
        ),

        tags: normalizeStringArray(
            article.tags,
            30,
            100
        ),

        action: normalizeAction(
            article.action
        ),

        enabled: true,

        visible: true,

        featured: normalizeBoolean(
            article.featured
        ),

        popular: normalizeBoolean(
            article.popular
        ),

        sortOrder: normalizeInteger(
            article.sortOrder ??
            article.sort_order,
            (index + 1) * 10
        ),

        viewCount: normalizeInteger(
            article.viewCount ??
            article.view_count,
            0
        ),

        createdAt: normalizeDate(
            article.createdAt ??
            article.created_at
        ),

        updatedAt: normalizeDate(
            article.updatedAt ??
            article.updated_at
        ),

        publishedAt: normalizeDate(
            article.publishedAt ??
            article.published_at
        ),
    }
}

function normalizeSupportArticles(articles) {
    if (!Array.isArray(articles)) {
        return []
    }

    return uniqueById(
        articles
            .map(normalizeSupportArticle)
            .filter(Boolean)
    )
}

/* =========================================================
   DEVELOPMENT KNOWLEDGE BASE
   ========================================================= */

function getMockCategories() {
    return normalizeSupportCategories(
        supportKnowledgeBase
    )
}

function getMockArticles() {
    const categories = supportKnowledgeBase.filter(
        isPublishedContent
    )

    return normalizeSupportArticles(
        categories.flatMap(
            (category) =>
                Array.isArray(category.articles)
                    ? category.articles.map(
                        (article) => ({
                            ...article,

                            categoryId:
                                category.id,

                            categoryTitle:
                                category.title,
                        })
                    )
                    : []
        )
    )
}

/* =========================================================
   SEARCH NORMALIZATION
   ========================================================= */

function normalizeSearchText(value) {
    return normalizeText(
        value,
        '',
        MAX_SEARCH_LENGTH
    )
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim()
}

function getSearchTerms(query) {
    return [
        ...new Set(
            normalizeSearchText(query)
                .split(' ')
                .filter(Boolean)
        ),
    ].slice(0, 20)
}

function normalizeSearchField(value) {
    return typeof value === 'string'
        ? value
            .normalize('NFD')
            .replace(/\p{M}/gu, '')
            .toLowerCase()
        : ''
}

/* =========================================================
   ARTICLE SEARCH RELEVANCE
   ========================================================= */

function calculateSearchScore(
    article,
    query
) {
    const terms = getSearchTerms(query)

    if (!terms.length) {
        return 0
    }

    const title = normalizeSearchField(
        article.title
    )

    const category = normalizeSearchField(
        article.categoryTitle
    )

    const keywords = normalizeSearchField(
        article.keywords.join(' ')
    )

    const tags = normalizeSearchField(
        article.tags.join(' ')
    )

    const body = normalizeSearchField(
        [
            article.answer,

            ...article.paragraphs,
        ].join(' ')
    )

    const searchableContent = [
        title,
        category,
        keywords,
        tags,
        body,
    ].join(' ')

    if (
        !terms.every(
            (term) =>
                searchableContent.includes(term)
        )
    ) {
        return 0
    }

    let score = 0

    const normalizedQuery =
        normalizeSearchText(query)

    if (title === normalizedQuery) {
        score += 100
    } else if (
        title.includes(normalizedQuery)
    ) {
        score += 40
    }

    for (const term of terms) {
        if (title.includes(term)) {
            score += 15
        }

        if (keywords.includes(term)) {
            score += 10
        }

        if (tags.includes(term)) {
            score += 8
        }

        if (category.includes(term)) {
            score += 5
        }

        if (body.includes(term)) {
            score += 2
        }
    }

    return score
}

/* =========================================================
   ARTICLE FILTERS
   ========================================================= */

function normalizeArticleFilters(filters = {}) {
    const query = normalizeText(
        filters.query ??
        filters.search,
        '',
        MAX_SEARCH_LENGTH
    )

    const rawCategory =
        filters.categoryId ??
        filters.category

    const categoryId =
        rawCategory &&
            rawCategory !== 'all'
            ? requireIdentifier(
                rawCategory,
                'Support category'
            )
            : ''

    const sort = Object.values(
        SUPPORT_SORT_OPTIONS
    ).includes(filters.sort)
        ? filters.sort
        : query
            ? SUPPORT_SORT_OPTIONS.RELEVANCE
            : SUPPORT_SORT_OPTIONS.DEFAULT

    return {
        query,

        categoryId,

        featured:
            filters.featured === true,

        popular:
            filters.popular === true,

        sort,

        page: normalizeInteger(
            filters.page,
            1,
            1,
            10000
        ),

        pageSize: normalizeInteger(
            filters.pageSize ??
            filters.limit,
            DEFAULT_PAGE_SIZE,
            1,
            MAX_PAGE_SIZE
        ),
    }
}

/* =========================================================
   ARTICLE SORTING
   ========================================================= */

function sortArticles(
    articles,
    sort
) {
    return [...articles].sort(
        (first, second) => {
            switch (sort) {
                case SUPPORT_SORT_OPTIONS.RELEVANCE:
                    return (
                        (second.searchScore ?? 0) -
                        (first.searchScore ?? 0)
                    ) || (
                            first.sortOrder -
                            second.sortOrder
                        )

                case SUPPORT_SORT_OPTIONS.NEWEST:
                    return (
                        Date.parse(
                            second.publishedAt ??
                            second.createdAt ??
                            '1970-01-01'
                        ) -
                        Date.parse(
                            first.publishedAt ??
                            first.createdAt ??
                            '1970-01-01'
                        )
                    )

                case SUPPORT_SORT_OPTIONS.OLDEST:
                    return (
                        Date.parse(
                            first.publishedAt ??
                            first.createdAt ??
                            '1970-01-01'
                        ) -
                        Date.parse(
                            second.publishedAt ??
                            second.createdAt ??
                            '1970-01-01'
                        )
                    )

                case SUPPORT_SORT_OPTIONS.TITLE_ASC:
                    return first.title.localeCompare(
                        second.title
                    )

                case SUPPORT_SORT_OPTIONS.TITLE_DESC:
                    return second.title.localeCompare(
                        first.title
                    )

                default:
                    return (
                        first.sortOrder -
                        second.sortOrder
                    ) || first.title.localeCompare(
                        second.title
                    )
            }
        }
    )
}

/* =========================================================
   DEVELOPMENT ARTICLE FILTERING
   ========================================================= */

function filterMockArticles(
    articles,
    filters
) {
    let results = [...articles]

    if (filters.categoryId) {
        results = results.filter(
            (article) =>
                article.categoryId ===
                filters.categoryId
        )
    }

    if (filters.featured) {
        results = results.filter(
            (article) =>
                article.featured
        )
    }

    if (filters.popular) {
        results = results.filter(
            (article) =>
                article.popular
        )
    }

    if (filters.query) {
        results = results
            .map((article) => ({
                ...article,

                searchScore:
                    calculateSearchScore(
                        article,
                        filters.query
                    ),
            }))
            .filter(
                (article) =>
                    article.searchScore > 0
            )
    }

    return sortArticles(
        results,
        filters.sort
    )
}

/* =========================================================
   PAGINATION
   ========================================================= */

function paginateItems(
    items,
    page,
    pageSize
) {
    const totalItems = items.length

    const totalPages = Math.ceil(
        totalItems / pageSize
    )

    const start = (page - 1) * pageSize

    return {
        items: items.slice(
            start,
            start + pageSize
        ),

        pagination: {
            page,

            pageSize,

            totalItems,

            totalPages,

            hasPreviousPage:
                page > 1,

            hasNextPage:
                page < totalPages,
        },
    }
}

function normalizePagination(
    payload,
    filters,
    itemCount
) {
    const source =
        payload?.pagination ??
        payload?.meta?.pagination ??
        payload?.meta ??
        {}

    const page = normalizeInteger(
        source.page ??
        source.currentPage,
        filters.page,
        1
    )

    const pageSize = normalizeInteger(
        source.pageSize ??
        source.perPage ??
        source.limit,
        filters.pageSize,
        1,
        MAX_PAGE_SIZE
    )

    const rawTotal =
        source.totalItems ??
        source.total

    const totalKnown =
        rawTotal !== null &&
        rawTotal !== undefined &&
        rawTotal !== '' &&
        ['string', 'number'].includes(
            typeof rawTotal
        ) &&
        Number.isInteger(Number(rawTotal)) &&
        Number(rawTotal) >= itemCount

    const totalItems = totalKnown
        ? Number(rawTotal)
        : null

    const totalPages = totalKnown
        ? Math.ceil(totalItems / pageSize)
        : null

    return {
        page,

        pageSize,

        totalItems,

        totalPages,

        hasPreviousPage:
            page > 1,

        hasNextPage:
            totalKnown
                ? page < totalPages
                : normalizeBoolean(
                    source.hasNextPage,
                    false
                ),
    }
}

/* =========================================================
   API FILTER PARAMETERS
   ========================================================= */

function createArticleParams(filters) {
    return {
        page: filters.page,

        pageSize: filters.pageSize,

        sort: filters.sort,

        ...(filters.query
            ? {
                search: filters.query,
            }
            : {}),

        ...(filters.categoryId
            ? {
                categoryId:
                    filters.categoryId,
            }
            : {}),

        ...(filters.featured
            ? {
                featured: true,
            }
            : {}),

        ...(filters.popular
            ? {
                popular: true,
            }
            : {}),
    }
}

/* =========================================================
   GET SUPPORT CONFIGURATION
   ========================================================= */

export async function getSupportConfiguration(
    options = {}
) {
    requireSupportService()

    checkAborted(options.signal)

    if (MOCK_MODE) {
        const content = await getPageContent(
            'support',
            options
        )

        checkAborted(options.signal)

        return {
            enabled: true,

            knowledgeBaseEnabled:
                KNOWLEDGE_BASE_ENABLED,

            faqEnabled:
                FAQ_ENABLED,

            contactEnabled:
                CONTACT_ENABLED,

            searchEnabled:
                content.settings?.showSearch !== false,

            ticketSubmissionEnabled: false,

            liveChatEnabled: false,

            attachmentsEnabled: false,

            settings: {
                ...content.settings,

                ticketSubmissionEnabled: false,

                liveChatEnabled: false,

                attachmentsEnabled: false,
            },

            isMock: true,

            isPreview: true,
        }
    }

    const payload = await apiGet(
        ENDPOINTS.configuration,

        getRequestOptions(options)
    )

    checkAborted(options.signal)

    const configuration =
        payload?.configuration ??
        payload

    if (
        !isObject(configuration) ||
        !isPublishedContent(configuration)
    ) {
        throw new ApiError(
            'Support configuration is unavailable.',
            {
                code: 'SUPPORT_CONFIGURATION_UNAVAILABLE',
            }
        )
    }

    return {
        enabled: true,

        knowledgeBaseEnabled:
            KNOWLEDGE_BASE_ENABLED &&
            configuration.knowledgeBaseEnabled === true,

        faqEnabled:
            FAQ_ENABLED &&
            configuration.faqEnabled === true,

        contactEnabled:
            CONTACT_ENABLED &&
            configuration.contactEnabled === true,

        searchEnabled:
            configuration.searchEnabled === true,

        ticketSubmissionEnabled: false,

        liveChatEnabled: false,

        attachmentsEnabled: false,

        settings: {
            ...(isObject(configuration.settings)
                ? configuration.settings
                : {}),

            ticketSubmissionEnabled: false,

            liveChatEnabled: false,

            attachmentsEnabled: false,
        },

        isMock: false,

        isPreview: false,
    }
}

/* =========================================================
   GET SUPPORT CATEGORIES
   ========================================================= */

export async function getSupportCategories(
    options = {}
) {
    requireSupportService('knowledge-base')

    checkAborted(options.signal)

    if (MOCK_MODE) {
        return getMockCategories()
    }

    const payload = await apiGet(
        ENDPOINTS.categories,

        getRequestOptions(options)
    )

    checkAborted(options.signal)

    return normalizeSupportCategories(
        extractCollection(
            payload,
            ['categories']
        )
    )
}

/* =========================================================
   GET INDIVIDUAL SUPPORT CATEGORY
   ========================================================= */

export async function getSupportCategory(
    categoryId,
    options = {}
) {
    requireSupportService('knowledge-base')

    const id = requireIdentifier(
        categoryId,
        'Support category'
    )

    checkAborted(options.signal)

    let category

    if (MOCK_MODE) {
        category = getMockCategories().find(
            (item) =>
                item.id === id ||
                item.slug === id
        )
    } else {
        const payload = await apiGet(
            ENDPOINTS.category(id),

            getRequestOptions(options)
        )

        category = normalizeSupportCategory(
            payload?.category ??
            payload
        )
    }

    checkAborted(options.signal)

    if (!category) {
        throw new ApiError(
            'The support category was not found.',
            {
                status: 404,

                code: 'SUPPORT_CATEGORY_NOT_FOUND',
            }
        )
    }

    return category
}

/* =========================================================
   GET SUPPORT ARTICLES
   ========================================================= */

export async function getSupportArticles(
    filters = {},
    options = {}
) {
    requireSupportService('knowledge-base')

    const normalizedFilters =
        normalizeArticleFilters(filters)

    checkAborted(options.signal)

    if (MOCK_MODE) {
        const articles = filterMockArticles(
            getMockArticles(),
            normalizedFilters
        )

        const result = paginateItems(
            articles,

            normalizedFilters.page,

            normalizedFilters.pageSize
        )

        return {
            ...result,

            filters: normalizedFilters,

            isMock: true,

            isPreview: true,
        }
    }

    const payload = await apiGet(
        ENDPOINTS.articles,

        getRequestOptions(
            options,
            createArticleParams(
                normalizedFilters
            )
        )
    )

    checkAborted(options.signal)

    const items = normalizeSupportArticles(
        extractCollection(
            payload,
            ['articles']
        )
    )

    return {
        items,

        pagination: normalizePagination(
            payload,
            normalizedFilters,
            items.length
        ),

        filters: normalizedFilters,

        isMock: false,

        isPreview: false,
    }
}

/* =========================================================
   GET ARTICLES BY CATEGORY
   ========================================================= */

export function getCategoryArticles(
    categoryId,
    filters = {},
    options = {}
) {
    const id = requireIdentifier(
        categoryId,
        'Support category'
    )

    return getSupportArticles(
        {
            ...filters,

            categoryId: id,
        },

        options
    )
}

/* =========================================================
   GET INDIVIDUAL SUPPORT ARTICLE
   ========================================================= */

export async function getSupportArticle(
    articleId,
    options = {}
) {
    requireSupportService('knowledge-base')

    const id = requireIdentifier(
        articleId,
        'Support article'
    )

    checkAborted(options.signal)

    let article

    if (MOCK_MODE) {
        article = getMockArticles().find(
            (item) =>
                item.id === id ||
                item.slug === id
        )
    } else {
        const payload = await apiGet(
            ENDPOINTS.article(id),

            getRequestOptions(options)
        )

        article = normalizeSupportArticle(
            payload?.article ??
            payload
        )
    }

    checkAborted(options.signal)

    if (!article) {
        throw new ApiError(
            'The support article was not found.',
            {
                status: 404,

                code: 'SUPPORT_ARTICLE_NOT_FOUND',
            }
        )
    }

    return {
        ...article,

        isMock: MOCK_MODE,

        isPreview: MOCK_MODE,
    }
}

/* =========================================================
   SEARCH SUPPORT ARTICLES
   ========================================================= */

export async function searchSupportArticles(
    query,
    filters = {},
    options = {}
) {
    requireSupportService('knowledge-base')

    const normalizedFilters =
        normalizeArticleFilters({
            ...filters,

            query,

            sort:
                filters.sort ??
                SUPPORT_SORT_OPTIONS.RELEVANCE,
        })

    checkAborted(options.signal)

    if (!normalizedFilters.query) {
        return {
            ...paginateItems(
                [],
                normalizedFilters.page,
                normalizedFilters.pageSize
            ),

            query: '',

            filters: normalizedFilters,

            isMock: MOCK_MODE,

            isPreview: MOCK_MODE,
        }
    }

    if (MOCK_MODE) {
        const articles = filterMockArticles(
            getMockArticles(),
            normalizedFilters
        )

        return {
            ...paginateItems(
                articles,
                normalizedFilters.page,
                normalizedFilters.pageSize
            ),

            query: normalizedFilters.query,

            filters: normalizedFilters,

            isMock: true,

            isPreview: true,
        }
    }

    const payload = await apiGet(
        ENDPOINTS.search,

        getRequestOptions(
            options,
            createArticleParams(
                normalizedFilters
            )
        )
    )

    checkAborted(options.signal)

    const items = normalizeSupportArticles(
        extractCollection(
            payload,
            ['articles', 'results']
        )
    )

    return {
        items,

        query: normalizedFilters.query,

        pagination: normalizePagination(
            payload,
            normalizedFilters,
            items.length
        ),

        filters: normalizedFilters,

        isMock: false,

        isPreview: false,
    }
}

/* =========================================================
   GET FEATURED SUPPORT ARTICLES
   ========================================================= */

export async function getFeaturedSupportArticles(
    limit = 6,
    options = {}
) {
    requireSupportService('knowledge-base')

    const normalizedLimit =
        normalizeInteger(
            limit,
            6,
            1,
            30
        )

    checkAborted(options.signal)

    if (MOCK_MODE) {
        return sortArticles(
            getMockArticles().filter(
                (article) =>
                    article.featured
            ),

            SUPPORT_SORT_OPTIONS.DEFAULT
        ).slice(0, normalizedLimit)
    }

    const payload = await apiGet(
        ENDPOINTS.featuredArticles,

        getRequestOptions(
            options,
            {
                limit: normalizedLimit,
            }
        )
    )

    checkAborted(options.signal)

    return normalizeSupportArticles(
        extractCollection(
            payload,
            ['articles']
        )
    ).slice(0, normalizedLimit)
}

/* =========================================================
   GET RELATED SUPPORT ARTICLES
   ========================================================= */

export async function getRelatedSupportArticles(
    articleId,
    limit = 4,
    options = {}
) {
    requireSupportService('knowledge-base')

    const id = requireIdentifier(
        articleId,
        'Support article'
    )

    const normalizedLimit =
        normalizeInteger(
            limit,
            4,
            1,
            20
        )

    checkAborted(options.signal)

    if (MOCK_MODE) {
        const currentArticle =
            await getSupportArticle(
                id,
                options
            )

        checkAborted(options.signal)

        return sortArticles(
            getMockArticles().filter(
                (article) =>
                    article.id !== currentArticle.id &&
                    article.categoryId ===
                    currentArticle.categoryId
            ),

            SUPPORT_SORT_OPTIONS.DEFAULT
        ).slice(0, normalizedLimit)
    }

    const payload = await apiGet(
        ENDPOINTS.relatedArticles(id),

        getRequestOptions(
            options,
            {
                limit: normalizedLimit,
            }
        )
    )

    checkAborted(options.signal)

    return normalizeSupportArticles(
        extractCollection(
            payload,
            ['articles']
        )
    )
        .filter(
            (article) =>
                article.id !== id &&
                article.slug !== id
        )
        .slice(0, normalizedLimit)
}

/* =========================================================
   GET FAQ CATEGORIES
   ========================================================= */

export async function getFAQCategories(
    options = {}
) {
    requireSupportService('faq')

    checkAborted(options.signal)

    if (MOCK_MODE) {
        return getMockCategories()
    }

    const payload = await apiGet(
        ENDPOINTS.faqCategories,

        getRequestOptions(options)
    )

    checkAborted(options.signal)

    return normalizeSupportCategories(
        extractCollection(
            payload,
            ['categories']
        )
    )
}

/* =========================================================
   GET FAQ QUESTIONS
   ========================================================= */

export async function getFAQQuestionsPage(
    filters = {},
    options = {}
) {
    requireSupportService('faq')

    const normalizedFilters =
        normalizeArticleFilters(filters)

    checkAborted(options.signal)

    let articles
    let pagination

    if (MOCK_MODE) {
        const filteredArticles = filterMockArticles(
            getMockArticles(),
            normalizedFilters
        )

        const page =
            normalizedFilters.page

        const pageSize =
            normalizedFilters.pageSize

        const totalItems =
            filteredArticles.length

        const totalPages =
            Math.ceil(totalItems / pageSize)

        const offset =
            (page - 1) * pageSize

        articles = filteredArticles.slice(
            offset,
            offset + pageSize
        )

        pagination = {
            page,

            pageSize,

            totalItems,

            totalPages,

            hasPreviousPage:
                page > 1,

            hasNextPage:
                page < totalPages,
        }
    } else {
        const payload = await apiGet(
            ENDPOINTS.faqQuestions,

            getRequestOptions(
                options,
                createArticleParams(
                    normalizedFilters
                )
            )
        )

        checkAborted(options.signal)

        articles = normalizeSupportArticles(
            extractCollection(
                payload,
                ['questions', 'articles']
            )
        )

        const rawPagination =
            payload?.pagination ??
            payload?.meta?.pagination ??
            payload?.meta

        if (
            !isObject(rawPagination) ||
            Array.isArray(rawPagination)
        ) {
            throw new ApiError(
                'The FAQ service returned no pagination metadata.',
                {
                    code: 'INVALID_SUPPORT_PAGINATION',
                }
            )
        }

        const rawPage =
            rawPagination.page ??
            rawPagination.currentPage

        const rawPageSize =
            rawPagination.pageSize ??
            rawPagination.perPage ??
            rawPagination.limit

        const rawTotal =
            rawPagination.totalItems ??
            rawPagination.total

        if (
            rawPage === null ||
            rawPage === undefined ||
            rawPage === '' ||
            Number(rawPage) !== normalizedFilters.page ||

            rawPageSize === null ||
            rawPageSize === undefined ||
            rawPageSize === '' ||
            Number(rawPageSize) !== normalizedFilters.pageSize ||

            rawTotal === null ||
            rawTotal === undefined ||
            rawTotal === '' ||
            !Number.isSafeInteger(Number(rawTotal)) ||
            Number(rawTotal) < articles.length
        ) {
            throw new ApiError(
                'The FAQ service returned invalid pagination metadata.',
                {
                    code: 'INVALID_SUPPORT_PAGINATION',
                }
            )
        }

        pagination = normalizePagination(
            payload,
            normalizedFilters,
            articles.length
        )
    }

    const questions = articles.map((article) => ({
        id: article.id,

        categoryId: article.categoryId,

        categoryTitle:
            article.categoryTitle,

        question: article.title,

        answer:
            article.answer ||
            article.paragraphs.join('\n\n'),

        keywords: article.keywords,

        action: article.action,

        featured: article.featured,

        enabled: true,

        visible: true,

        sortOrder: article.sortOrder,
    }))

    return {
        questions,

        pagination,

        isMock: MOCK_MODE,

        isPreview: MOCK_MODE,
    }
}

/* =========================================================
   GET FAQ QUESTIONS

   Backward-compatible array interface.
   ========================================================= */

export async function getFAQQuestions(
    filters = {},
    options = {}
) {
    if (MOCK_MODE) {
        requireSupportService('faq')

        checkAborted(options.signal)

        const normalizedFilters =
            normalizeArticleFilters(filters)

        const articles = filterMockArticles(
            getMockArticles(),
            normalizedFilters
        )

        return articles.map((article) => ({
            id: article.id,

            categoryId: article.categoryId,

            categoryTitle:
                article.categoryTitle,

            question: article.title,

            answer:
                article.answer ||
                article.paragraphs.join('\n\n'),

            keywords: article.keywords,

            action: article.action,

            featured: article.featured,

            enabled: true,

            visible: true,

            sortOrder: article.sortOrder,
        }))
    }

    const result =
        await getFAQQuestionsPage(
            filters,
            options
        )

    return result.questions
}


/* =========================================================
   GET ALL FAQ QUESTIONS

   Sequential pagination.
   Cancellation support.
   Duplicate protection.
   Bounded collection size.
   ========================================================= */

const MAX_FAQ_COLLECTION_PAGES = 100

export async function getAllFAQQuestions(
    filters = {},
    options = {}
) {
    requireSupportService('faq')

    checkAborted(options.signal)

    if (MOCK_MODE) {
        return getFAQQuestions(
            filters,
            options
        )
    }

    const questions = []

    const seenIds = new Set()

    let page = 1

    while (page <= MAX_FAQ_COLLECTION_PAGES) {
        checkAborted(options.signal)

        const result =
            await getFAQQuestionsPage(
                {
                    ...filters,

                    page,

                    pageSize: MAX_PAGE_SIZE,
                },

                options
            )

        checkAborted(options.signal)

        const pagination =
            result.pagination

        if (
            !isObject(pagination) ||
            pagination.page !== page ||
            pagination.pageSize !== MAX_PAGE_SIZE ||
            typeof pagination.hasNextPage !== 'boolean' ||
            !Number.isSafeInteger(pagination.totalItems) ||
            pagination.totalItems < 0 ||
            !Number.isSafeInteger(pagination.totalPages) ||
            pagination.totalPages < 0
        ) {
            throw new ApiError(
                'The FAQ service returned invalid pagination information.',
                {
                    code: 'INVALID_SUPPORT_PAGINATION',
                }
            )
        }

        let addedQuestions = 0

        for (const question of result.questions) {
            if (seenIds.has(question.id)) {
                continue
            }

            seenIds.add(question.id)

            questions.push(question)

            addedQuestions++
        }

        if (!pagination.hasNextPage) {
            return questions
        }

        if (addedQuestions === 0) {
            throw new ApiError(
                'FAQ pagination did not advance correctly.',
                {
                    code: 'INVALID_SUPPORT_PAGINATION',
                }
            )
        }

        page++
    }

    throw new ApiError(
        'The FAQ collection exceeded the supported loading limit.',
        {
            code: 'FAQ_PAGINATION_LIMIT_EXCEEDED',
        }
    )
}

/* =========================================================
   GET FAQ PAGE DATA
   ========================================================= */

export async function getFAQData(
    options = {}
) {
    requireSupportService('faq')

    checkAborted(options.signal)

    const [
        categories,
        questions,
        content,
    ] = await Promise.all([
        getFAQCategories(options),

        getAllFAQQuestions(
            {},
            options
        ),

        getPageContent(
            'faq',
            options
        ),
    ])

    checkAborted(options.signal)

    const categoryIds = new Set(
        categories.map(
            (category) =>
                category.id
        )
    )

    return {
        ...content,

        categories,

        questions: questions.filter(
            (question) =>
                categoryIds.has(
                    question.categoryId
                )
        ),

        isMock: MOCK_MODE,

        isPreview: MOCK_MODE,
    }
}

/* =========================================================
   CONTACT CATEGORY NORMALIZATION
   ========================================================= */

function normalizeContactCategory(
    category,
    index = 0
) {
    if (
        !isObject(category) ||
        !isPublishedContent(category)
    ) {
        return null
    }

    const id = normalizeIdentifier(
        category.id ??
        category.value ??
        category.code
    )

    const value = normalizeIdentifier(
        category.value ??
        category.code ??
        id
    )

    const label = normalizeText(
        category.label ??
        category.name ??
        category.title,
        '',
        150
    )

    if (!id || !value || !label) {
        return null
    }

    return {
        id,

        value,

        label,

        description: normalizeText(
            category.description,
            '',
            500
        ),

        enabled: true,

        sortOrder: normalizeInteger(
            category.sortOrder,
            (index + 1) * 10
        ),
    }
}

function normalizeContactCategories(categories) {
    if (!Array.isArray(categories)) {
        return []
    }

    const seenValues = new Set()

    return uniqueById(
        categories
            .map(normalizeContactCategory)
            .filter(Boolean)
    )
        .filter((category) => {
            if (seenValues.has(category.value)) {
                return false
            }

            seenValues.add(category.value)

            return true
        })
        .sort(
            (first, second) =>
                first.sortOrder -
                second.sortOrder
        )
}

/* =========================================================
   CONTACT FIELD CONFIGURATION
   ========================================================= */

const CONTACT_FIELD_DEFAULTS = Object.freeze({
    firstName: {
        enabled: true,
        required: true,
        maxLength: 100,
    },

    lastName: {
        enabled: true,
        required: true,
        maxLength: 100,
    },

    email: {
        enabled: true,
        required: true,
        maxLength: 254,
    },

    phone: {
        enabled: true,
        required: false,
        maxLength: 30,
    },

    subject: {
        enabled: true,
        required: true,
        maxLength: 200,
    },

    message: {
        enabled: true,
        required: true,
        maxLength: 3000,
    },
})

function normalizeContactFields(fields = {}) {
    const source = isObject(fields)
        ? fields
        : {}

    return Object.fromEntries(
        Object.entries(
            CONTACT_FIELD_DEFAULTS
        ).map(([key, defaults]) => {
            const field = isObject(source[key])
                ? source[key]
                : {}

            const enabled = normalizeBoolean(
                field.enabled,
                defaults.enabled
            )

            return [
                key,
                {
                    enabled,

                    required:
                        enabled &&
                        normalizeBoolean(
                            field.required,
                            defaults.required
                        ),

                    maxLength: normalizeInteger(
                        field.maxLength,
                        defaults.maxLength,
                        1,
                        defaults.maxLength
                    ),

                    label: normalizeText(
                        field.label,
                        '',
                        100
                    ),

                    placeholder: normalizeText(
                        field.placeholder,
                        '',
                        200
                    ),
                },
            ]
        })
    )
}

/* =========================================================
   GET CONTACT FORM CONFIGURATION
   ========================================================= */

export async function getContactConfiguration(
    options = {}
) {
    requireSupportService('contact')

    checkAborted(options.signal)

    let source

    if (MOCK_MODE) {
        const content = await getPageContent(
            'contact',
            options
        )

        source = content.form
    } else {
        const payload = await apiGet(
            ENDPOINTS.contactConfiguration,

            getRequestOptions(options)
        )

        source =
            payload?.configuration ??
            payload?.form ??
            payload
    }

    checkAborted(options.signal)

    if (
        !isObject(source) ||
        !isPublishedContent(source)
    ) {
        throw new ApiError(
            'The contact form configuration is unavailable.',
            {
                code: 'CONTACT_CONFIGURATION_UNAVAILABLE',
            }
        )
    }

    const rawPrivacyVersion =
        source.privacyPolicyVersion

    const privacyPolicyVersion =
        !MOCK_MODE &&
        typeof rawPrivacyVersion === 'string' &&
        rawPrivacyVersion.length > 0 &&
        rawPrivacyVersion.length <= 50 &&
        rawPrivacyVersion.trim() === rawPrivacyVersion &&
        !/[\u0000-\u001f\u007f]/u.test(rawPrivacyVersion)
            ? rawPrivacyVersion
            : null

    const privacyPolicy =
        !MOCK_MODE &&
        isObject(source.privacyPolicy) &&
        !Array.isArray(source.privacyPolicy)
            ? {
                ...source.privacyPolicy,
            }
            : null

    const privacyPolicyAvailable =
        !MOCK_MODE &&
        source.privacyPolicyAvailable === true &&
        privacyPolicyVersion !== null &&
        privacyPolicy !== null &&
        (
            privacyPolicy.version === undefined ||
            privacyPolicy.version === privacyPolicyVersion
        )

    const categories =
        normalizeContactCategories(
            source.categories
        )

    const submissionEnabled =
        !MOCK_MODE &&
        supportConfig.enabled === true &&
        supportConfig.contactEnabled === true &&
        supportConfig.contactSubmissionEnabled === true &&
        source.submissionEnabled === true &&
        source.settings?.submissionEnabled === true &&
        source.settings?.previewOnly !== true &&
        source.isMock !== true &&
        source.isPreview !== true &&
        privacyPolicyAvailable &&
        categories.length > 0

    return {
        enabled: true,

        title: normalizeText(
            source.title,
            'Contact Us',
            200
        ),

        description: normalizeText(
            source.description,
            '',
            2000
        ),

        submitLabel: normalizeText(
            source.submitLabel,
            'Send Message',
            100
        ),

        submittingLabel: normalizeText(
            source.submittingLabel,
            'Sending Message...',
            100
        ),

        requirePrivacyConsent: true,

        privacyPath:
            normalizeInternalPath(
                source.privacyPath
            ) || '/privacy-policy',

        privacyPolicyVersion,

        privacyPolicyAvailable,

        privacyPolicy,

        categories,

        fields: normalizeContactFields(
            source.fields
        ),

        settings: {
            showCharacterCount:
                source.settings?.showCharacterCount !== false,

            submissionEnabled,

            attachmentsEnabled: false,

            previewOnly: MOCK_MODE,
        },

        submissionEnabled,

        isMock: MOCK_MODE,

        isPreview: MOCK_MODE,
    }
}

/* =========================================================
   GET CONTACT CATEGORIES
   ========================================================= */

export async function getContactCategories(
    options = {}
) {
    requireSupportService('contact')

    checkAborted(options.signal)

    if (MOCK_MODE) {
        const configuration =
            await getContactConfiguration(
                options
            )

        return configuration.categories
    }

    const payload = await apiGet(
        ENDPOINTS.contactCategories,

        getRequestOptions(options)
    )

    checkAborted(options.signal)

    return normalizeContactCategories(
        extractCollection(
            payload,
            ['categories']
        )
    )
}

/* =========================================================
   SUPPORT CHANNEL NORMALIZATION
   ========================================================= */

function normalizeSupportChannel(
    channel,
    index = 0
) {
    if (
        !isObject(channel) ||
        !isPublishedContent(channel)
    ) {
        return null
    }

    const id = normalizeIdentifier(
        channel.id ??
        channel.code
    )

    const title = normalizeText(
        channel.title ??
        channel.name,
        '',
        150
    )

    const type = normalizeText(
        channel.type,
        'resource',
        40
    )

    if (!id || !title) {
        return null
    }

    return {
        id,

        type,

        title,

        description: normalizeText(
            channel.description,
            '',
            1000
        ),

        icon: normalizeText(
            channel.icon,
            'help',
            50
        ),

        action: normalizeAction(
            channel.action
        ),

        enabled: true,

        sortOrder: normalizeInteger(
            channel.sortOrder,
            (index + 1) * 10
        ),
    }
}

/* =========================================================
   GET SUPPORT CHANNELS
   ========================================================= */

export async function getSupportChannels(
    options = {}
) {
    requireSupportService()

    checkAborted(options.signal)

    let channels

    if (MOCK_MODE) {
        const content = await getPageContent(
            'support',
            options
        )

        channels =
            content.contact?.channels ?? []
    } else {
        const payload = await apiGet(
            ENDPOINTS.channels,

            getRequestOptions(options)
        )

        channels = extractCollection(
            payload,
            ['channels']
        )
    }

    checkAborted(options.signal)

    return uniqueById(
        channels
            .map(normalizeSupportChannel)
            .filter(Boolean)
    ).sort(
        (first, second) =>
            first.sortOrder -
            second.sortOrder
    )
}

/* =========================================================
   GET SUPPORT CENTRE DATA
   ========================================================= */

export async function getSupportCentreData(
    options = {}
) {
    requireSupportService()

    checkAborted(options.signal)

    const [
        content,
        configuration,
        categories,
        channels,
    ] = await Promise.all([
        getPageContent(
            'support',
            options
        ),

        getSupportConfiguration(
            options
        ),

        KNOWLEDGE_BASE_ENABLED
            ? getSupportCategories(options)
            : Promise.resolve([]),

        getSupportChannels(
            options
        ),
    ])

    checkAborted(options.signal)

    const knowledgeBaseAvailable =
        configuration.knowledgeBaseEnabled === true

    const activeCategories =
        knowledgeBaseAvailable
            ? categories
            : []

    const categoriesWithArticles =
        await Promise.all(
            activeCategories.map(
                async (category) => {
                    const result =
                        await getCategoryArticles(
                            category.id,
                            {
                                page: 1,

                                pageSize: MAX_PAGE_SIZE,
                            },
                            options
                        )

                    return {
                        ...category,

                        articles: result.items,

                        articleCount:
                            result.pagination.totalItems ??
                            category.articleCount,

                        pagination:
                            result.pagination,
                    }
                }
            )
        )

    checkAborted(options.signal)

    const totalArticles =
        categoriesWithArticles.reduce(
            (total, category) =>
                total + category.articleCount,
            0
        )

    return {
        ...content,

        configuration,

        categories:
            categoriesWithArticles,

        contact: {
            ...(isObject(content.contact)
                ? content.contact
                : {}),

            channels,
        },

        settings: {
            ...content.settings,

            showCategories:
                knowledgeBaseAvailable &&
                content.settings?.showCategories !== false,

            showSearch:
                knowledgeBaseAvailable &&
                configuration.searchEnabled === true &&
                content.settings?.showSearch !== false,

            showArticles:
                knowledgeBaseAvailable &&
                content.settings?.showArticles !== false,

            showFeaturedArticles:
                knowledgeBaseAvailable &&
                content.settings?.showFeaturedArticles !== false,

            showPopularArticles:
                knowledgeBaseAvailable &&
                content.settings?.showPopularArticles !== false,

            showContact:
                configuration.contactEnabled === true &&
                content.settings?.showContact !== false,

            ticketSubmissionEnabled: false,

            liveChatEnabled: false,

            attachmentsEnabled: false,
        },

        statistics: {
            totalCategories:
                categoriesWithArticles.length,

            totalArticles,
        },

        isMock: MOCK_MODE,

        isPreview: MOCK_MODE,
    }
}

/* =========================================================
   SUPPORT TICKET STATUS LABELS

   Presentation helpers for future ticket integration.
   ========================================================= */

export function getSupportTicketStatusLabel(status) {
    const labels = {
        [SUPPORT_TICKET_STATUS.OPEN]:
            'Open',

        [SUPPORT_TICKET_STATUS.PENDING]:
            'Pending',

        [SUPPORT_TICKET_STATUS.IN_PROGRESS]:
            'In Progress',

        [SUPPORT_TICKET_STATUS.AWAITING_CUSTOMER]:
            'Awaiting Customer',

        [SUPPORT_TICKET_STATUS.RESOLVED]:
            'Resolved',

        [SUPPORT_TICKET_STATUS.CLOSED]:
            'Closed',
    }

    return Object.prototype.hasOwnProperty.call(
        labels,
        status
    )
        ? labels[status]
        : 'Unknown'
}

export function getSupportTicketPriorityLabel(
    priority
) {
    const labels = {
        [SUPPORT_TICKET_PRIORITY.LOW]:
            'Low',

        [SUPPORT_TICKET_PRIORITY.NORMAL]:
            'Normal',

        [SUPPORT_TICKET_PRIORITY.HIGH]:
            'High',

        [SUPPORT_TICKET_PRIORITY.URGENT]:
            'Urgent',
    }

    return Object.prototype.hasOwnProperty.call(
        labels,
        priority
    )
        ? labels[priority]
        : 'Unknown'
}

/* =========================================================
   SUPPORT ERROR MESSAGES
   ========================================================= */

export function getSupportErrorMessage(error) {
    if (isRequestCancelled(error)) {
        return 'The support request was cancelled.'
    }

    switch (error?.code) {
        case 'SUPPORT_SERVICE_DISABLED':
            return 'Customer support services are currently unavailable.'

        case 'KNOWLEDGE_BASE_DISABLED':
            return 'The support knowledge base is currently unavailable.'

        case 'FAQ_SERVICE_DISABLED':
            return 'Frequently asked questions are currently unavailable.'

        case 'CONTACT_SERVICE_DISABLED':
            return 'Contact services are currently unavailable.'

        case 'SUPPORT_CATEGORY_NOT_FOUND':
            return 'The requested support category could not be found.'

        case 'SUPPORT_ARTICLE_NOT_FOUND':
            return 'The requested support article could not be found.'

        case 'SUPPORT_CONFIGURATION_UNAVAILABLE':
            return 'Support configuration could not be loaded.'

        case 'CONTACT_CONFIGURATION_UNAVAILABLE':
            return 'The contact form is currently unavailable.'

        case 'INVALID_SUPPORT_IDENTIFIER':
            return 'The requested support resource is invalid.'

        case 'INVALID_SUPPORT_RESPONSE':
        case 'INVALID_SUPPORT_COLLECTION':
            return 'The website received an invalid support response.'

        case 'SUPPORT_MOCK_NOT_ALLOWED':
            return 'Development support content is unavailable in production.'

        default:
            break
    }

    if (error?.status === 404) {
        return 'The requested support resource was not found.'
    }

    if (error?.status === 429) {
        return 'Too many requests. Please try again shortly.'
    }

    if (error?.status >= 500) {
        return 'Customer support is temporarily unavailable.'
    }

    return 'Unable to load support information. Please try again.'
}

/* =========================================================
   SUPPORT SERVICE STATUS
   ========================================================= */

export function getSupportServiceStatus() {
    const productionMockBlocked =
        USE_MOCK_DATA &&
        !DEVELOPMENT_MODE

    const available =
        SUPPORT_ENABLED &&
        !productionMockBlocked

    return {
        mode:
            !available
                ? 'unavailable'
                : MOCK_MODE
                    ? 'mock'
                    : 'api',

        supportEnabled:
            SUPPORT_ENABLED,

        knowledgeBaseEnabled:
            available &&
            KNOWLEDGE_BASE_ENABLED,

        faqEnabled:
            available &&
            FAQ_ENABLED,

        contactEnabled:
            available &&
            CONTACT_ENABLED,

        searchEnabled:
            available &&
            KNOWLEDGE_BASE_ENABLED,

        ticketSubmissionEnabled: false,

        ticketHistoryEnabled: false,

        ticketRepliesEnabled: false,

        attachmentsEnabled: false,

        liveChatEnabled: false,

        supportsArticleSearch:
            available &&
            KNOWLEDGE_BASE_ENABLED,

        supportsContactConfiguration:
            available &&
            CONTACT_ENABLED,

        isDevelopment:
            DEVELOPMENT_MODE,

        isMock:
            MOCK_MODE,

        usesMockData:
            MOCK_MODE,

        isAvailable:
            available,

        requiresBackendValidation: true,

        defaultPageSize:
            DEFAULT_PAGE_SIZE,

        maximumPageSize:
            MAX_PAGE_SIZE,
    }
}

/* =========================================================
   DEFAULT SERVICE EXPORT
   ========================================================= */

const supportService = {
    SUPPORT_SORT_OPTIONS,

    SUPPORT_TICKET_STATUS,

    SUPPORT_TICKET_PRIORITY,

    normalizeSupportCategory,

    normalizeSupportArticle,

    getSupportConfiguration,

    getSupportCategories,

    getSupportCategory,

    getSupportArticles,

    getCategoryArticles,

    getSupportArticle,

    searchSupportArticles,

    getFeaturedSupportArticles,

    getRelatedSupportArticles,

    getFAQCategories,

    getFAQQuestions,

    getFAQQuestionsPage,

    getAllFAQQuestions,

    getFAQData,

    getContactConfiguration,

    getContactCategories,

    getSupportChannels,

    getSupportCentreData,

    getSupportTicketStatusLabel,

    getSupportTicketPriorityLabel,

    getSupportErrorMessage,

    getSupportServiceStatus,
}

export default supportService