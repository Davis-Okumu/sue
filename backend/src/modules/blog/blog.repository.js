import { query } from '../../config/database.js';

/* =========================================================
   SUE — BLOG REPOSITORY

   Database tables:
   - blog_articles
   - blog_categories

   Responsibilities:
   - Public article retrieval
   - Article search and filtering
   - Pagination and counting
   - Category retrieval
   - Author retrieval
   - Tag retrieval
   - Related articles
   - Publication visibility enforcement

   This repository is read-only.
========================================================= */

/* =========================================================
   REPOSITORY LIMITS
========================================================= */

export const BLOG_REPOSITORY_LIMITS = Object.freeze({
    DEFAULT_PAGE: 1,

    DEFAULT_LIMIT: 9,

    MAX_LIMIT: 100,

    MAX_PAGE: 100000,

    DEFAULT_RELATED_LIMIT: 4,

    MAX_RELATED_LIMIT: 24,

    MAX_SEARCH_LENGTH: 250,
});

/* =========================================================
   ARTICLE SORT OPTIONS

   Popularity sorting temporarily falls back to
   publication date because the existing database
   does not contain a view_count column.
========================================================= */

const SORT_EXPRESSIONS = Object.freeze({
    newest:
        'a.published_at DESC, a.id DESC',

    latest:
        'a.published_at DESC, a.id DESC',

    oldest:
        'a.published_at ASC, a.id ASC',

    featured:
        'a.is_featured DESC, a.published_at DESC, a.id DESC',

    popular:
        'a.published_at DESC, a.id DESC',

    most_read:
        'a.published_at DESC, a.id DESC',

    title_asc:
        'a.title ASC, a.id ASC',

    title_desc:
        'a.title DESC, a.id DESC',

    reading_time_asc:
        'a.reading_time_minutes IS NULL ASC, a.reading_time_minutes ASC, a.id ASC',

    reading_time_desc:
        'a.reading_time_minutes IS NULL ASC, a.reading_time_minutes DESC, a.id DESC',
});

/* =========================================================
   PUBLICATION PERIOD EXPRESSIONS

   All expressions are predefined.
   User-supplied SQL expressions are never accepted.
========================================================= */

const PUBLICATION_PERIOD_EXPRESSIONS = Object.freeze({
    today:
        'UTC_DATE()',

    this_week:
        'DATE_SUB(UTC_DATE(), INTERVAL WEEKDAY(UTC_DATE()) DAY)',

    this_month:
        'DATE_SUB(UTC_DATE(), INTERVAL (DAYOFMONTH(UTC_DATE()) - 1) DAY)',

    this_year:
        'MAKEDATE(YEAR(UTC_DATE()), 1)',

    last_7_days:
        'DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY)',

    last_30_days:
        'DATE_SUB(UTC_TIMESTAMP(), INTERVAL 30 DAY)',

    last_90_days:
        'DATE_SUB(UTC_TIMESTAMP(), INTERVAL 90 DAY)',

    last_365_days:
        'DATE_SUB(UTC_TIMESTAMP(), INTERVAL 365 DAY)',
});

/* =========================================================
   REPOSITORY ERROR
========================================================= */

export class BlogRepositoryError extends Error {
    constructor(
        message,
        code = 'BLOG_REPOSITORY_ERROR',
        statusCode = 500,
    ) {
        super(message);

        this.name = 'BlogRepositoryError';

        this.code = code;

        this.status = statusCode;

        this.statusCode = statusCode;

        this.isOperational = statusCode < 500;

        Error.captureStackTrace?.(
            this,
            BlogRepositoryError,
        );
    }
}

/* =========================================================
   DATABASE QUERY ADAPTER

   Supports a database helper returning rows directly
   or the mysql2 [rows, fields] result structure.
========================================================= */

async function selectRows(
    sql,
    parameters = [],
) {
    const result = await query(
        sql,
        parameters,
    );

    if (
        Array.isArray(result)
        && result.length === 2
        && Array.isArray(result[0])
        && Array.isArray(result[1])
    ) {
        return result[0];
    }

    if (Array.isArray(result)) {
        return result;
    }

    if (Array.isArray(result?.rows)) {
        return result.rows;
    }

    throw new BlogRepositoryError(
        'The database returned an invalid query result.',
        'INVALID_DATABASE_RESULT',
    );
}

/* =========================================================
   TEXT NORMALIZATION
========================================================= */

function normalizeText(value) {
    if (
        value === null
        || value === undefined
    ) {
        return '';
    }

    return String(value).trim();
}

/* =========================================================
   INTEGER NORMALIZATION
========================================================= */

function normalizeInteger(
    value,
    fallback,
    minimum,
    maximum,
) {
    if (
        value === null
        || value === undefined
        || value === ''
    ) {
        return fallback;
    }

    const number = Number(value);

    if (
        !Number.isSafeInteger(number)
        || number < minimum
        || number > maximum
    ) {
        throw new BlogRepositoryError(
            'An invalid numeric filter was supplied.',
            'INVALID_NUMERIC_FILTER',
            400,
        );
    }

    return number;
}

/* =========================================================
   OPTIONAL NUMBER NORMALIZATION
========================================================= */

function normalizeOptionalNumber(value) {
    if (
        value === undefined
        || value === null
        || value === ''
    ) {
        return null;
    }

    const number = Number(value);

    if (
        !Number.isFinite(number)
        || number < 0
    ) {
        throw new BlogRepositoryError(
            'An invalid numeric filter was supplied.',
            'INVALID_NUMERIC_FILTER',
            400,
        );
    }

    return number;
}

/* =========================================================
   BOOLEAN NORMALIZATION
========================================================= */

function normalizeOptionalBoolean(value) {
    if (
        value === undefined
        || value === null
        || value === ''
    ) {
        return null;
    }

    if (
        value === true
        || value === 1
        || value === '1'
        || value === 'true'
    ) {
        return true;
    }

    if (
        value === false
        || value === 0
        || value === '0'
        || value === 'false'
    ) {
        return false;
    }

    throw new BlogRepositoryError(
        'An invalid boolean filter was supplied.',
        'INVALID_BOOLEAN_FILTER',
        400,
    );
}

/* =========================================================
   IDENTIFIER NORMALIZATION

   Preserve BIGINT identifiers as strings to avoid
   JavaScript integer precision loss.
========================================================= */

function normalizeId(value) {
    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        return null;
    }

    const id = normalizeText(value);

    if (
        !/^[1-9][0-9]{0,19}$/.test(id)
    ) {
        return null;
    }

    if (
        BigInt(id)
        > 18446744073709551615n
    ) {
        return null;
    }

    return id;
}

/* =========================================================
   SLUG NORMALIZATION
========================================================= */

function normalizeSlug(value) {
    return normalizeText(value)
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '');
}

/* =========================================================
   SQL SLUG EXPRESSION

   Used for author and tag filters because those
   entities do not have independent slug columns.
========================================================= */

function buildSqlSlugExpression(expression) {
    return `
        TRIM(
            BOTH '-' FROM
            REGEXP_REPLACE(
                LOWER(TRIM(${expression})),
                '[^[:alnum:]]+',
                '-'
            )
        )
    `;
}

/* =========================================================
   LIKE PATTERN ESCAPING

   Escape SQL LIKE wildcard characters using
   an explicit escape character.
========================================================= */

function buildSearchPattern(value) {
    const search = normalizeText(value)
        .slice(
            0,
            BLOG_REPOSITORY_LIMITS.MAX_SEARCH_LENGTH,
        )
        .replace(/!/g, '!!')
        .replace(/%/g, '!%')
        .replace(/_/g, '!_');

    return `%${search}%`;
}

/* =========================================================
   JSON NORMALIZATION
========================================================= */

function parseJson(value, fallback = null) {
    if (
        value === null
        || value === undefined
    ) {
        return fallback;
    }

    if (Buffer.isBuffer(value)) {
        return parseJson(
            value.toString('utf8'),
            fallback,
        );
    }

    if (typeof value === 'object') {
        return value;
    }

    if (typeof value !== 'string') {
        return fallback;
    }

    try {
        return JSON.parse(value);
    } catch {
        return fallback;
    }
}

/* =========================================================
   TAG NORMALIZATION

   Supports JSON arrays containing strings or
   objects with name, label, or slug properties.
========================================================= */

function normalizeTags(value) {
    const parsed = parseJson(
        value,
        [],
    );

    if (!Array.isArray(parsed)) {
        return [];
    }

    const seen = new Set();

    const tags = [];

    for (const entry of parsed) {
        const name = normalizeText(
            typeof entry === 'string'
                ? entry
                : (
                    entry?.name
                    ?? entry?.label
                    ?? entry?.slug
                ),
        );

        const slug = normalizeSlug(
            typeof entry === 'object'
                ? entry?.slug || name
                : name,
        );

        if (
            !name
            || !slug
            || seen.has(slug)
        ) {
            continue;
        }

        seen.add(slug);

        tags.push({
            name,

            slug,
        });
    }

    return tags;
}

/* =========================================================
   ARTICLE CONTENT NORMALIZATION

   Supports plain text and serialized JSON content.
   Content rendering and sanitization belong to
   the service and frontend rendering layers.
========================================================= */

function normalizeArticleContent(value) {
    if (
        value === null
        || value === undefined
    ) {
        return '';
    }

    if (Buffer.isBuffer(value)) {
        return normalizeArticleContent(
            value.toString('utf8'),
        );
    }

    if (typeof value === 'object') {
        return value;
    }

    const parsed = parseJson(value);

    if (
        parsed !== null
        && typeof parsed === 'object'
    ) {
        return parsed;
    }

    return String(value);
}

/* =========================================================
   PUBLIC ARTICLE CONDITIONS

   These conditions apply to every public article
   query, including lookups and related articles.
========================================================= */

const PUBLIC_ARTICLE_CONDITIONS = `
    a.status = 'published'
    AND a.published_at IS NOT NULL
    AND a.published_at <= UTC_TIMESTAMP()
    AND (
        a.category_id IS NULL
        OR c.is_active = 1
    )
`;

/* =========================================================
   ARTICLE TABLE JOIN
========================================================= */

const ARTICLE_TABLE_JOIN = `
    FROM blog_articles AS a

    LEFT JOIN blog_categories AS c
        ON c.id = a.category_id
`;

/* =========================================================
   ARTICLE SUMMARY COLUMNS

   Full article content is excluded from catalogue
   queries to reduce database and network overhead.
========================================================= */

const ARTICLE_SUMMARY_COLUMNS = `
    CAST(a.id AS CHAR) AS id,

    CAST(a.category_id AS CHAR) AS category_id,

    a.title,

    a.slug,

    a.author,

    a.excerpt,

    a.image_url,

    a.tags,

    a.reading_time_minutes,

    a.is_featured,

    a.status,

    a.published_at,

    a.created_at,

    a.updated_at,

    c.name AS category_name,

    c.slug AS category_slug,

    c.description AS category_description
`;

/* =========================================================
   ARTICLE DETAIL COLUMNS
========================================================= */

const ARTICLE_DETAIL_COLUMNS = `
    ${ARTICLE_SUMMARY_COLUMNS},

    a.content
`;

/* =========================================================
   ARTICLE ROW MAPPING
========================================================= */

function mapArticleRow(row) {
    if (!row) {
        return null;
    }

    const authorName = normalizeText(
        row.author,
    );

    const category = row.category_id
        ? {
            id: String(row.category_id),

            name: row.category_name,

            slug: row.category_slug,

            description:
                row.category_description ?? '',
        }
        : null;

    const author = authorName
        ? {
            name: authorName,

            slug: normalizeSlug(authorName),
        }
        : null;

    const article = {
        id: String(row.id),

        categoryId:
            row.category_id
                ? String(row.category_id)
                : null,

        title: row.title,

        slug: row.slug,

        excerpt:
            row.excerpt ?? '',

        category,

        categoryName:
            category?.name ?? '',

        categorySlug:
            category?.slug ?? '',

        author,

        authorName,

        authorSlug:
            author?.slug ?? '',

        imageUrl:
            row.image_url ?? null,

        tags:
            normalizeTags(row.tags),

        readingTimeMinutes:
            row.reading_time_minutes === null
                || row.reading_time_minutes === undefined
                ? null
                : Number(row.reading_time_minutes),

        isFeatured:
            Number(row.is_featured) === 1,

        status:
            row.status,

        publishedAt:
            row.published_at,

        createdAt:
            row.created_at,

        updatedAt:
            row.updated_at,
    };

    if (Object.hasOwn(row, 'content')) {
        article.content =
            normalizeArticleContent(
                row.content,
            );
    }

    return article;
}

/* =========================================================
   ARTICLE COLLECTION MAPPING
========================================================= */

function mapArticleRows(rows) {
    return rows
        .map(mapArticleRow)
        .filter(Boolean);
}

/* =========================================================
   TAG TABLE EXPRESSION

   JSON_TABLE expands the existing tags JSON array
   without requiring a separate blog_tags table.
========================================================= */

const TAG_TABLE_EXPRESSION = `
    JSON_TABLE(
        CASE
            WHEN JSON_TYPE(a.tags) = 'ARRAY'
                THEN a.tags
            ELSE JSON_ARRAY()
        END,
        '$[*]' COLUMNS (
            tag_value JSON PATH '$'
                NULL ON EMPTY
                NULL ON ERROR
        )
    )
`;

/* =========================================================
   TAG NAME EXPRESSION
========================================================= */

const TAG_NAME_EXPRESSION = `
    CASE
        WHEN JSON_TYPE(jt.tag_value) = 'STRING'
            THEN JSON_UNQUOTE(jt.tag_value)

        WHEN JSON_TYPE(jt.tag_value) = 'OBJECT'
            THEN COALESCE(
                NULLIF(
                    JSON_UNQUOTE(
                        JSON_EXTRACT(
                            jt.tag_value,
                            '$.name'
                        )
                    ),
                    'null'
                ),
                NULLIF(
                    JSON_UNQUOTE(
                        JSON_EXTRACT(
                            jt.tag_value,
                            '$.label'
                        )
                    ),
                    'null'
                ),
                NULLIF(
                    JSON_UNQUOTE(
                        JSON_EXTRACT(
                            jt.tag_value,
                            '$.slug'
                        )
                    ),
                    'null'
                )
            )

        ELSE NULL
    END
`;

/* =========================================================
   TAG SLUG EXPRESSION
========================================================= */

const TAG_SLUG_EXPRESSION = `
    ${buildSqlSlugExpression(`
        COALESCE(
            NULLIF(
                JSON_UNQUOTE(
                    JSON_EXTRACT(
                        jt.tag_value,
                        '$.slug'
                    )
                ),
                'null'
            ),
            ${TAG_NAME_EXPRESSION}
        )
    `)}
`;

/* =========================================================
   BUILD ARTICLE FILTERS

   Shared by article listing and counting queries
   to ensure consistent pagination totals.
========================================================= */

export function buildArticleFilters(
    filters = {},
) {
    const conditions = [
        PUBLIC_ARTICLE_CONDITIONS,
    ];

    const parameters = [];

    /* -------------------------------------------------
       SEARCH
    ------------------------------------------------- */

    const search = normalizeText(
        filters.search,
    );

    if (search) {
        const pattern = buildSearchPattern(
            search,
        );

        conditions.push(`
            (
                a.title LIKE ? ESCAPE '!'
                OR a.excerpt LIKE ? ESCAPE '!'
                OR a.content LIKE ? ESCAPE '!'
                OR a.author LIKE ? ESCAPE '!'
                OR c.name LIKE ? ESCAPE '!'
                OR CAST(a.tags AS CHAR) LIKE ? ESCAPE '!'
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

    /* -------------------------------------------------
       CATEGORY
    ------------------------------------------------- */

    const category = normalizeText(
        filters.category,
    );

    if (category) {
        const categoryId =
            normalizeId(category);

        if (categoryId) {
            conditions.push(`
                (
                    c.id = ?
                    OR c.slug = ?
                    OR c.name = ?
                )
            `);

            parameters.push(
                categoryId,
                category,
                category,
            );
        } else {
            conditions.push(`
                (
                    c.slug = ?
                    OR c.name = ?
                )
            `);

            parameters.push(
                category,
                category,
            );
        }
    }

    /* -------------------------------------------------
       AUTHOR
    ------------------------------------------------- */

    const author = normalizeText(
        filters.author,
    );

    if (author) {
        conditions.push(`
            (
                a.author = ?

                OR ${buildSqlSlugExpression(
        'a.author',
    )} = ?
            )
        `);

        parameters.push(
            author,

            normalizeSlug(author),
        );
    }

    /* -------------------------------------------------
       TAG
    ------------------------------------------------- */

    const tag = normalizeText(
        filters.tag,
    );

    if (tag) {
        conditions.push(`
            EXISTS (
                SELECT 1

                FROM ${TAG_TABLE_EXPRESSION} AS jt

                WHERE
                    ${TAG_NAME_EXPRESSION} = ?

                    OR ${TAG_SLUG_EXPRESSION} = ?
            )
        `);

        parameters.push(
            tag,

            normalizeSlug(tag),
        );
    }

    /* -------------------------------------------------
       FEATURED
    ------------------------------------------------- */

    const featured =
        normalizeOptionalBoolean(
            filters.featured,
        );

    if (featured !== null) {
        conditions.push(
            'a.is_featured = ?',
        );

        parameters.push(
            featured ? 1 : 0,
        );
    }

    /* -------------------------------------------------
       PUBLICATION PERIOD
    ------------------------------------------------- */

    const publicationPeriod =
        normalizeText(
            filters.publicationPeriod,
        );

    if (publicationPeriod) {
        if (
            !Object.hasOwn(
                PUBLICATION_PERIOD_EXPRESSIONS,
                publicationPeriod,
            )
        ) {
            throw new BlogRepositoryError(
                'An invalid publication period was supplied.',
                'INVALID_PUBLICATION_PERIOD',
                400,
            );
        }

        const expression =
            PUBLICATION_PERIOD_EXPRESSIONS[
                publicationPeriod
            ];

        conditions.push(
            `a.published_at >= ${expression}`,
        );
    }

    /* -------------------------------------------------
       PUBLICATION DATE RANGE

       A date-only end value includes the entire day.
    ------------------------------------------------- */

    const publishedFrom =
        normalizeText(
            filters.publishedFrom,
        );

    const publishedTo =
        normalizeText(
            filters.publishedTo,
        );

    if (publishedFrom) {
        conditions.push(
            'a.published_at >= ?',
        );

        parameters.push(
            publishedFrom,
        );
    }

    if (publishedTo) {
        if (
            /^\d{4}-\d{2}-\d{2}$/.test(
                publishedTo,
            )
        ) {
            conditions.push(`
                a.published_at <
                    DATE_ADD(
                        CAST(? AS DATE),
                        INTERVAL 1 DAY
                    )
            `);
        } else {
            conditions.push(
                'a.published_at <= ?',
            );
        }

        parameters.push(
            publishedTo,
        );
    }

    /* -------------------------------------------------
       READING TIME RANGE
    ------------------------------------------------- */

    const minReadingTime =
        normalizeOptionalNumber(
            filters.minReadingTime,
        );

    const maxReadingTime =
        normalizeOptionalNumber(
            filters.maxReadingTime,
        );

    if (
        minReadingTime !== null
        && maxReadingTime !== null
        && minReadingTime > maxReadingTime
    ) {
        throw new BlogRepositoryError(
            'The minimum reading time cannot exceed the maximum.',
            'INVALID_READING_TIME_RANGE',
            400,
        );
    }

    if (minReadingTime !== null) {
        conditions.push(
            'a.reading_time_minutes >= ?',
        );

        parameters.push(
            minReadingTime,
        );
    }

    if (maxReadingTime !== null) {
        conditions.push(
            'a.reading_time_minutes <= ?',
        );

        parameters.push(
            maxReadingTime,
        );
    }

    /* -------------------------------------------------
       EXCLUDED ARTICLE
    ------------------------------------------------- */

    if (
        filters.excludeId !== undefined
        && filters.excludeId !== null
    ) {
        const excludedId =
            normalizeId(filters.excludeId);

        if (!excludedId) {
            throw new BlogRepositoryError(
                'An invalid excluded article identifier was supplied.',
                'INVALID_ARTICLE_ID',
                400,
            );
        }

        conditions.push(
            'a.id <> ?',
        );

        parameters.push(
            excludedId,
        );
    }

    return {
        whereClause:
            conditions
                .map(
                    (condition) =>
                        `(${condition})`,
                )
                .join(' AND '),

        parameters,
    };
}

/* =========================================================
   RESOLVE ARTICLE SORT
========================================================= */

function resolveArticleSort(sort) {
    const requestedSort =
        normalizeText(sort)
        || 'newest';

    if (
        !Object.hasOwn(
            SORT_EXPRESSIONS,
            requestedSort,
        )
    ) {
        throw new BlogRepositoryError(
            'An invalid article sort option was supplied.',
            'INVALID_ARTICLE_SORT',
            400,
        );
    }

    return SORT_EXPRESSIONS[
        requestedSort
    ];
}

/* =========================================================
   RESOLVE PAGINATION
========================================================= */

function resolvePagination(
    filters = {},
) {
    const page = normalizeInteger(
        filters.page,

        BLOG_REPOSITORY_LIMITS.DEFAULT_PAGE,

        1,

        BLOG_REPOSITORY_LIMITS.MAX_PAGE,
    );

    const limit = normalizeInteger(
        filters.limit,

        BLOG_REPOSITORY_LIMITS.DEFAULT_LIMIT,

        1,

        BLOG_REPOSITORY_LIMITS.MAX_LIMIT,
    );

    const offset = normalizeInteger(
        filters.offset,

        (page - 1) * limit,

        0,

        BLOG_REPOSITORY_LIMITS.MAX_PAGE
        * BLOG_REPOSITORY_LIMITS.MAX_LIMIT,
    );

    return {
        page,

        limit,

        offset,
    };
}

/* =========================================================
   LIST PUBLIC ARTICLES
========================================================= */

export async function listArticles(
    filters = {},
) {
    const {
        whereClause,
        parameters,
    } = buildArticleFilters(
        filters,
    );

    const {
        limit,
        offset,
    } = resolvePagination(
        filters,
    );

    const orderBy =
        resolveArticleSort(
            filters.sort,
        );

    const sql = `
        SELECT
            ${ARTICLE_SUMMARY_COLUMNS}

        ${ARTICLE_TABLE_JOIN}

        WHERE
            ${whereClause}

        ORDER BY
            ${orderBy}

        LIMIT ?

        OFFSET ?
    `;

    const rows = await selectRows(
        sql,

        [
            ...parameters,

            limit,

            offset,
        ],
    );

    return mapArticleRows(rows);
}

/* =========================================================
   COUNT PUBLIC ARTICLES
========================================================= */

export async function countArticles(
    filters = {},
) {
    const {
        whereClause,
        parameters,
    } = buildArticleFilters(
        filters,
    );

    const sql = `
        SELECT
            COUNT(*) AS total

        ${ARTICLE_TABLE_JOIN}

        WHERE
            ${whereClause}
    `;

    const rows = await selectRows(
        sql,
        parameters,
    );

    const total = Number(
        rows[0]?.total ?? 0,
    );

    if (
        !Number.isSafeInteger(total)
        || total < 0
    ) {
        throw new BlogRepositoryError(
            'The database returned an invalid article count.',
            'INVALID_ARTICLE_COUNT',
        );
    }

    return total;
}

/* =========================================================
   LIST ARTICLES WITH PAGINATION
========================================================= */

export async function listArticlesWithPagination(
    filters = {},
) {
    const {
        page,
        limit,
    } = resolvePagination(
        filters,
    );

    const [
        items,
        total,
    ] = await Promise.all([
        listArticles(filters),

        countArticles(filters),
    ]);

    const totalPages =
        Math.ceil(total / limit);

    return {
        items,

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
    };
}

/* =========================================================
   FIND ARTICLE BY SLUG
========================================================= */

export async function findArticleBySlug(
    slug,
) {
    const normalizedSlug =
        normalizeText(slug);

    if (!normalizedSlug) {
        return null;
    }

    const sql = `
        SELECT
            ${ARTICLE_DETAIL_COLUMNS}

        ${ARTICLE_TABLE_JOIN}

        WHERE
            ${PUBLIC_ARTICLE_CONDITIONS}

            AND a.slug = ?

        LIMIT 1
    `;

    const rows = await selectRows(
        sql,

        [normalizedSlug],
    );

    return mapArticleRow(
        rows[0],
    );
}

/* =========================================================
   FIND ARTICLE BY ID
========================================================= */

export async function findArticleById(
    id,
) {
    const articleId =
        normalizeId(id);

    if (!articleId) {
        return null;
    }

    const sql = `
        SELECT
            ${ARTICLE_DETAIL_COLUMNS}

        ${ARTICLE_TABLE_JOIN}

        WHERE
            ${PUBLIC_ARTICLE_CONDITIONS}

            AND a.id = ?

        LIMIT 1
    `;

    const rows = await selectRows(
        sql,

        [articleId],
    );

    return mapArticleRow(
        rows[0],
    );
}

/* =========================================================
   LIST ACTIVE BLOG CATEGORIES

   Include categories with no published articles
   and provide their public article counts.
========================================================= */

export async function listBlogCategories() {
    const sql = `
        SELECT
            CAST(c.id AS CHAR) AS id,

            c.name,

            c.slug,

            c.description,

            c.is_active,

            c.created_at,

            COUNT(a.id) AS article_count

        FROM blog_categories AS c

        LEFT JOIN blog_articles AS a
            ON a.category_id = c.id

            AND a.status = 'published'

            AND a.published_at IS NOT NULL

            AND a.published_at <= UTC_TIMESTAMP()

        WHERE
            c.is_active = 1

        GROUP BY
            c.id,
            c.name,
            c.slug,
            c.description,
            c.is_active,
            c.created_at

        ORDER BY
            c.name ASC,

            c.id ASC
    `;

    const rows = await selectRows(
        sql,
    );

    return rows.map(
        (row) => ({
            id: String(row.id),

            name: row.name,

            slug: row.slug,

            description:
                row.description ?? '',

            isActive:
                Number(row.is_active) === 1,

            articleCount:
                Number(row.article_count ?? 0),

            createdAt:
                row.created_at,
        }),
    );
}

/* =========================================================
   FIND BLOG CATEGORY BY SLUG
========================================================= */

export async function findBlogCategoryBySlug(
    slug,
) {
    const normalizedSlug =
        normalizeText(slug);

    if (!normalizedSlug) {
        return null;
    }

    const sql = `
        SELECT
            CAST(c.id AS CHAR) AS id,

            c.name,

            c.slug,

            c.description,

            c.is_active,

            c.created_at,

            COUNT(a.id) AS article_count

        FROM blog_categories AS c

        LEFT JOIN blog_articles AS a
            ON a.category_id = c.id

            AND a.status = 'published'

            AND a.published_at IS NOT NULL

            AND a.published_at <= UTC_TIMESTAMP()

        WHERE
            c.is_active = 1

            AND c.slug = ?

        GROUP BY
            c.id,
            c.name,
            c.slug,
            c.description,
            c.is_active,
            c.created_at

        LIMIT 1
    `;

    const rows = await selectRows(
        sql,

        [normalizedSlug],
    );

    const row = rows[0];

    if (!row) {
        return null;
    }

    return {
        id: String(row.id),

        name: row.name,

        slug: row.slug,

        description:
            row.description ?? '',

        isActive:
            Number(row.is_active) === 1,

        articleCount:
            Number(row.article_count ?? 0),

        createdAt:
            row.created_at,
    };
}

/* =========================================================
   LIST BLOG AUTHORS

   Authors are derived from published articles
   because the current database stores author names
   directly in blog_articles.
========================================================= */

export async function listBlogAuthors() {
    const sql = `
        SELECT
            MIN(TRIM(a.author)) AS name,

            COUNT(*) AS article_count,

            MAX(a.published_at)
                AS latest_publication

        ${ARTICLE_TABLE_JOIN}

        WHERE
            ${PUBLIC_ARTICLE_CONDITIONS}

            AND TRIM(a.author) <> ''

        GROUP BY
            LOWER(TRIM(a.author))

        ORDER BY
            name ASC
    `;

    const rows = await selectRows(
        sql,
    );

    const authors = new Map();

    for (const row of rows) {
        const name = normalizeText(
            row.name,
        );

        const slug = normalizeSlug(
            name,
        );

        if (!slug) {
            continue;
        }

        const articleCount = Number(
            row.article_count ?? 0,
        );

        const existing =
            authors.get(slug);

        if (existing) {
            existing.articleCount +=
                articleCount;

            if (
                new Date(row.latest_publication)
                > new Date(
                    existing.latestPublication,
                )
            ) {
                existing.latestPublication =
                    row.latest_publication;
            }

            continue;
        }

        authors.set(slug, {
            id: slug,

            name,

            slug,

            articleCount,

            latestPublication:
                row.latest_publication,
        });
    }

    return Array.from(
        authors.values(),
    );
}

/* =========================================================
   FIND BLOG AUTHOR BY SLUG
========================================================= */

export async function findBlogAuthorBySlug(
    slug,
) {
    const normalizedSlug =
        normalizeSlug(slug);

    if (!normalizedSlug) {
        return null;
    }

    const authors =
        await listBlogAuthors();

    return authors.find(
        (author) =>
            author.slug === normalizedSlug,
    ) ?? null;
}

/* =========================================================
   LIST BLOG TAGS

   Expand the JSON tags column and count distinct
   public articles associated with each tag.
========================================================= */

export async function listBlogTags() {
    const sql = `
        SELECT
            ${TAG_SLUG_EXPRESSION} AS slug,

            MIN(
                ${TAG_NAME_EXPRESSION}
            ) AS name,

            COUNT(DISTINCT a.id)
                AS article_count

        ${ARTICLE_TABLE_JOIN}

        CROSS JOIN
            ${TAG_TABLE_EXPRESSION} AS jt

        WHERE
            ${PUBLIC_ARTICLE_CONDITIONS}

            AND ${TAG_NAME_EXPRESSION} IS NOT NULL

            AND TRIM(
                ${TAG_NAME_EXPRESSION}
            ) <> ''

            AND ${TAG_SLUG_EXPRESSION} <> ''

        GROUP BY
            ${TAG_SLUG_EXPRESSION}

        ORDER BY
            article_count DESC,

            name ASC
    `;

    const rows = await selectRows(
        sql,
    );

    return rows.map(
        (row) => ({
            id: row.slug,

            name: row.name,

            slug: row.slug,

            articleCount:
                Number(row.article_count ?? 0),
        }),
    );
}

/* =========================================================
   FIND RELATED ARTICLES

   Ranking:
   1. Same category
   2. Shared tags
   3. Same author
   4. Featured status
   5. Publication date

   Excludes the source article.

   If insufficient related articles exist, the
   remaining positions are filled by recent
   public articles.
========================================================= */

export async function findRelatedArticles(
    articleId,
    limit = BLOG_REPOSITORY_LIMITS.DEFAULT_RELATED_LIMIT,
) {
    const normalizedId =
        normalizeId(articleId);

    if (!normalizedId) {
        return [];
    }

    const normalizedLimit =
        normalizeInteger(
            limit,

            BLOG_REPOSITORY_LIMITS.DEFAULT_RELATED_LIMIT,

            1,

            BLOG_REPOSITORY_LIMITS.MAX_RELATED_LIMIT,
        );

    const sourceArticle =
        await findArticleById(
            normalizedId,
        );

    if (!sourceArticle) {
        return [];
    }

    const sourceTags =
        sourceArticle.tags
            .map(
                (tag) => tag.slug,
            )
            .filter(Boolean);

    const scoreExpressions = [];

    const scoreParameters = [];

    /* -------------------------------------------------
       SAME CATEGORY
    ------------------------------------------------- */

    if (sourceArticle.categoryId) {
        scoreExpressions.push(`
            CASE
                WHEN a.category_id = ?
                    THEN 100
                ELSE 0
            END
        `);

        scoreParameters.push(
            sourceArticle.categoryId,
        );
    }

    /* -------------------------------------------------
       SHARED TAGS
    ------------------------------------------------- */

    if (sourceTags.length > 0) {
        const placeholders =
            sourceTags
                .map(() => '?')
                .join(', ');

        scoreExpressions.push(`
            (
                SELECT
                    COUNT(
                        DISTINCT ${TAG_SLUG_EXPRESSION}
                    ) * 20

                FROM
                    ${TAG_TABLE_EXPRESSION} AS jt

                WHERE
                    ${TAG_SLUG_EXPRESSION}
                        IN (${placeholders})
            )
        `);

        scoreParameters.push(
            ...sourceTags,
        );
    }

    /* -------------------------------------------------
       SAME AUTHOR
    ------------------------------------------------- */

    if (sourceArticle.authorName) {
        scoreExpressions.push(`
            CASE
                WHEN a.author = ?
                    THEN 10
                ELSE 0
            END
        `);

        scoreParameters.push(
            sourceArticle.authorName,
        );
    }

    /* -------------------------------------------------
       FEATURED ARTICLE
    ------------------------------------------------- */

    scoreExpressions.push(`
        CASE
            WHEN a.is_featured = 1
                THEN 5
            ELSE 0
        END
    `);

    const relevanceExpression =
        scoreExpressions.join(' + ');

    const sql = `
        SELECT
            ${ARTICLE_SUMMARY_COLUMNS},

            (
                ${relevanceExpression}
            ) AS relevance_score

        ${ARTICLE_TABLE_JOIN}

        WHERE
            ${PUBLIC_ARTICLE_CONDITIONS}

            AND a.id <> ?

        ORDER BY
            relevance_score DESC,

            a.published_at DESC,

            a.id DESC

        LIMIT ?
    `;

    const rows = await selectRows(
        sql,

        [
            ...scoreParameters,

            normalizedId,

            normalizedLimit,
        ],
    );

    return mapArticleRows(rows);
}

/* =========================================================
   LIST FEATURED ARTICLES
========================================================= */

export async function listFeaturedArticles(
    limit = 4,
    filters = {},
) {
    return listArticles({
        ...filters,

        featured: true,

        page: 1,

        offset: 0,

        limit,

        sort: 'featured',
    });
}

/* =========================================================
   LIST LATEST ARTICLES
========================================================= */

export async function listLatestArticles(
    limit = 4,
    filters = {},
) {
    return listArticles({
        ...filters,

        page: 1,

        offset: 0,

        limit,

        sort: 'newest',
    });
}

/* =========================================================
   LIST POPULAR ARTICLES

   Temporary fallback until real article analytics
   and view counts are available.
========================================================= */

export async function listPopularArticles(
    limit = 4,
    filters = {},
) {
    return listArticles({
        ...filters,

        page: 1,

        offset: 0,

        limit,

        sort: 'popular',
    });
}

/* =========================================================
   SEARCH ARTICLES
========================================================= */

export async function searchArticles(
    search,
    filters = {},
) {
    const normalizedSearch =
        normalizeText(search);

    if (!normalizedSearch) {
        throw new BlogRepositoryError(
            'A search term is required.',
            'SEARCH_TERM_REQUIRED',
            400,
        );
    }

    return listArticlesWithPagination({
        ...filters,

        search: normalizedSearch,
    });
}

/* =========================================================
   LIST ARTICLES BY CATEGORY
========================================================= */

export async function listArticlesByCategory(
    category,
    filters = {},
) {
    return listArticlesWithPagination({
        ...filters,

        category,
    });
}

/* =========================================================
   LIST ARTICLES BY AUTHOR
========================================================= */

export async function listArticlesByAuthor(
    author,
    filters = {},
) {
    return listArticlesWithPagination({
        ...filters,

        author,
    });
}

/* =========================================================
   LIST ARTICLES BY TAG
========================================================= */

export async function listArticlesByTag(
    tag,
    filters = {},
) {
    return listArticlesWithPagination({
        ...filters,

        tag,
    });
}

/* =========================================================
   CHECK PUBLIC ARTICLE EXISTENCE
========================================================= */

export async function articleExists(
    id,
) {
    const articleId =
        normalizeId(id);

    if (!articleId) {
        return false;
    }

    const sql = `
        SELECT
            1 AS article_exists

        ${ARTICLE_TABLE_JOIN}

        WHERE
            ${PUBLIC_ARTICLE_CONDITIONS}

            AND a.id = ?

        LIMIT 1
    `;

    const rows = await selectRows(
        sql,

        [articleId],
    );

    return rows.length > 0;
}

/* =========================================================
   GET BLOG STATISTICS

   Internal statistics derived exclusively from
   public articles.
========================================================= */

export async function getBlogStatistics() {
    const sql = `
        SELECT
            COUNT(*) AS total_articles,

            COALESCE(
                SUM(a.is_featured = 1),
                0
            ) AS featured_articles,

            COUNT(
                DISTINCT a.category_id
            ) AS categories_with_articles,

            COUNT(
                DISTINCT NULLIF(
                    LOWER(TRIM(a.author)),
                    ''
                )
            ) AS total_authors,

            AVG(
                a.reading_time_minutes
            ) AS average_reading_time,

            MAX(
                a.published_at
            ) AS latest_publication

        ${ARTICLE_TABLE_JOIN}

        WHERE
            ${PUBLIC_ARTICLE_CONDITIONS}
    `;

    const rows = await selectRows(
        sql,
    );

    const row = rows[0] ?? {};

    return {
        totalArticles:
            Number(
                row.total_articles ?? 0,
            ),

        featuredArticles:
            Number(
                row.featured_articles ?? 0,
            ),

        categoriesWithArticles:
            Number(
                row.categories_with_articles ?? 0,
            ),

        totalAuthors:
            Number(
                row.total_authors ?? 0,
            ),

        averageReadingTime:
            Number(
                row.average_reading_time ?? 0,
            ),

        latestPublication:
            row.latest_publication ?? null,
    };
}

/* =========================================================
   COMPATIBILITY EXPORTS
========================================================= */

export {
    listArticles as listBlogArticles,

    countArticles as countBlogArticles,

    findArticleBySlug as findBlogArticleBySlug,

    findArticleById as findBlogArticleById,

    findRelatedArticles as findRelatedBlogArticles,

    listBlogCategories as listArticleCategories,

    listBlogAuthors as listArticleAuthors,

    listBlogTags as listArticleTags,
};

/* =========================================================
   DEFAULT REPOSITORY EXPORT
========================================================= */

const blogRepository = Object.freeze({
    listArticles,

    countArticles,

    listArticlesWithPagination,

    findArticleBySlug,

    findArticleById,

    listBlogCategories,

    findBlogCategoryBySlug,

    listBlogAuthors,

    findBlogAuthorBySlug,

    listBlogTags,

    findRelatedArticles,

    listFeaturedArticles,

    listLatestArticles,

    listPopularArticles,

    searchArticles,

    listArticlesByCategory,

    listArticlesByAuthor,

    listArticlesByTag,

    articleExists,

    getBlogStatistics,
});

export default blogRepository;
