import { z } from 'zod';

import {
    isUnsignedId,
} from '../shared/newsletter.security.js';

export const audienceIdSchema = z.string()
    .refine(isUnsignedId, 'Invalid identifier.');

export const revisionSchema = z.number()
    .int()
    .min(1)
    .max(4294967295);

const versionSchema = z.string()
    .trim()
    .min(1)
    .max(50);

const dateConditionSchema = z.object({
    field: z.enum([
        'subscribedAt',
        'createdAt',
        'consentAcceptedAt',
    ]),

    operator: z.enum([
        'onOrAfter',
        'before',
    ]),

    value: z.string().datetime(),
}).strict();

const versionConditionSchema = z.object({
    field: z.enum([
        'consentVersion',
        'privacyPolicyVersion',
    ]),

    operator: z.enum([
        'equals',
        'in',
    ]),

    value: z.union([
        versionSchema,
        z.array(versionSchema).min(1).max(20),
    ]),
}).strict().superRefine((condition, ctx) => {
    const array = Array.isArray(condition.value);

    if (
        (condition.operator === 'equals' && array)
        || (condition.operator === 'in' && !array)
    ) {
        ctx.addIssue({
            code: 'custom',
            path: ['value'],
            message: 'Invalid value for the selected operator.',
        });
    }
});

export const audienceRulesSchema = z.object({
    match: z.enum(['all', 'any']),

    conditions: z.array(
        z.union([
            dateConditionSchema,
            versionConditionSchema,
        ]),
    ).max(20),
}).strict();

const metadataSchema = z.object({
    name: z.string()
        .trim()
        .min(1)
        .max(150),

    slug: z.string()
        .trim()
        .min(1)
        .max(160)
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),

    description: z.string()
        .trim()
        .max(1000)
        .nullable()
        .default(null),
}).strict();

export const createSegmentSchema = metadataSchema.extend({
    segmentType: z.enum(['static', 'dynamic']),

    rules: audienceRulesSchema
        .nullable()
        .default(null),
}).strict().superRefine((input, ctx) => {
    if (
        input.segmentType === 'static'
        && input.rules !== null
    ) {
        ctx.addIssue({
            code: 'custom',
            path: ['rules'],
            message: 'Static segments cannot contain dynamic rules.',
        });
    }

    if (
        input.segmentType === 'dynamic'
        && input.rules === null
    ) {
        ctx.addIssue({
            code: 'custom',
            path: ['rules'],
            message: 'Dynamic segment rules are required.',
        });
    }
});

export const updateSegmentSchema = metadataSchema
    .partial()
    .extend({
        expectedRevision: revisionSchema,

        rules: audienceRulesSchema
            .nullable()
            .optional(),
    })
    .strict();

export const lifecycleSchema = z.object({
    expectedRevision: revisionSchema,
}).strict();

export const membershipSchema = z.object({
    expectedRevision: revisionSchema,

    subscriberIds: z.array(audienceIdSchema)
        .min(1)
        .max(100)
        .refine(
            (ids) => new Set(ids).size === ids.length,
            'Duplicate subscriber identifiers are not allowed.',
        ),
}).strict();

export const paginationSchema = z.object({
    page: z.coerce.number()
        .int()
        .min(1)
        .max(10000)
        .default(1),

    limit: z.coerce.number()
        .int()
        .min(1)
        .max(100)
        .default(25),
}).strict();

export const listSegmentsSchema = paginationSchema.extend({
    status: z.enum([
        'draft',
        'active',
        'archived',
    ]).optional(),

    segmentType: z.enum([
        'static',
        'dynamic',
    ]).optional(),

    search: z.string()
        .trim()
        .max(100)
        .optional(),
}).strict();

export const previewAudienceSchema = z.object({
    audienceType: z.enum([
        'all_eligible',
        'segment',
    ]),

    segmentId: audienceIdSchema
        .nullable()
        .default(null),
}).strict().superRefine((input, ctx) => {
    if (
        input.audienceType === 'segment'
        && input.segmentId === null
    ) {
        ctx.addIssue({
            code: 'custom',
            path: ['segmentId'],
            message: 'A segment is required.',
        });
    }

    if (
        input.audienceType === 'all_eligible'
        && input.segmentId !== null
    ) {
        ctx.addIssue({
            code: 'custom',
            path: ['segmentId'],
            message: 'Unexpected segment identifier.',
        });
    }
});
