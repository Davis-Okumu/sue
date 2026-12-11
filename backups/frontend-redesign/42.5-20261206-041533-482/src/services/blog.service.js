import { blogConfig } from '../config/env.js'


import {
    apiGet,
    ApiError,
    USE_MOCK_DATA,
} from './api.js'

import * as blogData from '../data/articles.js'

/* =========================================================
   SUE — BLOG SERVICE
   ========================================================= */

const ENDPOINTS = Object.freeze({
    articles: '/blog/articles',
    categories: '/blog/categories',
    authors: '/blog/authors',
    tags: '/blog/tags',

    article: (slug) =>
        `/blog/articles/${encodeURIComponent(slug)}`,

    articleById: (id) =>
        `/blog/articles/id/${encodeURIComponent(id)}`,

    related: (slug) =>
        `/blog/articles/${encodeURIComponent(slug)}/related`,
})

const DEFAULT_PAGE_SIZE = 9
const MAX_PAGE_SIZE = 100

const BLOG_ENABLED =
    blogConfig.enabled

const SORT_OPTIONS = new Set([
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
])

const PUBLICATION_PERIODS = new Set([
    'today',
    'this_week',
    'this_month',
    'this_year',
    'last_7_days',
    'last_30_days',
    'last_90_days',
    'last_365_days',
])

const HIDDEN_STATUSES = new Set([
    'draft',
    'archived',
    'deleted',
    'private',
    'scheduled',
    'unpublished',
    'inactive',
])

/* =========================================================
   MOCK DATA ACCESS
   ========================================================= */

const MOCK_ARTICLES =
    blogData.articles ??
    blogData.blogArticles ??
    (
        Array.isArray(blogData.default)
            ? blogData.default
            : blogData.default?.articles
    ) ??
    []

const MOCK_CATEGORIES =
    blogData.blogCategories ??
    blogData.articleCategories ??
    blogData.categories ??
    []

const MOCK_AUTHORS =
    blogData.blogAuthors ??
    blogData.articleAuthors ??
    blogData.authors ??
    []

const MOCK_TAGS =
    blogData.blogTags ??
    blogData.articleTags ??
    blogData.tags ??
    []

/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : ''
}

function normalizeIdentifier(value) {
    if (
        typeof value === 'string' ||
        typeof value === 'number'
    ) {
        return String(value).trim()
    }

    return ''
}

function normalizeSlug(value) {
    return normalizeText(value)
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
}

function normalizeBoolean(value) {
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

    return undefined
}

function normalizeNumber(value) {
    if (
        value === null ||
        value === undefined ||
        typeof value === 'boolean' ||
        (
            typeof value === 'string' &&
            !value.trim()
        )
    ) {
        return null
    }

    const number = Number(value)

    return Number.isFinite(number) &&
        number >= 0
        ? number
        : null
}

function normalizeInteger(
    value,
    fallback,
    minimum = 1,
    maximum = Number.MAX_SAFE_INTEGER
) {
    const number = normalizeNumber(value)

    if (
        number === null ||
        !Number.isSafeInteger(number) ||
        number < minimum
    ) {
        return fallback
    }

    return Math.min(number, maximum)
}

function normalizeDate(value) {
    if (!value) {
        return null
    }

    const date = new Date(value)

    return Number.isNaN(date.getTime())
        ? null
        : date.toISOString()
}

function normalizeImage(value) {
    const image = normalizeText(
        typeof value === 'object' && value
            ? value.url ?? value.src
            : value
    )

    if (
        image.startsWith('/') &&
        !image.startsWith('//') &&
        !image.includes('\\')
    ) {
        return image
    }

    try {
        const url = new URL(image)

        return url.protocol === 'https:'
            ? url.href
            : ''
    } catch {
        return ''
    }
}

function normalizeSafeLink(value) {
    return normalizeImage(value)
}

function cloneData(value) {
    return JSON.parse(
        JSON.stringify(value)
    )
}

function createError(
    message,
    status = 400,
    code = 'BLOG_REQUEST_ERROR'
) {
    return new ApiError(message, {
        status,
        code,
    })
}

function ensureBlogEnabled() {
    if (!BLOG_ENABLED) {
        throw createError(
            'The blog is currently unavailable.',
            503,
            'BLOG_DISABLED'
        )
    }
}

function throwIfAborted(signal) {
    if (signal?.aborted) {
        throw new DOMException(
            'The request was cancelled.',
            'AbortError'
        )
    }
}

async function resolveMock(data, signal) {
    throwIfAborted(signal)

    await Promise.resolve()

    throwIfAborted(signal)

    return cloneData(data)
}

function getRequestOptions(options = {}) {
    return {
        signal: options.signal,
        headers: options.headers,
    }
}

function getDefaultPageSize() {
    return normalizeInteger(
        blogConfig.pageSize,
        DEFAULT_PAGE_SIZE,
        1,
        MAX_PAGE_SIZE
    )
}

function getDefaultLatestLimit() {
    return normalizeInteger(
        blogConfig.latestLimit,
        3,
        1,
        MAX_PAGE_SIZE
    )
}

function getDefaultRelatedLimit() {
    return normalizeInteger(
        blogConfig.relatedLimit,
        3,
        1,
        MAX_PAGE_SIZE
    )
}

/* =========================================================
   CATEGORY NORMALIZATION
   ========================================================= */

function normalizeCategory(raw) {
    if (typeof raw === 'string') {
        const name = normalizeText(raw)

        return name
            ? {
                id: '',
                name,
                label: name,
                slug: normalizeSlug(name),
                value: normalizeSlug(name),
                description: '',
                count: null,
                articleCount: null,
            }
            : null
    }

    if (
        !raw ||
        typeof raw !== 'object'
    ) {
        return null
    }

    const name = normalizeText(
        raw.name ??
        raw.label ??
        raw.title
    )

    if (!name) {
        return null
    }

    const slug =
        normalizeText(
            raw.slug ??
            raw.value
        ) ||
        normalizeSlug(name)

    const count = normalizeNumber(
        raw.count ??
        raw.articleCount ??
        raw.article_count
    )

    return {
        id: normalizeIdentifier(raw.id),
        name,
        label: name,
        slug,
        value: slug,

        description: normalizeText(
            raw.description
        ),

        image: normalizeImage(
            raw.image ??
            raw.coverImage
        ),

        count,
        articleCount: count,

        sortOrder: normalizeInteger(
            raw.sortOrder ??
            raw.sort_order,
            0,
            0
        ),
    }
}

/* =========================================================
   AUTHOR NORMALIZATION
   ========================================================= */

function normalizeAuthor(raw) {
    if (typeof raw === 'string') {
        const name = normalizeText(raw)

        return name
            ? {
                id: '',
                name,
                label: name,
                slug: normalizeSlug(name),
                value: normalizeSlug(name),
                image: '',
                role: '',
                biography: '',
                count: null,
            }
            : null
    }

    if (
        !raw ||
        typeof raw !== 'object'
    ) {
        return null
    }

    const name =
        normalizeText(
            raw.name ??
            raw.fullName ??
            raw.full_name ??
            raw.label
        ) ||
        [
            normalizeText(
                raw.firstName ??
                raw.first_name
            ),
            normalizeText(
                raw.lastName ??
                raw.last_name
            ),
        ].filter(Boolean).join(' ')

    if (!name) {
        return null
    }

    const slug =
        normalizeText(
            raw.slug ??
            raw.value
        ) ||
        normalizeSlug(name)

    const count = normalizeNumber(
        raw.count ??
        raw.articleCount ??
        raw.article_count
    )

    return {
        id: normalizeIdentifier(raw.id),
        name,
        label: name,
        slug,
        value: slug,

        image: normalizeImage(
            raw.image ??
            raw.avatar ??
            raw.profileImage ??
            raw.profile_image
        ),

        role: normalizeText(
            raw.role ??
            raw.position ??
            raw.title
        ),

        biography: normalizeText(
            raw.biography ??
            raw.bio ??
            raw.description
        ),

        count,
        articleCount: count,
    }
}

/* =========================================================
   TAG NORMALIZATION
   ========================================================= */

function normalizeTag(raw) {
    const name = normalizeText(
        typeof raw === 'string'
            ? raw
            : raw?.name ??
            raw?.label ??
            raw?.title
    )

    if (!name) {
        return null
    }

    const slug =
        normalizeText(
            raw?.slug ??
            raw?.value
        ) ||
        normalizeSlug(name)

    return {
        id: normalizeIdentifier(raw?.id),
        name,
        label: name,
        slug,
        value: slug,

        count: normalizeNumber(
            raw?.count ??
            raw?.articleCount ??
            raw?.article_count
        ),
    }
}

function normalizeTags(raw) {
    const source = Array.isArray(raw)
        ? raw
        : typeof raw === 'string'
            ? raw.split(',')
            : []

    const seen = new Set()

    return source
        .map(normalizeTag)
        .filter((tag) => {
            if (
                !tag ||
                !tag.slug ||
                seen.has(tag.slug)
            ) {
                return false
            }

            seen.add(tag.slug)

            return true
        })
}

/* =========================================================
   STRUCTURED CONTENT NORMALIZATION
   ========================================================= */

function normalizeContentBlocks(raw) {
    let source = raw

    if (
        source &&
        typeof source === 'object' &&
        !Array.isArray(source)
    ) {
        source =
            source.blocks ??
            source.sections ??
            source.content ??
            []
    }

    if (typeof source === 'string') {
        source = source
            .split(/\n\s*\n/)
            .map((text) => ({
                type: 'paragraph',
                text,
            }))
    }

    if (!Array.isArray(source)) {
        return []
    }

    return source.reduce(
        (result, item) => {
            const block =
                typeof item === 'string'
                    ? {
                        type: 'paragraph',
                        text: item,
                    }
                    : item

            if (
                !block ||
                typeof block !== 'object'
            ) {
                return result
            }

            const type = normalizeText(
                block.type
            ).toLowerCase()

            const text = normalizeText(
                block.text ??
                block.content ??
                block.value
            )

            if (
                [
                    'heading',
                    'h2',
                    'h3',
                    'h4',
                ].includes(type) &&
                text
            ) {
                const level = Number(
                    block.level ??
                    type.slice(1)
                )

                result.push({
                    type: 'heading',

                    level:
                        [2, 3, 4].includes(level)
                            ? level
                            : 2,

                    text,
                })

                return result
            }

            if (
                [
                    'paragraph',
                    'text',
                ].includes(type) &&
                text
            ) {
                result.push({
                    type: 'paragraph',
                    text,
                })

                return result
            }

            if (
                [
                    'quote',
                    'blockquote',
                ].includes(type) &&
                text
            ) {
                result.push({
                    type: 'quote',
                    text,

                    attribution: normalizeText(
                        block.attribution ??
                        block.author
                    ),
                })

                return result
            }

            if (
                [
                    'list',
                    'ordered_list',
                    'unordered_list',
                    'ol',
                    'ul',
                ].includes(type)
            ) {
                const items = Array.isArray(
                    block.items
                )
                    ? block.items
                        .map((entry) =>
                            normalizeText(
                                typeof entry === 'string'
                                    ? entry
                                    : entry?.text
                            )
                        )
                        .filter(Boolean)
                    : []

                if (items.length > 0) {
                    result.push({
                        type: 'list',

                        ordered:
                            block.ordered === true ||
                            type === 'ordered_list' ||
                            type === 'ol',

                        items,
                    })
                }

                return result
            }

            if (type === 'image') {
                const url = normalizeImage(
                    block.url ??
                    block.src ??
                    block.image
                )

                if (url) {
                    result.push({
                        type: 'image',
                        url,

                        alt: normalizeText(
                            block.alt ??
                            block.imageAlt
                        ),

                        caption: normalizeText(
                            block.caption
                        ),
                    })
                }

                return result
            }

            if (
                type === 'callout' &&
                text
            ) {
                result.push({
                    type: 'callout',

                    title: normalizeText(
                        block.title
                    ),

                    text,
                })

                return result
            }

            if (type === 'divider') {
                result.push({
                    type: 'divider',
                })

                return result
            }

            if (type === 'link') {
                const url = normalizeSafeLink(
                    block.url ??
                    block.href
                )

                if (url && text) {
                    result.push({
                        type: 'link',
                        text,
                        url,
                    })
                }
            }

            return result
        },
        []
    )
}

/* =========================================================
   READING TIME
   ========================================================= */

function calculateReadingTime(blocks) {
    const text = blocks
        .map((block) => [
            block.title,
            block.text,
            ...(block.items ?? []),
        ].filter(Boolean).join(' '))
        .join(' ')
        .trim()

    if (!text) {
        return null
    }

    return Math.max(
        1,
        Math.ceil(
            text.split(/\s+/).length / 220
        )
    )
}

function normalizeReadingTime(value) {
    if (typeof value === 'string') {
        const match = value.trim().match(
            /^(\d+(?:\.\d+)?)\s*(?:min(?:ute)?s?(?:\s+read)?)?$/i
        )

        if (!match) {
            return null
        }

        value = match[1]
    }

    const number = normalizeNumber(value)

    return number !== null && number > 0
        ? Math.ceil(number)
        : null
}

/* =========================================================
   PUBLICATION VALIDATION
   ========================================================= */

function isPublicArticle(raw) {
    if (
        !raw ||
        typeof raw !== 'object'
    ) {
        return false
    }

    const status = normalizeText(
        raw.status
    ).toLowerCase()

    const published = normalizeBoolean(
        raw.isPublished ??
        raw.is_published
    )

    const visible = normalizeBoolean(
        raw.isVisible ??
        raw.is_visible
    )

    if (
        published === false ||
        visible === false ||
        HIDDEN_STATUSES.has(status)
    ) {
        return false
    }

    const publishedAt =
        raw.publishedAt ??
        raw.published_at ??
        raw.publicationDate ??
        raw.date

    if (publishedAt) {
        const date = normalizeDate(
            publishedAt
        )

        if (
            !date ||
            new Date(date).getTime() > Date.now()
        ) {
            return false
        }
    }

    return true
}

/* =========================================================
   ARTICLE NORMALIZATION
   ========================================================= */

function normalizeArticle(raw) {
    if (!isPublicArticle(raw)) {
        return null
    }

    const title = normalizeText(
        raw.title ??
        raw.name
    )

    const slug = normalizeText(raw.slug)

    if (!title || !slug) {
        return null
    }

    const id =
        normalizeIdentifier(
            raw.id ??
            raw.publicId ??
            raw.public_id
        ) ||
        slug

    const category = normalizeCategory(
        raw.category ??
        (
            raw.categoryName
                ? {
                    name: raw.categoryName,
                    slug: raw.categorySlug,
                }
                : null
        )
    )

    const author = normalizeAuthor(
        raw.author ??
        (
            raw.authorName
                ? {
                    name: raw.authorName,
                    slug: raw.authorSlug,
                    image: raw.authorImage,
                    biography: raw.authorBiography,
                }
                : null
        )
    )

    const image = normalizeImage(
        raw.featuredImage ??
        raw.featured_image ??
        raw.coverImage ??
        raw.cover_image ??
        raw.image ??
        raw.imageUrl
    )

    const imageAlt = normalizeText(
        raw.imageAlt ??
        raw.image_alt ??
        raw.featuredImage?.alt
    )

    const imageCaption = normalizeText(
        raw.imageCaption ??
        raw.image_caption ??
        raw.featuredImage?.caption
    )

    const contentBlocks =
        normalizeContentBlocks(
            raw.contentBlocks ??
            raw.content_blocks ??
            raw.blocks ??
            raw.content ??
            raw.body ??
            raw.sections
        )

    const excerpt =
        normalizeText(
            raw.excerpt ??
            raw.summary ??
            raw.shortDescription ??
            raw.description
        ) ||
        (
            contentBlocks.find(
                (block) =>
                    block.type === 'paragraph'
            )?.text ?? ''
        ).slice(0, 220)

    const publishedAt = normalizeDate(
        raw.publishedAt ??
        raw.published_at ??
        raw.publicationDate ??
        raw.date
    )

    const updatedAt = normalizeDate(
        raw.updatedAt ??
        raw.updated_at
    )

    const readingTimeMinutes =
        normalizeReadingTime(
            raw.readingTimeMinutes ??
            raw.reading_time_minutes ??
            raw.readingTime
        ) ??
        calculateReadingTime(
            contentBlocks
        )

    const featured =
        normalizeBoolean(
            raw.featured ??
            raw.isFeatured ??
            raw.is_featured
        ) === true

    const viewCount = normalizeInteger(
        raw.viewCount ??
        raw.view_count ??
        raw.views,
        0,
        0
    )

    return {
        id,
        slug,
        title,
        excerpt,

        description: excerpt,
        summary: excerpt,

        category,
        categoryName: category?.name ?? '',
        categorySlug: category?.slug ?? '',

        author,
        authorName: author?.name ?? '',
        authorSlug: author?.slug ?? '',

        image,
        imageUrl: image,
        coverImage: image,

        featuredImage: image
            ? {
                url: image,
                alt: imageAlt,
                caption: imageCaption,
            }
            : null,

        imageAlt,
        imageCaption,

        publishedAt,
        updatedAt,
        date: publishedAt,

        readingTimeMinutes,
        readingTime: readingTimeMinutes,

        contentBlocks,
        content: contentBlocks,

        tags: normalizeTags(raw.tags),

        featured,
        isFeatured: featured,

        isPublished: true,
        isVisible: true,

        status: 'published',

        viewCount,
        views: viewCount,

        sortOrder: normalizeInteger(
            raw.sortOrder ??
            raw.sort_order,
            0,
            0
        ),

        seo: {
            title: normalizeText(
                raw.seo?.title ??
                raw.metaTitle
            ),

            description: normalizeText(
                raw.seo?.description ??
                raw.metaDescription
            ),

            image: normalizeImage(
                raw.seo?.image ??
                raw.ogImage
            ),

            keywords: Array.isArray(
                raw.seo?.keywords
            )
                ? raw.seo.keywords
                    .map(normalizeText)
                    .filter(Boolean)
                : [],
        },

        settings:
            raw.settings &&
                typeof raw.settings === 'object' &&
                !Array.isArray(raw.settings)
                ? raw.settings
                : {},
    }
}

function normalizeArticles(source) {
    if (!Array.isArray(source)) {
        return []
    }

    const seen = new Set()

    return source
        .map(normalizeArticle)
        .filter((article) => {
            if (
                !article ||
                seen.has(article.slug)
            ) {
                return false
            }

            seen.add(article.slug)

            return true
        })
}

/* =========================================================
   QUERY NORMALIZATION
   ========================================================= */

function normalizeArticleQuery(query = {}) {
    const requestedSort = normalizeText(
        query.sort ??
        query.sortBy
    )

    const sort = SORT_OPTIONS.has(
        requestedSort
    )
        ? requestedSort
        : 'newest'

    const requestedPeriod = normalizeText(
        query.publicationPeriod ??
        query.publishedPeriod ??
        query.period ??
        query.dateRange
    )

    const publicationPeriod =
        PUBLICATION_PERIODS.has(
            requestedPeriod
        )
            ? requestedPeriod
            : ''

    const minReadingTime = normalizeNumber(
        query.minReadingTime ??
        query.minReadingTimeMinutes
    )

    const maxReadingTime = normalizeNumber(
        query.maxReadingTime ??
        query.maxReadingTimeMinutes
    )

    if (
        minReadingTime !== null &&
        maxReadingTime !== null &&
        minReadingTime > maxReadingTime
    ) {
        throw createError(
            'The minimum reading time cannot exceed the maximum.',
            400,
            'INVALID_READING_TIME_RANGE'
        )
    }

    const publishedFrom = normalizeDate(
        query.publishedFrom ??
        query.dateFrom
    )

    const publishedTo = normalizeDate(
        query.publishedTo ??
        query.dateTo
    )

    if (
        publishedFrom &&
        publishedTo &&
        publishedFrom > publishedTo
    ) {
        throw createError(
            'The publication start date cannot exceed the end date.',
            400,
            'INVALID_PUBLICATION_DATE_RANGE'
        )
    }

    return {
        page: normalizeInteger(
            query.page,
            1
        ),

        limit: normalizeInteger(
            query.limit ??
            query.pageSize,
            getDefaultPageSize(),
            1,
            MAX_PAGE_SIZE
        ),

        search: normalizeText(
            query.search ??
            query.q
        ).slice(0, 250),

        category: normalizeIdentifier(
            query.category ??
            query.categorySlug ??
            query.categoryId
        ),

        author: normalizeIdentifier(
            query.author ??
            query.authorSlug ??
            query.authorId
        ),

        tag: normalizeIdentifier(
            query.tag ??
            query.tagSlug
        ),

        featured: normalizeBoolean(
            query.featured ??
            query.isFeatured
        ),

        publicationPeriod,

        publishedFrom,
        publishedTo,

        minReadingTime,
        maxReadingTime,

        sort:
            sort === 'latest'
                ? 'newest'
                : sort === 'most_read'
                    ? 'popular'
                    : sort,
    }
}

function buildQueryParams(query) {
    return Object.fromEntries(
        Object.entries(query).filter(
            ([, value]) =>
                value !== undefined &&
                value !== null &&
                value !== ''
        )
    )
}

/* =========================================================
   PUBLICATION PERIOD HELPERS
   ========================================================= */

function getPublicationPeriodStart(period) {
    if (!period) {
        return null
    }

    const now = new Date()

    const parts = new Intl.DateTimeFormat(
        'en-CA',
        {
            timeZone: 'Africa/Nairobi',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }
    ).formatToParts(now)

    const values = Object.fromEntries(
        parts.map(
            ({ type, value }) =>
                [type, value]
        )
    )

    const today = new Date(
        `${values.year}-${values.month}-${values.day}T00:00:00+03:00`
    )

    const day = 24 * 60 * 60 * 1000

    switch (period) {
        case 'today':
            return today

        case 'this_week': {
            const localDate = new Date(
                `${values.year}-${values.month}-${values.day}T12:00:00Z`
            )

            const offset =
                (localDate.getUTCDay() + 6) % 7

            return new Date(
                today.getTime() -
                offset * day
            )
        }

        case 'this_month':
            return new Date(
                `${values.year}-${values.month}-01T00:00:00+03:00`
            )

        case 'this_year':
            return new Date(
                `${values.year}-01-01T00:00:00+03:00`
            )

        case 'last_7_days':
            return new Date(
                now.getTime() - 7 * day
            )

        case 'last_30_days':
            return new Date(
                now.getTime() - 30 * day
            )

        case 'last_90_days':
            return new Date(
                now.getTime() - 90 * day
            )

        case 'last_365_days':
            return new Date(
                now.getTime() - 365 * day
            )

        default:
            return null
    }
}

/* =========================================================
   MOCK ARTICLE FILTERING
   ========================================================= */

function matchesLookup(item, value) {
    if (!value) {
        return true
    }

    if (!item) {
        return false
    }

    const expected =
        String(value).toLowerCase()

    return [
        item.id,
        item.slug,
        item.name,
        item.value,
    ].some(
        (entry) =>
            String(entry ?? '')
                .toLowerCase() === expected
    )
}

function filterMockArticles(
    articles,
    query
) {
    const search =
        query.search.toLowerCase()

    const periodStart =
        getPublicationPeriodStart(
            query.publicationPeriod
        )

    return articles.filter((article) => {
        if (
            query.category &&
            !matchesLookup(
                article.category,
                query.category
            )
        ) {
            return false
        }

        if (
            query.author &&
            !matchesLookup(
                article.author,
                query.author
            )
        ) {
            return false
        }

        if (
            query.tag &&
            !article.tags.some(
                (tag) =>
                    matchesLookup(
                        tag,
                        query.tag
                    )
            )
        ) {
            return false
        }

        if (
            query.featured !== undefined &&
            article.featured !== query.featured
        ) {
            return false
        }

        if (
            query.minReadingTime !== null &&
            (
                article.readingTimeMinutes === null ||
                article.readingTimeMinutes <
                query.minReadingTime
            )
        ) {
            return false
        }

        if (
            query.maxReadingTime !== null &&
            (
                article.readingTimeMinutes === null ||
                article.readingTimeMinutes >
                query.maxReadingTime
            )
        ) {
            return false
        }

        const publishedDate =
            article.publishedAt
                ? new Date(article.publishedAt)
                : null

        if (
            periodStart &&
            (
                !publishedDate ||
                publishedDate < periodStart
            )
        ) {
            return false
        }

        if (
            query.publishedFrom &&
            (
                !article.publishedAt ||
                article.publishedAt <
                query.publishedFrom
            )
        ) {
            return false
        }

        if (
            query.publishedTo &&
            (
                !article.publishedAt ||
                article.publishedAt >
                query.publishedTo
            )
        ) {
            return false
        }

        if (search) {
            const searchableContent = [
                article.title,
                article.excerpt,
                article.categoryName,
                article.authorName,

                ...article.tags.map(
                    (tag) => tag.name
                ),

                ...article.contentBlocks.map(
                    (block) => [
                        block.title,
                        block.text,
                        ...(block.items ?? []),
                    ].filter(Boolean).join(' ')
                ),
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase()

            const terms = search
                .split(/\s+/)
                .filter(Boolean)

            if (
                !terms.every(
                    (term) =>
                        searchableContent.includes(
                            term
                        )
                )
            ) {
                return false
            }
        }

        return true
    })
}

/* =========================================================
   ARTICLE SORTING
   ========================================================= */

function getPublicationTimestamp(article) {
    return article.publishedAt
        ? new Date(
            article.publishedAt
        ).getTime()
        : 0
}

function compareReadingTime(
    first,
    second,
    descending = false
) {
    const a = first.readingTimeMinutes
    const b = second.readingTimeMinutes

    if (a === null && b === null) {
        return 0
    }

    if (a === null) {
        return 1
    }

    if (b === null) {
        return -1
    }

    return descending
        ? b - a
        : a - b
}

function sortMockArticles(
    articles,
    sort
) {
    return [...articles].sort(
        (first, second) => {
            let result = 0

            switch (sort) {
                case 'featured':
                    result =
                        Number(second.featured) -
                        Number(first.featured) ||
                        first.sortOrder -
                        second.sortOrder

                    break

                case 'oldest':
                    result =
                        getPublicationTimestamp(first) -
                        getPublicationTimestamp(second)

                    break

                case 'popular':
                    result =
                        second.viewCount -
                        first.viewCount

                    break

                case 'title_asc':
                    result =
                        first.title.localeCompare(
                            second.title,
                            'en-KE'
                        )

                    break

                case 'title_desc':
                    result =
                        second.title.localeCompare(
                            first.title,
                            'en-KE'
                        )

                    break

                case 'reading_time_asc':
                    result =
                        compareReadingTime(
                            first,
                            second
                        )

                    break

                case 'reading_time_desc':
                    result =
                        compareReadingTime(
                            first,
                            second,
                            true
                        )

                    break

                case 'newest':
                default:
                    result =
                        getPublicationTimestamp(second) -
                        getPublicationTimestamp(first)
            }

            return result ||
                (
                    getPublicationTimestamp(second) -
                    getPublicationTimestamp(first)
                ) ||
                first.slug.localeCompare(
                    second.slug
                )
        }
    )
}

/* =========================================================
   PAGINATION
   ========================================================= */

function paginateArticles(
    articles,
    page,
    limit
) {
    const total = articles.length

    const totalPages =
        Math.ceil(total / limit)

    const start =
        (page - 1) * limit

    return {
        items: articles.slice(
            start,
            start + limit
        ),

        pagination: {
            page,
            currentPage: page,
            limit,
            pageSize: limit,
            total,
            totalItems: total,
            totalPages,

            hasNextPage:
                page < totalPages,

            hasPreviousPage:
                page > 1 && totalPages > 0,
        },
    }
}

function normalizePagination(
    raw,
    query,
    itemCount
) {
    if (
        !raw ||
        typeof raw !== 'object'
    ) {
        return null
    }

    const page = normalizeInteger(
        raw.page ??
        raw.currentPage ??
        raw.current_page,
        query.page
    )

    const limit = normalizeInteger(
        raw.limit ??
        raw.pageSize ??
        raw.per_page,
        query.limit,
        1,
        MAX_PAGE_SIZE
    )

    const suppliedTotal =
        raw.total ??
        raw.totalItems ??
        raw.total_items ??
        raw.totalCount

    if (normalizeNumber(suppliedTotal) === null) {
        return null
    }

    const total = normalizeInteger(
        suppliedTotal,
        itemCount,
        0
    )

    const totalPages = normalizeInteger(
        raw.totalPages ??
        raw.total_pages ??
        raw.last_page,
        Math.ceil(total / limit),
        0
    )

    return {
        page,
        currentPage: page,
        limit,
        pageSize: limit,
        total,
        totalItems: total,
        totalPages,

        hasNextPage:
            normalizeBoolean(
                raw.hasNextPage ??
                raw.has_next_page
            ) ??
            page < totalPages,

        hasPreviousPage:
            normalizeBoolean(
                raw.hasPreviousPage ??
                raw.has_previous_page
            ) ??
            (
                page > 1 &&
                totalPages > 0
            ),
    }
}

/* =========================================================
   API RESPONSE NORMALIZATION
   ========================================================= */

function extractItems(response) {
    if (Array.isArray(response)) {
        return response
    }

    const items =
        response?.items ??
        response?.articles ??
        response?.results ??
        response?.data ??
        []

    return Array.isArray(items)
        ? items
        : []
}

function normalizeArticlesResponse(
    response,
    query
) {
    const items = normalizeArticles(
        extractItems(response)
    )

    const pagination =
        normalizePagination(
            response?.pagination ??
            response?.meta?.pagination ??
            response?.meta,
            query,
            items.length
        )

    return {
        items,
        pagination,
        isMock: false,
    }
}

/* =========================================================
   MOCK ARTICLE COLLECTION
   ========================================================= */

function getMockArticles() {
    return normalizeArticles(
        MOCK_ARTICLES
    )
}

/* =========================================================
   GET ARTICLES
   ========================================================= */

export async function getArticles(
    query = {},
    options = {}
) {
    ensureBlogEnabled()

    const signal =
        options.signal ??
        query.signal

    throwIfAborted(signal)

    const normalizedQuery =
        normalizeArticleQuery(query)

    if (USE_MOCK_DATA) {
        const filtered =
            filterMockArticles(
                getMockArticles(),
                normalizedQuery
            )

        const sorted =
            sortMockArticles(
                filtered,
                normalizedQuery.sort
            )

        const result =
            paginateArticles(
                sorted,
                normalizedQuery.page,
                normalizedQuery.limit
            )

        return resolveMock(
            {
                ...result,
                isMock: true,
            },
            signal
        )
    }

    const response = await apiGet(
        ENDPOINTS.articles,
        {
            ...getRequestOptions(options),

            signal,

            params: buildQueryParams(
                normalizedQuery
            ),
        }
    )

    return normalizeArticlesResponse(
        response,
        normalizedQuery
    )
}

/* =========================================================
   GET ARTICLE BY SLUG
   ========================================================= */

export async function getArticleBySlug(
    slug,
    options = {}
) {
    ensureBlogEnabled()

    const identifier =
        normalizeText(slug)

    if (!identifier) {
        throw createError(
            'An article slug is required.',
            400,
            'ARTICLE_SLUG_REQUIRED'
        )
    }

    throwIfAborted(options.signal)

    if (USE_MOCK_DATA) {
        const article =
            getMockArticles().find(
                (item) =>
                    item.slug === identifier
            )

        if (!article) {
            throw createError(
                'Article not found.',
                404,
                'ARTICLE_NOT_FOUND'
            )
        }

        return resolveMock(
            article,
            options.signal
        )
    }

    const response = await apiGet(
        ENDPOINTS.article(identifier),
        getRequestOptions(options)
    )

    const article = normalizeArticle(
        response?.article ??
        response
    )

    if (!article) {
        throw createError(
            'Article not found.',
            404,
            'ARTICLE_NOT_FOUND'
        )
    }

    return article
}

/* =========================================================
   GET ARTICLE BY ID
   ========================================================= */

export async function getArticleById(
    id,
    options = {}
) {
    ensureBlogEnabled()

    const identifier =
        normalizeIdentifier(id)

    if (!identifier) {
        throw createError(
            'An article ID is required.',
            400,
            'ARTICLE_ID_REQUIRED'
        )
    }

    throwIfAborted(options.signal)

    if (USE_MOCK_DATA) {
        const article =
            getMockArticles().find(
                (item) =>
                    item.id === identifier
            )

        if (!article) {
            throw createError(
                'Article not found.',
                404,
                'ARTICLE_NOT_FOUND'
            )
        }

        return resolveMock(
            article,
            options.signal
        )
    }

    const response = await apiGet(
        ENDPOINTS.articleById(identifier),
        getRequestOptions(options)
    )

    const article = normalizeArticle(
        response?.article ??
        response
    )

    if (!article) {
        throw createError(
            'Article not found.',
            404,
            'ARTICLE_NOT_FOUND'
        )
    }

    return article
}

/* =========================================================
   FEATURED ARTICLES
   ========================================================= */

export async function getFeaturedArticles(
    limit = getDefaultLatestLimit(),
    options = {}
) {
    if (
        limit &&
        typeof limit === 'object'
    ) {
        options = limit

        limit =
            options.limit ??
            getDefaultLatestLimit()
    }

    const response = await getArticles(
        {
            featured: true,
            sort: 'featured',
            page: 1,
            limit,
        },
        options
    )

    return response.items
}

/* =========================================================
   LATEST ARTICLES
   ========================================================= */

export async function getLatestArticles(
    limit = getDefaultLatestLimit(),
    options = {}
) {
    if (
        limit &&
        typeof limit === 'object'
    ) {
        options = limit

        limit =
            options.limit ??
            getDefaultLatestLimit()
    }

    const response = await getArticles(
        {
            sort: 'newest',
            page: 1,
            limit,
        },
        options
    )

    return response.items
}

/* =========================================================
   POPULAR ARTICLES
   ========================================================= */

export async function getPopularArticles(
    limit = getDefaultLatestLimit(),
    options = {}
) {
    const response = await getArticles(
        {
            sort: 'popular',
            page: 1,
            limit,
        },
        options
    )

    return response.items
}

/* =========================================================
   ARTICLE SEARCH
   ========================================================= */

export function searchArticles(
    search,
    query = {},
    options = {}
) {
    return getArticles(
        {
            ...query,
            search,
        },
        options
    )
}

/* =========================================================
   ARTICLES BY CATEGORY
   ========================================================= */

export function getArticlesByCategory(
    category,
    query = {},
    options = {}
) {
    return getArticles(
        {
            ...query,
            category,
        },
        options
    )
}

/* =========================================================
   ARTICLES BY AUTHOR
   ========================================================= */

export function getArticlesByAuthor(
    author,
    query = {},
    options = {}
) {
    return getArticles(
        {
            ...query,
            author,
        },
        options
    )
}

/* =========================================================
   ARTICLES BY TAG
   ========================================================= */

export function getArticlesByTag(
    tag,
    query = {},
    options = {}
) {
    return getArticles(
        {
            ...query,
            tag,
        },
        options
    )
}

/* =========================================================
   ARTICLES BY READING TIME
   ========================================================= */

export function getArticlesByReadingTime(
    minReadingTime,
    maxReadingTime,
    query = {},
    options = {}
) {
    return getArticles(
        {
            ...query,
            minReadingTime,
            maxReadingTime,
        },
        options
    )
}

/* =========================================================
   RELATED ARTICLE SCORING
   ========================================================= */

function calculateRelatedScore(
    source,
    candidate
) {
    let score = 0

    if (
        source.categorySlug &&
        source.categorySlug ===
        candidate.categorySlug
    ) {
        score += 10
    }

    const sourceTags = new Set(
        source.tags.map(
            (tag) => tag.slug
        )
    )

    candidate.tags.forEach((tag) => {
        if (sourceTags.has(tag.slug)) {
            score += 4
        }
    })

    if (
        source.authorSlug &&
        source.authorSlug ===
        candidate.authorSlug
    ) {
        score += 2
    }

    if (candidate.featured) {
        score += 1
    }

    return score
}

/* =========================================================
   RELATED ARTICLES
   ========================================================= */

export async function getRelatedArticles(
    slug,
    limit = getDefaultRelatedLimit(),
    options = {}
) {
    ensureBlogEnabled()

    if (
        limit &&
        typeof limit === 'object'
    ) {
        options = limit

        limit =
            options.limit ??
            getDefaultRelatedLimit()
    }

    const identifier =
        normalizeText(slug)

    if (!identifier) {
        throw createError(
            'An article slug is required.',
            400,
            'ARTICLE_SLUG_REQUIRED'
        )
    }

    const normalizedLimit =
        normalizeInteger(
            limit,
            getDefaultRelatedLimit(),
            1,
            MAX_PAGE_SIZE
        )

    throwIfAborted(options.signal)

    if (USE_MOCK_DATA) {
        const articles =
            getMockArticles()

        const source = articles.find(
            (article) =>
                article.slug === identifier
        )

        if (!source) {
            throw createError(
                'Article not found.',
                404,
                'ARTICLE_NOT_FOUND'
            )
        }

        const related = articles
            .filter(
                (article) =>
                    article.slug !== identifier
            )
            .map((article) => ({
                article,

                score: calculateRelatedScore(
                    source,
                    article
                ),
            }))
            .sort(
                (first, second) =>
                    second.score -
                    first.score ||
                    (
                        getPublicationTimestamp(
                            second.article
                        ) -
                        getPublicationTimestamp(
                            first.article
                        )
                    )
            )
            .slice(0, normalizedLimit)
            .map(
                (entry) => entry.article
            )

        return resolveMock(
            related,
            options.signal
        )
    }

    const response = await apiGet(
        ENDPOINTS.related(identifier),
        {
            ...getRequestOptions(options),

            params: {
                limit: normalizedLimit,
            },
        }
    )

    return normalizeArticles(
        extractItems(response)
    )
        .filter(
            (article) =>
                article.slug !== identifier
        )
        .slice(0, normalizedLimit)
}

/* =========================================================
   LOOKUP HELPERS
   ========================================================= */

function extractLookupItems(
    response,
    key
) {
    if (Array.isArray(response)) {
        return response
    }

    const items =
        response?.[key] ??
        response?.items ??
        response?.results ??
        []

    return Array.isArray(items)
        ? items
        : []
}

function normalizeLookupItems(
    source,
    normalizer
) {
    const seen = new Set()

    return source
        .filter((item) => {
            if (
                !item ||
                typeof item !== 'object'
            ) {
                return true
            }

            const status = normalizeText(
                item.status
            ).toLowerCase()

            return (
                normalizeBoolean(
                    item.isActive ??
                    item.is_active
                ) !== false &&
                normalizeBoolean(
                    item.isVisible ??
                    item.is_visible
                ) !== false &&
                !HIDDEN_STATUSES.has(status)
            )
        })
        .map(normalizer)
        .filter((item) => {
            if (
                !item ||
                !item.slug ||
                seen.has(item.slug)
            ) {
                return false
            }

            seen.add(item.slug)

            return true
        })
}

function buildMockLookups(
    configured,
    derived,
    normalizer
) {
    const map = new Map()

    normalizeLookupItems(
        Array.isArray(configured)
            ? configured
            : [],
        normalizer
    ).forEach((item) => {
        map.set(item.slug, {
            ...item,
            count: 0,
            articleCount: 0,
        })
    })

    derived.forEach((raw) => {
        const item = normalizer(raw)

        if (!item?.slug) {
            return
        }

        const existing =
            map.get(item.slug)

        const count =
            (existing?.count ?? 0) + 1

        map.set(item.slug, {
            ...(existing ?? item),
            count,
            articleCount: count,
        })
    })

    return [...map.values()].sort(
        (first, second) =>
            (
                (first.sortOrder ?? 0) -
                (second.sortOrder ?? 0)
            ) ||
            first.name.localeCompare(
                second.name,
                'en-KE'
            )
    )
}

/* =========================================================
   BLOG CATEGORIES
   ========================================================= */

export async function getBlogCategories(
    options = {}
) {
    ensureBlogEnabled()

    throwIfAborted(options.signal)

    if (USE_MOCK_DATA) {
        const categories =
            buildMockLookups(
                MOCK_CATEGORIES,

                getMockArticles()
                    .map(
                        (article) =>
                            article.category
                    )
                    .filter(Boolean),

                normalizeCategory
            )

        return resolveMock(
            categories,
            options.signal
        )
    }

    const response = await apiGet(
        ENDPOINTS.categories,
        getRequestOptions(options)
    )

    return normalizeLookupItems(
        extractLookupItems(
            response,
            'categories'
        ),
        normalizeCategory
    )
}

/* =========================================================
   BLOG AUTHORS
   ========================================================= */

export async function getBlogAuthors(
    options = {}
) {
    ensureBlogEnabled()

    throwIfAborted(options.signal)

    if (USE_MOCK_DATA) {
        const authors =
            buildMockLookups(
                MOCK_AUTHORS,

                getMockArticles()
                    .map(
                        (article) =>
                            article.author
                    )
                    .filter(Boolean),

                normalizeAuthor
            )

        return resolveMock(
            authors,
            options.signal
        )
    }

    const response = await apiGet(
        ENDPOINTS.authors,
        getRequestOptions(options)
    )

    return normalizeLookupItems(
        extractLookupItems(
            response,
            'authors'
        ),
        normalizeAuthor
    )
}

/* =========================================================
   BLOG TAGS
   ========================================================= */

export async function getBlogTags(
    options = {}
) {
    ensureBlogEnabled()

    throwIfAborted(options.signal)

    if (USE_MOCK_DATA) {
        const tags =
            buildMockLookups(
                MOCK_TAGS,

                getMockArticles()
                    .flatMap(
                        (article) =>
                            article.tags
                    ),

                normalizeTag
            )

        return resolveMock(
            tags,
            options.signal
        )
    }

    const response = await apiGet(
        ENDPOINTS.tags,
        getRequestOptions(options)
    )

    return normalizeLookupItems(
        extractLookupItems(
            response,
            'tags'
        ),
        normalizeTag
    )
}

/* =========================================================
   SINGLE CATEGORY LOOKUP
   ========================================================= */

export async function getBlogCategory(
    identifier,
    options = {}
) {
    const categories =
        await getBlogCategories(options)

    const category = categories.find(
        (item) =>
            matchesLookup(
                item,
                identifier
            )
    )

    if (!identifier || !category) {
        throw createError(
            'Blog category not found.',
            404,
            'BLOG_CATEGORY_NOT_FOUND'
        )
    }

    return category
}

/* =========================================================
   SINGLE AUTHOR LOOKUP
   ========================================================= */

export async function getBlogAuthor(
    identifier,
    options = {}
) {
    const authors =
        await getBlogAuthors(options)

    const author = authors.find(
        (item) =>
            matchesLookup(
                item,
                identifier
            )
    )

    if (!identifier || !author) {
        throw createError(
            'Blog author not found.',
            404,
            'BLOG_AUTHOR_NOT_FOUND'
        )
    }

    return author
}

/* =========================================================
   COMBINED BLOG FILTER LOOKUPS
   ========================================================= */

export async function getBlogLookups(
    options = {}
) {
    const [
        categories,
        authors,
        tags,
    ] = await Promise.all([
        getBlogCategories(options),
        getBlogAuthors(options),
        getBlogTags(options),
    ])

    return {
        categories,
        authors,
        tags,
    }
}

/* =========================================================
   PUBLICATION PERIOD OPTIONS
   ========================================================= */

export function getBlogPublicationPeriods() {
    return [
        {
            value: 'today',
            label: 'Today',
        },
        {
            value: 'this_week',
            label: 'This Week',
        },
        {
            value: 'this_month',
            label: 'This Month',
        },
        {
            value: 'this_year',
            label: 'This Year',
        },
        {
            value: 'last_7_days',
            label: 'Last 7 Days',
        },
        {
            value: 'last_30_days',
            label: 'Last 30 Days',
        },
        {
            value: 'last_90_days',
            label: 'Last 90 Days',
        },
        {
            value: 'last_365_days',
            label: 'Last 12 Months',
        },
    ]
}

/* =========================================================
   READING TIME OPTIONS
   ========================================================= */

export function getBlogReadingTimeOptions() {
    return [
        {
            value: 'quick',
            label: 'Under 5 Minutes',
            minReadingTime: 1,
            maxReadingTime: 4,
        },
        {
            value: 'medium',
            label: '5–10 Minutes',
            minReadingTime: 5,
            maxReadingTime: 10,
        },
        {
            value: 'long',
            label: 'Over 10 Minutes',
            minReadingTime: 11,
            maxReadingTime: null,
        },
    ]
}

/* =========================================================
   SORT OPTIONS
   ========================================================= */

export function getBlogSortOptions() {
    return [
        {
            value: 'newest',
            label: 'Newest First',
        },
        {
            value: 'oldest',
            label: 'Oldest First',
        },
        {
            value: 'featured',
            label: 'Featured',
        },
        {
            value: 'popular',
            label: 'Most Popular',
        },
        {
            value: 'title_asc',
            label: 'Title: A–Z',
        },
        {
            value: 'title_desc',
            label: 'Title: Z–A',
        },
        {
            value: 'reading_time_asc',
            label: 'Shortest Read',
        },
        {
            value: 'reading_time_desc',
            label: 'Longest Read',
        },
    ]
}

/* =========================================================
   BLOG SERVICE STATUS
   ========================================================= */

export function getBlogServiceStatus() {
    return {
        enabled: BLOG_ENABLED,

        mode:
            USE_MOCK_DATA
                ? 'mock'
                : 'api',

        isMock: USE_MOCK_DATA,

        defaultPageSize:
            getDefaultPageSize(),

        latestArticlesLimit:
            getDefaultLatestLimit(),

        relatedArticlesLimit:
            getDefaultRelatedLimit(),

        commentsEnabled: false,

        analyticsEnabled: false,
    }
}

/* =========================================================
   COMPATIBILITY EXPORTS
   ========================================================= */

export const getBlogArticles =
    getArticles

export const getBlogArticle =
    getArticleBySlug

export const getArticleCategories =
    getBlogCategories

export const getArticleAuthors =
    getBlogAuthors

export const getArticleTags =
    getBlogTags

/* =========================================================
   DEFAULT SERVICE EXPORT
   ========================================================= */

const blogService = {
    getArticles,
    getBlogArticles,

    getArticleBySlug,
    getArticleById,
    getBlogArticle,

    getFeaturedArticles,
    getLatestArticles,
    getPopularArticles,
    getRelatedArticles,

    searchArticles,

    getArticlesByCategory,
    getArticlesByAuthor,
    getArticlesByTag,
    getArticlesByReadingTime,

    getBlogCategories,
    getBlogAuthors,
    getBlogTags,

    getArticleCategories,
    getArticleAuthors,
    getArticleTags,

    getBlogCategory,
    getBlogAuthor,
    getBlogLookups,

    getBlogPublicationPeriods,
    getBlogReadingTimeOptions,
    getBlogSortOptions,

    getBlogServiceStatus,
}

export default blogService
