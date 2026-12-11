import * as booksRepository from './books.repository.js';

import {
    validateListBooksQuery,
    validateBookSlugParams,
    validateBookIdParams,
    validateBookCategoryParams,
    validateRelatedBooksQuery,
} from './books.validation.js';

/* =========================================================
   SUE — BOOKS SERVICE

   Responsibilities:
   - Book retrieval
   - Search and filtering
   - Pagination
   - Category retrieval
   - Book availability
   - Related books
   - Response normalization
   - Business-level error handling
========================================================= */

/* =========================================================
   SERVICE CONFIGURATION
========================================================= */

const DEFAULT_CURRENCY = 'KES';

const DEFAULT_FEATURED_LIMIT = 8;

const DEFAULT_BESTSELLER_LIMIT = 8;

const DEFAULT_NEW_ARRIVALS_LIMIT = 8;

/* =========================================================
   SERVICE ERROR
========================================================= */

export class BooksServiceError extends Error {
    constructor(
        message,
        statusCode = 500,
        code = 'BOOKS_SERVICE_ERROR',
        details = undefined,
    ) {
        super(message);

        this.name = 'BooksServiceError';

        this.status = statusCode;

        this.statusCode = statusCode;

        this.code = code;

        this.details = details;

        this.isOperational = statusCode < 500;

        Error.captureStackTrace?.(
            this,
            BooksServiceError,
        );
    }
}

/* =========================================================
   REPOSITORY INTEGRATION

   Keep repository method calls centralized.
========================================================= */

const repository = {
    listBooks(filters) {
        return booksRepository.listPublishedBooks(filters);
    },

    countBooks(filters) {
        return booksRepository.countPublishedBooks(filters);
    },

    findBookBySlug(slug) {
        return booksRepository.findPublishedBookBySlug(slug);
    },

    findBookById(id) {
        return booksRepository.findPublishedBookById(id);
    },

    listBookCategories() {
        return booksRepository.listActiveBookCategories();
    },

    findRelatedBooks(bookId, limit) {
        return booksRepository.findRelatedBooks(bookId, { limit });
    },
};

/* =========================================================
   VALIDATION ERROR HANDLING
========================================================= */

function validateInput(validator, input) {
    try {
        return validator(input);
    } catch (error) {
        if (error?.name !== 'ZodError') {
            throw error;
        }

        const details = error.issues.map((issue) => ({
            field: issue.path.join('.'),

            message: issue.message,
        }));

        throw new BooksServiceError(
            'The supplied book request is invalid.',
            400,
            'VALIDATION_ERROR',
            details,
        );
    }
}

/* =========================================================
   GENERAL NORMALIZATION HELPERS
========================================================= */

function normalizeText(value, fallback = '') {
    if (value === null || value === undefined) {
        return fallback;
    }

    return String(value).trim();
}

function normalizeNullableText(value) {
    const normalized = normalizeText(value);

    return normalized || null;
}

function normalizeNumber(value, fallback = 0) {
    if (
        value === null
        || value === undefined
        || value === ''
    ) {
        return fallback;
    }

    const normalized = Number(value);

    return Number.isFinite(normalized)
        ? normalized
        : fallback;
}

function normalizeNonNegativeInteger(
    value,
    fallback = 0,
) {
    const normalized = normalizeNumber(
        value,
        fallback,
    );

    return Math.max(
        0,
        Math.trunc(normalized),
    );
}

function normalizeBoolean(value, fallback = false) {
    if (value === null || value === undefined) {
        return fallback;
    }

    if (
        value === true
        || value === 1
        || value === '1'
    ) {
        return true;
    }

    if (
        value === false
        || value === 0
        || value === '0'
    ) {
        return false;
    }

    if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();

        if (normalized === 'true') {
            return true;
        }

        if (normalized === 'false') {
            return false;
        }
    }

    return fallback;
}

function normalizeIdentifier(value) {
    if (value === null || value === undefined) {
        return null;
    }

    const normalized = String(value).trim();

    return normalized || null;
}

function normalizeDate(value) {
    if (!value) {
        return null;
    }

    const date = value instanceof Date
        ? value
        : new Date(value);

    return Number.isNaN(date.getTime())
        ? null
        : date.toISOString();
}

function normalizeArray(value) {
    if (Array.isArray(value)) {
        return value;
    }

    if (typeof value !== 'string') {
        return [];
    }

    try {
        const parsed = JSON.parse(value);

        return Array.isArray(parsed)
            ? parsed
            : [];
    } catch {
        return [];
    }
}

/* =========================================================
   COLLECTION EXTRACTION
========================================================= */

function extractCollection(
    result,
    collectionName = 'items',
) {
    if (Array.isArray(result)) {
        return result;
    }

    if (Array.isArray(result?.items)) {
        return result.items;
    }

    if (Array.isArray(result?.[collectionName])) {
        return result[collectionName];
    }

    if (Array.isArray(result?.rows)) {
        return result.rows;
    }

    throw new BooksServiceError(
        'The books repository returned an invalid collection.',
        500,
        'INVALID_BOOKS_REPOSITORY_RESPONSE',
    );
}

/* =========================================================
   TOTAL COUNT EXTRACTION
========================================================= */

function extractTotalCount(result) {
    let value;

    if (Array.isArray(result)) {
        return extractTotalCount(result[0]);
    }

    if (
        typeof result === 'number'
        || typeof result === 'string'
        || typeof result === 'bigint'
    ) {
        value = result;
    } else {
        value =
            result?.total
            ?? result?.count
            ?? result?.totalCount
            ?? result?.total_count
            ?? result?.pagination?.total;
    }

    if (
        value === undefined
        || value === null
        || value === ''
    ) {
        throw new BooksServiceError(
            'The repository did not return a book count.',
            500,
            'INVALID_BOOK_COUNT',
        );
    }

    const total = Number(value);

    if (
        !Number.isSafeInteger(total)
        || total < 0
    ) {
        throw new BooksServiceError(
            'The repository returned an invalid book count.',
            500,
            'INVALID_BOOK_COUNT',
        );
    }

    return total;
}

/* =========================================================
   BOOK IMAGE NORMALIZATION
========================================================= */

function normalizeBookImage(image) {
    if (typeof image === 'string') {
        const url = normalizeNullableText(image);

        if (!url) {
            return null;
        }

        return {
            id: null,

            url,

            altText: null,

            isPrimary: false,

            sortOrder: 0,
        };
    }

    if (!image || typeof image !== 'object') {
        return null;
    }

    const url = normalizeNullableText(
        image.url
        ?? image.imageUrl
        ?? image.image_url,
    );

    if (!url) {
        return null;
    }

    return {
        id: normalizeIdentifier(image.id),

        url,

        altText: normalizeNullableText(
            image.altText
            ?? image.alt_text,
        ),

        isPrimary: normalizeBoolean(
            image.isPrimary
            ?? image.is_primary,
        ),

        sortOrder: normalizeNonNegativeInteger(
            image.sortOrder
            ?? image.sort_order,
        ),
    };
}

function normalizeBookImages(value) {
    return normalizeArray(value)
        .map(normalizeBookImage)
        .filter(Boolean)
        .sort(
            (first, second) =>
                Number(second.isPrimary)
                - Number(first.isPrimary)
                || first.sortOrder - second.sortOrder,
        );
}

/* =========================================================
   BOOK CATEGORY NORMALIZATION
========================================================= */

function normalizeBookCategory(category) {
    if (typeof category === 'string') {
        const name = normalizeText(category);

        if (!name) {
            return null;
        }

        return {
            id: null,

            name,

            slug: name
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-+|-+$/g, ''),
        };
    }

    if (!category || typeof category !== 'object') {
        return null;
    }

    const name = normalizeText(
        category.name
        ?? category.title
        ?? category.categoryName
        ?? category.category_name,
    );

    if (!name) {
        return null;
    }

    return {
        id: normalizeIdentifier(
            category.id
            ?? category.category_id,
        ),

        name,

        slug: normalizeText(
            category.slug
            ?? category.categorySlug
            ?? category.category_slug,
        ),

        description: normalizeNullableText(
            category.description,
        ),

        image: normalizeNullableText(
            category.image
            ?? category.imageUrl
            ?? category.image_url,
        ),

        bookCount: normalizeNonNegativeInteger(
            category.bookCount
            ?? category.book_count
            ?? category.total_books,
        ),

        sortOrder: normalizeNonNegativeInteger(
            category.sortOrder
            ?? category.sort_order,
        ),
    };
}

/* =========================================================
   BOOK AUTHOR NORMALIZATION
========================================================= */

function normalizeBookAuthor(author) {
    if (typeof author === 'string') {
        return normalizeNullableText(author);
    }

    if (!author || typeof author !== 'object') {
        return null;
    }

    return normalizeNullableText(
        author.name
        ?? author.fullName
        ?? author.full_name
        ?? [
            author.first_name,
            author.last_name,
        ].filter(Boolean).join(' '),
    );
}

function normalizeBookAuthors(book) {
    const authors = normalizeArray(book.authors)
        .map(normalizeBookAuthor)
        .filter(Boolean);

    if (authors.length > 0) {
        return [...new Set(authors)];
    }

    const author = normalizeBookAuthor(
        book.author
        ?? book.authorName
        ?? book.author_name,
    );

    return author ? [author] : [];
}

/* =========================================================
   BOOK PRICE NORMALIZATION
========================================================= */

function normalizeBookPricing(book) {
    const price = Math.max(
        0,
        normalizeNumber(
            book.price
            ?? book.sellingPrice
            ?? book.selling_price,
        ),
    );

    const originalPriceValue =
        book.originalPrice
        ?? book.original_price
        ?? book.compareAtPrice
        ?? book.compare_at_price;

    const originalPrice = normalizeNumber(
        originalPriceValue,
        null,
    );

    const hasDiscount =
        originalPrice !== null
        && originalPrice > price;

    const discountAmount = hasDiscount
        ? Number(
            (originalPrice - price).toFixed(2),
        )
        : 0;

    const discountPercentage = hasDiscount
        ? Math.round(
            (
                (originalPrice - price)
                / originalPrice
            ) * 100,
        )
        : 0;

    return {
        price,

        originalPrice: hasDiscount
            ? originalPrice
            : null,

        currency: normalizeText(
            book.currency,
            DEFAULT_CURRENCY,
        ).toUpperCase(),

        hasDiscount,

        discountAmount,

        discountPercentage,
    };
}

/* =========================================================
   BOOK INVENTORY NORMALIZATION
========================================================= */

function normalizeBookInventory(book) {
    const stockValue =
        book.stockQuantity
        ?? book.stock_quantity
        ?? book.stock
        ?? book.quantity;

    const stockQuantity = stockValue == null
        ? null
        : normalizeNonNegativeInteger(stockValue);

    const explicitAvailability =
        book.inStock
        ?? book.in_stock
        ?? book.isAvailable
        ?? book.is_available;

    const inStock = explicitAvailability != null
        ? normalizeBoolean(explicitAvailability)
        : stockQuantity !== null
        && stockQuantity > 0;

    const availability = inStock
        ? 'in_stock'
        : 'out_of_stock';

    return {
        stockQuantity,

        stock: stockQuantity,

        inStock,

        isAvailable: inStock,

        availability,
    };
}

/* =========================================================
   BOOK RESPONSE NORMALIZATION
========================================================= */

export function normalizeBook(book) {
    if (
        !book
        || typeof book !== 'object'
        || Array.isArray(book)
    ) {
        throw new BooksServiceError(
            'The repository returned invalid book information.',
            500,
            'INVALID_BOOK_RESPONSE',
        );
    }

    const id = normalizeIdentifier(
        book.publicId
        ?? book.public_id
        ?? book.id,
    );

    const slug = normalizeNullableText(book.slug);

    const title = normalizeText(book.title);

    if ((!id && !slug) || !title) {
        throw new BooksServiceError(
            'The repository returned incomplete book information.',
            500,
            'INVALID_BOOK_RESPONSE',
        );
    }

    const images = normalizeBookImages(book.images);

    const authors = normalizeBookAuthors(book);

    const pricing = normalizeBookPricing(book);

    const inventory = normalizeBookInventory(book);

    const coverImage = normalizeNullableText(
        book.coverImage
        ?? book.cover_image
        ?? book.coverImageUrl
        ?? book.cover_image_url
        ?? book.image
        ?? book.image_url
        ?? images[0]?.url,
    );

    const categoryObject =
        typeof book.category === 'object'
            ? book.category
            : null;

    const category = normalizeNullableText(
        book.categoryName
        ?? book.category_name
        ?? categoryObject?.name
        ?? (
            typeof book.category === 'string'
                ? book.category
                : null
        ),
    );

    const categorySlug = normalizeNullableText(
        book.categorySlug
        ?? book.category_slug
        ?? categoryObject?.slug,
    );

    const categories = normalizeArray(book.categories)
        .map(normalizeBookCategory)
        .filter(Boolean);

    const rating = Math.min(
        5,
        Math.max(
            0,
            normalizeNumber(
                book.rating
                ?? book.averageRating
                ?? book.average_rating,
            ),
        ),
    );

    const reviewCount = normalizeNonNegativeInteger(
        book.reviewCount
        ?? book.review_count
        ?? book.reviews_count,
    );

    const isFeatured = normalizeBoolean(
        book.isFeatured
        ?? book.is_featured
        ?? book.featured,
    );

    const isBestseller = normalizeBoolean(
        book.isBestseller
        ?? book.is_bestseller
        ?? book.bestseller,
    );

    const isNew = normalizeBoolean(
        book.isNew
        ?? book.is_new
        ?? book.isNewArrival
        ?? book.is_new_arrival
        ?? book.newArrival,
    );

    return {
        id,

        slug,

        title,

        subtitle: normalizeNullableText(
            book.subtitle,
        ),

        author: authors.join(', '),

        authors,

        description: normalizeNullableText(
            book.description,
        ),

        shortDescription: normalizeNullableText(
            book.shortDescription
            ?? book.short_description,
        ),

        category,

        categorySlug,

        categories,

        isbn: normalizeNullableText(book.isbn),

        isbn10: normalizeNullableText(
            book.isbn10
            ?? book.isbn_10,
        ),

        isbn13: normalizeNullableText(
            book.isbn13
            ?? book.isbn_13,
        ),

        publisher: normalizeNullableText(
            book.publisher,
        ),

        publicationDate: normalizeDate(
            book.publicationDate
            ?? book.publication_date
            ?? book.published_at,
        ),

        publicationYear: normalizeNumber(
            book.publicationYear
            ?? book.publication_year,
            null,
        ),

        edition: normalizeNullableText(
            book.edition,
        ),

        language: normalizeNullableText(
            book.language,
        ),

        format: normalizeNullableText(
            book.format,
        ),

        pages: normalizeNonNegativeInteger(
            book.pages
            ?? book.pageCount
            ?? book.page_count,
        ),

        ...pricing,

        ...inventory,

        image: coverImage,

        coverImage,

        images,

        rating,

        reviewCount,

        isFeatured,

        isBestseller,

        isNew,

        isNewArrival: isNew,

        tags: normalizeArray(book.tags)
            .filter(
                (tag) => typeof tag === 'string',
            )
            .map((tag) => tag.trim())
            .filter(Boolean),

        createdAt: normalizeDate(
            book.createdAt
            ?? book.created_at,
        ),

        updatedAt: normalizeDate(
            book.updatedAt
            ?? book.updated_at,
        ),
    };
}

/* =========================================================
   BOOK COLLECTION NORMALIZATION
========================================================= */

function normalizeBooks(books) {
    return books.map(normalizeBook);
}

/* =========================================================
   PAGINATION METADATA
========================================================= */

function buildPagination(page, limit, total) {
    const totalPages = Math.ceil(
        total / limit,
    );

    return {
        page,

        limit,

        total,

        totalPages,

        hasNextPage: page < totalPages,

        hasPreviousPage: page > 1,
    };
}

/* =========================================================
   BUILD REPOSITORY FILTERS
========================================================= */

function buildRepositoryFilters(query) {
    return {
        page: query.page,

        limit: query.limit,

        offset: (query.page - 1) * query.limit,

        search: query.search,

        category: query.category,

        author: query.author,

        format: query.format,

        language: query.language,

        minPrice: query.minPrice,

        maxPrice: query.maxPrice,

        featured: query.featured,

        bestseller: query.bestseller,

        newArrival: query.newArrival,

        inStock: query.inStock,

        sort: query.sort,
    };
}

/* =========================================================
   BOOK NOT FOUND ERROR
========================================================= */

function createBookNotFoundError() {
    return new BooksServiceError(
        'The requested book could not be found.',
        404,
        'BOOK_NOT_FOUND',
    );
}

/* =========================================================
   EXTRACT SINGLE BOOK
========================================================= */

function extractBook(result) {
    if (Array.isArray(result)) {
        return result[0] ?? null;
    }

    if (
        result
        && typeof result === 'object'
        && Object.hasOwn(result, 'book')
    ) {
        return result.book;
    }

    return result ?? null;
}

/* =========================================================
   GET BOOKS

   GET /books
========================================================= */

export async function getBooks(options = {}) {
    const query = validateInput(
        validateListBooksQuery,
        options,
    );

    const filters = buildRepositoryFilters(query);

    const result = await repository.listBooks(
        filters,
    );

    const rows = extractCollection(
        result,
        'books',
    );

    const embeddedTotal =
        result?.pagination?.total
        ?? result?.total
        ?? result?.totalCount
        ?? result?.total_count;

    const {
        page: _page,
        limit: _limit,
        offset: _offset,
        sort: _sort,
        ...countFilters
    } = filters;

    const total = embeddedTotal !== undefined
        ? extractTotalCount(embeddedTotal)
        : extractTotalCount(
            await repository.countBooks(
                countFilters,
            ),
        );

    return {
        items: normalizeBooks(rows),

        pagination: buildPagination(
            query.page,
            query.limit,
            total,
        ),
    };
}

/* =========================================================
   GET BOOK BY SLUG

   GET /books/:slug
========================================================= */

export async function getBookBySlug(slug) {
    const params = validateInput(
        validateBookSlugParams,
        { slug },
    );

    const result = await repository.findBookBySlug(
        params.slug,
    );

    const book = extractBook(result);

    if (!book) {
        throw createBookNotFoundError();
    }

    return normalizeBook(book);
}

/* =========================================================
   GET BOOK BY ID

   GET /books/id/:id
========================================================= */

export async function getBookById(id) {
    const params = validateInput(
        validateBookIdParams,
        { id },
    );

    const result = await repository.findBookById(
        params.id,
    );

    const book = extractBook(result);

    if (!book) {
        throw createBookNotFoundError();
    }

    return normalizeBook(book);
}

/* =========================================================
   GET BOOK CATEGORIES

   GET /books/categories
========================================================= */

export async function getBookCategories() {
    const result = await repository.listBookCategories();

    const categories = extractCollection(
        result,
        'categories',
    );

    return categories
        .map(normalizeBookCategory)
        .filter(Boolean);
}

/* =========================================================
   GET BOOKS BY CATEGORY
========================================================= */

export async function getBooksByCategory(
    category,
    options = {},
) {
    const params = validateInput(
        validateBookCategoryParams,
        { category },
    );

    return getBooks({
        ...options,

        category: params.category,
    });
}

/* =========================================================
   SEARCH BOOKS
========================================================= */

export async function searchBooks(
    search,
    options = {},
) {
    const normalizedSearch = normalizeText(search);

    if (!normalizedSearch) {
        throw new BooksServiceError(
            'A search term is required.',
            400,
            'SEARCH_TERM_REQUIRED',
        );
    }

    return getBooks({
        ...options,

        search: normalizedSearch,
    });
}

/* =========================================================
   GET FEATURED BOOKS
========================================================= */

export async function getFeaturedBooks(
    limit = DEFAULT_FEATURED_LIMIT,
    options = {},
) {
    const result = await getBooks({
        ...options,

        page: 1,

        limit,

        featured: true,

        sort: 'featured',
    });

    return result.items;
}

/* =========================================================
   GET BESTSELLING BOOKS
========================================================= */

export async function getBestsellingBooks(
    limit = DEFAULT_BESTSELLER_LIMIT,
    options = {},
) {
    const result = await getBooks({
        ...options,

        page: 1,

        limit,

        bestseller: true,

        sort: 'bestselling',
    });

    return result.items;
}

/* =========================================================
   GET NEW ARRIVALS
========================================================= */

export async function getNewBooks(
    limit = DEFAULT_NEW_ARRIVALS_LIMIT,
    options = {},
) {
    const result = await getBooks({
        ...options,

        page: 1,

        limit,

        newArrival: true,

        sort: 'newest',
    });

    return result.items;
}

/* =========================================================
   GET AVAILABLE BOOKS
========================================================= */

export async function getAvailableBooks(
    options = {},
) {
    return getBooks({
        ...options,

        inStock: true,
    });
}

/* =========================================================
   GET RELATED BOOKS

   GET /books/:slug/related
========================================================= */

export async function getRelatedBooks(
    slug,
    limit = undefined,
) {
    const params = validateInput(
        validateBookSlugParams,
        { slug },
    );

    const query = validateInput(
        validateRelatedBooksQuery,
        { limit },
    );

    const result = await repository.findBookBySlug(
        params.slug,
    );

    const sourceBook = extractBook(result);

    if (!sourceBook) {
        throw createBookNotFoundError();
    }

    const sourceBookId = normalizeIdentifier(
        sourceBook.id
        ?? sourceBook.public_id
        ?? sourceBook.publicId,
    );

    if (!sourceBookId) {
        throw new BooksServiceError(
            'The source book has no valid identifier.',
            500,
            'INVALID_BOOK_IDENTIFIER',
        );
    }

    const relatedResult =
        await repository.findRelatedBooks(
            sourceBookId,
            query.limit,
        );

    const rows = extractCollection(
        relatedResult,
        'books',
    );

    const normalizedBooks = normalizeBooks(rows);

    const source = normalizeBook(sourceBook);

    const uniqueBooks = new Map();

    for (const book of normalizedBooks) {
        if (
            (source.id && book.id === source.id)
            || (
                source.slug
                && book.slug === source.slug
            )
        ) {
            continue;
        }

        const key = book.id ?? book.slug;

        if (!uniqueBooks.has(key)) {
            uniqueBooks.set(key, book);
        }
    }

    return [...uniqueBooks.values()]
        .slice(0, query.limit);
}

/* =========================================================
   CHECK BOOK AVAILABILITY

   Internal service helper for cart and order modules.
========================================================= */

export async function checkBookAvailability(
    id,
    quantity = 1,
) {
    if (
        !Number.isSafeInteger(quantity)
        || quantity < 1
    ) {
        throw new BooksServiceError(
            'Quantity must be a positive integer.',
            400,
            'INVALID_BOOK_QUANTITY',
        );
    }

    const book = await getBookById(id);

    if (!book.inStock) {
        return {
            bookId: book.id,

            available: false,

            requestedQuantity: quantity,

            availableQuantity: book.stockQuantity,

            reason: 'OUT_OF_STOCK',
        };
    }

    if (book.stockQuantity === null) {
        return {
            bookId: book.id,

            available: false,

            requestedQuantity: quantity,

            availableQuantity: null,

            reason: 'STOCK_QUANTITY_UNKNOWN',
        };
    }

    const available = book.stockQuantity >= quantity;

    return {
        bookId: book.id,

        available,

        requestedQuantity: quantity,

        availableQuantity: book.stockQuantity,

        reason: available
            ? null
            : 'INSUFFICIENT_STOCK',
    };
}

/* =========================================================
   REQUIRE BOOK AVAILABILITY
========================================================= */

export async function requireBookAvailability(
    id,
    quantity = 1,
) {
    const availability = await checkBookAvailability(
        id,
        quantity,
    );

    if (!availability.available) {
        throw new BooksServiceError(
            'The requested book quantity is unavailable.',
            409,
            availability.reason,
            availability,
        );
    }

    return availability;
}

/* =========================================================
   DEFAULT SERVICE EXPORT
========================================================= */

const booksService = Object.freeze({
    getBooks,

    getBookBySlug,

    getBookById,

    getBookCategories,

    getBooksByCategory,

    searchBooks,

    getFeaturedBooks,

    getBestsellingBooks,

    getNewBooks,

    getAvailableBooks,

    getRelatedBooks,

    checkBookAvailability,

    requireBookAvailability,
});

export default booksService;
