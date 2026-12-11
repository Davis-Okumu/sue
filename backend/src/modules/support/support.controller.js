import {
    ApiError,
} from '../../utils/api-error.js';

import {
    sendOk,
} from '../../utils/api-response.js';

import {
    supportConfig,
} from '../../config/env.js';

import * as supportValidation
    from './support.validation.js';

import * as supportService
    from './support.service.js';

import * as faqService
    from './faq.service.js';

import * as contactService
    from './contact.service.js';


/* =========================================================
   SUE — SUPPORT CONTROLLER

   Responsibilities:
   - Support configuration
   - Knowledge base categories
   - Knowledge base articles
   - Article search
   - Featured and related articles
   - FAQ categories and questions
   - Contact configuration
   - Contact categories
   - Support channels
   - Feature-gated contact submissions
   - Trusted request enforcement
   - Public response serialization
   - Publication enforcement
   - Centralized error propagation

   Customer tickets, attachments and live chat
   remain outside the current implementation.
========================================================= */


/* =========================================================
   1. CONTROLLER LIMITS
========================================================= */

export const SUPPORT_CONTROLLER_LIMITS =
    Object.freeze({
        MAX_RESPONSE_BYTES:
            8 * 1024 * 1024,

        MAX_JSON_DEPTH:
            32,

        MAX_JSON_NODES:
            50000,

        MAX_COLLECTION_SIZE:
            10000,

        MAX_PAGE_SIZE:
            100,

        MAX_FEATURED_ARTICLES:
            30,

        MAX_RELATED_ARTICLES:
            20,

        MAX_CONTACT_CATEGORIES:
            100,

        MAX_SUPPORT_CHANNELS:
            100,

        MAX_IDENTIFIER_LENGTH:
            128,

        MAX_TITLE_LENGTH:
            300,

        MAX_ARTICLE_ANSWER_LENGTH:
            20000,

        MAX_ARTICLE_PARAGRAPHS:
            100,

        MAX_ARTICLE_PARAGRAPH_LENGTH:
            5000,

        MAX_ARTICLE_KEYWORDS:
            50,

        MAX_ARTICLE_TAGS:
            30,
    });


/* =========================================================
   2. CONTROLLER OPERATIONS
========================================================= */

export const SUPPORT_CONTROLLER_OPERATIONS =
    Object.freeze({
        CONFIGURATION:
            'configuration',

        CATEGORIES:
            'categories',

        CATEGORY:
            'category',

        ARTICLES:
            'articles',

        ARTICLE:
            'article',

        SEARCH:
            'search',

        FEATURED_ARTICLES:
            'featuredArticles',

        RELATED_ARTICLES:
            'relatedArticles',

        FAQ_CATEGORIES:
            'faqCategories',

        FAQ_QUESTIONS:
            'faqQuestions',

        CONTACT_CONFIGURATION:
            'contactConfiguration',

        CONTACT_CATEGORIES:
            'contactCategories',

        CHANNELS:
            'channels',

        CONTACT_SUBMISSION:
            'contactSubmission',
    });


/* =========================================================
   3. CONTROLLER FEATURES
========================================================= */

export const SUPPORT_CONTROLLER_FEATURES =
    Object.freeze({
        SUPPORT:
            'support',

        KNOWLEDGE_BASE:
            'knowledgeBase',

        FAQ:
            'faq',

        CONTACT:
            'contact',

        CONTACT_SUBMISSION:
            'contactSubmission',
    });


/* =========================================================
   4. CONTROLLER ERROR CODES
========================================================= */

export const SUPPORT_CONTROLLER_ERROR_CODES =
    Object.freeze({
        INVALID_OPERATION:
            'INVALID_SUPPORT_CONTROLLER_OPERATION',

        SUPPORT_DISABLED:
            'SUPPORT_DISABLED',

        KNOWLEDGE_BASE_DISABLED:
            'SUPPORT_KNOWLEDGE_BASE_DISABLED',

        FAQ_DISABLED:
            'FAQ_SERVICE_DISABLED',

        CONTACT_DISABLED:
            'CONTACT_SERVICE_DISABLED',

        CONTACT_SUBMISSION_DISABLED:
            'CONTACT_SUBMISSION_DISABLED',

        VALIDATED_REQUEST_REQUIRED:
            'VALIDATED_SUPPORT_REQUEST_REQUIRED',

        VALIDATION_UNAVAILABLE:
            'SUPPORT_VALIDATION_UNAVAILABLE',

        SERVICE_UNAVAILABLE:
            'SUPPORT_SERVICE_UNAVAILABLE',

        INVALID_RESPONSE:
            'INVALID_SUPPORT_RESPONSE',

        INVALID_COLLECTION:
            'INVALID_SUPPORT_COLLECTION',

        INVALID_PAGINATION:
            'INVALID_SUPPORT_PAGINATION',

        PUBLICATION_REQUIRED:
            'SUPPORT_PUBLICATION_REQUIRED',

        UNSAFE_RESPONSE:
            'UNSAFE_SUPPORT_RESPONSE',

        RESPONSE_TOO_LARGE:
            'SUPPORT_RESPONSE_TOO_LARGE',

        INVALID_SUBMISSION_RESPONSE:
            'INVALID_CONTACT_SUBMISSION_RESPONSE',

        INTEGRATION_UNAVAILABLE:
            'SUPPORT_INTEGRATION_UNAVAILABLE',
    });


/* =========================================================
   5. INTERNAL CONSTANTS
========================================================= */

const OPERATIONS =
    SUPPORT_CONTROLLER_OPERATIONS;

const FEATURES =
    SUPPORT_CONTROLLER_FEATURES;

const ERROR_CODES =
    SUPPORT_CONTROLLER_ERROR_CODES;

const LIMITS =
    SUPPORT_CONTROLLER_LIMITS;


const IDENTIFIER_PATTERN =
    /^[a-zA-Z0-9_-]{1,128}$/u;


const UNSAFE_OBJECT_KEYS =
    new Set([
        '__proto__',

        'prototype',

        'constructor',
    ]);


const PRIVATE_RESPONSE_KEYS =
    new Set([
        'password',

        'passwordhash',

        'passwordsalt',

        'accesstoken',

        'refreshtoken',

        'sessiontoken',

        'resettoken',

        'csrftoken',

        'apikey',

        'apisecret',

        'clientsecret',

        'privatekey',

        'secretkey',

        'internalnotes',

        'adminnotes',

        'staffnotes',

        'draftcontent',

        'previewtoken',

        'customerid',

        'customeremail',

        'customerphone',

        'privacyacceptedat',

        'honeypot',

        'honeypottriggered',

        'insertid',

        'affectedrows',

        'sql',

        'sqlmessage',

        'sqlstate',

        'stack',
    ]);


const NON_PUBLIC_STATUSES =
    new Set([
        'draft',

        'unpublished',

        'archived',

        'inactive',

        'disabled',

        'hidden',

        'deleted',

        'preview',

        'mock',
    ]);


/* =========================================================
   6. CONTROLLER ERROR CLASS
========================================================= */

export class SupportControllerError
    extends ApiError {
    constructor(
        message,

        code = ERROR_CODES.INVALID_RESPONSE,

        statusCode = 500,

        details = [],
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
            'SupportControllerError';
    }
}


/* =========================================================
   7. ERROR FACTORIES
========================================================= */

function createInvalidOperationError() {
    return new SupportControllerError(
        'The Support controller operation is invalid.',

        ERROR_CODES.INVALID_OPERATION,
    );
}


function createInvalidResponseError(
    message = 'The Support response is invalid.',
) {
    return new SupportControllerError(
        message,

        ERROR_CODES.INVALID_RESPONSE,
    );
}


function createInvalidCollectionError() {
    return new SupportControllerError(
        'The Support collection is invalid.',

        ERROR_CODES.INVALID_COLLECTION,
    );
}


function createInvalidPaginationError() {
    return new SupportControllerError(
        'The Support pagination information is invalid.',

        ERROR_CODES.INVALID_PAGINATION,
    );
}


function createPublicationError() {
    return new SupportControllerError(
        'The requested Support content is not publicly available.',

        ERROR_CODES.PUBLICATION_REQUIRED,

        404,
    );
}


function createUnsafeResponseError() {
    return new SupportControllerError(
        'The Support response contains unsupported data.',

        ERROR_CODES.UNSAFE_RESPONSE,
    );
}


function createResponseTooLargeError() {
    return new SupportControllerError(
        'The Support response exceeds the permitted size.',

        ERROR_CODES.RESPONSE_TOO_LARGE,
    );
}


function createServiceUnavailableError() {
    return new SupportControllerError(
        'The requested Support service is unavailable.',

        ERROR_CODES.SERVICE_UNAVAILABLE,

        503,
    );
}


function createValidationUnavailableError() {
    return new SupportControllerError(
        'Support request validation is unavailable.',

        ERROR_CODES.VALIDATION_UNAVAILABLE,

        503,
    );
}


function createIntegrationUnavailableError() {
    return new SupportControllerError(
        'The Support module integration is incomplete.',

        ERROR_CODES.INTEGRATION_UNAVAILABLE,

        503,
    );
}


/* =========================================================
   8. OBJECT HELPERS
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


function hasOwn(object, property) {
    return Object.prototype.hasOwnProperty.call(
        object,

        property,
    );
}


function normalizePropertyName(value) {
    return String(value)
        .replace(/[^a-zA-Z0-9]/gu, '')
        .toLowerCase();
}


/* =========================================================
   9. SERVICE REGISTRY
========================================================= */

const SERVICE_REGISTRY =
    Object.freeze({
        support:
            supportService,

        faq:
            faqService,

        contact:
            contactService,
    });


/* =========================================================
   10. OPERATION DEFINITIONS

   Validation operation values must match
   SUPPORT_VALIDATION_OPERATIONS exactly.

   Generated service adapter names must
   be reconciled with the saved files.
========================================================= */

export const SUPPORT_CONTROLLER_DEFINITIONS =
    Object.freeze({
        [OPERATIONS.CONFIGURATION]:
            Object.freeze({
                feature:
                    FEATURES.SUPPORT,

                validationOperation:
                    'getSupportConfiguration',

                service:
                    'support',

                adapter:
                    'getSupportConfigurationFromRequest',

                responseType:
                    'configuration',

                statusCode:
                    200,
            }),

        [OPERATIONS.CATEGORIES]:
            Object.freeze({
                feature:
                    FEATURES.KNOWLEDGE_BASE,

                validationOperation:
                    'getSupportCategories',

                service:
                    'support',

                adapter:
                    'getSupportCategoriesFromRequest',

                responseType:
                    'categories',

                statusCode:
                    200,
            }),

        [OPERATIONS.CATEGORY]:
            Object.freeze({
                feature:
                    FEATURES.KNOWLEDGE_BASE,

                validationOperation:
                    'getSupportCategory',

                service:
                    'support',

                adapter:
                    'getSupportCategoryFromRequest',

                responseType:
                    'category',

                statusCode:
                    200,
            }),

        [OPERATIONS.ARTICLES]:
            Object.freeze({
                feature:
                    FEATURES.KNOWLEDGE_BASE,

                validationOperation:
                    'getSupportArticles',

                service:
                    'support',

                adapter:
                    'getSupportArticlesFromRequest',

                responseType:
                    'articlePage',

                statusCode:
                    200,
            }),

        [OPERATIONS.ARTICLE]:
            Object.freeze({
                feature:
                    FEATURES.KNOWLEDGE_BASE,

                validationOperation:
                    'getSupportArticle',

                service:
                    'support',

                adapter:
                    'getSupportArticleFromRequest',

                responseType:
                    'article',

                statusCode:
                    200,
            }),

        [OPERATIONS.SEARCH]:
            Object.freeze({
                feature:
                    FEATURES.KNOWLEDGE_BASE,

                validationOperation:
                    'searchSupportArticles',

                service:
                    'support',

                adapter:
                    'searchSupportArticlesFromRequest',

                responseType:
                    'searchPage',

                statusCode:
                    200,
            }),

        [OPERATIONS.FEATURED_ARTICLES]:
            Object.freeze({
                feature:
                    FEATURES.KNOWLEDGE_BASE,

                validationOperation:
                    'getFeaturedSupportArticles',

                service:
                    'support',

                adapter:
                    'getFeaturedSupportArticlesFromRequest',

                responseType:
                    'featuredArticles',

                statusCode:
                    200,
            }),

        [OPERATIONS.RELATED_ARTICLES]:
            Object.freeze({
                feature:
                    FEATURES.KNOWLEDGE_BASE,

                validationOperation:
                    'getRelatedSupportArticles',

                service:
                    'support',

                adapter:
                    'getRelatedSupportArticlesFromRequest',

                responseType:
                    'relatedArticles',

                statusCode:
                    200,
            }),

        [OPERATIONS.FAQ_CATEGORIES]:
            Object.freeze({
                feature:
                    FEATURES.FAQ,

                validationOperation:
                    'getFAQCategories',

                service:
                    'faq',

                adapter:
                    'getFAQCategoriesFromRequest',

                responseType:
                    'categories',

                statusCode:
                    200,
            }),

        [OPERATIONS.FAQ_QUESTIONS]:
            Object.freeze({
                feature:
                    FEATURES.FAQ,

                validationOperation:
                    'getFAQQuestions',

                service:
                    'faq',

                adapter:
                    'getFAQQuestionsFromRequest',

                responseType:
                    'faqPage',

                statusCode:
                    200,
            }),

        [OPERATIONS.CONTACT_CONFIGURATION]:
            Object.freeze({
                feature:
                    FEATURES.CONTACT,

                validationOperation:
                    'getContactConfiguration',

                service:
                    'contact',

                adapter:
                    'getContactConfigurationFromRequest',

                responseType:
                    'contactConfiguration',

                statusCode:
                    200,
            }),

        [OPERATIONS.CONTACT_CATEGORIES]:
            Object.freeze({
                feature:
                    FEATURES.CONTACT,

                validationOperation:
                    'getContactCategories',

                service:
                    'contact',

                adapter:
                    'getContactCategoriesFromRequest',

                responseType:
                    'contactCategories',

                statusCode:
                    200,
            }),

        [OPERATIONS.CHANNELS]:
            Object.freeze({
                feature:
                    FEATURES.SUPPORT,

                validationOperation:
                    'getSupportChannels',

                service:
                    'contact',

                adapter:
                    'getSupportChannelsFromRequest',

                responseType:
                    'channels',

                statusCode:
                    200,
            }),

        [OPERATIONS.CONTACT_SUBMISSION]:
            Object.freeze({
                feature:
                    FEATURES.CONTACT_SUBMISSION,

                validationOperation:
                    'submitContactMessage',

                service:
                    'contact',

                adapter:
                    'submitContactMessageFromRequest',

                responseType:
                    'contactSubmission',

                statusCode:
                    202,
            }),
    });


/* =========================================================
   11. OPERATION RESOLUTION
========================================================= */

export function getSupportControllerDefinition(
    operation,
) {
    if (
        typeof operation !== 'string'

        || !hasOwn(
            SUPPORT_CONTROLLER_DEFINITIONS,

            operation,
        )
    ) {
        throw createInvalidOperationError();
    }

    return SUPPORT_CONTROLLER_DEFINITIONS[
        operation
    ];
}


/* =========================================================
   12. GLOBAL SUPPORT FEATURE GUARD
========================================================= */

export function assertSupportControllerEnabled() {
    if (supportConfig.enabled !== true) {
        throw new SupportControllerError(
            'The Support service is unavailable.',

            ERROR_CODES.SUPPORT_DISABLED,

            503,
        );
    }

    return true;
}


/* =========================================================
   13. ENDPOINT FEATURE GUARDS
========================================================= */

export function assertSupportControllerFeature(
    feature,
) {
    assertSupportControllerEnabled();

    switch (feature) {
        case FEATURES.SUPPORT:
            return true;

        case FEATURES.KNOWLEDGE_BASE:
            if (
                supportConfig.knowledgeBaseEnabled
                !== true
            ) {
                throw new SupportControllerError(
                    'The knowledge base is unavailable.',

                    ERROR_CODES
                        .KNOWLEDGE_BASE_DISABLED,

                    503,
                );
            }

            return true;

        case FEATURES.FAQ:
            if (
                supportConfig.faqEnabled
                !== true
            ) {
                throw new SupportControllerError(
                    'The FAQ service is unavailable.',

                    ERROR_CODES.FAQ_DISABLED,

                    503,
                );
            }

            return true;

        case FEATURES.CONTACT:
            if (
                supportConfig.contactEnabled
                !== true
            ) {
                throw new SupportControllerError(
                    'The Contact service is unavailable.',

                    ERROR_CODES.CONTACT_DISABLED,

                    503,
                );
            }

            return true;

        case FEATURES.CONTACT_SUBMISSION:
            assertSupportControllerFeature(
                FEATURES.CONTACT,
            );

            if (
                supportConfig.contactSubmissionEnabled
                !== true
            ) {
                throw new SupportControllerError(
                    'Online enquiry submission is unavailable.',

                    ERROR_CODES
                        .CONTACT_SUBMISSION_DISABLED,

                    503,
                );
            }

            return true;

        default:
            throw createInvalidOperationError();
    }
}


/* =========================================================
   14. OPERATION FEATURE GUARD
========================================================= */

export function assertSupportOperationEnabled(
    operation,
) {
    const definition =
        getSupportControllerDefinition(
            operation,
        );

    return assertSupportControllerFeature(
        definition.feature,
    );
}


/* =========================================================
   15. HTTP CACHE-CONTROL HEADERS

   Public content is not cached by browsers
   or shared proxies during this phase.

   This prevents stale publication state,
   privacy versions and feature settings.
========================================================= */

export function setSupportResponseHeaders(res) {
    res.setHeader(
        'Cache-Control',

        'private, no-store, no-cache, must-revalidate, max-age=0',
    );

    res.setHeader(
        'Pragma',

        'no-cache',
    );

    res.setHeader(
        'Expires',

        '0',
    );

    res.setHeader(
        'Surrogate-Control',

        'no-store',
    );

    res.setHeader(
        'X-Content-Type-Options',

        'nosniff',
    );

    return res;
}


/* =========================================================
   16. RESPONSE HEADER MIDDLEWARE
========================================================= */

export function supportResponseHeaders(
    req,

    res,

    next,
) {
    try {
        setSupportResponseHeaders(res);

        return next();
    } catch (error) {
        return next(error);
    }
}


/* =========================================================
   17. VALIDATION OPERATION RESOLUTION
========================================================= */

function getValidationOperationValues() {
    const validationOperations =
        supportValidation
            .SUPPORT_VALIDATION_OPERATIONS;

    if (
        !isPlainObject(
            validationOperations,
        )
    ) {
        throw createValidationUnavailableError();
    }

    return Object.values(
        validationOperations,
    );
}


export function resolveSupportValidationOperation(
    operation,
) {
    const definition =
        getSupportControllerDefinition(
            operation,
        );

    const availableOperations =
        getValidationOperationValues();

    if (
        !availableOperations.includes(
            definition.validationOperation,
        )
    ) {
        throw createValidationUnavailableError();
    }

    return definition.validationOperation;
}


/* =========================================================
   18. TRUSTED VALIDATED REQUEST ENFORCEMENT

   Do not accept an arbitrary object placed
   on req by another middleware.

   The validation module must verify its
   private trusted-envelope registry.
========================================================= */

export function assertValidatedSupportControllerRequest(
    req,

    operation,
) {
    const requireValidatedSupportRequest =
        supportValidation
            .requireValidatedSupportRequest;

    if (
        typeof requireValidatedSupportRequest
        !== 'function'
    ) {
        throw createValidationUnavailableError();
    }

    const validationOperation =
        resolveSupportValidationOperation(
            operation,
        );

    const validatedRequest =
        requireValidatedSupportRequest(
            req,

            validationOperation,
        );

    if (
        !isPlainObject(validatedRequest)

        || validatedRequest.operation
        !== validationOperation

        || !Object.isFrozen(validatedRequest)
    ) {
        throw new SupportControllerError(
            'A trusted validated Support request is required.',

            ERROR_CODES
                .VALIDATED_REQUEST_REQUIRED,
        );
    }

    return validatedRequest;
}


/* =========================================================
   19. SERVICE ADAPTER RESOLUTION
========================================================= */

export function getSupportControllerServiceAdapter(
    operation,
) {
    const definition =
        getSupportControllerDefinition(
            operation,
        );

    const service =
        SERVICE_REGISTRY[
            definition.service
        ];

    if (!service) {
        throw createServiceUnavailableError();
    }

    const adapter =
        service[definition.adapter];

    if (typeof adapter !== 'function') {
        throw createServiceUnavailableError();
    }

    return adapter;
}


/* =========================================================
   20. PUBLICATION FLAGS
========================================================= */

export function getSupportControllerPublicationFlags() {
    return {
        status:
            'published',

        published:
            true,

        enabled:
            true,

        visible:
            true,

        isMock:
            false,

        isPreview:
            false,
    };
}


/* =========================================================
   21. PUBLICATION ENFORCEMENT
========================================================= */

export function assertPublicSupportResponse(
    value,

    {
        requirePublication = false,
    } = {},
) {
    if (!isPlainObject(value)) {
        throw createInvalidResponseError();
    }

    const positiveFlags = [
        'enabled',

        'visible',

        'published',

        'isActive',

        'isVisible',

        'isPublished',

        'is_active',

        'is_visible',

        'is_published',
    ];

    const negativeFlags = [
        'hidden',

        'isHidden',

        'isDraft',

        'isMock',

        'isPreview',

        'is_hidden',

        'is_draft',

        'is_mock',

        'is_preview',
    ];

    for (const flag of positiveFlags) {
        if (
            hasOwn(value, flag)

            && value[flag] !== true

            && value[flag] !== 1
        ) {
            throw createPublicationError();
        }
    }

    for (const flag of negativeFlags) {
        if (
            hasOwn(value, flag)

            && value[flag] !== false

            && value[flag] !== 0
        ) {
            throw createPublicationError();
        }
    }

    if (
        hasOwn(value, 'status')

        && ![
            'published',

            'active',
        ].includes(value.status)
    ) {
        throw createPublicationError();
    }

    if (
        requirePublication

        && (
            value.status !== 'published'

            || value.published !== true
        )
    ) {
        throw createPublicationError();
    }

    if (
        value.publishedAt !== undefined

        && value.publishedAt !== null
    ) {
        const timestamp =
            Date.parse(value.publishedAt);

        if (
            !Number.isFinite(timestamp)

            || timestamp > Date.now()
        ) {
            throw createPublicationError();
        }
    }

    return value;
}


/* =========================================================
   22. PRIVATE RESPONSE PROPERTY DETECTION
========================================================= */

function isPrivateResponseProperty(key) {
    if (UNSAFE_OBJECT_KEYS.has(key)) {
        return true;
    }

    return PRIVATE_RESPONSE_KEYS.has(
        normalizePropertyName(key),
    );
}


/* =========================================================
   23. NESTED PUBLICATION INSPECTION

   Disabled feature settings are legitimate.

   Therefore enabled:false is not rejected
   globally inside arbitrary configuration
   objects.

   Publication checks are applied explicitly
   to actual public content DTOs.
========================================================= */

function assertNestedPublicationSafety(value) {
    if (!isPlainObject(value)) {
        return;
    }

    const negativeFlags = [
        'isMock',

        'isPreview',

        'isDraft',

        'is_mock',

        'is_preview',

        'is_draft',
    ];

    for (const flag of negativeFlags) {
        if (
            hasOwn(value, flag)

            && value[flag] !== false

            && value[flag] !== 0
        ) {
            throw createUnsafeResponseError();
        }
    }

    if (
        typeof value.status === 'string'

        && NON_PUBLIC_STATUSES.has(
            value.status.toLowerCase(),
        )
    ) {
        throw createUnsafeResponseError();
    }
}


/* =========================================================
   24. SAFE JSON CLONING

   Reject:
   - Circular references
   - Accessor properties
   - Unsupported prototypes
   - Symbol properties
   - Non-finite numbers
   - Undefined values
   - Functions
   - Raw BigInt values
   - Private operational properties
   - Excessive nesting
   - Excessive response complexity
========================================================= */

function cloneSafeSupportJson(
    value,

    state,

    depth = 0,
) {
    state.nodes += 1;

    if (
        depth > LIMITS.MAX_JSON_DEPTH

        || state.nodes > LIMITS.MAX_JSON_NODES
    ) {
        throw createResponseTooLargeError();
    }

    if (
        value === null

        || typeof value === 'boolean'

        || typeof value === 'string'
    ) {
        return value;
    }

    if (typeof value === 'number') {
        if (!Number.isFinite(value)) {
            throw createUnsafeResponseError();
        }

        return value;
    }

    if (typeof value !== 'object') {
        throw createUnsafeResponseError();
    }

    if (state.ancestors.has(value)) {
        throw createUnsafeResponseError();
    }

    state.ancestors.add(value);

    try {
        if (Array.isArray(value)) {
            if (
                value.length >
                LIMITS.MAX_COLLECTION_SIZE
            ) {
                throw createResponseTooLargeError();
            }

            const result = [];

            const ownKeys =
                Reflect.ownKeys(value);

            for (const key of ownKeys) {
                if (key === 'length') {
                    continue;
                }

                if (
                    typeof key !== 'string'

                    || !/^(0|[1-9][0-9]*)$/u.test(
                        key,
                    )

                    || Number(key) >= value.length
                ) {
                    throw createUnsafeResponseError();
                }
            }

            for (
                let index = 0;

                index < value.length;

                index += 1
            ) {
                const descriptor =
                    Object.getOwnPropertyDescriptor(
                        value,

                        String(index),
                    );

                if (
                    !descriptor

                    || !hasOwn(
                        descriptor,

                        'value',
                    )
                ) {
                    throw createUnsafeResponseError();
                }

                result.push(
                    cloneSafeSupportJson(
                        descriptor.value,

                        state,

                        depth + 1,
                    ),
                );
            }

            return result;
        }

        if (!isPlainObject(value)) {
            throw createUnsafeResponseError();
        }

        const result =
            Object.create(null);

        for (
            const key
            of Reflect.ownKeys(value)
        ) {
            if (
                typeof key !== 'string'

                || isPrivateResponseProperty(key)
            ) {
                throw createUnsafeResponseError();
            }

            const descriptor =
                Object.getOwnPropertyDescriptor(
                    value,

                    key,
                );

            if (
                !descriptor

                || !hasOwn(
                    descriptor,

                    'value',
                )

                || descriptor.enumerable !== true
            ) {
                throw createUnsafeResponseError();
            }

            result[key] =
                cloneSafeSupportJson(
                    descriptor.value,

                    state,

                    depth + 1,
                );
        }

        assertNestedPublicationSafety(
            result,
        );

        return result;
    } finally {
        state.ancestors.delete(value);
    }
}


/* =========================================================
   25. BOUNDED RESPONSE SERIALIZATION
========================================================= */

export function serializeSafeSupportJson(value) {
    const cloned =
        cloneSafeSupportJson(
            value,

            {
                nodes:
                    0,

                ancestors:
                    new WeakSet(),
            },
        );

    const serialized =
        JSON.stringify(cloned);

    if (typeof serialized !== 'string') {
        throw createUnsafeResponseError();
    }

    if (
        Buffer.byteLength(
            serialized,

            'utf8',
        ) > LIMITS.MAX_RESPONSE_BYTES
    ) {
        throw createResponseTooLargeError();
    }

    return JSON.parse(serialized);
}


/* =========================================================
   26. DTO TEXT HELPERS
========================================================= */

function requireText(
    value,

    maximumLength,

    {
        allowEmpty = false,
    } = {},
) {
    if (
        typeof value !== 'string'

        || value.length > maximumLength

        || (
            !allowEmpty

            && !value.trim()
        )
    ) {
        throw createInvalidResponseError();
    }

    return value;
}


function optionalText(
    value,

    maximumLength,

    fallback = '',
) {
    if (
        value === undefined

        || value === null
    ) {
        return fallback;
    }

    return requireText(
        value,

        maximumLength,

        {
            allowEmpty: true,
        },
    );
}


/* =========================================================
   27. IDENTIFIER DTO VALIDATION
========================================================= */

function requireIdentifier(value) {
    if (
        typeof value !== 'string'

        || !IDENTIFIER_PATTERN.test(value)
    ) {
        throw createInvalidResponseError(
            'A Support response identifier is invalid.',
        );
    }

    return value;
}


function optionalIdentifier(value) {
    if (
        value === undefined

        || value === null

        || value === ''
    ) {
        return null;
    }

    return requireIdentifier(value);
}


/* =========================================================
   28. NUMERIC DTO HELPERS
========================================================= */

function requireInteger(
    value,

    {
        minimum = Number.MIN_SAFE_INTEGER,

        maximum = Number.MAX_SAFE_INTEGER,
    } = {},
) {
    if (
        !Number.isSafeInteger(value)

        || value < minimum

        || value > maximum
    ) {
        throw createInvalidResponseError();
    }

    return value;
}


function optionalInteger(
    value,

    fallback = 0,

    options = {},
) {
    if (
        value === undefined

        || value === null
    ) {
        return fallback;
    }

    return requireInteger(
        value,

        options,
    );
}


/* =========================================================
   29. BOOLEAN DTO HELPERS
========================================================= */

function optionalBoolean(
    value,

    fallback = false,
) {
    if (
        value === undefined

        || value === null
    ) {
        return fallback;
    }

    if (typeof value !== 'boolean') {
        throw createInvalidResponseError();
    }

    return value;
}


/* =========================================================
   30. DATE DTO SERIALIZATION
========================================================= */

function serializeOptionalDate(value) {
    if (
        value === undefined

        || value === null

        || value === ''
    ) {
        return null;
    }

    if (typeof value !== 'string') {
        throw createInvalidResponseError();
    }

    const timestamp =
        Date.parse(value);

    if (!Number.isFinite(timestamp)) {
        throw createInvalidResponseError();
    }

    return new Date(timestamp)
        .toISOString();
}


/* =========================================================
   31. COLLECTION VALIDATION
========================================================= */

function requireCollection(
    value,

    maximumSize =
    LIMITS.MAX_COLLECTION_SIZE,
) {
    if (
        !Array.isArray(value)

        || value.length > maximumSize
    ) {
        throw createInvalidCollectionError();
    }

    return value;
}


/* =========================================================
   32. COLLECTION EXTRACTION

   The service may expose items or a
   domain-specific collection property.
========================================================= */

function extractCollection(
    value,

    keys,

    maximumSize =
    LIMITS.MAX_COLLECTION_SIZE,
) {
    if (!isPlainObject(value)) {
        throw createInvalidCollectionError();
    }

    for (const key of keys) {
        if (hasOwn(value, key)) {
            return requireCollection(
                value[key],

                maximumSize,
            );
        }
    }

    throw createInvalidCollectionError();
}


/* =========================================================
   33. UNIQUE COLLECTION SERIALIZATION
========================================================= */

function serializeUniqueCollection(
    collection,

    serializer,
) {
    const identifiers =
        new Set();

    const result = [];

    for (const source of collection) {
        const item =
            serializer(source);

        if (
            !isPlainObject(item)

            || typeof item.id !== 'string'

            || identifiers.has(item.id)
        ) {
            throw createInvalidCollectionError();
        }

        identifiers.add(item.id);

        result.push(item);
    }

    return result;
}


/* =========================================================
   34. STRING COLLECTION DTO
========================================================= */

function serializeStringCollection(
    value,

    {
        maximumItems,

        maximumLength,
    },
) {
    if (
        value === undefined

        || value === null
    ) {
        return [];
    }

    const collection =
        requireCollection(
            value,

            maximumItems,
        );

    return collection.map(
        (item) =>
            requireText(
                item,

                maximumLength,
            ),
    );
}


/* =========================================================
   35. SAFE INTERNAL ACTION PATH

   Only root-relative internal paths
   and local fragments are permitted.

   External URLs and contact protocols
   are not accepted by this controller.
========================================================= */

function serializeInternalActionPath(value) {
    if (
        typeof value !== 'string'

        || !value

        || value.length > 2048

        || /[\u0000-\u0020\u007f\\]/u.test(value)

        || /%(?![a-fA-F0-9]{2})/u.test(value)

        || /%(?:0[0-9a-f]|1[0-9a-f]|7f|5c)/iu.test(
            value,
        )
    ) {
        throw createInvalidResponseError();
    }

    if (value.startsWith('#')) {
        return value;
    }

    if (
        !value.startsWith('/')

        || value.startsWith('//')
    ) {
        throw createInvalidResponseError();
    }

    const base =
        'https://support.invalid';

    let parsed;

    try {
        parsed =
            new URL(value, base);
    } catch {
        throw createInvalidResponseError();
    }

    if (
        parsed.origin !== base

        || parsed.username

        || parsed.password

        || parsed.pathname.startsWith('//')
    ) {
        throw createInvalidResponseError();
    }

    let decodedPath;

    try {
        decodedPath =
            decodeURIComponent(
                parsed.pathname,
            );
    } catch {
        throw createInvalidResponseError();
    }

    if (
        decodedPath.startsWith('//')

        || decodedPath.includes('\\')

        || /[\u0000-\u001f\u007f]/u.test(
            decodedPath,
        )
    ) {
        throw createInvalidResponseError();
    }

    return (
        parsed.pathname

        + parsed.search

        + parsed.hash
    );
}


/* =========================================================
   36. PUBLIC SUPPORT ACTION DTO
========================================================= */

export function serializeSupportControllerAction(
    value,
) {
    if (
        value === undefined

        || value === null
    ) {
        return null;
    }

    assertPublicSupportResponse(value);

    const label =
        requireText(
            value.label

            ?? value.title,

            150,
        );

    const path =
        serializeInternalActionPath(
            value.path

            ?? value.href

            ?? value.to

            ?? value.url,
        );

    return {
        label,

        path,

        href:
            path,

        enabled:
            true,

        visible:
            true,
    };
}


/* =========================================================
   37. SUPPORT CATEGORY DTO
========================================================= */

export function serializeSupportControllerCategory(
    value,
) {
    assertPublicSupportResponse(value);

    const id =
        requireIdentifier(value.id);

    const title =
        requireText(
            value.title

            ?? value.name,

            200,
        );

    const articleCount =
        optionalInteger(
            value.articleCount

            ?? value.questionCount,

            0,

            {
                minimum: 0,
            },
        );

    return {
        id,

        slug:
            optionalIdentifier(value.slug)

            ?? id,

        title,

        name:
            title,

        description:
            optionalText(
                value.description,

                1000,
            ),

        icon:
            optionalText(
                value.icon,

                50,

                'help',
            ),

        articleCount,

        featured:
            optionalBoolean(
                value.featured,
            ),

        sortOrder:
            optionalInteger(
                value.sortOrder,
            ),

        createdAt:
            serializeOptionalDate(
                value.createdAt,
            ),

        updatedAt:
            serializeOptionalDate(
                value.updatedAt,
            ),

        ...getSupportControllerPublicationFlags(),
    };
}


/* =========================================================
   38. SUPPORT ARTICLE DTO
========================================================= */

export function serializeSupportControllerArticle(
    value,
) {
    assertPublicSupportResponse(value);

    const id =
        requireIdentifier(value.id);

    const categoryId =
        requireIdentifier(
            value.categoryId,
        );

    const title =
        requireText(
            value.title

            ?? value.question,

            LIMITS.MAX_TITLE_LENGTH,
        );

    const answer =
        optionalText(
            value.answer,

            LIMITS.MAX_ARTICLE_ANSWER_LENGTH,
        );

    const paragraphs =
        serializeStringCollection(
            value.paragraphs,

            {
                maximumItems:
                    LIMITS.MAX_ARTICLE_PARAGRAPHS,

                maximumLength:
                    LIMITS.MAX_ARTICLE_PARAGRAPH_LENGTH,
            },
        );

    if (
        !answer.trim()

        && paragraphs.length === 0
    ) {
        throw createInvalidResponseError(
            'A published Support article has no content.',
        );
    }

    return {
        id,

        slug:
            optionalIdentifier(value.slug)

            ?? id,

        categoryId,

        categoryTitle:
            optionalText(
                value.categoryTitle,

                200,
            ),

        title,

        question:
            optionalText(
                value.question,

                500,

                title,
            ),

        answer,

        paragraphs,

        excerpt:
            optionalText(
                value.excerpt,

                500,
            ),

        keywords:
            serializeStringCollection(
                value.keywords,

                {
                    maximumItems:
                        LIMITS.MAX_ARTICLE_KEYWORDS,

                    maximumLength:
                        100,
                },
            ),

        tags:
            serializeStringCollection(
                value.tags,

                {
                    maximumItems:
                        LIMITS.MAX_ARTICLE_TAGS,

                    maximumLength:
                        100,
                },
            ),

        action:
            serializeSupportControllerAction(
                value.action,
            ),

        featured:
            optionalBoolean(
                value.featured,
            ),

        popular:
            optionalBoolean(
                value.popular,
            ),

        sortOrder:
            optionalInteger(
                value.sortOrder,
            ),

        viewCount:
            optionalInteger(
                value.viewCount,

                0,

                {
                    minimum: 0,
                },
            ),

        createdAt:
            serializeOptionalDate(
                value.createdAt,
            ),

        updatedAt:
            serializeOptionalDate(
                value.updatedAt,
            ),

        publishedAt:
            serializeOptionalDate(
                value.publishedAt,
            ),

        ...getSupportControllerPublicationFlags(),
    };
}


/* =========================================================
   39. FAQ QUESTION DTO

   Reuse the frontend-compatible article
   structure without inventing FAQ columns.
========================================================= */

export function serializeSupportControllerFAQQuestion(
    value,
) {
    const article =
        serializeSupportControllerArticle(
            value,
        );

    const question =
        requireText(
            value.question

            ?? value.title,

            300,
        );

    return {
        ...article,

        title:
            question,

        question,

        featured:
            false,

        popular:
            false,

        viewCount:
            0,
    };
}


/* =========================================================
   40. PAGINATION DTO
========================================================= */

export function serializeSupportControllerPagination(
    value,

    itemCount,
) {
    if (!isPlainObject(value)) {
        throw createInvalidPaginationError();
    }

    const page =
        value.page;

    const pageSize =
        value.pageSize;

    const totalItems =
        value.totalItems

        ?? value.total;

    if (
        !Number.isSafeInteger(page)

        || page < 1

        || page > 10000

        || !Number.isSafeInteger(pageSize)

        || pageSize < 1

        || pageSize > LIMITS.MAX_PAGE_SIZE

        || !Number.isSafeInteger(totalItems)

        || totalItems < 0

        || !Number.isSafeInteger(itemCount)

        || itemCount < 0

        || itemCount > pageSize

        || itemCount > totalItems
    ) {
        throw createInvalidPaginationError();
    }

    const offset =
        (page - 1) * pageSize;

    const remaining =
        Math.max(
            0,

            totalItems - offset,
        );

    if (
        itemCount >
        Math.min(
            pageSize,

            remaining,
        )
    ) {
        throw createInvalidPaginationError();
    }

    const totalPages =
        Math.ceil(
            totalItems / pageSize,
        );

    if (
        value.totalPages !== undefined

        && value.totalPages !== totalPages
    ) {
        throw createInvalidPaginationError();
    }

    return {
        page,

        pageSize,

        totalItems,

        totalPages,

        hasPreviousPage:
            page > 1,

        hasNextPage:
            page < totalPages,
    };
}


/* =========================================================
   41. PUBLIC FILTER DTO
========================================================= */

const SUPPORT_SORT_VALUES =
    new Set([
        'default',

        'relevance',

        'newest',

        'oldest',

        'title-asc',

        'title-desc',
    ]);


export function serializeSupportControllerFilters(
    value,

    pagination,
) {
    if (
        value !== undefined

        && value !== null

        && !isPlainObject(value)
    ) {
        throw createInvalidResponseError();
    }

    const source =
        value ?? {};

    const search =
        optionalText(
            source.search

            ?? source.query,

            500,
        );

    const sort =
        source.sort

        ?? 'default';

    if (!SUPPORT_SORT_VALUES.has(sort)) {
        throw createInvalidResponseError();
    }

    if (
        source.page !== undefined

        && source.page !== pagination.page
    ) {
        throw createInvalidPaginationError();
    }

    if (
        source.pageSize !== undefined

        && source.pageSize
        !== pagination.pageSize
    ) {
        throw createInvalidPaginationError();
    }

    return {
        page:
            pagination.page,

        pageSize:
            pagination.pageSize,

        search,

        query:
            search,

        categoryId:
            optionalIdentifier(
                source.categoryId,
            ),

        sort,

        featured:
            optionalBoolean(
                source.featured,
            ),

        popular:
            optionalBoolean(
                source.popular,
            ),
    };
}


/* =========================================================
   42. SUPPORT CONFIGURATION SETTINGS DTO

   Only explicitly recognized public
   settings are returned.

   Ticket functionality remains disabled.
========================================================= */

function serializeSupportConfigurationSettings(
    value,
) {
    const source =
        isPlainObject(value)

            ? value

            : {};

    return {
        defaultPageSize:
            optionalInteger(
                source.defaultPageSize,

                supportConfig.defaultPageSize,

                {
                    minimum: 1,

                    maximum:
                        LIMITS.MAX_PAGE_SIZE,
                },
            ),

        maximumPageSize:
            optionalInteger(
                source.maximumPageSize

                ?? source.maxPageSize,

                supportConfig.maxPageSize,

                {
                    minimum: 1,

                    maximum:
                        LIMITS.MAX_PAGE_SIZE,
                },
            ),

        searchMaxLength:
            optionalInteger(
                source.searchMaxLength,

                supportConfig.searchMaxLength,

                {
                    minimum: 1,

                    maximum: 500,
                },
            ),

        searchPlaceholder:
            optionalText(
                source.searchPlaceholder,

                200,
            ),

        showFeaturedArticles:
            optionalBoolean(
                source.showFeaturedArticles,

                true,
            ),

        showPopularArticles:
            optionalBoolean(
                source.showPopularArticles,

                true,
            ),

        ticketSubmissionEnabled:
            false,

        ticketHistoryEnabled:
            false,

        ticketRepliesEnabled:
            false,

        attachmentsEnabled:
            false,

        liveChatEnabled:
            false,
    };
}


/* =========================================================
   43. SUPPORT CONFIGURATION DTO
========================================================= */

export function serializeSupportControllerConfiguration(
    value,
) {
    assertPublicSupportResponse(value);

    const knowledgeBaseEnabled =
        supportConfig.knowledgeBaseEnabled === true

        && value.knowledgeBaseEnabled === true;

    const faqEnabled =
        supportConfig.faqEnabled === true

        && value.faqEnabled === true;

    const contactEnabled =
        supportConfig.contactEnabled === true

        && value.contactEnabled === true;

    return {
        title:
            optionalText(
                value.title,

                200,

                'Support Centre',
            ),

        description:
            optionalText(
                value.description,

                2000,
            ),

        knowledgeBaseEnabled,

        faqEnabled,

        contactEnabled,

        searchEnabled:
            knowledgeBaseEnabled

            && value.searchEnabled === true,

        ticketSubmissionEnabled:
            false,

        ticketHistoryEnabled:
            false,

        ticketRepliesEnabled:
            false,

        ticketsEnabled:
            false,

        attachmentsEnabled:
            false,

        liveChatEnabled:
            false,

        settings:
            serializeSupportConfigurationSettings(
                value.settings,
            ),

        ...getSupportControllerPublicationFlags(),
    };
}


/* =========================================================
   44. CONTACT CATEGORY DTO
========================================================= */

export function serializeSupportControllerContactCategory(
    value,
) {
    assertPublicSupportResponse(value);

    const id =
        requireIdentifier(value.id);

    return {
        id,

        value:
            requireIdentifier(
                value.value

                ?? id,
            ),

        label:
            requireText(
                value.label,

                150,
            ),

        description:
            optionalText(
                value.description,

                500,
            ),

        enabled:
            true,

        visible:
            true,

        sortOrder:
            optionalInteger(
                value.sortOrder,
            ),
    };
}


/* =========================================================
   45. CONTACT FIELD LIMITS

   Subject currently follows the drafted
   contact.service.js contract.

   Reconcile the 150/200 character
   discrepancy with frontend validation.
========================================================= */

const CONTACT_FIELD_LIMITS =
    Object.freeze({
        firstName:
            80,

        lastName:
            80,

        email:
            254,

        phone:
            30,

        subject:
            200,

        message:
            3000,
    });


/* =========================================================
   46. CONTACT FIELD DTO
========================================================= */

function serializeContactField(
    value,

    field,
) {
    if (!isPlainObject(value)) {
        throw createInvalidResponseError();
    }

    const maximumLength =
        CONTACT_FIELD_LIMITS[field];

    const enabled =
        optionalBoolean(
            value.enabled,

            true,
        );

    const required =
        optionalBoolean(
            value.required,
        );

    if (!enabled && required) {
        throw createInvalidResponseError();
    }

    if (
        field !== 'phone'

        && (
            !enabled

            || !required
        )
    ) {
        throw createInvalidResponseError();
    }

    return {
        enabled,

        required,

        maxLength:
            requireInteger(
                value.maxLength,

                {
                    minimum: 1,

                    maximum:
                        maximumLength,
                },
            ),

        label:
            requireText(
                value.label,

                100,
            ),

        placeholder:
            optionalText(
                value.placeholder,

                200,
            ),
    };
}


/* =========================================================
   47. CONTACT FIELD COLLECTION DTO
========================================================= */

function serializeContactFields(value) {
    if (!isPlainObject(value)) {
        throw createInvalidResponseError();
    }

    const fields = {};

    for (
        const field
        of Object.keys(
            CONTACT_FIELD_LIMITS,
        )
    ) {
        fields[field] =
            serializeContactField(
                value[field],

                field,
            );
    }

    return fields;
}


/* =========================================================
   48. PRIVACY POLICY METADATA DTO

   Expose only public policy metadata.

   No customer consent records.
========================================================= */

function serializePrivacyPolicyMetadata(value) {
    if (
        value === undefined

        || value === null
    ) {
        return null;
    }

    if (
        !isPlainObject(value)

        || value.pageKey !== 'privacy-policy'

        || value.path !== '/privacy-policy'
    ) {
        throw createInvalidResponseError();
    }

    const version =
        requireText(
            value.version,

            50,
        );

    const publishedAt =
        serializeOptionalDate(
            value.publishedAt,
        );

    if (
        !publishedAt

        || Date.parse(publishedAt) > Date.now()
    ) {
        throw createPublicationError();
    }

    let effectiveDate = null;

    if (
        value.effectiveDate !== undefined

        && value.effectiveDate !== null
    ) {
        effectiveDate =
            requireText(
                value.effectiveDate,

                40,
            );

        if (
            !Number.isFinite(
                Date.parse(effectiveDate),
            )
        ) {
            throw createInvalidResponseError();
        }
    }

    return {
        pageKey:
            'privacy-policy',

        path:
            '/privacy-policy',

        version,

        effectiveDate,

        publishedAt,
    };
}


/* =========================================================
   49. CONTACT CONFIGURATION DTO
========================================================= */

export function serializeSupportControllerContactConfiguration(
    value,
) {
    assertPublicSupportResponse(value);

    const categories =
        serializeUniqueCollection(
            requireCollection(
                value.categories,

                LIMITS.MAX_CONTACT_CATEGORIES,
            ),

            serializeSupportControllerContactCategory,
        );

    const categoryValues =
        new Set();

    for (const category of categories) {
        if (
            categoryValues.has(
                category.value,
            )
        ) {
            throw createInvalidCollectionError();
        }

        categoryValues.add(
            category.value,
        );
    }

    const fields =
        serializeContactFields(
            value.fields,
        );

    const privacyPolicy =
        serializePrivacyPolicyMetadata(
            value.privacyPolicy,
        );

    const privacyPolicyVersion =
        privacyPolicy?.version

        ?? null;

    if (
        value.privacyPolicyVersion !== undefined

        && value.privacyPolicyVersion
        !== privacyPolicyVersion
    ) {
        throw createInvalidResponseError();
    }

    const settings =
        isPlainObject(value.settings)

            ? value.settings

            : {};

    const submissionEnabled =
        supportConfig.enabled === true

        && supportConfig.contactEnabled === true

        && supportConfig.contactSubmissionEnabled
        === true

        && value.submissionEnabled === true

        && settings.submissionEnabled === true

        && privacyPolicy !== null

        && categories.length > 0;

    return {
        title:
            requireText(
                value.title,

                200,
            ),

        description:
            optionalText(
                value.description,

                2000,
            ),

        submitLabel:
            requireText(
                value.submitLabel,

                100,
            ),

        submittingLabel:
            requireText(
                value.submittingLabel,

                100,
            ),

        requirePrivacyConsent:
            true,

        privacyPath:
            '/privacy-policy',

        privacyPolicyVersion,

        privacyPolicyAvailable:
            privacyPolicy !== null,

        privacyPolicy,

        categories,

        fields,

        settings: {
            showCharacterCount:
                optionalBoolean(
                    settings.showCharacterCount,

                    true,
                ),

            submissionEnabled,

            attachmentsEnabled:
                false,

            previewOnly:
                false,
        },

        submissionEnabled,

        ...getSupportControllerPublicationFlags(),
    };
}


/* =========================================================
   50. SUPPORT CHANNEL DTO
========================================================= */

export function serializeSupportControllerChannel(
    value,
) {
    assertPublicSupportResponse(value);

    const id =
        requireIdentifier(value.id);

    const type =
        requireText(
            value.type,

            40,
        );

    const normalizedType =
        type.toLowerCase();

    const deferredChannelTypes =
        new Set([
            'live-chat',

            'livechat',

            'chat',

            'ticket',

            'tickets',

            'support-ticket',

            'attachment',

            'attachments',
        ]);

    if (
        deferredChannelTypes.has(
            normalizedType,
        )
    ) {
        throw createInvalidResponseError(
            'An unavailable Support channel was returned.',
        );
    }

    return {
        id,

        type,

        title:
            requireText(
                value.title,

                150,
            ),

        description:
            optionalText(
                value.description,

                1000,
            ),

        icon:
            optionalText(
                value.icon,

                50,

                'help',
            ),

        action:
            serializeSupportControllerAction(
                value.action,
            ),

        enabled:
            true,

        visible:
            true,

        sortOrder:
            optionalInteger(
                value.sortOrder,
            ),
    };
}


/* =========================================================
   51. CONTACT SUBMISSION ACKNOWLEDGEMENT

   Deliberately does not use publication
   flags because a submission acknowledgement
   is not published website content.

   No database IDs or personal information.
========================================================= */

export function serializeSupportControllerSubmission(
    value,
) {
    if (
        !isPlainObject(value)

        || value.accepted !== true

        || value.isMock === true

        || value.isPreview === true
    ) {
        throw new SupportControllerError(
            'The contact submission response is invalid.',

            ERROR_CODES
                .INVALID_SUBMISSION_RESPONSE,
        );
    }

    return {
        accepted:
            true,

        message:
            'Your enquiry has been received.',

        isMock:
            false,

        isPreview:
            false,
    };
}


/* =========================================================
   52. SUPPORT CONFIGURATION RESPONSE
========================================================= */

function serializeConfigurationResponse(value) {
    assertPublicSupportResponse(
        value,

        {
            requirePublication: true,
        },
    );

    return {
        configuration:
            serializeSupportControllerConfiguration(
                value.configuration

                ?? value,
            ),

        ...getSupportControllerPublicationFlags(),
    };
}


/* =========================================================
   53. CATEGORY COLLECTION RESPONSE
========================================================= */

function serializeCategoriesResponse(value) {
    assertPublicSupportResponse(
        value,

        {
            requirePublication: true,
        },
    );

    const categories =
        serializeUniqueCollection(
            extractCollection(
                value,

                [
                    'categories',

                    'items',
                ],
            ),

            serializeSupportControllerCategory,
        );

    return {
        categories,

        ...getSupportControllerPublicationFlags(),
    };
}


/* =========================================================
   54. INDIVIDUAL CATEGORY RESPONSE
========================================================= */

function serializeCategoryResponse(value) {
    assertPublicSupportResponse(
        value,

        {
            requirePublication: true,
        },
    );

    const category =
        serializeSupportControllerCategory(
            value.category

            ?? value,
        );

    return {
        category,

        ...getSupportControllerPublicationFlags(),
    };
}


/* =========================================================
   55. INDIVIDUAL ARTICLE RESPONSE
========================================================= */

function serializeArticleResponse(value) {
    assertPublicSupportResponse(
        value,

        {
            requirePublication: true,
        },
    );

    const article =
        serializeSupportControllerArticle(
            value.article

            ?? value,
        );

    return {
        article,

        ...getSupportControllerPublicationFlags(),
    };
}


/* =========================================================
   56. ARTICLE PAGE RESPONSE
========================================================= */

function serializeArticlePageResponse(
    value,

    {
        search = false,
    } = {},
) {
    assertPublicSupportResponse(
        value,

        {
            requirePublication: true,
        },
    );

    const articles =
        serializeUniqueCollection(
            extractCollection(
                value,

                [
                    'articles',

                    'items',

                    'results',
                ],

                LIMITS.MAX_PAGE_SIZE,
            ),

            serializeSupportControllerArticle,
        );

    const pagination =
        serializeSupportControllerPagination(
            value.pagination,

            articles.length,
        );

    const filters =
        serializeSupportControllerFilters(
            value.filters,

            pagination,
        );

    const query =
        optionalText(
            value.query

            ?? filters.search,

            500,
        );

    if (
        search

        && !query.trim()
    ) {
        throw createInvalidResponseError();
    }

    if (filters.categoryId) {
        for (const article of articles) {
            if (
                article.categoryId
                !== filters.categoryId
            ) {
                throw createInvalidCollectionError();
            }
        }
    }

    if (filters.featured) {
        for (const article of articles) {
            if (article.featured !== true) {
                throw createInvalidCollectionError();
            }
        }
    }

    if (filters.popular) {
        for (const article of articles) {
            if (article.popular !== true) {
                throw createInvalidCollectionError();
            }
        }
    }

    return {
        articles,

        pagination,

        filters,

        query,

        ...getSupportControllerPublicationFlags(),
    };
}


/* =========================================================
   57. FEATURED ARTICLE RESPONSE
========================================================= */

function serializeFeaturedArticlesResponse(value) {
    assertPublicSupportResponse(
        value,

        {
            requirePublication: true,
        },
    );

    const articles =
        serializeUniqueCollection(
            extractCollection(
                value,

                [
                    'articles',

                    'items',
                ],

                LIMITS.MAX_FEATURED_ARTICLES,
            ),

            serializeSupportControllerArticle,
        );

    for (const article of articles) {
        if (article.featured !== true) {
            throw createInvalidCollectionError();
        }
    }

    return {
        articles,

        ...getSupportControllerPublicationFlags(),
    };
}


/* =========================================================
   58. RELATED ARTICLE RESPONSE
========================================================= */

function serializeRelatedArticlesResponse(value) {
    assertPublicSupportResponse(
        value,

        {
            requirePublication: true,
        },
    );

    const articles =
        serializeUniqueCollection(
            extractCollection(
                value,

                [
                    'articles',

                    'items',
                ],

                LIMITS.MAX_RELATED_ARTICLES,
            ),

            serializeSupportControllerArticle,
        );

    return {
        articles,

        ...getSupportControllerPublicationFlags(),
    };
}


/* =========================================================
   59. FAQ QUESTION PAGE RESPONSE
========================================================= */

function serializeFAQPageResponse(value) {
    assertPublicSupportResponse(
        value,

        {
            requirePublication: true,
        },
    );

    const questions =
        serializeUniqueCollection(
            extractCollection(
                value,

                [
                    'questions',

                    'items',

                    'articles',
                ],

                LIMITS.MAX_PAGE_SIZE,
            ),

            serializeSupportControllerFAQQuestion,
        );

    const pagination =
        serializeSupportControllerPagination(
            value.pagination,

            questions.length,
        );

    const filters =
        serializeSupportControllerFilters(
            value.filters,

            pagination,
        );

    if (filters.categoryId) {
        for (const question of questions) {
            if (
                question.categoryId
                !== filters.categoryId
            ) {
                throw createInvalidCollectionError();
            }
        }
    }

    if (
        (
            filters.featured

            || filters.popular
        )

        && questions.length > 0
    ) {
        throw createInvalidCollectionError();
    }

    return {
        questions,

        pagination,

        filters,

        query:
            optionalText(
                value.query

                ?? filters.search,

                500,
            ),

        ...getSupportControllerPublicationFlags(),
    };
}


/* =========================================================
   60. CONTACT CONFIGURATION RESPONSE
========================================================= */

function serializeContactConfigurationResponse(
    value,
) {
    assertPublicSupportResponse(
        value,

        {
            requirePublication: true,
        },
    );

    const configuration =
        serializeSupportControllerContactConfiguration(
            value.configuration

            ?? value.form

            ?? value,
        );

    return {
        configuration,

        ...getSupportControllerPublicationFlags(),
    };
}


/* =========================================================
   61. CONTACT CATEGORY COLLECTION RESPONSE
========================================================= */

function serializeContactCategoriesResponse(value) {
    assertPublicSupportResponse(
        value,

        {
            requirePublication: true,
        },
    );

    const categories =
        serializeUniqueCollection(
            extractCollection(
                value,

                [
                    'categories',

                    'items',
                ],

                LIMITS.MAX_CONTACT_CATEGORIES,
            ),

            serializeSupportControllerContactCategory,
        );

    const values =
        new Set();

    for (const category of categories) {
        if (values.has(category.value)) {
            throw createInvalidCollectionError();
        }

        values.add(category.value);
    }

    return {
        categories,

        ...getSupportControllerPublicationFlags(),
    };
}


/* =========================================================
   62. SUPPORT CHANNEL COLLECTION RESPONSE
========================================================= */

function serializeChannelsResponse(value) {
    assertPublicSupportResponse(
        value,

        {
            requirePublication: true,
        },
    );

    const channels =
        serializeUniqueCollection(
            extractCollection(
                value,

                [
                    'channels',

                    'items',
                ],

                LIMITS.MAX_SUPPORT_CHANNELS,
            ),

            serializeSupportControllerChannel,
        );

    return {
        channels,

        ...getSupportControllerPublicationFlags(),
    };
}


/* =========================================================
   63. RESPONSE SERIALIZER REGISTRY
========================================================= */

const RESPONSE_SERIALIZERS =
    Object.freeze({
        configuration:
            serializeConfigurationResponse,

        categories:
            serializeCategoriesResponse,

        category:
            serializeCategoryResponse,

        articles:
            serializeArticlePageResponse,

        articlePage:
            serializeArticlePageResponse,

        article:
            serializeArticleResponse,

        searchPage:
            (value) =>
                serializeArticlePageResponse(
                    value,

                    {
                        search: true,
                    },
                ),

        featuredArticles:
            serializeFeaturedArticlesResponse,

        relatedArticles:
            serializeRelatedArticlesResponse,

        faqPage:
            serializeFAQPageResponse,

        contactConfiguration:
            serializeContactConfigurationResponse,

        contactCategories:
            serializeContactCategoriesResponse,

        channels:
            serializeChannelsResponse,

        contactSubmission:
            serializeSupportControllerSubmission,
    });


/* =========================================================
   64. RESPONSE SERIALIZER RESOLUTION
========================================================= */

function getResponseSerializer(operation) {
    const definition =
        getSupportControllerDefinition(
            operation,
        );

    const serializer =
        RESPONSE_SERIALIZERS[
            definition.responseType
        ];

    if (typeof serializer !== 'function') {
        throw createIntegrationUnavailableError();
    }

    return serializer;
}


/* =========================================================
   65. OPERATION RESPONSE SERIALIZATION

   First validate the service response
   as bounded JSON.

   Then apply the operation-specific
   public DTO allowlist.

   Finally validate the resulting DTO.
========================================================= */

export function serializeSupportControllerResponse(
    operation,

    value,
) {
    const safeInput =
        serializeSafeSupportJson(
            value,
        );

    const serializer =
        getResponseSerializer(
            operation,
        );

    const response =
        serializer(safeInput);

    return serializeSafeSupportJson(
        response,
    );
}


/* =========================================================
   66. REQUEST / RESPONSE CONSISTENCY

   Use only the trusted validation envelope.

   Never inspect raw req.params or req.query.
========================================================= */

function assertSupportResponseMatchesRequest(
    operation,

    response,

    validatedRequest,
) {
    const params =
        validatedRequest.params

        ?? {};

    const query =
        validatedRequest.query

        ?? {};

    if (
        !isPlainObject(params)

        || !isPlainObject(query)
    ) {
        throw createValidationUnavailableError();
    }

    if (
        operation === OPERATIONS.CATEGORY
    ) {
        const identifier =
            params.id

            ?? params.categoryId;

        if (
            identifier !== undefined

            && response.category.id
            !== String(identifier)

            && response.category.slug
            !== String(identifier)
        ) {
            throw createInvalidResponseError();
        }
    }

    if (
        operation === OPERATIONS.ARTICLE
    ) {
        const identifier =
            params.id

            ?? params.articleId;

        if (
            identifier !== undefined

            && response.article.id
            !== String(identifier)

            && response.article.slug
            !== String(identifier)
        ) {
            throw createInvalidResponseError();
        }
    }

    if (
        operation === OPERATIONS.FEATURED_ARTICLES

        || operation === OPERATIONS.RELATED_ARTICLES
    ) {
        if (
            query.limit !== undefined

            && response.articles.length
            > Number(query.limit)
        ) {
            throw createInvalidCollectionError();
        }
    }

    if (
        operation === OPERATIONS.RELATED_ARTICLES
    ) {
        const identifier =
            params.id

            ?? params.articleId;

        if (identifier !== undefined) {
            const normalized =
                String(identifier);

            for (
                const article
                of response.articles
            ) {
                if (
                    article.id === normalized

                    || article.slug === normalized
                ) {
                    throw createInvalidCollectionError();
                }
            }
        }
    }

    if (
        operation === OPERATIONS.ARTICLES

        || operation === OPERATIONS.SEARCH

        || operation === OPERATIONS.FAQ_QUESTIONS
    ) {
        if (
            query.page !== undefined

            && response.pagination.page
            !== Number(query.page)
        ) {
            throw createInvalidPaginationError();
        }

        if (
            query.pageSize !== undefined

            && response.pagination.pageSize
            !== Number(query.pageSize)
        ) {
            throw createInvalidPaginationError();
        }
    }

    return true;
}


/* =========================================================
   67. STANDARD SUCCESS RESPONSE

   Preserve the existing API envelope.

   sendOk remains responsible for:
   - success
   - data
   - requestId
========================================================= */

function sendSupportControllerResponse(
    res,

    response,

    statusCode,
) {
    res.status(statusCode);

    return sendOk(
        res,

        response,
    );
}


/* =========================================================
   68. CENTRAL CONTROLLER EXECUTION

   Execution order:

   1. Response headers
   2. Operation resolution
   3. Feature guard
   4. Trusted request verification
   5. Service adapter resolution
   6. Service execution
   7. Safe DTO serialization
   8. Request/response consistency
   9. Standard API response
========================================================= */

export async function executeSupportController(
    operation,

    req,

    res,

    next,
) {
    try {
        setSupportResponseHeaders(res);

        const definition =
            getSupportControllerDefinition(
                operation,
            );

        assertSupportOperationEnabled(
            operation,
        );

        const validatedRequest =
            assertValidatedSupportControllerRequest(
                req,

                operation,
            );

        const adapter =
            getSupportControllerServiceAdapter(
                operation,
            );

        const result =
            await adapter(req);

        const response =
            serializeSupportControllerResponse(
                operation,

                result,
            );

        assertSupportResponseMatchesRequest(
            operation,

            response,

            validatedRequest,
        );

        return sendSupportControllerResponse(
            res,

            response,

            definition.statusCode,
        );
    } catch (error) {
        /*
         * Preserve the original error.
         *
         * The existing centralized error
         * handler determines the public
         * error response.
         *
         * Do not expose raw SQL errors,
         * request bodies or stack traces.
         */

        return next(error);
    }
}


/* =========================================================
   69. GET SUPPORT CONFIGURATION CONTROLLER

   GET /support/config
========================================================= */

export async function getSupportConfigurationController(
    req,

    res,

    next,
) {
    return executeSupportController(
        OPERATIONS.CONFIGURATION,

        req,

        res,

        next,
    );
}


/* =========================================================
   70. GET SUPPORT CATEGORIES CONTROLLER

   GET /support/categories
========================================================= */

export async function getSupportCategoriesController(
    req,

    res,

    next,
) {
    return executeSupportController(
        OPERATIONS.CATEGORIES,

        req,

        res,

        next,
    );
}


/* =========================================================
   71. GET SUPPORT CATEGORY CONTROLLER

   GET /support/categories/:id
========================================================= */

export async function getSupportCategoryController(
    req,

    res,

    next,
) {
    return executeSupportController(
        OPERATIONS.CATEGORY,

        req,

        res,

        next,
    );
}


/* =========================================================
   72. GET SUPPORT ARTICLES CONTROLLER

   GET /support/articles
========================================================= */

export async function getSupportArticlesController(
    req,

    res,

    next,
) {
    return executeSupportController(
        OPERATIONS.ARTICLES,

        req,

        res,

        next,
    );
}


/* =========================================================
   73. GET SUPPORT ARTICLE CONTROLLER

   GET /support/articles/:id
========================================================= */

export async function getSupportArticleController(
    req,

    res,

    next,
) {
    return executeSupportController(
        OPERATIONS.ARTICLE,

        req,

        res,

        next,
    );
}


/* =========================================================
   74. SEARCH SUPPORT ARTICLES CONTROLLER

   GET /support/search
========================================================= */

export async function searchSupportArticlesController(
    req,

    res,

    next,
) {
    return executeSupportController(
        OPERATIONS.SEARCH,

        req,

        res,

        next,
    );
}


/* =========================================================
   75. GET FEATURED ARTICLES CONTROLLER

   GET /support/articles/featured
========================================================= */

export async function getFeaturedSupportArticlesController(
    req,

    res,

    next,
) {
    return executeSupportController(
        OPERATIONS.FEATURED_ARTICLES,

        req,

        res,

        next,
    );
}


/* =========================================================
   76. GET RELATED ARTICLES CONTROLLER

   GET /support/articles/:id/related
========================================================= */

export async function getRelatedSupportArticlesController(
    req,

    res,

    next,
) {
    return executeSupportController(
        OPERATIONS.RELATED_ARTICLES,

        req,

        res,

        next,
    );
}


/* =========================================================
   77. GET FAQ CATEGORIES CONTROLLER

   GET /support/faq/categories
========================================================= */

export async function getFAQCategoriesController(
    req,

    res,

    next,
) {
    return executeSupportController(
        OPERATIONS.FAQ_CATEGORIES,

        req,

        res,

        next,
    );
}


/* =========================================================
   78. GET FAQ QUESTIONS CONTROLLER

   GET /support/faq/questions
========================================================= */

export async function getFAQQuestionsController(
    req,

    res,

    next,
) {
    return executeSupportController(
        OPERATIONS.FAQ_QUESTIONS,

        req,

        res,

        next,
    );
}


/* =========================================================
   79. GET CONTACT CONFIGURATION CONTROLLER

   GET /support/contact/config
========================================================= */

export async function getContactConfigurationController(
    req,

    res,

    next,
) {
    return executeSupportController(
        OPERATIONS.CONTACT_CONFIGURATION,

        req,

        res,

        next,
    );
}


/* =========================================================
   80. GET CONTACT CATEGORIES CONTROLLER

   GET /support/contact/categories
========================================================= */

export async function getContactCategoriesController(
    req,

    res,

    next,
) {
    return executeSupportController(
        OPERATIONS.CONTACT_CATEGORIES,

        req,

        res,

        next,
    );
}


/* =========================================================
   81. GET SUPPORT CHANNELS CONTROLLER

   GET /support/channels
========================================================= */

export async function getSupportChannelsController(
    req,

    res,

    next,
) {
    return executeSupportController(
        OPERATIONS.CHANNELS,

        req,

        res,

        next,
    );
}


/* =========================================================
   82. SUBMIT CONTACT MESSAGE CONTROLLER

   POST /support/contact/messages

   Required route middleware:
   - Contact submission feature guard
   - Contact rate limiter
   - Strict optional authentication
   - Trusted contact submission validation

   Global CSRF protection remains
   the responsibility of app.js.
========================================================= */

export async function submitContactMessageController(
    req,

    res,

    next,
) {
    return executeSupportController(
        OPERATIONS.CONTACT_SUBMISSION,

        req,

        res,

        next,
    );
}


/* =========================================================
   83. CONTACT CONTROLLER ALIAS
========================================================= */

export const createContactMessageController =
    submitContactMessageController;


/* =========================================================
   84. CONTROLLER HANDLER REGISTRY
========================================================= */

export const SUPPORT_CONTROLLER_HANDLERS =
    Object.freeze({
        [OPERATIONS.CONFIGURATION]:
            getSupportConfigurationController,

        [OPERATIONS.CATEGORIES]:
            getSupportCategoriesController,

        [OPERATIONS.CATEGORY]:
            getSupportCategoryController,

        [OPERATIONS.ARTICLES]:
            getSupportArticlesController,

        [OPERATIONS.ARTICLE]:
            getSupportArticleController,

        [OPERATIONS.SEARCH]:
            searchSupportArticlesController,

        [OPERATIONS.FEATURED_ARTICLES]:
            getFeaturedSupportArticlesController,

        [OPERATIONS.RELATED_ARTICLES]:
            getRelatedSupportArticlesController,

        [OPERATIONS.FAQ_CATEGORIES]:
            getFAQCategoriesController,

        [OPERATIONS.FAQ_QUESTIONS]:
            getFAQQuestionsController,

        [OPERATIONS.CONTACT_CONFIGURATION]:
            getContactConfigurationController,

        [OPERATIONS.CONTACT_CATEGORIES]:
            getContactCategoriesController,

        [OPERATIONS.CHANNELS]:
            getSupportChannelsController,

        [OPERATIONS.CONTACT_SUBMISSION]:
            submitContactMessageController,
    });


/* =========================================================
   85. CONTROLLER HANDLER RESOLUTION
========================================================= */

export function getSupportControllerHandler(
    operation,
) {
    getSupportControllerDefinition(
        operation,
    );

    const handler =
        SUPPORT_CONTROLLER_HANDLERS[
            operation
        ];

    if (typeof handler !== 'function') {
        throw createIntegrationUnavailableError();
    }

    return handler;
}


/* =========================================================
   86. FEATURE AVAILABILITY INSPECTION

   Used by internal compatibility checks.
   Does not execute service operations.
========================================================= */

function isControllerFeatureEnabled(feature) {
    if (supportConfig.enabled !== true) {
        return false;
    }

    switch (feature) {
        case FEATURES.SUPPORT:
            return true;

        case FEATURES.KNOWLEDGE_BASE:
            return (
                supportConfig.knowledgeBaseEnabled
                === true
            );

        case FEATURES.FAQ:
            return (
                supportConfig.faqEnabled
                === true
            );

        case FEATURES.CONTACT:
            return (
                supportConfig.contactEnabled
                === true
            );

        case FEATURES.CONTACT_SUBMISSION:
            return (
                supportConfig.contactEnabled
                === true

                && supportConfig.contactSubmissionEnabled
                === true
            );

        default:
            return false;
    }
}


/* =========================================================
   87. VALIDATION COMPATIBILITY INSPECTION
========================================================= */

function inspectValidationCompatibility() {
    const operations =
        supportValidation
            .SUPPORT_VALIDATION_OPERATIONS;

    const trustedRequestAvailable =
        typeof supportValidation
            .requireValidatedSupportRequest
        === 'function';

    const operationsAvailable =
        isPlainObject(operations);

    return {
        compatible:
            trustedRequestAvailable

            && operationsAvailable,

        trustedRequestAvailable,

        operationsAvailable,

        operationValues:
            operationsAvailable

                ? Object.values(operations)

                : [],
    };
}


/* =========================================================
   88. OPERATION COMPATIBILITY INSPECTION
========================================================= */

function inspectOperationCompatibility(
    operation,

    validation,
) {
    const definition =
        getSupportControllerDefinition(
            operation,
        );

    const service =
        SERVICE_REGISTRY[
            definition.service
        ];

    const validationAvailable =
        validation.operationValues.includes(
            definition.validationOperation,
        );

    const serviceAvailable =
        Boolean(service)

        && typeof service[
            definition.adapter
        ] === 'function';

    const serializerAvailable =
        typeof RESPONSE_SERIALIZERS[
            definition.responseType
        ] === 'function';

    const controllerAvailable =
        typeof SUPPORT_CONTROLLER_HANDLERS[
            operation
        ] === 'function';

    return {
        operation,

        feature:
            definition.feature,

        enabled:
            isControllerFeatureEnabled(
                definition.feature,
            ),

        validationOperation:
            definition.validationOperation,

        validationAvailable,

        service:
            definition.service,

        adapter:
            definition.adapter,

        serviceAvailable,

        serializerAvailable,

        controllerAvailable,

        compatible:
            validation.compatible

            && validationAvailable

            && serviceAvailable

            && serializerAvailable

            && controllerAvailable,
    };
}


/* =========================================================
   89. SUPPORT CONTROLLER INTEGRATION STATUS

   Static export inspection only.

   Does not query the database.
   Does not execute request adapters.
   Does not run runtime tests.
========================================================= */

export function getSupportControllerIntegrationStatus() {
    const validation =
        inspectValidationCompatibility();

    const operations =
        Object.values(OPERATIONS).map(
            (operation) =>
                inspectOperationCompatibility(
                    operation,

                    validation,
                ),
        );

    const missing =
        operations.filter(
            (operation) =>
                operation.compatible !== true,
        );

    const missingEnabled =
        missing.filter(
            (operation) =>
                operation.enabled === true,
        );

    return {
        compatible:
            validation.compatible

            && missing.length === 0,

        enabledOperationsCompatible:
            supportConfig.enabled !== true

            || (
                validation.compatible

                && missingEnabled.length === 0
            ),

        totalOperations:
            operations.length,

        publicReadOperations:
            13,

        submissionOperations:
            1,

        validation,

        operations,

        missing,

        missingEnabled,

        runtimeVerified:
            false,
    };
}


/* =========================================================
   90. CONTROLLER COMPATIBILITY ASSERTION

   Routes may request verification of all
   operations or only enabled operations.

   Disabled submission functionality
   should not prevent public GET routes
   from operating.
========================================================= */

export function assertSupportControllerCompatibility(
    {
        enabledOnly = true,
    } = {},
) {
    const status =
        getSupportControllerIntegrationStatus();

    const compatible =
        enabledOnly

            ? status.enabledOperationsCompatible

            : status.compatible;

    if (!compatible) {
        throw createIntegrationUnavailableError();
    }

    return true;
}


/* =========================================================
   91. CONTROLLER CONFIGURATION DIAGNOSTICS

   Internal use only.

   Do not expose through a public
   Support diagnostics endpoint.
========================================================= */

export function getSupportControllerConfiguration() {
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
                isControllerFeatureEnabled(
                    FEATURES.CONTACT_SUBMISSION,
                ),

            tickets:
                false,

            attachments:
                false,

            liveChat:
                false,
        },

        endpoints: {
            publicRead:
                13,

            contactSubmission:
                1,

            total:
                14,
        },

        response: {
            standardApiEnvelope:
                true,

            publicationEnforcement:
                true,

            explicitDTOs:
                true,

            boundedJsonSerialization:
                true,

            privatePropertyProtection:
                true,

            cacheControl:
                'private, no-store, no-cache, must-revalidate, max-age=0',
        },

        security: {
            trustedRequestValidation:
                true,

            endpointFeatureGuards:
                true,

            centralizedErrorHandling:
                true,

            contactSubmissionAuthentication:
                'strict-optional',

            contactSubmissionRateLimitRequired:
                true,

            globalCsrfProtectionRequired:
                true,

            publicTicketEndpoints:
                false,

            publicAttachmentEndpoints:
                false,
        },

        limits:
            SUPPORT_CONTROLLER_LIMITS,

        integration:
            getSupportControllerIntegrationStatus(),

        runtimeVerified:
            false,
    };
}


/* =========================================================
   92. DEFAULT CONTROLLER EXPORT
========================================================= */

const supportController =
    Object.freeze({
        SUPPORT_CONTROLLER_LIMITS,

        SUPPORT_CONTROLLER_OPERATIONS,

        SUPPORT_CONTROLLER_FEATURES,

        SUPPORT_CONTROLLER_ERROR_CODES,

        SUPPORT_CONTROLLER_DEFINITIONS,

        SUPPORT_CONTROLLER_HANDLERS,

        SupportControllerError,

        getSupportControllerDefinition,

        assertSupportControllerEnabled,

        assertSupportControllerFeature,

        assertSupportOperationEnabled,

        setSupportResponseHeaders,

        supportResponseHeaders,

        resolveSupportValidationOperation,

        assertValidatedSupportControllerRequest,

        getSupportControllerServiceAdapter,

        getSupportControllerPublicationFlags,

        assertPublicSupportResponse,

        serializeSafeSupportJson,

        serializeSupportControllerAction,

        serializeSupportControllerCategory,

        serializeSupportControllerArticle,

        serializeSupportControllerFAQQuestion,

        serializeSupportControllerPagination,

        serializeSupportControllerFilters,

        serializeSupportControllerConfiguration,

        serializeSupportControllerContactCategory,

        serializeSupportControllerContactConfiguration,

        serializeSupportControllerChannel,

        serializeSupportControllerSubmission,

        serializeSupportControllerResponse,

        executeSupportController,

        getSupportConfigurationController,

        getSupportCategoriesController,

        getSupportCategoryController,

        getSupportArticlesController,

        getSupportArticleController,

        searchSupportArticlesController,

        getFeaturedSupportArticlesController,

        getRelatedSupportArticlesController,

        getFAQCategoriesController,

        getFAQQuestionsController,

        getContactConfigurationController,

        getContactCategoriesController,

        getSupportChannelsController,

        submitContactMessageController,

        createContactMessageController,

        getSupportControllerHandler,

        getSupportControllerIntegrationStatus,

        assertSupportControllerCompatibility,

        getSupportControllerConfiguration,
    });


export default supportController;
