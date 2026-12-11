import { z } from 'zod';

import { ApiError } from '../../utils/api-error.js';

import {
    ACCOUNT_LIMITS,
    ADMIN_STATUSES,
} from './account.constants.js';

const name = z.string()
    .trim()
    .min(1)
    .max(ACCOUNT_LIMITS.maximumNameLength);

const password = z.string()
    .min(1)
    .max(72)
    .refine(
        (value) => Buffer.byteLength(value, 'utf8') <= 72,
        'Password exceeds the supported byte length.',
    );

export const accountIdSchema = z.string()
    .regex(/^[1-9][0-9]{0,19}$/)
    .refine(
        (value) => {
            try {
                return BigInt(value) <= 18446744073709551615n;
            } catch {
                return false;
            }
        },
        'Invalid identifier.',
    );

export const accountPaginationSchema = z.object({
    page: z.coerce.number()
        .int()
        .min(1)
        .max(ACCOUNT_LIMITS.maximumPage)
        .default(1),

    limit: z.coerce.number()
        .int()
        .min(1)
        .max(ACCOUNT_LIMITS.maximumPageSize)
        .default(ACCOUNT_LIMITS.defaultPageSize),
}).strict();

export const administratorListSchema =
    accountPaginationSchema.extend({
        status: z.enum(ADMIN_STATUSES).optional(),
        search: z.string().trim().max(100).optional(),
    });

export const profileUpdateSchema = z.object({
    firstName: name,
    lastName: name,
}).strict();

export const currentPasswordSchema = z.object({
    currentPassword: password,
}).strict();

export const administratorCreateSchema = z.object({
    firstName: name,
    lastName: name,

    email: z.string()
        .trim()
        .max(254)
        .email()
        .transform((value) => value.toLowerCase()),

    password: password.refine(
        (value) => value.length >= 12,
        'Use at least 12 characters.',
    ),

    currentPassword: password,
}).strict();

export const administratorStatusSchema = z.object({
    status: z.enum(ADMIN_STATUSES),
    expectedStatus: z.enum(ADMIN_STATUSES),
    currentPassword: password,
}).strict();

export function parseAccountInput(schema, input) {
    const result = schema.safeParse(input);

    if (!result.success) {
        throw ApiError.badRequest(
            'Invalid account management information.',
            'ACCOUNT_VALIDATION_ERROR',
            result.error.issues.map((issue) => ({
                field: issue.path.join('.'),
                message: issue.message,
            })),
        );
    }

    return result.data;
}
