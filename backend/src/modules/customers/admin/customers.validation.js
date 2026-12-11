import { z } from 'zod';

import {
    ApiError,
} from '../../../utils/api-error.js';

export const CUSTOMER_STATUSES = Object.freeze([
    'active',
    'suspended',
    'inactive',
]);

const identifierSchema = z.string().refine(
    (value) => (
        /^[1-9][0-9]{0,19}$/.test(value)
        && BigInt(value) <= 18446744073709551615n
    ),
    {
        message: 'Invalid customer identifier.',
    },
);

function integerQuery(defaultValue, maximum) {
    return z.string()
        .regex(/^[1-9][0-9]*$/)
        .transform(Number)
        .pipe(
            z.number()
                .int()
                .min(1)
                .max(maximum),
        )
        .optional()
        .transform(
            (value) => value ?? defaultValue,
        );
}

const paginationFields = {
    page: integerQuery(1, 100000),
    limit: integerQuery(25, 100),
};

const customerListSchema = z.object({
    ...paginationFields,

    search: z.string()
        .trim()
        .max(200)
        .optional(),

    status: z.enum([
        'active',
        'suspended',
        'inactive',
    ]).optional(),

    emailVerified: z.enum([
        'true',
        'false',
    ]).optional(),

    sort: z.enum([
        'newest',
        'oldest',
        'name_asc',
        'name_desc',
        'recent_login',
        'most_orders',
    ]).default('newest'),
}).strict();

const historySchema = z.object({
    ...paginationFields,
}).strict();

const emptyQuerySchema = z.object({}).strict();

const statusSchema = z.object({
    status: z.enum([
        'active',
        'suspended',
        'inactive',
    ]),

    expectedStatus: z.enum([
        'active',
        'suspended',
        'inactive',
    ]),
}).strict();

function parse(schema, value) {
    const result = schema.safeParse(value);

    if (!result.success) {
        throw ApiError.validation(
            result.error.issues.map((issue) => ({
                field: issue.path.join('.'),
                message: issue.message,
                code: issue.code,
            })),
        );
    }

    return result.data;
}

function addPagination(options) {
    return {
        ...options,

        offset:
            (options.page - 1) * options.limit,
    };
}

export function validateCustomerId(value) {
    return parse(identifierSchema, value);
}

export function validateCustomerList(query) {
    return addPagination(
        parse(customerListSchema, query),
    );
}

export function validateCustomerHistory(query) {
    return addPagination(
        parse(historySchema, query),
    );
}

export function validateCustomerOverview(query) {
    return parse(emptyQuerySchema, query);
}

export function validateCustomerStatus(body) {
    return parse(statusSchema, body);
}
