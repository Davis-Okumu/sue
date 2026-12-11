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

const CATEGORY_COLUMNS = `
    CAST(c.id AS CHAR) AS id,
    c.name,
    c.slug,
    c.description,
    c.image_url AS imageUrl,
    c.is_active AS isActive,
    c.sort_order AS sortOrder,
    c.created_at AS createdAt,

    (
        SELECT COUNT(*)
        FROM books b
        WHERE b.category_id = c.id
    ) AS bookCount,

    (
        SELECT COUNT(*)
        FROM books b
        WHERE b.category_id = c.id
          AND b.status = 'published'
    ) AS publishedBookCount
`;

const WRITABLE_COLUMNS = Object.freeze({
    name: 'name',
    slug: 'slug',
    description: 'description',
    imageUrl: 'image_url',
    isActive: 'is_active',
    sortOrder: 'sort_order',
});

const SORT_OPTIONS = Object.freeze({
    display_order:
        'c.sort_order ASC, c.name ASC, c.id ASC',

    name_asc:
        'c.name ASC, c.id ASC',

    name_desc:
        'c.name DESC, c.id DESC',

    newest:
        'c.created_at DESC, c.id DESC',

    oldest:
        'c.created_at ASC, c.id ASC',
});

function normalizeCategory(row) {
    if (!row) {
        return null;
    }

    return {
        ...row,

        id: String(row.id),

        isActive:
            Number(row.isActive) === 1,

        sortOrder:
            Number(row.sortOrder),

        bookCount:
            Number(row.bookCount),

        publishedBookCount:
            Number(row.publishedBookCount),
    };
}

function writeEntries(data) {
    return Object.entries(data).map(([key, value]) => {
        if (!Object.hasOwn(WRITABLE_COLUMNS, key)) {
            throw new Error(
                `Unsupported category field: ${key}`,
            );
        }

        return [
            WRITABLE_COLUMNS[key],

            typeof value === 'boolean'
                ? Number(value)
                : value,
        ];
    });
}

export async function listAdminCategories(
    options = {},
) {
    const pagination =
        normalizeBookPagination(options);

    const conditions = ['1 = 1'];
    const parameters = [];

    if (options.search) {
        const pattern = `%${options.search
            .replaceAll('!', '!!')
            .replaceAll('%', '!%')
            .replaceAll('_', '!_')}%`;

        conditions.push(`
            (
                c.name LIKE ? ESCAPE '!'
                OR c.slug LIKE ? ESCAPE '!'
            )
        `);

        parameters.push(pattern, pattern);
    }

    if (options.isActive !== undefined) {
        conditions.push('c.is_active = ?');

        parameters.push(
            options.isActive ? 1 : 0,
        );
    }

    const where = conditions.join(' AND ');

    const sort = options.sort ?? 'display_order';

    if (!Object.hasOwn(SORT_OPTIONS, sort)) {
        throw ApiError.badRequest(
            'Invalid category sorting option.',
        );
    }

    return withTransaction(
        async (tx) => {
            const count = await tx.queryOne(
                `SELECT COUNT(*) AS total
                 FROM book_categories c
                 WHERE ${where}`,
                parameters,
            );

            const rows = await tx.queryMany(
                `SELECT ${CATEGORY_COLUMNS}
                 FROM book_categories c
                 WHERE ${where}
                 ORDER BY ${SORT_OPTIONS[sort]}
                 LIMIT ? OFFSET ?`,
                [
                    ...parameters,
                    pagination.limit,
                    pagination.offset,
                ],
            );

            const total = Number(count.total);

            const totalPages = Math.ceil(
                total / pagination.limit,
            );

            return {
                items: rows.map(normalizeCategory),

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

export async function findAdminCategory(
    id,
    tx = null,
) {
    const executor = tx ?? { queryOne };

    const row = await executor.queryOne(
        `SELECT ${CATEGORY_COLUMNS}
         FROM book_categories c
         WHERE c.id = ?
         LIMIT 1`,
        [id],
    );

    return normalizeCategory(row);
}

export async function lockAdminCategory(
    tx,
    id,
) {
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

export async function insertAdminCategory(
    tx,
    data,
) {
    const entries = writeEntries(data);

    const columns = entries.map(
        ([column]) => column,
    );

    await tx.execute(
        `INSERT INTO book_categories (
            ${columns.join(', ')}
         )
         VALUES (
            ${columns.map(() => '?').join(', ')}
         )`,
        entries.map(([, value]) => value),
    );

    const result = await tx.queryOne(
        'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id',
    );

    return findAdminCategory(result.id, tx);
}

export async function updateAdminCategory(
    tx,
    id,
    data,
) {
    const entries = writeEntries(data);

    if (entries.length === 0) {
        return findAdminCategory(id, tx);
    }

    const assignments = entries.map(
        ([column]) => `${column} = ?`,
    );

    await tx.execute(
        `UPDATE book_categories
         SET ${assignments.join(', ')}
         WHERE id = ?`,
        [
            ...entries.map(([, value]) => value),
            id,
        ],
    );

    return findAdminCategory(id, tx);
}

export async function findCategoryBookReference(
    tx,
    id,
) {
    return tx.queryOne(
        `SELECT CAST(id AS CHAR) AS id
         FROM books
         WHERE category_id = ?
         LIMIT 1
         FOR UPDATE`,
        [id],
    );
}

export async function deleteAdminCategory(
    tx,
    id,
) {
    await tx.execute(
        'DELETE FROM book_categories WHERE id = ?',
        [id],
    );
}
