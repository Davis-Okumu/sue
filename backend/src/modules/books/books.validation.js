import { z } from 'zod';

/* =========================================================
   BOOKS VALIDATION CONFIGURATION
========================================================= */

export const BOOKS_VALIDATION_LIMITS = Object.freeze({
    DEFAULT_PAGE: 1,
    DEFAULT_LIMIT: 20,
    MAX_LIMIT: 100,
    MAX_PAGE: 100000,
    MAX_SEARCH_LENGTH: 200,
    MAX_SLUG_LENGTH: 255,
    MAX_IDENTIFIER_LENGTH: 100,
    MAX_AUTHOR_LENGTH: 200,
    MAX_FORMAT_LENGTH: 50,
    MAX_LANGUAGE_LENGTH: 50,
    MAX_PRICE: 999999999.99,
    DEFAULT_RELATED_LIMIT: 8,
    MAX_RELATED_LIMIT: 24,
});

export const BOOK_SORT_OPTIONS = Object.freeze([
    'featured',
    'newest',
    'bestselling',
    'price_asc',
    'price_desc',
    'title_asc',
    'title_desc',
]);

/* =========================================================
   INPUT NORMALIZATION HELPERS
========================================================= */

function normalizeOptionalText(value) {
    if (value === undefined) {
        return undefined;
    }

    if (typeof value !== 'string') {
        return value;
    }

    const normalized = value.trim();

    return normalized.length > 0
        ? normalized
        : undefined;
}

function normalizeOptionalNumber(value) {
    if (value === undefined) {
        return undefined;
    }

    if (typeof value === 'number') {
        return value;
    }

    if (typeof value !== 'string') {
        return value;
    }

    const normalized = value.trim();

    if (!normalized) {
        return undefined;
    }

    if (!/^\d+(?:\.\d+)?$/.test(normalized)) {
        return value;
    }

    return Number(normalized);
}

function normalizeOptionalBoolean(value) {
    if (value === undefined) {
        return undefined;
    }

    if (typeof value === 'boolean') {
        return value;
    }

    if (value === 1) {
        return true;
    }

    if (value === 0) {
        return false;
    }

    if (typeof value !== 'string') {
        return value;
    }

    const normalized = value.trim().toLowerCase();

    if (!normalized) {
        return undefined;
    }

    if (normalized === 'true' || normalized === '1') {
        return true;
    }

    if (normalized === 'false' || normalized === '0') {
        return false;
    }

    return value;
}

function normalizeOptionalLowercaseText(value) {
    const normalized = normalizeOptionalText(value);

    return typeof normalized === 'string'
        ? normalized.toLowerCase()
        : normalized;
}

/* =========================================================
   REUSABLE TEXT SCHEMAS
========================================================= */

const optionalSearchSchema = z.preprocess(
    normalizeOptionalText,
    z.string()
        .min(1)
        .max(BOOKS_VALIDATION_LIMITS.MAX_SEARCH_LENGTH)
        .optional(),
);

const optionalAuthorSchema = z.preprocess(
    normalizeOptionalText,
    z.string()
        .min(1)
        .max(BOOKS_VALIDATION_LIMITS.MAX_AUTHOR_LENGTH)
        .optional(),
);

const optionalFormatSchema = z.preprocess(
    normalizeOptionalLowercaseText,
    z.string()
        .min(1)
        .max(BOOKS_VALIDATION_LIMITS.MAX_FORMAT_LENGTH)
        .optional(),
);

const optionalLanguageSchema = z.preprocess(
    normalizeOptionalLowercaseText,
    z.string()
        .min(1)
        .max(BOOKS_VALIDATION_LIMITS.MAX_LANGUAGE_LENGTH)
        .optional(),
);

/* =========================================================
   SLUG VALIDATION
========================================================= */

export const bookSlugSchema = z.string()
    .trim()
    .toLowerCase()
    .min(1, 'Book slug is required.')
    .max(
        BOOKS_VALIDATION_LIMITS.MAX_SLUG_LENGTH,
        'Book slug is too long.',
    )
    .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        'Book slug contains invalid characters.',
    );

export const bookCategorySlugSchema = z.string()
    .trim()
    .toLowerCase()
    .min(1, 'Category slug is required.')
    .max(
        BOOKS_VALIDATION_LIMITS.MAX_SLUG_LENGTH,
        'Category slug is too long.',
    )
    .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        'Category slug contains invalid characters.',
    );

const optionalCategorySchema = z.preprocess(
    normalizeOptionalText,
    bookCategorySlugSchema.optional(),
);

/* =========================================================
   BOOK IDENTIFIER VALIDATION
========================================================= */

export const bookIdentifierSchema = z.preprocess(
    (value) => {
        if (
            typeof value === 'number'
            && Number.isSafeInteger(value)
            && value > 0
        ) {
            return String(value);
        }

        return value;
    },

    z.string()
        .trim()
        .min(1, 'Book identifier is required.')
        .max(
            BOOKS_VALIDATION_LIMITS.MAX_IDENTIFIER_LENGTH,
            'Book identifier is too long.',
        )
        .regex(
            /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/,
            'Book identifier contains invalid characters.',
        )
        .refine(
            (value) => {
                if (/^\d+$/.test(value)) {
                    return /[1-9]/.test(value);
                }

                return true;
            },
            {
                message: 'Book identifier must be valid.',
            },
        ),
);

/* =========================================================
   PAGINATION VALIDATION
========================================================= */

export const bookPageSchema = z.preprocess(
    normalizeOptionalNumber,

    z.number()
        .int('Page must be an integer.')
        .min(1, 'Page must be at least 1.')
        .max(
            BOOKS_VALIDATION_LIMITS.MAX_PAGE,
            'Page exceeds the maximum allowed value.',
        )
        .default(BOOKS_VALIDATION_LIMITS.DEFAULT_PAGE),
);

export const bookLimitSchema = z.preprocess(
    normalizeOptionalNumber,

    z.number()
        .int('Limit must be an integer.')
        .min(1, 'Limit must be at least 1.')
        .max(
            BOOKS_VALIDATION_LIMITS.MAX_LIMIT,
            'Limit exceeds the maximum allowed value.',
        )
        .default(BOOKS_VALIDATION_LIMITS.DEFAULT_LIMIT),
);

export const relatedBooksLimitSchema = z.preprocess(
    normalizeOptionalNumber,

    z.number()
        .int('Related books limit must be an integer.')
        .min(1, 'Related books limit must be at least 1.')
        .max(
            BOOKS_VALIDATION_LIMITS.MAX_RELATED_LIMIT,
            'Related books limit exceeds the maximum allowed value.',
        )
        .default(
            BOOKS_VALIDATION_LIMITS.DEFAULT_RELATED_LIMIT,
        ),
);

/* =========================================================
   PRICE VALIDATION
========================================================= */

const priceSchema = z.number()
    .finite('Price must be a finite number.')
    .min(0, 'Price cannot be negative.')
    .max(
        BOOKS_VALIDATION_LIMITS.MAX_PRICE,
        'Price exceeds the maximum allowed value.',
    )
    .refine(
        (value) => {
            const scaled = value * 100;

            return Math.abs(
                scaled - Math.round(scaled),
            ) < 0.0001;
        },
        {
            message: 'Price cannot exceed two decimal places.',
        },
    );

export const optionalBookPriceSchema = z.preprocess(
    normalizeOptionalNumber,
    priceSchema.optional(),
);

/* =========================================================
   BOOLEAN FILTER VALIDATION
========================================================= */

export const optionalBookBooleanSchema = z.preprocess(
    normalizeOptionalBoolean,
    z.boolean().optional(),
);

/* =========================================================
   SORTING VALIDATION
========================================================= */

export const bookSortSchema = z.preprocess(
    normalizeOptionalLowercaseText,

    z.enum(BOOK_SORT_OPTIONS)
        .default('featured'),
);

/* =========================================================
   BOOK LIST QUERY VALIDATION

   GET /books
========================================================= */

export const listBooksQuerySchema = z.object({
    page: bookPageSchema,

    limit: bookLimitSchema,

    search: optionalSearchSchema,

    category: optionalCategorySchema,

    author: optionalAuthorSchema,

    format: optionalFormatSchema,

    language: optionalLanguageSchema,

    minPrice: optionalBookPriceSchema,

    maxPrice: optionalBookPriceSchema,

    featured: optionalBookBooleanSchema,

    bestseller: optionalBookBooleanSchema,

    newArrival: optionalBookBooleanSchema,

    inStock: optionalBookBooleanSchema,

    sort: bookSortSchema,
})
    .strict()
    .superRefine((query, context) => {
        if (
            query.minPrice !== undefined
            && query.maxPrice !== undefined
            && query.minPrice > query.maxPrice
        ) {
            context.addIssue({
                code: 'custom',
                path: ['maxPrice'],
                message:
                    'Maximum price must be greater than or equal to minimum price.',
            });
        }
    });

/* =========================================================
   BOOK CATEGORY QUERY VALIDATION

   GET /books/categories
========================================================= */

export const listBookCategoriesQuerySchema = z.object({})
    .strict();

/* =========================================================
   BOOK CATEGORY PARAMETERS
========================================================= */

export const bookCategoryParamsSchema = z.object({
    category: bookCategorySlugSchema,
})
    .strict();

/* =========================================================
   BOOK SLUG PARAMETERS

   GET /books/:slug
========================================================= */

export const bookSlugParamsSchema = z.object({
    slug: bookSlugSchema,
})
    .strict();

/* =========================================================
   BOOK IDENTIFIER PARAMETERS

   GET /books/id/:id
========================================================= */

export const bookIdParamsSchema = z.object({
    id: bookIdentifierSchema,
})
    .strict();

/* =========================================================
   SINGLE BOOK QUERY VALIDATION
========================================================= */

export const getBookQuerySchema = z.object({})
    .strict();

/* =========================================================
   RELATED BOOK PARAMETERS

   GET /books/:slug/related
========================================================= */

export const relatedBooksParamsSchema = z.object({
    slug: bookSlugSchema,
})
    .strict();

/* =========================================================
   RELATED BOOK QUERY VALIDATION
========================================================= */

export const relatedBooksQuerySchema = z.object({
    limit: relatedBooksLimitSchema,
})
    .strict();

/* =========================================================
   COMPLETE REQUEST SCHEMAS
========================================================= */

export const listBooksRequestSchema = z.object({
    query: listBooksQuerySchema,
});

export const listBookCategoriesRequestSchema = z.object({
    query: listBookCategoriesQuerySchema,
});

export const getBookBySlugRequestSchema = z.object({
    params: bookSlugParamsSchema,

    query: getBookQuerySchema,
});

export const getBookByIdRequestSchema = z.object({
    params: bookIdParamsSchema,

    query: getBookQuerySchema,
});

export const getRelatedBooksRequestSchema = z.object({
    params: relatedBooksParamsSchema,

    query: relatedBooksQuerySchema,
});

/* =========================================================
   DIRECT VALIDATION FUNCTIONS
========================================================= */

export function validateListBooksQuery(query = {}) {
    return listBooksQuerySchema.parse(query);
}

export function validateListBookCategoriesQuery(query = {}) {
    return listBookCategoriesQuerySchema.parse(query);
}

export function validateBookCategoryParams(params = {}) {
    return bookCategoryParamsSchema.parse(params);
}

export function validateBookSlugParams(params = {}) {
    return bookSlugParamsSchema.parse(params);
}

export function validateBookIdParams(params = {}) {
    return bookIdParamsSchema.parse(params);
}

export function validateGetBookQuery(query = {}) {
    return getBookQuerySchema.parse(query);
}

export function validateRelatedBooksParams(params = {}) {
    return relatedBooksParamsSchema.parse(params);
}

export function validateRelatedBooksQuery(query = {}) {
    return relatedBooksQuerySchema.parse(query);
}

/* =========================================================
   COMPLETE REQUEST VALIDATION FUNCTIONS
========================================================= */

export function validateListBooksRequest(request = {}) {
    return listBooksRequestSchema.parse({
        query: request.query ?? {},
    });
}

export function validateListBookCategoriesRequest(
    request = {},
) {
    return listBookCategoriesRequestSchema.parse({
        query: request.query ?? {},
    });
}

export function validateGetBookBySlugRequest(request = {}) {
    return getBookBySlugRequestSchema.parse({
        params: request.params ?? {},
        query: request.query ?? {},
    });
}

export function validateGetBookByIdRequest(request = {}) {
    return getBookByIdRequestSchema.parse({
        params: request.params ?? {},
        query: request.query ?? {},
    });
}

export function validateGetRelatedBooksRequest(request = {}) {
    return getRelatedBooksRequestSchema.parse({
        params: request.params ?? {},
        query: request.query ?? {},
    });
}
