import { z } from 'zod';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    supportConfig,
} from '../../config/env.js';

import {
    SUPPORT_SORT_OPTIONS,
    SUPPORT_REPOSITORY_LIMITS,
    assertSupportEnabled,
    assertKnowledgeBaseEnabled,
    assertFAQEnabled,
    assertContactEnabled,
    assertContactSubmissionEnabled,
    getSupportDefaultPageSize,
    getSupportMaximumPageSize,
    getSupportMaximumSearchLength,
    normalizeSupportIdentifier,
    normalizeSupportPagination,
    normalizeSupportSearch,
    normalizeSupportArticleFilters,
    normalizeContactMessageInput,
} from './support.repository.js';


/* =========================================================
   1. VALIDATION OPERATIONS
========================================================= */

export const SUPPORT_VALIDATION_OPERATIONS = Object.freeze({
    CONFIGURATION:
        'getSupportConfiguration',

    CATEGORIES:
        'getSupportCategories',

    CATEGORY:
        'getSupportCategory',

    ARTICLES:
        'getSupportArticles',

    ARTICLE:
        'getSupportArticle',

    FEATURED_ARTICLES:
        'getFeaturedSupportArticles',

    RELATED_ARTICLES:
        'getRelatedSupportArticles',

    SEARCH:
        'searchSupportArticles',

    FAQ_CATEGORIES:
        'getFAQCategories',

    FAQ_QUESTIONS:
        'getFAQQuestions',

    CONTACT_CONFIGURATION:
        'getContactConfiguration',

    CONTACT_CATEGORIES:
        'getContactCategories',

    CHANNELS:
        'getSupportChannels',

    CONTACT_SUBMISSION:
        'submitContactMessage',
});


export const SUPPORT_VALIDATED_REQUEST_PROPERTY =
    'validatedSupportRequest';


export const SUPPORT_PUBLIC_VALIDATION_OPERATIONS =
    Object.freeze(
        Object.values(
            SUPPORT_VALIDATION_OPERATIONS,
        ),
    );


const SUPPORTED_OPERATIONS = new Set(
    SUPPORT_PUBLIC_VALIDATION_OPERATIONS,
);


/* =========================================================
   2. VALIDATION CONSTANTS
========================================================= */

export const SUPPORT_VALIDATION_LIMITS = Object.freeze({
    MAX_IDENTIFIER_LENGTH:
        SUPPORT_REPOSITORY_LIMITS
            .MAX_IDENTIFIER_LENGTH,

    MAX_PAGE:
        SUPPORT_REPOSITORY_LIMITS.MAX_PAGE,

    MAX_PAGE_SIZE:
        getSupportMaximumPageSize(),

    DEFAULT_PAGE_SIZE:
        getSupportDefaultPageSize(),

    MAX_SEARCH_LENGTH:
        getSupportMaximumSearchLength(),

    DEFAULT_FEATURED_LIMIT:
        SUPPORT_REPOSITORY_LIMITS
            .DEFAULT_FEATURED_LIMIT,

    MAX_FEATURED_LIMIT:
        SUPPORT_REPOSITORY_LIMITS
            .MAX_FEATURED_LIMIT,

    DEFAULT_RELATED_LIMIT:
        SUPPORT_REPOSITORY_LIMITS
            .DEFAULT_RELATED_LIMIT,

    MAX_RELATED_LIMIT:
        SUPPORT_REPOSITORY_LIMITS
            .MAX_RELATED_LIMIT,

    MAX_FIRST_NAME_LENGTH: 80,

    MAX_LAST_NAME_LENGTH: 80,

    MAX_EMAIL_LENGTH:
        SUPPORT_REPOSITORY_LIMITS
            .MAX_CONTACT_EMAIL_LENGTH,

    MAX_PHONE_LENGTH:
        SUPPORT_REPOSITORY_LIMITS
            .MAX_CONTACT_PHONE_LENGTH,

    MIN_PHONE_DIGITS: 3,

    MAX_PHONE_DIGITS: 15,

    MIN_SUBJECT_LENGTH: 3,

    MAX_SUBJECT_LENGTH:
        SUPPORT_REPOSITORY_LIMITS
            .MAX_CONTACT_SUBJECT_LENGTH,

    MIN_MESSAGE_LENGTH: 10,

    MAX_MESSAGE_LENGTH:
        SUPPORT_REPOSITORY_LIMITS
            .MAX_CONTACT_MESSAGE_LENGTH,

    MAX_PRIVACY_VERSION_LENGTH:
        SUPPORT_REPOSITORY_LIMITS
            .MAX_PRIVACY_VERSION_LENGTH,

    MAX_VALIDATION_ISSUES: 50,

    MAX_REQUEST_DEPTH: 8,

    MAX_REQUEST_NODES: 500,
});


const IDENTIFIER_PATTERN =
    /^[a-zA-Z0-9_-]{1,128}$/u;


const SINGLE_LINE_CONTROL_PATTERN =
    /[\u0000-\u001f\u007f]/u;


const MULTILINE_CONTROL_PATTERN =
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;


const PHONE_PATTERN =
    /^\+?[0-9 ().-]+$/u;


const UNSIGNED_BIGINT_MAX =
    18446744073709551615n;


/* =========================================================
   3. VALIDATION ERROR CODES
========================================================= */

export const SUPPORT_VALIDATION_ERROR_CODES =
    Object.freeze({
        VALIDATION_FAILED:
            'SUPPORT_VALIDATION_FAILED',

        INVALID_OPERATION:
            'INVALID_SUPPORT_VALIDATION_OPERATION',

        INVALID_REQUEST:
            'INVALID_SUPPORT_REQUEST',

        INVALID_METHOD:
            'INVALID_SUPPORT_REQUEST_METHOD',

        INVALID_IDENTIFIER:
            'INVALID_SUPPORT_IDENTIFIER',

        INVALID_SEARCH:
            'INVALID_SUPPORT_SEARCH',

        INVALID_PAGINATION:
            'INVALID_SUPPORT_PAGINATION',

        INVALID_SORT:
            'INVALID_SUPPORT_SORT',

        INVALID_FILTERS:
            'INVALID_SUPPORT_FILTERS',

        INVALID_CONTACT_MESSAGE:
            'INVALID_CONTACT_MESSAGE',

        INVALID_CONTACT_CONTEXT:
            'INVALID_CONTACT_CONTEXT',

        PRIVACY_ACKNOWLEDGEMENT_REQUIRED:
            'CONTACT_PRIVACY_ACKNOWLEDGEMENT_REQUIRED',

        PRIVACY_VERSION_REQUIRED:
            'CONTACT_PRIVACY_VERSION_REQUIRED',

        HONEYPOT_REJECTED:
            'INVALID_CONTACT_SUBMISSION',

        UNSUPPORTED_CONTENT_TYPE:
            'UNSUPPORTED_CONTENT_TYPE',

        REQUEST_BODY_NOT_ALLOWED:
            'SUPPORT_REQUEST_BODY_NOT_ALLOWED',

        PREVIEW_NOT_ALLOWED:
            'SUPPORT_PREVIEW_NOT_ALLOWED',

        UNSAFE_REQUEST_PROPERTY:
            'UNSAFE_SUPPORT_REQUEST_PROPERTY',

        DUPLICATE_VALIDATION:
            'DUPLICATE_SUPPORT_REQUEST_VALIDATION',

        VALIDATED_REQUEST_REQUIRED:
            'VALIDATED_SUPPORT_REQUEST_REQUIRED',

        OPERATION_MISMATCH:
            'SUPPORT_VALIDATION_OPERATION_MISMATCH',
    });


/* =========================================================
   4. VALIDATION ERROR CLASS
========================================================= */

export class SupportValidationError extends ApiError {
    constructor(
        message =
        'The support request contains invalid information.',

        code =
        SUPPORT_VALIDATION_ERROR_CODES
            .VALIDATION_FAILED,

        details = null,

        statusCode = 422,
    ) {
        super(
            statusCode,

            message,

            {
                code,

                details,

                isOperational: true,

                expose: statusCode < 500,
            },
        );

        this.name =
            'SupportValidationError';
    }
}


/* =========================================================
   5. ERROR HELPERS
========================================================= */

function createInternalValidationError(
    message,

    code =
    SUPPORT_VALIDATION_ERROR_CODES
        .INVALID_OPERATION,
) {
    return new SupportValidationError(
        message,

        code,

        null,

        500,
    );
}


function createRequestValidationError(
    message,

    code =
    SUPPORT_VALIDATION_ERROR_CODES
        .INVALID_REQUEST,

    details = null,

    statusCode = 422,
) {
    return new SupportValidationError(
        message,

        code,

        details,

        statusCode,
    );
}


/* =========================================================
   6. GENERAL OBJECT HELPERS
========================================================= */

function isObject(value) {
    return (
        value !== null

        && typeof value === 'object'

        && !Array.isArray(value)
    );
}


function isPlainObject(value) {
    if (!isObject(value)) {
        return false;
    }

    const prototype =
        Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype

        || prototype === null
    );
}


function hasOwn(object, property) {
    return Object.prototype.hasOwnProperty.call(
        object,

        property,
    );
}


function normalizePropertyName(value) {
    return String(value)
        .toLowerCase()
        .replace(/[^a-z0-9]/gu, '');
}


/* =========================================================
   7. VALIDATION ISSUE FORMATTING

   Preserve the existing API error detail structure.

   Never include submitted contact field values.
========================================================= */

export function formatSupportValidationIssues(
    error,

    location = null,
) {
    const issues =
        Array.isArray(error?.issues)
            ? error.issues
            : [];

    return issues
        .slice(
            0,

            SUPPORT_VALIDATION_LIMITS
                .MAX_VALIDATION_ISSUES,
        )
        .map((issue) => {
            const path =
                Array.isArray(issue.path)
                    ? issue.path
                        .map(String)
                        .join('.')
                    : '';

            const field = [
                location,

                path,
            ]
                .filter(Boolean)
                .join('.')
                .slice(0, 200);

            return {
                field,

                code:
                    typeof issue.code === 'string'
                        ? issue.code
                            .toUpperCase()
                            .slice(0, 100)
                        : 'INVALID_VALUE',

                message:
                    issue.code === 'unrecognized_keys'
                        ? 'Unexpected fields were supplied.'

                        : typeof issue.message === 'string'
                            ? issue.message.slice(0, 500)

                            : 'The supplied value is invalid.',
            };
        });
}


/* =========================================================
   8. GENERIC SCHEMA PARSER
========================================================= */

export function parseSupportSchema(
    schema,

    value,

    {
        message =
        'The support request contains invalid information.',

        code =
        SUPPORT_VALIDATION_ERROR_CODES
            .VALIDATION_FAILED,

        location = null,

        statusCode = 422,
    } = {},
) {
    if (
        !schema

        || typeof schema.safeParse !== 'function'
    ) {
        throw createInternalValidationError(
            'The support validation schema is unavailable.',
        );
    }

    const result =
        schema.safeParse(value);

    if (!result.success) {
        throw new SupportValidationError(
            message,

            code,

            formatSupportValidationIssues(
                result.error,

                location,
            ),

            statusCode,
        );
    }

    return result.data;
}


/* =========================================================
   9. UNSAFE REQUEST PROPERTY PROTECTION
========================================================= */

const UNSAFE_REQUEST_PROPERTIES = new Set([
    '__proto__',

    'prototype',

    'constructor',
]);


const FORBIDDEN_PREVIEW_PROPERTIES = new Set([
    'preview',

    'previewmode',

    'previewtoken',

    'previewkey',

    'previewid',

    'draft',

    'draftmode',

    'includedrafts',

    'includeunpublished',

    'includehidden',

    'includeinactive',

    'showhidden',

    'showunpublished',

    'ispublished',

    'isdraft',

    'ispreview',

    'ismock',

    'mock',

    'mockmode',
]);


/* =========================================================
   10. REQUEST STRUCTURE VALIDATION

   Reject unsafe prototypes, accessors, circular
   references and excessive nesting before Zod
   processes the request.
========================================================= */

export function assertSafeSupportRequestStructure(
    value,

    location = 'request',
) {
    const activeObjects = new WeakSet();

    let visitedNodes = 0;

    function visit(current, depth) {
        visitedNodes += 1;

        if (
            depth >
            SUPPORT_VALIDATION_LIMITS
                .MAX_REQUEST_DEPTH

            || visitedNodes >
            SUPPORT_VALIDATION_LIMITS
                .MAX_REQUEST_NODES
        ) {
            throw createRequestValidationError(
                'The support request is too complex.',
            );
        }

        if (
            current === null

            || current === undefined

            || typeof current === 'string'

            || typeof current === 'boolean'
        ) {
            return;
        }

        if (typeof current === 'number') {
            if (!Number.isFinite(current)) {
                throw createRequestValidationError(
                    'The support request contains an invalid number.',
                );
            }

            return;
        }

        if (typeof current !== 'object') {
            throw createRequestValidationError(
                'The support request contains an unsupported value.',
            );
        }

        if (
            !Array.isArray(current)

            && !isPlainObject(current)
        ) {
            throw createRequestValidationError(
                'The support request contains an invalid object.',
            );
        }

        if (activeObjects.has(current)) {
            throw createRequestValidationError(
                'Circular support request data is not permitted.',
            );
        }

        activeObjects.add(current);

        try {
            for (
                const key
                of Reflect.ownKeys(current)
            ) {
                if (typeof key !== 'string') {
                    throw createRequestValidationError(
                        'Unsupported request properties were supplied.',
                    );
                }

                if (
                    UNSAFE_REQUEST_PROPERTIES.has(key)
                ) {
                    throw createRequestValidationError(
                        'An unsafe support request property was supplied.',

                        SUPPORT_VALIDATION_ERROR_CODES
                            .UNSAFE_REQUEST_PROPERTY,
                    );
                }

                if (
                    FORBIDDEN_PREVIEW_PROPERTIES.has(
                        normalizePropertyName(key),
                    )
                ) {
                    throw createRequestValidationError(
                        'Preview and unpublished support content are not available through this endpoint.',

                        SUPPORT_VALIDATION_ERROR_CODES
                            .PREVIEW_NOT_ALLOWED,

                        null,

                        403,
                    );
                }

                const descriptor =
                    Object.getOwnPropertyDescriptor(
                        current,

                        key,
                    );

                if (
                    !descriptor

                    || !hasOwn(descriptor, 'value')
                ) {
                    throw createRequestValidationError(
                        'Unsupported request properties were supplied.',
                    );
                }

                visit(
                    descriptor.value,

                    depth + 1,
                );
            }
        } finally {
            activeObjects.delete(current);
        }
    }

    if (!isPlainObject(value)) {
        throw createRequestValidationError(
            `The supplied ${location} must be an object.`,
        );
    }

    visit(value, 0);

    return value;
}


/* =========================================================
   11. REQUEST PART EXTRACTION

   Express 5 exposes req.query through a getter.

   Do not overwrite req.query, req.params or
   req.body during validation.
========================================================= */

function getRequestPart(
    req,

    property,
) {
    const value =
        req[property];

    if (value === undefined) {
        return {};
    }

    return assertSafeSupportRequestStructure(
        value,

        property,
    );
}


/* =========================================================
   12. STRICT EMPTY SCHEMA
========================================================= */

export const emptySupportObjectSchema =
    z.object({}).strict();


/* =========================================================
   13. IDENTIFIER SCHEMAS
========================================================= */

export const supportIdentifierSchema =
    z.string()
        .trim()
        .min(
            1,

            'An identifier is required.',
        )
        .max(
            SUPPORT_VALIDATION_LIMITS
                .MAX_IDENTIFIER_LENGTH,

            'The identifier is too long.',
        )
        .regex(
            IDENTIFIER_PATTERN,

            'The identifier contains invalid characters.',
        );


export const supportIdentifierParamsSchema =
    z.object({
        id:
            supportIdentifierSchema,
    }).strict();


/* =========================================================
   14. INTERNAL DATABASE ID SCHEMA

   Do not coerce BIGINT identifiers into unsafe
   JavaScript numbers.
========================================================= */

export const supportDatabaseIdSchema =
    z.union([
        z.string()
            .regex(/^[0-9]{1,20}$/u),

        z.number()
            .int()
            .positive()
            .max(Number.MAX_SAFE_INTEGER),

        z.bigint()
            .positive(),
    ])
        .transform(
            (value) => String(value),
        )
        .refine(
            (value) => {
                if (!/^[0-9]{1,20}$/u.test(value)) {
                    return false;
                }

                const id =
                    BigInt(value);

                return (
                    id > 0n

                    && id <= UNSIGNED_BIGINT_MAX
                );
            },

            {
                message:
                    'The database identifier is invalid.',
            },
        )
        .transform(
            (value) =>
                BigInt(value).toString(),
        );


/* =========================================================
   15. STRICT QUERY INTEGER SCHEMA

   Reject:
     empty strings
     decimal values
     scientific notation
     negative numbers
     arrays
     booleans
     duplicate query parameters
========================================================= */

function createQueryIntegerSchema({
    minimum = 1,

    maximum,

    defaultValue,
}) {
    const schema =
        z.union([
            z.string()
                .regex(
                    /^[0-9]{1,15}$/u,

                    'A whole number is required.',
                ),

            z.number()
                .int(),
        ])
            .transform(
                (value) => Number(value),
            )
            .pipe(
                z.number()
                    .int()
                    .min(minimum)
                    .max(maximum),
            );

    return defaultValue === undefined
        ? schema

        : schema.default(defaultValue);
}


/* =========================================================
   16. PAGINATION SCHEMAS
========================================================= */

export const supportPageSchema =
    createQueryIntegerSchema({
        minimum: 1,

        maximum:
            SUPPORT_VALIDATION_LIMITS.MAX_PAGE,

        defaultValue: 1,
    });


export const supportPageSizeSchema =
    createQueryIntegerSchema({
        minimum: 1,

        maximum:
            SUPPORT_VALIDATION_LIMITS
                .MAX_PAGE_SIZE,

        defaultValue:
            SUPPORT_VALIDATION_LIMITS
                .DEFAULT_PAGE_SIZE,
    });


export const supportPaginationQuerySchema =
    z.object({
        page:
            supportPageSchema,

        pageSize:
            supportPageSizeSchema,
    }).strict();


/* =========================================================
   17. QUERY BOOLEAN SCHEMA

   Avoid z.coerce.boolean() because JavaScript
   treats the string "false" as truthy.
========================================================= */

export const supportQueryBooleanSchema =
    z.union([
        z.boolean(),

        z.literal('true'),

        z.literal('false'),

        z.literal('1'),

        z.literal('0'),

        z.literal(1),

        z.literal(0),
    ])
        .transform(
            (value) =>
                value === true

                || value === 'true'

                || value === '1'

                || value === 1,
        );


/* =========================================================
   18. SEARCH SCHEMAS
========================================================= */

const supportSearchTextSchema =
    z.string()
        .refine(
            (value) =>
                !SINGLE_LINE_CONTROL_PATTERN.test(
                    value,
                ),

            {
                message:
                    'The search query contains invalid characters.',
            },
        )
        .transform(
            (value) =>
                value.trim()
                    .replace(/\s+/gu, ' '),
        )
        .pipe(
            z.string()
                .max(
                    SUPPORT_VALIDATION_LIMITS
                        .MAX_SEARCH_LENGTH,

                    'The search query is too long.',
                ),
        );


export const supportOptionalSearchSchema =
    supportSearchTextSchema.default('');


export const supportRequiredSearchSchema =
    supportSearchTextSchema.pipe(
        z.string()
            .min(
                1,

                'Enter a search query.',
            ),
    );


/* =========================================================
   19. SORT SCHEMA

   Values match the actual frontend service and
   the repository ORDER BY allowlist.
========================================================= */

export const supportSortSchema =
    z.enum([
        SUPPORT_SORT_OPTIONS.DEFAULT,

        SUPPORT_SORT_OPTIONS.RELEVANCE,

        SUPPORT_SORT_OPTIONS.NEWEST,

        SUPPORT_SORT_OPTIONS.OLDEST,

        SUPPORT_SORT_OPTIONS.TITLE_ASC,

        SUPPORT_SORT_OPTIONS.TITLE_DESC,
    ]);


/* =========================================================
   20. COMMON ARTICLE FILTER SHAPE
========================================================= */

const SUPPORT_ARTICLE_FILTER_SHAPE = Object.freeze({
    page:
        supportPageSchema,

    pageSize:
        supportPageSizeSchema,

    categoryId:
        supportIdentifierSchema.optional(),

    featured:
        supportQueryBooleanSchema.default(false),

    popular:
        supportQueryBooleanSchema.default(false),
});


/* =========================================================
   21. ARTICLE LIST QUERY SCHEMA
========================================================= */

export const supportArticlesQuerySchema =
    z.object({
        ...SUPPORT_ARTICLE_FILTER_SHAPE,

        search:
            supportOptionalSearchSchema,

        sort:
            supportSortSchema.default(
                SUPPORT_SORT_OPTIONS.DEFAULT,
            ),
    }).strict();


/* =========================================================
   22. ARTICLE SEARCH QUERY SCHEMA

   Search is required for /support/search.

   The frontend does not send an HTTP request
   when its search query is empty.
========================================================= */

export const supportSearchQuerySchema =
    z.object({
        ...SUPPORT_ARTICLE_FILTER_SHAPE,

        search:
            supportRequiredSearchSchema,

        sort:
            supportSortSchema.default(
                SUPPORT_SORT_OPTIONS.RELEVANCE,
            ),
    }).strict();


/* =========================================================
   23. FEATURED ARTICLE LIMIT
========================================================= */

export const supportFeaturedLimitSchema =
    createQueryIntegerSchema({
        minimum: 1,

        maximum:
            SUPPORT_VALIDATION_LIMITS
                .MAX_FEATURED_LIMIT,

        defaultValue:
            SUPPORT_VALIDATION_LIMITS
                .DEFAULT_FEATURED_LIMIT,
    });


export const supportFeaturedArticlesQuerySchema =
    z.object({
        limit:
            supportFeaturedLimitSchema,
    }).strict();


/* =========================================================
   24. RELATED ARTICLE LIMIT
========================================================= */

export const supportRelatedLimitSchema =
    createQueryIntegerSchema({
        minimum: 1,

        maximum:
            SUPPORT_VALIDATION_LIMITS
                .MAX_RELATED_LIMIT,

        defaultValue:
            SUPPORT_VALIDATION_LIMITS
                .DEFAULT_RELATED_LIMIT,
    });


export const supportRelatedArticlesQuerySchema =
    z.object({
        limit:
            supportRelatedLimitSchema,
    }).strict();


/* =========================================================
   25. FAQ FILTER SCHEMA

   The frontend reuses its article filter
   contract when requesting FAQ questions.

   The repository handles unsupported editorial
   flags by returning no matching FAQ questions.
========================================================= */

export const supportFAQQuestionsQuerySchema =
    z.object({
        ...SUPPORT_ARTICLE_FILTER_SHAPE,

        search:
            supportOptionalSearchSchema,

        sort:
            supportSortSchema.default(
                SUPPORT_SORT_OPTIONS.DEFAULT,
            ),
    }).strict();


/* =========================================================
   26. CONTACT SINGLE-LINE TEXT SCHEMA
========================================================= */

function createContactSingleLineSchema({
    minimum = 1,

    maximum,

    label,
}) {
    return z.string()
        .refine(
            (value) =>
                !SINGLE_LINE_CONTROL_PATTERN.test(
                    value,
                ),

            {
                message:
                    `${label} contains invalid characters.`,
            },
        )
        .transform(
            (value) => value.trim(),
        )
        .pipe(
            z.string()
                .min(
                    minimum,

                    minimum === 1
                        ? `${label} is required.`

                        : `${label} must contain at least ${minimum} characters.`,
                )
                .max(
                    maximum,

                    `${label} must not exceed ${maximum} characters.`,
                ),
        );
}


/* =========================================================
   27. CONTACT FIRST NAME SCHEMA
========================================================= */

export const contactFirstNameSchema =
    createContactSingleLineSchema({
        label:
            'First name',

        maximum:
            SUPPORT_VALIDATION_LIMITS
                .MAX_FIRST_NAME_LENGTH,
    });


/* =========================================================
   28. CONTACT LAST NAME SCHEMA
========================================================= */

export const contactLastNameSchema =
    createContactSingleLineSchema({
        label:
            'Last name',

        maximum:
            SUPPORT_VALIDATION_LIMITS
                .MAX_LAST_NAME_LENGTH,
    });


/* =========================================================
   29. CONTACT EMAIL SCHEMA
========================================================= */

export const contactEmailSchema =
    createContactSingleLineSchema({
        label:
            'Email address',

        maximum:
            SUPPORT_VALIDATION_LIMITS
                .MAX_EMAIL_LENGTH,
    })
        .transform(
            (value) => value.toLowerCase(),
        )
        .pipe(
            z.email({
                error:
                    'Enter a valid email address.',
            }),
        );


/* =========================================================
   30. CONTACT PHONE SCHEMA

   Phone is optional.

   Preserve the submitted telephone formatting
   while validating the actual digit count.
========================================================= */

export const contactPhoneSchema =
    z.string()
        .refine(
            (value) =>
                !SINGLE_LINE_CONTROL_PATTERN.test(
                    value,
                ),

            {
                message:
                    'The phone number contains invalid characters.',
            },
        )
        .transform(
            (value) => value.trim(),
        )
        .pipe(
            z.string()
                .max(
                    SUPPORT_VALIDATION_LIMITS
                        .MAX_PHONE_LENGTH,

                    'The phone number is too long.',
                ),
        )
        .superRefine(
            (value, context) => {
                if (!value) {
                    return;
                }

                if (!PHONE_PATTERN.test(value)) {
                    context.addIssue({
                        code: 'custom',

                        message:
                            'Enter a valid phone number.',
                    });

                    return;
                }

                const digits =
                    value.replace(/\D/gu, '');

                if (
                    digits.length <
                    SUPPORT_VALIDATION_LIMITS
                        .MIN_PHONE_DIGITS

                    || digits.length >
                    SUPPORT_VALIDATION_LIMITS
                        .MAX_PHONE_DIGITS
                ) {
                    context.addIssue({
                        code: 'custom',

                        message:
                            'Enter a valid phone number.',
                    });
                }
            },
        )
        .transform(
            (value) => value || null,
        )
        .optional()
        .transform(
            (value) => value ?? null,
        );


/* =========================================================
   31. CONTACT CATEGORY SCHEMA

   The selected category must subsequently be
   resolved against published Contact content.

   This schema only validates identifier syntax.
========================================================= */

export const contactCategorySchema =
    supportIdentifierSchema;


/* =========================================================
   32. CONTACT SUBJECT SCHEMA
========================================================= */

export const contactSubjectSchema =
    createContactSingleLineSchema({
        label:
            'Subject',

        minimum:
            SUPPORT_VALIDATION_LIMITS
                .MIN_SUBJECT_LENGTH,

        maximum:
            SUPPORT_VALIDATION_LIMITS
                .MAX_SUBJECT_LENGTH,
    });


/* =========================================================
   33. CONTACT MESSAGE SCHEMA

   Permit normal multiline messages.

   Reject null bytes and unsupported control
   characters.
========================================================= */

export const contactMessageSchema =
    z.string()
        .refine(
            (value) =>
                !MULTILINE_CONTROL_PATTERN.test(
                    value,
                ),

            {
                message:
                    'The message contains invalid characters.',
            },
        )
        .transform(
            (value) =>
                value
                    .replace(/\r\n?/gu, '\n')
                    .trim(),
        )
        .pipe(
            z.string()
                .min(
                    SUPPORT_VALIDATION_LIMITS
                        .MIN_MESSAGE_LENGTH,

                    'Enter a more descriptive message.',
                )
                .max(
                    SUPPORT_VALIDATION_LIMITS
                        .MAX_MESSAGE_LENGTH,

                    'The message is too long.',
                ),
        );


/* =========================================================
   34. PRIVACY ACKNOWLEDGEMENT SCHEMA

   Only the JSON boolean true is accepted.

   Do not coerce strings or numeric values into
   privacy acknowledgement.
========================================================= */

export const contactPrivacyAcknowledgementSchema =
    z.literal(
        true,

        {
            error:
                'Please acknowledge the Privacy Policy.',
        },
    );


/* =========================================================
   35. PRIVACY POLICY VERSION SCHEMA

   The service must compare this value with the
   actual published Privacy Policy document.

   Never silently replace the submitted version.
========================================================= */

export const contactPrivacyPolicyVersionSchema =
    createContactSingleLineSchema({
        label:
            'Privacy policy version',

        maximum:
            SUPPORT_VALIDATION_LIMITS
                .MAX_PRIVACY_VERSION_LENGTH,
    });


/* =========================================================
   36. CONTACT HONEYPOT SCHEMA

   Omission or an empty string is accepted.

   Whitespace, null, arrays and populated values
   are not accepted.
========================================================= */

export const contactHoneypotSchema =
    z.literal(
        '',

        {
            error:
                'The contact submission is invalid.',
        },
    ).default('');


/* =========================================================
   37. COMPLETE CONTACT SUBMISSION BODY SCHEMA

   No client-controlled:
     customerId
     message status
     database identifiers
     acknowledgement timestamps
     creation timestamps
     attachment data
     administrative notes
========================================================= */

export const contactSubmissionBodySchema =
    z.object({
        firstName:
            contactFirstNameSchema,

        lastName:
            contactLastNameSchema,

        email:
            contactEmailSchema,

        phone:
            contactPhoneSchema,

        category:
            contactCategorySchema,

        subject:
            contactSubjectSchema,

        message:
            contactMessageSchema,

        acceptedPrivacy:
            contactPrivacyAcknowledgementSchema,

        privacyPolicyVersion:
            contactPrivacyPolicyVersionSchema,

        website:
            contactHoneypotSchema,
    }).strict();


/* =========================================================
   38. TRUSTED CONTACT CONTEXT SCHEMA

   This schema is for internal server-side use.

   It must never be applied to req.body as a
   source of customer identity.
========================================================= */

export const contactRepositoryContextSchema =
    z.object({
        customerId:
            supportDatabaseIdSchema.nullable(),
    }).strict();


/* =========================================================
   39. INTERNAL ARTICLE FILTER SCHEMA

   The repository supports query as an internal
   alias for search.

   The HTTP schemas deliberately do not.
========================================================= */

export const internalSupportArticleFiltersSchema =
    z.object({
        ...SUPPORT_ARTICLE_FILTER_SHAPE,

        search:
            supportSearchTextSchema.optional(),

        query:
            supportSearchTextSchema.optional(),

        sort:
            supportSortSchema.default(
                SUPPORT_SORT_OPTIONS.DEFAULT,
            ),
    })
        .strict()
        .superRefine(
            (value, context) => {
                if (
                    value.search !== undefined

                    && value.query !== undefined

                    && value.search !== value.query
                ) {
                    context.addIssue({
                        code: 'custom',

                        path: ['query'],

                        message:
                            'Conflicting support search filters were supplied.',
                    });
                }
            },
        )
        .transform(
            (value) => ({
                page:
                    value.page,

                pageSize:
                    value.pageSize,

                categoryId:
                    value.categoryId,

                featured:
                    value.featured,

                popular:
                    value.popular,

                search:
                    value.search
                    ?? value.query
                    ?? '',

                sort:
                    value.sort,
            }),
        );


/* =========================================================
   40. INTERNAL IDENTIFIER PARSER
========================================================= */

export function parseSupportIdentifier(value) {
    const normalized =
        normalizeSupportIdentifier(value);

    return parseSupportSchema(
        supportIdentifierSchema,

        normalized,

        {
            code:
                SUPPORT_VALIDATION_ERROR_CODES
                    .INVALID_IDENTIFIER,

            location:
                'id',
        },
    );
}


/* =========================================================
   41. INTERNAL PAGINATION PARSER
========================================================= */

export function parseSupportPagination(
    value = {},
) {
    assertSafeSupportRequestStructure(
        value,

        'pagination',
    );

    const parsed =
        parseSupportSchema(
            supportPaginationQuerySchema,

            value,

            {
                code:
                    SUPPORT_VALIDATION_ERROR_CODES
                        .INVALID_PAGINATION,

                location:
                    'pagination',
            },
        );

    return normalizeSupportPagination(
        parsed,
    );
}


/* =========================================================
   42. INTERNAL SEARCH PARSER
========================================================= */

export function parseSupportSearch(
    value,

    {
        required = false,
    } = {},
) {
    const schema =
        required
            ? supportRequiredSearchSchema

            : supportOptionalSearchSchema;

    const parsed =
        parseSupportSchema(
            schema,

            value,

            {
                code:
                    SUPPORT_VALIDATION_ERROR_CODES
                        .INVALID_SEARCH,

                location:
                    'search',
            },
        );

    return normalizeSupportSearch(
        parsed,
    );
}


/* =========================================================
   43. INTERNAL ARTICLE FILTER PARSER
========================================================= */

export function parseInternalSupportArticleFilters(
    value = {},
) {
    assertSafeSupportRequestStructure(
        value,

        'filters',
    );

    const parsed =
        parseSupportSchema(
            internalSupportArticleFiltersSchema,

            value,

            {
                code:
                    SUPPORT_VALIDATION_ERROR_CODES
                        .INVALID_FILTERS,

                location:
                    'filters',
            },
        );

    return normalizeSupportArticleFilters(
        parsed,
    );
}


/* =========================================================
   44. INTERNAL FAQ FILTER PARSER
========================================================= */

export function parseInternalFAQFilters(
    value = {},
) {
    assertFAQEnabled();

    return parseInternalSupportArticleFilters(
        value,
    );
}


/* =========================================================
   45. INTERNAL FEATURED LIMIT PARSER
========================================================= */

export function parseSupportFeaturedLimit(value) {
    return parseSupportSchema(
        supportFeaturedLimitSchema,

        value,

        {
            code:
                SUPPORT_VALIDATION_ERROR_CODES
                    .INVALID_PAGINATION,

            location:
                'limit',
        },
    );
}


/* =========================================================
   46. INTERNAL RELATED LIMIT PARSER
========================================================= */

export function parseSupportRelatedLimit(value) {
    return parseSupportSchema(
        supportRelatedLimitSchema,

        value,

        {
            code:
                SUPPORT_VALIDATION_ERROR_CODES
                    .INVALID_PAGINATION,

            location:
                'limit',
        },
    );
}


/* =========================================================
   47. CONTACT PRIVACY AND HONEYPOT GUARDS

   Use dedicated application error codes without
   exposing submitted honeypot values.
========================================================= */

function assertContactSubmissionRequirements(body) {
    if (
        hasOwn(body, 'website')

        && body.website !== ''
    ) {
        throw createRequestValidationError(
            'The contact submission is invalid.',

            SUPPORT_VALIDATION_ERROR_CODES
                .HONEYPOT_REJECTED,
        );
    }

    if (body.acceptedPrivacy !== true) {
        throw createRequestValidationError(
            'Please acknowledge the Privacy Policy.',

            SUPPORT_VALIDATION_ERROR_CODES
                .PRIVACY_ACKNOWLEDGEMENT_REQUIRED,

            [
                {
                    field:
                        'body.acceptedPrivacy',

                    code:
                        'REQUIRED',

                    message:
                        'Privacy policy acknowledgement is required.',
                },
            ],
        );
    }

    if (
        typeof body.privacyPolicyVersion !== 'string'

        || !body.privacyPolicyVersion.trim()
    ) {
        throw createRequestValidationError(
            'The acknowledged privacy policy version is required.',

            SUPPORT_VALIDATION_ERROR_CODES
                .PRIVACY_VERSION_REQUIRED,

            [
                {
                    field:
                        'body.privacyPolicyVersion',

                    code:
                        'REQUIRED',

                    message:
                        'The privacy policy version is required.',
                },
            ],
        );
    }
}


/* =========================================================
   48. CONTACT SUBMISSION PARSER
========================================================= */

export function parseContactSubmission(value) {
    assertContactSubmissionEnabled();

    assertSafeSupportRequestStructure(
        value,

        'body',
    );

    assertContactSubmissionRequirements(
        value,
    );

    return parseSupportSchema(
        contactSubmissionBodySchema,

        value,

        {
            message:
                'Please correct the contact form information.',

            code:
                SUPPORT_VALIDATION_ERROR_CODES
                    .INVALID_CONTACT_MESSAGE,

            location:
                'body',
        },
    );
}


/* =========================================================
   49. INTERNAL CONTACT CONTEXT PARSER
========================================================= */

export function parseContactRepositoryContext(
    context,
) {
    if (!isPlainObject(context)) {
        throw createInternalValidationError(
            'Trusted contact authentication context is required.',

            SUPPORT_VALIDATION_ERROR_CODES
                .INVALID_CONTACT_CONTEXT,
        );
    }

    return parseSupportSchema(
        contactRepositoryContextSchema,

        context,

        {
            message:
                'The contact authentication context is invalid.',

            code:
                SUPPORT_VALIDATION_ERROR_CODES
                    .INVALID_CONTACT_CONTEXT,

            statusCode:
                500,
        },
    );
}


/* =========================================================
   50. INTERNAL CONTACT PERSISTENCE VALIDATION

   Validate the original contact payload and
   trusted context against the repository.

   This does not write to the database.
========================================================= */

export function validateContactPersistenceInput(
    input,

    context,
) {
    const body =
        parseContactSubmission(input);

    const trustedContext =
        parseContactRepositoryContext(
            context,
        );

    return normalizeContactMessageInput(
        body,

        trustedContext,
    );
}


/* =========================================================
   51. OPERATION VALIDATION
========================================================= */

export function assertSupportValidationOperation(
    operation,
) {
    if (
        typeof operation !== 'string'

        || !SUPPORTED_OPERATIONS.has(operation)
    ) {
        throw createInternalValidationError(
            'The requested support validation operation is invalid.',
        );
    }

    return operation;
}


/* =========================================================
   52. OPERATION FEATURE GUARDS
========================================================= */

const SUPPORT_OPERATION_FEATURE_GUARDS =
    Object.freeze({
        [SUPPORT_VALIDATION_OPERATIONS.CONFIGURATION]:
            assertSupportEnabled,

        [SUPPORT_VALIDATION_OPERATIONS.CATEGORIES]:
            assertKnowledgeBaseEnabled,

        [SUPPORT_VALIDATION_OPERATIONS.CATEGORY]:
            assertKnowledgeBaseEnabled,

        [SUPPORT_VALIDATION_OPERATIONS.ARTICLES]:
            assertKnowledgeBaseEnabled,

        [SUPPORT_VALIDATION_OPERATIONS.ARTICLE]:
            assertKnowledgeBaseEnabled,

        [SUPPORT_VALIDATION_OPERATIONS.FEATURED_ARTICLES]:
            assertKnowledgeBaseEnabled,

        [SUPPORT_VALIDATION_OPERATIONS.RELATED_ARTICLES]:
            assertKnowledgeBaseEnabled,

        [SUPPORT_VALIDATION_OPERATIONS.SEARCH]:
            assertKnowledgeBaseEnabled,

        [SUPPORT_VALIDATION_OPERATIONS.FAQ_CATEGORIES]:
            assertFAQEnabled,

        [SUPPORT_VALIDATION_OPERATIONS.FAQ_QUESTIONS]:
            assertFAQEnabled,

        [SUPPORT_VALIDATION_OPERATIONS.CONTACT_CONFIGURATION]:
            assertContactEnabled,

        [SUPPORT_VALIDATION_OPERATIONS.CONTACT_CATEGORIES]:
            assertContactEnabled,

        [SUPPORT_VALIDATION_OPERATIONS.CHANNELS]:
            assertContactEnabled,

        [SUPPORT_VALIDATION_OPERATIONS.CONTACT_SUBMISSION]:
            assertContactSubmissionEnabled,
    });


export function assertSupportOperationEnabled(
    operation,
) {
    assertSupportValidationOperation(
        operation,
    );

    const guard =
        SUPPORT_OPERATION_FEATURE_GUARDS[
            operation
        ];

    if (typeof guard !== 'function') {
        throw createInternalValidationError(
            'The support feature guard is unavailable.',
        );
    }

    guard();
}


/* =========================================================
   53. HTTP METHOD CONSTANTS
========================================================= */

const SUPPORT_READ_METHODS =
    Object.freeze([
        'GET',

        'HEAD',
    ]);


const SUPPORT_WRITE_METHODS =
    Object.freeze([
        'POST',
    ]);


/* =========================================================
   54. REQUEST DEFINITION FACTORIES
========================================================= */

function createReadRequestDefinition({
    params =
    emptySupportObjectSchema,

    query =
    emptySupportObjectSchema,
} = {}) {
    return Object.freeze({
        methods:
            SUPPORT_READ_METHODS,

        params,

        query,

        body:
            emptySupportObjectSchema,

        acceptsBody:
            false,
    });
}


function createContactRequestDefinition() {
    return Object.freeze({
        methods:
            SUPPORT_WRITE_METHODS,

        params:
            emptySupportObjectSchema,

        query:
            emptySupportObjectSchema,

        body:
            contactSubmissionBodySchema,

        acceptsBody:
            true,
    });
}


/* =========================================================
   55. ENDPOINT-SPECIFIC REQUEST DEFINITIONS
========================================================= */

const SUPPORT_REQUEST_DEFINITIONS =
    Object.freeze({
        [SUPPORT_VALIDATION_OPERATIONS.CONFIGURATION]:
            createReadRequestDefinition(),

        [SUPPORT_VALIDATION_OPERATIONS.CATEGORIES]:
            createReadRequestDefinition(),

        [SUPPORT_VALIDATION_OPERATIONS.CATEGORY]:
            createReadRequestDefinition({
                params:
                    supportIdentifierParamsSchema,
            }),

        [SUPPORT_VALIDATION_OPERATIONS.ARTICLES]:
            createReadRequestDefinition({
                query:
                    supportArticlesQuerySchema,
            }),

        [SUPPORT_VALIDATION_OPERATIONS.ARTICLE]:
            createReadRequestDefinition({
                params:
                    supportIdentifierParamsSchema,
            }),

        [SUPPORT_VALIDATION_OPERATIONS.FEATURED_ARTICLES]:
            createReadRequestDefinition({
                query:
                    supportFeaturedArticlesQuerySchema,
            }),

        [SUPPORT_VALIDATION_OPERATIONS.RELATED_ARTICLES]:
            createReadRequestDefinition({
                params:
                    supportIdentifierParamsSchema,

                query:
                    supportRelatedArticlesQuerySchema,
            }),

        [SUPPORT_VALIDATION_OPERATIONS.SEARCH]:
            createReadRequestDefinition({
                query:
                    supportSearchQuerySchema,
            }),

        [SUPPORT_VALIDATION_OPERATIONS.FAQ_CATEGORIES]:
            createReadRequestDefinition(),

        [SUPPORT_VALIDATION_OPERATIONS.FAQ_QUESTIONS]:
            createReadRequestDefinition({
                query:
                    supportFAQQuestionsQuerySchema,
            }),

        [SUPPORT_VALIDATION_OPERATIONS.CONTACT_CONFIGURATION]:
            createReadRequestDefinition(),

        [SUPPORT_VALIDATION_OPERATIONS.CONTACT_CATEGORIES]:
            createReadRequestDefinition(),

        [SUPPORT_VALIDATION_OPERATIONS.CHANNELS]:
            createReadRequestDefinition(),

        [SUPPORT_VALIDATION_OPERATIONS.CONTACT_SUBMISSION]:
            createContactRequestDefinition(),
    });


/* =========================================================
   56. REQUEST DEFINITION LOOKUP
========================================================= */

function getSupportRequestDefinition(operation) {
    assertSupportValidationOperation(
        operation,
    );

    const definition =
        SUPPORT_REQUEST_DEFINITIONS[
            operation
        ];

    if (!definition) {
        throw createInternalValidationError(
            'The support request definition is unavailable.',
        );
    }

    return definition;
}


/* =========================================================
   57. HTTP METHOD VALIDATION
========================================================= */

function assertSupportRequestMethod(
    req,

    definition,
) {
    const method =
        typeof req.method === 'string'

            ? req.method.toUpperCase()

            : '';

    if (!definition.methods.includes(method)) {
        throw createRequestValidationError(
            'The HTTP method is not supported by this support endpoint.',

            SUPPORT_VALIDATION_ERROR_CODES
                .INVALID_METHOD,

            null,

            405,
        );
    }
}


/* =========================================================
   58. CONTACT CONTENT TYPE VALIDATION

   Contact submissions must use JSON.

   Multipart uploads and form-encoded bodies
   are not supported by this module.
========================================================= */

function assertContactContentType(req) {
    const contentType =
        req.headers?.['content-type'];

    if (typeof contentType !== 'string') {
        throw createRequestValidationError(
            'Contact submissions must use application/json.',

            SUPPORT_VALIDATION_ERROR_CODES
                .UNSUPPORTED_CONTENT_TYPE,

            null,

            415,
        );
    }

    const mediaType =
        contentType
            .split(';', 1)[0]
            .trim()
            .toLowerCase();

    if (mediaType !== 'application/json') {
        throw createRequestValidationError(
            'Contact submissions must use application/json.',

            SUPPORT_VALIDATION_ERROR_CODES
                .UNSUPPORTED_CONTENT_TYPE,

            null,

            415,
        );
    }
}


/* =========================================================
   59. READ REQUEST BODY PROTECTION
========================================================= */

function assertSupportReadRequestHasNoBody(
    req,

    body,
) {
    if (Object.keys(body).length > 0) {
        throw createRequestValidationError(
            'This support endpoint does not accept a request body.',

            SUPPORT_VALIDATION_ERROR_CODES
                .REQUEST_BODY_NOT_ALLOWED,
        );
    }

    const contentLength =
        req.headers?.['content-length'];

    const transferEncoding =
        req.headers?.['transfer-encoding'];

    if (
        (
            contentLength !== undefined

            && contentLength !== '0'
        )

        || transferEncoding !== undefined
    ) {
        throw createRequestValidationError(
            'This support endpoint does not accept a request body.',

            SUPPORT_VALIDATION_ERROR_CODES
                .REQUEST_BODY_NOT_ALLOWED,
        );
    }
}


/* =========================================================
   60. COMPLETE HTTP REQUEST PARSER

   Validate:
     operation
     feature availability
     HTTP method
     content type
     request structure
     route parameters
     query parameters
     body
========================================================= */

export function parseSupportHttpRequest(
    req,

    operation,
) {
    if (!isObject(req)) {
        throw createInternalValidationError(
            'A support HTTP request is required.',
        );
    }

    const definition =
        getSupportRequestDefinition(
            operation,
        );

    assertSupportOperationEnabled(
        operation,
    );

    assertSupportRequestMethod(
        req,

        definition,
    );

    if (definition.acceptsBody) {
        assertContactContentType(req);
    }

    const rawParams =
        getRequestPart(
            req,

            'params',
        );

    const rawQuery =
        getRequestPart(
            req,

            'query',
        );

    const rawBody =
        getRequestPart(
            req,

            'body',
        );

    if (!definition.acceptsBody) {
        assertSupportReadRequestHasNoBody(
            req,

            rawBody,
        );
    }

    const params =
        parseSupportSchema(
            definition.params,

            rawParams,

            {
                location:
                    'params',
            },
        );

    const query =
        parseSupportSchema(
            definition.query,

            rawQuery,

            {
                location:
                    'query',
            },
        );

    const body =
        operation ===
            SUPPORT_VALIDATION_OPERATIONS
                .CONTACT_SUBMISSION

            ? parseContactSubmission(
                rawBody,
            )

            : parseSupportSchema(
                definition.body,

                rawBody,

                {
                    location:
                        'body',
                },
            );

    return {
        params,

        query,

        body,
    };
}


/* =========================================================
   61. IMMUTABLE VALIDATED VALUE HELPERS
========================================================= */

function freezeValidatedValue(value) {
    if (
        value === null

        || typeof value !== 'object'
    ) {
        return value;
    }

    if (Array.isArray(value)) {
        return Object.freeze(
            value.map(
                freezeValidatedValue,
            ),
        );
    }

    if (!isPlainObject(value)) {
        throw createInternalValidationError(
            'An invalid validated support value was produced.',
        );
    }

    const result = {};

    for (
        const [key, item]
        of Object.entries(value)
    ) {
        if (
            UNSAFE_REQUEST_PROPERTIES.has(key)
        ) {
            throw createInternalValidationError(
                'An unsafe validated support value was produced.',
            );
        }

        Object.defineProperty(
            result,

            key,

            {
                value:
                    freezeValidatedValue(item),

                writable:
                    false,

                enumerable:
                    true,

                configurable:
                    false,
            },
        );
    }

    return Object.freeze(result);
}


/* =========================================================
   62. VALIDATED REQUEST ENVELOPE
========================================================= */

function createValidatedSupportEnvelope(
    operation,

    parsed,
) {
    assertSupportValidationOperation(
        operation,
    );

    if (
        !isPlainObject(parsed)

        || !isPlainObject(parsed.params)

        || !isPlainObject(parsed.query)

        || !isPlainObject(parsed.body)
    ) {
        throw createInternalValidationError(
            'The validated support request is invalid.',
        );
    }

    return Object.freeze({
        operation,

        params:
            freezeValidatedValue(
                parsed.params,
            ),

        query:
            freezeValidatedValue(
                parsed.query,
            ),

        body:
            freezeValidatedValue(
                parsed.body,
            ),
    });
}


/* =========================================================
   63. TRUSTED VALIDATED REQUEST STORAGE

   A public req.validatedSupportRequest property
   is not sufficient proof of validation.

   The private WeakMap binds the actual request
   object to the envelope created by middleware.
========================================================= */

const validatedSupportRequests =
    new WeakMap();


/* =========================================================
   64. VALIDATION MIDDLEWARE FACTORY
========================================================= */

export function createSupportValidationMiddleware({
    operation,
} = {}) {
    assertSupportValidationOperation(
        operation,
    );

    getSupportRequestDefinition(
        operation,
    );

    return function supportValidationMiddleware(
        req,

        _res,

        next,
    ) {
        try {
            if (
                validatedSupportRequests.has(req)

                || hasOwn(
                    req,

                    SUPPORT_VALIDATED_REQUEST_PROPERTY,
                )
            ) {
                throw createInternalValidationError(
                    'Support request validation has already been performed.',

                    SUPPORT_VALIDATION_ERROR_CODES
                        .DUPLICATE_VALIDATION,
                );
            }

            const parsed =
                parseSupportHttpRequest(
                    req,

                    operation,
                );

            const envelope =
                createValidatedSupportEnvelope(
                    operation,

                    parsed,
                );

            Object.defineProperty(
                req,

                SUPPORT_VALIDATED_REQUEST_PROPERTY,

                {
                    value:
                        envelope,

                    writable:
                        false,

                    enumerable:
                        false,

                    configurable:
                        false,
                },
            );

            validatedSupportRequests.set(
                req,

                envelope,
            );

            return next();
        } catch (error) {
            return next(error);
        }
    };
}


/* =========================================================
   65. SUPPORT CONFIGURATION VALIDATION
========================================================= */

export const validateSupportConfiguration =
    createSupportValidationMiddleware({
        operation:
            SUPPORT_VALIDATION_OPERATIONS
                .CONFIGURATION,
    });


/* =========================================================
   66. CATEGORY LIST VALIDATION
========================================================= */

export const validateSupportCategories =
    createSupportValidationMiddleware({
        operation:
            SUPPORT_VALIDATION_OPERATIONS
                .CATEGORIES,
    });


/* =========================================================
   67. INDIVIDUAL CATEGORY VALIDATION
========================================================= */

export const validateSupportCategory =
    createSupportValidationMiddleware({
        operation:
            SUPPORT_VALIDATION_OPERATIONS
                .CATEGORY,
    });


/* =========================================================
   68. ARTICLE LIST VALIDATION
========================================================= */

export const validateSupportArticles =
    createSupportValidationMiddleware({
        operation:
            SUPPORT_VALIDATION_OPERATIONS
                .ARTICLES,
    });


/* =========================================================
   69. INDIVIDUAL ARTICLE VALIDATION
========================================================= */

export const validateSupportArticle =
    createSupportValidationMiddleware({
        operation:
            SUPPORT_VALIDATION_OPERATIONS
                .ARTICLE,
    });


/* =========================================================
   70. FEATURED ARTICLES VALIDATION
========================================================= */

export const validateFeaturedSupportArticles =
    createSupportValidationMiddleware({
        operation:
            SUPPORT_VALIDATION_OPERATIONS
                .FEATURED_ARTICLES,
    });


/* =========================================================
   71. RELATED ARTICLES VALIDATION
========================================================= */

export const validateRelatedSupportArticles =
    createSupportValidationMiddleware({
        operation:
            SUPPORT_VALIDATION_OPERATIONS
                .RELATED_ARTICLES,
    });


/* =========================================================
   72. SUPPORT SEARCH VALIDATION
========================================================= */

export const validateSupportSearch =
    createSupportValidationMiddleware({
        operation:
            SUPPORT_VALIDATION_OPERATIONS
                .SEARCH,
    });


/* =========================================================
   73. FAQ CATEGORY VALIDATION
========================================================= */

export const validateFAQCategories =
    createSupportValidationMiddleware({
        operation:
            SUPPORT_VALIDATION_OPERATIONS
                .FAQ_CATEGORIES,
    });


/* =========================================================
   74. FAQ QUESTION VALIDATION
========================================================= */

export const validateFAQQuestions =
    createSupportValidationMiddleware({
        operation:
            SUPPORT_VALIDATION_OPERATIONS
                .FAQ_QUESTIONS,
    });


/* =========================================================
   75. CONTACT CONFIGURATION VALIDATION
========================================================= */

export const validateContactConfiguration =
    createSupportValidationMiddleware({
        operation:
            SUPPORT_VALIDATION_OPERATIONS
                .CONTACT_CONFIGURATION,
    });


/* =========================================================
   76. CONTACT CATEGORY VALIDATION
========================================================= */

export const validateContactCategories =
    createSupportValidationMiddleware({
        operation:
            SUPPORT_VALIDATION_OPERATIONS
                .CONTACT_CATEGORIES,
    });


/* =========================================================
   77. SUPPORT CHANNEL VALIDATION
========================================================= */

export const validateSupportChannels =
    createSupportValidationMiddleware({
        operation:
            SUPPORT_VALIDATION_OPERATIONS
                .CHANNELS,
    });


/* =========================================================
   78. CONTACT SUBMISSION VALIDATION
========================================================= */

export const validateContactSubmission =
    createSupportValidationMiddleware({
        operation:
            SUPPORT_VALIDATION_OPERATIONS
                .CONTACT_SUBMISSION,
    });


/* =========================================================
   79. REQUIRE TRUSTED VALIDATED REQUEST

   Reject:
     unvalidated requests
     forged envelopes
     copied envelopes
     mutable envelopes
     operation mismatches
========================================================= */

export function requireValidatedSupportRequest(
    req,

    expectedOperation,
) {
    assertSupportValidationOperation(
        expectedOperation,
    );

    if (!isObject(req)) {
        throw createInternalValidationError(
            'A validated support request is required.',

            SUPPORT_VALIDATION_ERROR_CODES
                .VALIDATED_REQUEST_REQUIRED,
        );
    }

    const descriptor =
        Object.getOwnPropertyDescriptor(
            req,

            SUPPORT_VALIDATED_REQUEST_PROPERTY,
        );

    const trustedEnvelope =
        validatedSupportRequests.get(req);

    const envelope =
        descriptor?.value;

    if (
        !descriptor

        || descriptor.writable !== false

        || descriptor.configurable !== false

        || !isPlainObject(envelope)

        || envelope !== trustedEnvelope

        || !Object.isFrozen(envelope)

        || !isPlainObject(envelope.params)

        || !Object.isFrozen(envelope.params)

        || !isPlainObject(envelope.query)

        || !Object.isFrozen(envelope.query)

        || !isPlainObject(envelope.body)

        || !Object.isFrozen(envelope.body)
    ) {
        throw createInternalValidationError(
            'A trusted validated support request is required.',

            SUPPORT_VALIDATION_ERROR_CODES
                .VALIDATED_REQUEST_REQUIRED,
        );
    }

    if (
        envelope.operation !== expectedOperation
    ) {
        throw createInternalValidationError(
            'The support validation operation does not match the requested operation.',

            SUPPORT_VALIDATION_ERROR_CODES
                .OPERATION_MISMATCH,
        );
    }

    assertSupportOperationEnabled(
        expectedOperation,
    );

    return envelope;
}


/* =========================================================
   80. VALIDATED REQUEST STATUS CHECK

   Useful for internal middleware diagnostics.

   Controllers should still use
   requireValidatedSupportRequest().
========================================================= */

export function hasValidatedSupportRequest(
    req,

    expectedOperation,
) {
    if (!isObject(req)) {
        return false;
    }

    const envelope =
        validatedSupportRequests.get(req);

    if (!envelope) {
        return false;
    }

    const descriptor =
        Object.getOwnPropertyDescriptor(
            req,

            SUPPORT_VALIDATED_REQUEST_PROPERTY,
        );

    if (
        !descriptor

        || descriptor.value !== envelope

        || !Object.isFrozen(envelope)
    ) {
        return false;
    }

    return expectedOperation === undefined

        ? true

        : envelope.operation === expectedOperation;
}


/* =========================================================
   81. REPOSITORY FILTER INPUT BUILDER

   Pass only supported repository filter fields.

   Do not pass Express request objects or
   computed SQL fragments into the repository.
========================================================= */

function createArticleRepositoryInput(query) {
    const input = {
        page:
            query.page,

        pageSize:
            query.pageSize,

        search:
            query.search,

        featured:
            query.featured,

        popular:
            query.popular,

        sort:
            query.sort,
    };

    if (query.categoryId !== undefined) {
        input.categoryId =
            query.categoryId;
    }

    return Object.freeze(input);
}


/* =========================================================
   82. SUPPORT CONFIGURATION INPUT ADAPTER
========================================================= */

export function toSupportConfigurationInput(req) {
    requireValidatedSupportRequest(
        req,

        SUPPORT_VALIDATION_OPERATIONS
            .CONFIGURATION,
    );

    return Object.freeze({});
}


/* =========================================================
   83. CATEGORY LIST REPOSITORY INPUT
========================================================= */

export function toSupportCategoriesRepositoryInput(
    req,
) {
    requireValidatedSupportRequest(
        req,

        SUPPORT_VALIDATION_OPERATIONS
            .CATEGORIES,
    );

    return Object.freeze({});
}


/* =========================================================
   84. CATEGORY DETAIL REPOSITORY INPUT

   Compatible with:
     findSupportCategory(identifier)
     requireSupportCategory(identifier)
========================================================= */

export function toSupportCategoryRepositoryInput(
    req,
) {
    const validated =
        requireValidatedSupportRequest(
            req,

            SUPPORT_VALIDATION_OPERATIONS
                .CATEGORY,
        );

    return validated.params.id;
}


/* =========================================================
   85. ARTICLE LIST REPOSITORY INPUT

   Compatible with:
     listSupportArticles(options)
========================================================= */

export function toSupportArticlesRepositoryInput(
    req,
) {
    const validated =
        requireValidatedSupportRequest(
            req,

            SUPPORT_VALIDATION_OPERATIONS
                .ARTICLES,
        );

    return createArticleRepositoryInput(
        validated.query,
    );
}


/* =========================================================
   86. ARTICLE DETAIL REPOSITORY INPUT

   Compatible with:
     findSupportArticle(identifier)
     requireSupportArticle(identifier)
========================================================= */

export function toSupportArticleRepositoryInput(
    req,
) {
    const validated =
        requireValidatedSupportRequest(
            req,

            SUPPORT_VALIDATION_OPERATIONS
                .ARTICLE,
        );

    return validated.params.id;
}


/* =========================================================
   87. FEATURED ARTICLE REPOSITORY INPUT

   Compatible with:
     listFeaturedSupportArticles(limit)
========================================================= */

export function toFeaturedSupportArticlesRepositoryInput(
    req,
) {
    const validated =
        requireValidatedSupportRequest(
            req,

            SUPPORT_VALIDATION_OPERATIONS
                .FEATURED_ARTICLES,
        );

    return validated.query.limit;
}


/* =========================================================
   88. RELATED ARTICLE REPOSITORY INPUT

   Compatible with:
     listRelatedSupportArticles(
         articleIdentifier,
         limit
     )
========================================================= */

export function toRelatedSupportArticlesRepositoryInput(
    req,
) {
    const validated =
        requireValidatedSupportRequest(
            req,

            SUPPORT_VALIDATION_OPERATIONS
                .RELATED_ARTICLES,
        );

    return Object.freeze({
        articleIdentifier:
            validated.params.id,

        limit:
            validated.query.limit,
    });
}


/* =========================================================
   89. SEARCH REPOSITORY INPUT

   Compatible with:
     searchSupportArticles(options)
========================================================= */

export function toSupportSearchRepositoryInput(
    req,
) {
    const validated =
        requireValidatedSupportRequest(
            req,

            SUPPORT_VALIDATION_OPERATIONS
                .SEARCH,
        );

    return createArticleRepositoryInput(
        validated.query,
    );
}


/* =========================================================
   90. FAQ CATEGORY REPOSITORY INPUT
========================================================= */

export function toFAQCategoriesRepositoryInput(
    req,
) {
    requireValidatedSupportRequest(
        req,

        SUPPORT_VALIDATION_OPERATIONS
            .FAQ_CATEGORIES,
    );

    return Object.freeze({});
}


/* =========================================================
   91. FAQ QUESTION REPOSITORY INPUT

   Compatible with:
     listFAQQuestions(options)
========================================================= */

export function toFAQQuestionsRepositoryInput(
    req,
) {
    const validated =
        requireValidatedSupportRequest(
            req,

            SUPPORT_VALIDATION_OPERATIONS
                .FAQ_QUESTIONS,
        );

    return createArticleRepositoryInput(
        validated.query,
    );
}


/* =========================================================
   92. CONTACT CONFIGURATION INPUT ADAPTER
========================================================= */

export function toContactConfigurationInput(req) {
    requireValidatedSupportRequest(
        req,

        SUPPORT_VALIDATION_OPERATIONS
            .CONTACT_CONFIGURATION,
    );

    return Object.freeze({});
}


/* =========================================================
   93. CONTACT CATEGORY INPUT ADAPTER
========================================================= */

export function toContactCategoriesInput(req) {
    requireValidatedSupportRequest(
        req,

        SUPPORT_VALIDATION_OPERATIONS
            .CONTACT_CATEGORIES,
    );

    return Object.freeze({});
}


/* =========================================================
   94. SUPPORT CHANNEL INPUT ADAPTER
========================================================= */

export function toSupportChannelsInput(req) {
    requireValidatedSupportRequest(
        req,

        SUPPORT_VALIDATION_OPERATIONS
            .CHANNELS,
    );

    return Object.freeze({});
}


/* =========================================================
   95. CONTACT SUBMISSION INPUT ADAPTER

   Return only validated public form fields.

   Customer identity is intentionally excluded.
========================================================= */

export function toContactSubmissionInput(req) {
    const validated =
        requireValidatedSupportRequest(
            req,

            SUPPORT_VALIDATION_OPERATIONS
                .CONTACT_SUBMISSION,
        );

    const body =
        validated.body;

    return Object.freeze({
        firstName:
            body.firstName,

        lastName:
            body.lastName,

        email:
            body.email,

        phone:
            body.phone,

        category:
            body.category,

        subject:
            body.subject,

        message:
            body.message,

        acceptedPrivacy:
            body.acceptedPrivacy,

        privacyPolicyVersion:
            body.privacyPolicyVersion,

        website:
            body.website,
    });
}


/* =========================================================
   96. CONTACT REPOSITORY INPUT ADAPTER

   The caller must supply trusted authentication
   context separately.

   The service must still verify:
     published contact category
     current privacy policy version
     submission availability
     applicable anti-spam controls

   Preserve the original input shape expected by
   createContactMessage(input, context).
========================================================= */

export function toContactMessageRepositoryInput(
    req,

    context,
) {
    const input =
        toContactSubmissionInput(req);

    const trustedContext =
        parseContactRepositoryContext(
            context,
        );

    /*
     * Perform defensive repository validation.
     *
     * Do not return its normalized persistence
     * DTO as the original input. The repository
     * validates input and context again when
     * createContactMessage() is invoked.
     */

    normalizeContactMessageInput(
        input,

        trustedContext,
    );

    return Object.freeze({
        input,

        context:
            Object.freeze({
                customerId:
                    trustedContext.customerId,
            }),
    });
}


/* =========================================================
   97. PUBLIC VALIDATION MIDDLEWARE REGISTRY

   Used by the future Support routes module to
   reconcile operation-specific middleware.
========================================================= */

export const SUPPORT_REQUEST_VALIDATORS =
    Object.freeze({
        [SUPPORT_VALIDATION_OPERATIONS.CONFIGURATION]:
            validateSupportConfiguration,

        [SUPPORT_VALIDATION_OPERATIONS.CATEGORIES]:
            validateSupportCategories,

        [SUPPORT_VALIDATION_OPERATIONS.CATEGORY]:
            validateSupportCategory,

        [SUPPORT_VALIDATION_OPERATIONS.ARTICLES]:
            validateSupportArticles,

        [SUPPORT_VALIDATION_OPERATIONS.ARTICLE]:
            validateSupportArticle,

        [SUPPORT_VALIDATION_OPERATIONS.FEATURED_ARTICLES]:
            validateFeaturedSupportArticles,

        [SUPPORT_VALIDATION_OPERATIONS.RELATED_ARTICLES]:
            validateRelatedSupportArticles,

        [SUPPORT_VALIDATION_OPERATIONS.SEARCH]:
            validateSupportSearch,

        [SUPPORT_VALIDATION_OPERATIONS.FAQ_CATEGORIES]:
            validateFAQCategories,

        [SUPPORT_VALIDATION_OPERATIONS.FAQ_QUESTIONS]:
            validateFAQQuestions,

        [SUPPORT_VALIDATION_OPERATIONS.CONTACT_CONFIGURATION]:
            validateContactConfiguration,

        [SUPPORT_VALIDATION_OPERATIONS.CONTACT_CATEGORIES]:
            validateContactCategories,

        [SUPPORT_VALIDATION_OPERATIONS.CHANNELS]:
            validateSupportChannels,

        [SUPPORT_VALIDATION_OPERATIONS.CONTACT_SUBMISSION]:
            validateContactSubmission,
    });


/* =========================================================
   98. VALIDATION REGISTRY LOOKUP
========================================================= */

export function getSupportRequestValidator(
    operation,
) {
    assertSupportValidationOperation(
        operation,
    );

    const validator =
        SUPPORT_REQUEST_VALIDATORS[
            operation
        ];

    if (typeof validator !== 'function') {
        throw createInternalValidationError(
            'The support request validator is unavailable.',
        );
    }

    return validator;
}


/* =========================================================
   99. STATIC VALIDATION CONTRACT ASSERTION

   This checks the in-memory registry structure.

   It does not execute HTTP requests, database
   queries or runtime integration tests.
========================================================= */

export function assertSupportValidationCompatibility() {
    for (
        const operation
        of SUPPORT_PUBLIC_VALIDATION_OPERATIONS
    ) {
        const definition =
            getSupportRequestDefinition(
                operation,
            );

        const validator =
            SUPPORT_REQUEST_VALIDATORS[
                operation
            ];

        const featureGuard =
            SUPPORT_OPERATION_FEATURE_GUARDS[
                operation
            ];

        if (
            typeof validator !== 'function'

            || typeof featureGuard !== 'function'

            || !Array.isArray(definition.methods)

            || !definition.methods.length

            || typeof definition.params?.safeParse
            !== 'function'

            || typeof definition.query?.safeParse
            !== 'function'

            || typeof definition.body?.safeParse
            !== 'function'
        ) {
            throw createInternalValidationError(
                'The support validation registry is incomplete.',
            );
        }
    }

    return true;
}


/* =========================================================
   100. VALIDATION CONFIGURATION DIAGNOSTICS
========================================================= */

export function getSupportValidationConfiguration() {
    return {
        enabled:
            supportConfig.enabled === true,

        features: {
            knowledgeBase:
                supportConfig.knowledgeBaseEnabled
                === true,

            faq:
                supportConfig.faqEnabled
                === true,

            contact:
                supportConfig.contactEnabled
                === true,

            contactSubmission:
                supportConfig.contactSubmissionEnabled
                === true,
        },

        operations: [
            ...SUPPORT_PUBLIC_VALIDATION_OPERATIONS,
        ],

        pagination: {
            defaultPageSize:
                SUPPORT_VALIDATION_LIMITS
                    .DEFAULT_PAGE_SIZE,

            maxPageSize:
                SUPPORT_VALIDATION_LIMITS
                    .MAX_PAGE_SIZE,

            maxPage:
                SUPPORT_VALIDATION_LIMITS
                    .MAX_PAGE,
        },

        search: {
            maxLength:
                SUPPORT_VALIDATION_LIMITS
                    .MAX_SEARCH_LENGTH,

            sortOptions:
                Object.values(
                    SUPPORT_SORT_OPTIONS,
                ),
        },

        contact: {
            firstNameMaxLength:
                SUPPORT_VALIDATION_LIMITS
                    .MAX_FIRST_NAME_LENGTH,

            lastNameMaxLength:
                SUPPORT_VALIDATION_LIMITS
                    .MAX_LAST_NAME_LENGTH,

            emailMaxLength:
                SUPPORT_VALIDATION_LIMITS
                    .MAX_EMAIL_LENGTH,

            phoneMaxLength:
                SUPPORT_VALIDATION_LIMITS
                    .MAX_PHONE_LENGTH,

            subjectMinLength:
                SUPPORT_VALIDATION_LIMITS
                    .MIN_SUBJECT_LENGTH,

            subjectMaxLength:
                SUPPORT_VALIDATION_LIMITS
                    .MAX_SUBJECT_LENGTH,

            messageMinLength:
                SUPPORT_VALIDATION_LIMITS
                    .MIN_MESSAGE_LENGTH,

            messageMaxLength:
                SUPPORT_VALIDATION_LIMITS
                    .MAX_MESSAGE_LENGTH,

            privacyAcknowledgementRequired:
                true,

            privacyPolicyVersionRequired:
                true,

            honeypotValidationEnabled:
                true,

            trustedCustomerContextRequired:
                true,

            attachmentsAccepted:
                false,
        },

        security: {
            strictSchemas:
                true,

            unexpectedFieldsRejected:
                true,

            previewRequestsRejected:
                true,

            immutableRequestEnvelopes:
                true,

            trustedRequestRegistry:
                true,

            clientCustomerIdentifiersAccepted:
                false,
        },

        runtimeVerified:
            false,
    };
}


/* =========================================================
   101. DEFAULT VALIDATION EXPORT
========================================================= */

const supportValidation = Object.freeze({
    SUPPORT_VALIDATION_OPERATIONS,

    SUPPORT_VALIDATED_REQUEST_PROPERTY,

    SUPPORT_PUBLIC_VALIDATION_OPERATIONS,

    SUPPORT_VALIDATION_LIMITS,

    SUPPORT_VALIDATION_ERROR_CODES,

    SUPPORT_REQUEST_VALIDATORS,

    SupportValidationError,

    formatSupportValidationIssues,

    parseSupportSchema,

    assertSafeSupportRequestStructure,

    emptySupportObjectSchema,

    supportIdentifierSchema,

    supportIdentifierParamsSchema,

    supportDatabaseIdSchema,

    supportPageSchema,

    supportPageSizeSchema,

    supportPaginationQuerySchema,

    supportQueryBooleanSchema,

    supportOptionalSearchSchema,

    supportRequiredSearchSchema,

    supportSortSchema,

    supportArticlesQuerySchema,

    supportSearchQuerySchema,

    supportFeaturedLimitSchema,

    supportFeaturedArticlesQuerySchema,

    supportRelatedLimitSchema,

    supportRelatedArticlesQuerySchema,

    supportFAQQuestionsQuerySchema,

    contactFirstNameSchema,

    contactLastNameSchema,

    contactEmailSchema,

    contactPhoneSchema,

    contactCategorySchema,

    contactSubjectSchema,

    contactMessageSchema,

    contactPrivacyAcknowledgementSchema,

    contactPrivacyPolicyVersionSchema,

    contactHoneypotSchema,

    contactSubmissionBodySchema,

    contactRepositoryContextSchema,

    internalSupportArticleFiltersSchema,

    parseSupportIdentifier,

    parseSupportPagination,

    parseSupportSearch,

    parseInternalSupportArticleFilters,

    parseInternalFAQFilters,

    parseSupportFeaturedLimit,

    parseSupportRelatedLimit,

    parseContactSubmission,

    parseContactRepositoryContext,

    validateContactPersistenceInput,

    assertSupportValidationOperation,

    assertSupportOperationEnabled,

    parseSupportHttpRequest,

    createSupportValidationMiddleware,

    validateSupportConfiguration,

    validateSupportCategories,

    validateSupportCategory,

    validateSupportArticles,

    validateSupportArticle,

    validateFeaturedSupportArticles,

    validateRelatedSupportArticles,

    validateSupportSearch,

    validateFAQCategories,

    validateFAQQuestions,

    validateContactConfiguration,

    validateContactCategories,

    validateSupportChannels,

    validateContactSubmission,

    requireValidatedSupportRequest,

    hasValidatedSupportRequest,

    toSupportConfigurationInput,

    toSupportCategoriesRepositoryInput,

    toSupportCategoryRepositoryInput,

    toSupportArticlesRepositoryInput,

    toSupportArticleRepositoryInput,

    toFeaturedSupportArticlesRepositoryInput,

    toRelatedSupportArticlesRepositoryInput,

    toSupportSearchRepositoryInput,

    toFAQCategoriesRepositoryInput,

    toFAQQuestionsRepositoryInput,

    toContactConfigurationInput,

    toContactCategoriesInput,

    toSupportChannelsInput,

    toContactSubmissionInput,

    toContactMessageRepositoryInput,

    getSupportRequestValidator,

    assertSupportValidationCompatibility,

    getSupportValidationConfiguration,
});


export default supportValidation;
