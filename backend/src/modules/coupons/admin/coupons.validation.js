import { z } from 'zod';

import { ApiError } from '../../../utils/api-error.js';

import {
    normalizeCouponCode,
    normalizeCouponId,
} from '../coupons.repository.js';

function normalizedSchema(normalizer, message) {
    return z.unknown().transform((value, context) => {
        try {
            return normalizer(value);
        } catch {
            context.addIssue({
                code: 'custom',
                message,
            });

            return z.NEVER;
        }
    });
}

const couponId = normalizedSchema(
    normalizeCouponId,
    'Invalid coupon identifier.',
);

const couponCode = normalizedSchema(
    normalizeCouponCode,
    'Invalid coupon code.',
);

const money = z.string()
    .regex(/^\d{1,10}(?:\.\d{1,2})?$/)
    .transform((value) => {
        const [whole, fraction = ''] = value.split('.');

        return `${BigInt(whole)}.${fraction.padEnd(2, '0')}`;
    });

const positiveMoney = money.refine(
    (value) => Number(value) > 0,
    'The discount must be greater than zero.',
);

const dateTime = z.string()
    .regex(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/,
        'Use a UTC timestamp such as 2026-12-01T09:00:00Z.',
    )
    .refine((value) => {
        const date = new Date(value);

        return Number.isFinite(date.getTime())
            && date.toISOString() === value.replace(
                'Z',
                '.000Z',
            )
            && Number(value.slice(0, 4)) >= 1000;
    }, 'Invalid calendar date.')
    .transform((value) => (
        value.replace('T', ' ').replace('Z', '')
    ));

function queryInteger(min, max, fallback) {
    return z.string()
        .regex(/^\d+$/)
        .transform(Number)
        .refine(
            (value) => (
                Number.isSafeInteger(value)
                && value >= min
                && value <= max
            ),
            'Invalid pagination value.',
        )
        .optional()
        .transform((value) => value ?? fallback);
}

const paginationFields = {
    page: queryInteger(1, 100000, 1),
    limit: queryInteger(1, 100, 25),
};

const couponFields = {
    code: couponCode,

    description: z.string()
        .trim()
        .max(500)
        .nullable(),

    discountType: z.enum([
        'percentage',
        'fixed',
    ]),

    discountValue: positiveMoney,

    minimumOrderAmount: money,

    usageLimit: z.number()
        .int()
        .min(1)
        .max(4294967295)
        .nullable(),

    startsAt: dateTime.nullable(),

    expiresAt: dateTime.nullable(),

    isActive: z.boolean(),
};

const createSchema = z.object({
    code: couponFields.code,

    description: couponFields.description
        .optional()
        .transform((value) => value ?? null),

    discountType: couponFields.discountType,

    discountValue: couponFields.discountValue,

    minimumOrderAmount:
        couponFields.minimumOrderAmount
            .optional()
            .transform((value) => value ?? '0.00'),

    usageLimit: couponFields.usageLimit
        .optional()
        .transform((value) => value ?? null),

    startsAt: couponFields.startsAt
        .optional()
        .transform((value) => value ?? null),

    expiresAt: couponFields.expiresAt
        .optional()
        .transform((value) => value ?? null),

    isActive: couponFields.isActive
        .optional()
        .transform((value) => value ?? false),
}).strict();

const updateSchema = z.object(couponFields)
    .partial()
    .strict()
    .refine(
        (value) => Object.keys(value).length > 0,
        'At least one field is required.',
    );

const listSchema = z.object({
    ...paginationFields,

    search: z.string()
        .trim()
        .max(100)
        .optional(),

    status: z.enum([
        'all',
        'active',
        'inactive',
        'scheduled',
        'expired',
        'exhausted',
    ]).optional().transform(
        (value) => value ?? 'all',
    ),

    discountType: z.enum([
        'percentage',
        'fixed',
    ]).optional(),

    sort: z.enum([
        'newest',
        'oldest',
        'code_asc',
        'most_used',
        'expiry',
    ]).optional().transform(
        (value) => value ?? 'newest',
    ),
}).strict();

const paramsSchema = z.object({
    couponId,
}).strict();

const statusSchema = z.object({
    isActive: z.boolean(),
}).strict();

const ordersSchema = z.object({
    ...paginationFields,

    status: z.enum([
        'pending_payment',
        'confirmed',
        'processing',
        'shipped',
        'delivered',
        'cancelled',
        'refunded',
    ]).optional(),
}).strict();

function parse(schema, value) {
    const result = schema.safeParse(value);

    if (!result.success) {
        throw new ApiError(
            422,
            'The coupon administration request is invalid.',
            {
                code: 'ADMIN_COUPON_VALIDATION_FAILED',

                details: result.error.issues.map(
                    (issue) => ({
                        field: issue.path.join('.'),
                        message: issue.message,
                    }),
                ),
            },
        );
    }

    return result.data;
}

function validate(location, schema, key) {
    return (req, res, next) => {
        try {
            req.adminCouponInput ??= {};

            req.adminCouponInput[key] = parse(
                schema,
                req[location],
            );

            next();
        } catch (error) {
            next(error);
        }
    };
}

export const validateCouponId = validate(
    'params',
    paramsSchema,
    'params',
);

export const validateCouponList = validate(
    'query',
    listSchema,
    'query',
);

export const validateCreateCoupon = validate(
    'body',
    createSchema,
    'body',
);

export const validateUpdateCoupon = validate(
    'body',
    updateSchema,
    'body',
);

export const validateCouponStatus = validate(
    'body',
    statusSchema,
    'body',
);

export const validateCouponOrders = validate(
    'query',
    ordersSchema,
    'query',
);
