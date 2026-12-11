import {
    getBooks,
    getBookBySlug,
    getBookById,
    getBookCategories,
    getRelatedBooks,
    BooksServiceError,
} from './books.service.js';

import {
    validateListBooksRequest,
    validateListBookCategoriesRequest,
    validateGetBookBySlugRequest,
    validateGetBookByIdRequest,
    validateGetRelatedBooksRequest,
} from './books.validation.js';

/* =========================================================
   SUE — BOOKS CONTROLLER

   Responsibilities:
   - HTTP request handling
   - Request validation
   - Service integration
   - Standardized API responses
   - Pagination responses
   - Request ID propagation
   - Centralized error propagation
========================================================= */

/* =========================================================
   HTTP STATUS CODES
========================================================= */

const HTTP_STATUS = Object.freeze({
    OK: 200,
    BAD_REQUEST: 400,
    NOT_FOUND: 404,
    CONFLICT: 409,
    INTERNAL_SERVER_ERROR: 500,
});

/* =========================================================
   REQUEST ID
========================================================= */

function getRequestId(request, response) {
    const requestId =
        request.requestId
        ?? request.id
        ?? response.locals?.requestId
        ?? response.getHeader('X-Request-Id')
        ?? null;

    if (requestId === null) {
        return null;
    }

    return String(requestId);
}

/* =========================================================
   SUCCESS RESPONSE

   Standard response structure:

   {
       success: true,
       data: {},
       requestId: null
   }
========================================================= */

function sendSuccess(
    request,
    response,
    data,
    statusCode = HTTP_STATUS.OK,
) {
    const requestId = getRequestId(
        request,
        response,
    );

    return response
        .status(statusCode)
        .json({
            success: true,

            data,

            requestId,
        });
}

/* =========================================================
   VALIDATION ERROR NORMALIZATION
========================================================= */

function normalizeValidationError(error) {
    const issues = Array.isArray(error?.issues)
        ? error.issues
        : [];

    const details = issues.map((issue) => ({
        field: Array.isArray(issue.path)
            ? issue.path.join('.')
            : null,

        message:
            issue.message
            || 'Invalid input.',

        code:
            issue.code
            || 'invalid_input',
    }));

    return new BooksServiceError(
        'The submitted information is invalid.',
        HTTP_STATUS.BAD_REQUEST,
        'VALIDATION_ERROR',
        details,
    );
}

/* =========================================================
   CONTROLLER ERROR HANDLING

   Forward errors to the application's global error
   middleware instead of exposing internal information.
========================================================= */

function handleControllerError(error, next) {
    if (error?.name === 'ZodError') {
        return next(
            normalizeValidationError(error),
        );
    }

    return next(error);
}

/* =========================================================
   REQUEST VALIDATION

   Express request objects are never mutated.
   Validated values are passed directly to the service.
========================================================= */

function validateRequest(
    validator,
    request,
) {
    return validator({
        params: request.params ?? {},

        query: request.query ?? {},

        body: request.body ?? {},
    });
}

/* =========================================================
   RESPONSE COLLECTION VALIDATION
========================================================= */

function ensureCollection(
    collection,
    collectionName,
) {
    if (!Array.isArray(collection)) {
        throw new BooksServiceError(
            `The service returned an invalid ${collectionName} collection.`,
            HTTP_STATUS.INTERNAL_SERVER_ERROR,
            'INVALID_SERVICE_RESPONSE',
        );
    }

    return collection;
}

/* =========================================================
   SINGLE BOOK RESPONSE VALIDATION
========================================================= */

function ensureBook(book) {
    if (
        !book
        || typeof book !== 'object'
        || Array.isArray(book)
    ) {
        throw new BooksServiceError(
            'The service returned invalid book information.',
            HTTP_STATUS.INTERNAL_SERVER_ERROR,
            'INVALID_BOOK_RESPONSE',
        );
    }

    if (
        !book.title
        || (!book.id && !book.slug)
    ) {
        throw new BooksServiceError(
            'The service returned incomplete book information.',
            HTTP_STATUS.INTERNAL_SERVER_ERROR,
            'INVALID_BOOK_RESPONSE',
        );
    }

    return book;
}

/* =========================================================
   PAGINATION RESPONSE VALIDATION
========================================================= */

function ensurePagination(pagination) {
    if (
        !pagination
        || typeof pagination !== 'object'
        || Array.isArray(pagination)
    ) {
        throw new BooksServiceError(
            'The service returned invalid pagination information.',
            HTTP_STATUS.INTERNAL_SERVER_ERROR,
            'INVALID_PAGINATION_RESPONSE',
        );
    }

    const {
        page,
        limit,
        total,
        totalPages,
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
        || totalPages !== Math.ceil(total / limit)
    ) {
        throw new BooksServiceError(
            'The service returned inconsistent pagination information.',
            HTTP_STATUS.INTERNAL_SERVER_ERROR,
            'INVALID_PAGINATION_RESPONSE',
        );
    }

    return {
        page,

        limit,

        total,

        totalPages,

        hasNextPage:
            page < totalPages,

        hasPreviousPage:
            page > 1,
    };
}

/* =========================================================
   GET BOOKS

   GET /api/v1/books

   Supported query parameters:

   - page
   - limit
   - search
   - category
   - author
   - format
   - language
   - minPrice
   - maxPrice
   - featured
   - bestseller
   - newArrival
   - inStock
   - sort
========================================================= */

export async function listBooksController(
    request,
    response,
    next,
) {
    try {
        const validated = validateRequest(
            validateListBooksRequest,
            request,
        );

        const result = await getBooks(
            validated.query,
        );

        const items = ensureCollection(
            result?.items,
            'books',
        );

        const pagination = ensurePagination(
            result?.pagination,
        );

        return sendSuccess(
            request,
            response,
            {
                items,

                pagination,
            },
        );
    } catch (error) {
        return handleControllerError(
            error,
            next,
        );
    }
}

/* =========================================================
   GET BOOK CATEGORIES

   GET /api/v1/books/categories
========================================================= */

export async function listBookCategoriesController(
    request,
    response,
    next,
) {
    try {
        validateRequest(
            validateListBookCategoriesRequest,
            request,
        );

        const result = await getBookCategories();

        const categories = ensureCollection(
            result,
            'book categories',
        );

        return sendSuccess(
            request,
            response,
            {
                items: categories,
            },
        );
    } catch (error) {
        return handleControllerError(
            error,
            next,
        );
    }
}

/* =========================================================
   GET BOOK BY SLUG

   GET /api/v1/books/:slug
========================================================= */

export async function getBookBySlugController(
    request,
    response,
    next,
) {
    try {
        const validated = validateRequest(
            validateGetBookBySlugRequest,
            request,
        );

        const result = await getBookBySlug(
            validated.params.slug,
        );

        const book = ensureBook(result);

        return sendSuccess(
            request,
            response,
            {
                book,
            },
        );
    } catch (error) {
        return handleControllerError(
            error,
            next,
        );
    }
}

/* =========================================================
   GET BOOK BY IDENTIFIER

   GET /api/v1/books/id/:id
========================================================= */

export async function getBookByIdController(
    request,
    response,
    next,
) {
    try {
        const validated = validateRequest(
            validateGetBookByIdRequest,
            request,
        );

        const result = await getBookById(
            validated.params.id,
        );

        const book = ensureBook(result);

        return sendSuccess(
            request,
            response,
            {
                book,
            },
        );
    } catch (error) {
        return handleControllerError(
            error,
            next,
        );
    }
}

/* =========================================================
   GET RELATED BOOKS

   GET /api/v1/books/:slug/related

   Supported query parameters:

   - limit
========================================================= */

export async function getRelatedBooksController(
    request,
    response,
    next,
) {
    try {
        const validated = validateRequest(
            validateGetRelatedBooksRequest,
            request,
        );

        const result = await getRelatedBooks(
            validated.params.slug,

            validated.query.limit,
        );

        const items = ensureCollection(
            result,
            'related books',
        );

        return sendSuccess(
            request,
            response,
            {
                items,
            },
        );
    } catch (error) {
        return handleControllerError(
            error,
            next,
        );
    }
}

/* =========================================================
   CONTROLLER ALIASES

   Alternative naming conventions for internal integration.
========================================================= */

export {
    listBooksController as getBooksController,

    listBookCategoriesController as getBookCategoriesController,
};

/* =========================================================
   DEFAULT CONTROLLER EXPORT
========================================================= */

const booksController = Object.freeze({
    listBooksController,

    getBooksController:
        listBooksController,

    listBookCategoriesController,

    getBookCategoriesController:
        listBookCategoriesController,

    getBookBySlugController,

    getBookByIdController,

    getRelatedBooksController,
});

export default booksController;
