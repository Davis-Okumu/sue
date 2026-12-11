import {
    z,
} from 'zod';

import {
    ApiError,
} from '../../../utils/api-error.js';

const passwordInput = z.string()
    .min(1)
    .max(72)
    .refine(
        (value) => Buffer.byteLength(value, 'utf8') <= 72,
        'Password exceeds the supported byte length.',
    );

export const adminLoginSchema = z.object({
    email: z.string()
        .trim()
        .max(254)
        .email()
        .transform((value) => value.toLowerCase()),

    password: passwordInput,
}).strict();

export const adminChangePasswordSchema = z.object({
    currentPassword: passwordInput,

    newPassword: passwordInput.refine(
        (value) => value.length >= 12,
        'Use at least 12 characters.',
    ),
}).strict();

function validateBody(schema) {
    return function validateAdminBody(req, _res, next) {
        const result = schema.safeParse(req.body);

        if (!result.success) {
            return next(
                ApiError.badRequest(
                    'Please provide valid authentication information.',
                    'ADMIN_VALIDATION_ERROR',
                    result.error.issues.map((issue) => ({
                        field: issue.path.join('.'),
                        message: issue.message,
                    })),
                ),
            );
        }

        req.adminInput = result.data;

        return next();
    };
}

export const validateAdminLogin =
    validateBody(adminLoginSchema);

export const validateAdminChangePassword =
    validateBody(adminChangePasswordSchema);
