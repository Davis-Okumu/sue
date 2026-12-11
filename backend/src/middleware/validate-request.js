import {
    ApiError,
    ERROR_CODES,
} from '../utils/api-error.js';

import {
    asyncHandler,
} from '../utils/async-handler.js';

// ==================================================
// SUPPORTED REQUEST SOURCES
// ==================================================

export const VALIDATION_SOURCES = Object.freeze({
    BODY: 'body',
    QUERY: 'query',
    PARAMS: 'params',
    HEADERS: 'headers',
    COOKIES: 'cookies',
});

const supportedSources = new Set(
    Object.values(VALIDATION_SOURCES),
);

// ==================================================
// VALIDATION SOURCE ORDER
// ==================================================

const validationOrder = Object.freeze([
    VALIDATION_SOURCES.PARAMS,
    VALIDATION_SOURCES.QUERY,
    VALIDATION_SOURCES.BODY,
    VALIDATION_SOURCES.HEADERS,
    VALIDATION_SOURCES.COOKIES,
]);

// ==================================================
// VALIDATION CONFIGURATION ERROR
// ==================================================

export class ValidationConfigurationError extends Error {
    constructor(message) {
        super(message);

        this.name = 'ValidationConfigurationError';

        this.code =
            'INVALID_VALIDATION_CONFIGURATION';

        Error.captureStackTrace?.(
            this,
            ValidationConfigurationError,
        );
    }
}

// ==================================================
// SCHEMA IDENTIFICATION
// ==================================================

export function isValidationSchema(schema) {
    return Boolean(
        schema
        && typeof schema.safeParseAsync === 'function',
    );
}

// ==================================================
// SOURCE VALIDATION
// ==================================================

function assertSupportedSource(source) {
    if (!supportedSources.has(source)) {
        throw new ValidationConfigurationError(
            `Unsupported validation source: ${source}.`,
        );
    }
}

// ==================================================
// SCHEMA CONFIGURATION VALIDATION
// ==================================================

function validateSchemaConfiguration(schemas) {
    if (
        !schemas
        || typeof schemas !== 'object'
        || Array.isArray(schemas)
    ) {
        throw new ValidationConfigurationError(
            'Request validation requires a schema configuration object.',
        );
    }

    const entries = Object.entries(schemas);

    if (entries.length === 0) {
        throw new ValidationConfigurationError(
            'At least one request validation schema is required.',
        );
    }

    for (const [source, schema] of entries) {
        assertSupportedSource(source);

        if (!isValidationSchema(schema)) {
            throw new ValidationConfigurationError(
                `Invalid validation schema for ${source}.`,
            );
        }
    }

    return Object.freeze({
        ...schemas,
    });
}

// ==================================================
// VALIDATION OPTIONS
// ==================================================

function normalizeValidationOptions(options = {}) {
    if (
        !options
        || typeof options !== 'object'
        || Array.isArray(options)
    ) {
        throw new ValidationConfigurationError(
            'Validation options must be an object.',
        );
    }

    const {
        abortEarly = false,

        maxIssues = 50,

        message =
        'Please correct the invalid information.',
    } = options;

    if (typeof abortEarly !== 'boolean') {
        throw new ValidationConfigurationError(
            'abortEarly must be a boolean.',
        );
    }

    if (
        !Number.isSafeInteger(maxIssues)
        || maxIssues < 1
        || maxIssues > 100
    ) {
        throw new ValidationConfigurationError(
            'maxIssues must be an integer between 1 and 100.',
        );
    }

    if (
        typeof message !== 'string'
        || !message.trim()
    ) {
        throw new ValidationConfigurationError(
            'A valid validation error message is required.',
        );
    }

    return Object.freeze({
        abortEarly,

        maxIssues,

        message:
            message.trim().slice(0, 500),
    });
}

// ==================================================
// REQUEST SOURCE EXTRACTION
// ==================================================

export function getRequestSource(req, source) {
    assertSupportedSource(source);

    switch (source) {
        case VALIDATION_SOURCES.BODY:
            return req.body;

        case VALIDATION_SOURCES.QUERY:
            return req.query ?? {};

        case VALIDATION_SOURCES.PARAMS:
            return req.params ?? {};

        case VALIDATION_SOURCES.HEADERS:
            return req.headers ?? {};

        case VALIDATION_SOURCES.COOKIES:
            return req.cookies ?? {};

        default:
            return undefined;
    }
}

// ==================================================
// VALIDATION FIELD PATH
// ==================================================

function normalizeIssuePath(issue, source) {
    const path = Array.isArray(issue?.path)
        ? issue.path.map(String)
        : [];

    return [
        source,
        ...path,
    ].join('.').slice(0, 200);
}

// ==================================================
// SAFE VALIDATION MESSAGES
// ==================================================

function getSafeIssueMessage(issue) {
    switch (issue?.code) {
        case 'invalid_type':
            return 'The supplied value has an invalid type or is missing.';

        case 'too_small':
            return 'The supplied value is below the minimum allowed size.';

        case 'too_big':
            return 'The supplied value exceeds the maximum allowed size.';

        case 'invalid_format':
        case 'invalid_string':
            return 'The supplied value has an invalid format.';

        case 'invalid_value':
        case 'invalid_enum_value':
        case 'invalid_literal':
            return 'The supplied value is not permitted.';

        case 'unrecognized_keys':
            return 'The request contains unsupported fields.';

        case 'invalid_union':
            return 'The supplied value does not match an accepted format.';

        case 'not_multiple_of':
            return 'The supplied number does not meet the required increment.';

        case 'invalid_key':
            return 'The supplied object contains an invalid key.';

        case 'invalid_element':
            return 'The supplied collection contains an invalid element.';

        case 'custom':
            return 'The supplied value does not satisfy the validation requirements.';

        default:
            return 'The supplied value is invalid.';
    }
}

// ==================================================
// VALIDATION ISSUE NORMALIZATION
// ==================================================

export function normalizeRequestValidationIssues(
    issues,
    source,
    {
        maxIssues = 50,
    } = {},
) {
    assertSupportedSource(source);

    if (!Array.isArray(issues)) {
        return [];
    }

    return issues
        .slice(0, maxIssues)
        .map((issue) => ({
            field:
                normalizeIssuePath(
                    issue,
                    source,
                ),

            code:
                typeof issue?.code === 'string'
                    ? issue.code.slice(0, 100)
                    : ERROR_CODES.VALIDATION_ERROR,

            message:
                getSafeIssueMessage(issue),
        }));
}

// ==================================================
// VALIDATE INDIVIDUAL REQUEST SOURCE
// ==================================================

export async function validateRequestSource(
    schema,
    value,
    source,
    {
        maxIssues = 50,
    } = {},
) {
    assertSupportedSource(source);

    if (!isValidationSchema(schema)) {
        throw new ValidationConfigurationError(
            `Invalid validation schema for ${source}.`,
        );
    }

    const result =
        await schema.safeParseAsync(value);

    if (result.success) {
        return {
            success: true,

            source,

            data: result.data,

            issues: [],
        };
    }

    return {
        success: false,

        source,

        data: undefined,

        issues:
            normalizeRequestValidationIssues(
                result.error.issues,
                source,
                {
                    maxIssues,
                },
            ),
    };
}

// ==================================================
// VALIDATED REQUEST STORAGE
// ==================================================

function attachValidatedRequest(req, data) {
    const existing =
        req.validated
            && typeof req.validated === 'object'
            ? req.validated
            : {};

    req.validated = Object.freeze({
        ...existing,
        ...data,
    });

    return req.validated;
}

// ==================================================
// CENTRAL REQUEST VALIDATION MIDDLEWARE
// ==================================================

export function validateRequest(
    schemas,
    options = {},
) {
    const configuration =
        validateSchemaConfiguration(schemas);

    const validationOptions =
        normalizeValidationOptions(options);

    return asyncHandler(
        async (req, _res, next) => {
            const validated = {};

            const issues = [];

            for (const source of validationOrder) {
                if (
                    !Object.hasOwn(
                        configuration,
                        source,
                    )
                ) {
                    continue;
                }

                const schema =
                    configuration[source];

                const input =
                    getRequestSource(
                        req,
                        source,
                    );

                const result =
                    await validateRequestSource(
                        schema,
                        input,
                        source,
                        {
                            maxIssues:
                                validationOptions.maxIssues,
                        },
                    );

                if (result.success) {
                    validated[source] =
                        result.data;

                    continue;
                }

                const remainingIssues =
                    validationOptions.maxIssues
                    - issues.length;

                issues.push(
                    ...result.issues.slice(
                        0,
                        remainingIssues,
                    ),
                );

                if (
                    validationOptions.abortEarly
                    || issues.length
                    >= validationOptions.maxIssues
                ) {
                    break;
                }
            }

            if (issues.length > 0) {
                throw ApiError.validation(
                    issues,
                    validationOptions.message,
                );
            }

            attachValidatedRequest(
                req,
                validated,
            );

            return next();
        },
    );
}

// ==================================================
// BODY VALIDATION
// ==================================================

export function validateBody(
    schema,
    options = {},
) {
    return validateRequest(
        {
            body: schema,
        },
        options,
    );
}

// ==================================================
// QUERY VALIDATION
// ==================================================

export function validateQuery(
    schema,
    options = {},
) {
    return validateRequest(
        {
            query: schema,
        },
        options,
    );
}

// ==================================================
// ROUTE PARAMETER VALIDATION
// ==================================================

export function validateParams(
    schema,
    options = {},
) {
    return validateRequest(
        {
            params: schema,
        },
        options,
    );
}

// ==================================================
// HEADER VALIDATION
// ==================================================

export function validateHeaders(
    schema,
    options = {},
) {
    return validateRequest(
        {
            headers: schema,
        },
        options,
    );
}

// ==================================================
// COOKIE VALIDATION
// ==================================================

export function validateCookies(
    schema,
    options = {},
) {
    return validateRequest(
        {
            cookies: schema,
        },
        options,
    );
}

// ==================================================
// VALIDATED REQUEST AVAILABILITY
// ==================================================

export function hasValidatedSource(
    req,
    source,
) {
    assertSupportedSource(source);

    return Boolean(
        req?.validated
        && Object.hasOwn(
            req.validated,
            source,
        ),
    );
}

// ==================================================
// GET VALIDATED REQUEST SOURCE
// ==================================================

export function getValidatedSource(
    req,
    source,
) {
    assertSupportedSource(source);

    if (
        !hasValidatedSource(
            req,
            source,
        )
    ) {
        throw ApiError.internal(
            `Required request validation was not performed for ${source}.`,
        );
    }

    return req.validated[source];
}

// ==================================================
// VALIDATED BODY
// ==================================================

export function getValidatedBody(req) {
    return getValidatedSource(
        req,
        VALIDATION_SOURCES.BODY,
    );
}

// ==================================================
// VALIDATED QUERY
// ==================================================

export function getValidatedQuery(req) {
    return getValidatedSource(
        req,
        VALIDATION_SOURCES.QUERY,
    );
}

// ==================================================
// VALIDATED PARAMETERS
// ==================================================

export function getValidatedParams(req) {
    return getValidatedSource(
        req,
        VALIDATION_SOURCES.PARAMS,
    );
}

// ==================================================
// VALIDATED HEADERS
// ==================================================

export function getValidatedHeaders(req) {
    return getValidatedSource(
        req,
        VALIDATION_SOURCES.HEADERS,
    );
}

// ==================================================
// VALIDATED COOKIES
// ==================================================

export function getValidatedCookies(req) {
    return getValidatedSource(
        req,
        VALIDATION_SOURCES.COOKIES,
    );
}

// ==================================================
// COMPLETE VALIDATED REQUEST
// ==================================================

export function getValidatedRequest(req) {
    if (
        !req?.validated
        || typeof req.validated !== 'object'
    ) {
        throw ApiError.internal(
            'Required request validation was not performed.',
        );
    }

    return req.validated;
}

// ==================================================
// VALIDATION CONFIGURATION SUMMARY
// ==================================================

export function getValidationConfiguration() {
    return {
        engine: 'zod',

        supportedSources: [
            ...validationOrder,
        ],

        asynchronousValidation: true,

        preservesOriginalRequest: true,

        validatedProperty: 'req.validated',

        defaultMaxIssues: 50,

        maximumAllowedIssues: 100,

        defaultAbortEarly: false,

        exposesRawInput: false,

        automaticTypeCoercion: false,

        schemaControlledTransformation: true,
    };
}

// ==================================================
// CENTRAL VALIDATION MANAGER
// ==================================================

export const requestValidation = Object.freeze({
    validate:
        validateRequest,

    validateBody,

    validateQuery,

    validateParams,

    validateHeaders,

    validateCookies,

    validateSource:
        validateRequestSource,

    hasValidatedSource,

    getValidatedSource,

    getValidatedBody,

    getValidatedQuery,

    getValidatedParams,

    getValidatedHeaders,

    getValidatedCookies,

    getValidatedRequest,

    getConfiguration:
        getValidationConfiguration,
});

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default validateRequest;
