import { z } from 'zod';

import {
    TEMPLATE_STATUSES,
    TEMPLATE_CATEGORIES,
} from '../shared/newsletter.constants.js';

import {
    isUnsignedId,
} from '../shared/newsletter.security.js';

import {
    newsletterContentSchema,
    newsletterDesignSchema,
} from '../shared/newsletter.renderer.js';

export const templateIdSchema = z.string()
    .refine(isUnsignedId, 'Invalid template identifier.');

export const revisionSchema = z.number()
    .int()
    .min(1)
    .max(4294967295);

const slugSchema = z.string()
    .trim()
    .min(1)
    .max(160)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const metadataSchema = z.object({
    name: z.string().trim().min(1).max(150),
    slug: slugSchema,
    description: z.string().trim().max(1000).nullable(),
    category: z.enum(TEMPLATE_CATEGORIES),
}).strict();

const contentSchema = z.object({
    subject: z.string()
        .trim()
        .max(255)
        .refine((value) => !/[\r\n]/.test(value)),

    previewText: z.string().trim().max(255).nullable(),

    content: newsletterContentSchema,

    design: newsletterDesignSchema.nullable(),

    changeSummary: z.string().trim().max(1000).nullable(),
}).strict();

export const createTemplateSchema = metadataSchema.extend({
    draft: contentSchema,
}).strict();

export const updateTemplateSchema = metadataSchema
    .partial()
    .extend({
        expectedRevision: revisionSchema,
    })
    .strict();

export const updateDraftSchema = contentSchema.extend({
    expectedRevision: revisionSchema,
    expectedDraftRevision: revisionSchema,
}).strict();

export const lifecycleSchema = z.object({
    expectedRevision: revisionSchema,
}).strict();

export const publishTemplateSchema = lifecycleSchema.extend({
    expectedDraftRevision: revisionSchema,
}).strict();

export const duplicateTemplateSchema = z.object({
    name: z.string().trim().min(1).max(150),
    slug: slugSchema,
}).strict();

export const listTemplatesSchema = z.object({
    page: z.coerce.number().int().min(1).max(10000).default(1),

    limit: z.coerce.number().int().min(1).max(100).default(25),

    status: z.enum(TEMPLATE_STATUSES).optional(),

    category: z.enum(TEMPLATE_CATEGORIES).optional(),

    search: z.string().trim().max(100).optional(),
}).strict();
