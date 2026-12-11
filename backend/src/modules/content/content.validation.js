import { z } from 'zod';

import {
    contentConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    CONTENT_REPOSITORY_LIMITS,
    CONTENT_PAGE_KEYS,
    CONTENT_PAGE_STATUSES,
    CONTENT_LEGAL_PAGE_KEYS,
    assertContentEnabled,
    assertContentPageEnabled,
    assertHomepageEnabled,
    assertNavigationEnabled,
    assertFooterEnabled,
    normalizeContentPageKey,
    normalizeContentSectionKey,
    normalizeContentEffectiveDate,
    normalizePublicContent,
    isContentVisible,
} from './content.repository.js';

/* =========================================================
   SUE — DYNAMIC WEBSITE CONTENT VALIDATION

   File:
   src/modules/content/content.validation.js

   Responsibilities:
   - Strict public request validation
   - Page identifier normalization
   - Case-sensitive section identifiers
   - Homepage request validation
   - Navigation and footer validation
   - SEO validation
   - Legal document validation
   - Feature availability enforcement
   - Public publication restrictions
   - Operation-specific request envelopes
   - Repository input adapters
   - Stored content integrity validation

   Public content operations are read-only.

   No public draft previews or content mutations.
========================================================= */

/* =========================================================
   1. VALIDATION LIMITS
========================================================= */

export const CONTENT_VALIDATION_LIMITS =
    Object.freeze({
        PAGE_KEY_MAX_LENGTH:
            CONTENT_REPOSITORY_LIMITS.PAGE_KEY_MAX_LENGTH,

        SECTION_KEY_MAX_LENGTH:
            CONTENT_REPOSITORY_LIMITS.SECTION_KEY_MAX_LENGTH,

        TITLE_MAX_LENGTH:
            CONTENT_REPOSITORY_LIMITS.TITLE_MAX_LENGTH,

        SEO_TITLE_MAX_LENGTH:
            CONTENT_REPOSITORY_LIMITS.SEO_TITLE_MAX_LENGTH,

        SEO_DESCRIPTION_MAX_LENGTH:
            CONTENT_REPOSITORY_LIMITS.SEO_DESCRIPTION_MAX_LENGTH,

        IMAGE_URL_MAX_LENGTH:
            CONTENT_REPOSITORY_LIMITS.IMAGE_URL_MAX_LENGTH,

        VERSION_MAX_LENGTH:
            CONTENT_REPOSITORY_LIMITS.VERSION_MAX_LENGTH,

        MAX_SECTIONS:
            CONTENT_REPOSITORY_LIMITS.MAX_SECTIONS,

        MAX_PAGE_LIMIT:
            CONTENT_REPOSITORY_LIMITS.MAX_PAGE_LIMIT,

        DEFAULT_PAGE_LIMIT:
            CONTENT_REPOSITORY_LIMITS.DEFAULT_PAGE_LIMIT,

        MAX_VALIDATION_ISSUES: 25,

        MAX_INTERNAL_OFFSET: 1000000,

        MAX_UNSIGNED_BIGINT:
            '18446744073709551615',
    });

/* =========================================================
   2. VALIDATION OPERATIONS
========================================================= */

export const CONTENT_VALIDATION_OPERATIONS =
    Object.freeze({
        PAGE:
            'getContentPage',

        SECTION:
            'getContentSection',

        SEO:
            'getContentPageSeo',

        HOMEPAGE:
            'getHomepageContent',

        NAVIGATION:
            'getNavigationContent',

        FOOTER:
            'getFooterContent',

        INTERNAL_DOCUMENT:
            'internalContentDocument',

        INTERNAL_SECTION:
            'internalContentSection',

        INTERNAL_SEO:
            'internalContentSeo',

        INTERNAL_LEGAL_DOCUMENT:
            'internalLegalContentDocument',

        INTERNAL_PAGE_LIST:
            'internalContentPageList',
    });

/* =========================================================
   3. PUBLIC VALIDATION OPERATIONS
========================================================= */

export const PUBLIC_CONTENT_OPERATIONS =
    Object.freeze([
        CONTENT_VALIDATION_OPERATIONS.PAGE,

        CONTENT_VALIDATION_OPERATIONS.SECTION,

        CONTENT_VALIDATION_OPERATIONS.SEO,

        CONTENT_VALIDATION_OPERATIONS.HOMEPAGE,

        CONTENT_VALIDATION_OPERATIONS.NAVIGATION,

        CONTENT_VALIDATION_OPERATIONS.FOOTER,
    ]);

/* =========================================================
   4. VALIDATED REQUEST PROPERTY
========================================================= */

export const CONTENT_VALIDATED_REQUEST_PROPERTY =
    'validatedContentRequest';

/* =========================================================
   5. VALIDATION ERROR CODES
========================================================= */

export const CONTENT_VALIDATION_ERROR_CODES =
    Object.freeze({
        VALIDATION_FAILED:
            'CONTENT_VALIDATION_FAILED',

        INVALID_PAGE_KEY:
            'INVALID_CONTENT_PAGE_KEY',

        INVALID_SECTION_KEY:
            'INVALID_CONTENT_SECTION_KEY',

        INVALID_REQUEST_PARAMS:
            'INVALID_CONTENT_REQUEST_PARAMS',

        INVALID_REQUEST_QUERY:
            'INVALID_CONTENT_REQUEST_QUERY',

        INVALID_REQUEST_BODY:
            'INVALID_CONTENT_REQUEST_BODY',

        INVALID_REQUEST_METHOD:
            'INVALID_CONTENT_REQUEST_METHOD',

        INVALID_OPERATION:
            'INVALID_CONTENT_VALIDATION_OPERATION',

        VALIDATED_REQUEST_REQUIRED:
            'VALIDATED_CONTENT_REQUEST_REQUIRED',

        OPERATION_MISMATCH:
            'CONTENT_VALIDATION_OPERATION_MISMATCH',

        DUPLICATE_VALIDATION:
            'DUPLICATE_CONTENT_VALIDATION',

        INVALID_DOCUMENT:
            'INVALID_CONTENT_DOCUMENT',

        INVALID_SECTION:
            'INVALID_CONTENT_SECTION',

        INVALID_SEO:
            'INVALID_CONTENT_SEO',

        INVALID_METADATA:
            'INVALID_CONTENT_METADATA',

        INVALID_LEGAL_DOCUMENT:
            'INVALID_LEGAL_CONTENT_DOCUMENT',

        LEGAL_VERSION_REQUIRED:
            'LEGAL_CONTENT_VERSION_REQUIRED',

        LEGAL_EFFECTIVE_DATE_REQUIRED:
            'LEGAL_CONTENT_EFFECTIVE_DATE_REQUIRED',

        PUBLICATION_REQUIRED:
            'CONTENT_PUBLICATION_REQUIRED',

        PREVIEW_UNAVAILABLE:
            'CONTENT_PREVIEW_UNAVAILABLE',

        INVALID_PAGINATION:
            'INVALID_CONTENT_PAGINATION',

        INVALID_NAVIGATION:
            'INVALID_NAVIGATION_CONTENT',

        INVALID_FOOTER:
            'INVALID_FOOTER_CONTENT',

        INVALID_HOMEPAGE:
            'INVALID_HOMEPAGE_CONTENT',

        RESPONSE_IDENTITY_MISMATCH:
            'CONTENT_RESPONSE_IDENTITY_MISMATCH',

        MUTATION_UNSUPPORTED:
            'CONTENT_MUTATION_UNSUPPORTED',
    });

/* =========================================================
   6. VALIDATION ERROR CLASS
========================================================= */

export class ContentValidationError extends ApiError {
    constructor(
        message,

        code =
        CONTENT_VALIDATION_ERROR_CODES
            .VALIDATION_FAILED,

        details = [],

        statusCode = 422,
    ) {
        super(
            statusCode,

            message,

            {
                code,

                details,

                isOperational:
                    statusCode < 500
                    || statusCode === 503,

                expose:
                    statusCode < 500
                    || statusCode === 503,
            },
        );

        this.name =
            'ContentValidationError';
    }
}

/* =========================================================
   7. GENERAL HELPERS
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

function hasOwn(object, key) {
    return (
        object !== null

        && object !== undefined

        && Object.prototype.hasOwnProperty.call(
            object,

            key,
        )
    );
}

function createInternalValidationError(
    message,

    code =
    CONTENT_VALIDATION_ERROR_CODES
        .INVALID_DOCUMENT,
) {
    return new ContentValidationError(
        message,

        code,

        [],

        500,
    );
}

/* =========================================================
   8. FORMAT ZOD VALIDATION ISSUES

   Do not return raw request values, JSON payloads,
   stack traces or database information.
========================================================= */

export function formatContentValidationIssues(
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

            CONTENT_VALIDATION_LIMITS
                .MAX_VALIDATION_ISSUES,
        )
        .map((issue) => {
            const path =
                Array.isArray(issue.path)

                    ? issue.path.map(String)

                    : [];

            const field = [
                ...(location ? [location] : []),

                ...path,
            ].join('.');

            return {
                field:
                    field || 'request',

                code:
                    typeof issue.code === 'string'

                        ? issue.code

                        : 'invalid_value',

                message:
                    typeof issue.message === 'string'

                        ? issue.message

                        : 'Invalid content value.',
            };
        });
}

/* =========================================================
   9. GENERIC SCHEMA PARSER
========================================================= */

export function parseContentSchema(
    schema,

    value,

    {
        message =
        'The content request contains invalid information.',

        code =
        CONTENT_VALIDATION_ERROR_CODES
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
            'The content validation schema is unavailable.',

            CONTENT_VALIDATION_ERROR_CODES
                .INVALID_OPERATION,
        );
    }

    const result =
        schema.safeParse(value);

    if (!result.success) {
        throw new ContentValidationError(
            message,

            code,

            formatContentValidationIssues(
                result.error,

                location,
            ),

            statusCode,
        );
    }

    return result.data;
}

/* =========================================================
   10. PAGE KEY SCHEMA

   Database maximum: 100 characters.

   Frontend page identifiers are normalized
   to lowercase.
========================================================= */

export const contentPageKeySchema =
    z.string()
        .trim()
        .min(
            1,

            'A page identifier is required.',
        )
        .max(
            CONTENT_VALIDATION_LIMITS
                .PAGE_KEY_MAX_LENGTH,
        )
        .regex(
            /^[a-zA-Z0-9_-]+$/,

            'The page identifier is invalid.',
        )
        .transform(
            (value) =>
                normalizeContentPageKey(value),
        );

/* =========================================================
   11. SECTION KEY SCHEMA

   Preserve camelCase identifiers.

   Examples:
   - aboutPreview
   - featuredBooks
   - wellnessPrograms
========================================================= */

export const contentSectionKeySchema =
    z.string()
        .trim()
        .min(
            1,

            'A section identifier is required.',
        )
        .max(
            CONTENT_VALIDATION_LIMITS
                .SECTION_KEY_MAX_LENGTH,
        )
        .regex(
            /^[a-zA-Z0-9_-]+$/,

            'The section identifier is invalid.',
        )
        .transform(
            (value) =>
                normalizeContentSectionKey(value),
        );

/* =========================================================
   12. DATABASE IDENTIFIER SCHEMA

   Repository returns BIGINT identifiers
   as strings to preserve precision.
========================================================= */

export const contentIdSchema =
    z.string()
        .regex(
            /^[1-9]\d{0,19}$/,

            'The content identifier is invalid.',
        )
        .refine(
            (value) => {
                if (!/^[1-9]\d{0,19}$/.test(value)) {
                    return false;
                }

                return (
                    BigInt(value)

                    <= BigInt(
                        CONTENT_VALIDATION_LIMITS
                            .MAX_UNSIGNED_BIGINT,
                    )
                );
            },

            {
                message:
                    'The content identifier exceeds the supported range.',
            },
        );

/* =========================================================
   13. PAGE STATUS SCHEMAS
========================================================= */

export const contentPageStatusSchema =
    z.enum([
        CONTENT_PAGE_STATUSES.DRAFT,

        CONTENT_PAGE_STATUSES.PUBLISHED,
    ]);

export const publishedContentStatusSchema =
    z.literal(
        CONTENT_PAGE_STATUSES.PUBLISHED,
    );

/* =========================================================
   14. LEGAL PAGE IDENTIFIER SCHEMA
========================================================= */

export const legalContentPageKeySchema =
    contentPageKeySchema.refine(
        (value) =>
            CONTENT_LEGAL_PAGE_KEYS.includes(value),

        {
            message:
                'The requested page is not a supported legal page.',
        },
    );

/* =========================================================
   15. HOMEPAGE SECTION IDENTIFIERS

   Recovered from the frontend Homepage service.

   Used for internal homepage integration checks.

   Generic page section requests are not restricted
   to these identifiers.
========================================================= */

export const HOME_CONTENT_SECTION_KEYS =
    Object.freeze({
        HERO:
            'hero',

        BENEFITS:
            'benefits',

        FEATURED_BOOKS:
            'featuredBooks',

        WELLNESS_PROGRAMS:
            'wellnessPrograms',

        LATEST_BLOG:
            'latestBlog',

        ABOUT_PREVIEW:
            'aboutPreview',

        NEWSLETTER:
            'newsletter',
    });

export const HOME_CONTENT_SECTION_KEY_VALUES =
    Object.freeze(
        Object.values(
            HOME_CONTENT_SECTION_KEYS,
        ),
    );

export const homeContentSectionKeySchema =
    contentSectionKeySchema.refine(
        (value) =>
            HOME_CONTENT_SECTION_KEY_VALUES
                .includes(value),

        {
            message:
                'The homepage section is not supported by the current frontend.',
        },
    );

/* =========================================================
   16. TEXT SCHEMAS
========================================================= */

export const contentTitleSchema =
    z.string()
        .trim()
        .min(1)
        .max(
            CONTENT_VALIDATION_LIMITS
                .TITLE_MAX_LENGTH,
        );

export const contentVersionSchema =
    z.string()
        .trim()
        .min(1)
        .max(
            CONTENT_VALIDATION_LIMITS
                .VERSION_MAX_LENGTH,
        );

export const contentSeoTitleSchema =
    z.string()
        .trim()
        .min(1)
        .max(
            CONTENT_VALIDATION_LIMITS
                .SEO_TITLE_MAX_LENGTH,
        );

export const contentSeoDescriptionSchema =
    z.string()
        .trim()
        .max(
            CONTENT_VALIDATION_LIMITS
                .SEO_DESCRIPTION_MAX_LENGTH,
        );

/* =========================================================
   17. DATE-ONLY VALIDATION
========================================================= */

function isValidContentDate(value) {
    if (
        typeof value !== 'string'

        || !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        return false;
    }

    try {
        return (
            normalizeContentEffectiveDate(value)

            === value
        );
    } catch {
        return false;
    }
}

export const contentEffectiveDateSchema =
    z.string()
        .refine(
            isValidContentDate,

            {
                message:
                    'The effective date is invalid.',
            },
        );

/* =========================================================
   18. ISO DATETIME VALIDATION

   Match repository Date.toISOString() output.
========================================================= */

function isValidContentDateTime(value) {
    if (
        typeof value !== 'string'

        || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
            .test(value)
    ) {
        return false;
    }

    const date =
        new Date(value);

    return (
        Number.isFinite(date.getTime())

        && date.toISOString() === value
    );
}

export const contentDateTimeSchema =
    z.string()
        .refine(
            isValidContentDateTime,

            {
                message:
                    'The content timestamp is invalid.',
            },
        );

/* =========================================================
   19. PUBLIC IMAGE URL VALIDATION

   Compatible with repository SEO image handling.

   Allowed:
   - HTTP
   - HTTPS
   - Root-relative website paths

   Disallowed:
   - Executable URL schemes
   - Embedded credentials
   - Protocol-relative URLs
   - Control characters
   - Backslashes
========================================================= */

export function isValidPublicContentImageUrl(value) {
    if (
        typeof value !== 'string'

        || value.length === 0

        || value.length >
        CONTENT_VALIDATION_LIMITS
            .IMAGE_URL_MAX_LENGTH

        || /[\u0000-\u001F\u007F\\]/.test(value)
    ) {
        return false;
    }

    if (
        value.startsWith('/')

        && !value.startsWith('//')
    ) {
        return true;
    }

    try {
        const url =
            new URL(value);

        return (
            ['http:', 'https:'].includes(
                url.protocol,
            )

            && !url.username

            && !url.password
        );
    } catch {
        return false;
    }
}

export const contentImageUrlSchema =
    z.string()
        .trim()
        .max(
            CONTENT_VALIDATION_LIMITS
                .IMAGE_URL_MAX_LENGTH,
        )
        .refine(
            isValidPublicContentImageUrl,

            {
                message:
                    'The content image URL is invalid.',
            },
        );

/* =========================================================
   20. EMPTY PUBLIC REQUEST SCHEMAS

   The frontend does not require query parameters
   for the supported public content endpoints.

   Cache refresh is handled through HTTP headers.

   Reject:
   - preview
   - includeDrafts
   - includeDisabled
   - status
   - unpublished
   - arbitrary pagination
   - unexpected request bodies
========================================================= */

export const emptyContentParamsSchema =
    z.object({}).strict();

export const emptyContentQuerySchema =
    z.object({}).strict();

export const emptyContentBodySchema =
    z.object({}).strict();

/* =========================================================
   21. PAGE ROUTE PARAMETERS

   GET /content/pages/:page
========================================================= */

export const contentPageParamsSchema =
    z.object({
        page:
            contentPageKeySchema,
    }).strict();

/* =========================================================
   22. SECTION ROUTE PARAMETERS

   GET /content/pages/:page/sections/:section
========================================================= */

export const contentSectionParamsSchema =
    z.object({
        page:
            contentPageKeySchema,

        section:
            contentSectionKeySchema,
    }).strict();

/* =========================================================
   23. SEO ROUTE PARAMETERS

   GET /content/pages/:page/seo
========================================================= */

export const contentSeoParamsSchema =
    contentPageParamsSchema;

/* =========================================================
   24. PUBLIC REQUEST SCHEMAS
========================================================= */

export const getContentPageRequestSchema =
    z.object({
        params:
            contentPageParamsSchema,

        query:
            emptyContentQuerySchema,

        body:
            emptyContentBodySchema,
    }).strict();

export const getContentSectionRequestSchema =
    z.object({
        params:
            contentSectionParamsSchema,

        query:
            emptyContentQuerySchema,

        body:
            emptyContentBodySchema,
    }).strict();

export const getContentSeoRequestSchema =
    z.object({
        params:
            contentSeoParamsSchema,

        query:
            emptyContentQuerySchema,

        body:
            emptyContentBodySchema,
    }).strict();

export const getHomepageContentRequestSchema =
    z.object({
        params:
            emptyContentParamsSchema,

        query:
            emptyContentQuerySchema,

        body:
            emptyContentBodySchema,
    }).strict();

export const getNavigationContentRequestSchema =
    getHomepageContentRequestSchema;

export const getFooterContentRequestSchema =
    getHomepageContentRequestSchema;

/* =========================================================
   25. PUBLIC OPERATION SCHEMA REGISTRY
========================================================= */

export const PUBLIC_CONTENT_REQUEST_SCHEMAS =
    Object.freeze({
        [CONTENT_VALIDATION_OPERATIONS.PAGE]:
            getContentPageRequestSchema,

        [CONTENT_VALIDATION_OPERATIONS.SECTION]:
            getContentSectionRequestSchema,

        [CONTENT_VALIDATION_OPERATIONS.SEO]:
            getContentSeoRequestSchema,

        [CONTENT_VALIDATION_OPERATIONS.HOMEPAGE]:
            getHomepageContentRequestSchema,

        [CONTENT_VALIDATION_OPERATIONS.NAVIGATION]:
            getNavigationContentRequestSchema,

        [CONTENT_VALIDATION_OPERATIONS.FOOTER]:
            getFooterContentRequestSchema,
    });

/* =========================================================
   26. PUBLIC OPERATION VALIDATION
========================================================= */

export function isPublicContentOperation(operation) {
    return PUBLIC_CONTENT_OPERATIONS.includes(
        operation,
    );
}

export function assertPublicContentOperation(operation) {
    if (!isPublicContentOperation(operation)) {
        throw createInternalValidationError(
            'The content validation operation is unsupported.',

            CONTENT_VALIDATION_ERROR_CODES
                .INVALID_OPERATION,
        );
    }

    return operation;
}

/* =========================================================
   27. REQUEST INPUT EXTRACTION

   Do not copy:
   - Express request object
   - Cookies
   - Sessions
   - Authentication data
   - Internal request metadata

   Express may leave req.body undefined for GET.
========================================================= */

export function extractContentRequestInput(req) {
    if (!isObject(req)) {
        throw createInternalValidationError(
            'The content request is unavailable.',
        );
    }

    return {
        params:
            req.params === undefined

                ? {}

                : req.params,

        query:
            req.query === undefined

                ? {}

                : req.query,

        body:
            req.body === undefined

                ? {}

                : req.body,
    };
}

/* =========================================================
   28. PUBLIC REQUEST METHOD ENFORCEMENT

   HEAD is allowed because Express may use a GET
   handler to satisfy a HEAD request.

   Other methods are not supported by these
   validation operations.
========================================================= */

export function assertContentReadMethod(req) {
    const method =
        typeof req?.method === 'string'

            ? req.method.toUpperCase()

            : '';

    if (!['GET', 'HEAD'].includes(method)) {
        throw new ContentValidationError(
            'The requested content operation is read-only.',

            CONTENT_VALIDATION_ERROR_CODES
                .INVALID_REQUEST_METHOD,

            [],

            405,
        );
    }

    return method;
}

/* =========================================================
   29. PUBLIC PREVIEW RESTRICTIONS
========================================================= */

const PUBLIC_PREVIEW_FIELDS =
    new Set([
        'preview',

        'ispreview',

        'draft',

        'drafts',

        'includedrafts',

        'includeunpublished',

        'includedisabled',

        'includehidden',

        'previewtoken',

        'previewkey',

        'previewsecret',
    ]);

function normalizeRequestFieldName(value) {
    return String(value)
        .replace(/[^a-zA-Z0-9]/g, '')
        .toLowerCase();
}

export function assertPublicContentPreviewUnsupported(
    input,
) {
    const containers = [
        input?.params,

        input?.query,

        input?.body,
    ];

    for (const container of containers) {
        if (!isObject(container)) {
            continue;
        }

        for (const key of Object.keys(container)) {
            if (
                PUBLIC_PREVIEW_FIELDS.has(
                    normalizeRequestFieldName(key),
                )
            ) {
                throw new ContentValidationError(
                    'Public content previews are not supported.',

                    CONTENT_VALIDATION_ERROR_CODES
                        .PREVIEW_UNAVAILABLE,

                    [],

                    403,
                );
            }
        }
    }
}

/* =========================================================
   30. FEATURE GUARDS
========================================================= */

export function assertContentValidationEnabled() {
    assertContentEnabled();
}

export function assertContentPageValidationEnabled(
    pageKey,
) {
    return assertContentPageEnabled(pageKey);
}

export function assertHomepageValidationEnabled() {
    assertHomepageEnabled();
}

export function assertNavigationValidationEnabled() {
    assertNavigationEnabled();
}

export function assertFooterValidationEnabled() {
    assertFooterEnabled();
}

/* =========================================================
   31. OPERATION-SPECIFIC FEATURE ENFORCEMENT
========================================================= */

export function assertContentOperationEnabled(
    operation,

    request,
) {
    assertPublicContentOperation(operation);

    assertContentValidationEnabled();

    switch (operation) {
        case CONTENT_VALIDATION_OPERATIONS.PAGE:

        case CONTENT_VALIDATION_OPERATIONS.SECTION:

        case CONTENT_VALIDATION_OPERATIONS.SEO:
            assertContentPageValidationEnabled(
                request.params.page,
            );

            break;

        case CONTENT_VALIDATION_OPERATIONS.HOMEPAGE:
            assertHomepageValidationEnabled();

            break;

        case CONTENT_VALIDATION_OPERATIONS.NAVIGATION:
            assertNavigationValidationEnabled();

            break;

        case CONTENT_VALIDATION_OPERATIONS.FOOTER:
            assertFooterValidationEnabled();

            break;

        default:
            throw createInternalValidationError(
                'The content operation is unsupported.',

                CONTENT_VALIDATION_ERROR_CODES
                    .INVALID_OPERATION,
            );
    }
}

/* =========================================================
   32. GENERIC PUBLIC REQUEST PARSER
========================================================= */

export function parsePublicContentRequest(
    operation,

    req,
) {
    assertPublicContentOperation(operation);

    assertContentReadMethod(req);

    const input =
        extractContentRequestInput(req);

    assertPublicContentPreviewUnsupported(input);

    const schema =
        PUBLIC_CONTENT_REQUEST_SCHEMAS[operation];

    const parsed =
        parseContentSchema(
            schema,

            input,

            {
                message:
                    'The content request contains invalid information.',

                code:
                    CONTENT_VALIDATION_ERROR_CODES
                        .VALIDATION_FAILED,
            },
        );

    assertContentOperationEnabled(
        operation,

        parsed,
    );

    return parsed;
}

/* =========================================================
   33. INDIVIDUAL PUBLIC REQUEST PARSERS
========================================================= */

export function parseGetContentPageRequest(req) {
    return parsePublicContentRequest(
        CONTENT_VALIDATION_OPERATIONS.PAGE,

        req,
    );
}

export function parseGetContentSectionRequest(req) {
    return parsePublicContentRequest(
        CONTENT_VALIDATION_OPERATIONS.SECTION,

        req,
    );
}

export function parseGetContentSeoRequest(req) {
    return parsePublicContentRequest(
        CONTENT_VALIDATION_OPERATIONS.SEO,

        req,
    );
}

export function parseGetHomepageContentRequest(req) {
    return parsePublicContentRequest(
        CONTENT_VALIDATION_OPERATIONS.HOMEPAGE,

        req,
    );
}

export function parseGetNavigationContentRequest(req) {
    return parsePublicContentRequest(
        CONTENT_VALIDATION_OPERATIONS.NAVIGATION,

        req,
    );
}

export function parseGetFooterContentRequest(req) {
    return parsePublicContentRequest(
        CONTENT_VALIDATION_OPERATIONS.FOOTER,

        req,
    );
}

/* =========================================================
   34. PUBLIC REQUEST PARSER REGISTRY
========================================================= */

export const PUBLIC_CONTENT_REQUEST_VALIDATORS =
    Object.freeze({
        [CONTENT_VALIDATION_OPERATIONS.PAGE]:
            parseGetContentPageRequest,

        [CONTENT_VALIDATION_OPERATIONS.SECTION]:
            parseGetContentSectionRequest,

        [CONTENT_VALIDATION_OPERATIONS.SEO]:
            parseGetContentSeoRequest,

        [CONTENT_VALIDATION_OPERATIONS.HOMEPAGE]:
            parseGetHomepageContentRequest,

        [CONTENT_VALIDATION_OPERATIONS.NAVIGATION]:
            parseGetNavigationContentRequest,

        [CONTENT_VALIDATION_OPERATIONS.FOOTER]:
            parseGetFooterContentRequest,
    });

/* =========================================================
   35. VALIDATED REQUEST ENVELOPE

   Preserve Express request properties.

   Do not overwrite:
   - req.params
   - req.query
   - req.body
========================================================= */

function createValidatedContentEnvelope(
    operation,

    parsed,
) {
    return Object.freeze({
        operation,

        params:
            Object.freeze({
                ...parsed.params,
            }),

        query:
            Object.freeze({
                ...parsed.query,
            }),

        body:
            Object.freeze({
                ...parsed.body,
            }),
    });
}

/* =========================================================
   36. TRUSTED ENVELOPE REGISTRY

   A WeakMap binds the validated envelope to the
   exact Express request object.

   Merely assigning an object to
   req.validatedContentRequest does not establish
   that validation has occurred.
========================================================= */

const validatedContentRequests =
    new WeakMap();

/* =========================================================
   37. VALIDATION MIDDLEWARE FACTORY
========================================================= */

export function createContentValidationMiddleware({
    operation,
} = {}) {
    assertPublicContentOperation(operation);

    const validator =
        PUBLIC_CONTENT_REQUEST_VALIDATORS[
            operation
        ];

    return function contentValidationMiddleware(
        req,

        _res,

        next,
    ) {
        try {
            if (
                validatedContentRequests.has(req)

                || hasOwn(
                    req,

                    CONTENT_VALIDATED_REQUEST_PROPERTY,
                )
            ) {
                throw createInternalValidationError(
                    'Content request validation has already been performed.',

                    CONTENT_VALIDATION_ERROR_CODES
                        .DUPLICATE_VALIDATION,
                );
            }

            const parsed =
                validator(req);

            const envelope =
                createValidatedContentEnvelope(
                    operation,

                    parsed,
                );

            Object.defineProperty(
                req,

                CONTENT_VALIDATED_REQUEST_PROPERTY,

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

            validatedContentRequests.set(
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
   38. PUBLIC VALIDATION MIDDLEWARE EXPORTS
========================================================= */

export const validateContentPage =
    createContentValidationMiddleware({
        operation:
            CONTENT_VALIDATION_OPERATIONS.PAGE,
    });

export const validateContentSection =
    createContentValidationMiddleware({
        operation:
            CONTENT_VALIDATION_OPERATIONS.SECTION,
    });

export const validateContentSeo =
    createContentValidationMiddleware({
        operation:
            CONTENT_VALIDATION_OPERATIONS.SEO,
    });

export const validateHomepageContent =
    createContentValidationMiddleware({
        operation:
            CONTENT_VALIDATION_OPERATIONS.HOMEPAGE,
    });

export const validateNavigationContent =
    createContentValidationMiddleware({
        operation:
            CONTENT_VALIDATION_OPERATIONS.NAVIGATION,
    });

export const validateFooterContent =
    createContentValidationMiddleware({
        operation:
            CONTENT_VALIDATION_OPERATIONS.FOOTER,
    });

/* =========================================================
   39. REQUIRE VALIDATED CONTENT REQUEST

   Controllers must specify the expected operation.

   Missing or mismatched validation is treated as
   an internal integration error.
========================================================= */

export function requireValidatedContentRequest(
    req,

    expectedOperation,
) {
    assertPublicContentOperation(
        expectedOperation,
    );

    if (!isObject(req)) {
        throw createInternalValidationError(
            'A validated content request is required.',

            CONTENT_VALIDATION_ERROR_CODES
                .VALIDATED_REQUEST_REQUIRED,
        );
    }

    const envelope =
        req[CONTENT_VALIDATED_REQUEST_PROPERTY];

    const trustedEnvelope =
        validatedContentRequests.get(req);

    if (
        !isPlainObject(envelope)

        || envelope !== trustedEnvelope

        || !Object.isFrozen(envelope)

        || !isPlainObject(envelope.params)

        || !isPlainObject(envelope.query)

        || !isPlainObject(envelope.body)
    ) {
        throw createInternalValidationError(
            'A validated content request is required.',

            CONTENT_VALIDATION_ERROR_CODES
                .VALIDATED_REQUEST_REQUIRED,
        );
    }

    if (envelope.operation !== expectedOperation) {
        throw createInternalValidationError(
            'The content validation operation does not match the requested operation.',

            CONTENT_VALIDATION_ERROR_CODES
                .OPERATION_MISMATCH,
        );
    }

    return envelope;
}

/* =========================================================
   40. PAGE REPOSITORY INPUT ADAPTER

   Repository signature:

   getPageDocument(pageKey)
========================================================= */

export function toContentPageRepositoryInput(req) {
    const request =
        requireValidatedContentRequest(
            req,

            CONTENT_VALIDATION_OPERATIONS.PAGE,
        );

    return request.params.page;
}

/* =========================================================
   41. SECTION REPOSITORY INPUT ADAPTER

   Repository signature:

   requireContentSection({
       pageKey,
       sectionKey,
   })
========================================================= */

export function toContentSectionRepositoryInput(req) {
    const request =
        requireValidatedContentRequest(
            req,

            CONTENT_VALIDATION_OPERATIONS.SECTION,
        );

    return Object.freeze({
        pageKey:
            request.params.page,

        sectionKey:
            request.params.section,
    });
}

/* =========================================================
   42. SEO REPOSITORY INPUT ADAPTER

   Repository signature:

   getPageSeo(pageKey)
========================================================= */

export function toContentSeoRepositoryInput(req) {
    const request =
        requireValidatedContentRequest(
            req,

            CONTENT_VALIDATION_OPERATIONS.SEO,
        );

    return request.params.page;
}

/* =========================================================
   43. HOMEPAGE REPOSITORY INPUT ADAPTER

   Repository signature:

   getHomepageDocument()

   No client-selected page key is accepted.
========================================================= */

export function toHomepageRepositoryInput(req) {
    requireValidatedContentRequest(
        req,

        CONTENT_VALIDATION_OPERATIONS.HOMEPAGE,
    );

    return CONTENT_PAGE_KEYS.HOME;
}

/* =========================================================
   44. NAVIGATION REPOSITORY INPUT ADAPTER

   Repository signature:

   getNavigationDocument()
========================================================= */

export function toNavigationRepositoryInput(req) {
    requireValidatedContentRequest(
        req,

        CONTENT_VALIDATION_OPERATIONS.NAVIGATION,
    );

    return CONTENT_PAGE_KEYS.NAVIGATION;
}

/* =========================================================
   45. FOOTER REPOSITORY INPUT ADAPTER

   Repository signature:

   getFooterDocument()
========================================================= */

export function toFooterRepositoryInput(req) {
    requireValidatedContentRequest(
        req,

        CONTENT_VALIDATION_OPERATIONS.FOOTER,
    );

    return CONTENT_PAGE_KEYS.FOOTER;
}

/* =========================================================
   46. INTERNAL PAGE IDENTIFIER PARSER

   For trusted service-layer calls.

   This does not replace request middleware.
========================================================= */

export function parseContentPageKey(value) {
    return parseContentSchema(
        contentPageKeySchema,

        value,

        {
            message:
                'The content page identifier is invalid.',

            code:
                CONTENT_VALIDATION_ERROR_CODES
                    .INVALID_PAGE_KEY,
        },
    );
}

/* =========================================================
   47. INTERNAL SECTION IDENTIFIER PARSER
========================================================= */

export function parseContentSectionKey(value) {
    return parseContentSchema(
        contentSectionKeySchema,

        value,

        {
            message:
                'The content section identifier is invalid.',

            code:
                CONTENT_VALIDATION_ERROR_CODES
                    .INVALID_SECTION_KEY,
        },
    );
}

/* =========================================================
   48. INTERNAL SECTION LOOKUP INPUT
========================================================= */

export const internalContentSectionInputSchema =
    z.object({
        pageKey:
            contentPageKeySchema,

        sectionKey:
            contentSectionKeySchema,
    }).strict();

export function parseInternalContentSectionInput(value) {
    const input =
        parseContentSchema(
            internalContentSectionInputSchema,

            value,

            {
                message:
                    'The content section lookup is invalid.',

                code:
                    CONTENT_VALIDATION_ERROR_CODES
                        .INVALID_SECTION,
            },
        );

    assertContentPageEnabled(
        input.pageKey,
    );

    return input;
}

/* =========================================================
   49. INTERNAL PUBLISHED PAGE LIST INPUT

   Repository signature:

   listPublishedContentPages({
       limit,
       offset,
   })

   No public listing endpoint is introduced.
========================================================= */

export const internalContentPageListSchema =
    z.object({
        limit:
            z.number()
                .int()
                .min(1)
                .max(
                    CONTENT_VALIDATION_LIMITS
                        .MAX_PAGE_LIMIT,
                )
                .default(
                    CONTENT_VALIDATION_LIMITS
                        .DEFAULT_PAGE_LIMIT,
                ),

        offset:
            z.number()
                .int()
                .min(0)
                .max(
                    CONTENT_VALIDATION_LIMITS
                        .MAX_INTERNAL_OFFSET,
                )
                .default(0),
    }).strict();

export function parseInternalContentPageListInput(
    value = {},
) {
    assertContentValidationEnabled();

    return parseContentSchema(
        internalContentPageListSchema,

        value,

        {
            message:
                'The internal content pagination is invalid.',

            code:
                CONTENT_VALIDATION_ERROR_CODES
                    .INVALID_PAGINATION,
        },
    );
}

/* =========================================================
   50. PUBLIC JSON OBJECT SCHEMA

   The website_pages content column stores JSON.

   Detailed page-specific fields are intentionally
   not invented here.
========================================================= */

export const contentJsonObjectSchema =
    z.custom(
        isPlainObject,

        {
            message:
                'Website content must be a JSON object.',
        },
    );

/* =========================================================
   51. PUBLIC JSON CONTENT VALIDATION

   Reuse repository structural normalization.

   This does not provide HTML sanitization.
========================================================= */

export function parsePublicContentJson(value) {
    const parsed =
        parseContentSchema(
            contentJsonObjectSchema,

            value,

            {
                message:
                    'The stored website content is invalid.',

                code:
                    CONTENT_VALIDATION_ERROR_CODES
                        .INVALID_DOCUMENT,

                statusCode:
                    500,
            },
        );

    const normalized =
        normalizePublicContent(parsed);

    if (normalized === null) {
        throw createInternalValidationError(
            'The stored content is not publicly visible.',

            CONTENT_VALIDATION_ERROR_CODES
                .PUBLICATION_REQUIRED,
        );
    }

    return normalized;
}

/* =========================================================
   52. PUBLICATION ENFORCEMENT

   A public document must explicitly be published.

   Configuration flags do not authorize draft access.
========================================================= */

export function assertPublishedContentDocument(value) {
    if (
        !isObject(value)

        || value.status !==
        CONTENT_PAGE_STATUSES.PUBLISHED

        || value.published !== true

        || value.isPreview === true

        || value.isMock === true

        || !isContentVisible(value)
    ) {
        throw createInternalValidationError(
            'The content document is not eligible for public delivery.',

            CONTENT_VALIDATION_ERROR_CODES
                .PUBLICATION_REQUIRED,
        );
    }

    return value;
}

/* =========================================================
   53. SEO METADATA SCHEMA

   Matches repository mapPageSeo() output.
========================================================= */

export const contentOpenGraphSchema =
    z.object({
        title:
            contentSeoTitleSchema,

        description:
            contentSeoDescriptionSchema,

        image:
            contentImageUrlSchema.nullable(),
    }).strict();

export const contentSeoSchema =
    z.object({
        title:
            contentSeoTitleSchema,

        description:
            contentSeoDescriptionSchema,

        ogImage:
            contentImageUrlSchema.nullable(),

        openGraph:
            contentOpenGraphSchema,
    })
        .strict()
        .superRefine(
            (value, context) => {
                if (
                    value.openGraph.title
                    !== value.title
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path:
                            ['openGraph', 'title'],

                        message:
                            'The Open Graph title is inconsistent.',
                    });
                }

                if (
                    value.openGraph.description
                    !== value.description
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path:
                            ['openGraph', 'description'],

                        message:
                            'The Open Graph description is inconsistent.',
                    });
                }

                if (
                    value.openGraph.image
                    !== value.ogImage
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path:
                            ['openGraph', 'image'],

                        message:
                            'The Open Graph image is inconsistent.',
                    });
                }
            },
        );

/* =========================================================
   54. INTERNAL SEO PARSER
========================================================= */

export function parseInternalContentSeo(value) {
    return parseContentSchema(
        contentSeoSchema,

        value,

        {
            message:
                'The stored SEO metadata is invalid.',

            code:
                CONTENT_VALIDATION_ERROR_CODES
                    .INVALID_SEO,

            statusCode:
                500,
        },
    );
}

/* =========================================================
   55. PAGE METADATA SCHEMA

   Matches repository mapPageMetadata() output.
========================================================= */

export const contentPageMetadataSchema =
    z.object({
        id:
            contentIdSchema,

        slug:
            contentPageKeySchema,

        title:
            contentTitleSchema,

        version:
            contentVersionSchema.nullable(),

        status:
            publishedContentStatusSchema,

        effectiveDate:
            contentEffectiveDateSchema.nullable(),

        effectiveAt:
            contentDateTimeSchema.nullable(),

        publishedAt:
            contentDateTimeSchema.nullable(),

        createdAt:
            contentDateTimeSchema,

        updatedAt:
            contentDateTimeSchema,
    })
        .strict()
        .superRefine(
            (value, context) => {
                const expectedEffectiveAt =
                    value.effectiveDate === null

                        ? null

                        : `${value.effectiveDate}T00:00:00.000Z`;

                if (
                    value.effectiveAt
                    !== expectedEffectiveAt
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path:
                            ['effectiveAt'],

                        message:
                            'The effective date metadata is inconsistent.',
                    });
                }
            },
        );

/* =========================================================
   56. INTERNAL PAGE METADATA PARSER
========================================================= */

export function parseInternalContentMetadata(value) {
    return parseContentSchema(
        contentPageMetadataSchema,

        value,

        {
            message:
                'The stored page metadata is invalid.',

            code:
                CONTENT_VALIDATION_ERROR_CODES
                    .INVALID_METADATA,

            statusCode:
                500,
        },
    );
}

/* =========================================================
   57. CONTENT SECTION RECORD SCHEMA

   Matches repository normalizeSectionRecord().
========================================================= */

export const contentSectionRecordSchema =
    z.object({
        id:
            z.string()
                .min(1)
                .max(
                    CONTENT_VALIDATION_LIMITS
                        .SECTION_KEY_MAX_LENGTH,
                ),

        key:
            contentSectionKeySchema,

        enabled:
            z.literal(true),

        sortOrder:
            z.number()
                .int()
                .refine(
                    Number.isSafeInteger,
                ),

        content:
            contentJsonObjectSchema,
    }).strict();

/* =========================================================
   58. SECTION COLLECTION SCHEMA

   Validate:
   - Unique section identifiers
   - Maximum supported section count
   - Ascending sort order
========================================================= */

export const contentSectionCollectionSchema =
    z.array(
        contentSectionRecordSchema,
    )
        .max(
            CONTENT_VALIDATION_LIMITS
                .MAX_SECTIONS,
        )
        .superRefine(
            (sections, context) => {
                const seen =
                    new Set();

                let previousSortOrder =
                    Number.NEGATIVE_INFINITY;

                sections.forEach(
                    (section, index) => {
                        if (seen.has(section.key)) {
                            context.addIssue({
                                code:
                                    'custom',

                                path:
                                    [index, 'key'],

                                message:
                                    'Duplicate content section identifier.',
                            });
                        }

                        seen.add(section.key);

                        if (
                            section.sortOrder
                            < previousSortOrder
                        ) {
                            context.addIssue({
                                code:
                                    'custom',

                                path:
                                    [index, 'sortOrder'],

                                message:
                                    'Content sections are not correctly ordered.',
                            });
                        }

                        previousSortOrder =
                            section.sortOrder;
                    },
                );
            },
        );

/* =========================================================
   59. INDIVIDUAL SECTION RESPONSE SCHEMA

   Matches repository findContentSection().
========================================================= */

export const contentSectionDocumentSchema =
    contentSectionRecordSchema.extend({
        page:
            contentPageKeySchema,

        pageKey:
            contentPageKeySchema,

        published:
            z.literal(true),

        isMock:
            z.literal(false),

        isPreview:
            z.literal(false),
    })
        .strict()
        .superRefine(
            (value, context) => {
                if (value.page !== value.pageKey) {
                    context.addIssue({
                        code:
                            'custom',

                        path:
                            ['pageKey'],

                        message:
                            'The content section page identifier is inconsistent.',
                    });
                }
            },
        );

/* =========================================================
   60. INTERNAL SECTION RESPONSE PARSER
========================================================= */

export function parseInternalContentSection(value) {
    const section =
        parseContentSchema(
            contentSectionDocumentSchema,

            value,

            {
                message:
                    'The stored content section is invalid.',

                code:
                    CONTENT_VALIDATION_ERROR_CODES
                        .INVALID_SECTION,

                statusCode:
                    500,
            },
        );

    return {
        ...section,

        content:
            parsePublicContentJson(
                section.content,
            ),
    };
}

/* =========================================================
   61. COMPLETE PUBLISHED PAGE DOCUMENT SCHEMA

   Matches repository mapPublishedContentPage().
========================================================= */

export const publishedContentDocumentSchema =
    z.object({
        id:
            contentIdSchema,

        key:
            contentPageKeySchema,

        pageKey:
            contentPageKeySchema,

        slug:
            contentPageKeySchema,

        title:
            contentTitleSchema,

        content:
            contentJsonObjectSchema,

        sections:
            contentSectionCollectionSchema,

        seo:
            contentSeoSchema,

        metadata:
            contentPageMetadataSchema,

        version:
            contentVersionSchema.nullable(),

        effectiveDate:
            contentEffectiveDateSchema.nullable(),

        effectiveAt:
            contentDateTimeSchema.nullable(),

        publishedAt:
            contentDateTimeSchema.nullable(),

        createdAt:
            contentDateTimeSchema,

        updatedAt:
            contentDateTimeSchema,

        status:
            publishedContentStatusSchema,

        published:
            z.literal(true),

        enabled:
            z.literal(true),

        visible:
            z.literal(true),

        isMock:
            z.literal(false),

        isPreview:
            z.literal(false),
    }).strict();

/* =========================================================
   62. PAGE IDENTITY CONSISTENCY

   Prevent a repository result for one page from
   being returned in response to another page.
========================================================= */

export function assertContentPageIdentity(
    document,

    expectedPageKey,
) {
    const pageKey =
        parseContentPageKey(
            expectedPageKey,
        );

    if (
        document.key !== pageKey

        || document.pageKey !== pageKey

        || document.slug !== pageKey

        || document.metadata?.slug !== pageKey
    ) {
        throw createInternalValidationError(
            'The returned content page does not match the requested page.',

            CONTENT_VALIDATION_ERROR_CODES
                .RESPONSE_IDENTITY_MISMATCH,
        );
    }

    return document;
}

/* =========================================================
   63. SECTION IDENTITY CONSISTENCY
========================================================= */

export function assertContentSectionIdentity(
    section,

    {
        pageKey,

        sectionKey,
    },
) {
    const expectedPageKey =
        parseContentPageKey(pageKey);

    const expectedSectionKey =
        parseContentSectionKey(sectionKey);

    if (
        section.page !== expectedPageKey

        || section.pageKey !== expectedPageKey

        || section.key !== expectedSectionKey
    ) {
        throw createInternalValidationError(
            'The returned content section does not match the requested section.',

            CONTENT_VALIDATION_ERROR_CODES
                .RESPONSE_IDENTITY_MISMATCH,
        );
    }

    return section;
}

/* =========================================================
   64. DOCUMENT METADATA CONSISTENCY
========================================================= */

export function assertContentMetadataConsistency(
    document,
) {
    const metadata =
        document.metadata;

    const fields = [
        'id',

        'slug',

        'title',

        'version',

        'status',

        'effectiveDate',

        'effectiveAt',

        'publishedAt',

        'createdAt',

        'updatedAt',
    ];

    for (const field of fields) {
        if (
            document[field]

            !== metadata[field]
        ) {
            throw createInternalValidationError(
                'The stored content metadata is inconsistent.',

                CONTENT_VALIDATION_ERROR_CODES
                    .INVALID_METADATA,
            );
        }
    }

    return document;
}

/* =========================================================
   65. INTERNAL PUBLISHED DOCUMENT PARSER
========================================================= */

export function parseInternalContentDocument(
    value,

    {
        expectedPageKey = null,
    } = {},
) {
    assertPublishedContentDocument(value);

    const document =
        parseContentSchema(
            publishedContentDocumentSchema,

            value,

            {
                message:
                    'The stored website page is invalid.',

                code:
                    CONTENT_VALIDATION_ERROR_CODES
                        .INVALID_DOCUMENT,

                statusCode:
                    500,
            },
        );

    assertContentPageIdentity(
        document,

        expectedPageKey ?? document.pageKey,
    );

    assertContentMetadataConsistency(
        document,
    );

    return {
        ...document,

        content:
            parsePublicContentJson(
                document.content,
            ),

        sections:
            document.sections.map(
                (section) =>
                    ({
                        ...section,

                        content:
                        parsePublicContentJson(
                            section.content,
                        ),
                    }),
            ),
    };
}

/* =========================================================
   66. SEO RESPONSE SCHEMA

   Matches repository getPageSeo(pageKey).
========================================================= */

export const contentSeoResponseSchema =
    z.object({
        page:
            contentPageKeySchema,

        seo:
            contentSeoSchema,

        status:
            publishedContentStatusSchema,

        published:
            z.literal(true),

        updatedAt:
            contentDateTimeSchema,

        isMock:
            z.literal(false),

        isPreview:
            z.literal(false),
    }).strict();

/* =========================================================
   67. SEO RESPONSE PARSER
========================================================= */

export function parseInternalContentSeoResponse(
    value,

    {
        expectedPageKey = null,
    } = {},
) {
    assertPublishedContentDocument(value);

    const response =
        parseContentSchema(
            contentSeoResponseSchema,

            value,

            {
                message:
                    'The stored SEO response is invalid.',

                code:
                    CONTENT_VALIDATION_ERROR_CODES
                        .INVALID_SEO,

                statusCode:
                    500,
            },
        );

    if (
        expectedPageKey !== null

        && response.page !==
        parseContentPageKey(expectedPageKey)
    ) {
        throw createInternalValidationError(
            'The returned SEO metadata does not match the requested page.',

            CONTENT_VALIDATION_ERROR_CODES
                .RESPONSE_IDENTITY_MISMATCH,
        );
    }

    return response;
}

/* =========================================================
   68. LEGAL PUBLICATION REQUIREMENTS

   Public draft access remains prohibited even
   when requirePublication is configured false.
========================================================= */

export function getLegalContentRequirements() {
    return Object.freeze({
        requirePublication:
            contentConfig.legal
                ?.requirePublication !== false,

        requireVersion:
            contentConfig.legal
                ?.requireVersion !== false,

        requireEffectiveDate:
            contentConfig.legal
                ?.requireEffectiveDate !== false,

        publicPublishedContentOnly:
            true,
    });
}

/* =========================================================
   69. LEGAL PAGE IDENTIFIER PARSER
========================================================= */

export function parseLegalContentPageKey(value) {
    return parseContentSchema(
        legalContentPageKeySchema,

        value,

        {
            message:
                'The legal content page identifier is invalid.',

            code:
                CONTENT_VALIDATION_ERROR_CODES
                    .INVALID_PAGE_KEY,
        },
    );
}

/* =========================================================
   70. LEGAL DOCUMENT REQUIREMENTS

   Missing required publication metadata indicates
   that stored legal content is not ready for public
   delivery.

   Return 503 rather than publishing incomplete
   legal information.
========================================================= */

export function assertLegalContentRequirements(
    document,
) {
    const requirements =
        getLegalContentRequirements();

    const pageKey =
        parseLegalContentPageKey(
            document.pageKey,
        );

    assertPublishedContentDocument(
        document,
    );

    if (
        requirements.requirePublication

        && !document.publishedAt
    ) {
        throw new ContentValidationError(
            'The requested legal content is not currently available.',

            CONTENT_VALIDATION_ERROR_CODES
                .PUBLICATION_REQUIRED,

            [],

            503,
        );
    }

    if (
        requirements.requireVersion

        && (
            typeof document.version !== 'string'

            || !document.version.trim()
        )
    ) {
        throw new ContentValidationError(
            'The requested legal content is not currently available.',

            CONTENT_VALIDATION_ERROR_CODES
                .LEGAL_VERSION_REQUIRED,

            [],

            503,
        );
    }

    if (
        requirements.requireEffectiveDate

        && !isValidContentDate(
            document.effectiveDate,
        )
    ) {
        throw new ContentValidationError(
            'The requested legal content is not currently available.',

            CONTENT_VALIDATION_ERROR_CODES
                .LEGAL_EFFECTIVE_DATE_REQUIRED,

            [],

            503,
        );
    }

    return {
        pageKey,

        requirements,

        valid:
            true,
    };
}

/* =========================================================
   71. LEGAL DOCUMENT SCHEMA

   Matches repository getLegalPageDocument().
========================================================= */

export const legalContentDocumentSchema =
    publishedContentDocumentSchema.extend({
        isLegalPage:
            z.literal(true),

        publicationRequired:
            z.boolean(),
    }).strict();

/* =========================================================
   72. LEGAL DOCUMENT PARSER
========================================================= */

export function parseInternalLegalContentDocument(
    value,

    {
        expectedPageKey = null,
    } = {},
) {
    const parsed =
        parseContentSchema(
            legalContentDocumentSchema,

            value,

            {
                message:
                    'The stored legal content document is invalid.',

                code:
                    CONTENT_VALIDATION_ERROR_CODES
                        .INVALID_LEGAL_DOCUMENT,

                statusCode:
                    500,
            },
        );

    const {
        isLegalPage,

        publicationRequired,

        ...baseDocument
    } = parsed;

    const document =
        parseInternalContentDocument(
            baseDocument,

            {
                expectedPageKey,
            },
        );

    const assessment =
        assertLegalContentRequirements(
            document,
        );

    if (
        publicationRequired

        !== assessment.requirements.requirePublication
    ) {
        throw createInternalValidationError(
            'The legal content publication configuration is inconsistent.',

            CONTENT_VALIDATION_ERROR_CODES
                .INVALID_LEGAL_DOCUMENT,
        );
    }

    return {
        ...document,

        isLegalPage,

        publicationRequired,
    };
}

/* =========================================================
   73. PUBLIC PAGE DOCUMENT PARSER

   All public page delivery paths must enforce
   legal requirements when applicable.

   This includes generic page retrieval.
========================================================= */

export function parsePublicContentDocument(
    value,

    {
        expectedPageKey = null,
    } = {},
) {
    const document =
        parseInternalContentDocument(
            value,

            {
                expectedPageKey,
            },
        );

    if (
        CONTENT_LEGAL_PAGE_KEYS.includes(
            document.pageKey,
        )
    ) {
        assertLegalContentRequirements(
            document,
        );
    }

    return document;
}

/* =========================================================
   74. HOMEPAGE DOCUMENT VALIDATION

   Preserve repository content structure.

   Do not invent book, program or blog records.

   Collection hydration belongs to the service
   layer and its respective domain modules.
========================================================= */

export function parseHomepageContentDocument(value) {
    assertHomepageValidationEnabled();

    return parsePublicContentDocument(
        value,

        {
            expectedPageKey:
                CONTENT_PAGE_KEYS.HOME,
        },
    );
}

/* =========================================================
   75. HOMEPAGE SECTION IDENTIFIER PARSER

   Internal helper for the separate Homepage service.
========================================================= */

export function parseHomepageSectionKey(value) {
    return parseContentSchema(
        homeContentSectionKeySchema,

        value,

        {
            message:
                'The homepage section identifier is invalid.',

            code:
                CONTENT_VALIDATION_ERROR_CODES
                    .INVALID_SECTION_KEY,
        },
    );
}

/* =========================================================
   76. SUPPORTED HOMEPAGE SECTION CHECK
========================================================= */

export function isSupportedHomepageSection(value) {
    const result =
        homeContentSectionKeySchema.safeParse(
            value,
        );

    return result.success;
}

/* =========================================================
   77. HOMEPAGE SECTION COLLECTION ADAPTER

   Only for the separate GET /home representation.

   Generic page documents retain their full
   published section collection.
========================================================= */

export function selectSupportedHomepageSections(
    sections,
) {
    const parsed =
        parseContentSchema(
            contentSectionCollectionSchema,

            sections,

            {
                message:
                    'The stored homepage sections are invalid.',

                code:
                    CONTENT_VALIDATION_ERROR_CODES
                        .INVALID_HOMEPAGE,

                statusCode:
                    500,
            },
        );

    return parsed
        .filter(
            (section) =>
                isSupportedHomepageSection(
                    section.key,
                ),
        )
        .map(
            (section) =>
                ({
                    ...section,

                    content:
                    parsePublicContentJson(
                        section.content,
                    ),
                }),
        );
}

/* =========================================================
   78. NAVIGATION DOCUMENT VALIDATION

   The frontend accepts an object under navigation,
   content or the response root.

   No unverified navigation item structure is
   imposed here.
========================================================= */

export function parseNavigationContentDocument(value) {
    assertNavigationValidationEnabled();

    return parsePublicContentDocument(
        value,

        {
            expectedPageKey:
                CONTENT_PAGE_KEYS.NAVIGATION,
        },
    );
}

/* =========================================================
   79. FOOTER DOCUMENT VALIDATION
========================================================= */

export function parseFooterContentDocument(value) {
    assertFooterValidationEnabled();

    return parsePublicContentDocument(
        value,

        {
            expectedPageKey:
                CONTENT_PAGE_KEYS.FOOTER,
        },
    );
}

/* =========================================================
   80. NAVIGATION RESPONSE SCHEMA

   Proposed service response wrapper supported
   by the existing frontend extraction logic.
========================================================= */

export const navigationContentResponseSchema =
    z.object({
        navigation:
            contentJsonObjectSchema,

        status:
            publishedContentStatusSchema,

        published:
            z.literal(true),

        isMock:
            z.literal(false),

        isPreview:
            z.literal(false),
    }).strict();

/* =========================================================
   81. FOOTER RESPONSE SCHEMA
========================================================= */

export const footerContentResponseSchema =
    z.object({
        footer:
            contentJsonObjectSchema,

        status:
            publishedContentStatusSchema,

        published:
            z.literal(true),

        isMock:
            z.literal(false),

        isPreview:
            z.literal(false),
    }).strict();

/* =========================================================
   82. NAVIGATION RESPONSE PARSER
========================================================= */

export function parseNavigationContentResponse(value) {
    assertPublishedContentDocument(value);

    const response =
        parseContentSchema(
            navigationContentResponseSchema,

            value,

            {
                message:
                    'The navigation content response is invalid.',

                code:
                    CONTENT_VALIDATION_ERROR_CODES
                        .INVALID_NAVIGATION,

                statusCode:
                    500,
            },
        );

    return {
        ...response,

        navigation:
            parsePublicContentJson(
                response.navigation,
            ),
    };
}

/* =========================================================
   83. FOOTER RESPONSE PARSER
========================================================= */

export function parseFooterContentResponse(value) {
    assertPublishedContentDocument(value);

    const response =
        parseContentSchema(
            footerContentResponseSchema,

            value,

            {
                message:
                    'The footer content response is invalid.',

                code:
                    CONTENT_VALIDATION_ERROR_CODES
                        .INVALID_FOOTER,

                statusCode:
                    500,
            },
        );

    return {
        ...response,

        footer:
            parsePublicContentJson(
                response.footer,
            ),
    };
}

/* =========================================================
   84. LEGAL SECTION AND SEO ACCESS GUARD

   A legal page's section or SEO endpoint must not
   bypass the legal document requirements.

   The service must retrieve and validate the parent
   legal document before returning these responses.
========================================================= */

export function assertLegalContentParentDocument(
    pageKey,

    parentDocument,
) {
    const normalizedPageKey =
        parseContentPageKey(pageKey);

    if (
        !CONTENT_LEGAL_PAGE_KEYS.includes(
            normalizedPageKey,
        )
    ) {
        return null;
    }

    if (!parentDocument) {
        throw createInternalValidationError(
            'The parent legal document must be validated before its content is returned.',

            CONTENT_VALIDATION_ERROR_CODES
                .INVALID_LEGAL_DOCUMENT,
        );
    }

    if (parentDocument.isLegalPage === true) {
        return parseInternalLegalContentDocument(
            parentDocument,

            {
                expectedPageKey:
                    normalizedPageKey,
            },
        );
    }

    return parsePublicContentDocument(
        parentDocument,

        {
            expectedPageKey:
                normalizedPageKey,
        },
    );
}

/* =========================================================
   85. PUBLIC SECTION RESPONSE VALIDATION
========================================================= */

export function parsePublicContentSection(
    value,

    {
        pageKey,

        sectionKey,

        parentDocument = null,
    },
) {
    const input =
        parseInternalContentSectionInput({
            pageKey,

            sectionKey,
        });

    assertLegalContentParentDocument(
        input.pageKey,

        parentDocument,
    );

    const section =
        parseInternalContentSection(value);

    assertContentSectionIdentity(
        section,

        input,
    );

    return section;
}

/* =========================================================
   86. PUBLIC SEO RESPONSE VALIDATION
========================================================= */

export function parsePublicContentSeoResponse(
    value,

    {
        pageKey,

        parentDocument = null,
    },
) {
    const normalizedPageKey =
        parseContentPageKey(pageKey);

    assertContentPageEnabled(
        normalizedPageKey,
    );

    assertLegalContentParentDocument(
        normalizedPageKey,

        parentDocument,
    );

    return parseInternalContentSeoResponse(
        value,

        {
            expectedPageKey:
                normalizedPageKey,
        },
    );
}

/* =========================================================
   87. PUBLIC PREVIEW AUTHORIZATION GUARD

   A preview feature flag alone is not sufficient
   authorization for draft access.
========================================================= */

export function assertPublicContentPreviewAvailable() {
    throw new ContentValidationError(
        'Public content previews are not supported.',

        CONTENT_VALIDATION_ERROR_CODES
            .PREVIEW_UNAVAILABLE,

        [],

        403,
    );
}

/* =========================================================
   88. CONTENT MUTATION GUARD

   No public content creation, editing, deletion
   or publication operations are supported.
========================================================= */

export function assertPublicContentMutationSupported() {
    throw new ContentValidationError(
        'Public website content is read-only.',

        CONTENT_VALIDATION_ERROR_CODES
            .MUTATION_UNSUPPORTED,

        [],

        405,
    );
}

/* =========================================================
   89. VALIDATION CONFIGURATION
========================================================= */

export function getContentValidationConfiguration() {
    return {
        enabled:
            contentConfig.enabled === true,

        homepageEnabled:
            contentConfig.homepageEnabled === true,

        navigationEnabled:
            contentConfig.navigationEnabled === true,

        footerEnabled:
            contentConfig.footerEnabled === true,

        previewConfigured:
            contentConfig.previewEnabled === true,

        publicPreviewAvailable:
            false,

        publicDraftAccess:
            false,

        publicMutationAvailable:
            false,

        cacheTtlSeconds:
            contentConfig.cacheTtlSeconds,

        legal:
            getLegalContentRequirements(),

        limits: {
            ...CONTENT_VALIDATION_LIMITS,
        },

        publicOperations: [
            ...PUBLIC_CONTENT_OPERATIONS,
        ],

        homepageSections: [
            ...HOME_CONTENT_SECTION_KEY_VALUES,
        ],

        validatedRequestProperty:
            CONTENT_VALIDATED_REQUEST_PROPERTY,

        capabilities: {
            strictRequestValidation:
                true,

            operationSpecificValidation:
                true,

            trustedRequestEnvelope:
                true,

            caseSensitiveSectionKeys:
                true,

            normalizedPageKeys:
                true,

            publishedDocumentValidation:
                true,

            legalMetadataValidation:
                true,

            legalParentDocumentValidation:
                true,

            seoValidation:
                true,

            responseIdentityValidation:
                true,

            navigationValidation:
                true,

            footerValidation:
                true,

            publicPagination:
                false,

            publicPreview:
                false,

            htmlSanitization:
                false,
        },
    };
}

/* =========================================================
   90. DEFAULT VALIDATION EXPORT
========================================================= */

const contentValidation =
    Object.freeze({
        CONTENT_VALIDATION_LIMITS,

        CONTENT_VALIDATION_ERROR_CODES,

        CONTENT_VALIDATION_OPERATIONS,

        CONTENT_VALIDATED_REQUEST_PROPERTY,

        PUBLIC_CONTENT_OPERATIONS,

        PUBLIC_CONTENT_REQUEST_SCHEMAS,

        PUBLIC_CONTENT_REQUEST_VALIDATORS,

        HOME_CONTENT_SECTION_KEYS,

        HOME_CONTENT_SECTION_KEY_VALUES,

        /* Generic validation */

        formatContentValidationIssues,

        parseContentSchema,

        parseContentPageKey,

        parseContentSectionKey,

        parseLegalContentPageKey,

        parseHomepageSectionKey,

        /* Public request parsing */

        extractContentRequestInput,

        parsePublicContentRequest,

        parseGetContentPageRequest,

        parseGetContentSectionRequest,

        parseGetContentSeoRequest,

        parseGetHomepageContentRequest,

        parseGetNavigationContentRequest,

        parseGetFooterContentRequest,

        /* Feature guards */

        assertContentValidationEnabled,

        assertContentPageValidationEnabled,

        assertHomepageValidationEnabled,

        assertNavigationValidationEnabled,

        assertFooterValidationEnabled,

        assertContentOperationEnabled,

        assertContentReadMethod,

        /* Middleware */

        createContentValidationMiddleware,

        validateContentPage,

        validateContentSection,

        validateContentSeo,

        validateHomepageContent,

        validateNavigationContent,

        validateFooterContent,

        requireValidatedContentRequest,

        /* Repository adapters */

        toContentPageRepositoryInput,

        toContentSectionRepositoryInput,

        toContentSeoRepositoryInput,

        toHomepageRepositoryInput,

        toNavigationRepositoryInput,

        toFooterRepositoryInput,

        /* Internal input validation */

        parseInternalContentSectionInput,

        parseInternalContentPageListInput,

        /* Stored content validation */

        parsePublicContentJson,

        parseInternalContentDocument,

        parseInternalContentSection,

        parseInternalContentSeo,

        parseInternalContentSeoResponse,

        parseInternalContentMetadata,

        /* Public response validation */

        parsePublicContentDocument,

        parsePublicContentSection,

        parsePublicContentSeoResponse,

        parseHomepageContentDocument,

        parseNavigationContentDocument,

        parseFooterContentDocument,

        parseNavigationContentResponse,

        parseFooterContentResponse,

        /* Homepage helpers */

        isSupportedHomepageSection,

        selectSupportedHomepageSections,

        /* Legal content */

        getLegalContentRequirements,

        assertLegalContentRequirements,

        parseInternalLegalContentDocument,

        assertLegalContentParentDocument,

        /* Publication and identity guards */

        assertPublishedContentDocument,

        assertContentPageIdentity,

        assertContentSectionIdentity,

        assertContentMetadataConsistency,

        /* Unsupported operation guards */

        assertPublicContentPreviewUnsupported,

        assertPublicContentPreviewAvailable,

        assertPublicContentMutationSupported,

        /* Configuration */

        getContentValidationConfiguration,
    });

export default contentValidation;
