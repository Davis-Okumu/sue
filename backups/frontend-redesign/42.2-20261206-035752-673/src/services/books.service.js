
/* =========================================================
   SUE — Books, Wellness & Growth
   Books Catalogue Service
   File: src/services/books.service.js
   ========================================================= */

import {
    apiGet,
    ApiError,
    USE_MOCK_DATA,
} from './api.js'

import {
    bookCategories,
    getAllBooks,
    getBookBySlug as getMockBookBySlug,
    getBookById as getMockBookById,
    getRelatedBooks as getMockRelatedBooks,
} from '../data/books.js'

import {
    booksConfig,
} from '../config/env.js'

/* =========================================================
   API ENDPOINTS
   ========================================================= */

const BOOK_ENDPOINTS = {
    books: '/books',

    categories: '/books/categories',

    book: (slug) =>
        `/books/${encodeURIComponent(slug)}`,

    bookById: (id) =>
        `/books/id/${encodeURIComponent(id)}`,

    related: (slug) =>
        `/books/${encodeURIComponent(slug)}/related`,
}

/* =========================================================
   CONFIGURATION
   ========================================================= */

const DEFAULT_PAGE = 1
const DEFAULT_LIMIT = booksConfig.pageSize
const MAXIMUM_LIMIT = 100

const ALLOWED_SORT_OPTIONS = [
    'featured',
    'newest',
    'bestselling',
    'price_asc',
    'price_desc',
    'title_asc',
    'title_desc',
]

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizePositiveInteger(
    value,
    fallback,
    maximum = Number.MAX_SAFE_INTEGER
) {
    const number = Number(value)

    if (!Number.isFinite(number) || number < 1) {
        return fallback
    }

    return Math.min(
        Math.floor(number),
        maximum
    )
}

function normalizeText(value) {
    return String(value ?? '').trim()
}

function normalizePrice(value) {
    if (value == null || value === '') {
        return undefined
    }

    const number = Number(value)

    return Number.isFinite(number) && number >= 0
        ? number
        : undefined
}

function normalizeBoolean(value) {
    if (value === true || value === 'true') {
        return true
    }

    if (value === false || value === 'false') {
        return false
    }

    return undefined
}

function normalizeSlug(value) {
    return normalizeText(value)
        .toLowerCase()
        .replace(/\s+/g, '-')
}

function normalizeIdentifier(value, label) {
    const identifier = normalizeText(value)

    if (!identifier) {
        throw new ApiError(
            `${label} is required.`,
            {
                status: 400,
                code: 'BOOK_IDENTIFIER_REQUIRED',
            }
        )
    }

    return identifier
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
   BOOK QUERY NORMALIZATION
   ========================================================= */

function normalizeBookQuery(options = {}) {
    const minimumPrice = normalizePrice(
        options.minPrice
    )

    const maximumPrice = normalizePrice(
        options.maxPrice
    )

    if (
        minimumPrice !== undefined &&
        maximumPrice !== undefined &&
        minimumPrice > maximumPrice
    ) {
        throw new ApiError(
            'Minimum price cannot exceed maximum price.',
            {
                status: 400,
                code: 'INVALID_PRICE_RANGE',
            }
        )
    }

    const requestedSort = normalizeText(
        options.sort
    ).toLowerCase()

    return {
        page: normalizePositiveInteger(
            options.page,
            DEFAULT_PAGE
        ),

        limit: normalizePositiveInteger(
            options.limit,
            DEFAULT_LIMIT,
            MAXIMUM_LIMIT
        ),

        search: normalizeText(options.search),

        category: normalizeText(options.category),

        author: normalizeText(options.author),

        format: normalizeText(options.format),

        language: normalizeText(options.language),

        minPrice: minimumPrice,

        maxPrice: maximumPrice,

        featured: normalizeBoolean(options.featured),

        bestseller: normalizeBoolean(
            options.bestseller
        ),

        newArrival: normalizeBoolean(
            options.newArrival
        ),

        inStock: normalizeBoolean(options.inStock),

        sort: ALLOWED_SORT_OPTIONS.includes(
            requestedSort
        )
            ? requestedSort
            : 'featured',
    }
}

/* =========================================================
   BOOK FIELD HELPERS
   ========================================================= */

function getCategoryName(book) {
    if (typeof book.category === 'string') {
        return book.category
    }

    return book.category?.name || ''
}

function getCategorySlug(book) {
    if (
        typeof book.category === 'object' &&
        book.category?.slug
    ) {
        return book.category.slug
    }

    return normalizeSlug(
        getCategoryName(book)
    )
}

function getAuthorName(book) {
    if (typeof book.author === 'string') {
        return book.author
    }

    return book.author?.name || ''
}

function isBookInStock(book) {
    if (
        book.inStock === false ||
        book.in_stock === false ||
        book.isAvailable === false
    ) {
        return false
    }

    if (
        [
            'out_of_stock',
            'archived',
            'draft',
        ].includes(book.status)
    ) {
        return false
    }

    const quantity =
        book.stockQuantity ??
        book.stock_quantity ??
        book.stock

    if (quantity == null) {
        return book.inStock === true ||
            book.in_stock === true ||
            book.isAvailable === true
    }

    return Number(quantity) > 0
}

/* =========================================================
   MOCK SEARCH
   ========================================================= */

function filterBySearch(books, search) {
    if (!search) {
        return books
    }

    const query = search.toLowerCase()

    return books.filter((book) => {
        const searchableContent = [
            book.title,
            getAuthorName(book),
            getCategoryName(book),
            book.description,
            book.isbn,
            book.format,
            book.language,
        ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()

        return searchableContent.includes(query)
    })
}

/* =========================================================
   MOCK FILTERING
   ========================================================= */

function filterMockBooks(books, query) {
    let results = [...books]

    results = filterBySearch(
        results,
        query.search
    )

    if (query.category) {
        const category = normalizeSlug(
            query.category
        )

        results = results.filter((book) => (
            normalizeSlug(
                getCategoryName(book)
            ) === category ||
            normalizeSlug(
                getCategorySlug(book)
            ) === category
        ))
    }

    if (query.author) {
        const author = query.author.toLowerCase()

        results = results.filter((book) =>
            getAuthorName(book)
                .toLowerCase()
                .includes(author)
        )
    }

    if (query.format) {
        const format = query.format.toLowerCase()

        results = results.filter((book) =>
            normalizeText(book.format)
                .toLowerCase() === format
        )
    }

    if (query.language) {
        const language =
            query.language.toLowerCase()

        results = results.filter((book) =>
            normalizeText(book.language)
                .toLowerCase() === language
        )
    }

    if (query.minPrice !== undefined) {
        results = results.filter(
            (book) =>
                book.price != null &&
                Number(book.price) >= query.minPrice
        )
    }

    if (query.maxPrice !== undefined) {
        results = results.filter(
            (book) =>
                book.price != null &&
                Number(book.price) <= query.maxPrice
        )
    }

    if (query.featured !== undefined) {
        results = results.filter(
            (book) =>
                Boolean(book.isFeatured) ===
                query.featured
        )
    }

    if (query.bestseller !== undefined) {
        results = results.filter(
            (book) =>
                Boolean(book.isBestseller) ===
                query.bestseller
        )
    }

    if (query.newArrival !== undefined) {
        results = results.filter(
            (book) =>
                Boolean(book.isNew) ===
                query.newArrival
        )
    }

    if (query.inStock !== undefined) {
        results = results.filter(
            (book) =>
                isBookInStock(book) === query.inStock
        )
    }

    return results
}

/* =========================================================
   MOCK SORTING
   ========================================================= */

function getBookTimestamp(book) {
    const value =
        book.publishedAt ||
        book.createdAt ||
        book.created_at

    if (!value) {
        return 0
    }

    const timestamp = new Date(value).getTime()

    return Number.isFinite(timestamp)
        ? timestamp
        : 0
}

function getSortablePrice(book, fallback) {
    if (book.price == null || book.price === '') {
        return fallback
    }

    const price = Number(book.price)

    return Number.isFinite(price)
        ? price
        : fallback
}

function sortMockBooks(books, sort) {
    const results = [...books]

    switch (sort) {
        case 'price_asc':
            return results.sort(
                (first, second) =>
                    getSortablePrice(first, Infinity) -
                    getSortablePrice(second, Infinity)
            )

        case 'price_desc':
            return results.sort(
                (first, second) =>
                    getSortablePrice(second, -Infinity) -
                    getSortablePrice(first, -Infinity)
            )

        case 'title_asc':
            return results.sort(
                (first, second) =>
                    normalizeText(first.title)
                        .localeCompare(
                            normalizeText(second.title)
                        )
            )

        case 'title_desc':
            return results.sort(
                (first, second) =>
                    normalizeText(second.title)
                        .localeCompare(
                            normalizeText(first.title)
                        )
            )

        case 'newest':
            return results.sort(
                (first, second) =>
                    Number(Boolean(second.isNew)) -
                    Number(Boolean(first.isNew)) ||
                    getBookTimestamp(second) -
                    getBookTimestamp(first)
            )

        case 'bestselling':
            return results.sort(
                (first, second) =>
                    Number(Boolean(second.isBestseller)) -
                    Number(Boolean(first.isBestseller))
            )

        case 'featured':
        default:
            return results.sort(
                (first, second) =>
                    Number(Boolean(second.isFeatured)) -
                    Number(Boolean(first.isFeatured))
            )
    }
}

/* =========================================================
   PAGINATION
   ========================================================= */

function paginateBooks(books, page, limit) {
    const total = books.length

    const totalPages = Math.ceil(
        total / limit
    )

    const offset = (page - 1) * limit

    return {
        items: books.slice(
            offset,
            offset + limit
        ),

        pagination: {
            page,

            limit,

            total,

            totalPages,

            hasNextPage:
                page < totalPages,

            hasPreviousPage:
                page > 1,
        },
    }
}

/* =========================================================
   MOCK BOOK COLLECTION
   ========================================================= */

function getMockBookList(query) {
    const availableBooks = getAllBooks()

    const filteredBooks = filterMockBooks(
        availableBooks,
        query
    )

    const sortedBooks = sortMockBooks(
        filteredBooks,
        query.sort
    )

    return paginateBooks(
        sortedBooks,
        query.page,
        query.limit
    )
}

/* =========================================================
   API COLLECTION NORMALIZATION
   ========================================================= */

function normalizeCollection(
    payload,
    collectionName
) {
    if (Array.isArray(payload)) {
        return payload
    }

    if (Array.isArray(payload?.items)) {
        return payload.items
    }

    if (
        Array.isArray(payload?.[collectionName])
    ) {
        return payload[collectionName]
    }

    throw new ApiError(
        'The server returned an invalid collection.',
        {
            code: 'INVALID_API_RESPONSE',
        }
    )
}

/* =========================================================
   API BOOK NORMALIZATION
   ========================================================= */

function normalizeBook(payload) {
    const book = payload?.book ?? payload

    if (
        !book ||
        typeof book !== 'object' ||
        Array.isArray(book) ||
        !book.title ||
        (!book.id && !book.slug)
    ) {
        throw new ApiError(
            'The server returned invalid book information.',
            {
                code: 'INVALID_BOOK_RESPONSE',
            }
        )
    }

    return book
}

/* =========================================================
   BUILD API QUERY PARAMETERS
   ========================================================= */

function buildApiParams(query) {
    return {
        page: query.page,

        limit: query.limit,

        search:
            query.search || undefined,

        category:
            query.category || undefined,

        author:
            query.author || undefined,

        format:
            query.format || undefined,

        language:
            query.language || undefined,

        minPrice:
            query.minPrice,

        maxPrice:
            query.maxPrice,

        featured:
            query.featured,

        bestseller:
            query.bestseller,

        newArrival:
            query.newArrival,

        inStock:
            query.inStock,

        sort:
            query.sort,
    }
}

/* =========================================================
   GET BOOKS

   Supports:
   - Pagination
   - Search
   - Categories
   - Authors
   - Price range
   - Format
   - Language
   - Stock availability
   - Featured books
   - Bestsellers
   - New arrivals
   - Sorting
   ========================================================= */

export async function getBooks(options = {}) {
    const query = normalizeBookQuery(options)

    checkAborted(options.signal)

    if (USE_MOCK_DATA) {
        return getMockBookList(query)
    }

    const payload = await apiGet(
        BOOK_ENDPOINTS.books,
        {
            signal: options.signal,

            params: buildApiParams(query),
        }
    )

    const items = normalizeCollection(
        payload,
        'books'
    )

    return {
        items,

        pagination:
            payload?.pagination ||
            payload?.meta?.pagination ||
            null,
    }
}

/* =========================================================
   GET FEATURED BOOKS
   ========================================================= */

export async function getFeaturedBooks(
    limit = booksConfig.featuredLimit,
    options = {}
) {
    const result = await getBooks({
        ...options,

        page: 1,

        limit,

        featured: true,

        sort: 'featured',
    })

    return result.items
}

/* =========================================================
   GET BESTSELLING BOOKS
   ========================================================= */

export async function getBestsellingBooks(
    limit = 8,
    options = {}
) {
    const result = await getBooks({
        ...options,

        page: 1,

        limit,

        bestseller: true,

        sort: 'bestselling',
    })

    return result.items
}

/* =========================================================
   GET NEW ARRIVALS
   ========================================================= */

export async function getNewBooks(
    limit = 8,
    options = {}
) {
    const result = await getBooks({
        ...options,

        page: 1,

        limit,

        newArrival: true,

        sort: 'newest',
    })

    return result.items
}

/* =========================================================
   GET BOOK BY SLUG
   ========================================================= */

export async function getBookBySlug(
    slug,
    options = {}
) {
    const normalizedSlug = normalizeIdentifier(
        slug,
        'Book slug'
    )

    checkAborted(options.signal)

    if (USE_MOCK_DATA) {
        const book = getMockBookBySlug(
            normalizedSlug
        )

        if (!book) {
            throw new ApiError(
                'The requested book could not be found.',
                {
                    status: 404,
                    code: 'BOOK_NOT_FOUND',
                }
            )
        }

        return book
    }

    const payload = await apiGet(
        BOOK_ENDPOINTS.book(normalizedSlug),
        {
            signal: options.signal,
        }
    )

    return normalizeBook(payload)
}

/* =========================================================
   GET BOOK BY ID
   ========================================================= */

export async function getBookById(
    id,
    options = {}
) {
    const normalizedId = normalizeIdentifier(
        id,
        'Book identifier'
    )

    checkAborted(options.signal)

    if (USE_MOCK_DATA) {
        const book = getMockBookById(
            normalizedId
        )

        if (!book) {
            throw new ApiError(
                'The requested book could not be found.',
                {
                    status: 404,
                    code: 'BOOK_NOT_FOUND',
                }
            )
        }

        return book
    }

    const payload = await apiGet(
        BOOK_ENDPOINTS.bookById(normalizedId),
        {
            signal: options.signal,
        }
    )

    return normalizeBook(payload)
}

/* =========================================================
   GET BOOK CATEGORIES
   ========================================================= */

export async function getBookCategories(
    options = {}
) {
    checkAborted(options.signal)

    if (USE_MOCK_DATA) {
        return structuredClone(
            bookCategories
        )
    }

    const payload = await apiGet(
        BOOK_ENDPOINTS.categories,
        {
            signal: options.signal,
        }
    )

    return normalizeCollection(
        payload,
        'categories'
    )
}

/* =========================================================
   GET BOOKS BY CATEGORY
   ========================================================= */

export async function getBooksByCategory(
    category,
    options = {}
) {
    const normalizedCategory = normalizeIdentifier(
        category,
        'Book category'
    )

    return getBooks({
        ...options,

        category: normalizedCategory,
    })
}

/* =========================================================
   SEARCH BOOKS
   ========================================================= */

export async function searchBooks(
    search,
    options = {}
) {
    return getBooks({
        ...options,

        search,
    })
}

/* =========================================================
   GET RELATED BOOKS
   ========================================================= */

export async function getRelatedBooks(
    slug,
    limit = booksConfig.relatedLimit,
    options = {}
) {
    const normalizedSlug = normalizeIdentifier(
        slug,
        'Book slug'
    )

    const normalizedLimit =
        normalizePositiveInteger(
            limit,
            4,
            20
        )

    checkAborted(options.signal)

    if (USE_MOCK_DATA) {
        const book = getMockBookBySlug(
            normalizedSlug
        )

        if (!book) {
            return []
        }

        return getMockRelatedBooks(
            book,
            normalizedLimit
        )
    }

    const payload = await apiGet(
        BOOK_ENDPOINTS.related(normalizedSlug),
        {
            signal: options.signal,

            params: {
                limit: normalizedLimit,
            },
        }
    )

    return normalizeCollection(
        payload,
        'books'
    )
}

/* =========================================================
   GET AVAILABLE BOOKS
   ========================================================= */

export async function getAvailableBooks(
    options = {}
) {
    return getBooks({
        ...options,

        inStock: true,
    })
}

/* =========================================================
   DEFAULT SERVICE EXPORT
   ========================================================= */

const booksService = {
    getBooks,
    getFeaturedBooks,
    getBestsellingBooks,
    getNewBooks,
    getBookBySlug,
    getBookById,
    getBookCategories,
    getBooksByCategory,
    searchBooks,
    getRelatedBooks,
    getAvailableBooks,
}

export default booksService
