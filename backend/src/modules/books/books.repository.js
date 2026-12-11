import {
    queryOne,
    queryMany,
    withTransaction,
} from '../../config/database.js';

import {
    ApiError,
} from '../../utils/api-error.js';

// ==================================================
// BOOK STATUS CONSTANTS
// ==================================================

export const BOOK_STATUSES = Object.freeze({
    DRAFT: 'draft',
    PUBLISHED: 'published',
    ARCHIVED: 'archived',
});

// ==================================================
// REPOSITORY CONFIGURATION
// ==================================================

export const BOOK_REPOSITORY_LIMITS = Object.freeze({
    DEFAULT_PAGE: 1,
    DEFAULT_LIMIT: 12,
    MAXIMUM_LIMIT: 100,
    MAXIMUM_OFFSET: 1000000,
    DEFAULT_RELATED_LIMIT: 4,
    MAXIMUM_RELATED_LIMIT: 20,
    NEW_ARRIVAL_DAYS: 30,
    SEARCH_LENGTH: 255,
    MAXIMUM_PRICE: 9999999999.99,
});

export const BOOK_SORT_OPTIONS = Object.freeze({
    FEATURED: 'featured',
    NEWEST: 'newest',
    BESTSELLING: 'bestselling',
    PRICE_ASC: 'price_asc',
    PRICE_DESC: 'price_desc',
    TITLE_ASC: 'title_asc',
    TITLE_DESC: 'title_desc',
});

export const BOOK_REPOSITORY_ERROR_CODES = Object.freeze({
    INVALID_IDENTIFIER: 'INVALID_BOOK_IDENTIFIER',
    INVALID_SLUG: 'INVALID_BOOK_SLUG',
    INVALID_FILTER: 'INVALID_BOOK_FILTER',
    INVALID_PRICE_RANGE: 'INVALID_PRICE_RANGE',
    INVALID_PAGINATION: 'INVALID_BOOK_PAGINATION',
    INVALID_SORT: 'INVALID_BOOK_SORT',
    INVALID_TRANSACTION: 'INVALID_BOOK_TRANSACTION',
    INVALID_QUANTITY: 'INVALID_BOOK_QUANTITY',
    NOT_FOUND: 'BOOK_NOT_FOUND',
    CATEGORY_NOT_FOUND: 'BOOK_CATEGORY_NOT_FOUND',
});

// ==================================================
// DATABASE COLUMN DEFINITIONS
// ==================================================

const BOOK_COLUMNS = `
    b.id,
    b.category_id,
    b.title,
    b.slug,
    b.author,
    b.isbn,
    b.short_description,
    b.description,
    b.price,
    b.compare_at_price,
    b.currency,
    b.stock_quantity,
    b.cover_image,
    b.images,
    b.publisher,
    b.publication_date,
    b.page_count,
    b.language,
    b.format,
    b.is_featured,
    b.status,
    b.created_at,
    b.updated_at
`;

const CATEGORY_COLUMNS = `
    c.id,
    c.name,
    c.slug,
    c.description,
    c.image_url,
    c.is_active,
    c.sort_order,
    c.created_at
`;

const BOOK_CATEGORY_COLUMNS = `
    c.id AS resolved_category_id,
    c.name AS category_name,
    c.slug AS category_slug,
    c.description AS category_description,
    c.image_url AS category_image_url
`;

// ==================================================
// SALES AGGREGATION
// ==================================================

const BOOK_SALES_JOIN = `
    LEFT JOIN (
        SELECT
            oi.book_id,
            SUM(oi.quantity) AS total_units_sold
        FROM order_items AS oi
        INNER JOIN orders AS o
            ON o.id = oi.order_id
        WHERE oi.book_id IS NOT NULL
          AND o.payment_status = 'paid'
          AND o.status IN (
              'confirmed',
              'processing',
              'shipped',
              'delivered'
          )
        GROUP BY oi.book_id
    ) AS sales
        ON sales.book_id = b.id
`;

// ==================================================
// COMPUTED BOOK FIELDS
// ==================================================

const BOOK_COMPUTED_COLUMNS = `
    COALESCE(
        sales.total_units_sold,
        0
    ) AS total_units_sold,

    CASE
        WHEN COALESCE(sales.total_units_sold, 0) > 0
        THEN 1
        ELSE 0
    END AS is_bestseller,

    CASE
        WHEN b.created_at >= DATE_SUB(
            UTC_TIMESTAMP(),
            INTERVAL ${BOOK_REPOSITORY_LIMITS.NEW_ARRIVAL_DAYS} DAY
        )
        THEN 1
        ELSE 0
    END AS is_new_arrival,

    CASE
        WHEN b.stock_quantity > 0
        THEN 1
        ELSE 0
    END AS in_stock
`;

// ==================================================
// PUBLIC CATALOGUE CONDITIONS
// ==================================================

const PUBLIC_BOOK_CONDITIONS = `
    b.status = 'published'
    AND (
        b.category_id IS NULL
        OR c.is_active = 1
    )
`;

const BOOK_FROM_CLAUSE = `
    FROM books AS b
    LEFT JOIN book_categories AS c
        ON c.id = b.category_id
    ${BOOK_SALES_JOIN}
`;

// ==================================================
// ALLOWED SORT EXPRESSIONS
// ==================================================

const BOOK_SORT_EXPRESSIONS = Object.freeze({
    featured: `
        b.is_featured DESC,
        b.created_at DESC,
        b.id DESC
    `,

    newest: `
        b.created_at DESC,
        b.id DESC
    `,

    bestselling: `
        COALESCE(sales.total_units_sold, 0) DESC,
        b.is_featured DESC,
        b.created_at DESC,
        b.id DESC
    `,

    price_asc: `
        b.price ASC,
        b.id ASC
    `,

    price_desc: `
        b.price DESC,
        b.id DESC
    `,

    title_asc: `
        b.title ASC,
        b.id ASC
    `,

    title_desc: `
        b.title DESC,
        b.id DESC
    `,
});

// ==================================================
// IDENTIFIER NORMALIZATION
// ==================================================

export function normalizeBookIdentifier(value) {
    if (
        typeof value === 'number'
        && (
            !Number.isSafeInteger(value)
            || value < 1
        )
    ) {
        throw ApiError.badRequest(
            'Invalid book identifier.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_IDENTIFIER,
        );
    }

    if (
        typeof value !== 'string'
        && typeof value !== 'number'
        && typeof value !== 'bigint'
    ) {
        throw ApiError.badRequest(
            'Invalid book identifier.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_IDENTIFIER,
        );
    }

    const normalized = String(value).trim();

    if (!/^[0-9]{1,20}$/u.test(normalized)) {
        throw ApiError.badRequest(
            'Invalid book identifier.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_IDENTIFIER,
        );
    }

    const identifier = BigInt(normalized);

    if (
        identifier < 1n
        || identifier > 18446744073709551615n
    ) {
        throw ApiError.badRequest(
            'Book identifier is outside the supported range.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_IDENTIFIER,
        );
    }

    return identifier.toString();
}

// ==================================================
// SLUG NORMALIZATION
// ==================================================

export function normalizeBookSlug(
    value,
    maximumLength = 255,
) {
    if (typeof value !== 'string') {
        throw ApiError.badRequest(
            'A valid slug is required.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_SLUG,
        );
    }

    const normalized = value
        .trim()
        .toLowerCase();

    if (
        !normalized
        || normalized.length > maximumLength
        || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(
            normalized,
        )
    ) {
        throw ApiError.badRequest(
            'Invalid slug format.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_SLUG,
        );
    }

    return normalized;
}

// ==================================================
// FILTER NORMALIZATION
// ==================================================

function normalizeOptionalText(
    value,
    field,
    maximumLength = 255,
) {
    if (
        value === undefined
        || value === null
        || value === ''
    ) {
        return null;
    }

    if (typeof value !== 'string') {
        throw ApiError.badRequest(
            `${field} must be a string.`,
            BOOK_REPOSITORY_ERROR_CODES.INVALID_FILTER,
        );
    }

    const normalized = value.trim();

    if (normalized.length > maximumLength) {
        throw ApiError.badRequest(
            `${field} exceeds the maximum supported length.`,
            BOOK_REPOSITORY_ERROR_CODES.INVALID_FILTER,
        );
    }

    const containsControlCharacters = Array.from(
        normalized,
    ).some((character) => {
        const code = character.codePointAt(0);

        return code < 32 || code === 127;
    });

    if (containsControlCharacters) {
        throw ApiError.badRequest(
            `${field} contains invalid characters.`,
            BOOK_REPOSITORY_ERROR_CODES.INVALID_FILTER,
        );
    }

    return normalized || null;
}

function normalizeOptionalBoolean(value, field) {
    if (
        value === undefined
        || value === null
    ) {
        return null;
    }

    if (value === true || value === 'true') {
        return true;
    }

    if (value === false || value === 'false') {
        return false;
    }

    throw ApiError.badRequest(
        `${field} must be a boolean.`,
        BOOK_REPOSITORY_ERROR_CODES.INVALID_FILTER,
    );
}

function normalizeOptionalPrice(value, field) {
    if (
        value === undefined
        || value === null
        || value === ''
    ) {
        return null;
    }

    if (
        typeof value !== 'string'
        && typeof value !== 'number'
    ) {
        throw ApiError.badRequest(
            `${field} must be a valid monetary amount.`,
            BOOK_REPOSITORY_ERROR_CODES.INVALID_FILTER,
        );
    }

    const normalized = String(value).trim();

    if (!/^\d+(?:\.\d{1,2})?$/u.test(normalized)) {
        throw ApiError.badRequest(
            `${field} must have at most two decimal places.`,
            BOOK_REPOSITORY_ERROR_CODES.INVALID_FILTER,
        );
    }

    const amount = Number(normalized);

    if (
        !Number.isFinite(amount)
        || amount < 0
        || amount > BOOK_REPOSITORY_LIMITS.MAXIMUM_PRICE
    ) {
        throw ApiError.badRequest(
            `${field} is outside the supported price range.`,
            BOOK_REPOSITORY_ERROR_CODES.INVALID_FILTER,
        );
    }

    return amount.toFixed(2);
}

// ==================================================
// PAGINATION NORMALIZATION
// ==================================================

function normalizePositiveInteger(
    value,
    fallback,
    maximum,
) {
    if (
        value === undefined
        || value === null
    ) {
        return fallback;
    }

    if (
        typeof value !== 'number'
        && typeof value !== 'string'
    ) {
        throw ApiError.badRequest(
            'Invalid pagination value.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_PAGINATION,
        );
    }

    if (
        typeof value === 'string'
        && !/^\d+$/u.test(value.trim())
    ) {
        throw ApiError.badRequest(
            'Invalid pagination value.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_PAGINATION,
        );
    }

    const number = Number(value);

    if (
        !Number.isSafeInteger(number)
        || number < 1
        || number > maximum
    ) {
        throw ApiError.badRequest(
            'Pagination value is outside the supported range.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_PAGINATION,
        );
    }

    return number;
}

export function normalizeBookPagination(
    options = {},
) {
    const page = normalizePositiveInteger(
        options.page,
        BOOK_REPOSITORY_LIMITS.DEFAULT_PAGE,
        BOOK_REPOSITORY_LIMITS.MAXIMUM_OFFSET + 1,
    );

    const limit = normalizePositiveInteger(
        options.limit,
        BOOK_REPOSITORY_LIMITS.DEFAULT_LIMIT,
        BOOK_REPOSITORY_LIMITS.MAXIMUM_LIMIT,
    );

    const offset = (page - 1) * limit;

    if (
        !Number.isSafeInteger(offset)
        || offset > BOOK_REPOSITORY_LIMITS.MAXIMUM_OFFSET
    ) {
        throw ApiError.badRequest(
            'The requested page exceeds the supported range.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_PAGINATION,
        );
    }

    return {
        page,
        limit,
        offset,
    };
}

// ==================================================
// SORT NORMALIZATION
// ==================================================

export function normalizeBookSort(value) {
    if (
        value === undefined
        || value === null
        || value === ''
    ) {
        return BOOK_SORT_OPTIONS.FEATURED;
    }

    if (typeof value !== 'string') {
        throw ApiError.badRequest(
            'Invalid book sort option.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_SORT,
        );
    }

    const normalized = value
        .trim()
        .toLowerCase();

    if (
        !Object.hasOwn(
            BOOK_SORT_EXPRESSIONS,
            normalized,
        )
    ) {
        throw ApiError.badRequest(
            'Unsupported book sort option.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_SORT,
        );
    }

    return normalized;
}

// ==================================================
// DATABASE EXECUTOR
// ==================================================

function getDatabaseExecutor(transaction = null) {
    if (!transaction) {
        return {
            queryOne,
            queryMany,
        };
    }

    if (
        typeof transaction.queryOne !== 'function'
        || typeof transaction.queryMany !== 'function'
    ) {
        throw ApiError.internal(
            'Invalid book database transaction.',
            {
                code: BOOK_REPOSITORY_ERROR_CODES.INVALID_TRANSACTION,
            },
        );
    }

    return transaction;
}

// ==================================================
// SEARCH PATTERN ESCAPING
// ==================================================

function escapeLikePattern(value) {
    return value
        .replaceAll('!', '!!')
        .replaceAll('%', '!%')
        .replaceAll('_', '!_');
}

function buildSearchPattern(value) {
    return `%${escapeLikePattern(value)}%`;
}

// ==================================================
// NORMALIZE BOOK FILTERS
// ==================================================

export function normalizeBookFilters(
    options = {},
) {
    const minPrice = normalizeOptionalPrice(
        options.minPrice,
        'Minimum price',
    );

    const maxPrice = normalizeOptionalPrice(
        options.maxPrice,
        'Maximum price',
    );

    if (
        minPrice !== null
        && maxPrice !== null
        && Number(minPrice) > Number(maxPrice)
    ) {
        throw ApiError.badRequest(
            'Minimum price cannot exceed maximum price.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_PRICE_RANGE,
        );
    }

    return {
        search: normalizeOptionalText(
            options.search,
            'Search',
            BOOK_REPOSITORY_LIMITS.SEARCH_LENGTH,
        ),

        category: normalizeOptionalText(
            options.category,
            'Category',
            180,
        ),

        categoryId:
            options.categoryId === undefined
                || options.categoryId === null
                ? null
                : normalizeBookIdentifier(
                    options.categoryId,
                ),

        author: normalizeOptionalText(
            options.author,
            'Author',
            255,
        ),

        format: normalizeOptionalText(
            options.format,
            'Format',
            80,
        ),

        language: normalizeOptionalText(
            options.language,
            'Language',
            80,
        ),

        minPrice,

        maxPrice,

        featured: normalizeOptionalBoolean(
            options.featured,
            'Featured',
        ),

        bestseller: normalizeOptionalBoolean(
            options.bestseller,
            'Bestseller',
        ),

        newArrival: normalizeOptionalBoolean(
            options.newArrival,
            'New arrival',
        ),

        inStock: normalizeOptionalBoolean(
            options.inStock,
            'In stock',
        ),

        sort: normalizeBookSort(
            options.sort,
        ),
    };
}

// ==================================================
// BUILD BOOK FILTER CONDITIONS
// ==================================================

export function buildBookFilterConditions(
    options = {},
) {
    const filters = normalizeBookFilters(options);

    const conditions = [
        PUBLIC_BOOK_CONDITIONS,
    ];

    const parameters = [];

    // Search by title, author, ISBN,
    // description and category.

    if (filters.search !== null) {
        const pattern = buildSearchPattern(
            filters.search,
        );

        conditions.push(`
            (
                b.title LIKE ? ESCAPE '!'
                OR b.author LIKE ? ESCAPE '!'
                OR b.isbn LIKE ? ESCAPE '!'
                OR b.short_description LIKE ? ESCAPE '!'
                OR b.description LIKE ? ESCAPE '!'
                OR c.name LIKE ? ESCAPE '!'
            )
        `);

        parameters.push(
            pattern,
            pattern,
            pattern,
            pattern,
            pattern,
            pattern,
        );
    }

    // Category filtering supports both
    // category slugs and category names.

    if (filters.category !== null) {
        conditions.push(`
            (
                c.slug = ?
                OR c.name = ?
            )
        `);

        parameters.push(
            filters.category,
            filters.category,
        );
    }

    if (filters.categoryId !== null) {
        conditions.push('b.category_id = ?');

        parameters.push(filters.categoryId);
    }

    // Author filtering.

    if (filters.author !== null) {
        conditions.push(
            "b.author LIKE ? ESCAPE '!'",
        );

        parameters.push(
            buildSearchPattern(filters.author),
        );
    }

    // Book format.

    if (filters.format !== null) {
        conditions.push('b.format = ?');

        parameters.push(filters.format);
    }

    // Book language.

    if (filters.language !== null) {
        conditions.push('b.language = ?');

        parameters.push(filters.language);
    }

    // Price range.

    if (filters.minPrice !== null) {
        conditions.push('b.price >= ?');

        parameters.push(filters.minPrice);
    }

    if (filters.maxPrice !== null) {
        conditions.push('b.price <= ?');

        parameters.push(filters.maxPrice);
    }

    // Featured books.

    if (filters.featured !== null) {
        conditions.push('b.is_featured = ?');

        parameters.push(
            filters.featured ? 1 : 0,
        );
    }

    // Bestseller filtering.

    if (filters.bestseller !== null) {
        conditions.push(
            filters.bestseller
                ? 'COALESCE(sales.total_units_sold, 0) > 0'
                : 'COALESCE(sales.total_units_sold, 0) = 0',
        );
    }

    // New arrival filtering.

    if (filters.newArrival !== null) {
        const operator = filters.newArrival
            ? '>='
            : '<';

        conditions.push(`
            b.created_at ${operator} DATE_SUB(
                UTC_TIMESTAMP(),
                INTERVAL ${BOOK_REPOSITORY_LIMITS.NEW_ARRIVAL_DAYS} DAY
            )
        `);
    }

    // Stock availability.

    if (filters.inStock !== null) {
        conditions.push(
            filters.inStock
                ? 'b.stock_quantity > 0'
                : 'b.stock_quantity = 0',
        );
    }

    return {
        filters,

        whereClause: conditions.join(
            '\n AND ',
        ),

        parameters,

        orderBy:
            BOOK_SORT_EXPRESSIONS[filters.sort],
    };
}

// ==================================================
// LIST PUBLISHED BOOKS
// ==================================================

export async function listPublishedBooks(
    options = {},
    {
        transaction = null,
    } = {},
) {
    const executor = getDatabaseExecutor(
        transaction,
    );

    const pagination = normalizeBookPagination(
        options,
    );

    const {
        whereClause,
        parameters,
        orderBy,
    } = buildBookFilterConditions(options);

    return executor.queryMany(
        `
            SELECT
                ${BOOK_COLUMNS},
                ${BOOK_CATEGORY_COLUMNS},
                ${BOOK_COMPUTED_COLUMNS}

            ${BOOK_FROM_CLAUSE}

            WHERE ${whereClause}

            ORDER BY ${orderBy}

            LIMIT ?
            OFFSET ?
        `,
        [
            ...parameters,
            pagination.limit,
            pagination.offset,
        ],
    );
}

// ==================================================
// COUNT PUBLISHED BOOKS
// ==================================================

export async function countPublishedBooks(
    options = {},
    {
        transaction = null,
    } = {},
) {
    const executor = getDatabaseExecutor(
        transaction,
    );

    const {
        whereClause,
        parameters,
    } = buildBookFilterConditions(options);

    const result = await executor.queryOne(
        `
            SELECT
                COUNT(*) AS total

            ${BOOK_FROM_CLAUSE}

            WHERE ${whereClause}
        `,
        parameters,
    );

    return Number(result?.total ?? 0);
}

// ==================================================
// PAGINATED BOOK COLLECTION
// ==================================================

export async function findPublishedBooks(
    options = {},
) {
    const pagination = normalizeBookPagination(
        options,
    );

    const filters = normalizeBookFilters(
        options,
    );

    return withTransaction(
        async (transaction) => {
            const total = await countPublishedBooks(
                options,
                {
                    transaction,
                },
            );

            const books = total > pagination.offset
                ? await listPublishedBooks(
                    options,
                    {
                        transaction,
                    },
                )
                : [];

            const totalPages = Math.ceil(
                total / pagination.limit,
            );

            return {
                books,

                filters,

                pagination: {
                    page: pagination.page,

                    limit: pagination.limit,

                    total,

                    totalPages,

                    hasNextPage:
                        pagination.page < totalPages,

                    hasPreviousPage:
                        pagination.page > 1
                        && totalPages > 0,
                },
            };
        },
        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

// ==================================================
// FIND PUBLISHED BOOK BY ID
// ==================================================

export async function findPublishedBookById(
    bookId,
    {
        transaction = null,
    } = {},
) {
    const identifier = normalizeBookIdentifier(
        bookId,
    );

    const executor = getDatabaseExecutor(
        transaction,
    );

    return executor.queryOne(
        `
            SELECT
                ${BOOK_COLUMNS},
                ${BOOK_CATEGORY_COLUMNS},
                ${BOOK_COMPUTED_COLUMNS}

            ${BOOK_FROM_CLAUSE}

            WHERE b.id = ?
              AND ${PUBLIC_BOOK_CONDITIONS}

            LIMIT 1
        `,
        [identifier],
    );
}

// ==================================================
// FIND PUBLISHED BOOK BY SLUG
// ==================================================

export async function findPublishedBookBySlug(
    slug,
    {
        transaction = null,
    } = {},
) {
    const normalizedSlug = normalizeBookSlug(
        slug,
    );

    const executor = getDatabaseExecutor(
        transaction,
    );

    return executor.queryOne(
        `
            SELECT
                ${BOOK_COLUMNS},
                ${BOOK_CATEGORY_COLUMNS},
                ${BOOK_COMPUTED_COLUMNS}

            ${BOOK_FROM_CLAUSE}

            WHERE b.slug = ?
              AND ${PUBLIC_BOOK_CONDITIONS}

            LIMIT 1
        `,
        [normalizedSlug],
    );
}

// ==================================================
// FIND PUBLISHED BOOK BY ISBN
// ==================================================

export async function findPublishedBookByIsbn(
    isbn,
    {
        transaction = null,
    } = {},
) {
    const normalizedIsbn = normalizeOptionalText(
        isbn,
        'ISBN',
        20,
    );

    if (!normalizedIsbn) {
        throw ApiError.badRequest(
            'ISBN is required.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_FILTER,
        );
    }

    const executor = getDatabaseExecutor(
        transaction,
    );

    return executor.queryOne(
        `
            SELECT
                ${BOOK_COLUMNS},
                ${BOOK_CATEGORY_COLUMNS},
                ${BOOK_COMPUTED_COLUMNS}

            ${BOOK_FROM_CLAUSE}

            WHERE b.isbn = ?
              AND ${PUBLIC_BOOK_CONDITIONS}

            LIMIT 1
        `,
        [normalizedIsbn],
    );
}

// ==================================================
// CHECK PUBLISHED BOOK EXISTENCE
// ==================================================

export async function publishedBookExists(
    bookId,
    {
        transaction = null,
    } = {},
) {
    const identifier = normalizeBookIdentifier(
        bookId,
    );

    const executor = getDatabaseExecutor(
        transaction,
    );

    const result = await executor.queryOne(
        `
            SELECT
                b.id

            FROM books AS b

            LEFT JOIN book_categories AS c
                ON c.id = b.category_id

            WHERE b.id = ?
              AND ${PUBLIC_BOOK_CONDITIONS}

            LIMIT 1
        `,
        [identifier],
    );

    return Boolean(result);
}

// ==================================================
// FEATURED BOOKS
// ==================================================

export async function findFeaturedBooks(
    options = {},
) {
    return findPublishedBooks({
        ...options,

        featured: true,

        sort: BOOK_SORT_OPTIONS.FEATURED,
    });
}

// ==================================================
// BESTSELLING BOOKS
// ==================================================

export async function findBestsellingBooks(
    options = {},
) {
    return findPublishedBooks({
        ...options,

        bestseller: true,

        sort: BOOK_SORT_OPTIONS.BESTSELLING,
    });
}

// ==================================================
// NEW ARRIVALS
// ==================================================

export async function findNewArrivalBooks(
    options = {},
) {
    return findPublishedBooks({
        ...options,

        newArrival: true,

        sort: BOOK_SORT_OPTIONS.NEWEST,
    });
}

// ==================================================
// AVAILABLE BOOKS
// ==================================================

export async function findAvailableBooks(
    options = {},
) {
    return findPublishedBooks({
        ...options,

        inStock: true,
    });
}

// ==================================================
// CATEGORY STATISTICS
// ==================================================

const CATEGORY_STATISTICS_JOIN = `
    LEFT JOIN (
        SELECT
            category_id,

            COUNT(*) AS book_count,

            SUM(
                CASE
                    WHEN stock_quantity > 0
                    THEN 1
                    ELSE 0
                END
            ) AS available_book_count,

            MIN(price) AS minimum_price,

            MAX(price) AS maximum_price

        FROM books

        WHERE status = 'published'
          AND category_id IS NOT NULL

        GROUP BY category_id

    ) AS category_stats
        ON category_stats.category_id = c.id
`;

const CATEGORY_STATISTICS_COLUMNS = `
    COALESCE(
        category_stats.book_count,
        0
    ) AS book_count,

    COALESCE(
        category_stats.available_book_count,
        0
    ) AS available_book_count,

    category_stats.minimum_price,

    category_stats.maximum_price
`;

// ==================================================
// LIST ACTIVE BOOK CATEGORIES
// ==================================================

export async function listActiveBookCategories(
    {
        includeEmpty = true,
        transaction = null,
    } = {},
) {
    if (typeof includeEmpty !== 'boolean') {
        throw ApiError.badRequest(
            'includeEmpty must be a boolean.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_FILTER,
        );
    }

    const executor = getDatabaseExecutor(
        transaction,
    );

    const conditions = [
        'c.is_active = 1',
    ];

    if (!includeEmpty) {
        conditions.push(`
            COALESCE(
                category_stats.book_count,
                0
            ) > 0
        `);
    }

    return executor.queryMany(
        `
            SELECT
                ${CATEGORY_COLUMNS},
                ${CATEGORY_STATISTICS_COLUMNS}

            FROM book_categories AS c

            ${CATEGORY_STATISTICS_JOIN}

            WHERE ${conditions.join(' AND ')}

            ORDER BY
                c.sort_order ASC,
                c.name ASC,
                c.id ASC
        `,
    );
}

// ==================================================
// FIND ACTIVE CATEGORY BY ID
// ==================================================

export async function findActiveBookCategoryById(
    categoryId,
    {
        transaction = null,
    } = {},
) {
    const identifier = normalizeBookIdentifier(
        categoryId,
    );

    const executor = getDatabaseExecutor(
        transaction,
    );

    return executor.queryOne(
        `
            SELECT
                ${CATEGORY_COLUMNS},
                ${CATEGORY_STATISTICS_COLUMNS}

            FROM book_categories AS c

            ${CATEGORY_STATISTICS_JOIN}

            WHERE c.id = ?
              AND c.is_active = 1

            LIMIT 1
        `,
        [identifier],
    );
}

// ==================================================
// FIND ACTIVE CATEGORY BY SLUG
// ==================================================

export async function findActiveBookCategoryBySlug(
    slug,
    {
        transaction = null,
    } = {},
) {
    const normalizedSlug = normalizeBookSlug(
        slug,
        180,
    );

    const executor = getDatabaseExecutor(
        transaction,
    );

    return executor.queryOne(
        `
            SELECT
                ${CATEGORY_COLUMNS},
                ${CATEGORY_STATISTICS_COLUMNS}

            FROM book_categories AS c

            ${CATEGORY_STATISTICS_JOIN}

            WHERE c.slug = ?
              AND c.is_active = 1

            LIMIT 1
        `,
        [normalizedSlug],
    );
}

// ==================================================
// FIND BOOKS BY CATEGORY
// ==================================================

export async function findBooksByCategorySlug(
    slug,
    options = {},
) {
    const normalizedSlug = normalizeBookSlug(
        slug,
        180,
    );

    const category = await findActiveBookCategoryBySlug(
        normalizedSlug,
    );

    if (!category) {
        return null;
    }

    const result = await findPublishedBooks({
        ...options,

        category: null,

        categoryId: category.id,
    });

    return {
        category,

        ...result,
    };
}

// ==================================================
// RELATED BOOK LIMIT
// ==================================================

function normalizeRelatedBookLimit(value) {
    return normalizePositiveInteger(
        value,
        BOOK_REPOSITORY_LIMITS.DEFAULT_RELATED_LIMIT,
        BOOK_REPOSITORY_LIMITS.MAXIMUM_RELATED_LIMIT,
    );
}

// ==================================================
// FIND RELATED BOOKS
// ==================================================

export async function findRelatedBooks(
    bookId,
    {
        limit = BOOK_REPOSITORY_LIMITS.DEFAULT_RELATED_LIMIT,
        inStock = null,
        transaction = null,
    } = {},
) {
    const identifier = normalizeBookIdentifier(
        bookId,
    );

    const normalizedLimit = normalizeRelatedBookLimit(
        limit,
    );

    const stockFilter = normalizeOptionalBoolean(
        inStock,
        'In stock',
    );

    const executor = getDatabaseExecutor(
        transaction,
    );

    const sourceBook = await findPublishedBookById(
        identifier,
        {
            transaction,
        },
    );

    if (!sourceBook) {
        return [];
    }

    const conditions = [
        PUBLIC_BOOK_CONDITIONS,
        'b.id <> ?',
    ];

    const parameters = [
        identifier,
    ];

    if (stockFilter !== null) {
        conditions.push(
            stockFilter
                ? 'b.stock_quantity > 0'
                : 'b.stock_quantity = 0',
        );
    }

    const relevanceParameters = [
        sourceBook.category_id,
        sourceBook.author,
        sourceBook.format,
        sourceBook.language,
    ];

    return executor.queryMany(
        `
            SELECT
                ${BOOK_COLUMNS},
                ${BOOK_CATEGORY_COLUMNS},
                ${BOOK_COMPUTED_COLUMNS},

                (
                    CASE
                        WHEN b.category_id = ?
                        THEN 8
                        ELSE 0
                    END

                    +

                    CASE
                        WHEN b.author = ?
                        THEN 6
                        ELSE 0
                    END

                    +

                    CASE
                        WHEN b.format = ?
                        THEN 2
                        ELSE 0
                    END

                    +

                    CASE
                        WHEN b.language = ?
                        THEN 1
                        ELSE 0
                    END
                ) AS relevance_score

            ${BOOK_FROM_CLAUSE}

            WHERE ${conditions.join(' AND ')}

            ORDER BY
                relevance_score DESC,
                b.is_featured DESC,
                in_stock DESC,
                total_units_sold DESC,
                b.created_at DESC,
                b.id DESC

            LIMIT ?
        `,
        [
            ...relevanceParameters,
            ...parameters,
            normalizedLimit,
        ],
    );
}

// ==================================================
// FIND RELATED BOOKS BY SLUG
// ==================================================

export async function findRelatedBooksBySlug(
    slug,
    options = {},
) {
    const normalizedSlug = normalizeBookSlug(
        slug,
    );

    return withTransaction(
        async (transaction) => {
            const book = await findPublishedBookBySlug(
                normalizedSlug,
                {
                    transaction,
                },
            );

            if (!book) {
                return null;
            }

            const books = await findRelatedBooks(
                book.id,
                {
                    ...options,
                    transaction,
                },
            );

            return {
                book,
                books,
            };
        },
        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

// ==================================================
// SEARCH PUBLISHED BOOKS
// ==================================================

export async function searchPublishedBooks(
    search,
    options = {},
) {
    const normalizedSearch = normalizeOptionalText(
        search,
        'Search',
        BOOK_REPOSITORY_LIMITS.SEARCH_LENGTH,
    );

    if (!normalizedSearch) {
        throw ApiError.badRequest(
            'A search term is required.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_FILTER,
        );
    }

    return findPublishedBooks({
        ...options,

        search: normalizedSearch,
    });
}

// ==================================================
// BOOK FILTER OPTIONS
// ==================================================

const FILTER_COLUMN_EXPRESSIONS = Object.freeze({
    authors: 'b.author',
    formats: 'b.format',
    languages: 'b.language',
});

async function findDistinctBookFilterValues(
    filter,
    {
        transaction = null,
    } = {},
) {
    if (
        !Object.hasOwn(
            FILTER_COLUMN_EXPRESSIONS,
            filter,
        )
    ) {
        throw ApiError.badRequest(
            'Unsupported book filter.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_FILTER,
        );
    }

    const column = FILTER_COLUMN_EXPRESSIONS[
        filter
    ];

    const executor = getDatabaseExecutor(
        transaction,
    );

    return executor.queryMany(
        `
            SELECT
                ${column} AS value,

                COUNT(*) AS book_count

            FROM books AS b

            LEFT JOIN book_categories AS c
                ON c.id = b.category_id

            WHERE ${PUBLIC_BOOK_CONDITIONS}
              AND ${column} IS NOT NULL
              AND TRIM(${column}) <> ''

            GROUP BY ${column}

            ORDER BY ${column} ASC
        `,
    );
}

// ==================================================
// AVAILABLE AUTHORS
// ==================================================

export async function listBookAuthors(
    options = {},
) {
    return findDistinctBookFilterValues(
        'authors',
        options,
    );
}

// ==================================================
// AVAILABLE FORMATS
// ==================================================

export async function listBookFormats(
    options = {},
) {
    return findDistinctBookFilterValues(
        'formats',
        options,
    );
}

// ==================================================
// AVAILABLE LANGUAGES
// ==================================================

export async function listBookLanguages(
    options = {},
) {
    return findDistinctBookFilterValues(
        'languages',
        options,
    );
}

// ==================================================
// BOOK PRICE RANGE
// ==================================================

export async function findBookPriceRange(
    options = {},
    {
        transaction = null,
    } = {},
) {
    const executor = getDatabaseExecutor(
        transaction,
    );

    const {
        whereClause,
        parameters,
    } = buildBookFilterConditions({
        ...options,

        minPrice: null,

        maxPrice: null,
    });

    const result = await executor.queryOne(
        `
            SELECT
                MIN(b.price) AS minimum_price,

                MAX(b.price) AS maximum_price,

                COUNT(*) AS book_count

            ${BOOK_FROM_CLAUSE}

            WHERE ${whereClause}
        `,
        parameters,
    );

    return {
        minimumPrice:
            result?.minimum_price ?? null,

        maximumPrice:
            result?.maximum_price ?? null,

        bookCount:
            Number(result?.book_count ?? 0),
    };
}

// ==================================================
// COMPLETE BOOK FILTER OPTIONS
// ==================================================

export async function findBookFilterOptions() {
    return withTransaction(
        async (transaction) => {
            const categories =
                await listActiveBookCategories({
                    includeEmpty: false,
                    transaction,
                });

            const authors = await listBookAuthors({
                transaction,
            });

            const formats = await listBookFormats({
                transaction,
            });

            const languages = await listBookLanguages({
                transaction,
            });

            const priceRange = await findBookPriceRange(
                {},
                {
                    transaction,
                },
            );

            return {
                categories,
                authors,
                formats,
                languages,
                priceRange,

                sortOptions:
                    Object.values(BOOK_SORT_OPTIONS),
            };
        },
        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

// ==================================================
// PUBLIC CATALOGUE STATISTICS
// ==================================================

export async function findBookCatalogueStatistics(
    {
        transaction = null,
    } = {},
) {
    const executor = getDatabaseExecutor(
        transaction,
    );

    const result = await executor.queryOne(
        `
            SELECT
                COUNT(*) AS total_books,

                COALESCE(
                    SUM(b.stock_quantity > 0),
                    0
                ) AS available_books,

                COALESCE(
                    SUM(b.stock_quantity = 0),
                    0
                ) AS out_of_stock_books,

                COALESCE(
                    SUM(b.is_featured = 1),
                    0
                ) AS featured_books,

                COALESCE(
                    SUM(
                        COALESCE(
                            sales.total_units_sold,
                            0
                        ) > 0
                    ),
                    0
                ) AS bestselling_books,

                COALESCE(
                    SUM(
                        b.created_at >= DATE_SUB(
                            UTC_TIMESTAMP(),
                            INTERVAL ${BOOK_REPOSITORY_LIMITS.NEW_ARRIVAL_DAYS} DAY
                        )
                    ),
                    0
                ) AS new_arrival_books,

                COUNT(
                    DISTINCT b.category_id
                ) AS populated_categories,

                COUNT(
                    DISTINCT b.author
                ) AS total_authors

            ${BOOK_FROM_CLAUSE}

            WHERE ${PUBLIC_BOOK_CONDITIONS}
        `,
    );

    return {
        totalBooks:
            Number(result?.total_books ?? 0),

        availableBooks:
            Number(result?.available_books ?? 0),

        outOfStockBooks:
            Number(result?.out_of_stock_books ?? 0),

        featuredBooks:
            Number(result?.featured_books ?? 0),

        bestsellingBooks:
            Number(result?.bestselling_books ?? 0),

        newArrivalBooks:
            Number(result?.new_arrival_books ?? 0),

        populatedCategories:
            Number(result?.populated_categories ?? 0),

        totalAuthors:
            Number(result?.total_authors ?? 0),
    };
}

// ==================================================
// BOOK AVAILABILITY
// ==================================================

export async function findBookAvailability(
    bookId,
    {
        transaction = null,
    } = {},
) {
    const identifier = normalizeBookIdentifier(
        bookId,
    );

    const executor = getDatabaseExecutor(
        transaction,
    );

    return executor.queryOne(
        `
            SELECT
                b.id,
                b.title,
                b.slug,
                b.price,
                b.currency,
                b.stock_quantity,

                CASE
                    WHEN b.stock_quantity > 0
                    THEN 1
                    ELSE 0
                END AS in_stock

            FROM books AS b

            LEFT JOIN book_categories AS c
                ON c.id = b.category_id

            WHERE b.id = ?
              AND ${PUBLIC_BOOK_CONDITIONS}

            LIMIT 1
        `,
        [identifier],
    );
}

// ==================================================
// MULTIPLE BOOK AVAILABILITY LOOKUP
// ==================================================

export async function findBooksAvailability(
    bookIds,
    {
        transaction = null,
    } = {},
) {
    if (
        !Array.isArray(bookIds)
        || bookIds.length > 100
    ) {
        throw ApiError.badRequest(
            'A maximum of 100 book identifiers is supported.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_IDENTIFIER,
        );
    }

    if (bookIds.length === 0) {
        return [];
    }

    const identifiers = [
        ...new Set(
            bookIds.map(normalizeBookIdentifier),
        ),
    ];

    const placeholders = identifiers
        .map(() => '?')
        .join(', ');

    const executor = getDatabaseExecutor(
        transaction,
    );

    return executor.queryMany(
        `
            SELECT
                b.id,
                b.title,
                b.slug,
                b.price,
                b.currency,
                b.stock_quantity,

                CASE
                    WHEN b.stock_quantity > 0
                    THEN 1
                    ELSE 0
                END AS in_stock

            FROM books AS b

            LEFT JOIN book_categories AS c
                ON c.id = b.category_id

            WHERE b.id IN (${placeholders})
              AND ${PUBLIC_BOOK_CONDITIONS}

            ORDER BY b.id ASC
        `,
        identifiers,
    );
}

// ==================================================
// CHECK REQUESTED BOOK QUANTITY
// ==================================================

export async function checkBookQuantityAvailability(
    bookId,
    quantity,
    {
        transaction = null,
    } = {},
) {
    if (
        !Number.isSafeInteger(quantity)
        || quantity < 1
        || quantity > 4294967295
    ) {
        throw ApiError.badRequest(
            'Invalid requested book quantity.',
            BOOK_REPOSITORY_ERROR_CODES.INVALID_QUANTITY,
        );
    }

    const identifier = normalizeBookIdentifier(
        bookId,
    );

    const book = await findBookAvailability(
        identifier,
        {
            transaction,
        },
    );

    if (!book) {
        return {
            exists: false,

            available: false,

            bookId: identifier,

            requestedQuantity: quantity,

            availableQuantity: 0,

            reason: 'BOOK_NOT_AVAILABLE',
        };
    }

    const availableQuantity = Number(
        book.stock_quantity,
    );

    const available =
        availableQuantity >= quantity;

    return {
        exists: true,

        available,

        bookId: identifier,

        requestedQuantity: quantity,

        availableQuantity,

        price: book.price,

        currency: book.currency,

        reason: available
            ? null
            : 'INSUFFICIENT_STOCK',
    };
}

// ==================================================
// REPOSITORY INFORMATION
// ==================================================

export function getBooksRepositoryInformation() {
    return {
        module: 'books',

        tables: [
            'books',
            'book_categories',
            'orders',
            'order_items',
        ],

        publicStatus:
            BOOK_STATUSES.PUBLISHED,

        supportedSortOptions:
            Object.values(BOOK_SORT_OPTIONS),

        defaultPage:
            BOOK_REPOSITORY_LIMITS.DEFAULT_PAGE,

        defaultLimit:
            BOOK_REPOSITORY_LIMITS.DEFAULT_LIMIT,

        maximumLimit:
            BOOK_REPOSITORY_LIMITS.MAXIMUM_LIMIT,

        maximumOffset:
            BOOK_REPOSITORY_LIMITS.MAXIMUM_OFFSET,

        newArrivalDays:
            BOOK_REPOSITORY_LIMITS.NEW_ARRIVAL_DAYS,

        bestsellerDefinition:
            'Books with at least one unit in eligible paid orders.',

        supportsTransactions: true,

        supportsSearch: true,

        supportsPagination: true,

        supportsRelatedBooks: true,

        supportsCategoryStatistics: true,

        supportsAvailabilityLookups: true,

        readOnly: true,
    };
}

// ==================================================
// CENTRAL REPOSITORY EXPORT
// ==================================================

export const booksRepository = Object.freeze({
    normalizeBookIdentifier,

    normalizeBookSlug,

    normalizeBookPagination,

    normalizeBookSort,

    normalizeBookFilters,

    buildBookFilterConditions,

    listPublishedBooks,

    countPublishedBooks,

    findPublishedBooks,

    findPublishedBookById,

    findPublishedBookBySlug,

    findPublishedBookByIsbn,

    publishedBookExists,

    findFeaturedBooks,

    findBestsellingBooks,

    findNewArrivalBooks,

    findAvailableBooks,

    listActiveBookCategories,

    findActiveBookCategoryById,

    findActiveBookCategoryBySlug,

    findBooksByCategorySlug,

    findRelatedBooks,

    findRelatedBooksBySlug,

    searchPublishedBooks,

    listBookAuthors,

    listBookFormats,

    listBookLanguages,

    findBookPriceRange,

    findBookFilterOptions,

    findBookCatalogueStatistics,

    findBookAvailability,

    findBooksAvailability,

    checkBookQuantityAvailability,

    getBooksRepositoryInformation,
});

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default booksRepository;
