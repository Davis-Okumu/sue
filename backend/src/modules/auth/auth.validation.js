import { z } from 'zod';

import {
    authConfig,
} from '../../config/env.js';

import {
    emailSchema,
    nameSchema,
} from '../../utils/validation.js';

import {
    validatePassword,
} from '../../utils/password.js';

// ==================================================
// VALIDATION CONSTANTS
// ==================================================

export const AUTH_VALIDATION_LIMITS = Object.freeze({
    nameMaxLength: 100,
    emailMaxLength: 254,
    phoneMaxLength: 30,
    legalVersionMaxLength: 50,

    passwordMinLength:
        authConfig.password.minLength,

    passwordMaxBytes: Math.min(
        authConfig.password.maxBytes,
        72,
    ),

    verificationCodeLength:
        authConfig.emailVerification.codeLength,

    resetTokenLength: 64,
});

// ==================================================
// PASSWORD VALIDATION
// ==================================================

export const newPasswordSchema = z
    .string()
    .min(
        AUTH_VALIDATION_LIMITS.passwordMinLength,
        {
            message:
                `Password must contain at least ${AUTH_VALIDATION_LIMITS.passwordMinLength} characters.`,
        },
    )
    .max(72, {
        message: 'Password exceeds the maximum allowed length.',
    })
    .superRefine((password, context) => {
        const result = validatePassword(password);

        if (!result.valid) {
            context.addIssue({
                code: 'custom',
                message: result.message,
            });
        }

        if (password.includes('\u0000')) {
            context.addIssue({
                code: 'custom',
                message:
                    'Password contains an unsupported character.',
            });
        }
    });

export const existingPasswordSchema = z
    .string()
    .min(1, {
        message: 'Password is required.',
    })
    .max(72, {
        message: 'Password exceeds the maximum allowed length.',
    })
    .superRefine((password, context) => {
        if (
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            context.addIssue({
                code: 'custom',
                message:
                    'Password exceeds the maximum allowed byte length.',
            });
        }

        if (password.includes('\u0000')) {
            context.addIssue({
                code: 'custom',
                message:
                    'Password contains an unsupported character.',
            });
        }
    });

// ==================================================
// CUSTOMER NAME VALIDATION
// ==================================================

export const authNameSchema = nameSchema
    .refine(
        (value) =>
            value.length <=
            AUTH_VALIDATION_LIMITS.nameMaxLength,
        {
            message:
                'Name must not exceed 100 characters.',
        },
    )
    .refine(
        (value) => !/[\p{Cc}\p{Cs}]/u.test(value),
        {
            message:
                'Name contains unsupported characters.',
        },
    );

// ==================================================
// EMAIL ADDRESS VALIDATION
// ==================================================

export const authEmailSchema = emailSchema
    .transform(
        (email) => email.trim().toLowerCase(),
    )
    .refine(
        (email) =>
            email.length <=
            AUTH_VALIDATION_LIMITS.emailMaxLength,
        {
            message:
                'Email address must not exceed 254 characters.',
        },
    );

// ==================================================
// PHONE NUMBER NORMALIZATION
// ==================================================

export function normalizeAuthPhoneNumber(value) {
    if (
        value === null
        || value === undefined
        || value === ''
    ) {
        return null;
    }

    if (typeof value !== 'string') {
        return value;
    }

    let phone = value
        .trim()
        .replace(/[\s().-]/gu, '');

    if (!phone) {
        return null;
    }

    // Convert international dialing prefixes.

    if (phone.startsWith('00')) {
        phone = `+${phone.slice(2)}`;
    }

    // Kenyan mobile numbers:
    // 07XXXXXXXX or 01XXXXXXXX.

    if (/^0[17][0-9]{8}$/u.test(phone)) {
        phone = `+254${phone.slice(1)}`;
    }

    // Kenyan numbers without the leading zero.

    if (/^[17][0-9]{8}$/u.test(phone)) {
        phone = `+254${phone}`;
    }

    // Kenyan numbers containing the country code
    // but missing the international plus prefix.

    if (/^254[17][0-9]{8}$/u.test(phone)) {
        phone = `+${phone}`;
    }

    return phone;
}

// ==================================================
// PHONE NUMBER VALIDATION
// ==================================================

export const phoneNumberSchema = z
    .string()
    .regex(
        /^\+[1-9][0-9]{7,14}$/u,
        {
            message:
                'Enter a valid international phone number.',
        },
    );

export const optionalPhoneSchema = z.preprocess(
    normalizeAuthPhoneNumber,
    phoneNumberSchema.nullable(),
);

// ==================================================
// LEGAL CONSENT VALIDATION
// ==================================================

export const acceptedTermsSchema = z.literal(
    true,
    {
        error:
            'You must accept the terms and conditions.',
    },
);

export const acceptedPrivacyPolicySchema =
    z.literal(
        true,
        {
            error:
                'You must accept the privacy policy.',
        },
    );

export const legalVersionSchema = z
    .string()
    .trim()
    .min(1, {
        message:
            'A legal document version is required.',
    })
    .max(
        AUTH_VALIDATION_LIMITS.legalVersionMaxLength,
        {
            message:
                'Legal document version is too long.',
        },
    )
    .refine(
        (value) => !/[\p{Cc}\p{Cs}]/u.test(value),
        {
            message:
                'Invalid legal document version.',
        },
    );

// ==================================================
// REGISTRATION VALIDATION
// ==================================================

export const registerSchema = z
    .object({
        firstName: authNameSchema,

        lastName: authNameSchema,

        email: authEmailSchema,

        phone: optionalPhoneSchema.optional(),

        password: newPasswordSchema,

        acceptedTerms: acceptedTermsSchema,

        acceptedPrivacyPolicy:
            acceptedPrivacyPolicySchema,

        termsVersion:
            legalVersionSchema.optional(),

        privacyPolicyVersion:
            legalVersionSchema.optional(),

        newsletterSubscribed:
            z.boolean().default(false),

        marketingEmails:
            z.boolean().default(false),

        marketingSms:
            z.boolean().default(false),
    })
    .strict()
    .superRefine((data, context) => {
        const hasTermsVersion =
            Boolean(data.termsVersion);

        const hasPrivacyVersion =
            Boolean(data.privacyPolicyVersion);

        // Legal document versions must be supplied
        // together when either version is present.

        if (
            hasTermsVersion
            && !hasPrivacyVersion
        ) {
            context.addIssue({
                code: 'custom',
                path: ['privacyPolicyVersion'],
                message:
                    'The privacy policy version is required.',
            });
        }

        if (
            hasPrivacyVersion
            && !hasTermsVersion
        ) {
            context.addIssue({
                code: 'custom',
                path: ['termsVersion'],
                message:
                    'The terms and conditions version is required.',
            });
        }

        // SMS marketing requires a valid phone number.

        if (
            data.marketingSms
            && !data.phone
        ) {
            context.addIssue({
                code: 'custom',
                path: ['phone'],
                message:
                    'A phone number is required for SMS marketing.',
            });
        }
    });

// ==================================================
// LOGIN VALIDATION
// ==================================================

export const loginSchema = z
    .object({
        email: authEmailSchema,

        password: existingPasswordSchema,

        rememberMe:
            z.boolean().default(false),
    })
    .strict();

// ==================================================
// EMAIL REQUEST VALIDATION
// ==================================================

export const emailRequestSchema = z
    .object({
        email: authEmailSchema,
    })
    .strict();

// ==================================================
// EMAIL VERIFICATION CODE VALIDATION
// ==================================================

const verificationCodePattern = new RegExp(
    `^[0-9]{${AUTH_VALIDATION_LIMITS.verificationCodeLength}}$`,
    'u',
);

export const verificationCodeSchema = z
    .string()
    .trim()
    .regex(
        verificationCodePattern,
        {
            message:
                `Enter a valid ${AUTH_VALIDATION_LIMITS.verificationCodeLength}-digit verification code.`,
        },
    );

// ==================================================
// VERIFY EMAIL REQUEST
// ==================================================

export const verifyEmailSchema = z
    .object({
        email: authEmailSchema,

        code: verificationCodeSchema,
    })
    .strict();

// ==================================================
// RESEND EMAIL VERIFICATION
// ==================================================

export const resendVerificationSchema =
    emailRequestSchema;

// ==================================================
// FORGOT PASSWORD
// ==================================================

export const forgotPasswordSchema =
    emailRequestSchema;

// ==================================================
// PASSWORD RESET TOKEN VALIDATION
// ==================================================

export const passwordResetTokenSchema = z
    .string()
    .length(
        AUTH_VALIDATION_LIMITS.resetTokenLength,
        {
            message:
                'Invalid password reset token.',
        },
    )
    .regex(
        /^[a-f0-9]{64}$/u,
        {
            message:
                'Invalid password reset token.',
        },
    );

// ==================================================
// RESET PASSWORD REQUEST
// ==================================================

export const resetPasswordSchema = z
    .object({
        token: passwordResetTokenSchema,

        password: newPasswordSchema,
    })
    .strict();

// ==================================================
// VALIDATE PASSWORD RESET TOKEN REQUEST
// ==================================================

export const resetTokenSchema = z
    .object({
        token: passwordResetTokenSchema,
    })
    .strict();

export const validateResetTokenSchema =
    resetTokenSchema;

// ==================================================
// AUTHENTICATED PASSWORD CHANGE
// ==================================================

export const changePasswordSchema = z
    .object({
        currentPassword:
            existingPasswordSchema,

        newPassword:
            newPasswordSchema,
    })
    .strict()
    .superRefine((data, context) => {
        if (
            data.currentPassword ===
            data.newPassword
        ) {
            context.addIssue({
                code: 'custom',
                path: ['newPassword'],
                message:
                    'Your new password must differ from your current password.',
            });
        }
    });

// ==================================================
// EMPTY AUTHENTICATION REQUEST
// ==================================================

export const emptyAuthBodySchema = z.preprocess(
    (value) => value === undefined ? {} : value,
    z.object({}).strict(),
);

// ==================================================
// SESSION REFRESH VALIDATION
// ==================================================

export const refreshSessionSchema =
    emptyAuthBodySchema;

// ==================================================
// LOGOUT VALIDATION
// ==================================================

export const logoutSchema =
    emptyAuthBodySchema;

// ==================================================
// LOGOUT ALL SESSIONS VALIDATION
// ==================================================

export const logoutAllSchema =
    emptyAuthBodySchema;

// ==================================================
// AUTHENTICATION QUERY VALIDATION
// ==================================================

export const emptyAuthQuerySchema = z
    .object({})
    .strict();

// ==================================================
// AUTHENTICATION SCHEMA REGISTRY
// ==================================================

export const AUTH_VALIDATION_SCHEMAS =
    Object.freeze({
        register:
            registerSchema,

        login:
            loginSchema,

        session:
            emptyAuthQuerySchema,

        refresh:
            refreshSessionSchema,

        logout:
            logoutSchema,

        logoutAll:
            logoutAllSchema,

        verifyEmail:
            verifyEmailSchema,

        resendVerification:
            resendVerificationSchema,

        forgotPassword:
            forgotPasswordSchema,

        resetPassword:
            resetPasswordSchema,

        validateResetToken:
            validateResetTokenSchema,

        changePassword:
            changePasswordSchema,
    });

// ==================================================
// SCHEMA LOOKUP
// ==================================================

export function getAuthValidationSchema(operation) {
    if (
        typeof operation !== 'string'
        || !Object.hasOwn(
            AUTH_VALIDATION_SCHEMAS,
            operation,
        )
    ) {
        throw new TypeError(
            'Unsupported authentication operation.',
        );
    }

    return AUTH_VALIDATION_SCHEMAS[operation];
}

// ==================================================
// PROGRAMMATIC VALIDATION
// ==================================================

export function validateAuthPayload(
    operation,
    payload,
) {
    const schema =
        getAuthValidationSchema(operation);

    return schema.safeParse(payload);
}

// ==================================================
// VALIDATION CONFIGURATION SUMMARY
// ==================================================

export function getAuthValidationConfiguration() {
    return {
        passwordMinLength:
            AUTH_VALIDATION_LIMITS.passwordMinLength,

        passwordMaxBytes:
            AUTH_VALIDATION_LIMITS.passwordMaxBytes,

        verificationCodeLength:
            AUTH_VALIDATION_LIMITS.verificationCodeLength,

        resetTokenLength:
            AUTH_VALIDATION_LIMITS.resetTokenLength,

        nameMaxLength:
            AUTH_VALIDATION_LIMITS.nameMaxLength,

        emailMaxLength:
            AUTH_VALIDATION_LIMITS.emailMaxLength,

        legalVersionMaxLength:
            AUTH_VALIDATION_LIMITS.legalVersionMaxLength,

        supportedOperations:
            Object.keys(AUTH_VALIDATION_SCHEMAS),

        strictRequestValidation: true,
    };
}

// ==================================================
// CENTRAL VALIDATION EXPORT
// ==================================================

export const authValidation = Object.freeze({
    registerSchema,

    loginSchema,

    emailRequestSchema,

    verifyEmailSchema,

    resendVerificationSchema,

    forgotPasswordSchema,

    resetPasswordSchema,

    resetTokenSchema,

    validateResetTokenSchema,

    changePasswordSchema,

    refreshSessionSchema,

    logoutSchema,

    logoutAllSchema,

    emptyAuthBodySchema,

    emptyAuthQuerySchema,

    newPasswordSchema,

    existingPasswordSchema,

    authNameSchema,

    authEmailSchema,

    phoneNumberSchema,

    optionalPhoneSchema,

    verificationCodeSchema,

    passwordResetTokenSchema,

    legalVersionSchema,

    acceptedTermsSchema,

    acceptedPrivacyPolicySchema,

    normalizeAuthPhoneNumber,

    getAuthValidationSchema,

    validateAuthPayload,

    getAuthValidationConfiguration,
});

export default authValidation;
