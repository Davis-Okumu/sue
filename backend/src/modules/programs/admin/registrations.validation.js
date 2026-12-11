import { z } from 'zod';

import { ApiError } from '../../../utils/api-error.js';

const MAX_ID = 18446744073709551615n;

const identifier = z.string().refine(
    (value) =>
        /^[1-9]\d{0,19}$/.test(value) &&
        BigInt(value) <= MAX_ID,
    'Invalid identifier.',
);

const positiveInteger = (maximum, fallback) =>
    z.string()
        .regex(/^[1-9]\d{0,8}$/)
        .transform(Number)
        .refine((value) => value <= maximum)
        .optional()
        .transform((value) => value ?? fallback);

const registrationStatus = z.enum([
    'pending',
    'confirmed',
    'cancelled',
    'completed',
]);

const paymentStatus = z.enum([
    'unpaid',
    'pending',
    'paid',
    'failed',
    'refunded',
]);

const listSchema = z.object({
    search: z.string().trim().min(1).max(150).optional(),
    programId: identifier.optional(),
    customerId: identifier.optional(),
    status: registrationStatus.optional(),
    paymentStatus: paymentStatus.optional(),
    page: positiveInteger(100000, 1),
    limit: positiveInteger(100, 25),
    sort: z.enum([
        'newest',
        'oldest',
        'participant_asc',
        'participant_desc',
    ]).default('newest'),
}).strict();

const overviewSchema = z.object({
    programId: identifier.optional(),
}).strict();

const paramsSchema = z.object({
    registrationId: identifier,
}).strict();

const paymentsSchema = z.object({
    page: positiveInteger(100000, 1),
    limit: positiveInteger(100, 25),
}).strict();

const emptySchema = z.object({}).strict();

function parse(schema, input) {
    const result = schema.safeParse(input);

    if (!result.success) {
        throw ApiError.validation(
            result.error.issues.map((issue) => ({
                field: issue.path.join('.'),
                message: issue.message,
            })),
            'Invalid registration management request.',
        );
    }

    return result.data;
}

function middleware(handler) {
    return (req, res, next) => {
        try {
            handler(req);
            next();
        } catch (error) {
            next(error);
        }
    };
}

export const validateRegistrationList = middleware(
    (req) => {
        req.adminRegistrationQuery = parse(
            listSchema,
            req.query,
        );
    },
);

export const validateRegistrationOverview = middleware(
    (req) => {
        req.adminRegistrationQuery = parse(
            overviewSchema,
            req.query,
        );
    },
);

export const validateRegistrationId = middleware(
    (req) => {
        req.adminRegistrationParams = parse(
            paramsSchema,
            req.params,
        );
    },
);

export const validateRegistrationPayments = middleware(
    (req) => {
        req.adminRegistrationQuery = parse(
            paymentsSchema,
            req.query,
        );
    },
);

export const validateRegistrationAction = middleware(
    (req) => {
        parse(emptySchema, req.body ?? {});
        parse(emptySchema, req.query);
    },
);

export const validateRegistrationDetails = middleware(
    (req) => {
        parse(emptySchema, req.query);
    },
);
