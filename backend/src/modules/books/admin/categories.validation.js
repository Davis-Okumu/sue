import { z } from 'zod';

import {
    textField,
    nullableText,
    slugField,
    imageUrlSchema,
    booleanQuerySchema,
    paginationFields,
} from './books.validation.js';

const categoryFields = {
    name: textField(150),

    slug: slugField(180).optional(),

    description:
        nullableText(15000).optional(),

    imageUrl:
        imageUrlSchema.nullable().optional(),

    isActive:
        z.boolean().optional(),

    sortOrder: z.number()
        .int()
        .min(0)
        .max(2147483647)
        .optional(),
};

export const createCategorySchema =
    z.object(categoryFields).strict();

export const updateCategorySchema =
    z.object(categoryFields)
        .partial()
        .strict()
        .refine(
            (value) => Object.keys(value).length > 0,
            'At least one field is required.',
        );

export const categoryStatusSchema = z.object({
    isActive: z.boolean(),
}).strict();

export const listCategoriesSchema = z.object({
    ...paginationFields,

    search: textField(180).optional(),

    isActive: booleanQuerySchema.optional(),

    sort: z.enum([
        'display_order',
        'name_asc',
        'name_desc',
        'newest',
        'oldest',
    ]).default('display_order'),
}).strict();
