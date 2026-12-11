import {
    queryOne,
    withTransaction,
} from '../../../config/database.js';

import { ApiError } from '../../../utils/api-error.js';

const definitions = Object.freeze({
    messages: {
        table: 'contact_messages',

        fields: [
            'id',
            'customer_id',
            'name',
            'email',
            'phone',
            'category',
            'subject',
            'message',
            'status',
            'privacy_accepted_at',
            'privacy_policy_version',
            'created_at',
            'updated_at',
        ],

        search: [
            'name',
            'email',
            'subject',
        ],

        filters: {
            status: 'status',
            category: 'category',
            customerId: 'customer_id',
        },

        writable: {},
    },

    faqs: {
        table: 'faqs',

        fields: [
            'id',
            'category',
            'question',
            'answer',
            'sort_order',
            'is_published',
            'created_at',
            'updated_at',
        ],

        search: [
            'category',
            'question',
            'answer',
        ],

        filters: {
            category: 'category',
            isPublished: 'is_published',
        },

        writable: {
            category: 'category',
            question: 'question',
            answer: 'answer',
            sortOrder: 'sort_order',
            isPublished: 'is_published',
        },
    },

    categories: {
        table: 'support_categories',

        fields: [
            'id',
            'slug',
            'title',
            'description',
            'icon',
            'is_active',
            'is_featured',
            'sort_order',
            'created_at',
            'updated_at',
        ],

        search: [
            'title',
            'slug',
            'description',
        ],

        filters: {
            isActive: 'is_active',
            isFeatured: 'is_featured',
        },

        writable: {
            slug: 'slug',
            title: 'title',
            description: 'description',
            icon: 'icon',
            isActive: 'is_active',
            isFeatured: 'is_featured',
            sortOrder: 'sort_order',
        },
    },

    articles: {
        table: 'support_articles',

        fields: [
            'id',
            'category_id',
            'slug',
            'title',
            'question',
            'excerpt',
            'answer',
            'paragraphs',
            'keywords',
            'tags',
            'action',
            'is_featured',
            'is_popular',
            'sort_order',
            'view_count',
            'status',
            'published_at',
            'created_at',
            'updated_at',
        ],

        search: [
            'title',
            'slug',
            'question',
            'excerpt',
        ],

        filters: {
            categoryId: 'category_id',
            status: 'status',
            isFeatured: 'is_featured',
            isPopular: 'is_popular',
        },

        writable: {
            categoryId: 'category_id',
            slug: 'slug',
            title: 'title',
            question: 'question',
            excerpt: 'excerpt',
            answer: 'answer',
            paragraphs: 'paragraphs',
            keywords: 'keywords',
            tags: 'tags',
            action: 'action',
            isFeatured: 'is_featured',
            isPopular: 'is_popular',
            sortOrder: 'sort_order',
            status: 'status',
        },
    },
});

const jsonFields = new Set([
    'paragraphs',
    'keywords',
    'tags',
    'action',
]);

const booleanFields = new Set([
    'is_active',
    'is_featured',
    'is_popular',
    'is_published',
]);

const stringNumberFields = new Set([
    'id',
    'customer_id',
    'category_id',
    'view_count',
]);

function definition(resource) {
    if (!Object.hasOwn(definitions, resource)) {
        throw new ApiError(
            500,
            'Unsupported support resource.',
            { code: 'ADMIN_SUPPORT_RESOURCE_INVALID' },
        );
    }

    return definitions[resource];
}

function camelCase(value) {
    return value.replace(
        /_([a-z])/g,
        (_, character) => character.toUpperCase(),
    );
}

function mapRow(row) {
    if (!row) {
        return null;
    }

    const result = {};

    for (const [key, value] of Object.entries(row)) {
        let mapped = value;

        if (value !== null) {
            if (jsonFields.has(key)) {
                mapped = typeof value === 'string'
                    ? JSON.parse(value)
                    : value;
            } else if (booleanFields.has(key)) {
                mapped = Number(value) === 1;
            } else if (stringNumberFields.has(key)) {
                mapped = String(value);
            }
        }

        result[camelCase(key)] = mapped;
    }

    return result;
}

function databaseValue(column, value) {
    if (value === null) {
        return null;
    }

    if (jsonFields.has(column)) {
        return JSON.stringify(value);
    }

    if (booleanFields.has(column)) {
        return value ? 1 : 0;
    }

    return value;
}

function writableEntries(resource, data) {
    const config = definition(resource);

    return Object.entries(data).map(([key, value]) => {
        if (!Object.hasOwn(config.writable, key)) {
            throw new ApiError(
                422,
                'Unsupported support update field.',
                { code: 'ADMIN_SUPPORT_FIELD_INVALID' },
            );
        }

        const column = config.writable[key];

        return [
            column,
            databaseValue(column, value),
        ];
    });
}

function notFound() {
    return new ApiError(
        404,
        'Support record not found.',
        { code: 'ADMIN_SUPPORT_NOT_FOUND' },
    );
}

function conflict(message, code) {
    return new ApiError(409, message, { code });
}

function escapeLike(value) {
    return value.replace(
        /[!%_]/g,
        (character) => `!${character}`,
    );
}

async function readRecord(
    tx,
    resource,
    id,
    lock = false,
) {
    const config = definition(resource);

    const row = await tx.queryOne(`
        SELECT ${config.fields.join(', ')}
        FROM ${config.table}
        WHERE id = ?
        ${lock ? 'FOR UPDATE' : ''}
    `, [id]);

    if (!row) {
        throw notFound();
    }

    return mapRow(row);
}

export async function getOverview() {
    return withTransaction(async (tx) => {
        const messages = await tx.queryOne(`
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(status = 'new'), 0) AS new,
                COALESCE(SUM(status = 'read'), 0) AS read_count,
                COALESCE(SUM(status = 'resolved'), 0) AS resolved
            FROM contact_messages
        `);

        const faqs = await tx.queryOne(`
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(is_published = 1), 0) AS published
            FROM faqs
        `);

        const categories = await tx.queryOne(`
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(is_active = 1), 0) AS active,
                COALESCE(SUM(
                    is_active = 1 AND is_featured = 1
                ), 0) AS featured
            FROM support_categories
        `);

        const articles = await tx.queryOne(`
            SELECT
                COUNT(*) AS total,

                COALESCE(SUM(
                    a.status = 'draft'
                ), 0) AS drafts,

                COALESCE(SUM(
                    a.status = 'published'
                ), 0) AS published,

                COALESCE(SUM(
                    a.status = 'archived'
                ), 0) AS archived,

                COALESCE(SUM(
                    a.status = 'published'
                    AND a.published_at <= UTC_TIMESTAMP()
                    AND c.is_active = 1
                ), 0) AS publicly_visible,

                COALESCE(SUM(a.view_count), 0) AS total_views

            FROM support_articles a

            INNER JOIN support_categories c
                ON c.id = a.category_id
        `);

        return {
            messages: {
                total: Number(messages.total),
                new: Number(messages.new),
                read: Number(messages.read_count),
                resolved: Number(messages.resolved),
            },

            faqs: {
                total: Number(faqs.total),
                published: Number(faqs.published),

                unpublished:
                    Number(faqs.total)
                    - Number(faqs.published),
            },

            categories: {
                total: Number(categories.total),
                active: Number(categories.active),
                featured: Number(categories.featured),
            },

            articles: {
                total: Number(articles.total),
                drafts: Number(articles.drafts),
                published: Number(articles.published),
                archived: Number(articles.archived),

                publiclyVisible:
                    Number(articles.publicly_visible),

                totalViews: String(articles.total_views),
            },
        };
    }, {
        isolationLevel: 'REPEATABLE READ',
    });
}

export async function listRecords(resource, query) {
    const config = definition(resource);

    const conditions = [];
    const parameters = [];

    if (query.search) {
        const search = `%${escapeLike(query.search)}%`;

        conditions.push(
            '(' + config.search.map(
                (column) => `${column} LIKE ? ESCAPE '!'`,
            ).join(' OR ') + ')',
        );

        for (const column of config.search) {
            parameters.push(search);
        }
    }

    for (const [key, column] of Object.entries(
        config.filters,
    )) {
        if (query[key] !== undefined) {
            conditions.push(`${column} = ?`);

            parameters.push(
                databaseValue(column, query[key]),
            );
        }
    }

    const where = conditions.length
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

    const direction = query.sort === 'oldest'
        ? 'ASC'
        : 'DESC';

    const fields = config.fields.filter((field) => {
        if (resource === 'messages') {
            return ![
                'message',
                'phone',
                'privacy_accepted_at',
                'privacy_policy_version',
            ].includes(field);
        }

        if (resource === 'articles') {
            return ![
                'answer',
                'paragraphs',
                'keywords',
                'tags',
                'action',
            ].includes(field);
        }

        return true;
    });

    return withTransaction(async (tx) => {
        const count = await tx.queryOne(`
            SELECT COUNT(*) AS total
            FROM ${config.table}
            ${where}
        `, parameters);

        const rows = await tx.queryMany(`
            SELECT ${fields.join(', ')}
            FROM ${config.table}
            ${where}
            ORDER BY created_at ${direction}, id ${direction}
            LIMIT ? OFFSET ?
        `, [
            ...parameters,
            query.limit,
            (query.page - 1) * query.limit,
        ]);

        const total = Number(count.total);

        return {
            items: rows.map(mapRow),

            pagination: {
                page: query.page,
                limit: query.limit,
                total,
                totalPages: Math.ceil(total / query.limit),
            },
        };
    }, {
        isolationLevel: 'REPEATABLE READ',
    });
}

export async function getRecord(resource, id) {
    const config = definition(resource);

    const row = await queryOne(`
        SELECT ${config.fields.join(', ')}
        FROM ${config.table}
        WHERE id = ?
    `, [id]);

    if (!row) {
        throw notFound();
    }

    return mapRow(row);
}

async function lockCategory(tx, categoryId) {
    return readRecord(
        tx,
        'categories',
        categoryId,
        true,
    );
}

function assertCategoryState(data) {
    if (data.isFeatured && !data.isActive) {
        throw conflict(
            'Only active categories can be featured.',
            'ADMIN_SUPPORT_CATEGORY_INACTIVE',
        );
    }
}

function assertArticleState(data, category) {
    if (data.status === 'published') {
        if (!category.isActive) {
            throw conflict(
                'Activate the parent category before publishing.',
                'ADMIN_SUPPORT_CATEGORY_INACTIVE',
            );
        }

        const hasAnswer = (
            typeof data.answer === 'string'
            && data.answer.trim().length > 0
        );

        const hasParagraphs = (
            Array.isArray(data.paragraphs)
            && data.paragraphs.some(
                (paragraph) => (
                    typeof paragraph === 'string'
                    && paragraph.trim().length > 0
                ),
            )
        );

        if (!hasAnswer && !hasParagraphs) {
            throw conflict(
                'Published articles require an answer or paragraphs.',
                'ADMIN_SUPPORT_ARTICLE_CONTENT_REQUIRED',
            );
        }
    }

    if (
        data.status !== 'published'
        && (data.isFeatured || data.isPopular)
    ) {
        throw conflict(
            'Only published articles can be featured or popular.',
            'ADMIN_SUPPORT_ARTICLE_NOT_PUBLISHED',
        );
    }
}

export async function createRecord(resource, data) {
    if (resource === 'messages') {
        throw conflict(
            'Customer messages cannot be created by administrators.',
            'ADMIN_SUPPORT_OPERATION_FORBIDDEN',
        );
    }

    const config = definition(resource);

    return withTransaction(async (tx) => {
        if (resource === 'categories') {
            assertCategoryState(data);
        }

        if (resource === 'articles') {
            const category = await lockCategory(
                tx,
                data.categoryId,
            );

            assertArticleState(data, category);
        }

        const entries = writableEntries(
            resource,
            data,
        );

        const columns = entries.map(
            ([column]) => column,
        );

        const values = entries.map(
            ([, value]) => value,
        );

        const placeholders = entries.map(() => '?');

        if (
            resource === 'articles'
            && data.status === 'published'
        ) {
            columns.push('published_at');
            placeholders.push('UTC_TIMESTAMP()');
        }

        await tx.execute(`
            INSERT INTO ${config.table}
                (${columns.join(', ')})
            VALUES (${placeholders.join(', ')})
        `, values);

        const inserted = await tx.queryOne(`
            SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id
        `);

        return readRecord(
            tx,
            resource,
            inserted.id,
        );
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}

export async function updateRecord(
    resource,
    id,
    changes,
) {
    if (resource === 'messages') {
        throw conflict(
            'Original customer messages cannot be edited.',
            'ADMIN_SUPPORT_MESSAGE_PROTECTED',
        );
    }

    const config = definition(resource);

    return withTransaction(async (tx) => {
        let current;
        let category;

        if (resource === 'articles') {
            const observed = await readRecord(
                tx,
                resource,
                id,
            );

            const categoryIds = [
                observed.categoryId,
                changes.categoryId ?? observed.categoryId,
            ];

            const uniqueIds = [
                ...new Set(categoryIds),
            ].sort((left, right) => (
                BigInt(left) < BigInt(right) ? -1
                    : BigInt(left) > BigInt(right) ? 1
                        : 0
            ));

            const lockedCategories = new Map();

            for (const categoryId of uniqueIds) {
                lockedCategories.set(
                    categoryId,
                    await lockCategory(tx, categoryId),
                );
            }

            current = await readRecord(
                tx,
                resource,
                id,
                true,
            );

            if (
                current.categoryId !== observed.categoryId
            ) {
                throw conflict(
                    'Article category changed. Reload and retry.',
                    'ADMIN_SUPPORT_CONCURRENT_UPDATE',
                );
            }

            category = lockedCategories.get(
                changes.categoryId ?? current.categoryId,
            );
        } else {
            current = await readRecord(
                tx,
                resource,
                id,
                true,
            );
        }

        const updates = { ...changes };

        if (
            resource === 'categories'
            && updates.isActive === false
        ) {
            updates.isFeatured = false;
        }

        if (
            resource === 'articles'
            && updates.status !== undefined
            && updates.status !== 'published'
        ) {
            updates.isFeatured = false;
            updates.isPopular = false;
        }

        const proposed = {
            ...current,
            ...updates,
        };

        if (resource === 'categories') {
            assertCategoryState(proposed);
        }

        if (resource === 'articles') {
            assertArticleState(proposed, category);
        }

        const entries = writableEntries(
            resource,
            updates,
        );

        const assignments = entries.map(
            ([column]) => `${column} = ?`,
        );

        const parameters = entries.map(
            ([, value]) => value,
        );

        if (resource === 'articles') {
            if (
                proposed.status === 'published'
                && current.status !== 'published'
            ) {
                assignments.push(
                    'published_at = UTC_TIMESTAMP()',
                );
            }

            if (proposed.status === 'draft') {
                assignments.push(
                    'published_at = NULL',
                );
            }
        }

        await tx.execute(`
            UPDATE ${config.table}
            SET ${assignments.join(', ')}
            WHERE id = ?
        `, [
            ...parameters,
            id,
        ]);

        return readRecord(tx, resource, id);
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}

export async function updateMessageStatus(
    id,
    { status, expectedStatus },
) {
    return withTransaction(async (tx) => {
        const current = await readRecord(
            tx,
            'messages',
            id,
            true,
        );

        if (current.status !== expectedStatus) {
            throw conflict(
                'Message status changed. Reload and retry.',
                'ADMIN_SUPPORT_CONCURRENT_UPDATE',
            );
        }

        if (current.status === status) {
            return current;
        }

        const transitions = {
            new: ['read', 'resolved'],
            read: ['new', 'resolved'],
            resolved: ['read'],
        };

        if (!transitions[current.status]?.includes(status)) {
            throw conflict(
                'Invalid message status transition.',
                'ADMIN_SUPPORT_MESSAGE_TRANSITION_INVALID',
            );
        }

        await tx.execute(`
            UPDATE contact_messages
            SET status = ?
            WHERE id = ?
        `, [
            status,
            id,
        ]);

        return readRecord(
            tx,
            'messages',
            id,
        );
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}

export async function deleteRecord(resource, id) {
    if (resource === 'messages') {
        throw conflict(
            'Customer message deletion is not supported.',
            'ADMIN_SUPPORT_MESSAGE_PROTECTED',
        );
    }

    const config = definition(resource);

    return withTransaction(async (tx) => {
        const current = await readRecord(
            tx,
            resource,
            id,
            true,
        );

        if (
            resource === 'faqs'
            && current.isPublished
        ) {
            throw conflict(
                'Unpublish the FAQ before deleting it.',
                'ADMIN_SUPPORT_FAQ_PUBLISHED',
            );
        }

        if (resource === 'categories') {
            if (current.isActive) {
                throw conflict(
                    'Deactivate the category before deleting it.',
                    'ADMIN_SUPPORT_CATEGORY_ACTIVE',
                );
            }

            const article = await tx.queryOne(`
                SELECT id
                FROM support_articles
                WHERE category_id = ?
                LIMIT 1
            `, [id]);

            if (article) {
                throw conflict(
                    'Categories containing articles cannot be deleted.',
                    'ADMIN_SUPPORT_CATEGORY_IN_USE',
                );
            }
        }

        if (
            resource === 'articles'
            && (
                current.status !== 'draft'
                || current.publishedAt !== null
                || current.viewCount !== '0'
            )
        ) {
            throw conflict(
                'Only unpublished drafts without recorded views can be deleted.',
                'ADMIN_SUPPORT_ARTICLE_PROTECTED',
            );
        }

        await tx.execute(`
            DELETE FROM ${config.table}
            WHERE id = ?
        `, [id]);

        return {
            id,
            deleted: true,
        };
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}
