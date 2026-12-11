import {
    queryOne,
    queryMany,
    withTransaction,
} from '../../../config/database.js';

import { ApiError } from '../../../utils/api-error.js';

import {
    generateSlug,
    isValidSlug,
} from '../../../utils/slug.js';

const SORT_OPTIONS = Object.freeze({
    newest: 'a.created_at DESC, a.id DESC',
    oldest: 'a.created_at ASC, a.id ASC',
    title_asc: 'a.title ASC, a.id ASC',
    title_desc: 'a.title DESC, a.id DESC',
    recently_updated: 'a.updated_at DESC, a.id DESC',
});

const ARTICLE_FIELDS = `
    a.id,
    a.category_id AS categoryId,
    a.title,
    a.slug,
    a.author,
    a.excerpt,
    a.image_url AS imageUrl,
    a.tags,
    a.reading_time_minutes AS readingTimeMinutes,
    a.is_featured AS isFeatured,
    a.status,
    a.published_at AS publishedAt,
    a.created_at AS createdAt,
    a.updated_at AS updatedAt,

    c.name AS categoryName,
    c.slug AS categorySlug,
    c.is_active AS categoryActive,

    (
        a.status = 'published'
        AND a.published_at IS NOT NULL
        AND a.published_at <= UTC_TIMESTAMP()
        AND (
            a.category_id IS NULL
            OR c.is_active = 1
        )
    ) AS isPubliclyVisible
`;

const ARTICLE_JOINS = `
    FROM blog_articles AS a

    LEFT JOIN blog_categories AS c
        ON c.id = a.category_id
`;

export function normalizeBlogCount(value) {
    const result = Number(value ?? 0);

    if (!Number.isSafeInteger(result) || result < 0) {
        throw new ApiError(
            500,
            'Invalid blog record count.',
            { code: 'BLOG_COUNT_INVALID' },
        );
    }

    return result;
}

export function buildBlogPagination(total, page, limit) {
    return {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1,
    };
}

export function resolveBlogSlug(value) {
    const slug = generateSlug(value);

    if (!isValidSlug(slug)) {
        throw ApiError.badRequest(
            'Provide a valid URL slug.',
            'BLOG_SLUG_INVALID',
        );
    }

    return slug;
}

function parseTags(value) {
    if (value === null || value === undefined) {
        return [];
    }

    try {
        const tags = typeof value === 'string'
            ? JSON.parse(value)
            : value;

        return Array.isArray(tags)
            ? tags.filter((tag) => typeof tag === 'string')
            : [];
    } catch {
        return [];
    }
}

function serializeTags(tags) {
    return JSON.stringify(
        [...new Set(tags ?? [])],
    );
}

function estimateReadingTime(content) {
    const words = content.trim()
        .split(/\s+/u)
        .filter(Boolean)
        .length;

    return words
        ? Math.max(1, Math.ceil(words / 200))
        : null;
}

function mapArticle(row) {
    if (!row) return null;

    const article = {
        id: String(row.id),
        categoryId: row.categoryId === null
            ? null
            : String(row.categoryId),

        title: row.title,
        slug: row.slug,
        author: row.author,
        excerpt: row.excerpt,
        imageUrl: row.imageUrl,
        tags: parseTags(row.tags),

        readingTimeMinutes:
            row.readingTimeMinutes === null
                ? null
                : Number(row.readingTimeMinutes),

        isFeatured: Number(row.isFeatured) === 1,
        isPubliclyVisible:
            Number(row.isPubliclyVisible) === 1,

        status: row.status,
        publishedAt: row.publishedAt,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,

        category: row.categoryId === null
            ? null
            : {
                id: String(row.categoryId),
                name: row.categoryName,
                slug: row.categorySlug,
                isActive:
                    Number(row.categoryActive) === 1,
            },
    };

    if (Object.hasOwn(row, 'content')) {
        article.content = row.content;
    }

    return article;
}

async function findArticle(database, articleId) {
    const row = await database.queryOne(
        `
            SELECT
                ${ARTICLE_FIELDS},
                a.content

            ${ARTICLE_JOINS}

            WHERE a.id = ?

            LIMIT 1
        `,
        [articleId],
    );

    return mapArticle(row);
}

async function lockArticle(transaction, articleId) {
    const row = await transaction.queryOne(
        `
            SELECT
                id,
                category_id,
                title,
                author,
                content,
                status,
                published_at,
                is_featured

            FROM blog_articles

            WHERE id = ?

            FOR UPDATE
        `,
        [articleId],
    );

    if (!row) {
        throw ApiError.notFound(
            'Blog article not found.',
            'BLOG_ARTICLE_NOT_FOUND',
        );
    }

    return row;
}

async function assertCategory(
    transaction,
    categoryId,
    requireActive = false,
) {
    if (categoryId === null || categoryId === undefined) {
        return;
    }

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

    if (
        requireActive &&
        Number(category.is_active) !== 1
    ) {
        throw ApiError.conflict(
            'Select an active blog category.',
            'BLOG_CATEGORY_INACTIVE',
        );
    }
}

function assertPublishable(article) {
    if (
        !String(article.title ?? '').trim() ||
        !String(article.author ?? '').trim() ||
        !String(article.content ?? '').trim()
    ) {
        throw ApiError.conflict(
            'Article title, author and content are required.',
            'BLOG_ARTICLE_INCOMPLETE',
        );
    }

    if (/[<>]/.test(article.content)) {
        throw ApiError.conflict(
            'Article content must be converted to plain text.',
            'BLOG_ARTICLE_CONTENT_INVALID',
        );
    }
}

function buildFilters(input) {
    const clauses = [];
    const params = [];

    if (input.status) {
        clauses.push('a.status = ?');
        params.push(input.status);
    }

    if (input.categoryId) {
        clauses.push('a.category_id = ?');
        params.push(input.categoryId);
    }

    if (input.featured !== undefined) {
        clauses.push('a.is_featured = ?');
        params.push(input.featured ? 1 : 0);
    }

    if (input.search) {
        clauses.push(`
            (
                LOCATE(?, a.title) > 0
                OR LOCATE(?, a.author) > 0
                OR LOCATE(?, a.slug) > 0
                OR LOCATE(?, a.excerpt) > 0
            )
        `);

        params.push(
            input.search,
            input.search,
            input.search,
            input.search,
        );
    }

    return {
        where: clauses.length
            ? `WHERE ${clauses.join(' AND ')}`
            : '',
        params,
    };
}

export async function getAdminBlogOverview() {
    return withTransaction(async (transaction) => {
        const articles = await transaction.queryOne(`
            SELECT
                COUNT(*) AS total,

                COUNT(CASE WHEN a.status = 'draft'
                    THEN 1 END) AS draft,

                COUNT(CASE WHEN a.status = 'published'
                    THEN 1 END) AS published,

                COUNT(CASE WHEN a.status = 'archived'
                    THEN 1 END) AS archived,

                COUNT(CASE WHEN a.is_featured = 1
                    THEN 1 END) AS featured,

                COUNT(CASE WHEN
                    a.status = 'published'
                    AND a.published_at > UTC_TIMESTAMP()
                    THEN 1 END) AS scheduled,

                COUNT(CASE WHEN
                    a.status = 'published'
                    AND a.published_at <= UTC_TIMESTAMP()
                    AND (
                        a.category_id IS NULL
                        OR c.is_active = 1
                    )
                    THEN 1 END) AS publiclyVisible

            ${ARTICLE_JOINS}
        `);

        const categories = await transaction.queryOne(`
            SELECT
                COUNT(*) AS total,

                COUNT(CASE WHEN is_active = 1
                    THEN 1 END) AS active,

                COUNT(CASE WHEN is_active = 0
                    THEN 1 END) AS inactive

            FROM blog_categories
        `);

        return {
            articles: Object.fromEntries(
                Object.entries(articles).map(
                    ([key, value]) => [
                        key,
                        normalizeBlogCount(value),
                    ],
                ),
            ),

            categories: Object.fromEntries(
                Object.entries(categories).map(
                    ([key, value]) => [
                        key,
                        normalizeBlogCount(value),
                    ],
                ),
            ),
        };
    }, {
        isolationLevel: 'REPEATABLE READ',
    });
}

export async function listAdminBlogArticles(input) {
    const { where, params } = buildFilters(input);
    const orderBy = SORT_OPTIONS[input.sort];

    if (!orderBy) {
        throw ApiError.badRequest(
            'Invalid article sorting.',
            'BLOG_SORT_INVALID',
        );
    }

    return withTransaction(async (transaction) => {
        const total = await transaction.queryOne(
            `
                SELECT COUNT(*) AS total

                ${ARTICLE_JOINS}
                ${where}
            `,
            params,
        );

        const rows = await transaction.queryMany(
            `
                SELECT ${ARTICLE_FIELDS}

                ${ARTICLE_JOINS}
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
            items: rows.map(mapArticle),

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

export async function getAdminBlogArticle(articleId) {
    const article = await findArticle(
        { queryOne },
        articleId,
    );

    if (!article) {
        throw ApiError.notFound(
            'Blog article not found.',
            'BLOG_ARTICLE_NOT_FOUND',
        );
    }

    return article;
}

export async function createAdminBlogArticle(input) {
    return withTransaction(async (transaction) => {
        const categoryId = input.categoryId ?? null;

        await assertCategory(
            transaction,
            categoryId,
        );

        const slug = resolveBlogSlug(
            input.slug ?? input.title,
        );

        await transaction.execute(
            `
                INSERT INTO blog_articles (
                    category_id,
                    title,
                    slug,
                    author,
                    excerpt,
                    content,
                    image_url,
                    tags,
                    reading_time_minutes,
                    is_featured,
                    status,
                    published_at
                )

                VALUES (
                    ?, ?, ?, ?, ?, ?, ?, ?, ?,
                    0, 'draft', NULL
                )
            `,
            [
                categoryId,
                input.title,
                slug,
                input.author,
                input.excerpt ?? null,
                input.content,
                input.imageUrl ?? null,
                serializeTags(input.tags),

                input.readingTimeMinutes ??
                    estimateReadingTime(input.content),
            ],
        );

        const identity = await transaction.queryOne(
            'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id',
        );

        return findArticle(
            transaction,
            String(identity.id),
        );
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}

export async function updateAdminBlogArticle(
    articleId,
    input,
) {
    return withTransaction(async (transaction) => {
        const current = await lockArticle(
            transaction,
            articleId,
        );

        if (current.status === 'archived') {
            throw ApiError.conflict(
                'Restore the article to draft before editing.',
                'BLOG_ARTICLE_ARCHIVED',
            );
        }

        const categoryId =
            input.categoryId !== undefined
                ? input.categoryId
                : current.category_id;

        await assertCategory(
            transaction,
            categoryId,
            current.status === 'published',
        );

        if (current.status === 'published') {
            assertPublishable({
                title: input.title ?? current.title,
                author: input.author ?? current.author,
                content: input.content ?? current.content,
            });
        }

        const fields = {
            categoryId: 'category_id',
            title: 'title',
            slug: 'slug',
            author: 'author',
            excerpt: 'excerpt',
            content: 'content',
            imageUrl: 'image_url',
            tags: 'tags',
            readingTimeMinutes: 'reading_time_minutes',
        };

        const updates = { ...input };

        if (
            updates.content !== undefined &&
            updates.readingTimeMinutes === undefined
        ) {
            updates.readingTimeMinutes =
                estimateReadingTime(updates.content);
        }

        const assignments = [];
        const params = [];

        for (const [key, column] of Object.entries(fields)) {
            if (updates[key] === undefined) continue;

            let value = updates[key];

            if (key === 'tags') {
                value = serializeTags(value);
            }

            if (key === 'slug') {
                value = resolveBlogSlug(value);
            }

            assignments.push(`${column} = ?`);
            params.push(value);
        }

        if (assignments.length) {
            await transaction.execute(
                `
                    UPDATE blog_articles

                    SET
                        ${assignments.join(', ')},
                        updated_at = UTC_TIMESTAMP()

                    WHERE id = ?
                `,
                [...params, articleId],
            );
        }

        return findArticle(transaction, articleId);
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}

export async function changeAdminBlogArticleStatus(
    articleId,
    input,
) {
    return withTransaction(async (transaction) => {
        const current = await lockArticle(
            transaction,
            articleId,
        );

        if (
            current.status === 'archived' &&
            input.status === 'published'
        ) {
            throw ApiError.conflict(
                'Restore the article to draft before publishing.',
                'BLOG_ARTICLE_TRANSITION_INVALID',
            );
        }

        if (input.status === 'published') {
            assertPublishable(current);

            await assertCategory(
                transaction,
                current.category_id,
                true,
            );

            const publicationDate = input.publishedAt
                ? new Date(input.publishedAt)
                    .toISOString()
                    .slice(0, 19)
                    .replace('T', ' ')
                : null;

            await transaction.execute(
                `
                    UPDATE blog_articles

                    SET
                        status = 'published',

                        published_at = COALESCE(
                            ?,
                            published_at,
                            UTC_TIMESTAMP()
                        ),

                        updated_at = UTC_TIMESTAMP()

                    WHERE id = ?
                `,
                [publicationDate, articleId],
            );
        } else {
            await transaction.execute(
                `
                    UPDATE blog_articles

                    SET
                        status = ?,
                        published_at = NULL,
                        is_featured = 0,
                        updated_at = UTC_TIMESTAMP()

                    WHERE id = ?
                `,
                [input.status, articleId],
            );
        }

        return findArticle(transaction, articleId);
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}

export async function changeAdminBlogArticleFeatured(
    articleId,
    isFeatured,
) {
    return withTransaction(async (transaction) => {
        const current = await lockArticle(
            transaction,
            articleId,
        );

        if (isFeatured) {
            if (current.status !== 'published') {
                throw ApiError.conflict(
                    'Only published articles can be featured.',
                    'BLOG_ARTICLE_NOT_PUBLISHED',
                );
            }

            await assertCategory(
                transaction,
                current.category_id,
                true,
            );
        }

        await transaction.execute(
            `
                UPDATE blog_articles

                SET
                    is_featured = ?,
                    updated_at = UTC_TIMESTAMP()

                WHERE id = ?
            `,
            [isFeatured ? 1 : 0, articleId],
        );

        return findArticle(transaction, articleId);
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}
