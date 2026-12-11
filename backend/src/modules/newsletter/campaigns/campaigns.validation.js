import { z } from 'zod';

import {
    CAMPAIGN_STATUSES,
} from '../shared/newsletter.constants.js';

import {
    isUnsignedId,
} from '../shared/newsletter.security.js';

import {
    newsletterContentSchema,
    newsletterDesignSchema,
} from '../shared/newsletter.renderer.js';

export const campaignIdSchema = z.string()
    .refine(isUnsignedId, 'Invalid campaign identifier.');

const revisionSchema = z.number()
    .int()
    .min(1)
    .max(4294967295);

const nullableId = campaignIdSchema.nullable();

const emailSchema = z.string()
    .trim()
    .max(254)
    .email()
    .nullable();

const subjectSchema = z.string()
    .trim()
    .max(255)
    .refine((value) => !/[\r\n]/.test(value));

const timezoneSchema = z.string()
    .trim()
    .max(64)
    .refine((value) => {
        try {
            new Intl.DateTimeFormat('en', {
                timeZone: value,
            });

            return true;
        } catch {
            return false;
        }
    }, 'Invalid scheduling timezone.');

const campaignFields = z.object({
    name: z.string().trim().min(1).max(150),

    description: z.string()
        .trim()
        .max(1000)
        .nullable()
        .default(null),

    templateId: nullableId.default(null),

    templateVersionId: nullableId.default(null),

    subject: subjectSchema.default(''),

    previewText: z.string()
        .trim()
        .max(255)
        .nullable()
        .default(null),

    content: newsletterContentSchema
        .nullable()
        .default(null),

    design: newsletterDesignSchema
        .nullable()
        .default(null),

    senderName: z.string()
        .trim()
        .min(1)
        .max(150)
        .refine((value) => !/[\r\n]/.test(value))
        .nullable()
        .default(null),

    senderEmail: emailSchema.default(null),

    replyToEmail: emailSchema.default(null),

    audienceType: z.enum([
        'all_eligible',
        'segment',
    ]).default('all_eligible'),

    segmentId: nullableId.default(null),

    deliveryMode: z.enum([
        'immediate',
        'scheduled',
    ]).default('immediate'),

    scheduledAt: z.string()
        .datetime({ offset: true })
        .nullable()
        .default(null),

    scheduleTimezone: timezoneSchema
        .nullable()
        .default(null),
}).strict();

function validateRelationships(value, ctx) {
    const hasTemplate = value.templateId !== null;
    const hasVersion = value.templateVersionId !== null;

    if (hasTemplate !== hasVersion) {
        ctx.addIssue({
            code: 'custom',
            path: ['templateVersionId'],
            message: 'Template and version must be selected together.',
        });
    }

    if (
        value.audienceType === 'segment'
        && !value.segmentId
    ) {
        ctx.addIssue({
            code: 'custom',
            path: ['segmentId'],
            message: 'An audience segment is required.',
        });
    }

    if (
        value.audienceType === 'all_eligible'
        && value.segmentId !== null
    ) {
        ctx.addIssue({
            code: 'custom',
            path: ['segmentId'],
            message: 'This audience must not reference a segment.',
        });
    }

    if (value.deliveryMode === 'immediate') {
        if (
            value.scheduledAt !== null
            || value.scheduleTimezone !== null
        ) {
            ctx.addIssue({
                code: 'custom',
                path: ['scheduledAt'],
                message: 'Immediate campaigns cannot contain scheduling data.',
            });
        }
    }

    if (value.deliveryMode === 'scheduled') {
        if (!value.scheduledAt || !value.scheduleTimezone) {
            ctx.addIssue({
                code: 'custom',
                path: ['scheduledAt'],
                message: 'A scheduled date and timezone are required.',
            });
        } else if (
            new Date(value.scheduledAt).getTime() <= Date.now()
        ) {
            ctx.addIssue({
                code: 'custom',
                path: ['scheduledAt'],
                message: 'The scheduled date must be in the future.',
            });
        }
    }
}

export const createCampaignSchema =
    campaignFields.superRefine(validateRelationships);

export const updateCampaignSchema =
    campaignFields.extend({
        expectedRevision: revisionSchema,
    }).strict().superRefine(validateRelationships);

export const duplicateCampaignSchema = z.object({
    name: z.string().trim().min(1).max(150),
}).strict();

export const campaignLifecycleSchema = z.object({
    expectedRevision: revisionSchema,
}).strict();

export const cancelCampaignSchema = z.object({
    expectedRevision: revisionSchema,

    reason: z.string()
        .trim()
        .min(1)
        .max(1000),
}).strict();

export const listCampaignsSchema = z.object({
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

    status: z.enum(CAMPAIGN_STATUSES).optional(),

    campaignType: z.enum([
        'regular',
        'automated',
    ]).optional(),

    search: z.string()
        .trim()
        .max(100)
        .optional(),
}).strict();

export const testEmailSchema = z.object({
    expectedRevision: revisionSchema,

    recipient: z.string()
        .trim()
        .max(254)
        .email(),
}).strict();
