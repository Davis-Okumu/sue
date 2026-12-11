import { z } from 'zod';

import { ApiError } from '../../../utils/api-error.js';

const MAX_ID = 18446744073709551615n;

export const identifierSchema = z.string().refine(
    (value) =>
        /^[1-9]\d{0,19}$/.test(value) &&
        BigInt(value) <= MAX_ID,
    'Invalid identifier.',
);

export const slugSchema = z.string()
    .trim()
    .min(1)
    .max(180)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export function positiveInteger(maximum, fallback) {
    return z.string()
        .regex(/^[1-9]\d{0,8}$/)
        .transform(Number)
        .refine((value) => value <= maximum)
        .optional()
        .transform((value) => value ?? fallback);
}

export const booleanQuerySchema = z.enum([
    'true',
    'false',
]).transform((value) => value === 'true');

export const searchSchema = z.string()
    .trim()
    .min(1)
    .max(150)
    .optional();

export const statusSchema = z.enum([
    'draft',
    'published',
    'archived',
]);

const imageSchema = z.string()
    .trim()
    .max(1000)
    .refine((value) => {
        if (
            value.startsWith('/') &&
            !value.startsWith('//') &&
            !value.includes('\\') &&
            !/[\u0000-\u0020]/.test(value)
        ) {
            return true;
        }

        try {
            const url = new URL(value);

            return (
                ['http:', 'https:'].includes(url.protocol) &&
                !url.username &&
                !url.password
            );
        } catch {
            return false;
        }
    }, 'Invalid image URL.')
    .nullable();

const publicationDateSchema = z.string()
    .datetime({ offset: true })
    .refine((value) => {
        const date = new Date(value);

        return (
            Number.isFinite(date.getTime()) &&
            date.getUTCFullYear() >= 1000 &&
            date.getUTCFullYear() <= 9999
        );
    }, 'Invalid publication date.');

const articleFields = {
    categoryId: identifierSchema.nullable().optional(),

    title: z.string().trim().min(1).max(255),

    slug: slugSchema.optional(),

    author: z.string().trim().min(1).max(255),

    excerpt: z.string()
        .trim()
        .max(5000)
        .nullable()
        .optional(),

    content: z.string()
        .trim()
        .max(200000)
        .refine(
            (value) => !/[<>]/.test(value),
            'Article content must be plain text.',
        ),

    imageUrl: imageSchema.optional(),

    tags: z.array(
        z.string().trim().min(1).max(80),
    ).max(30).optional(),

    readingTimeMinutes: z.number()
        .int()
        .min(1)
        .max(1440)
        .nullable()
        .optional(),
};

const createSchema = z.object({
    ...articleFields,
    content: articleFields.content.default(''),
}).strict();

const updateSchema = z.object(articleFields)
    .partial()
    .strict()
    .refine(
        (value) => Object.keys(value).length > 0,
        'At least one field is required.',
    );

const listSchema = z.object({
    search: searchSchema,
    categoryId: identifierSchema.optional(),
    status: statusSchema.optional(),
    featured: booleanQuerySchema.optional(),

    page: positiveInteger(100000, 1),
    limit: positiveInteger(100, 25),

    sort: z.enum([
        'newest',
        'oldest',
        'title_asc',
        'title_desc',
        'recently_updated',
    ]).default('newest'),
}).strict();

const paramsSchema = z.object({
    articleId: identifierSchema,
}).strict();

const publicationSchema = z.object({
    status: statusSchema,
    publishedAt: publicationDateSchema.optional(),
}).strict().refine(
    (value) =>
        value.publishedAt === undefined ||
        value.status === 'published',
    'Publication date requires published status.',
);

const featuredSchema = z.object({
    isFeatured: z.boolean(),
}).strict();

export const emptySchema = z.object({}).strict();

export function parseAdminBlogInput(schema, input) {
    const result = schema.safeParse(input);

    if (!result.success) {
        throw ApiError.validation(
            result.error.issues.map((issue) => ({
                field: issue.path.join('.'),
                message: issue.message,
            })),
            'Invalid blog management request.',
        );
    }

    return result.data;
}

export function validateBlogInput(schema, source, destination) {
    return (req, res, next) => {
        try {
            req[destination] = parseAdminBlogInput(
                schema,
                req[source] ?? {},
            );

            next();
        } catch (error) {
            next(error);
        }
    };
}

export const validateBlogList = validateBlogInput(
    listSchema,
    'query',
    'adminBlogQuery',
);

export const validateBlogArticleId = validateBlogInput(
    paramsSchema,
    'params',
    'adminBlogParams',
);

export const validateCreateBlogArticle = validateBlogInput(
    createSchema,
    'body',
    'adminBlogInput',
);

export const validateUpdateBlogArticle = validateBlogInput(
    updateSchema,
    'body',
    'adminBlogInput',
);

export const validateBlogPublication = validateBlogInput(
    publicationSchema,
    'body',
    'adminBlogInput',
);

export const validateBlogFeatured = validateBlogInput(
    featuredSchema,
    'body',
    'adminBlogInput',
);

export const validateEmptyBlogQuery = validateBlogInput(
    emptySchema,
    'query',
    'adminBlogQuery',
);
