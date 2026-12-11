import {
    queryOne,
    withTransaction,
} from '../../../config/database.js';

import { ApiError } from '../../../utils/api-error.js';

import {
    resolveBlogSlug,
    normalizeBlogCount,
    buildBlogPagination,
} from './blog.repository.js';

const CATEGORY_FIELDS = `
    c.id,
    c.name,
    c.slug,
    c.description,
    c.is_active AS isActive,
    c.created_at AS createdAt,

    (
        SELECT COUNT(*)

        FROM blog_articles AS a

        WHERE a.category_id = c.id
    ) AS articleCount,

    (
        SELECT COUNT(*)

        FROM blog_articles AS a

        WHERE a.category_id = c.id
          AND a.status = 'published'
    ) AS publishedArticleCount,

    (
        SELECT COUNT(*)

        FROM blog_articles AS a

        WHERE a.category_id = c.id
          AND a.status = 'published'
          AND a.published_at <= UTC_TIMESTAMP()
          AND c.is_active = 1
    ) AS visibleArticleCount
`;

const SORT_OPTIONS = Object.freeze({
    name_asc: 'c.name ASC, c.id ASC',
    name_desc: 'c.name DESC, c.id DESC',
    newest: 'c.created_at DESC, c.id DESC',
    oldest: 'c.created_at ASC, c.id ASC',
    article_count: 'articleCount DESC, c.id ASC',
});

function mapCategory(row) {
    if (!row) return null;

    return {
        id: String(row.id),
        name: row.name,
        slug: row.slug,
        description: row.description,
        isActive: Number(row.isActive) === 1,
        createdAt: row.createdAt,

        articleCount:
            normalizeBlogCount(row.articleCount),

        publishedArticleCount:
            normalizeBlogCount(row.publishedArticleCount),

        visibleArticleCount:
            normalizeBlogCount(row.visibleArticleCount),
    };
}

async function findCategory(database, categoryId) {
    const row = await database.queryOne(
        `
            SELECT ${CATEGORY_FIELDS}

            FROM blog_categories AS c

            WHERE c.id = ?

            LIMIT 1
        `,
        [categoryId],
    );

    return mapCategory(row);
}

async function lockCategory(transaction, categoryId) {
    const category = await transaction.queryOne(
        `
            SELECT id, is_active

            FROM blog_categories

            WHERE id = ?

            FOR UPDATE
        `,
        [categoryId],
    );

    if (!category) {
        throw ApiError.notFound(
            'Blog category not found.',
            'BLOG_CATEGORY_NOT_FOUND',
        );
    }

    return category;
}

export async function listAdminBlogCategories(input) {
    const clauses = [];
    const params = [];

    if (input.search) {
        clauses.push(`
            (
                LOCATE(?, c.name) > 0
                OR LOCATE(?, c.slug) > 0
                OR LOCATE(?, c.description) > 0
            )
        `);

        params.push(
            input.search,
            input.search,
            input.search,
        );
    }

    if (input.active !== undefined) {
        clauses.push('c.is_active = ?');
        params.push(input.active ? 1 : 0);
    }

    const where = clauses.length
        ? `WHERE ${clauses.join(' AND ')}`
        : '';

    const orderBy = SORT_OPTIONS[input.sort];

    if (!orderBy) {
        throw ApiError.badRequest(
            'Invalid category sorting.',
            'BLOG_CATEGORY_SORT_INVALID',
        );
    }

    return withTransaction(async (transaction) => {
        const total = await transaction.queryOne(
            `
                SELECT COUNT(*) AS total

                FROM blog_categories AS c

                ${where}
            `,
            params,
        );

        const rows = await transaction.queryMany(
            `
                SELECT ${CATEGORY_FIELDS}

                FROM blog_categories AS c

                ${where}

                ORDER BY ${orderBy}

                LIMIT ? OFFSET ?
            `,
            [
                ...params,
                input.limit,
                (input.page - 1) * input.limit,
            ],
        );

        return {
            items: rows.map(mapCategory),

            pagination: buildBlogPagination(
                normalizeBlogCount(total.total),
                input.page,
                input.limit,
            ),
        };
    }, {
        isolationLevel: 'REPEATABLE READ',
    });
}

export async function getAdminBlogCategory(categoryId) {
    const category = await findCategory(
        { queryOne },
        categoryId,
    );

    if (!category) {
        throw ApiError.notFound(
            'Blog category not found.',
            'BLOG_CATEGORY_NOT_FOUND',
        );
    }

    return category;
}

export async function createAdminBlogCategory(input) {
    return withTransaction(async (transaction) => {
        const slug = resolveBlogSlug(
            input.slug ?? input.name,
        );

        await transaction.execute(
            `
                INSERT INTO blog_categories (
                    name,
                    slug,
                    description,
                    is_active
                )

                VALUES (?, ?, ?, ?)
            `,
            [
                input.name,
                slug,
                input.description ?? null,
                input.isActive ? 1 : 0,
            ],
        );

        const identity = await transaction.queryOne(
            'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id',
        );

        return findCategory(
            transaction,
            String(identity.id),
        );
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}

export async function updateAdminBlogCategory(
    categoryId,
    input,
) {
    return withTransaction(async (transaction) => {
        await lockCategory(transaction, categoryId);

        const fields = {
            name: 'name',
            slug: 'slug',
            description: 'description',
        };

        const assignments = [];
        const params = [];

        for (const [key, column] of Object.entries(fields)) {
            if (input[key] === undefined) continue;

            assignments.push(`${column} = ?`);

            params.push(
                key === 'slug'
                    ? resolveBlogSlug(input[key])
                    : input[key],
            );
        }

        if (assignments.length) {
            await transaction.execute(
                `
                    UPDATE blog_categories

                    SET ${assignments.join(', ')}

                    WHERE id = ?
                `,
                [...params, categoryId],
            );
        }

        return findCategory(transaction, categoryId);
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}

export async function changeAdminBlogCategoryStatus(
    categoryId,
    isActive,
) {
    return withTransaction(async (transaction) => {
        await lockCategory(transaction, categoryId);

        await transaction.execute(
            `
                UPDATE blog_categories

                SET is_active = ?

                WHERE id = ?
            `,
            [isActive ? 1 : 0, categoryId],
        );

        return findCategory(transaction, categoryId);
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}

export async function deleteAdminBlogCategory(categoryId) {
    return withTransaction(async (transaction) => {
        await lockCategory(transaction, categoryId);

        const reference = await transaction.queryOne(
            `
                SELECT id

                FROM blog_articles

                WHERE category_id = ?

                LIMIT 1

                FOR UPDATE
            `,
            [categoryId],
        );

        if (reference) {
            throw ApiError.conflict(
                'Reassign articles before deleting this category.',
                'BLOG_CATEGORY_IN_USE',
            );
        }

        await transaction.execute(
            `
                DELETE FROM blog_categories

                WHERE id = ?
            `,
            [categoryId],
        );

        return {
            id: categoryId,
            deleted: true,
        };
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}
