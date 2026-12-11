import { z } from 'zod';

import {
    ApiError,
} from '../../../utils/api-error.js';

export const identifierSchema = z.string()
    .regex(/^[0-9]{1,20}$/)
    .refine((value) => {
        const id = BigInt(value);

        return id > 0n
            && id <= 18446744073709551615n;
    })
    .transform((value) => BigInt(value).toString());

export function textField(maximum) {
    return z.string()
        .trim()
        .min(1)
        .max(maximum);
}

export function nullableText(maximum) {
    return textField(maximum).nullable();
}

export function slugField(maximum) {
    return z.string()
        .trim()
        .toLowerCase()
        .max(maximum)
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
}

export const imageUrlSchema = z.string()
    .trim()
    .min(1)
    .max(1000)
    .refine((value) => {
        try {
            if (
                value.startsWith('/')
                && !value.startsWith('//')
                && !/[\\\u0000-\u0020]/.test(value)
            ) {
                return true;
            }

            const url = new URL(value);

            return ['https:', 'http:'].includes(
                url.protocol,
            )
                && !url.username
                && !url.password;
        } catch {
            return false;
        }
    }, 'Invalid image URL.');

export const priceSchema = z.string()
    .regex(/^\d{1,10}(?:\.\d{1,2})?$/)
    .transform((value) => {
        const [whole, fraction = ''] =
            value.split('.');

        return `${BigInt(whole)}.${fraction.padEnd(2, '0')}`;
    });

export const bookStatusSchema = z.enum([
    'draft',
    'published',
    'archived',
]);

export const booleanQuerySchema = z.enum([
    'true',
    'false',
]).transform((value) => value === 'true');

export function integerQuery(
    minimum,
    maximum,
    fallback,
) {
    return z.string()
        .regex(/^\d+$/)
        .transform(Number)
        .pipe(
            z.number()
                .int()
                .min(minimum)
                .max(maximum),
        )
        .optional()
        .transform((value) => value ?? fallback);
}

export const paginationFields = {
    page: integerQuery(1, 10001, 1),
    limit: integerQuery(1, 100, 25),
};

const publicationDateSchema = z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => {
        const date = new Date(
            `${value}T00:00:00.000Z`,
        );

        return Number.isFinite(date.getTime())
            && value >= '1000-01-01'
            && date.toISOString().slice(0, 10) === value;
    });

const bookFields = {
    categoryId: identifierSchema.nullable().optional(),

    title: textField(255),

    slug: slugField(255).optional(),

    author: textField(255),

    isbn: z.string()
        .trim()
        .min(1)
        .max(20)
        .regex(/^[0-9Xx-]+$/)
        .transform((value) =>
            value.replaceAll('-', '').toUpperCase(),
        )
        .pipe(
            z.string().regex(
                /^(?:\d{9}[\dX]|\d{13})$/,
            ),
        )
        .nullable()
        .optional(),

    shortDescription:
        nullableText(1000).optional(),

    description:
        nullableText(15000).optional(),

    price: priceSchema,

    compareAtPrice:
        priceSchema.nullable().optional(),

    coverImage:
        imageUrlSchema.nullable().optional(),

    images: z.array(imageUrlSchema)
        .max(20)
        .nullable()
        .optional(),

    publisher:
        nullableText(255).optional(),

    publicationDate:
        publicationDateSchema.nullable().optional(),

    pageCount: z.number()
        .int()
        .min(1)
        .max(4294967295)
        .nullable()
        .optional(),

    language: textField(80).optional(),

    format: nullableText(80).optional(),

    isFeatured: z.boolean().optional(),
};

export const createBookSchema =
    z.object(bookFields).strict();

export const updateBookSchema =
    z.object(bookFields)
        .partial()
        .strict()
        .refine(
            (value) => Object.keys(value).length > 0,
            'At least one field is required.',
        );

export const bookStatusUpdateSchema = z.object({
    status: bookStatusSchema,
}).strict();

export const bookFeaturedUpdateSchema = z.object({
    isFeatured: z.boolean(),
}).strict();

export const listBooksSchema = z.object({
    ...paginationFields,

    search: textField(255).optional(),

    categoryId: identifierSchema.optional(),

    status: bookStatusSchema.optional(),

    featured: booleanQuerySchema.optional(),

    inStock: booleanQuerySchema.optional(),

    minPrice: priceSchema.optional(),

    maxPrice: priceSchema.optional(),

    sort: z.enum([
        'newest',
        'oldest',
        'title_asc',
        'title_desc',
        'price_asc',
        'price_desc',
        'stock_asc',
        'stock_desc',
    ]).default('newest'),
}).strict().refine(
    (value) =>
        value.minPrice === undefined
        || value.maxPrice === undefined
        || Number(value.minPrice) <= Number(value.maxPrice),

    'Minimum price cannot exceed maximum price.',
);

export const idParamsSchema = z.object({
    id: identifierSchema,
}).strict();

export function validateAdminRequest({
    params,
    query,
    body,
} = {}) {
    return function validate(req, _res, next) {
        try {
            req.adminInput = {
                params: params
                    ? params.parse(req.params ?? {})
                    : {},

                query: query
                    ? query.parse(req.query ?? {})
                    : {},

                body: body
                    ? body.parse(req.body ?? {})
                    : {},
            };

            return next();
        } catch (error) {
            if (error instanceof z.ZodError) {
                return next(
                    ApiError.validation(
                        error.issues.map((issue) => ({
                            field: issue.path.join('.'),
                            message: issue.message,
                            code: issue.code,
                        })),
                    ),
                );
            }

            return next(error);
        }
    };
}
