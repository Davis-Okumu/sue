import { z } from 'zod';

import {
    authConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    authNameSchema,
    optionalPhoneSchema,
    newPasswordSchema,
    existingPasswordSchema,
} from '../auth/auth.validation.js';

// ==================================================
// SHARED VALIDATION EXPORTS
// ==================================================

export {
    optionalPhoneSchema,
    newPasswordSchema,
    existingPasswordSchema,
};

// ==================================================
// CUSTOMER VALIDATION CONSTANTS
// ==================================================

export const CUSTOMER_VALIDATION_LIMITS = Object.freeze({
    firstNameMaxLength: 100,

    lastNameMaxLength: 100,

    phoneMaxLength: 30,

    languageMaxLength: 10,

    timezoneMaxLength: 100,

    currencyLength: 3,

    passwordMinLength:
        authConfig.password.minLength,

    passwordMaxBytes:
        Math.min(
            authConfig.password.maxBytes,
            72,
        ),

    sessionReferenceLength: 68,

    customerIdentifierMaxLength: 20,
});

export const CUSTOMER_VALIDATION_ERROR_CODES = Object.freeze({
    INVALID_PROFILE:
        'INVALID_CUSTOMER_PROFILE',

    INVALID_PREFERENCES:
        'INVALID_CUSTOMER_PREFERENCES',

    INVALID_PASSWORD:
        'INVALID_CUSTOMER_PASSWORD',

    INVALID_SESSION:
        'INVALID_CUSTOMER_SESSION',

    INVALID_IDENTIFIER:
        'INVALID_CUSTOMER_IDENTIFIER',

    UNSUPPORTED_OPERATION:
        'UNSUPPORTED_CUSTOMER_OPERATION',
});

export const SUPPORTED_CUSTOMER_CURRENCIES =
    Object.freeze([
        'KES',
    ]);

export const CUSTOMER_PROFILE_UPDATE_FIELDS =
    Object.freeze([
        'firstName',
        'lastName',
        'phone',
    ]);

export const CUSTOMER_PREFERENCE_UPDATE_FIELDS =
    Object.freeze([
        'newsletterSubscribed',
        'emailNotifications',
        'smsNotifications',
        'marketingEmails',
        'marketingSms',
        'orderNotifications',
        'programNotifications',
        'language',
        'timezone',
        'currency',
    ]);

const MAX_CUSTOMER_ID =
    18446744073709551615n;

const SESSION_REFERENCE_PATTERN =
    /^ses_[a-f0-9]{64}$/u;

// ==================================================
// INTERNAL VALIDATION HELPERS
// ==================================================

function hasDefinedFields(data) {
    return Object.values(data).some(
        (value) => value !== undefined,
    );
}

function removeUndefinedFields(data) {
    return Object.fromEntries(
        Object.entries(data).filter(
            ([, value]) => value !== undefined,
        ),
    );
}

// ==================================================
// CUSTOMER IDENTIFIER SCHEMA
// ==================================================

export const customerIdentifierSchema = z
    .union([
        z.string(),

        z.number()
            .int()
            .positive()
            .max(Number.MAX_SAFE_INTEGER),

        z.bigint()
            .positive(),
    ])
    .transform((value) => String(value))
    .refine(
        (value) => {
            if (
                !/^[1-9][0-9]{0,19}$/u.test(value)
            ) {
                return false;
            }

            return BigInt(value) <= MAX_CUSTOMER_ID;
        },
        {
            message:
                'Invalid customer identifier.',
        },
    );

// ==================================================
// CUSTOMER NAME SCHEMAS
// ==================================================

export const customerFirstNameSchema =
    authNameSchema;

export const customerLastNameSchema =
    authNameSchema;

// ==================================================
// CUSTOMER PHONE SCHEMA
// ==================================================

export const customerPhoneSchema =
    optionalPhoneSchema;

// ==================================================
// CUSTOMER PROFILE UPDATE SCHEMA
// ==================================================

/**
 * PATCH /api/v1/account/profile
 *
 * Supported fields:
 * - firstName
 * - lastName
 * - phone
 *
 * Email addresses, passwords, account status,
 * authentication versions and legal consent
 * cannot be changed through this endpoint.
 */

export const updateProfileSchema = z
    .object({
        firstName:
            customerFirstNameSchema.optional(),

        lastName:
            customerLastNameSchema.optional(),

        phone:
            customerPhoneSchema.optional(),
    })
    .strict()
    .refine(
        hasDefinedFields,
        {
            message:
                'Provide at least one profile change.',
        },
    )
    .transform(removeUndefinedFields);

// ==================================================
// BOOLEAN PREFERENCE SCHEMA
// ==================================================

export const booleanPreferenceSchema =
    z.boolean();

// ==================================================
// LANGUAGE PREFERENCE SCHEMA
// ==================================================

export const languagePreferenceSchema = z
    .string()
    .trim()
    .min(
        2,
        'A language identifier is required.',
    )
    .max(
        CUSTOMER_VALIDATION_LIMITS.languageMaxLength,
        'The language identifier is too long.',
    )
    .regex(
        /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/u,
        'Invalid language identifier.',
    )
    .transform((value, context) => {
        try {
            const language =
                Intl.getCanonicalLocales(value)[0];

            if (
                !language
                || language.length >
                CUSTOMER_VALIDATION_LIMITS
                    .languageMaxLength
            ) {
                context.addIssue({
                    code: 'custom',

                    message:
                        'Unsupported language identifier.',
                });

                return z.NEVER;
            }

            return language;
        } catch {
            context.addIssue({
                code: 'custom',

                message:
                    'Invalid language identifier.',
            });

            return z.NEVER;
        }
    });

// ==================================================
// TIMEZONE PREFERENCE SCHEMA
// ==================================================

export const timezonePreferenceSchema = z
    .string()
    .trim()
    .min(
        1,
        'A timezone is required.',
    )
    .max(
        CUSTOMER_VALIDATION_LIMITS.timezoneMaxLength,
        'The timezone identifier is too long.',
    )
    .transform((value, context) => {
        try {
            const timezone =
                new Intl.DateTimeFormat(
                    'en',
                    {
                        timeZone: value,
                    },
                ).resolvedOptions().timeZone;

            return timezone;
        } catch {
            context.addIssue({
                code: 'custom',

                message:
                    'Invalid or unsupported timezone.',
            });

            return z.NEVER;
        }
    });

// ==================================================
// CURRENCY PREFERENCE SCHEMA
// ==================================================

export const currencyPreferenceSchema = z
    .string()
    .trim()
    .length(
        CUSTOMER_VALIDATION_LIMITS.currencyLength,
        'Currency must be a three-letter code.',
    )
    .transform((value) => value.toUpperCase())
    .refine(
        (value) => {
            return SUPPORTED_CUSTOMER_CURRENCIES
                .includes(value);
        },
        {
            message:
                'The storefront currently supports Kenyan shillings only.',
        },
    );

// ==================================================
// CUSTOMER PREFERENCES UPDATE SCHEMA
// ==================================================

/**
 * PATCH /api/v1/account/preferences
 *
 * All fields are optional individually, but at
 * least one preference must be supplied.
 *
 * Boolean values are deliberately not coerced.
 * For example, "false" is not accepted as false.
 *
 * SMS eligibility is checked by the repository
 * against the customer's stored phone number.
 */

export const updatePreferencesSchema = z
    .object({
        newsletterSubscribed:
            booleanPreferenceSchema.optional(),

        emailNotifications:
            booleanPreferenceSchema.optional(),

        smsNotifications:
            booleanPreferenceSchema.optional(),

        marketingEmails:
            booleanPreferenceSchema.optional(),

        marketingSms:
            booleanPreferenceSchema.optional(),

        orderNotifications:
            booleanPreferenceSchema.optional(),

        programNotifications:
            booleanPreferenceSchema.optional(),

        language:
            languagePreferenceSchema.optional(),

        timezone:
            timezonePreferenceSchema.optional(),

        currency:
            currencyPreferenceSchema.optional(),
    })
    .strict()
    .refine(
        hasDefinedFields,
        {
            message:
                'Provide at least one preference change.',
        },
    )
    .transform(removeUndefinedFields);

// ==================================================
// CUSTOMER PASSWORD CHANGE SCHEMA
// ==================================================

/**
 * POST /api/v1/account/change-password
 *
 * The current password is validated as an existing
 * credential, not against the new password policy.
 *
 * The replacement password must satisfy the current
 * authentication password requirements.
 */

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
            data.currentPassword === data.newPassword
        ) {
            context.addIssue({
                code: 'custom',

                path: [
                    'newPassword',
                ],

                message:
                    'Your new password must be different from your current password.',
            });
        }
    });

// ==================================================
// PUBLIC SESSION REFERENCE SCHEMA
// ==================================================

/**
 * Public session references use the format:
 *
 * ses_ + 64 lowercase hexadecimal characters
 *
 * Actual session storage identifiers must never
 * be accepted as public session references.
 */

export const sessionReferenceSchema = z
    .string()
    .length(
        CUSTOMER_VALIDATION_LIMITS
            .sessionReferenceLength,

        'Invalid session reference length.',
    )
    .regex(
        SESSION_REFERENCE_PATTERN,

        'Invalid session reference.',
    );

// ==================================================
// SESSION ROUTE PARAMETERS
// ==================================================

/**
 * POST /api/v1/account/sessions/:id/revoke
 */

export const sessionIdSchema = z
    .object({
        id: sessionReferenceSchema,
    })
    .strict();

export const revokeSessionParamsSchema =
    sessionIdSchema;

// ==================================================
// CUSTOMER ROUTE PARAMETERS
// ==================================================

export const customerIdParamsSchema = z
    .object({
        id: customerIdentifierSchema,
    })
    .strict();

// ==================================================
// EMPTY REQUEST BODY SCHEMA
// ==================================================

/**
 * Used for operations that do not require
 * a request body.
 *
 * Undefined and an empty object are accepted.
 * Unexpected request properties are rejected.
 */

export const emptyCustomerBodySchema = z
    .preprocess(
        (value) => {
            return value === undefined
                ? {}
                : value;
        },

        z.object({}).strict(),
    );

// ==================================================
// EMPTY QUERY PARAMETERS
// ==================================================

export const emptyCustomerQuerySchema = z
    .object({})
    .strict();

// ==================================================
// ACCOUNT READ QUERY SCHEMAS
// ==================================================

export const getProfileQuerySchema =
    emptyCustomerQuerySchema;

export const getPreferencesQuerySchema =
    emptyCustomerQuerySchema;

export const getSessionsQuerySchema =
    emptyCustomerQuerySchema;

// ==================================================
// ACCOUNT ACTION BODY SCHEMAS
// ==================================================

export const revokeSessionBodySchema =
    emptyCustomerBodySchema;

export const resetPreferencesBodySchema =
    emptyCustomerBodySchema;

// ==================================================
// VALIDATION SCHEMA REGISTRY
// ==================================================

export const CUSTOMER_VALIDATION_SCHEMAS =
    Object.freeze({
        customerIdentifier:
            customerIdentifierSchema,

        updateProfile:
            updateProfileSchema,

        updatePreferences:
            updatePreferencesSchema,

        changePassword:
            changePasswordSchema,

        sessionReference:
            sessionReferenceSchema,

        sessionId:
            sessionIdSchema,

        revokeSessionParams:
            revokeSessionParamsSchema,

        customerIdParams:
            customerIdParamsSchema,

        getProfileQuery:
            getProfileQuerySchema,

        getPreferencesQuery:
            getPreferencesQuerySchema,

        getSessionsQuery:
            getSessionsQuerySchema,

        revokeSessionBody:
            revokeSessionBodySchema,

        resetPreferencesBody:
            resetPreferencesBodySchema,

        emptyBody:
            emptyCustomerBodySchema,

        emptyQuery:
            emptyCustomerQuerySchema,
    });

// ==================================================
// RESOLVE CUSTOMER VALIDATION SCHEMA
// ==================================================

export function getCustomerValidationSchema(
    operation,
) {
    if (
        typeof operation !== 'string'
        || !Object.hasOwn(
            CUSTOMER_VALIDATION_SCHEMAS,
            operation,
        )
    ) {
        throw ApiError.badRequest(
            'Unsupported customer validation operation.',

            CUSTOMER_VALIDATION_ERROR_CODES
                .UNSUPPORTED_OPERATION,
        );
    }

    return CUSTOMER_VALIDATION_SCHEMAS[
        operation
    ];
}

// ==================================================
// VALIDATION ERROR FORMATTING
// ==================================================

export function formatCustomerValidationErrors(
    error,
) {
    if (
        !error
        || !Array.isArray(error.issues)
    ) {
        return [];
    }

    return error.issues.map(
        (issue) => ({
            field:
                issue.path.length > 0
                    ? issue.path.join('.')
                    : 'request',

            code:
                issue.code,

            message:
                issue.message,
        }),
    );
}

// ==================================================
// VALIDATE CUSTOMER PAYLOAD
// ==================================================

/**
 * Allows services and internal operations to reuse
 * the same validation rules as the HTTP middleware.
 *
 * Validation failures use the standardized
 * ApiError validation response.
 */

export function validateCustomerPayload(
    operation,
    payload,
) {
    const schema =
        getCustomerValidationSchema(operation);

    const result =
        schema.safeParse(payload);

    if (!result.success) {
        throw ApiError.validation(
            formatCustomerValidationErrors(
                result.error,
            ),
        );
    }

    return result.data;
}

// ==================================================
// SAFE CUSTOMER PAYLOAD VALIDATION
// ==================================================

/**
 * Non-throwing validation helper.
 *
 * Returns normalized data or formatted errors.
 */

export function safeValidateCustomerPayload(
    operation,
    payload,
) {
    if (
        typeof operation !== 'string'
        || !Object.hasOwn(
            CUSTOMER_VALIDATION_SCHEMAS,
            operation,
        )
    ) {
        return {
            valid: false,

            data: null,

            errors: [
                {
                    field: 'operation',

                    code:
                        CUSTOMER_VALIDATION_ERROR_CODES
                            .UNSUPPORTED_OPERATION,

                    message:
                        'Unsupported customer validation operation.',
                },
            ],
        };
    }

    const schema =
        CUSTOMER_VALIDATION_SCHEMAS[operation];

    const result =
        schema.safeParse(payload);

    if (!result.success) {
        return {
            valid: false,

            data: null,

            errors:
                formatCustomerValidationErrors(
                    result.error,
                ),
        };
    }

    return {
        valid: true,

        data: result.data,

        errors: [],
    };
}

// ==================================================
// VALIDATION CONFIGURATION
// ==================================================

export function getCustomerValidationConfiguration() {
    return {
        limits: {
            ...CUSTOMER_VALIDATION_LIMITS,
        },

        profileFields: [
            ...CUSTOMER_PROFILE_UPDATE_FIELDS,
        ],

        preferenceFields: [
            ...CUSTOMER_PREFERENCE_UPDATE_FIELDS,
        ],

        supportedCurrencies: [
            ...SUPPORTED_CUSTOMER_CURRENCIES,
        ],

        sessionReference: {
            prefix: 'ses_',

            length:
                CUSTOMER_VALIDATION_LIMITS
                    .sessionReferenceLength,

            algorithm: 'HMAC-SHA256',
        },

        passwordPolicy: {
            minimumLength:
                CUSTOMER_VALIDATION_LIMITS
                    .passwordMinLength,

            maximumBytes:
                CUSTOMER_VALIDATION_LIMITS
                    .passwordMaxBytes,

            requiresCurrentPassword: true,

            requiresDifferentPassword: true,
        },

        strictObjects: true,

        rejectsUnknownFields: true,

        rejectsEmptyUpdates: true,

        booleanCoercionEnabled: false,

        emailChangesSupported: false,

        phoneRemovalSupported: true,

        phoneNormalizationSupported: true,

        registeredSchemas:
            Object.keys(
                CUSTOMER_VALIDATION_SCHEMAS,
            ),
    };
}

// ==================================================
// CENTRAL CUSTOMER VALIDATION EXPORT
// ==================================================

export const customersValidation = Object.freeze({
    customerIdentifierSchema,

    customerFirstNameSchema,

    customerLastNameSchema,

    customerPhoneSchema,

    optionalPhoneSchema,

    newPasswordSchema,

    existingPasswordSchema,

    updateProfileSchema,

    booleanPreferenceSchema,

    languagePreferenceSchema,

    timezonePreferenceSchema,

    currencyPreferenceSchema,

    updatePreferencesSchema,

    changePasswordSchema,

    sessionReferenceSchema,

    sessionIdSchema,

    revokeSessionParamsSchema,

    customerIdParamsSchema,

    emptyCustomerBodySchema,

    emptyCustomerQuerySchema,

    getProfileQuerySchema,

    getPreferencesQuerySchema,

    getSessionsQuerySchema,

    revokeSessionBodySchema,

    resetPreferencesBodySchema,

    getCustomerValidationSchema,

    formatCustomerValidationErrors,

    validateCustomerPayload,

    safeValidateCustomerPayload,

    getCustomerValidationConfiguration,
});

export default customersValidation;
