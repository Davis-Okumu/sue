import {
    getArticles,
    getArticleBySlug,
    getArticleById,
    getBlogCategories,
    getBlogAuthors,
    getBlogTags,
    getRelatedArticles,
    BlogServiceError,
} from './blog.service.js';

/* =========================================================
   SUE — BLOG CONTROLLER

   File:
   src/modules/blog/blog.controller.js

   Responsibilities:
   - HTTP request handling
   - Request parameter extraction
   - Request structure validation
   - Blog service integration
   - Standardized API responses
   - Pagination responses
   - Request ID propagation
   - Centralized error forwarding

   This controller does not:
   - Execute SQL queries
   - Manage database connections
   - Implement article business logic
   - Perform authentication
   - Modify article content
========================================================= */

/* =========================================================
   HTTP STATUS CODES
========================================================= */

const HTTP_STATUS = Object.freeze({
    OK: 200,

    BAD_REQUEST: 400,

    NOT_FOUND: 404,

    INTERNAL_SERVER_ERROR: 500,
});

/* =========================================================
   REQUEST ID RESOLUTION
========================================================= */

function getRequestId(req, res) {
    const requestId =
        req.requestId
        ?? req.id
        ?? res.locals?.requestId
        ?? res.getHeader('X-Request-Id')
        ?? null;

    if (
        typeof requestId === 'string'
        && requestId.trim()
    ) {
        return requestId.trim();
    }

    if (
        typeof requestId === 'number'
        && Number.isSafeInteger(requestId)
    ) {
        return String(requestId);
    }

    return null;
}

/* =========================================================
   STANDARD SUCCESS RESPONSE

   Contract:
   {
       success: true,
       data: {},
       requestId: "..."
   }
========================================================= */

function sendSuccess(
    req,
    res,
    data,
    statusCode = HTTP_STATUS.OK,
) {
    return res
        .status(statusCode)
        .json({
            success: true,

            data,

            requestId:
                getRequestId(req, res),
        });
}

/* =========================================================
   OBJECT VALIDATION
========================================================= */

function isObject(value) {
    return (
        value !== null
        && typeof value === 'object'
        && !Array.isArray(value)
    );
}

/* =========================================================
   REQUEST QUERY EXTRACTION

   Express 5 exposes req.query through a getter.

   Do not overwrite or mutate req.query.
========================================================= */

function getRequestQuery(req) {
    const query = req.query ?? {};

    if (!isObject(query)) {
        throw new BlogServiceError(
            'Invalid request query.',

            HTTP_STATUS.BAD_REQUEST,

            'VALIDATION_ERROR',

            [
                {
                    field: 'query',

                    message:
                        'Query parameters must be an object.',
                },
            ],
        );
    }

    return query;
}

/* =========================================================
   REQUEST PARAMETER EXTRACTION
========================================================= */

function getRequestParams(req) {
    const params = req.params ?? {};

    if (!isObject(params)) {
        throw new BlogServiceError(
            'Invalid request parameters.',

            HTTP_STATUS.BAD_REQUEST,

            'VALIDATION_ERROR',

            [
                {
                    field: 'params',

                    message:
                        'Route parameters must be an object.',
                },
            ],
        );
    }

    return params;
}

/* =========================================================
   REQUIRED ROUTE PARAMETER

   Detailed slug and ID validation is performed
   by the Blog service using blog.validation.js.
========================================================= */

function getRequiredParam(
    req,
    name,
) {
    const params =
        getRequestParams(req);

    const value =
        params[name];

    if (
        typeof value !== 'string'
        || !value.trim()
    ) {
        throw new BlogServiceError(
            'A required route parameter is missing.',

            HTTP_STATUS.BAD_REQUEST,

            'VALIDATION_ERROR',

            [
                {
                    field: name,

                    message:
                        `${name} is required.`,
                },
            ],
        );
    }

    return value;
}

/* =========================================================
   ALLOWED QUERY PARAMETERS

   Used for endpoints that accept no query
   parameters or only a specific set.

   Article listing filters are validated by
   the existing Blog service.
========================================================= */

function validateAllowedQueryParameters(
    query,
    allowedKeys = [],
) {
    const allowed =
        new Set(allowedKeys);

    const unexpected =
        Object.keys(query)
            .filter(
                (key) =>
                    !allowed.has(key),
            );

    if (unexpected.length > 0) {
        throw new BlogServiceError(
            'Unsupported query parameters were provided.',

            HTTP_STATUS.BAD_REQUEST,

            'VALIDATION_ERROR',

            unexpected.map(
                (key) => ({
                    field: key,

                    message:
                        'This query parameter is not supported.',
                }),
            ),
        );
    }

    return query;
}

/* =========================================================
   VALIDATE EMPTY QUERY
========================================================= */

function validateEmptyQuery(req) {
    const query =
        getRequestQuery(req);

    return validateAllowedQueryParameters(
        query,

        [],
    );
}

/* =========================================================
   RELATED ARTICLE QUERY EXTRACTION

   The service validates:
   - Article slug
   - Related article limit
   - Default limit
   - Maximum allowed limit
========================================================= */

function getRelatedArticlesQuery(req) {
    const query =
        getRequestQuery(req);

    validateAllowedQueryParameters(
        query,

        ['limit'],
    );

    return {
        limit: query.limit,
    };
}

/* =========================================================
   RESPONSE VALIDATION ERROR
========================================================= */

function createInvalidResponseError(
    message,
    code = 'INVALID_BLOG_SERVICE_RESPONSE',
) {
    return new BlogServiceError(
        message,

        HTTP_STATUS.INTERNAL_SERVER_ERROR,

        code,
    );
}

/* =========================================================
   COLLECTION RESPONSE VALIDATION
========================================================= */

function ensureCollection(
    value,
    collectionName = 'blog',
) {
    if (!Array.isArray(value)) {
        throw createInvalidResponseError(
            `The service returned an invalid ${collectionName} collection.`,

            'INVALID_BLOG_COLLECTION',
        );
    }

    return value;
}

/* =========================================================
   ARTICLE RESPONSE VALIDATION
========================================================= */

function ensureArticle(article) {
    if (!isObject(article)) {
        throw createInvalidResponseError(
            'The service returned an invalid article.',

            'INVALID_BLOG_ARTICLE_RESPONSE',
        );
    }

    if (
        typeof article.id !== 'string'
        || !article.id.trim()
        || typeof article.slug !== 'string'
        || !article.slug.trim()
        || typeof article.title !== 'string'
        || !article.title.trim()
    ) {
        throw createInvalidResponseError(
            'The article response is missing required information.',

            'INVALID_BLOG_ARTICLE_RESPONSE',
        );
    }

    return article;
}

/* =========================================================
   PAGINATION RESPONSE VALIDATION
========================================================= */

function ensurePagination(pagination) {
    if (!isObject(pagination)) {
        throw createInvalidResponseError(
            'The service returned invalid pagination information.',

            'INVALID_BLOG_PAGINATION',
        );
    }

    const {
        page,

        limit,

        total,

        totalPages,

        hasNextPage,

        hasPreviousPage,
    } = pagination;

    if (
        !Number.isSafeInteger(page)
        || page < 1
        || !Number.isSafeInteger(limit)
        || limit < 1
        || !Number.isSafeInteger(total)
        || total < 0
        || !Number.isSafeInteger(totalPages)
        || totalPages < 0
        || typeof hasNextPage !== 'boolean'
        || typeof hasPreviousPage !== 'boolean'
    ) {
        throw createInvalidResponseError(
            'The service returned malformed pagination information.',

            'INVALID_BLOG_PAGINATION',
        );
    }

    const expectedTotalPages =
        Math.ceil(total / limit);

    if (
        totalPages !== expectedTotalPages
        || hasNextPage !== (page < totalPages)
        || hasPreviousPage !== (page > 1)
    ) {
        throw createInvalidResponseError(
            'The service returned inconsistent pagination information.',

            'INVALID_BLOG_PAGINATION',
        );
    }

    return {
        page,

        limit,

        total,

        totalPages,

        hasNextPage,

        hasPreviousPage,
    };
}

/* =========================================================
   PAGINATED ARTICLE RESPONSE VALIDATION
========================================================= */

function ensurePaginatedArticles(result) {
    if (!isObject(result)) {
        throw createInvalidResponseError(
            'The service returned an invalid article collection response.',

            'INVALID_BLOG_ARTICLE_RESPONSE',
        );
    }

    const items =
        ensureCollection(
            result.items,

            'article',
        );

    const pagination =
        ensurePagination(
            result.pagination,
        );

    if (
        items.length > pagination.limit
        || items.length > pagination.total
    ) {
        throw createInvalidResponseError(
            'The article collection exceeds its pagination boundaries.',

            'INVALID_BLOG_PAGINATION',
        );
    }

    for (const article of items) {
        ensureArticle(article);
    }

    return {
        items,

        pagination,
    };
}

/* =========================================================
   LOOKUP RESPONSE VALIDATION
========================================================= */

function ensureLookupCollection(
    result,
    collectionName,
) {
    const items =
        ensureCollection(
            result,

            collectionName,
        );

    for (const item of items) {
        if (
            !isObject(item)
            || typeof item.name !== 'string'
            || !item.name.trim()
            || typeof item.slug !== 'string'
            || !item.slug.trim()
        ) {
            throw createInvalidResponseError(
                `The service returned an invalid ${collectionName} item.`,

                'INVALID_BLOG_LOOKUP_RESPONSE',
            );
        }
    }

    return items;
}

/* =========================================================
   VALIDATION ERROR NORMALIZATION

   Defensive fallback for Zod errors that reach
   the controller without service normalization.
========================================================= */

function normalizeValidationError(error) {
    const issues =
        Array.isArray(error?.issues)
            ? error.issues
            : [];

    const details = issues.map(
        (issue) => ({
            field:
                Array.isArray(issue.path)
                    && issue.path.length > 0
                    ? issue.path
                        .map(String)
                        .join('.')
                    : 'request',

            message:
                issue.message
                ?? 'Invalid value.',

            code:
                issue.code
                ?? 'invalid_value',
        }),
    );

    return new BlogServiceError(
        'The submitted blog information is invalid.',

        HTTP_STATUS.BAD_REQUEST,

        'VALIDATION_ERROR',

        details,
    );
}

/* =========================================================
   CONTROLLER ERROR HANDLING

   All errors are forwarded to the application's
   centralized error-handling middleware.

   Database errors and stack traces must not
   be returned directly to public clients.
========================================================= */

function handleControllerError(
    error,
    next,
) {
    if (error instanceof BlogServiceError) {
        return next(error);
    }

    if (error?.name === 'ZodError') {
        return next(
            normalizeValidationError(
                error,
            ),
        );
    }

    return next(error);
}

/* =========================================================
   EXECUTE CONTROLLER OPERATION

   Shared asynchronous controller wrapper.

   Prevents repeated try/catch blocks across
   individual endpoint implementations.
========================================================= */

async function executeControllerOperation(
    next,
    operation,
) {
    try {
        return await operation();
    } catch (error) {
        return handleControllerError(
            error,

            next,
        );
    }
}

/* =========================================================
   LIST PUBLIC BLOG ARTICLES

   GET /api/v1/blog/articles

   Supported query parameters are defined in
   blog.validation.js and enforced by the service.

   Responsibilities:
   - Extract query filters
   - Retrieve public articles
   - Validate collection response
   - Return pagination metadata
========================================================= */

export async function listArticlesController(
    req,
    res,
    next,
) {
    return executeControllerOperation(
        next,

        async () => {
            const query =
                getRequestQuery(req);

            const result =
                await getArticles(query);

            const {
                items,

                pagination,
            } = ensurePaginatedArticles(
                result,
            );

            return sendSuccess(
                req,

                res,

                {
                    items,

                    pagination,
                },
            );
        },
    );
}

/* =========================================================
   LIST BLOG CATEGORIES

   GET /api/v1/blog/categories

   Returns categories available for public
   article discovery and filtering.
========================================================= */

export async function listBlogCategoriesController(
    req,
    res,
    next,
) {
    return executeControllerOperation(
        next,

        async () => {
            validateEmptyQuery(req);

            const result =
                await getBlogCategories();

            const items =
                ensureLookupCollection(
                    result,

                    'category',
                );

            return sendSuccess(
                req,

                res,

                {
                    items,
                },
            );
        },
    );
}

/* =========================================================
   LIST BLOG AUTHORS

   GET /api/v1/blog/authors

   Returns normalized public author profiles.
========================================================= */

export async function listBlogAuthorsController(
    req,
    res,
    next,
) {
    return executeControllerOperation(
        next,

        async () => {
            validateEmptyQuery(req);

            const result =
                await getBlogAuthors();

            const items =
                ensureLookupCollection(
                    result,

                    'author',
                );

            return sendSuccess(
                req,

                res,

                {
                    items,
                },
            );
        },
    );
}

/* =========================================================
   LIST BLOG TAGS

   GET /api/v1/blog/tags

   Returns tags available for public article
   filtering and discovery.
========================================================= */

export async function listBlogTagsController(
    req,
    res,
    next,
) {
    return executeControllerOperation(
        next,

        async () => {
            validateEmptyQuery(req);

            const result =
                await getBlogTags();

            const items =
                ensureLookupCollection(
                    result,

                    'tag',
                );

            return sendSuccess(
                req,

                res,

                {
                    items,
                },
            );
        },
    );
}

/* =========================================================
   GET ARTICLE BY SLUG

   GET /api/v1/blog/articles/:slug

   Returns:
   - Article metadata
   - Article content blocks
   - Category information
   - Author information
   - Tags
   - Publication dates
   - Reading duration
   - SEO information

   The service enforces public visibility.
========================================================= */

export async function getArticleBySlugController(
    req,
    res,
    next,
) {
    return executeControllerOperation(
        next,

        async () => {
            validateEmptyQuery(req);

            const slug =
                getRequiredParam(
                    req,

                    'slug',
                );

            const result =
                await getArticleBySlug(
                    slug,
                );

            const article =
                ensureArticle(result);

            return sendSuccess(
                req,

                res,

                {
                    article,
                },
            );
        },
    );
}

/* =========================================================
   GET ARTICLE BY ID

   GET /api/v1/blog/articles/id/:id

   The identifier remains a string until
   validated by the service.

   This avoids losing precision when working
   with MySQL BIGINT identifiers.
========================================================= */

export async function getArticleByIdController(
    req,
    res,
    next,
) {
    return executeControllerOperation(
        next,

        async () => {
            validateEmptyQuery(req);

            const id =
                getRequiredParam(
                    req,

                    'id',
                );

            const result =
                await getArticleById(
                    id,
                );

            const article =
                ensureArticle(result);

            return sendSuccess(
                req,

                res,

                {
                    article,
                },
            );
        },
    );
}

/* =========================================================
   GET RELATED ARTICLES

   GET /api/v1/blog/articles/:slug/related

   Optional query:
   - limit

   The service handles:
   - Source article validation
   - Publication visibility
   - Related article selection
   - Duplicate removal
   - Source article exclusion
   - Result limits
========================================================= */

export async function getRelatedArticlesController(
    req,
    res,
    next,
) {
    return executeControllerOperation(
        next,

        async () => {
            const slug =
                getRequiredParam(
                    req,

                    'slug',
                );

            const {
                limit,
            } = getRelatedArticlesQuery(
                req,
            );

            const result =
                await getRelatedArticles(
                    slug,

                    limit,
                );

            const items =
                ensureCollection(
                    result,

                    'related article',
                );

            for (const article of items) {
                ensureArticle(article);
            }

            return sendSuccess(
                req,

                res,

                {
                    items,
                },
            );
        },
    );
}

/* =========================================================
   COMPATIBILITY EXPORTS

   Alternative controller names for consistency
   with existing module naming conventions.
========================================================= */

export {
    listArticlesController
    as getArticlesController,

    listArticlesController
    as getBlogArticlesController,

    listBlogCategoriesController
    as getBlogCategoriesController,

    listBlogAuthorsController
    as getBlogAuthorsController,

    listBlogTagsController
    as getBlogTagsController,

    getArticleBySlugController
    as getBlogArticleController,

    getArticleBySlugController
    as getBlogArticleBySlugController,

    getArticleByIdController
    as getBlogArticleByIdController,

    getRelatedArticlesController
    as getRelatedBlogArticlesController,
};

/* =========================================================
   DEFAULT BLOG CONTROLLER EXPORT
========================================================= */

const blogController = Object.freeze({
    /* -------------------------------------------------
       ARTICLES
    ------------------------------------------------- */

    listArticlesController,

    getArticlesController:
        listArticlesController,

    getBlogArticlesController:
        listArticlesController,

    getArticleBySlugController,

    getArticleByIdController,

    getBlogArticleController:
        getArticleBySlugController,

    getBlogArticleBySlugController:
        getArticleBySlugController,

    getBlogArticleByIdController:
        getArticleByIdController,

    /* -------------------------------------------------
       BLOG LOOKUPS
    ------------------------------------------------- */

    listBlogCategoriesController,

    listBlogAuthorsController,

    listBlogTagsController,

    getBlogCategoriesController:
        listBlogCategoriesController,

    getBlogAuthorsController:
        listBlogAuthorsController,

    getBlogTagsController:
        listBlogTagsController,

    /* -------------------------------------------------
       RELATED ARTICLES
    ------------------------------------------------- */

    getRelatedArticlesController,

    getRelatedBlogArticlesController:
        getRelatedArticlesController,
});

export default blogController;
