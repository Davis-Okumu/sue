import {
    Router,
} from 'express';

import {
    supportConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    strictOptionalAuth,
} from '../../middleware/optional-auth.js';

import {
    contactRateLimiter,
} from '../../middleware/rate-limit.js';

import * as supportValidation
    from './support.validation.js';

import {
    SUPPORT_CONTROLLER_OPERATIONS,

    SUPPORT_CONTROLLER_FEATURES,

    getSupportControllerDefinition,

    getSupportControllerHandler,

    assertSupportControllerEnabled,

    assertSupportOperationEnabled,

    assertValidatedSupportControllerRequest,

    resolveSupportValidationOperation,

    assertSupportControllerCompatibility,

    getSupportControllerIntegrationStatus,

    supportResponseHeaders,
} from './support.controller.js';


/* =========================================================
   SUE — SUPPORT ROUTES

   Mount path:
   /api/v1/support

   Public operations:
   - Support configuration
   - Knowledge base categories
   - Knowledge base articles
   - Article search
   - Featured articles
   - Related articles
   - FAQ categories
   - FAQ questions
   - Contact configuration
   - Contact categories
   - Support channels

   Conditional operations:
   - Contact message submission

   Deferred operations:
   - Customer tickets
   - Ticket replies
   - Attachments
   - Live chat
========================================================= */


/* =========================================================
   1. MODULE MOUNT PATHS
========================================================= */

export const SUPPORT_MOUNT_PATHS =
    Object.freeze({
        SUPPORT:
            '/support',
    });


/* =========================================================
   2. ROUTE OPERATIONS
========================================================= */

export const SUPPORT_ROUTE_OPERATIONS =
    SUPPORT_CONTROLLER_OPERATIONS;


/* =========================================================
   3. ROUTE FEATURES
========================================================= */

export const SUPPORT_ROUTE_FEATURES =
    SUPPORT_CONTROLLER_FEATURES;


/* =========================================================
   4. ROUTE ERROR CODES
========================================================= */

export const SUPPORT_ROUTE_ERROR_CODES =
    Object.freeze({
        INVALID_OPERATION:
            'INVALID_SUPPORT_ROUTE_OPERATION',

        INVALID_ROUTE_DEFINITION:
            'INVALID_SUPPORT_ROUTE_DEFINITION',

        DUPLICATE_ROUTE:
            'DUPLICATE_SUPPORT_ROUTE',

        INVALID_ROUTE_ORDER:
            'INVALID_SUPPORT_ROUTE_ORDER',

        INVALID_VALIDATION_CONFIGURATION:
            'INVALID_SUPPORT_VALIDATION_CONFIGURATION',

        VALIDATION_UNAVAILABLE:
            'SUPPORT_VALIDATION_UNAVAILABLE',

        CONTROLLER_UNAVAILABLE:
            'SUPPORT_CONTROLLER_UNAVAILABLE',

        MIDDLEWARE_UNAVAILABLE:
            'SUPPORT_MIDDLEWARE_UNAVAILABLE',

        INTEGRATION_UNAVAILABLE:
            'SUPPORT_ROUTE_INTEGRATION_UNAVAILABLE',

        METHOD_NOT_ALLOWED:
            'METHOD_NOT_ALLOWED',
    });


/* =========================================================
   5. HTTP METHODS
========================================================= */

export const SUPPORT_HTTP_METHODS =
    Object.freeze({
        GET:
            'GET',

        HEAD:
            'HEAD',

        POST:
            'POST',

        OPTIONS:
            'OPTIONS',
    });


/* =========================================================
   6. AUTHENTICATION MODES
========================================================= */

export const SUPPORT_AUTHENTICATION_MODES =
    Object.freeze({
        PUBLIC:
            'public',

        STRICT_OPTIONAL:
            'strict-optional',
    });


/* =========================================================
   7. RATE LIMIT MODES
========================================================= */

export const SUPPORT_RATE_LIMIT_MODES =
    Object.freeze({
        GENERAL:
            'general',

        CONTACT:
            'contact',
    });


/* =========================================================
   8. INTERNAL CONSTANTS
========================================================= */

const OPERATIONS =
    SUPPORT_ROUTE_OPERATIONS;

const FEATURES =
    SUPPORT_ROUTE_FEATURES;

const METHODS =
    SUPPORT_HTTP_METHODS;

const AUTHENTICATION =
    SUPPORT_AUTHENTICATION_MODES;

const RATE_LIMITS =
    SUPPORT_RATE_LIMIT_MODES;

const ERROR_CODES =
    SUPPORT_ROUTE_ERROR_CODES;

const MOUNT_PATH =
    SUPPORT_MOUNT_PATHS.SUPPORT;


/* =========================================================
   9. ROUTE ERROR CLASS
========================================================= */

export class SupportRouteError
    extends ApiError {
    constructor(
        statusCode,

        message,

        code =
        ERROR_CODES.INTEGRATION_UNAVAILABLE,
    ) {
        super(
            statusCode,

            message,

            {
                code,

                isOperational:
                    statusCode < 500
                    || statusCode === 503,

                expose:
                    statusCode < 500
                    || statusCode === 503,
            },
        );

        this.name =
            'SupportRouteError';
    }
}


/* =========================================================
   10. ERROR FACTORIES
========================================================= */

function createInvalidOperationError() {
    return new SupportRouteError(
        500,

        'The Support route operation is invalid.',

        ERROR_CODES.INVALID_OPERATION,
    );
}


function createInvalidRouteDefinitionError() {
    return new SupportRouteError(
        500,

        'The Support route definition is invalid.',

        ERROR_CODES.INVALID_ROUTE_DEFINITION,
    );
}


function createDuplicateRouteError() {
    return new SupportRouteError(
        500,

        'A duplicate Support route was detected.',

        ERROR_CODES.DUPLICATE_ROUTE,
    );
}


function createInvalidRouteOrderError() {
    return new SupportRouteError(
        500,

        'The Support route registration order is invalid.',

        ERROR_CODES.INVALID_ROUTE_ORDER,
    );
}


function createValidationUnavailableError() {
    return new SupportRouteError(
        503,

        'Support request validation is unavailable.',

        ERROR_CODES.VALIDATION_UNAVAILABLE,
    );
}


function createControllerUnavailableError() {
    return new SupportRouteError(
        503,

        'The requested Support controller is unavailable.',

        ERROR_CODES.CONTROLLER_UNAVAILABLE,
    );
}


function createMiddlewareUnavailableError() {
    return new SupportRouteError(
        503,

        'Required Support middleware is unavailable.',

        ERROR_CODES.MIDDLEWARE_UNAVAILABLE,
    );
}


function createIntegrationUnavailableError() {
    return new SupportRouteError(
        503,

        'The Support route integration is incomplete.',

        ERROR_CODES.INTEGRATION_UNAVAILABLE,
    );
}


/* =========================================================
   11. OBJECT HELPERS
========================================================= */

function hasOwn(object, property) {
    return Object.prototype.hasOwnProperty.call(
        object,

        property,
    );
}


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


/* =========================================================
   12. ROUTE DEFINITION FACTORY
========================================================= */

function defineSupportRoute({
    operation,

    path,

    method = METHODS.GET,

    validatorExport,

    authentication =
    AUTHENTICATION.PUBLIC,

    rateLimit =
    RATE_LIMITS.GENERAL,

    csrfRequired = false,
}) {
    return Object.freeze({
        operation,

        path,

        method,

        validatorExport,

        authentication,

        rateLimit,

        csrfRequired,

        mountPath:
            MOUNT_PATH,

        readOnly:
            method === METHODS.GET,

        publicationRequired:
            method === METHODS.GET,
    });
}


/* =========================================================
   13. SUPPORT ROUTE DEFINITIONS

   IMPORTANT:

   Static article paths must appear before
   dynamic article identifier paths.

   /articles/featured

   must precede:

   /articles/:id

   Each route receives its own method
   fallback immediately after registration.
========================================================= */

export const SUPPORT_ROUTE_DEFINITIONS =
    Object.freeze([

        /* ---------------------------------------------
           SUPPORT CONFIGURATION
        --------------------------------------------- */

        defineSupportRoute({
            operation:
                OPERATIONS.CONFIGURATION,

            path:
                '/config',

            validatorExport:
                'validateSupportConfiguration',
        }),


        /* ---------------------------------------------
           KNOWLEDGE BASE CATEGORIES
        --------------------------------------------- */

        defineSupportRoute({
            operation:
                OPERATIONS.CATEGORIES,

            path:
                '/categories',

            validatorExport:
                'validateSupportCategories',
        }),

        defineSupportRoute({
            operation:
                OPERATIONS.CATEGORY,

            path:
                '/categories/:id',

            validatorExport:
                'validateSupportCategory',
        }),


        /* ---------------------------------------------
           FEATURED ARTICLES

           Register before /articles/:id.
        --------------------------------------------- */

        defineSupportRoute({
            operation:
                OPERATIONS.FEATURED_ARTICLES,

            path:
                '/articles/featured',

            validatorExport:
                'validateFeaturedSupportArticles',
        }),


        /* ---------------------------------------------
           RELATED ARTICLES
        --------------------------------------------- */

        defineSupportRoute({
            operation:
                OPERATIONS.RELATED_ARTICLES,

            path:
                '/articles/:id/related',

            validatorExport:
                'validateRelatedSupportArticles',
        }),


        /* ---------------------------------------------
           ARTICLE COLLECTION
        --------------------------------------------- */

        defineSupportRoute({
            operation:
                OPERATIONS.ARTICLES,

            path:
                '/articles',

            validatorExport:
                'validateSupportArticles',
        }),


        /* ---------------------------------------------
           INDIVIDUAL ARTICLE
        --------------------------------------------- */

        defineSupportRoute({
            operation:
                OPERATIONS.ARTICLE,

            path:
                '/articles/:id',

            validatorExport:
                'validateSupportArticle',
        }),


        /* ---------------------------------------------
           KNOWLEDGE BASE SEARCH
        --------------------------------------------- */

        defineSupportRoute({
            operation:
                OPERATIONS.SEARCH,

            path:
                '/search',

            validatorExport:
                'validateSupportSearch',
        }),


        /* ---------------------------------------------
           FAQ CATEGORIES
        --------------------------------------------- */

        defineSupportRoute({
            operation:
                OPERATIONS.FAQ_CATEGORIES,

            path:
                '/faq/categories',

            validatorExport:
                'validateFAQCategories',
        }),


        /* ---------------------------------------------
           FAQ QUESTIONS
        --------------------------------------------- */

        defineSupportRoute({
            operation:
                OPERATIONS.FAQ_QUESTIONS,

            path:
                '/faq/questions',

            validatorExport:
                'validateFAQQuestions',
        }),


        /* ---------------------------------------------
           CONTACT CONFIGURATION
        --------------------------------------------- */

        defineSupportRoute({
            operation:
                OPERATIONS.CONTACT_CONFIGURATION,

            path:
                '/contact/config',

            validatorExport:
                'validateContactConfiguration',
        }),


        /* ---------------------------------------------
           CONTACT CATEGORIES
        --------------------------------------------- */

        defineSupportRoute({
            operation:
                OPERATIONS.CONTACT_CATEGORIES,

            path:
                '/contact/categories',

            validatorExport:
                'validateContactCategories',
        }),


        /* ---------------------------------------------
           SUPPORT CHANNELS
        --------------------------------------------- */

        defineSupportRoute({
            operation:
                OPERATIONS.CHANNELS,

            path:
                '/channels',

            validatorExport:
                'validateSupportChannels',
        }),


        /* ---------------------------------------------
           CONTACT MESSAGE SUBMISSION

           Disabled by default.

           Guests and authenticated customers
           are supported through strict optional
           authentication.

           Global CSRF protection must already
           have executed before this router.
        --------------------------------------------- */

        defineSupportRoute({
            operation:
                OPERATIONS.CONTACT_SUBMISSION,

            path:
                '/contact/messages',

            method:
                METHODS.POST,

            validatorExport:
                'validateContactSubmission',

            authentication:
                AUTHENTICATION.STRICT_OPTIONAL,

            rateLimit:
                RATE_LIMITS.CONTACT,

            csrfRequired:
                true,
        }),
    ]);


/* =========================================================
   14. ROUTE DEFINITION LOOKUP
========================================================= */

export function getSupportRouteDefinition(
    operation,
) {
    const definition =
        SUPPORT_ROUTE_DEFINITIONS.find(
            (entry) =>
                entry.operation === operation,
        );

    if (!definition) {
        throw createInvalidOperationError();
    }

    return definition;
}


/* =========================================================
   15. FEATURE AVAILABILITY

   Used for startup compatibility inspection.

   Actual requests are independently protected
   by assertSupportOperationEnabled().
========================================================= */

export function isSupportRouteFeatureEnabled(
    feature,
) {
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
   16. OPERATION AVAILABILITY
========================================================= */

export function isSupportRouteEnabled(
    operation,
) {
    const controllerDefinition =
        getSupportControllerDefinition(
            operation,
        );

    return isSupportRouteFeatureEnabled(
        controllerDefinition.feature,
    );
}


/* =========================================================
   17. ROUTE PATH VALIDATION

   Only explicitly declared static segments
   and named :id parameters are supported.

   No wildcard or catch-all public routes.
========================================================= */

function isValidSupportRoutePath(path) {
    if (
        typeof path !== 'string'

        || !path.startsWith('/')

        || path.startsWith('//')

        || path.endsWith('/')

        || path.includes('\\')

        || path.includes('?')

        || path.includes('#')
    ) {
        return false;
    }

    const segments =
        path
            .slice(1)
            .split('/');

    return segments.every(
        (segment) =>
            segment === ':id'

            || /^[a-z][a-z0-9-]*$/u.test(
                segment,
            ),
    );
}


/* =========================================================
   18. ROUTE DEFINITION VALIDATION
========================================================= */

function assertSupportRouteDefinition(
    definition,
) {
    if (!isPlainObject(definition)) {
        throw createInvalidRouteDefinitionError();
    }

    if (
        !Object.values(OPERATIONS).includes(
            definition.operation,
        )

        || ![
            METHODS.GET,

            METHODS.POST,
        ].includes(definition.method)

        || !isValidSupportRoutePath(
            definition.path,
        )

        || definition.mountPath !== MOUNT_PATH

        || typeof definition.validatorExport
        !== 'string'

        || !definition.validatorExport.trim()
    ) {
        throw createInvalidRouteDefinitionError();
    }

    const controllerDefinition =
        getSupportControllerDefinition(
            definition.operation,
        );

    if (
        !Object.values(FEATURES).includes(
            controllerDefinition.feature,
        )
    ) {
        throw createInvalidRouteDefinitionError();
    }

    if (definition.method === METHODS.GET) {
        if (
            definition.authentication
            !== AUTHENTICATION.PUBLIC

            || definition.rateLimit
            !== RATE_LIMITS.GENERAL

            || definition.csrfRequired !== false

            || definition.readOnly !== true

            || definition.publicationRequired
            !== true

            || controllerDefinition.statusCode
            !== 200
        ) {
            throw createInvalidRouteDefinitionError();
        }
    }

    if (definition.method === METHODS.POST) {
        if (
            definition.operation
            !== OPERATIONS.CONTACT_SUBMISSION

            || definition.path
            !== '/contact/messages'

            || definition.authentication
            !== AUTHENTICATION.STRICT_OPTIONAL

            || definition.rateLimit
            !== RATE_LIMITS.CONTACT

            || definition.csrfRequired !== true

            || definition.readOnly !== false

            || definition.publicationRequired
            !== false

            || controllerDefinition.feature
            !== FEATURES.CONTACT_SUBMISSION

            || controllerDefinition.statusCode
            !== 202
        ) {
            throw createInvalidRouteDefinitionError();
        }
    }

    return true;
}


/* =========================================================
   19. ROUTE PATH OVERLAP DETECTION

   Detect paths that can match the same
   request because of dynamic parameters.
========================================================= */

function supportRoutePathsOverlap(
    firstPath,

    secondPath,
) {
    const firstSegments =
        firstPath
            .slice(1)
            .split('/');

    const secondSegments =
        secondPath
            .slice(1)
            .split('/');

    if (
        firstSegments.length
        !== secondSegments.length
    ) {
        return false;
    }

    return firstSegments.every(
        (segment, index) => {
            const other =
                secondSegments[index];

            return (
                segment === other

                || segment === ':id'

                || other === ':id'
            );
        },
    );
}


/* =========================================================
   20. ROUTE SPECIFICITY

   A static segment is more specific
   than a dynamic identifier segment.
========================================================= */

function compareSupportRouteSpecificity(
    firstPath,

    secondPath,
) {
    const firstSegments =
        firstPath
            .slice(1)
            .split('/');

    const secondSegments =
        secondPath
            .slice(1)
            .split('/');

    const length =
        Math.min(
            firstSegments.length,

            secondSegments.length,
        );

    for (
        let index = 0;

        index < length;

        index += 1
    ) {
        const firstDynamic =
            firstSegments[index] === ':id';

        const secondDynamic =
            secondSegments[index] === ':id';

        if (
            firstDynamic

            && !secondDynamic
        ) {
            return -1;
        }

        if (
            !firstDynamic

            && secondDynamic
        ) {
            return 1;
        }
    }

    return (
        firstSegments.length
        - secondSegments.length
    );
}


/* =========================================================
   21. ROUTE ORDER ASSERTION
========================================================= */

export function assertSupportRouteOrder() {
    const definitions =
        SUPPORT_ROUTE_DEFINITIONS;

    for (
        let firstIndex = 0;

        firstIndex < definitions.length;

        firstIndex += 1
    ) {
        const first =
            definitions[firstIndex];

        for (
            let secondIndex = firstIndex + 1;

            secondIndex < definitions.length;

            secondIndex += 1
        ) {
            const second =
                definitions[secondIndex];

            if (
                !supportRoutePathsOverlap(
                    first.path,

                    second.path,
                )
            ) {
                continue;
            }

            const specificity =
                compareSupportRouteSpecificity(
                    first.path,

                    second.path,
                );

            if (specificity < 0) {
                throw createInvalidRouteOrderError();
            }
        }
    }

    const featuredIndex =
        definitions.findIndex(
            (definition) =>
                definition.operation
                === OPERATIONS.FEATURED_ARTICLES,
        );

    const articleIndex =
        definitions.findIndex(
            (definition) =>
                definition.operation
                === OPERATIONS.ARTICLE,
        );

    const relatedIndex =
        definitions.findIndex(
            (definition) =>
                definition.operation
                === OPERATIONS.RELATED_ARTICLES,
        );

    if (
        featuredIndex < 0

        || articleIndex < 0

        || relatedIndex < 0

        || featuredIndex >= articleIndex

        || relatedIndex >= articleIndex
    ) {
        throw createInvalidRouteOrderError();
    }

    return true;
}


/* =========================================================
   22. COMPLETE ROUTE REGISTRY ASSERTION
========================================================= */

export function assertSupportRouteDefinitions() {
    const operations =
        new Set();

    const paths =
        new Set();

    let publicReadCount = 0;

    let submissionCount = 0;

    for (
        const definition
        of SUPPORT_ROUTE_DEFINITIONS
    ) {
        assertSupportRouteDefinition(
            definition,
        );

        if (
            operations.has(
                definition.operation,
            )

            || paths.has(
                definition.path,
            )
        ) {
            throw createDuplicateRouteError();
        }

        operations.add(
            definition.operation,
        );

        paths.add(
            definition.path,
        );

        if (
            definition.method
            === METHODS.GET
        ) {
            publicReadCount += 1;
        }

        if (
            definition.method
            === METHODS.POST
        ) {
            submissionCount += 1;
        }
    }

    const expectedOperations =
        Object.values(OPERATIONS);

    if (
        publicReadCount !== 13

        || submissionCount !== 1

        || operations.size !== 14

        || operations.size
        !== expectedOperations.length
    ) {
        throw createInvalidRouteDefinitionError();
    }

    for (
        const operation
        of expectedOperations
    ) {
        if (!operations.has(operation)) {
            throw createInvalidRouteDefinitionError();
        }
    }

    assertSupportRouteOrder();

    return true;
}


/* =========================================================
   23. GLOBAL SUPPORT FEATURE MIDDLEWARE
========================================================= */

export function requireSupportEnabled(
    req,

    res,

    next,
) {
    try {
        assertSupportControllerEnabled();

        return next();
    } catch (error) {
        return next(error);
    }
}


/* =========================================================
   24. ENDPOINT FEATURE MIDDLEWARE FACTORY
========================================================= */

export function createSupportFeatureMiddleware(
    operation,
) {
    getSupportRouteDefinition(
        operation,
    );

    return function requireSupportFeature(
        req,

        res,

        next,
    ) {
        try {
            assertSupportOperationEnabled(
                operation,
            );

            return next();
        } catch (error) {
            return next(error);
        }
    };
}


/* =========================================================
   25. VALIDATION MIDDLEWARE NORMALIZATION

   Accept either:

   - A single Express middleware function
   - An array of Express middleware functions

   Empty or malformed middleware chains
   are never accepted.
========================================================= */

function normalizeValidationMiddleware(
    value,
) {
    if (typeof value === 'function') {
        return Object.freeze([
            value,
        ]);
    }

    if (
        !Array.isArray(value)

        || value.length === 0

        || value.length > 20
    ) {
        return null;
    }

    const middleware = [];

    for (
        let index = 0;

        index < value.length;

        index += 1
    ) {
        if (
            !hasOwn(value, index)

            || typeof value[index]
            !== 'function'
        ) {
            return null;
        }

        middleware.push(
            value[index],
        );
    }

    return Object.freeze(
        middleware,
    );
}


/* =========================================================
   26. VALIDATION EXPORT RESOLUTION

   Resolve only the explicitly configured
   named export from support.validation.js.

   Do not use arbitrary request properties,
   generic pass-through middleware or
   unverified validation substitutes.
========================================================= */

function resolveValidationMiddleware(
    definition,
) {
    const exportedMiddleware =
        supportValidation[
            definition.validatorExport
        ];

    return normalizeValidationMiddleware(
        exportedMiddleware,
    );
}


/* =========================================================
   27. VALIDATION OPERATION INSPECTION
========================================================= */

function inspectValidationOperation(
    operation,
) {
    try {
        const validationOperation =
            resolveSupportValidationOperation(
                operation,
            );

        return {
            available:
                true,

            operation:
                validationOperation,
        };
    } catch {
        return {
            available:
                false,

            operation:
                null,
        };
    }
}


/* =========================================================
   28. VALIDATION REGISTRY

   Internal registry only.

   Every entry corresponds to one declared
   Support route and one trusted validation
   operation.
========================================================= */

function createSupportValidationRegistry() {
    const registry =
        Object.create(null);

    for (
        const definition
        of SUPPORT_ROUTE_DEFINITIONS
    ) {
        const validation =
            resolveValidationMiddleware(
                definition,
            );

        const operationStatus =
            inspectValidationOperation(
                definition.operation,
            );

        registry[
            definition.operation
        ] = Object.freeze({
            operation:
                definition.operation,

            validationOperation:
                operationStatus.operation,

            validatorExport:
                definition.validatorExport,

            middleware:
                validation,

            available:
                validation !== null

                && operationStatus.available,
        });
    }

    return Object.freeze(
        registry,
    );
}


/* =========================================================
   29. VALIDATION REGISTRY ENTRY LOOKUP
========================================================= */

function getValidationRegistryEntry(
    registry,

    operation,
) {
    if (
        !isPlainObject(registry)

        || !hasOwn(
            registry,

            operation,
        )
    ) {
        throw createValidationUnavailableError();
    }

    const entry =
        registry[operation];

    if (
        !entry

        || entry.operation !== operation
    ) {
        throw createValidationUnavailableError();
    }

    return entry;
}


/* =========================================================
   30. UNAVAILABLE VALIDATOR MIDDLEWARE

   Disabled features may have incomplete
   validation integrations.

   Their routes remain registered but
   cannot execute without a real validator.

   The feature guard executes first.
========================================================= */

function rejectUnavailableSupportValidation(
    req,

    res,

    next,
) {
    return next(
        createValidationUnavailableError(),
    );
}


/* =========================================================
   31. TRUSTED VALIDATION CONTRACT MIDDLEWARE

   The actual validation module must verify
   that the request envelope was created by
   its trusted validation middleware.

   A manually assigned req property is
   insufficient.
========================================================= */

export function createSupportValidationContractMiddleware(
    operation,
) {
    getSupportRouteDefinition(
        operation,
    );

    return function requireTrustedSupportValidation(
        req,

        res,

        next,
    ) {
        try {
            assertValidatedSupportControllerRequest(
                req,

                operation,
            );

            return next();
        } catch (error) {
            return next(error);
        }
    };
}


/* =========================================================
   32. CONTROLLER RESOLUTION
========================================================= */

function resolveSupportRouteController(
    operation,
) {
    try {
        const controller =
            getSupportControllerHandler(
                operation,
            );

        if (
            typeof controller
            !== 'function'
        ) {
            return null;
        }

        return controller;
    } catch {
        return null;
    }
}


/* =========================================================
   33. UNAVAILABLE CONTROLLER MIDDLEWARE
========================================================= */

function rejectUnavailableSupportController(
    req,

    res,

    next,
) {
    return next(
        createControllerUnavailableError(),
    );
}


/* =========================================================
   34. AUTHENTICATION MIDDLEWARE RESOLUTION
========================================================= */

function resolveAuthenticationMiddleware(
    definition,
) {
    switch (
        definition.authentication
    ) {
        case AUTHENTICATION.PUBLIC:
            return [];

        case AUTHENTICATION.STRICT_OPTIONAL:
            if (
                typeof strictOptionalAuth
                !== 'function'
            ) {
                throw createMiddlewareUnavailableError();
            }

            return [
                strictOptionalAuth,
            ];

        default:
            throw createInvalidRouteDefinitionError();
    }
}


/* =========================================================
   35. RATE LIMIT MIDDLEWARE RESOLUTION

   The general rate limiter already runs
   at application level.

   Contact submissions receive an
   additional contact-specific limiter.
========================================================= */

function resolveRateLimitMiddleware(
    definition,
) {
    switch (definition.rateLimit) {
        case RATE_LIMITS.GENERAL:
            return [];

        case RATE_LIMITS.CONTACT:
            if (
                typeof contactRateLimiter
                !== 'function'
            ) {
                throw createMiddlewareUnavailableError();
            }

            return [
                contactRateLimiter,
            ];

        default:
            throw createInvalidRouteDefinitionError();
    }
}


/* =========================================================
   36. REQUIRED MIDDLEWARE COMPATIBILITY
========================================================= */

function inspectRequiredMiddleware() {
    const responseHeadersAvailable =
        typeof supportResponseHeaders
        === 'function';

    const strictOptionalAuthAvailable =
        typeof strictOptionalAuth
        === 'function';

    const contactRateLimiterAvailable =
        typeof contactRateLimiter
        === 'function';

    return {
        responseHeadersAvailable,

        strictOptionalAuthAvailable,

        contactRateLimiterAvailable,

        compatible:
            responseHeadersAvailable

            && strictOptionalAuthAvailable

            && contactRateLimiterAvailable,
    };
}


/* =========================================================
   37. INDIVIDUAL ROUTE COMPATIBILITY
========================================================= */

function inspectRouteCompatibility(
    definition,

    validationRegistry,

    middlewareStatus,

    controllerStatus,
) {
    const validationEntry =
        getValidationRegistryEntry(
            validationRegistry,

            definition.operation,
        );

    const controllerDefinition =
        getSupportControllerDefinition(
            definition.operation,
        );

    const controller =
        resolveSupportRouteController(
            definition.operation,
        );

    const controllerIntegration =
        Array.isArray(
            controllerStatus.operations,
        )

            ? controllerStatus.operations.find(
                (entry) =>
                    entry.operation
                    === definition.operation,
            )

            : null;

    const enabled =
        isSupportRouteFeatureEnabled(
            controllerDefinition.feature,
        );

    const validationAvailable =
        validationEntry.available === true;

    const controllerAvailable =
        typeof controller === 'function';

    const controllerIntegrationAvailable =
        controllerIntegration?.compatible
        === true;

    const authenticationAvailable =
        definition.authentication
        === AUTHENTICATION.PUBLIC

        || middlewareStatus
            .strictOptionalAuthAvailable;

    const rateLimitAvailable =
        definition.rateLimit
        === RATE_LIMITS.GENERAL

        || middlewareStatus
            .contactRateLimiterAvailable;

    const compatible =
        validationAvailable

        && controllerAvailable

        && controllerIntegrationAvailable

        && authenticationAvailable

        && rateLimitAvailable

        && middlewareStatus
            .responseHeadersAvailable;

    return {
        operation:
            definition.operation,

        method:
            definition.method,

        path:
            definition.path,

        feature:
            controllerDefinition.feature,

        enabled,

        validatorExport:
            definition.validatorExport,

        validationOperation:
            validationEntry.validationOperation,

        validationAvailable,

        controllerAvailable,

        controllerIntegrationAvailable,

        authenticationAvailable,

        rateLimitAvailable,

        compatible,
    };
}


/* =========================================================
   38. COMPLETE ROUTE INTEGRATION STATUS

   Static compatibility inspection.

   Does not execute:
   - HTTP requests
   - Validation middleware
   - Controllers
   - Services
   - Database queries
========================================================= */

export function getSupportRouteIntegrationStatus() {
    assertSupportRouteDefinitions();

    const validationRegistry =
        createSupportValidationRegistry();

    const middlewareStatus =
        inspectRequiredMiddleware();

    const controllerStatus =
        getSupportControllerIntegrationStatus();

    const operations =
        SUPPORT_ROUTE_DEFINITIONS.map(
            (definition) =>
                inspectRouteCompatibility(
                    definition,

                    validationRegistry,

                    middlewareStatus,

                    controllerStatus,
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
            middlewareStatus.compatible

            && controllerStatus.compatible === true

            && missing.length === 0,

        enabledOperationsCompatible:
            supportConfig.enabled !== true

            || (
                middlewareStatus
                    .responseHeadersAvailable

                && controllerStatus
                    .enabledOperationsCompatible
                === true

                && missingEnabled.length === 0
            ),

        moduleEnabled:
            supportConfig.enabled === true,

        totalOperations:
            operations.length,

        enabledOperations:
            operations.filter(
                (operation) =>
                    operation.enabled === true,
            ).length,

        publicReadOperations:
            13,

        submissionOperations:
            1,

        middleware:
            middlewareStatus,

        controller:
            controllerStatus,

        operations,

        missing,

        missingEnabled,

        runtimeVerified:
            false,
    };
}


/* =========================================================
   39. ROUTE COMPATIBILITY ASSERTION
========================================================= */

export function assertSupportRouteCompatibility(
    {
        enabledOnly = true,
    } = {},
) {
    if (typeof enabledOnly !== 'boolean') {
        throw createInvalidRouteDefinitionError();
    }

    assertSupportRouteDefinitions();

    assertSupportControllerCompatibility({
        enabledOnly,
    });

    const status =
        getSupportRouteIntegrationStatus();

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
   40. ALLOWED HTTP METHODS

   Express GET routes also support HEAD.

   OPTIONS is supported for known paths,
   while application-level CORS remains
   responsible for cross-origin preflight.
========================================================= */

export function getSupportAllowedMethods(
    operation,
) {
    const definition =
        getSupportRouteDefinition(
            operation,
        );

    if (
        definition.method
        === METHODS.GET
    ) {
        return Object.freeze([
            METHODS.GET,

            METHODS.HEAD,

            METHODS.OPTIONS,
        ]);
    }

    if (
        definition.method
        === METHODS.POST
    ) {
        return Object.freeze([
            METHODS.POST,

            METHODS.OPTIONS,
        ]);
    }

    throw createInvalidRouteDefinitionError();
}


/* =========================================================
   41. ALLOW HEADER SERIALIZATION
========================================================= */

function getSupportAllowHeader(
    operation,
) {
    return getSupportAllowedMethods(
        operation,
    ).join(', ');
}


/* =========================================================
   42. OPTIONS RESPONSE MIDDLEWARE

   This is a local HTTP capability response.

   It does not add CORS headers or override
   the existing application CORS policy.

   Global CORS may answer preflight requests
   before they reach this middleware.
========================================================= */

export function createSupportOptionsMiddleware(
    operation,
) {
    const allow =
        getSupportAllowHeader(
            operation,
        );

    return function handleSupportOptions(
        req,

        res,

        next,
    ) {
        try {
            res.setHeader(
                'Allow',

                allow,
            );

            return res
                .status(204)
                .end();
        } catch (error) {
            return next(error);
        }
    };
}


/* =========================================================
   43. METHOD-NOT-ALLOWED MIDDLEWARE

   Applies only to explicitly known paths.

   Unknown paths continue to the existing
   centralized not-found middleware.
========================================================= */

export function createSupportMethodNotAllowedMiddleware(
    operation,
) {
    const allowedMethods =
        getSupportAllowedMethods(
            operation,
        );

    const allow =
        allowedMethods.join(', ');

    return function rejectUnsupportedSupportMethod(
        req,

        res,

        next,
    ) {
        try {
            const method =
                String(
                    req.method ?? '',
                ).toUpperCase();

            if (
                allowedMethods.includes(
                    method,
                )
            ) {
                return next();
            }

            res.setHeader(
                'Allow',

                allow,
            );

            return next(
                new SupportRouteError(
                    405,

                    'The HTTP method is not allowed for this Support endpoint.',

                    ERROR_CODES.METHOD_NOT_ALLOWED,
                ),
            );
        } catch (error) {
            return next(error);
        }
    };
}


/* =========================================================
   44. BASE SUPPORT ROUTER

   Existing application-level middleware:

   - Request IDs
   - Helmet
   - CORS
   - General rate limiting
   - Maintenance handling
   - Request timeout
   - Content-type validation
   - Request body parsing
   - Cookie parsing
   - Session handling
   - CSRF protection
   - Centralized error handling

   These are intentionally not duplicated.
========================================================= */

function createBaseSupportRouter() {
    if (
        typeof supportResponseHeaders
        !== 'function'
    ) {
        throw createMiddlewareUnavailableError();
    }

    const router =
        Router({
            caseSensitive:
                true,

            strict:
                false,

            mergeParams:
                false,
        });

    router.use(
        supportResponseHeaders,
    );

    return router;
}


/* =========================================================
   45. PUBLIC READ HANDLER CONSTRUCTION

   Public GET routes do not require customer
   authentication or contact rate limiting.
========================================================= */

function buildPublicSupportReadHandlers(
    definition,

    validationRegistry,
) {
    const validation =
        getValidationRegistryEntry(
            validationRegistry,

            definition.operation,
        );

    const controller =
        resolveSupportRouteController(
            definition.operation,
        );

    const validators =
        validation.available

            ? validation.middleware

            : [
                rejectUnavailableSupportValidation,
            ];

    return [
        requireSupportEnabled,

        createSupportFeatureMiddleware(
            definition.operation,
        ),

        ...validators,

        createSupportValidationContractMiddleware(
            definition.operation,
        ),

        controller

        ?? rejectUnavailableSupportController,
    ];
}


/* =========================================================
   46. CONTACT SUBMISSION HANDLER CONSTRUCTION

   Required order:

   1. Global Support feature guard
   2. Contact submission feature guard
   3. Contact rate limiter
   4. Strict optional authentication
   5. Contact submission validation
   6. Trusted validation enforcement
   7. Contact submission controller

   Global CSRF protection is required
   before this chain is reached.
========================================================= */

function buildContactSubmissionHandlers(
    definition,

    validationRegistry,
) {
    if (
        definition.operation
        !== OPERATIONS.CONTACT_SUBMISSION

        || definition.method
        !== METHODS.POST

        || definition.csrfRequired
        !== true
    ) {
        throw createInvalidRouteDefinitionError();
    }

    const validation =
        getValidationRegistryEntry(
            validationRegistry,

            definition.operation,
        );

    const controller =
        resolveSupportRouteController(
            definition.operation,
        );

    const validators =
        validation.available

            ? validation.middleware

            : [
                rejectUnavailableSupportValidation,
            ];

    const rateLimitMiddleware =
        resolveRateLimitMiddleware(
            definition,
        );

    const authenticationMiddleware =
        resolveAuthenticationMiddleware(
            definition,
        );

    return [
        requireSupportEnabled,

        createSupportFeatureMiddleware(
            definition.operation,
        ),

        ...rateLimitMiddleware,

        ...authenticationMiddleware,

        ...validators,

        createSupportValidationContractMiddleware(
            definition.operation,
        ),

        controller

        ?? rejectUnavailableSupportController,
    ];
}


/* =========================================================
   47. GENERAL ROUTE HANDLER CONSTRUCTION
========================================================= */

function buildSupportRouteHandlers(
    definition,

    validationRegistry,
) {
    assertSupportRouteDefinition(
        definition,
    );

    switch (definition.method) {
        case METHODS.GET:
            return buildPublicSupportReadHandlers(
                definition,

                validationRegistry,
            );

        case METHODS.POST:
            return buildContactSubmissionHandlers(
                definition,

                validationRegistry,
            );

        default:
            throw createInvalidRouteDefinitionError();
    }
}


/* =========================================================
   48. ROUTE REGISTRATION

   Register each route together with:

   - Its supported method
   - Its OPTIONS response
   - Its method-not-allowed fallback

   The fallback must be registered before
   moving to the next potentially overlapping
   dynamic route.
========================================================= */

function registerSupportRoute(
    router,

    definition,

    validationRegistry,
) {
    const handlers =
        buildSupportRouteHandlers(
            definition,

            validationRegistry,
        );

    switch (definition.method) {
        case METHODS.GET:
            router.get(
                definition.path,

                ...handlers,
            );

            break;

        case METHODS.POST:
            router.post(
                definition.path,

                ...handlers,
            );

            break;

        default:
            throw createInvalidRouteDefinitionError();
    }

    router.options(
        definition.path,

        createSupportOptionsMiddleware(
            definition.operation,
        ),
    );

    router.all(
        definition.path,

        createSupportMethodNotAllowedMiddleware(
            definition.operation,
        ),
    );

    return router;
}


/* =========================================================
   49. SUPPORT ROUTER FACTORY

   Mounted at:
   /api/v1/support

   Enabled integrations must pass
   compatibility checks before registration.

   Disabled operations remain protected
   by feature guards.
========================================================= */

export function createSupportRouter() {
    assertSupportRouteDefinitions();

    assertSupportRouteCompatibility({
        enabledOnly:
            true,
    });

    const validationRegistry =
        createSupportValidationRegistry();

    const router =
        createBaseSupportRouter();

    for (
        const definition
        of SUPPORT_ROUTE_DEFINITIONS
    ) {
        registerSupportRoute(
            router,

            definition,

            validationRegistry,
        );
    }

    return router;
}


/* =========================================================
   50. CENTRAL MODULE ROUTER MAP

   Compatible with the central API router's
   module registration architecture.

   Only one mount path is required.
========================================================= */

export function createSupportModuleRouters() {
    return Object.freeze({
        [SUPPORT_MOUNT_PATHS.SUPPORT]:
            createSupportRouter(),
    });
}


/* =========================================================
   51. CONFIGURED SUPPORT ROUTER EXPORTS

   Importing this module constructs the
   configured Express router.

   No HTTP request or database query
   is executed by these factories.
========================================================= */

export const supportModuleRouters =
    createSupportModuleRouters();


export const supportRouter =
    supportModuleRouters[
        SUPPORT_MOUNT_PATHS.SUPPORT
    ];


/* =========================================================
   52. SUPPORT ROUTER ALIAS
========================================================= */

export const supportRoutes =
    supportRouter;


/* =========================================================
   53. INTERNAL ROUTE MANIFEST

   Diagnostic utility only.

   This function is not exposed as
   a public HTTP endpoint.
========================================================= */

export function getSupportRouteManifest() {
    const validationRegistry =
        createSupportValidationRegistry();

    return SUPPORT_ROUTE_DEFINITIONS.map(
        (definition) => {
            const controllerDefinition =
                getSupportControllerDefinition(
                    definition.operation,
                );

            const validation =
                getValidationRegistryEntry(
                    validationRegistry,

                    definition.operation,
                );

            return {
                operation:
                    definition.operation,

                method:
                    definition.method,

                mountPath:
                    definition.mountPath,

                relativePath:
                    definition.path,

                path:
                    definition.mountPath
                    + definition.path,

                feature:
                    controllerDefinition.feature,

                enabled:
                    isSupportRouteEnabled(
                        definition.operation,
                    ),

                readOnly:
                    definition.readOnly,

                authentication:
                    definition.authentication,

                guestAccessSupported:
                    true,

                authenticatedCustomerAccessSupported:
                    true,

                mandatoryAuthentication:
                    false,

                rateLimit:
                    definition.rateLimit,

                generalRateLimitInherited:
                    true,

                contactRateLimitRequired:
                    definition.rateLimit
                    === RATE_LIMITS.CONTACT,

                csrfRequired:
                    definition.csrfRequired,

                csrfProtectionInherited:
                    definition.csrfRequired,

                validationRequired:
                    true,

                validationOperation:
                    validation.validationOperation,

                validatorExport:
                    definition.validatorExport,

                validationConfigured:
                    validation.available,

                trustedValidationRequired:
                    true,

                publicationRequired:
                    definition.publicationRequired,

                controllerConfigured:
                    typeof resolveSupportRouteController(
                        definition.operation,
                    ) === 'function',

                allowedMethods:
                    getSupportAllowedMethods(
                        definition.operation,
                    ),

                successStatusCode:
                    controllerDefinition.statusCode,

                httpCacheEnabled:
                    false,

                previewSupported:
                    false,

                mockResponsesSupported:
                    false,

                runtimeVerified:
                    false,
            };
        },
    );
}


/* =========================================================
   54. INTERNAL ROUTE CONFIGURATION

   Not registered as a public endpoint.
========================================================= */

export function getSupportRouteConfiguration() {
    const enabled =
        supportConfig.enabled === true;

    return {
        enabled,

        mountPath:
            MOUNT_PATH,

        features: {
            knowledgeBase:
                enabled

                && supportConfig.knowledgeBaseEnabled
                === true,

            faq:
                enabled

                && supportConfig.faqEnabled
                === true,

            contact:
                enabled

                && supportConfig.contactEnabled
                === true,

            contactSubmission:
                enabled

                && supportConfig.contactEnabled
                === true

                && supportConfig.contactSubmissionEnabled
                === true,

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

            conditionalSubmission:
                1,

            total:
                SUPPORT_ROUTE_DEFINITIONS.length,
        },

        routing: {
            caseSensitive:
                true,

            strictTrailingSlash:
                false,

            mergeParams:
                false,

            staticRoutesBeforeDynamicRoutes:
                true,

            methodNotAllowedHandling:
                true,

            allowHeaderSupported:
                true,

            optionsSupported:
                true,

            headSupportedForGet:
                true,

            unknownPathsUseCentralNotFound:
                true,

            publicWildcardRoutes:
                false,
        },

        authentication: {
            publicReadsRequireAuthentication:
                false,

            contactSubmissionMode:
                AUTHENTICATION.STRICT_OPTIONAL,

            contactSubmissionGuestAccess:
                true,

            contactSubmissionCustomerAccess:
                true,

            acceptsClientCustomerIdentity:
                false,

            rejectedSessionGuestFallback:
                false,
        },

        security: {
            trustedValidationRequired:
                true,

            endpointFeatureGuards:
                true,

            generalRateLimitInherited:
                true,

            contactRateLimitRequired:
                true,

            globalCsrfProtectionRequired:
                true,

            centralizedErrorHandling:
                true,

            publicationEnforcement:
                true,

            httpCacheEnabled:
                false,

            publicDiagnosticsEnabled:
                false,
        },

        deferred: {
            customerTickets:
                true,

            ticketReplies:
                true,

            ticketAttachments:
                true,

            liveChat:
                true,
        },

        integration:
            getSupportRouteIntegrationStatus(),

        runtimeVerified:
            false,
    };
}


/* =========================================================
   55. DEFAULT EXPORT

   Supports direct central registration:

   [API_MODULES.SUPPORT]: supportRouter

   Or module router map registration:

   [API_MODULES.SUPPORT]: supportModuleRouters

   Use only one registration strategy.
========================================================= */

export default supportRouter;
