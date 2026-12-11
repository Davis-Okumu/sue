import { z } from 'zod';

import {
    identifierSchema,
    slugSchema,
    searchSchema,
    booleanQuerySchema,
    positiveInteger,
    emptySchema,
    validateBlogInput,
} from './blog.validation.js';

const categoryFields = {
    name: z.string().trim().min(1).max(150),

    slug: slugSchema.optional(),

    description: z.string()
        .trim()
        .max(10000)
        .nullable()
        .optional(),
};

const createSchema = z.object({
    ...categoryFields,
    isActive: z.boolean().default(true),
}).strict();

const updateSchema = z.object(categoryFields)
    .partial()
    .strict()
    .refine(
        (value) => Object.keys(value).length > 0,
        'At least one field is required.',
    );

const listSchema = z.object({
    search: searchSchema,
    active: booleanQuerySchema.optional(),

    page: positiveInteger(100000, 1),
    limit: positiveInteger(100, 25),

    sort: z.enum([
        'name_asc',
        'name_desc',
        'newest',
        'oldest',
        'article_count',
    ]).default('name_asc'),
}).strict();

const paramsSchema = z.object({
    categoryId: identifierSchema,
}).strict();

const statusSchema = z.object({
    isActive: z.boolean(),
}).strict();

export const validateBlogCategoryList = validateBlogInput(
    listSchema,
    'query',
    'adminBlogCategoryQuery',
);

export const validateBlogCategoryId = validateBlogInput(
    paramsSchema,
    'params',
    'adminBlogCategoryParams',
);

export const validateCreateBlogCategory = validateBlogInput(
    createSchema,
    'body',
    'adminBlogCategoryInput',
);

export const validateUpdateBlogCategory = validateBlogInput(
    updateSchema,
    'body',
    'adminBlogCategoryInput',
);

export const validateBlogCategoryStatus = validateBlogInput(
    statusSchema,
    'body',
    'adminBlogCategoryInput',
);

export const validateEmptyCategoryQuery = validateBlogInput(
    emptySchema,
    'query',
    'adminBlogCategoryQuery',
);

export const validateEmptyCategoryBody = validateBlogInput(
    emptySchema,
    'body',
    'adminBlogCategoryInput',
);
