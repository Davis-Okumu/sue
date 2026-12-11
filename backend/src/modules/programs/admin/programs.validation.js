import { z } from 'zod';

import { ApiError } from '../../../utils/api-error.js';

export const PROGRAM_STATUSES = Object.freeze([
    'draft',
    'published',
    'coming_soon',
    'completed',
    'cancelled',
    'archived',
]);

export const DELIVERY_FORMATS = Object.freeze([
    'online',
    'in_person',
    'hybrid',
]);

const identifier = z.string().refine(
    (value) =>
        /^[1-9]\d{0,19}$/.test(value) &&
        BigInt(value) <= 18446744073709551615n,
    'Invalid program identifier.',
);

const nullableText = (max) =>
    z.string().trim().min(1).max(max).nullable();

const positiveInteger = z.number()
    .int()
    .min(1)
    .max(4294967295);

const slug = z.string()
    .trim()
    .min(1)
    .max(180)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const money = z.string()
    .regex(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/)
    .transform((value) => {
        const [whole, fraction = ''] = value.split('.');
        return `${whole}.${fraction.padEnd(2, '0')}`;
    });

const dateTime = z.string()
    .datetime({ offset: true })
    .refine(
        (value) => {
            const date = new Date(value);

            return Number.isFinite(date.getTime()) &&
                date.getUTCFullYear() >= 1000 &&
                date.getUTCFullYear() <= 9999;
        },
        'Invalid date and time.',
    )
    .transform((value) =>
        new Date(value)
            .toISOString()
            .slice(0, 19)
            .replace('T', ' '),
    )
    .nullable();

const imageUrl = z.string()
    .trim()
    .max(1000)
    .refine((value) => {
        if (
            value.startsWith('/') &&
            !value.startsWith('//') &&
            !value.includes('\\')
        ) {
            return true;
        }

        try {
            const url = new URL(value);

            return ['http:', 'https:'].includes(url.protocol) &&
                !url.username &&
                !url.password;
        } catch {
            return false;
        }
    }, 'Invalid image URL.')
    .nullable();

const contentArray = z.array(
    z.union([
        z.string().trim().min(1).max(2000),
        z.object({
            title: z.string().trim().min(1).max(255),
            description: z.string().trim().max(2000).optional(),
            duration: z.string().trim().max(100).optional(),
        }).strict(),
    ]),
).max(50).nullable();

const programFields = z.object({
    title: z.string().trim().min(1).max(255),
    slug: slug.optional(),

    category: nullableText(150).optional(),
    shortDescription: nullableText(1000).optional(),
    description: nullableText(15000).optional(),
    facilitator: nullableText(255).optional(),
    imageUrl: imageUrl.optional(),

    deliveryFormat: z.enum(DELIVERY_FORMATS).optional(),
    location: nullableText(255).optional(),
    durationMinutes: positiveInteger.nullable().optional(),

    startAt: dateTime.optional(),
    endAt: dateTime.optional(),

    price: money.optional(),
    currency: z.literal('KES').optional(),
    capacity: positiveInteger.nullable().optional(),

    benefits: contentArray.optional(),
    curriculum: contentArray.optional(),
}).strict();

const createSchema = programFields;

const updateSchema = programFields
    .partial()
    .refine(
        (value) => Object.keys(value).length > 0,
        'At least one field is required.',
    );

const pageNumber = (defaultValue, max) =>
    z.string()
        .regex(/^[1-9]\d{0,8}$/)
        .transform(Number)
        .refine((value) => value <= max)
        .optional()
        .transform((value) => value ?? defaultValue);

const booleanQuery = z.enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional();

const listSchema = z.object({
    search: z.string().trim().max(200).optional(),
    category: z.string().trim().max(150).optional(),

    status: z.enum(PROGRAM_STATUSES).optional(),
    deliveryFormat: z.enum(DELIVERY_FORMATS).optional(),

    featured: booleanQuery,
    registrationOpen: booleanQuery,

    page: pageNumber(1, 100000),
    limit: pageNumber(25, 100),

    sort: z.enum([
        'newest',
        'oldest',
        'title_asc',
        'title_desc',
        'start_asc',
        'price_asc',
        'price_desc',
    ]).default('newest'),
}).strict();

const statusSchema = z.object({
    status: z.enum(PROGRAM_STATUSES),
}).strict();

const featuredSchema = z.object({
    isFeatured: z.boolean(),
}).strict();

const registrationSchema = z.object({
    registrationOpen: z.boolean(),
}).strict();

function validate(schema, source, target) {
    return (req, res, next) => {
        const result = schema.safeParse(req[source]);

        if (!result.success) {
            return next(
                ApiError.badRequest(
                    'Invalid program request.',
                    'INVALID_ADMIN_PROGRAM_REQUEST',
                    result.error.issues.map((issue) => ({
                        field: issue.path.join('.'),
                        message: issue.message,
                    })),
                ),
            );
        }

        req[target] = result.data;
        return next();
    };
}

export const validateProgramId = validate(
    z.object({ programId: identifier }).strict(),
    'params',
    'adminProgramParams',
);

export const validateListPrograms = validate(
    listSchema,
    'query',
    'adminProgramQuery',
);

export const validateCreateProgram = validate(
    createSchema,
    'body',
    'adminProgramInput',
);

export const validateUpdateProgram = validate(
    updateSchema,
    'body',
    'adminProgramInput',
);

export const validateProgramStatus = validate(
    statusSchema,
    'body',
    'adminProgramInput',
);

export const validateProgramFeatured = validate(
    featuredSchema,
    'body',
    'adminProgramInput',
);

export const validateProgramRegistration = validate(
    registrationSchema,
    'body',
    'adminProgramInput',
);
