import {
    queryOne,
    withTransaction,
} from '../../../config/database.js';

import {
    ApiError,
} from '../../../utils/api-error.js';

import {
    normalizeBookPagination,
} from '../books.repository.js';

const BOOK_COLUMNS = `
    CAST(b.id AS CHAR) AS id,
    CAST(b.category_id AS CHAR) AS categoryId,
    c.name AS categoryName,
    c.slug AS categorySlug,
    c.is_active AS categoryActive,
    b.title,
    b.slug,
    b.author,
    b.isbn,
    b.short_description AS shortDescription,
    b.description,
    CAST(b.price AS CHAR) AS price,
    CAST(b.compare_at_price AS CHAR) AS compareAtPrice,
    b.currency,
    b.stock_quantity AS stockQuantity,
    b.cover_image AS coverImage,
    b.images,
    b.publisher,
    DATE_FORMAT(
        b.publication_date,
        '%Y-%m-%d'
    ) AS publicationDate,
    b.page_count AS pageCount,
    b.language,
    b.format,
    b.is_featured AS isFeatured,
    b.status,
    b.created_at AS createdAt,
    b.updated_at AS updatedAt
`;

const BOOK_FROM = `
    FROM books b
    LEFT JOIN book_categories c
        ON c.id = b.category_id
`;

const WRITABLE_COLUMNS = Object.freeze({
    categoryId: 'category_id',
    title: 'title',
    slug: 'slug',
    author: 'author',
    isbn: 'isbn',
    shortDescription: 'short_description',
    description: 'description',
    price: 'price',
    compareAtPrice: 'compare_at_price',
    coverImage: 'cover_image',
    images: 'images',
    publisher: 'publisher',
    publicationDate: 'publication_date',
    pageCount: 'page_count',
    language: 'language',
    format: 'format',
    isFeatured: 'is_featured',
    status: 'status',
});

const SORT_OPTIONS = Object.freeze({
    newest: 'b.created_at DESC, b.id DESC',
    oldest: 'b.created_at ASC, b.id ASC',
    title_asc: 'b.title ASC, b.id ASC',
    title_desc: 'b.title DESC, b.id DESC',
    price_asc: 'b.price ASC, b.id ASC',
    price_desc: 'b.price DESC, b.id DESC',
    stock_asc: 'b.stock_quantity ASC, b.id ASC',
    stock_desc: 'b.stock_quantity DESC, b.id DESC',
});

function searchPattern(value) {
    return `%${value
        .replaceAll('!', '!!')
        .replaceAll('%', '!%')
        .replaceAll('_', '!_')}%`;
}

function normalizeBook(row) {
    if (!row) {
        return null;
    }

    let images = row.images;

    if (typeof images === 'string') {
        images = JSON.parse(images);
    }

    return {
        ...row,

        id: String(row.id),

        categoryId:
            row.categoryId === null
                ? null
                : String(row.categoryId),

        categoryActive:
            row.categoryActive === null
                ? null
                : Number(row.categoryActive) === 1,

        images: images ?? [],

        stockQuantity: Number(row.stockQuantity),

        pageCount:
            row.pageCount === null
                ? null
                : Number(row.pageCount),

        isFeatured:
            Number(row.isFeatured) === 1,

        inStock:
            Number(row.stockQuantity) > 0,
    };
}

function buildFilters(options) {
    const conditions = ['1 = 1'];
    const parameters = [];

    if (options.search) {
        const pattern = searchPattern(options.search);

        conditions.push(`
            (
                b.title LIKE ? ESCAPE '!'
                OR b.author LIKE ? ESCAPE '!'
                OR b.isbn LIKE ? ESCAPE '!'
                OR c.name LIKE ? ESCAPE '!'
            )
        `);

        parameters.push(
            pattern,
            pattern,
            pattern,
            pattern,
        );
    }

    if (options.categoryId !== undefined) {
        conditions.push('b.category_id = ?');
        parameters.push(options.categoryId);
    }

    if (options.status !== undefined) {
        conditions.push('b.status = ?');
        parameters.push(options.status);
    }

    if (options.featured !== undefined) {
        conditions.push('b.is_featured = ?');
        parameters.push(options.featured ? 1 : 0);
    }

    if (options.inStock !== undefined) {
        conditions.push(
            options.inStock
                ? 'b.stock_quantity > 0'
                : 'b.stock_quantity = 0',
        );
    }

    if (options.minPrice !== undefined) {
        conditions.push('b.price >= ?');
        parameters.push(options.minPrice);
    }

    if (options.maxPrice !== undefined) {
        conditions.push('b.price <= ?');
        parameters.push(options.maxPrice);
    }

    return {
        where: conditions.join(' AND '),
        parameters,
    };
}

function writeEntries(data) {
    return Object.entries(data).map(([key, value]) => {
        if (!Object.hasOwn(WRITABLE_COLUMNS, key)) {
            throw new Error(
                `Unsupported book field: ${key}`,
            );
        }

        return [
            WRITABLE_COLUMNS[key],

            key === 'images' && value !== null
                ? JSON.stringify(value)
                : typeof value === 'boolean'
                    ? Number(value)
                    : value,
        ];
    });
}

export async function listAdminBooks(options = {}) {
    const pagination = normalizeBookPagination(options);

    const { where, parameters } =
        buildFilters(options);

    const sort = options.sort ?? 'newest';

    if (!Object.hasOwn(SORT_OPTIONS, sort)) {
        throw ApiError.badRequest(
            'Invalid book sorting option.',
        );
    }

    return withTransaction(
        async (tx) => {
            const count = await tx.queryOne(
                `SELECT COUNT(*) AS total
                 ${BOOK_FROM}
                 WHERE ${where}`,
                parameters,
            );

            const total = Number(count.total);

            const rows = await tx.queryMany(
                `SELECT ${BOOK_COLUMNS}
                 ${BOOK_FROM}
                 WHERE ${where}
                 ORDER BY ${SORT_OPTIONS[sort]}
                 LIMIT ? OFFSET ?`,
                [
                    ...parameters,
                    pagination.limit,
                    pagination.offset,
                ],
            );

            const totalPages = Math.ceil(
                total / pagination.limit,
            );

            return {
                items: rows.map(normalizeBook),

                pagination: {
                    page: pagination.page,
                    limit: pagination.limit,
                    total,
                    totalPages,
                    hasNextPage:
                        pagination.page < totalPages,
                    hasPreviousPage:
                        pagination.page > 1,
                },
            };
        },
        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

export async function findAdminBook(
    id,
    tx = null,
) {
    const executor = tx ?? { queryOne };

    const row = await executor.queryOne(
        `SELECT ${BOOK_COLUMNS}
         ${BOOK_FROM}
         WHERE b.id = ?
         LIMIT 1`,
        [id],
    );

    return normalizeBook(row);
}

export async function lockAdminBook(tx, id) {
    return tx.queryOne(
        `SELECT
            CAST(id AS CHAR) AS id,
            CAST(category_id AS CHAR) AS categoryId,
            CAST(price AS CHAR) AS price,
            CAST(compare_at_price AS CHAR) AS compareAtPrice,
            status
         FROM books
         WHERE id = ?
         FOR UPDATE`,
        [id],
    );
}

export async function lockBookCategory(tx, id) {
    return tx.queryOne(
        `SELECT
            CAST(id AS CHAR) AS id,
            is_active AS isActive
         FROM book_categories
         WHERE id = ?
         FOR UPDATE`,
        [id],
    );
}

export async function insertAdminBook(tx, data) {
    const entries = writeEntries(data);

    const columns = entries.map(
        ([column]) => column,
    );

    const values = entries.map(
        ([, value]) => value,
    );

    await tx.execute(
        `INSERT INTO books (
            ${columns.join(', ')},
            currency,
            stock_quantity
         )
         VALUES (
            ${columns.map(() => '?').join(', ')},
            'KES',
            0
         )`,
        values,
    );

    const result = await tx.queryOne(
        'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id',
    );

    return findAdminBook(result.id, tx);
}

export async function updateAdminBook(
    tx,
    id,
    data,
) {
    const entries = writeEntries(data);

    if (entries.length === 0) {
        return findAdminBook(id, tx);
    }

    const assignments = entries.map(
        ([column]) => `${column} = ?`,
    );

    await tx.execute(
        `UPDATE books
         SET ${assignments.join(', ')}
         WHERE id = ?`,
        [
            ...entries.map(([, value]) => value),
            id,
        ],
    );

    return findAdminBook(id, tx);
}
