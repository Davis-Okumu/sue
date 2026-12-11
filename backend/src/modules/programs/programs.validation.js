import { z } from 'zod';

import {
    PROGRAMS_REPOSITORY_LIMITS,
    PROGRAM_SORT_OPTIONS,
    PROGRAM_DELIVERY_FORMATS,
    PROGRAM_STATUSES,
    PROGRAM_REGISTRATION_STATUSES,
    PROGRAM_PAYMENT_STATUSES,
} from './programs.repository.js';

/* =========================================================
   SUE — PROGRAMS VALIDATION

   File:
   src/modules/programs/programs.validation.js

   Responsibilities:
   - Public program query validation
   - Program identifiers
   - Pagination
   - Programme discovery filters
   - Registration payload validation
   - Customer registration history
   - Cancellation validation
   - Sandbox payment request validation
   - Request normalization
   - Validation error formatting
========================================================= */

/* =========================================================
   VALIDATION LIMITS
========================================================= */

export const PROGRAMS_VALIDATION_LIMITS = Object.freeze({
    DEFAULT_PAGE:
        PROGRAMS_REPOSITORY_LIMITS.DEFAULT_PAGE,

    DEFAULT_LIMIT:
        PROGRAMS_REPOSITORY_LIMITS.DEFAULT_LIMIT,

    MAX_PAGE:
        PROGRAMS_REPOSITORY_LIMITS.MAX_PAGE,

    MAX_LIMIT:
        PROGRAMS_REPOSITORY_LIMITS.MAX_LIMIT,

    DEFAULT_RELATED_LIMIT:
        PROGRAMS_REPOSITORY_LIMITS.DEFAULT_RELATED_LIMIT,

    MAX_RELATED_LIMIT:
        PROGRAMS_REPOSITORY_LIMITS.MAX_RELATED_LIMIT,

    MAX_SEARCH_LENGTH: 200,

    MAX_SLUG_LENGTH: 255,

    MAX_CATEGORY_LENGTH: 150,

    MAX_LOCATION_LENGTH: 255,

    MAX_DURATION_LENGTH: 50,

    MAX_DURATION_MINUTES: 4294967295,

    MAX_PRICE: 9999999999.99,

    MAX_FIRST_NAME_LENGTH: 80,

    MAX_LAST_NAME_LENGTH: 80,

    MAX_EMAIL_LENGTH: 254,

    MAX_PHONE_LENGTH: 15,

    MAX_POLICY_VERSION_LENGTH: 50,

    MAX_REGISTRATION_REFERENCE_LENGTH: 50,

    MAX_CANCELLATION_REASON_LENGTH: 500,

    MAX_PAYMENT_REFERENCE_LENGTH: 100,

    MAX_IDEMPOTENCY_KEY_LENGTH: 128,

    MAX_UNSIGNED_BIGINT:
        PROGRAMS_REPOSITORY_LIMITS.MAX_UNSIGNED_BIGINT,
});

/* =========================================================
   SUPPORTED ENUMERATIONS
========================================================= */

export {
    PROGRAM_SORT_OPTIONS,

    PROGRAM_DELIVERY_FORMATS,

    PROGRAM_STATUSES,

    PROGRAM_REGISTRATION_STATUSES,

    PROGRAM_PAYMENT_STATUSES,
};

export const PROGRAM_REGISTRATION_SORT_OPTIONS =
    Object.freeze([
        'newest',
        'oldest',
    ]);

export const PROGRAM_PAYMENT_METHODS =
    Object.freeze([
        'sandbox',
        'mpesa',
    ]);

export const PROGRAM_PAYMENT_TRANSACTION_STATUSES =
    Object.freeze([
        'pending',
        'completed',
        'failed',
        'cancelled',
        'refunded',
    ]);

/* =========================================================
   QUERY ALIASES

   Canonical names match the frontend API contract
   and repository filter names.
========================================================= */

export const PROGRAM_QUERY_ALIASES = Object.freeze({
    pageSize: 'limit',

    query: 'search',

    q: 'search',

    categorySlug: 'category',

    format: 'deliveryFormat',

    delivery_format: 'deliveryFormat',

    isFeatured: 'featured',

    is_featured: 'featured',

    open: 'registrationOpen',

    registration_open: 'registrationOpen',

    sortBy: 'sort',

    min_price: 'minPrice',

    max_price: 'maxPrice',
});

export const REGISTRATION_QUERY_ALIASES =
    Object.freeze({
        pageSize: 'limit',

        query: 'search',

        q: 'search',

        sortBy: 'sort',

        payment_status: 'paymentStatus',

        program_id: 'programId',
    });

export const REGISTRATION_BODY_ALIASES =
    Object.freeze({
        first_name: 'firstName',

        last_name: 'lastName',
    });

export const PAYMENT_BODY_ALIASES =
    Object.freeze({
        paymentMethod: 'method',
    });

/* =========================================================
   GENERAL VALIDATION HELPERS
========================================================= */

function isPlainObject(value) {
    if (
        value === null
        || typeof value !== 'object'
        || Array.isArray(value)
    ) {
        return false;
    }

    const prototype =
        Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype
        || prototype === null
    );
}

function isEmptyValue(value) {
    return (
        value === undefined
        || value === null
        || (
            typeof value === 'string'
            && value.trim() === ''
        )
    );
}

function normalizeOptionalValue(value) {
    return isEmptyValue(value)
        ? undefined
        : value;
}

function normalizeTrimmedText(value) {
    return typeof value === 'string'
        ? value.trim()
        : value;
}

function normalizeLowercaseText(value) {
    return typeof value === 'string'
        ? value.trim().toLowerCase()
        : value;
}

function removeUndefinedProperties(value) {
    return Object.fromEntries(
        Object.entries(value).filter(
            ([, item]) => item !== undefined,
        ),
    );
}

/* =========================================================
   OBJECT ALIAS NORMALIZATION

   Rejects:
   - Repeated query values
   - Nested objects
   - Conflicting aliases
   - Prototype-related property names
========================================================= */

const FORBIDDEN_PROPERTY_NAMES = new Set([
    '__proto__',

    'prototype',

    'constructor',
]);

function normalizeAliasedObject(
    input,
    aliases = {},
    context,
) {
    if (input === undefined) {
        return {};
    }

    if (!isPlainObject(input)) {
        context.addIssue({
            code: 'custom',

            message:
                'Expected an object.',
        });

        return z.NEVER;
    }

    const result = Object.create(null);

    for (
        const [key, value]
        of Object.entries(input)
    ) {
        if (
            FORBIDDEN_PROPERTY_NAMES.has(key)
        ) {
            context.addIssue({
                code: 'custom',

                path: [key],

                message:
                    'Unsupported property.',
            });

            continue;
        }

        if (
            Array.isArray(value)
            || (
                value !== null
                && typeof value === 'object'
            )
        ) {
            context.addIssue({
                code: 'custom',

                path: [key],

                message:
                    'Only a single scalar value is permitted.',
            });

            continue;
        }

        const canonicalKey =
            Object.hasOwn(aliases, key)
                ? aliases[key]
                : key;

        if (
            Object.hasOwn(
                result,
                canonicalKey,
            )
        ) {
            const previous =
                result[canonicalKey];

            if (!Object.is(previous, value)) {
                context.addIssue({
                    code: 'custom',

                    path: [canonicalKey],

                    message:
                        'Conflicting values were supplied.',
                });
            }

            continue;
        }

        result[canonicalKey] = value;
    }

    return {
        ...result,
    };
}

function createAliasedSchema(
    schema,
    aliases = {},
) {
    return z.preprocess(
        (input, context) =>
            normalizeAliasedObject(
                input,
                aliases,
                context,
            ),

        schema,
    );
}

/* =========================================================
   INTEGER NORMALIZATION

   Avoids unsafe coercion of:
   - Booleans
   - Arrays
   - Empty strings
   - Scientific notation
   - Decimal strings
========================================================= */

function normalizeIntegerInput(value) {
    if (typeof value === 'number') {
        return value;
    }

    if (typeof value !== 'string') {
        return value;
    }

    const text = value.trim();

    if (!/^\d+$/.test(text)) {
        return value;
    }

    return Number(text);
}

function createPositiveIntegerSchema({
    minimum = 1,

    maximum,

    defaultValue,

    label,
}) {
    const schema = z.number()
        .int({
            message:
                `${label} must be an integer.`,
        })
        .min(minimum, {
            message:
                `${label} must be at least ${minimum}.`,
        })
        .max(maximum, {
            message:
                `${label} cannot exceed ${maximum}.`,
        });

    return z.preprocess(
        (value) => {
            if (isEmptyValue(value)) {
                return defaultValue;
            }

            return normalizeIntegerInput(
                value,
            );
        },

        schema,
    );
}

/* =========================================================
   PAGINATION SCHEMAS
========================================================= */

export const programPageSchema =
    createPositiveIntegerSchema({
        minimum: 1,

        maximum:
            PROGRAMS_VALIDATION_LIMITS.MAX_PAGE,

        defaultValue:
            PROGRAMS_VALIDATION_LIMITS.DEFAULT_PAGE,

        label: 'Page',
    });

export const programLimitSchema =
    createPositiveIntegerSchema({
        minimum: 1,

        maximum:
            PROGRAMS_VALIDATION_LIMITS.MAX_LIMIT,

        defaultValue:
            PROGRAMS_VALIDATION_LIMITS.DEFAULT_LIMIT,

        label: 'Limit',
    });

export const relatedProgramsLimitSchema =
    createPositiveIntegerSchema({
        minimum: 1,

        maximum:
            PROGRAMS_VALIDATION_LIMITS.MAX_RELATED_LIMIT,

        defaultValue:
            PROGRAMS_VALIDATION_LIMITS.DEFAULT_RELATED_LIMIT,

        label: 'Related programs limit',
    });

/* =========================================================
   BOOLEAN NORMALIZATION

   Accepted:
   true, false, 1, 0,
   "true", "false", "1", "0"

   Does not use Boolean(value), because
   Boolean("false") evaluates to true.
========================================================= */

function normalizeBooleanInput(value) {
    if (isEmptyValue(value)) {
        return undefined;
    }

    if (
        value === true
        || value === 1
    ) {
        return true;
    }

    if (
        value === false
        || value === 0
    ) {
        return false;
    }

    if (typeof value === 'string') {
        const text = value
            .trim()
            .toLowerCase();

        if (
            text === 'true'
            || text === '1'
        ) {
            return true;
        }

        if (
            text === 'false'
            || text === '0'
        ) {
            return false;
        }
    }

    return value;
}

export const optionalProgramBooleanSchema =
    z.preprocess(
        normalizeBooleanInput,

        z.boolean().optional(),
    );

/* =========================================================
   OPTIONAL TEXT SCHEMA
========================================================= */

function createOptionalTextSchema(
    maximum,
    label,
) {
    return z.preprocess(
        (value) => {
            if (isEmptyValue(value)) {
                return undefined;
            }

            return normalizeTrimmedText(
                value,
            );
        },

        z.string()
            .min(1)
            .max(maximum, {
                message:
                    `${label} cannot exceed ${maximum} characters.`,
            })
            .refine(
                (value) =>
                    !/[\u0000-\u001F\u007F]/u.test(
                        value,
                    ),

                {
                    message:
                        `${label} contains unsupported characters.`,
                },
            )
            .optional(),
    );
}

/* =========================================================
   SEARCH SCHEMAS
========================================================= */

export const programSearchSchema =
    createOptionalTextSchema(
        PROGRAMS_VALIDATION_LIMITS.MAX_SEARCH_LENGTH,

        'Search',
    );

export const requiredProgramSearchSchema =
    z.string()
        .trim()
        .min(1, {
            message:
                'A search term is required.',
        })
        .max(
            PROGRAMS_VALIDATION_LIMITS.MAX_SEARCH_LENGTH,
        )
        .refine(
            (value) =>
                !/[\u0000-\u001F\u007F]/u.test(
                    value,
                ),

            {
                message:
                    'Search contains unsupported characters.',
            },
        );

/* =========================================================
   CATEGORY AND LOCATION SCHEMAS
========================================================= */

export const programCategorySchema =
    createOptionalTextSchema(
        PROGRAMS_VALIDATION_LIMITS.MAX_CATEGORY_LENGTH,

        'Program category',
    );

export const programLocationSchema =
    createOptionalTextSchema(
        PROGRAMS_VALIDATION_LIMITS.MAX_LOCATION_LENGTH,

        'Program location',
    );

/* =========================================================
   DELIVERY FORMAT NORMALIZATION
========================================================= */

function normalizeDeliveryFormat(value) {
    if (isEmptyValue(value)) {
        return undefined;
    }

    if (typeof value !== 'string') {
        return value;
    }

    const format = value
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, '_');

    const aliases = {
        inperson: 'in_person',

        virtual: 'online',
    };

    return Object.hasOwn(aliases, format)
        ? aliases[format]
        : format;
}

export const programDeliveryFormatSchema =
    z.preprocess(
        normalizeDeliveryFormat,

        z.enum(
            PROGRAM_DELIVERY_FORMATS,
        ).optional(),
    );

/* =========================================================
   PROGRAM SORT SCHEMA
========================================================= */

export const programSortSchema =
    z.preprocess(
        (value) => {
            if (isEmptyValue(value)) {
                return 'featured';
            }

            return normalizeLowercaseText(
                value,
            );
        },

        z.enum(PROGRAM_SORT_OPTIONS),
    );

/* =========================================================
   PROGRAM STATUS SCHEMA

   Intended for trusted service operations.

   Public catalogue requests do not accept
   arbitrary program statuses.
========================================================= */

export const programStatusSchema =
    z.preprocess(
        normalizeLowercaseText,

        z.enum(PROGRAM_STATUSES),
    );

/* =========================================================
   PRICE NORMALIZATION

   Database:
   DECIMAL(12,2)

   Maximum:
   9,999,999,999.99
========================================================= */

function normalizePriceInput(value) {
    if (isEmptyValue(value)) {
        return undefined;
    }

    if (typeof value === 'number') {
        return value;
    }

    if (typeof value !== 'string') {
        return value;
    }

    const text = value.trim();

    if (
        !/^\d+(?:\.\d{1,2})?$/.test(text)
    ) {
        return value;
    }

    return Number(text);
}

export const programPriceSchema =
    z.preprocess(
        normalizePriceInput,

        z.number()
            .finite()
            .min(0, {
                message:
                    'Price cannot be negative.',
            })
            .max(
                PROGRAMS_VALIDATION_LIMITS.MAX_PRICE,

                {
                    message:
                        'Price exceeds the supported maximum.',
                },
            )
            .refine(
                (value) =>
                    /^\d+(?:\.\d{1,2})?$/.test(
                        String(value),
                    ),

                {
                    message:
                        'Price must have no more than two decimal places.',
                },
            )
            .optional(),
    );

/* =========================================================
   DURATION NORMALIZATION

   Accepted examples:
   - 60
   - "60"
   - "60 minutes"
   - "2 hours"
   - "1 day"
   - "3 weeks"

   Output:
   Canonical integer-minute string.

   This matches parseDurationFilter()
   in programs.repository.js.
========================================================= */

function normalizeDurationInput(
    value,
    context,
) {
    if (isEmptyValue(value)) {
        return undefined;
    }

    if (
        typeof value !== 'string'
        && typeof value !== 'number'
    ) {
        context.addIssue({
            code: 'custom',

            message:
                'Duration must be a number or a duration expression.',
        });

        return z.NEVER;
    }

    const text = String(value)
        .trim()
        .toLowerCase();

    if (
        text.length
        > PROGRAMS_VALIDATION_LIMITS.MAX_DURATION_LENGTH
    ) {
        context.addIssue({
            code: 'custom',

            message:
                'Duration is too long.',
        });

        return z.NEVER;
    }

    const match = text.match(
        /^(\d+(?:\.\d+)?)\s*(minutes?|mins?|hours?|hrs?|days?|weeks?)?$/,
    );

    if (!match) {
        context.addIssue({
            code: 'custom',

            message:
                'Enter a valid duration in minutes, hours, days or weeks.',
        });

        return z.NEVER;
    }

    const amount = Number(match[1]);

    const unit = match[2] ?? 'minutes';

    let multiplier = 1;

    if (
        unit.startsWith('hour')
        || unit.startsWith('hr')
    ) {
        multiplier = 60;
    } else if (
        unit.startsWith('day')
    ) {
        multiplier = 1440;
    } else if (
        unit.startsWith('week')
    ) {
        multiplier = 10080;
    }

    const minutes =
        amount * multiplier;

    if (
        !Number.isSafeInteger(minutes)
        || minutes < 0
        || minutes
        > PROGRAMS_VALIDATION_LIMITS.MAX_DURATION_MINUTES
    ) {
        context.addIssue({
            code: 'custom',

            message:
                'Duration is outside the supported range.',
        });

        return z.NEVER;
    }

    return String(minutes);
}

export const programDurationSchema =
    z.preprocess(
        normalizeDurationInput,

        z.string()
            .regex(/^\d+$/)
            .optional(),
    );

/* =========================================================
   BIGINT IDENTIFIER VALIDATION

   MySQL:
   BIGINT UNSIGNED

   IDs are returned as strings to prevent
   JavaScript integer precision loss.
========================================================= */

function normalizeIdentifierInput(value) {
    if (typeof value === 'bigint') {
        return value.toString();
    }

    if (typeof value === 'number') {
        return Number.isSafeInteger(value)
            ? String(value)
            : value;
    }

    if (typeof value === 'string') {
        return value.trim();
    }

    return value;
}

export const programIdSchema =
    z.preprocess(
        normalizeIdentifierInput,

        z.string()
            .regex(
                /^[1-9]\d{0,19}$/,

                {
                    message:
                        'Invalid program identifier.',
                },
            )
            .refine(
                (value) => {
                    if (
                        !/^[1-9]\d{0,19}$/.test(value)
                    ) {
                        return false;
                    }

                    return (
                        BigInt(value)
                        <= BigInt(
                            PROGRAMS_VALIDATION_LIMITS.MAX_UNSIGNED_BIGINT,
                        )
                    );
                },

                {
                    message:
                        'Identifier exceeds the supported database range.',
                },
            ),
    );

export const programCustomerIdSchema =
    programIdSchema;

/* =========================================================
   PROGRAM SLUG SCHEMA
========================================================= */

export const programSlugSchema =
    z.string()
        .trim()
        .min(1, {
            message:
                'A program slug is required.',
        })
        .max(
            PROGRAMS_VALIDATION_LIMITS.MAX_SLUG_LENGTH,
        )
        .regex(
            /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u,

            {
                message:
                    'Invalid program slug.',
            },
        );

/* =========================================================
   REGISTRATION REFERENCE SCHEMA

   Repository-generated format:

   SUEPR-YYYYMMDD-32_CHARACTER_UUID

   Existing alphanumeric references are also
   supported within the database length limit.
========================================================= */

export const programRegistrationReferenceSchema =
    z.string()
        .trim()
        .min(1)
        .max(
            PROGRAMS_VALIDATION_LIMITS.MAX_REGISTRATION_REFERENCE_LENGTH,
        )
        .regex(
            /^[A-Za-z0-9][A-Za-z0-9_-]*$/,

            {
                message:
                    'Invalid registration reference.',
            },
        )
        .refine(
            (value) =>
                !/^\d+$/.test(value),

            {
                message:
                    'A numeric identifier must be a valid database ID.',
            },
        );

/* =========================================================
   REGISTRATION IDENTIFIER

   Supports:
   - Numeric database ID
   - Registration reference
========================================================= */

export const programRegistrationIdSchema =
    z.preprocess(
        normalizeIdentifierInput,

        z.union([
            programIdSchema,

            programRegistrationReferenceSchema,
        ]),
    );

/* =========================================================
   PAYMENT REFERENCE SCHEMA
========================================================= */

export const programPaymentReferenceSchema =
    z.string()
        .trim()
        .min(1)
        .max(
            PROGRAMS_VALIDATION_LIMITS.MAX_PAYMENT_REFERENCE_LENGTH,
        )
        .regex(
            /^[A-Za-z0-9][A-Za-z0-9_-]*$/,

            {
                message:
                    'Invalid payment reference.',
            },
        );

/* =========================================================
   PROGRAM CATALOGUE QUERY
========================================================= */

const programListQueryObjectSchema =
    z.object({
        page:
            programPageSchema,

        limit:
            programLimitSchema,

        search:
            programSearchSchema,

        category:
            programCategorySchema,

        deliveryFormat:
            programDeliveryFormatSchema,

        location:
            programLocationSchema,

        duration:
            programDurationSchema,

        minPrice:
            programPriceSchema,

        maxPrice:
            programPriceSchema,

        featured:
            optionalProgramBooleanSchema,

        registrationOpen:
            optionalProgramBooleanSchema,

        upcoming:
            optionalProgramBooleanSchema,

        free:
            optionalProgramBooleanSchema,

        sort:
            programSortSchema,
    })
        .strict()
        .superRefine(
            (data, context) => {
                if (
                    data.minPrice !== undefined
                    && data.maxPrice !== undefined
                    && data.minPrice > data.maxPrice
                ) {
                    context.addIssue({
                        code: 'custom',

                        path: ['maxPrice'],

                        message:
                            'Maximum price cannot be less than minimum price.',
                    });
                }

                if (
                    data.free === true
                    && data.minPrice !== undefined
                    && data.minPrice > 0
                ) {
                    context.addIssue({
                        code: 'custom',

                        path: ['minPrice'],

                        message:
                            'Free programs cannot have a positive minimum price.',
                    });
                }

                if (
                    data.free === false
                    && data.maxPrice === 0
                ) {
                    context.addIssue({
                        code: 'custom',

                        path: ['maxPrice'],

                        message:
                            'Paid programs must allow a positive price.',
                    });
                }
            },
        )
        .transform(
            removeUndefinedProperties,
        );

export const listProgramsQuerySchema =
    createAliasedSchema(
        programListQueryObjectSchema,

        PROGRAM_QUERY_ALIASES,
    );

/* =========================================================
   EMPTY REQUEST OBJECT

   Rejects unsupported query or body fields.
========================================================= */

export const emptyProgramsObjectSchema =
    z.object({})
        .strict()
        .default({});

export const emptyProgramsQuerySchema =
    emptyProgramsObjectSchema;

export const emptyProgramsParamsSchema =
    emptyProgramsObjectSchema;

export const emptyProgramsBodySchema =
    emptyProgramsObjectSchema;

/* =========================================================
   PROGRAM LOOKUP QUERY SCHEMAS
========================================================= */

export const listProgramCategoriesQuerySchema =
    emptyProgramsQuerySchema;

export const listProgramDeliveryFormatsQuerySchema =
    emptyProgramsQuerySchema;

export const getProgramQuerySchema =
    emptyProgramsQuerySchema;

export const getProgramAvailabilityQuerySchema =
    emptyProgramsQuerySchema;

/* =========================================================
   PROGRAM ROUTE PARAMETER SCHEMAS
========================================================= */

export const programSlugParamsSchema =
    z.object({
        slug:
            programSlugSchema,
    }).strict();

export const programIdParamsSchema =
    z.object({
        id:
            programIdSchema,
    }).strict();

export const relatedProgramsParamsSchema =
    programSlugParamsSchema;

export const programAvailabilityParamsSchema =
    programSlugParamsSchema;

export const registerProgramParamsSchema =
    programSlugParamsSchema;

/* =========================================================
   RELATED PROGRAMS QUERY
========================================================= */

export const relatedProgramsQuerySchema =
    createAliasedSchema(
        z.object({
            limit:
                relatedProgramsLimitSchema,
        }).strict(),

        {
            pageSize: 'limit',
        },
    );

/* =========================================================
   CUSTOMER NAME VALIDATION

   Supports Unicode names, spaces,
   apostrophes and hyphens.
========================================================= */

function createProgramNameSchema(
    maximum,
    label,
) {
    return z.string()
        .trim()
        .min(1, {
            message:
                `${label} is required.`,
        })
        .max(maximum, {
            message:
                `${label} cannot exceed ${maximum} characters.`,
        })
        .refine(
            (value) =>
                /^[\p{L}\p{M}][\p{L}\p{M}\s.'’\-]*$/u.test(
                    value,
                )
                && !/[\u0000-\u001F\u007F]/u.test(
                    value,
                ),

            {
                message:
                    `Enter a valid ${label.toLowerCase()}.`,
            },
        );
}

export const programFirstNameSchema =
    createProgramNameSchema(
        PROGRAMS_VALIDATION_LIMITS.MAX_FIRST_NAME_LENGTH,

        'First name',
    );

export const programLastNameSchema =
    createProgramNameSchema(
        PROGRAMS_VALIDATION_LIMITS.MAX_LAST_NAME_LENGTH,

        'Last name',
    );

/* =========================================================
   EMAIL VALIDATION
========================================================= */

export const programEmailSchema =
    z.string()
        .trim()
        .toLowerCase()
        .min(1, {
            message:
                'Email address is required.',
        })
        .max(
            PROGRAMS_VALIDATION_LIMITS.MAX_EMAIL_LENGTH,
        )
        .email({
            message:
                'Enter a valid email address.',
        });

/* =========================================================
   PHONE NORMALIZATION

   Matches the frontend's phone normalization:
   - Remove spaces
   - Remove parentheses
   - Remove hyphens
   - Preserve optional leading "+"
   - Require 7–15 digits
========================================================= */

function normalizePhoneInput(value) {
    if (isEmptyValue(value)) {
        return undefined;
    }

    if (typeof value !== 'string') {
        return value;
    }

    return value
        .trim()
        .replace(/[\s()-]/g, '');
}

const normalizedPhoneSchema =
    z.string()
        .regex(
            /^\+?\d{7,15}$/,

            {
                message:
                    'Enter a valid phone number.',
            },
        );

export const optionalProgramPhoneSchema =
    z.preprocess(
        normalizePhoneInput,

        normalizedPhoneSchema.optional(),
    );

export const requiredProgramPhoneSchema =
    z.preprocess(
        normalizePhoneInput,

        normalizedPhoneSchema,
    );

/* =========================================================
   TERMS AND PRIVACY POLICY VALIDATION

   Only actual boolean true is accepted.

   Strings such as "true" and numbers
   such as 1 are not treated as consent.
========================================================= */

export const programAcceptedTermsSchema =
    z.literal(true);

export const programAcceptedPrivacyPolicySchema =
    z.literal(true);

export const programTermsVersionSchema =
    createOptionalTextSchema(
        PROGRAMS_VALIDATION_LIMITS.MAX_POLICY_VERSION_LENGTH,

        'Terms version',
    );

export const programPrivacyPolicyVersionSchema =
    createOptionalTextSchema(
        PROGRAMS_VALIDATION_LIMITS.MAX_POLICY_VERSION_LENGTH,

        'Privacy policy version',
    );

/* =========================================================
   PROGRAM REGISTRATION BODY

   Customer identity must be obtained from
   the authenticated customer session.

   Client-supplied identity and price fields
   are deliberately not accepted.
========================================================= */

const registerProgramBodyObjectSchema =
    z.object({
        firstName:
            programFirstNameSchema,

        lastName:
            programLastNameSchema,

        email:
            programEmailSchema,

        phone:
            optionalProgramPhoneSchema,

        acceptedTerms:
            programAcceptedTermsSchema,

        acceptedPrivacyPolicy:
            programAcceptedPrivacyPolicySchema,

        termsVersion:
            programTermsVersionSchema,

        privacyPolicyVersion:
            programPrivacyPolicyVersionSchema,
    })
        .strict()
        .transform(
            removeUndefinedProperties,
        );

export const registerProgramBodySchema =
    createAliasedSchema(
        registerProgramBodyObjectSchema,

        REGISTRATION_BODY_ALIASES,
    );

/* =========================================================
   REGISTRATION STATUS NORMALIZATION

   Database statuses:
   - pending
   - confirmed
   - cancelled
   - completed

   Compatibility:
   registered -> confirmed

   pending_payment is handled separately
   because it also requires a payment filter.
========================================================= */

function normalizeRegistrationStatus(value) {
    if (isEmptyValue(value)) {
        return undefined;
    }

    const status =
        normalizeLowercaseText(value);

    if (status === 'registered') {
        return 'confirmed';
    }

    return status;
}

export const programRegistrationStatusSchema =
    z.preprocess(
        normalizeRegistrationStatus,

        z.enum(
            PROGRAM_REGISTRATION_STATUSES,
        ),
    );

export const programRegistrationFilterStatusSchema =
    z.preprocess(
        normalizeRegistrationStatus,

        z.enum([
            ...PROGRAM_REGISTRATION_STATUSES,

            'pending_payment',
        ]).optional(),
    );

/* =========================================================
   REGISTRATION PAYMENT STATUS
========================================================= */

export const programRegistrationPaymentStatusSchema =
    z.preprocess(
        (value) =>
            normalizeLowercaseText(
                normalizeOptionalValue(value),
            ),

        z.enum(
            PROGRAM_PAYMENT_STATUSES,
        ).optional(),
    );

/* =========================================================
   REGISTRATION HISTORY SORT
========================================================= */

export const programRegistrationSortSchema =
    z.preprocess(
        (value) => {
            if (isEmptyValue(value)) {
                return 'newest';
            }

            return normalizeLowercaseText(
                value,
            );
        },

        z.enum(
            PROGRAM_REGISTRATION_SORT_OPTIONS,
        ),
    );

/* =========================================================
   CUSTOMER REGISTRATION HISTORY QUERY

   Search and oldest-first sorting are accepted
   to match the frontend contract.

   Repository support must be added before
   these filters are used in production.
========================================================= */

const registrationHistoryQueryObjectSchema =
    z.object({
        page:
            programPageSchema,

        limit:
            programLimitSchema,

        status:
            programRegistrationFilterStatusSchema,

        paymentStatus:
            programRegistrationPaymentStatusSchema,

        programId:
            z.preprocess(
                normalizeOptionalValue,

                programIdSchema.optional(),
            ),

        search:
            programSearchSchema,

        sort:
            programRegistrationSortSchema,
    })
        .strict()
        .superRefine(
            (data, context) => {
                if (
                    data.status === 'pending_payment'
                    && data.paymentStatus !== undefined
                    && ![
                        'unpaid',
                        'pending',
                        'failed',
                    ].includes(data.paymentStatus)
                ) {
                    context.addIssue({
                        code: 'custom',

                        path: ['paymentStatus'],

                        message:
                            'The payment status conflicts with pending payment.',
                    });
                }
            },
        )
        .transform((data) => {
            if (
                data.status === 'pending_payment'
            ) {
                return removeUndefinedProperties({
                    ...data,

                    status: 'pending',

                    awaitingPayment: true,
                });
            }

            return removeUndefinedProperties(
                data,
            );
        });

export const listCustomerRegistrationsQuerySchema =
    createAliasedSchema(
        registrationHistoryQueryObjectSchema,

        REGISTRATION_QUERY_ALIASES,
    );

/* =========================================================
   REGISTRATION ROUTE PARAMETERS
========================================================= */

export const programRegistrationParamsSchema =
    z.object({
        id:
            programRegistrationIdSchema,
    }).strict();

export const getProgramRegistrationParamsSchema =
    programRegistrationParamsSchema;

export const cancelProgramRegistrationParamsSchema =
    programRegistrationParamsSchema;

export const createRegistrationPaymentParamsSchema =
    programRegistrationParamsSchema;

export const getRegistrationPaymentStatusParamsSchema =
    programRegistrationParamsSchema;

/* =========================================================
   REGISTRATION DETAIL QUERY
========================================================= */

export const getProgramRegistrationQuerySchema =
    emptyProgramsQuerySchema;

/* =========================================================
   CANCELLATION REASON

   Frontend maximum: 500 characters.

   The existing database does not contain
   a cancellation_reason column.
========================================================= */

export const programCancellationReasonSchema =
    z.preprocess(
        (value) => {
            if (isEmptyValue(value)) {
                return undefined;
            }

            return normalizeTrimmedText(
                value,
            );
        },

        z.string()
            .max(
                PROGRAMS_VALIDATION_LIMITS.MAX_CANCELLATION_REASON_LENGTH,

                {
                    message:
                        'Cancellation reason cannot exceed 500 characters.',
                },
            )
            .refine(
                (value) =>
                    !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(
                        value,
                    ),

                {
                    message:
                        'Cancellation reason contains unsupported characters.',
                },
            )
            .optional(),
    );

/* =========================================================
   CANCEL REGISTRATION BODY
========================================================= */

export const cancelProgramRegistrationBodySchema =
    z.object({
        reason:
            programCancellationReasonSchema,
    })
        .strict()
        .default({})
        .transform(
            removeUndefinedProperties,
        );

/* =========================================================
   PAYMENT METHOD VALIDATION

   "mpesa" is accepted as a frontend
   compatibility request.

   The service must enforce sandbox mode
   and explicitly handle the requested method.

   This schema does not authorize live payments.
========================================================= */

export const programPaymentMethodSchema =
    z.preprocess(
        (value) => {
            if (isEmptyValue(value)) {
                return 'sandbox';
            }

            return normalizeLowercaseText(
                value,
            );
        },

        z.enum(
            PROGRAM_PAYMENT_METHODS,
        ),
    );

/* =========================================================
   PAYMENT IDEMPOTENCY KEY

   Optional reusable schema for trusted
   request middleware and payment services.

   Persistent idempotency support is not
   currently implemented by the repository.
========================================================= */

export const programPaymentIdempotencyKeySchema =
    z.preprocess(
        normalizeOptionalValue,

        z.string()
            .trim()
            .min(1)
            .max(
                PROGRAMS_VALIDATION_LIMITS.MAX_IDEMPOTENCY_KEY_LENGTH,
            )
            .regex(
                /^[A-Za-z0-9._:-]+$/,

                {
                    message:
                        'Invalid idempotency key.',
                },
            )
            .optional(),
    );

/* =========================================================
   PAYMENT TRANSACTION STATUS SCHEMA

   Intended for trusted internal operations.

   Must not be accepted as a customer-supplied
   payment result.
========================================================= */

export const programPaymentTransactionStatusSchema =
    z.preprocess(
        normalizeLowercaseText,

        z.enum(
            PROGRAM_PAYMENT_TRANSACTION_STATUSES,
        ),
    );

/* =========================================================
   CREATE REGISTRATION PAYMENT BODY

   Accepted:
   - method
   - phone

   Forbidden:
   - amount
   - currency
   - paymentStatus
   - status
   - isTest
   - customerId
   - provider transaction results

   All financial values must originate
   from the stored registration.
========================================================= */

const registrationPaymentBodyObjectSchema =
    z.object({
        method:
            programPaymentMethodSchema,

        phone:
            optionalProgramPhoneSchema,
    })
        .strict()
        .superRefine(
            (data, context) => {
                if (
                    data.method === 'mpesa'
                    && !data.phone
                ) {
                    context.addIssue({
                        code: 'custom',

                        path: ['phone'],

                        message:
                            'A valid payment phone number is required.',
                    });
                }
            },
        )
        .transform(
            removeUndefinedProperties,
        );

export const createRegistrationPaymentBodySchema =
    createAliasedSchema(
        registrationPaymentBodyObjectSchema,

        PAYMENT_BODY_ALIASES,
    );

/* =========================================================
   PAYMENT STATUS QUERY
========================================================= */

export const getRegistrationPaymentStatusQuerySchema =
    emptyProgramsQuerySchema;

/* =========================================================
   FULL REQUEST SCHEMA FACTORY

   The request wrapper accepts:
   - params
   - query
   - body

   Do not pass the entire Express request
   object into these schemas.
========================================================= */

function createRequestSchema({
    params = emptyProgramsParamsSchema,

    query = emptyProgramsQuerySchema,

    body = emptyProgramsBodySchema,
} = {}) {
    return z.object({
        params,

        query,

        body,
    }).strict();
}

/* =========================================================
   PUBLIC PROGRAM REQUEST SCHEMAS
========================================================= */

/*
   GET /programs
*/

export const listProgramsRequestSchema =
    createRequestSchema({
        query:
            listProgramsQuerySchema,
    });

/*
   GET /programs/categories
*/

export const listProgramCategoriesRequestSchema =
    createRequestSchema({
        query:
            listProgramCategoriesQuerySchema,
    });

/*
   GET /programs/delivery-formats
*/

export const listProgramDeliveryFormatsRequestSchema =
    createRequestSchema({
        query:
            listProgramDeliveryFormatsQuerySchema,
    });

/*
   GET /programs/:slug
*/

export const getProgramBySlugRequestSchema =
    createRequestSchema({
        params:
            programSlugParamsSchema,

        query:
            getProgramQuerySchema,
    });

/*
   GET /programs/id/:id
*/

export const getProgramByIdRequestSchema =
    createRequestSchema({
        params:
            programIdParamsSchema,

        query:
            getProgramQuerySchema,
    });

/*
   GET /programs/:slug/related
*/

export const getRelatedProgramsRequestSchema =
    createRequestSchema({
        params:
            relatedProgramsParamsSchema,

        query:
            relatedProgramsQuerySchema,
    });

/*
   GET /programs/:slug/availability
*/

export const getProgramAvailabilityRequestSchema =
    createRequestSchema({
        params:
            programAvailabilityParamsSchema,

        query:
            getProgramAvailabilityQuerySchema,
    });

/* =========================================================
   PROTECTED REGISTRATION REQUEST SCHEMAS
========================================================= */

/*
   POST /programs/:slug/register
*/

export const registerProgramRequestSchema =
    createRequestSchema({
        params:
            registerProgramParamsSchema,

        body:
            registerProgramBodySchema,
    });

/*
   GET /account/programs
*/

export const listCustomerRegistrationsRequestSchema =
    createRequestSchema({
        query:
            listCustomerRegistrationsQuerySchema,
    });

/*
   GET /program-registrations/:id
*/

export const getProgramRegistrationRequestSchema =
    createRequestSchema({
        params:
            getProgramRegistrationParamsSchema,

        query:
            getProgramRegistrationQuerySchema,
    });

/*
   POST /program-registrations/:id/cancel
*/

export const cancelProgramRegistrationRequestSchema =
    createRequestSchema({
        params:
            cancelProgramRegistrationParamsSchema,

        body:
            cancelProgramRegistrationBodySchema,
    });

/* =========================================================
   PROTECTED PAYMENT REQUEST SCHEMAS
========================================================= */

/*
   POST /program-registrations/:id/payments
*/

export const createRegistrationPaymentRequestSchema =
    createRequestSchema({
        params:
            createRegistrationPaymentParamsSchema,

        body:
            createRegistrationPaymentBodySchema,
    });

/*
   GET /program-registrations/:id/payment-status
*/

export const getRegistrationPaymentStatusRequestSchema =
    createRequestSchema({
        params:
            getRegistrationPaymentStatusParamsSchema,

        query:
            getRegistrationPaymentStatusQuerySchema,
    });

/* =========================================================
   DIRECT QUERY VALIDATORS
========================================================= */

export function validateListProgramsQuery(
    query = {},
) {
    return listProgramsQuerySchema.parse(
        query,
    );
}

export function validateListProgramCategoriesQuery(
    query = {},
) {
    return listProgramCategoriesQuerySchema.parse(
        query,
    );
}

export function validateListProgramDeliveryFormatsQuery(
    query = {},
) {
    return listProgramDeliveryFormatsQuerySchema.parse(
        query,
    );
}

export function validateGetProgramQuery(
    query = {},
) {
    return getProgramQuerySchema.parse(
        query,
    );
}

export function validateRelatedProgramsQuery(
    query = {},
) {
    return relatedProgramsQuerySchema.parse(
        query,
    );
}

export function validateGetProgramAvailabilityQuery(
    query = {},
) {
    return getProgramAvailabilityQuerySchema.parse(
        query,
    );
}

export function validateListCustomerRegistrationsQuery(
    query = {},
) {
    return listCustomerRegistrationsQuerySchema.parse(
        query,
    );
}

export function validateGetProgramRegistrationQuery(
    query = {},
) {
    return getProgramRegistrationQuerySchema.parse(
        query,
    );
}

export function validateGetRegistrationPaymentStatusQuery(
    query = {},
) {
    return getRegistrationPaymentStatusQuerySchema.parse(
        query,
    );
}

/* =========================================================
   DIRECT PARAMETER VALIDATORS
========================================================= */

export function validateProgramSlugParams(
    params,
) {
    return programSlugParamsSchema.parse(
        params,
    );
}

export function validateProgramIdParams(
    params,
) {
    return programIdParamsSchema.parse(
        params,
    );
}

export function validateRelatedProgramsParams(
    params,
) {
    return relatedProgramsParamsSchema.parse(
        params,
    );
}

export function validateProgramAvailabilityParams(
    params,
) {
    return programAvailabilityParamsSchema.parse(
        params,
    );
}

export function validateRegisterProgramParams(
    params,
) {
    return registerProgramParamsSchema.parse(
        params,
    );
}

export function validateProgramRegistrationParams(
    params,
) {
    return programRegistrationParamsSchema.parse(
        params,
    );
}

export function validateCancelProgramRegistrationParams(
    params,
) {
    return cancelProgramRegistrationParamsSchema.parse(
        params,
    );
}

export function validateCreateRegistrationPaymentParams(
    params,
) {
    return createRegistrationPaymentParamsSchema.parse(
        params,
    );
}

export function validateGetRegistrationPaymentStatusParams(
    params,
) {
    return getRegistrationPaymentStatusParamsSchema.parse(
        params,
    );
}

/* =========================================================
   DIRECT BODY VALIDATORS
========================================================= */

export function validateRegisterProgramBody(
    body,
) {
    return registerProgramBodySchema.parse(
        body,
    );
}

export function validateCancelProgramRegistrationBody(
    body = {},
) {
    return cancelProgramRegistrationBodySchema.parse(
        body,
    );
}

export function validateCreateRegistrationPaymentBody(
    body = {},
) {
    return createRegistrationPaymentBodySchema.parse(
        body,
    );
}

/* =========================================================
   DIRECT VALUE VALIDATORS
========================================================= */

export function validateProgramId(value) {
    return programIdSchema.parse(value);
}

export function validateProgramSlug(value) {
    return programSlugSchema.parse(value);
}

export function validateProgramCustomerId(value) {
    return programCustomerIdSchema.parse(
        value,
    );
}

export function validateProgramRegistrationId(
    value,
) {
    return programRegistrationIdSchema.parse(
        value,
    );
}

export function validateProgramRegistrationReference(
    value,
) {
    return programRegistrationReferenceSchema.parse(
        value,
    );
}

export function validateProgramPaymentReference(
    value,
) {
    return programPaymentReferenceSchema.parse(
        value,
    );
}

export function validateProgramSearch(value) {
    return requiredProgramSearchSchema.parse(
        value,
    );
}

export function validateProgramSort(value) {
    return programSortSchema.parse(value);
}

export function validateProgramDeliveryFormat(
    value,
) {
    return programDeliveryFormatSchema.parse(
        value,
    );
}

export function validateProgramDuration(value) {
    return programDurationSchema.parse(
        value,
    );
}

export function validateProgramPrice(value) {
    return programPriceSchema.parse(value);
}

export function validateProgramStatus(value) {
    return programStatusSchema.parse(value);
}

export function validateProgramRegistrationStatus(
    value,
) {
    return programRegistrationStatusSchema.parse(
        value,
    );
}

export function validateProgramPaymentStatus(
    value,
) {
    return programRegistrationPaymentStatusSchema.parse(
        value,
    );
}

export function validateProgramPaymentMethod(
    value,
) {
    return programPaymentMethodSchema.parse(
        value,
    );
}

export function validateRelatedProgramsLimit(
    value,
) {
    return relatedProgramsLimitSchema.parse(
        value,
    );
}

export function validateProgramPaymentIdempotencyKey(
    value,
) {
    return programPaymentIdempotencyKeySchema.parse(
        value,
    );
}

/* =========================================================
   FULL REQUEST VALIDATORS
========================================================= */

export function validateListProgramsRequest(
    request,
) {
    return listProgramsRequestSchema.parse(
        request,
    );
}

export function validateListProgramCategoriesRequest(
    request,
) {
    return listProgramCategoriesRequestSchema.parse(
        request,
    );
}

export function validateListProgramDeliveryFormatsRequest(
    request,
) {
    return listProgramDeliveryFormatsRequestSchema.parse(
        request,
    );
}

export function validateGetProgramBySlugRequest(
    request,
) {
    return getProgramBySlugRequestSchema.parse(
        request,
    );
}

export function validateGetProgramByIdRequest(
    request,
) {
    return getProgramByIdRequestSchema.parse(
        request,
    );
}

export function validateGetRelatedProgramsRequest(
    request,
) {
    return getRelatedProgramsRequestSchema.parse(
        request,
    );
}

export function validateGetProgramAvailabilityRequest(
    request,
) {
    return getProgramAvailabilityRequestSchema.parse(
        request,
    );
}

export function validateRegisterProgramRequest(
    request,
) {
    return registerProgramRequestSchema.parse(
        request,
    );
}

export function validateListCustomerRegistrationsRequest(
    request,
) {
    return listCustomerRegistrationsRequestSchema.parse(
        request,
    );
}

export function validateGetProgramRegistrationRequest(
    request,
) {
    return getProgramRegistrationRequestSchema.parse(
        request,
    );
}

export function validateCancelProgramRegistrationRequest(
    request,
) {
    return cancelProgramRegistrationRequestSchema.parse(
        request,
    );
}

export function validateCreateRegistrationPaymentRequest(
    request,
) {
    return createRegistrationPaymentRequestSchema.parse(
        request,
    );
}

export function validateGetRegistrationPaymentStatusRequest(
    request,
) {
    return getRegistrationPaymentStatusRequestSchema.parse(
        request,
    );
}

/* =========================================================
   SAFE VALIDATORS

   Return Zod safeParse results instead
   of throwing validation exceptions.
========================================================= */

export function safeValidateListProgramsQuery(
    query = {},
) {
    return listProgramsQuerySchema.safeParse(
        query,
    );
}

export function safeValidateProgramId(value) {
    return programIdSchema.safeParse(value);
}

export function safeValidateProgramSlug(value) {
    return programSlugSchema.safeParse(value);
}

export function safeValidateProgramRegistrationId(
    value,
) {
    return programRegistrationIdSchema.safeParse(
        value,
    );
}

export function safeValidateRegisterProgramBody(
    body,
) {
    return registerProgramBodySchema.safeParse(
        body,
    );
}

export function safeValidateCancelProgramRegistrationBody(
    body = {},
) {
    return cancelProgramRegistrationBodySchema.safeParse(
        body,
    );
}

export function safeValidateCreateRegistrationPaymentBody(
    body = {},
) {
    return createRegistrationPaymentBodySchema.safeParse(
        body,
    );
}

export function safeValidateListCustomerRegistrationsQuery(
    query = {},
) {
    return listCustomerRegistrationsQuerySchema.safeParse(
        query,
    );
}

export function safeValidateRelatedProgramsQuery(
    query = {},
) {
    return relatedProgramsQuerySchema.safeParse(
        query,
    );
}

/* =========================================================
   VALIDATION ERROR FORMATTING

   Returns safe field-level error details.

   Does not return:
   - Raw request bodies
   - Email values
   - Phone values
   - Stack traces
   - Payment information
========================================================= */

export function formatProgramsValidationErrors(
    error,
) {
    if (
        !error
        || !Array.isArray(error.issues)
    ) {
        return [];
    }

    return error.issues.map((issue) => {
        const field =
            Array.isArray(issue.path)
                && issue.path.length > 0
                ? issue.path
                    .map(String)
                    .join('.')
                : 'request';

        let message =
            issue.message
            || 'Invalid value.';

        if (
            issue.code === 'unrecognized_keys'
        ) {
            message =
                'Unsupported request fields were supplied.';
        }

        if (
            field.endsWith('acceptedTerms')
        ) {
            message =
                'Terms and conditions must be accepted.';
        }

        if (
            field.endsWith(
                'acceptedPrivacyPolicy',
            )
        ) {
            message =
                'The privacy policy must be acknowledged.';
        }

        return {
            field,

            message,

            code:
                issue.code
                || 'invalid_value',
        };
    });
}

/* =========================================================
   COMPATIBILITY ALIASES

   Alternative names for controllers,
   routes and future service integrations.
========================================================= */

export {
    listProgramsQuerySchema
    as programsQuerySchema,

    listProgramsQuerySchema
    as listPublicProgramsQuerySchema,

    listProgramsRequestSchema
    as listPublicProgramsRequestSchema,

    registerProgramBodySchema
    as programRegistrationBodySchema,

    registerProgramBodySchema
    as registerForProgramSchema,

    registerProgramRequestSchema
    as createProgramRegistrationRequestSchema,

    listCustomerRegistrationsQuerySchema
    as listCustomerProgramsQuerySchema,

    listCustomerRegistrationsQuerySchema
    as getMyProgramsQuerySchema,

    listCustomerRegistrationsRequestSchema
    as getMyProgramsRequestSchema,

    programRegistrationIdSchema
    as registrationIdSchema,

    programRegistrationParamsSchema
    as registrationIdParamsSchema,

    cancelProgramRegistrationBodySchema
    as cancelRegistrationBodySchema,

    createRegistrationPaymentBodySchema
    as initiateProgramPaymentBodySchema,

    createRegistrationPaymentRequestSchema
    as initiateProgramPaymentRequestSchema,

    validateListProgramsQuery
    as validateListPublicProgramsQuery,

    validateRegisterProgramBody
    as validateProgramRegistrationBody,

    validateRegisterProgramRequest
    as validateCreateProgramRegistrationRequest,

    validateListCustomerRegistrationsQuery
    as validateGetMyProgramsQuery,

    validateListCustomerRegistrationsRequest
    as validateGetMyProgramsRequest,

    validateProgramRegistrationId
    as validateRegistrationId,

    validateCreateRegistrationPaymentBody
    as validateInitiateProgramPaymentBody,

    validateCreateRegistrationPaymentRequest
    as validateInitiateProgramPaymentRequest,

    formatProgramsValidationErrors
    as formatProgramValidationErrors,
};

/* =========================================================
   DEFAULT VALIDATION EXPORT
========================================================= */

const programsValidation = Object.freeze({
    /* -------------------------------------------------
       CONSTANTS
    ------------------------------------------------- */

    PROGRAMS_VALIDATION_LIMITS,

    PROGRAM_QUERY_ALIASES,

    REGISTRATION_QUERY_ALIASES,

    REGISTRATION_BODY_ALIASES,

    PAYMENT_BODY_ALIASES,

    PROGRAM_SORT_OPTIONS,

    PROGRAM_DELIVERY_FORMATS,

    PROGRAM_STATUSES,

    PROGRAM_REGISTRATION_STATUSES,

    PROGRAM_PAYMENT_STATUSES,

    PROGRAM_REGISTRATION_SORT_OPTIONS,

    PROGRAM_PAYMENT_METHODS,

    PROGRAM_PAYMENT_TRANSACTION_STATUSES,

    /* -------------------------------------------------
       PAGINATION
    ------------------------------------------------- */

    programPageSchema,

    programLimitSchema,

    relatedProgramsLimitSchema,

    /* -------------------------------------------------
       GENERAL FIELD SCHEMAS
    ------------------------------------------------- */

    optionalProgramBooleanSchema,

    programSearchSchema,

    requiredProgramSearchSchema,

    programCategorySchema,

    programLocationSchema,

    programDeliveryFormatSchema,

    programSortSchema,

    programStatusSchema,

    programPriceSchema,

    programDurationSchema,

    /* -------------------------------------------------
       IDENTIFIERS
    ------------------------------------------------- */

    programIdSchema,

    programCustomerIdSchema,

    programSlugSchema,

    programRegistrationIdSchema,

    programRegistrationReferenceSchema,

    programPaymentReferenceSchema,

    /* -------------------------------------------------
       QUERY SCHEMAS
    ------------------------------------------------- */

    listProgramsQuerySchema,

    emptyProgramsObjectSchema,

    emptyProgramsQuerySchema,

    emptyProgramsParamsSchema,

    emptyProgramsBodySchema,

    listProgramCategoriesQuerySchema,

    listProgramDeliveryFormatsQuerySchema,

    getProgramQuerySchema,

    relatedProgramsQuerySchema,

    getProgramAvailabilityQuerySchema,

    listCustomerRegistrationsQuerySchema,

    getProgramRegistrationQuerySchema,

    getRegistrationPaymentStatusQuerySchema,

    /* -------------------------------------------------
       PARAMETER SCHEMAS
    ------------------------------------------------- */

    programSlugParamsSchema,

    programIdParamsSchema,

    relatedProgramsParamsSchema,

    programAvailabilityParamsSchema,

    registerProgramParamsSchema,

    programRegistrationParamsSchema,

    getProgramRegistrationParamsSchema,

    cancelProgramRegistrationParamsSchema,

    createRegistrationPaymentParamsSchema,

    getRegistrationPaymentStatusParamsSchema,

    /* -------------------------------------------------
       CUSTOMER FIELD SCHEMAS
    ------------------------------------------------- */

    programFirstNameSchema,

    programLastNameSchema,

    programEmailSchema,

    optionalProgramPhoneSchema,

    requiredProgramPhoneSchema,

    programAcceptedTermsSchema,

    programAcceptedPrivacyPolicySchema,

    programTermsVersionSchema,

    programPrivacyPolicyVersionSchema,

    /* -------------------------------------------------
       REGISTRATION AND PAYMENT SCHEMAS
    ------------------------------------------------- */

    programRegistrationStatusSchema,

    programRegistrationFilterStatusSchema,

    programRegistrationPaymentStatusSchema,

    programRegistrationSortSchema,

    programCancellationReasonSchema,

    programPaymentMethodSchema,

    programPaymentIdempotencyKeySchema,

    programPaymentTransactionStatusSchema,

    /* -------------------------------------------------
       BODY SCHEMAS
    ------------------------------------------------- */

    registerProgramBodySchema,

    cancelProgramRegistrationBodySchema,

    createRegistrationPaymentBodySchema,

    /* -------------------------------------------------
       REQUEST SCHEMAS
    ------------------------------------------------- */

    listProgramsRequestSchema,

    listProgramCategoriesRequestSchema,

    listProgramDeliveryFormatsRequestSchema,

    getProgramBySlugRequestSchema,

    getProgramByIdRequestSchema,

    getRelatedProgramsRequestSchema,

    getProgramAvailabilityRequestSchema,

    registerProgramRequestSchema,

    listCustomerRegistrationsRequestSchema,

    getProgramRegistrationRequestSchema,

    cancelProgramRegistrationRequestSchema,

    createRegistrationPaymentRequestSchema,

    getRegistrationPaymentStatusRequestSchema,

    /* -------------------------------------------------
       QUERY VALIDATORS
    ------------------------------------------------- */

    validateListProgramsQuery,

    validateListProgramCategoriesQuery,

    validateListProgramDeliveryFormatsQuery,

    validateGetProgramQuery,

    validateRelatedProgramsQuery,

    validateGetProgramAvailabilityQuery,

    validateListCustomerRegistrationsQuery,

    validateGetProgramRegistrationQuery,

    validateGetRegistrationPaymentStatusQuery,

    /* -------------------------------------------------
       PARAMETER VALIDATORS
    ------------------------------------------------- */

    validateProgramSlugParams,

    validateProgramIdParams,

    validateRelatedProgramsParams,

    validateProgramAvailabilityParams,

    validateRegisterProgramParams,

    validateProgramRegistrationParams,

    validateCancelProgramRegistrationParams,

    validateCreateRegistrationPaymentParams,

    validateGetRegistrationPaymentStatusParams,

    /* -------------------------------------------------
       BODY VALIDATORS
    ------------------------------------------------- */

    validateRegisterProgramBody,

    validateCancelProgramRegistrationBody,

    validateCreateRegistrationPaymentBody,

    /* -------------------------------------------------
       VALUE VALIDATORS
    ------------------------------------------------- */

    validateProgramId,

    validateProgramSlug,

    validateProgramCustomerId,

    validateProgramRegistrationId,

    validateProgramRegistrationReference,

    validateProgramPaymentReference,

    validateProgramSearch,

    validateProgramSort,

    validateProgramDeliveryFormat,

    validateProgramDuration,

    validateProgramPrice,

    validateProgramStatus,

    validateProgramRegistrationStatus,

    validateProgramPaymentStatus,

    validateProgramPaymentMethod,

    validateRelatedProgramsLimit,

    validateProgramPaymentIdempotencyKey,

    /* -------------------------------------------------
       REQUEST VALIDATORS
    ------------------------------------------------- */

    validateListProgramsRequest,

    validateListProgramCategoriesRequest,

    validateListProgramDeliveryFormatsRequest,

    validateGetProgramBySlugRequest,

    validateGetProgramByIdRequest,

    validateGetRelatedProgramsRequest,

    validateGetProgramAvailabilityRequest,

    validateRegisterProgramRequest,

    validateListCustomerRegistrationsRequest,

    validateGetProgramRegistrationRequest,

    validateCancelProgramRegistrationRequest,

    validateCreateRegistrationPaymentRequest,

    validateGetRegistrationPaymentStatusRequest,

    /* -------------------------------------------------
       SAFE VALIDATORS
    ------------------------------------------------- */

    safeValidateListProgramsQuery,

    safeValidateProgramId,

    safeValidateProgramSlug,

    safeValidateProgramRegistrationId,

    safeValidateRegisterProgramBody,

    safeValidateCancelProgramRegistrationBody,

    safeValidateCreateRegistrationPaymentBody,

    safeValidateListCustomerRegistrationsQuery,

    safeValidateRelatedProgramsQuery,

    /* -------------------------------------------------
       ERROR FORMATTING
    ------------------------------------------------- */

    formatProgramsValidationErrors,

    /* -------------------------------------------------
       COMPATIBILITY
    ------------------------------------------------- */

    programsQuerySchema:
        listProgramsQuerySchema,

    programRegistrationBodySchema:
        registerProgramBodySchema,

    registerForProgramSchema:
        registerProgramBodySchema,

    getMyProgramsQuerySchema:
        listCustomerRegistrationsQuerySchema,

    registrationIdSchema:
        programRegistrationIdSchema,

    cancelRegistrationBodySchema:
        cancelProgramRegistrationBodySchema,

    initiateProgramPaymentBodySchema:
        createRegistrationPaymentBodySchema,

    initiateProgramPaymentRequestSchema:
        createRegistrationPaymentRequestSchema,
});

export default programsValidation;
