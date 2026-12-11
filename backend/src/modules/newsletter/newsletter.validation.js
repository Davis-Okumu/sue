import { z } from 'zod';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    validateBody,
    validateQuery,
    validateParams,
    getValidatedBody,
    getValidatedQuery,
    getValidatedParams,
} from '../../middleware/validate-request.js';

import {
    NEWSLETTER_STATUSES,
    NEWSLETTER_REPOSITORY_LIMITS,
} from './newsletter.repository.js';


/* =========================================================
   1. VALIDATION OPERATIONS
========================================================= */

export const NEWSLETTER_VALIDATION_OPERATIONS =
    Object.freeze({
        CONFIGURATION: 'configuration',

        SUBSCRIBE: 'subscribe',

        RESEND_CONFIRMATION: 'resendConfirmation',

        CONFIRM: 'confirm',

        UNSUBSCRIBE: 'unsubscribe',

        LIST_SUBSCRIBERS: 'listSubscribers',

        GET_SUBSCRIBER: 'getSubscriber',

        STATISTICS: 'statistics',

        ADMIN_UNSUBSCRIBE: 'adminUnsubscribe',
    });


export const NEWSLETTER_VALIDATION_LIMITS =
    Object.freeze({
        MAX_EMAIL_LENGTH:
            NEWSLETTER_REPOSITORY_LIMITS
                .MAX_EMAIL_LENGTH,

        MAX_NAME_LENGTH:
            NEWSLETTER_REPOSITORY_LIMITS
                .MAX_NAME_LENGTH,

        TOKEN_LENGTH: 64,

        MAX_PRIVACY_POLICY_VERSION_LENGTH: 50,

        MAX_PAGE:
            NEWSLETTER_REPOSITORY_LIMITS.MAX_PAGE,

        MAX_PAGE_SIZE:
            NEWSLETTER_REPOSITORY_LIMITS.MAX_PAGE_SIZE,

        DEFAULT_PAGE_SIZE:
            NEWSLETTER_REPOSITORY_LIMITS
                .DEFAULT_PAGE_SIZE,

        MAX_SEARCH_LENGTH:
            NEWSLETTER_REPOSITORY_LIMITS
                .MAX_SEARCH_LENGTH,
    });


const OPERATIONS =
    NEWSLETTER_VALIDATION_OPERATIONS;


const LIMITS =
    NEWSLETTER_VALIDATION_LIMITS;


const MAX_UNSIGNED_BIGINT =
    18446744073709551615n;


const CONTROL_CHARACTER_PATTERN =
    /[\u0000-\u001f\u007f]/u;


const TOKEN_PATTERN =
    /^[a-f0-9]{64}$/u;


const IDENTIFIER_PATTERN =
    /^[1-9][0-9]{0,19}$/u;


const PRIVACY_VERSION_PATTERN =
    /^[a-zA-Z0-9._-]{1,50}$/u;


/* =========================================================
   2. EMAIL VALIDATION
========================================================= */

export const newsletterEmailSchema = z
    .string()
    .max(LIMITS.MAX_EMAIL_LENGTH)
    .trim()
    .toLowerCase()
    .email('Enter a valid email address.')
    .refine(
        (value) =>
            !CONTROL_CHARACTER_PATTERN.test(value),
        {
            message: 'Invalid email address.',
        },
    );


/* =========================================================
   3. OPTIONAL SUBSCRIBER NAME
========================================================= */

export const newsletterNameSchema = z
    .string()
    .max(LIMITS.MAX_NAME_LENGTH)
    .trim()
    .refine(
        (value) =>
            !CONTROL_CHARACTER_PATTERN.test(value),
        {
            message: 'Invalid subscriber name.',
        },
    )
    .optional()
    .transform(
        (value) => value || null,
    );


/* =========================================================
   4. EXPLICIT NEWSLETTER CONSENT
========================================================= */

export const newsletterConsentSchema = z
    .boolean()
    .refine(
        (value) => value === true,
        {
            message:
                'Newsletter subscription consent is required.',
        },
    );


/* =========================================================
   5. PRIVACY POLICY VERSION

   The service must verify that the submitted version
   matches the currently published privacy policy.
========================================================= */

export const newsletterPrivacyPolicyVersionSchema = z
    .string()
    .max(
        LIMITS.MAX_PRIVACY_POLICY_VERSION_LENGTH,
    )
    .trim()
    .min(1)
    .regex(
        PRIVACY_VERSION_PATTERN,
        'Invalid privacy policy version.',
    );


/* =========================================================
   6. HONEYPOT VALIDATION
========================================================= */

export const newsletterHoneypotSchema = z
    .literal('')
    .optional()
    .default('');


/* =========================================================
   7. RAW TOKEN VALIDATION

   Tokens are not hashed here. The service layer is
   responsible for secure hashing before persistence.
========================================================= */

export const newsletterTokenSchema = z
    .string()
    .length(LIMITS.TOKEN_LENGTH)
    .regex(
        TOKEN_PATTERN,
        'Invalid or expired newsletter token.',
    );


/* =========================================================
   8. SUBSCRIBER IDENTIFIER VALIDATION

   Preserve identifiers as strings to prevent loss of
   precision when handling MySQL BIGINT values.
========================================================= */

export const newsletterSubscriberIdSchema = z
    .string()
    .regex(
        IDENTIFIER_PATTERN,
        'Invalid subscriber identifier.',
    )
    .refine(
        (value) => {
            if (!IDENTIFIER_PATTERN.test(value)) {
                return false;
            }

            return BigInt(value) <= MAX_UNSIGNED_BIGINT;
        },
        {
            message: 'Invalid subscriber identifier.',
        },
    );


/* =========================================================
   9. SUBSCRIPTION STATUS
========================================================= */

export const newsletterStatusSchema = z.enum([
    NEWSLETTER_STATUSES.PENDING,

    NEWSLETTER_STATUSES.SUBSCRIBED,

    NEWSLETTER_STATUSES.UNSUBSCRIBED,
]);


/* =========================================================
   10. STRICT INTEGER QUERY PARAMETERS

   Reject arrays, booleans, decimal values, scientific
   notation and unexpected coercions.
========================================================= */

function createPositiveIntegerSchema(
    maximum,
    defaultValue,
) {
    const integerSchema = z.union([
        z.number().int(),

        z.string()
            .regex(/^[1-9][0-9]{0,9}$/u)
            .transform(
                (value) => Number(value),
            ),
    ])
        .refine(
            (value) =>
                Number.isSafeInteger(value)
                && value >= 1
                && value <= maximum,
            {
                message: 'Invalid pagination value.',
            },
        );

    return integerSchema
        .optional()
        .transform(
            (value) => value ?? defaultValue,
        );
}


export const newsletterPageSchema =
    createPositiveIntegerSchema(
        LIMITS.MAX_PAGE,
        1,
    );


export const newsletterPageSizeSchema =
    createPositiveIntegerSchema(
        LIMITS.MAX_PAGE_SIZE,
        LIMITS.DEFAULT_PAGE_SIZE,
    );


/* =========================================================
   11. SEARCH VALIDATION
========================================================= */

export const newsletterSearchSchema = z
    .string()
    .max(LIMITS.MAX_SEARCH_LENGTH)
    .trim()
    .refine(
        (value) =>
            !CONTROL_CHARACTER_PATTERN.test(value),
        {
            message: 'Invalid newsletter search.',
        },
    )
    .optional()
    .default('');


/* =========================================================
   12. EMPTY REQUEST SCHEMA
========================================================= */

export const newsletterEmptyQuerySchema = z
    .object({})
    .strict();


/* =========================================================
   13. SUBSCRIPTION REQUEST

   POST /newsletter/subscribe
========================================================= */

export const newsletterSubscriptionBodySchema = z
    .object({
        email:
            newsletterEmailSchema,

        name:
            newsletterNameSchema,

        consent:
            newsletterConsentSchema,

        privacyPolicyVersion:
            newsletterPrivacyPolicyVersionSchema,

        website:
            newsletterHoneypotSchema,
    })
    .strict();


/* =========================================================
   14. RESEND CONFIRMATION REQUEST

   POST /newsletter/resend-confirmation

   Fresh explicit consent is required.
========================================================= */

export const newsletterResendConfirmationBodySchema =
    z.object({
        email:
            newsletterEmailSchema,

        consent:
            newsletterConsentSchema,

        privacyPolicyVersion:
            newsletterPrivacyPolicyVersionSchema,

        website:
            newsletterHoneypotSchema,
    })
        .strict();


/* =========================================================
   15. CONFIRM SUBSCRIPTION

   POST /newsletter/confirm

   A GET request must never directly consume a token.
========================================================= */

export const newsletterConfirmationBodySchema = z
    .object({
        token:
            newsletterTokenSchema,
    })
    .strict();


/* =========================================================
   16. UNSUBSCRIBE REQUEST

   POST /newsletter/unsubscribe
========================================================= */

export const newsletterUnsubscribeBodySchema = z
    .object({
        token:
            newsletterTokenSchema,
    })
    .strict();


/* =========================================================
   17. ADMINISTRATIVE SUBSCRIBER LIST

   This schema does not grant administrative access.
========================================================= */

export const newsletterSubscriberListQuerySchema = z
    .object({
        page:
            newsletterPageSchema,

        pageSize:
            newsletterPageSizeSchema,

        status:
            newsletterStatusSchema.optional(),

        search:
            newsletterSearchSchema,
    })
    .strict();


/* =========================================================
   18. ADMINISTRATIVE SUBSCRIBER IDENTIFIER
========================================================= */

export const newsletterSubscriberParamsSchema = z
    .object({
        id:
            newsletterSubscriberIdSchema,
    })
    .strict();


/* =========================================================
   19. ADMINISTRATIVE UNSUBSCRIBE
========================================================= */

export const newsletterAdminUnsubscribeBodySchema = z
    .object({})
    .strict();


/* =========================================================
   20. VALIDATION ERROR HANDLING

   Do not return raw input values, token contents,
   unknown property names or complete Zod errors.
========================================================= */

const SAFE_VALIDATION_FIELDS = new Set([
    'email',

    'name',

    'consent',

    'privacyPolicyVersion',

    'website',

    'token',

    'page',

    'pageSize',

    'status',

    'search',

    'id',
]);


export function formatNewsletterValidationIssues(
    issues = [],
) {
    if (!Array.isArray(issues)) {
        return [];
    }

    return issues
        .slice(0, 20)
        .map((issue) => {
            const rawField =
                issue?.path?.[0];

            const field =
                typeof rawField === 'string'
                && SAFE_VALIDATION_FIELDS.has(rawField)
                    ? rawField
                    : 'request';

            let message =
                'Invalid request value.';

            switch (field) {
                case 'email':
                    message =
                        'Enter a valid email address.';
                    break;

                case 'name':
                    message =
                        'Enter a valid subscriber name.';
                    break;

                case 'consent':
                    message =
                        'Newsletter consent is required.';
                    break;

                case 'privacyPolicyVersion':
                    message =
                        'A valid privacy policy version is required.';
                    break;

                case 'token':
                    message =
                        'Invalid or expired newsletter token.';
                    break;

                case 'page':
                case 'pageSize':
                    message =
                        'Invalid pagination value.';
                    break;

                case 'status':
                    message =
                        'Invalid subscription status.';
                    break;

                case 'search':
                    message =
                        'Invalid newsletter search.';
                    break;

                case 'id':
                    message =
                        'Invalid subscriber identifier.';
                    break;

                default:
                    message =
                        'The request contains invalid fields.';
            }

            return {
                field,
                message,
            };
        });
}


/* =========================================================
   21. INTERNAL VALIDATION HELPERS
========================================================= */

function parseNewsletterInput(schema, input) {
    const result = schema.safeParse(input);

    if (result.success) {
        return {
            valid: true,

            data: result.data,

            errors: [],
        };
    }

    return {
        valid: false,

        data: null,

        errors:
            formatNewsletterValidationIssues(
                result.error.issues,
            ),
    };
}


export function parseNewsletterSubscription(input) {
    return parseNewsletterInput(
        newsletterSubscriptionBodySchema,
        input,
    );
}


export function parseNewsletterResendConfirmation(input) {
    return parseNewsletterInput(
        newsletterResendConfirmationBodySchema,
        input,
    );
}


export function parseNewsletterConfirmation(input) {
    return parseNewsletterInput(
        newsletterConfirmationBodySchema,
        input,
    );
}


export function parseNewsletterUnsubscribe(input) {
    return parseNewsletterInput(
        newsletterUnsubscribeBodySchema,
        input,
    );
}


export function parseNewsletterSubscriberList(input) {
    return parseNewsletterInput(
        newsletterSubscriberListQuerySchema,
        input,
    );
}


/* =========================================================
   22. TRUSTED VALIDATION CONTEXT

   WeakMap prevents an unvalidated request body from
   impersonating a trusted validation result.
========================================================= */

const validatedNewsletterRequests =
    new WeakMap();


function registerValidatedNewsletterRequest(
    req,
    operation,
    data,
) {
    const validated = Object.freeze({
        operation,

        data:
            Object.freeze({
                ...data,
            }),
    });

    validatedNewsletterRequests.set(
        req,
        validated,
    );

    return validated;
}


export function hasValidatedNewsletterRequest(
    req,
    operation,
) {
    if (!req || typeof req !== 'object') {
        return false;
    }

    const validated =
        validatedNewsletterRequests.get(req);

    return Boolean(
        validated
        && validated.operation === operation,
    );
}


export function requireValidatedNewsletterRequest(
    req,
    operation,
) {
    if (
        !hasValidatedNewsletterRequest(
            req,
            operation,
        )
    ) {
        throw ApiError.internal(
            'Required newsletter validation was not performed.',
        );
    }

    return validatedNewsletterRequests.get(req).data;
}


/* =========================================================
   23. REQUEST VALIDATION MIDDLEWARE FACTORY

   Integrates with the centralized SUE validation
   middleware without overwriting req.body or req.query.
========================================================= */

function createNewsletterValidator({
    operation,
    schema,
    source,
}) {
    const validators = {
        body: validateBody,

        query: validateQuery,

        params: validateParams,
    };

    const getters = {
        body: getValidatedBody,

        query: getValidatedQuery,

        params: getValidatedParams,
    };

    const validatorFactory =
        validators[source];

    const getValidated =
        getters[source];

    if (
        typeof validatorFactory !== 'function'
        || typeof getValidated !== 'function'
    ) {
        throw new Error(
            'Unsupported newsletter validation source.',
        );
    }

    const middleware =
        validatorFactory(schema);

    return function newsletterValidationMiddleware(
        req,
        res,
        next,
    ) {
        validatedNewsletterRequests.delete(req);

        const handleValidation = (error) => {
            if (error) {
                return next(error);
            }

            try {
                const data =
                    getValidated(req);

                registerValidatedNewsletterRequest(
                    req,
                    operation,
                    data,
                );

                return next();
            } catch (validationError) {
                return next(validationError);
            }
        };

        try {
            const result = middleware(
                req,
                res,
                handleValidation,
            );

            if (
                result
                && typeof result.catch === 'function'
            ) {
                return result.catch(next);
            }

            return result;
        } catch (error) {
            return next(error);
        }
    };
}


/* =========================================================
   24. PUBLIC CONFIGURATION VALIDATOR
========================================================= */

export const validateNewsletterConfiguration =
    createNewsletterValidator({
        operation:
            OPERATIONS.CONFIGURATION,

        schema:
            newsletterEmptyQuerySchema,

        source:
            'query',
    });


/* =========================================================
   25. SUBSCRIPTION VALIDATOR
========================================================= */

export const validateNewsletterSubscription =
    createNewsletterValidator({
        operation:
            OPERATIONS.SUBSCRIBE,

        schema:
            newsletterSubscriptionBodySchema,

        source:
            'body',
    });


/* =========================================================
   26. RESEND CONFIRMATION VALIDATOR
========================================================= */

export const validateNewsletterResendConfirmation =
    createNewsletterValidator({
        operation:
            OPERATIONS.RESEND_CONFIRMATION,

        schema:
            newsletterResendConfirmationBodySchema,

        source:
            'body',
    });


/* =========================================================
   27. CONFIRMATION VALIDATOR
========================================================= */

export const validateNewsletterConfirmation =
    createNewsletterValidator({
        operation:
            OPERATIONS.CONFIRM,

        schema:
            newsletterConfirmationBodySchema,

        source:
            'body',
    });


/* =========================================================
   28. UNSUBSCRIBE VALIDATOR
========================================================= */

export const validateNewsletterUnsubscribe =
    createNewsletterValidator({
        operation:
            OPERATIONS.UNSUBSCRIBE,

        schema:
            newsletterUnsubscribeBodySchema,

        source:
            'body',
    });


/* =========================================================
   29. ADMINISTRATIVE LIST VALIDATOR
========================================================= */

export const validateNewsletterSubscriberList =
    createNewsletterValidator({
        operation:
            OPERATIONS.LIST_SUBSCRIBERS,

        schema:
            newsletterSubscriberListQuerySchema,

        source:
            'query',
    });


/* =========================================================
   30. ADMINISTRATIVE SUBSCRIBER VALIDATOR
========================================================= */

export const validateNewsletterSubscriber =
    createNewsletterValidator({
        operation:
            OPERATIONS.GET_SUBSCRIBER,

        schema:
            newsletterSubscriberParamsSchema,

        source:
            'params',
    });


/* =========================================================
   31. STATISTICS VALIDATOR
========================================================= */

export const validateNewsletterStatistics =
    createNewsletterValidator({
        operation:
            OPERATIONS.STATISTICS,

        schema:
            newsletterEmptyQuerySchema,

        source:
            'query',
    });


/* =========================================================
   32. ADMINISTRATIVE UNSUBSCRIBE VALIDATOR
========================================================= */

const validateAdminUnsubscribeParams =
    validateParams(
        newsletterSubscriberParamsSchema,
    );


const validateAdminUnsubscribeBody =
    validateBody(
        newsletterAdminUnsubscribeBodySchema,
    );


export function validateNewsletterAdminUnsubscribe(
    req,
    res,
    next,
) {
    validatedNewsletterRequests.delete(req);

    const handleParams = (error) => {
        if (error) {
            return next(error);
        }

        try {
            const params =
                getValidatedParams(req);

            const handleBody = (bodyError) => {
                if (bodyError) {
                    return next(bodyError);
                }

                try {
                    getValidatedBody(req);

                    registerValidatedNewsletterRequest(
                        req,
                        OPERATIONS.ADMIN_UNSUBSCRIBE,
                        {
                            id: params.id,
                        },
                    );

                    return next();
                } catch (validationError) {
                    return next(validationError);
                }
            };

            const result =
                validateAdminUnsubscribeBody(
                    req,
                    res,
                    handleBody,
                );

            if (
                result
                && typeof result.catch === 'function'
            ) {
                return result.catch(next);
            }

            return result;
        } catch (validationError) {
            return next(validationError);
        }
    };

    try {
        const result =
            validateAdminUnsubscribeParams(
                req,
                res,
                handleParams,
            );

        if (
            result
            && typeof result.catch === 'function'
        ) {
            return result.catch(next);
        }

        return result;
    } catch (error) {
        return next(error);
    }
}


/* =========================================================
   33. REQUEST ADAPTERS

   Only validated and explicitly permitted fields are
   passed into the service layer.
========================================================= */

export function toNewsletterSubscriptionInput(req) {
    const data =
        requireValidatedNewsletterRequest(
            req,
            OPERATIONS.SUBSCRIBE,
        );

    return {
        email: data.email,

        name: data.name,

        consent: data.consent,

        privacyPolicyVersion:
            data.privacyPolicyVersion,
    };
}


export function toNewsletterResendConfirmationInput(
    req,
) {
    const data =
        requireValidatedNewsletterRequest(
            req,
            OPERATIONS.RESEND_CONFIRMATION,
        );

    return {
        email: data.email,

        consent: data.consent,

        privacyPolicyVersion:
            data.privacyPolicyVersion,
    };
}


export function toNewsletterConfirmationInput(req) {
    const data =
        requireValidatedNewsletterRequest(
            req,
            OPERATIONS.CONFIRM,
        );

    return {
        token: data.token,
    };
}


export function toNewsletterUnsubscribeInput(req) {
    const data =
        requireValidatedNewsletterRequest(
            req,
            OPERATIONS.UNSUBSCRIBE,
        );

    return {
        token: data.token,
    };
}


export function toNewsletterSubscriberListInput(req) {
    const data =
        requireValidatedNewsletterRequest(
            req,
            OPERATIONS.LIST_SUBSCRIBERS,
        );

    return {
        page: data.page,

        pageSize: data.pageSize,

        status: data.status,

        search: data.search,
    };
}


export function toNewsletterSubscriberInput(req) {
    const data =
        requireValidatedNewsletterRequest(
            req,
            OPERATIONS.GET_SUBSCRIBER,
        );

    return {
        id: data.id,
    };
}


export function toNewsletterAdminUnsubscribeInput(
    req,
) {
    const data =
        requireValidatedNewsletterRequest(
            req,
            OPERATIONS.ADMIN_UNSUBSCRIBE,
        );

    return {
        id: data.id,
    };
}


/* =========================================================
   34. VALIDATOR REGISTRY
========================================================= */

const NEWSLETTER_VALIDATORS = Object.freeze({
    [OPERATIONS.CONFIGURATION]:
        validateNewsletterConfiguration,

    [OPERATIONS.SUBSCRIBE]:
        validateNewsletterSubscription,

    [OPERATIONS.RESEND_CONFIRMATION]:
        validateNewsletterResendConfirmation,

    [OPERATIONS.CONFIRM]:
        validateNewsletterConfirmation,

    [OPERATIONS.UNSUBSCRIBE]:
        validateNewsletterUnsubscribe,

    [OPERATIONS.LIST_SUBSCRIBERS]:
        validateNewsletterSubscriberList,

    [OPERATIONS.GET_SUBSCRIBER]:
        validateNewsletterSubscriber,

    [OPERATIONS.STATISTICS]:
        validateNewsletterStatistics,

    [OPERATIONS.ADMIN_UNSUBSCRIBE]:
        validateNewsletterAdminUnsubscribe,
});


export function getNewsletterRequestValidator(
    operation,
) {
    if (
        !Object.hasOwn(
            NEWSLETTER_VALIDATORS,
            operation,
        )
    ) {
        throw new Error(
            'Unsupported newsletter validation operation.',
        );
    }

    return NEWSLETTER_VALIDATORS[operation];
}


/* =========================================================
   35. VALIDATION CONFIGURATION
========================================================= */

export function getNewsletterValidationConfiguration() {
    return {
        engine: 'zod',

        operations:
            Object.values(OPERATIONS),

        limits: {
            ...LIMITS,
        },

        subscription: {
            emailRequired: true,

            nameRequired: false,

            explicitConsentRequired: true,

            privacyPolicyVersionRequired: true,

            honeypotEnabled: true,

            doubleOptIn: true,
        },

        security: {
            strictRequestSchemas: true,

            unexpectedFieldsRejected: true,

            rawTokenPersistence: false,

            tokenLength: LIMITS.TOKEN_LENGTH,

            trustedValidationContext: true,

            subscriberIdentifiersAsStrings: true,

            administrativeAuthorizationRequired: true,
        },
    };
}


/* =========================================================
   36. VALIDATION EXPORTS
========================================================= */

export const newsletterValidation = Object.freeze({
    newsletterEmailSchema,

    newsletterNameSchema,

    newsletterConsentSchema,

    newsletterPrivacyPolicyVersionSchema,

    newsletterTokenSchema,

    newsletterSubscriberIdSchema,

    newsletterStatusSchema,

    newsletterSubscriptionBodySchema,

    newsletterResendConfirmationBodySchema,

    newsletterConfirmationBodySchema,

    newsletterUnsubscribeBodySchema,

    newsletterSubscriberListQuerySchema,

    newsletterSubscriberParamsSchema,

    parseNewsletterSubscription,

    parseNewsletterResendConfirmation,

    parseNewsletterConfirmation,

    parseNewsletterUnsubscribe,

    parseNewsletterSubscriberList,

    formatNewsletterValidationIssues,

    hasValidatedNewsletterRequest,

    requireValidatedNewsletterRequest,

    validateNewsletterConfiguration,

    validateNewsletterSubscription,

    validateNewsletterResendConfirmation,

    validateNewsletterConfirmation,

    validateNewsletterUnsubscribe,

    validateNewsletterSubscriberList,

    validateNewsletterSubscriber,

    validateNewsletterStatistics,

    validateNewsletterAdminUnsubscribe,

    toNewsletterSubscriptionInput,

    toNewsletterResendConfirmationInput,

    toNewsletterConfirmationInput,

    toNewsletterUnsubscribeInput,

    toNewsletterSubscriberListInput,

    toNewsletterSubscriberInput,

    toNewsletterAdminUnsubscribeInput,

    getNewsletterRequestValidator,

    getNewsletterValidationConfiguration,
});


export default newsletterValidation;
