import { z } from 'zod';

import { ApiError } from '../../../utils/api-error.js';

const identifierSchema = z.string().refine(
    (value) =>
        /^[1-9]\d{0,19}$/u.test(value)
        && BigInt(value) <= 18446744073709551615n,
    'Invalid subscriber identifier.',
);

const statusSchema = z.enum([
    'pending',
    'subscribed',
    'unsubscribed',
]);

function integerQuery(minimum, maximum, fallback) {
    return z.string()
        .regex(/^\d+$/u)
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

const emptySchema = z.object({}).strict();

const subscriberParamsSchema = z.object({
    id: identifierSchema,
}).strict();

const subscriberListSchema = z.object({
    page: integerQuery(1, 10000, 1),

    pageSize: integerQuery(1, 100, 25),

    status: statusSchema.optional(),

    search: z.string()
        .trim()
        .max(100)
        .refine(
            (value) => !/[\u0000-\u001f\u007f]/u.test(value),
            'Invalid search value.',
        )
        .optional(),
}).strict();

const exportQuerySchema = z.object({
    limit: integerQuery(1, 5000, 1000),

    afterId: identifierSchema.optional(),
}).strict();

function parse(schema, value) {
    const result = schema.safeParse(value);

    if (!result.success) {
        throw ApiError.badRequest(
            'Invalid newsletter request.',
            'ADMIN_NEWSLETTER_VALIDATION_FAILED',
            result.error.issues.map((issue) => ({
                field: issue.path.join('.'),
                message: issue.message,
            })),
        );
    }

    return result.data;
}

function validator({
    query = emptySchema,
    params = emptySchema,
    body = emptySchema,
} = {}) {
    return function validate(req, res, next) {
        try {
            req.adminNewsletterInput = {
                query: parse(query, req.query ?? {}),
                params: parse(params, req.params ?? {}),
                body: parse(body, req.body ?? {}),
            };

            next();
        } catch (error) {
            next(error);
        }
    };
}

export const validateNewsletterOverview = validator();

export const validateNewsletterList = validator({
    query: subscriberListSchema,
});

export const validateNewsletterDetails = validator({
    params: subscriberParamsSchema,
});

export const validateNewsletterDelivery = validator({
    params: subscriberParamsSchema,
});

export const validateNewsletterExport = validator({
    query: exportQuerySchema,
});

export const validateNewsletterUnsubscribe = validator({
    params: subscriberParamsSchema,
});
