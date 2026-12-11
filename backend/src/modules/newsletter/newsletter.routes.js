import {
    Router,
} from 'express';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    asyncHandler,
} from '../../utils/async-handler.js';

import {
    newsletterRateLimiter,
    generalRateLimiter,
} from '../../middleware/rate-limit.js';

import {
    strictOptionalAuth,
} from '../../middleware/optional-auth.js';

import {
    csrfProtection,
} from '../../middleware/csrf-protection.js';

import {
    NEWSLETTER_CONTROLLER_OPERATIONS,
    getNewsletterControllerDefinition,
    getNewsletterControllerHandler,
    applyNewsletterResponseHeaders,
} from './newsletter.controller.js';

import {
    getNewsletterServiceAvailability,
} from './newsletter.service.js';

import * as newsletterValidation
    from './newsletter.validation.js';


/* =========================================================
   1. ROUTER CONSTANTS
========================================================= */

export const NEWSLETTER_ROUTER_PATH =
    '/newsletter';


export const NEWSLETTER_API_VERSION =
    'v1';


export const NEWSLETTER_ROUTE_METHODS =
    Object.freeze({
        GET: 'GET',

        POST: 'POST',
    });


export const NEWSLETTER_ROUTE_AUTHENTICATION =
    Object.freeze({
        PUBLIC: 'public',

        OPTIONAL: 'optional',

        ADMINISTRATOR: 'administrator',
    });


export const NEWSLETTER_ROUTE_RATE_LIMITS =
    Object.freeze({
        GENERAL: 'general',

        NEWSLETTER: 'newsletter',
    });


export const NEWSLETTER_ROUTE_ERROR_CODES =
    Object.freeze({
        UNAVAILABLE:
            'NEWSLETTER_UNAVAILABLE',

        INVALID_CONFIGURATION:
            'NEWSLETTER_ROUTER_CONFIGURATION_INVALID',

        VALIDATOR_UNAVAILABLE:
            'NEWSLETTER_VALIDATOR_UNAVAILABLE',

        ADMINISTRATION_UNAVAILABLE:
            'NEWSLETTER_ADMINISTRATION_UNAVAILABLE',

        UNAUTHENTICATED:
            'UNAUTHENTICATED',

        FORBIDDEN:
            'NEWSLETTER_FORBIDDEN',

        METHOD_NOT_ALLOWED:
            'METHOD_NOT_ALLOWED',

        UNSUPPORTED_MEDIA_TYPE:
            'UNSUPPORTED_MEDIA_TYPE',
    });


const OPERATIONS =
    NEWSLETTER_CONTROLLER_OPERATIONS;

const METHODS =
    NEWSLETTER_ROUTE_METHODS;

const AUTHENTICATION =
    NEWSLETTER_ROUTE_AUTHENTICATION;

const RATE_LIMITS =
    NEWSLETTER_ROUTE_RATE_LIMITS;

const ERRORS =
    NEWSLETTER_ROUTE_ERROR_CODES;


/* =========================================================
   2. ROUTE DEFINITION FACTORY
========================================================= */

function defineNewsletterRoute({
    operation,

    method,

    path,

    authentication =
    AUTHENTICATION.PUBLIC,

    rateLimit =
    RATE_LIMITS.GENERAL,

    validators = [],

    csrfRequired = false,

    permission = null,

    availability = null,
}) {
    return Object.freeze({
        operation,

        method,

        path,

        authentication,

        rateLimit,

        validators:
            Object.freeze(
                validators.map((group) =>
                    Object.freeze([...group]),
                ),
            ),

        csrfRequired,

        permission,

        availability,
    });
}


/* =========================================================
   3. AUTHORITATIVE ROUTE DEFINITIONS

   Validator alternatives accommodate naming
   differences between validation implementations.

   A missing required validator never results
   in an unvalidated request reaching a controller.
========================================================= */

export const NEWSLETTER_ROUTE_DEFINITIONS =
    Object.freeze([
        defineNewsletterRoute({
            operation:
                OPERATIONS.CONFIGURATION,

            method:
                METHODS.GET,

            path:
                '/config',

            validators: [
                [
                    'validateNewsletterConfiguration',
                ],
            ],
        }),

        defineNewsletterRoute({
            operation:
                OPERATIONS.SUBSCRIBE,

            method:
                METHODS.POST,

            path:
                '/subscribe',

            validators: [
                [
                    'validateNewsletterSubscription',
                ],
            ],

            authentication:
                AUTHENTICATION.OPTIONAL,

            rateLimit:
                RATE_LIMITS.NEWSLETTER,


            csrfRequired: true,

            availability:
                'subscription',
        }),

        defineNewsletterRoute({
            operation:
                OPERATIONS.RESEND_CONFIRMATION,

            method:
                METHODS.POST,

            path:
                '/resend-confirmation',

            validators: [
                [
                    'validateNewsletterResendConfirmation',
                ],
            ],

            authentication:
                AUTHENTICATION.OPTIONAL,

            rateLimit:
                RATE_LIMITS.NEWSLETTER,


            csrfRequired: true,

            availability:
                'subscription',
        }),

        defineNewsletterRoute({
            operation:
                OPERATIONS.CONFIRM,

            method:
                METHODS.POST,

            path:
                '/confirm',

            validators: [
                [
                    'validateNewsletterConfirmation',
                ],
            ],

            rateLimit:
                RATE_LIMITS.NEWSLETTER,


            csrfRequired: true,

            availability:
                'confirmation',
        }),

        defineNewsletterRoute({
            operation:
                OPERATIONS.UNSUBSCRIBE,

            method:
                METHODS.POST,

            path:
                '/unsubscribe',

            validators: [
                [
                    'validateNewsletterUnsubscribe',
                ],
            ],

            rateLimit:
                RATE_LIMITS.NEWSLETTER,


            csrfRequired: true,

            availability:
                'unsubscribe',
        }),

        defineNewsletterRoute({
            operation:
                OPERATIONS.LIST_SUBSCRIBERS,

            method:
                METHODS.GET,

            path:
                '/admin/subscribers',

            validators: [
                [
                    'validateNewsletterSubscriberList',
                ],
            ],

            authentication:
                AUTHENTICATION.ADMINISTRATOR,


            permission:
                'newsletter.read',
        }),

        defineNewsletterRoute({
            operation:
                OPERATIONS.GET_SUBSCRIBER,

            method:
                METHODS.GET,

            path:
                '/admin/subscribers/:id',

            validators: [
                [
                    'validateNewsletterSubscriber',
                ],
            ],

            authentication:
                AUTHENTICATION.ADMINISTRATOR,


            permission:
                'newsletter.read',
        }),

        defineNewsletterRoute({
            operation:
                OPERATIONS.STATISTICS,

            method:
                METHODS.GET,

            path:
                '/admin/statistics',

            validators: [
                [
                    'validateNewsletterStatistics',
                ],
            ],

            authentication:
                AUTHENTICATION.ADMINISTRATOR,

            permission:
                'newsletter.read',
        }),

        defineNewsletterRoute({
            operation:
                OPERATIONS.ADMIN_UNSUBSCRIBE,

            method:
                METHODS.POST,

            path:
                '/admin/subscribers/:id/unsubscribe',

            validators: [
                [
                    'validateNewsletterAdminUnsubscribe',
                ],
            ],

            authentication:
                AUTHENTICATION.ADMINISTRATOR,


            csrfRequired: true,

            permission:
                'newsletter.manage',
        }),
    ]);


/* =========================================================
   4. ROUTER ERROR HELPERS
========================================================= */

function createUnavailableError(
    code = ERRORS.UNAVAILABLE,
) {
    return new ApiError(
        503,

        'This newsletter operation is currently unavailable.',

        {
            code,

            expose: true,

            retryable: true,
        },
    );
}


function createConfigurationError() {
    return new ApiError(
        500,

        'Invalid newsletter router configuration.',

        {
            code:
                ERRORS.INVALID_CONFIGURATION,

            expose: false,

            isOperational: false,
        },
    );
}


function createForbiddenError() {
    return new ApiError(
        403,

        'You are not authorized to perform this operation.',

        {
            code:
                ERRORS.FORBIDDEN,
        },
    );
}


/* =========================================================
   5. ADMINISTRATIVE SECURITY CONFIGURATION

   The SUE customer authentication pipeline must
   never be treated as administrator authentication.

   Trusted application startup code must provide
   dedicated administrator authentication and
   authorization functions.

   Until then, administrative routes remain locked.
========================================================= */

let administrationSecurity =
    Object.freeze({
        authenticate: null,

        authorize: null,
    });


export function configureNewsletterRouterSecurity(
    options = {},
) {
    if (
        !options
        || typeof options !== 'object'
        || Array.isArray(options)
    ) {
        throw createConfigurationError();
    }

    const authenticate =
        options.authenticateAdministrator
        ?? null;

    const authorize =
        options.authorizeAdministrator
        ?? null;

    if (
        authenticate !== null
        && typeof authenticate !== 'function'
    ) {
        throw createConfigurationError();
    }

    if (
        authorize !== null
        && typeof authorize !== 'function'
    ) {
        throw createConfigurationError();
    }

    if (
        Boolean(authenticate)
        !== Boolean(authorize)
    ) {
        throw createConfigurationError();
    }

    administrationSecurity =
        Object.freeze({
            authenticate,

            authorize,
        });

    return getNewsletterRouterSecurityStatus();
}


export function getNewsletterRouterSecurityStatus() {
    return {
        administratorAuthenticationConfigured:
            typeof administrationSecurity.authenticate
                === 'function',

        administratorAuthorizationConfigured:
            typeof administrationSecurity.authorize
                === 'function',

        administrationReady:
            typeof administrationSecurity.authenticate
                === 'function'
            && typeof administrationSecurity.authorize
                === 'function',
    };
}


/* =========================================================
   6. RESPONSE SECURITY MIDDLEWARE
========================================================= */

export function newsletterResponseSecurity(
    req,
    res,
    next,
) {
    applyNewsletterResponseHeaders(res);

    return next();
}


/* =========================================================
   7. JSON CONTENT TYPE ENFORCEMENT
========================================================= */

export function requireNewsletterJson(
    req,
    res,
    next,
) {
    if (
        !req.is('application/json')
        && !req.is('application/*+json')
    ) {
        return next(
            new ApiError(
                415,

                'Newsletter requests require JSON content.',

                {
                    code:
                        ERRORS.UNSUPPORTED_MEDIA_TYPE,
                },
            ),
        );
    }

    return next();
}


/* =========================================================
   8. ADMINISTRATOR AUTHENTICATION MIDDLEWARE
========================================================= */

export const requireNewsletterAdministrator =
    asyncHandler(
        async (req, res, next) => {
            const authenticate =
                administrationSecurity.authenticate;

            if (
                typeof authenticate
                !== 'function'
            ) {
                throw createUnavailableError(
                    ERRORS.ADMINISTRATION_UNAVAILABLE,
                );
            }

            /*
             * Contract:
             *
             * authenticate(req) returns a verified
             * administrator context or null.
             *
             * The provider must independently verify
             * administrator identity and session state.
             */

            const administrator =
                await authenticate(req);

            if (
                !administrator
                || typeof administrator !== 'object'
                || Array.isArray(administrator)
                || !administrator.id
            ) {
                throw new ApiError(
                    401,

                    'Administrator authentication is required.',

                    {
                        code:
                            ERRORS.UNAUTHENTICATED,
                    },
                );
            }

            res.locals.newsletterAdministrator =
                administrator;

            return next();
        },
    );


/* =========================================================
   9. ADMINISTRATOR PERMISSION MIDDLEWARE
========================================================= */

export function requireNewsletterPermission(
    permission,
) {
    if (
        ![
            'newsletter.read',

            'newsletter.manage',
        ].includes(permission)
    ) {
        throw createConfigurationError();
    }

    return asyncHandler(
        async (req, res, next) => {
            const administrator =
                res.locals.newsletterAdministrator;

            const authorize =
                administrationSecurity.authorize;

            if (
                !administrator
                || typeof authorize !== 'function'
            ) {
                throw createForbiddenError();
            }

            const authorized =
                await authorize({
                    administrator,

                    permission,

                    request: req,
                });

            if (authorized !== true) {
                throw createForbiddenError();
            }

            return next();
        },
    );
}


/* =========================================================
   10. FEATURE AVAILABILITY

   Configuration remains accessible when subscription
   features are disabled.

   Unsubscribe is deliberately independent of the
   subscription and confirmation feature switches.
========================================================= */

export function requireNewsletterAvailability(
    operation,
) {
    if (
        ![
            'subscription',

            'confirmation',

            'unsubscribe',
        ].includes(operation)
    ) {
        throw createConfigurationError();
    }

    return asyncHandler(
        async (req, res, next) => {
            const availability =
                await getNewsletterServiceAvailability();

            if (
                !availability
                || typeof availability !== 'object'
            ) {
                throw createUnavailableError();
            }

            const property = {
                subscription:
                    'subscriptionAvailable',

                confirmation:
                    'confirmationAvailable',

                unsubscribe:
                    'unsubscribeAvailable',
            }[operation];

            if (
                availability[property]
                !== true
            ) {
                throw createUnavailableError();
            }

            return next();
        },
    );
}


/* =========================================================
   11. RATE LIMITER RESOLUTION
========================================================= */

function resolveNewsletterRateLimiter(
    type,
) {
    switch (type) {
        case RATE_LIMITS.GENERAL:
            return generalRateLimiter;

        case RATE_LIMITS.NEWSLETTER:
            return newsletterRateLimiter;

        default:
            throw createConfigurationError();
    }
}


/* =========================================================
   12. VALIDATOR RESOLUTION

   Resolve only explicitly named exports.

   No validator is inferred from arbitrary
   request data or dynamically supplied names.
========================================================= */

function normalizeValidatorHandlers(
    candidate,
) {
    if (typeof candidate === 'function') {
        return [candidate];
    }

    if (
        Array.isArray(candidate)
        && candidate.length > 0
        && candidate.every(
            (handler) =>
                typeof handler === 'function',
        )
    ) {
        return [...candidate];
    }

    return null;
}


export function resolveNewsletterValidator(
    candidates,
) {
    if (
        !Array.isArray(candidates)
        || candidates.length === 0
    ) {
        throw createConfigurationError();
    }

    for (const name of candidates) {
        if (
            typeof name !== 'string'
            || !Object.hasOwn(
                newsletterValidation,
                name,
            )
        ) {
            continue;
        }

        const handlers =
            normalizeValidatorHandlers(
                newsletterValidation[name],
            );

        if (handlers) {
            return {
                name,

                handlers,
            };
        }
    }

    return null;
}


function rejectUnavailableValidator(
    req,
    res,
    next,
) {
    return next(
        createUnavailableError(
            ERRORS.VALIDATOR_UNAVAILABLE,
        ),
    );
}


function resolveNewsletterRouteValidators(
    definition,
) {
    const handlers = [];

    for (
        const candidates
        of definition.validators
    ) {
        const validator =
            resolveNewsletterValidator(
                candidates,
            );

        if (!validator) {
            return [
                rejectUnavailableValidator,
            ];
        }

        handlers.push(
            ...validator.handlers,
        );
    }

    return handlers;
}


/* =========================================================
   13. AUTHENTICATION MIDDLEWARE RESOLUTION
========================================================= */

function resolveNewsletterAuthentication(
    definition,
) {
    switch (definition.authentication) {
        case AUTHENTICATION.PUBLIC:
            return [];

        case AUTHENTICATION.OPTIONAL:
            return [
                strictOptionalAuth,
            ];

        case AUTHENTICATION.ADMINISTRATOR:
            return [
                requireNewsletterAdministrator,

                requireNewsletterPermission(
                    definition.permission,
                ),
            ];

        default:
            throw createConfigurationError();
    }
}


/* =========================================================
   14. ROUTE AND CONTROLLER CONTRACT
========================================================= */

export function assertNewsletterRouteDefinition(
    definition,
) {
    if (
        !definition
        || typeof definition !== 'object'
        || !Object.values(METHODS).includes(
            definition.method,
        )
        || typeof definition.path !== 'string'
        || !definition.path.startsWith('/')
    ) {
        throw createConfigurationError();
    }

    const controller =
        getNewsletterControllerDefinition(
            definition.operation,
        );

    if (
        controller.method !== definition.method
        || controller.path !== definition.path
        || controller.csrfRequired
            !== definition.csrfRequired
    ) {
        throw createConfigurationError();
    }

    const administratorRequired =
        definition.authentication
            === AUTHENTICATION.ADMINISTRATOR;

    if (
        controller.administratorRequired
            !== administratorRequired
        || controller.permission
            !== definition.permission
    ) {
        throw createConfigurationError();
    }

    if (
        definition.method === METHODS.POST
        && definition.csrfRequired !== true
    ) {
        throw createConfigurationError();
    }

    return definition;
}


/* =========================================================
   15. BUILD COMPLETE MIDDLEWARE PIPELINE
========================================================= */

export function buildNewsletterRouteHandlers(
    definition,
) {
    assertNewsletterRouteDefinition(
        definition,
    );

    const handlers = [
        newsletterResponseSecurity,

        resolveNewsletterRateLimiter(
            definition.rateLimit,
        ),

        ...resolveNewsletterAuthentication(
            definition,
        ),
    ];

    if (definition.csrfRequired) {
        handlers.push(
            csrfProtection,

            requireNewsletterJson,
        );
    }

    if (definition.availability) {
        handlers.push(
            requireNewsletterAvailability(
                definition.availability,
            ),
        );
    }

    handlers.push(
        ...resolveNewsletterRouteValidators(
            definition,
        ),
    );

    handlers.push(
        getNewsletterControllerHandler(
            definition.operation,
        ),
    );

    if (
        handlers.some(
            (handler) =>
                typeof handler !== 'function',
        )
    ) {
        throw createConfigurationError();
    }

    return handlers;
}


/* =========================================================
   16. METHOD NOT ALLOWED HANDLING
========================================================= */

function createNewsletterMethodNotAllowed(
    method,
) {
    const allowedMethods =
        method === METHODS.GET
            ? ['GET', 'HEAD', 'OPTIONS']
            : ['POST', 'OPTIONS'];

    return function methodNotAllowed(
        req,
        res,
        next,
    ) {
        applyNewsletterResponseHeaders(res);

        res.setHeader(
            'Allow',

            allowedMethods.join(', '),
        );

        return next(
            new ApiError(
                405,

                'This HTTP method is not supported.',

                {
                    code:
                        ERRORS.METHOD_NOT_ALLOWED,
                },
            ),
        );
    };
}


/* =========================================================
   17. OPTIONS HANDLING

   CORS origin authorization remains the
   responsibility of the central CORS middleware.
========================================================= */

function createNewsletterOptionsHandler(
    method,
) {
    const allowedMethods =
        method === METHODS.GET
            ? ['GET', 'HEAD', 'OPTIONS']
            : ['POST', 'OPTIONS'];

    return function newsletterOptions(
        req,
        res,
    ) {
        applyNewsletterResponseHeaders(res);

        res.setHeader(
            'Allow',

            allowedMethods.join(', '),
        );

        return res.status(204).end();
    };
}


/* =========================================================
   18. REGISTER INDIVIDUAL ROUTE
========================================================= */

export function registerNewsletterRoute(
    router,
    definition,
) {
    const handlers =
        buildNewsletterRouteHandlers(
            definition,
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
            throw createConfigurationError();
    }

    router.options(
        definition.path,

        createNewsletterOptionsHandler(
            definition.method,
        ),
    );

    router.all(
        definition.path,

        createNewsletterMethodNotAllowed(
            definition.method,
        ),
    );

    return router;
}


/* =========================================================
   19. ROUTER FACTORY
========================================================= */

export function createNewsletterRouter() {
    const router =
        Router({
            caseSensitive: true,

            strict: false,

            mergeParams: false,
        });

    const registeredRoutes =
        new Set();

    for (
        const definition
        of NEWSLETTER_ROUTE_DEFINITIONS
    ) {
        /*
         * Administrative routes remain unmounted until
         * administrator authentication and permission
         * enforcement have been integrated.
         */
        if (
            definition.authentication ===
            AUTHENTICATION.ADMINISTRATOR
        ) {
            continue;
        }

        const key =
            `${definition.method} ${definition.path}`;

        if (registeredRoutes.has(key)) {
            throw createConfigurationError();
        }

        registerNewsletterRoute(
            router,

            definition,
        );

        registeredRoutes.add(key);
    }

    return router;
}


/* =========================================================
   20. ROUTE DEFINITION ACCESSORS
========================================================= */

export function getNewsletterRouteDefinitions() {
    return NEWSLETTER_ROUTE_DEFINITIONS.map(
        (definition) => ({
            ...definition,

            validators:
                definition.validators.map(
                    (group) => [...group],
                ),
        }),
    );
}


export function getNewsletterRouteDefinition(
    operation,
) {
    const definition =
        NEWSLETTER_ROUTE_DEFINITIONS.find(
            (item) =>
                item.operation === operation,
        );

    if (!definition) {
        throw createConfigurationError();
    }

    return {
        ...definition,

        validators:
            definition.validators.map(
                (group) => [...group],
            ),
    };
}


/* =========================================================
   21. VALIDATOR INTEGRATION STATUS

   Reports missing validators without exposing
   subscriber data or security credentials.
========================================================= */

export function getNewsletterValidatorStatus() {
    return NEWSLETTER_ROUTE_DEFINITIONS.map(
        (definition) => {
            const validators =
                definition.validators.map(
                    (candidates) => {
                        const resolved =
                            resolveNewsletterValidator(
                                candidates,
                            );

                        return {
                            resolved:
                                Boolean(resolved),

                            exportName:
                                resolved?.name
                                ?? null,

                            candidates:
                                [...candidates],
                        };
                    },
                );

            return {
                operation:
                    definition.operation,

                ready:
                    validators.every(
                        (item) =>
                            item.resolved,
                    ),

                validators,
            };
        },
    );
}


/* =========================================================
   22. ROUTER CONFIGURATION SUMMARY
========================================================= */

export function getNewsletterRouterConfiguration() {
    const definitions =
        getNewsletterRouteDefinitions();

    const administrativeRoutes =
        definitions.filter(
            (definition) =>
                definition.authentication
                    === AUTHENTICATION.ADMINISTRATOR,
        );

    const validatorStatus =
        getNewsletterValidatorStatus();

    return {
        mountPath:
            NEWSLETTER_ROUTER_PATH,

        apiVersion:
            NEWSLETTER_API_VERSION,

        routeCount:
            definitions.length,

        publicRouteCount:
            definitions.length
            - administrativeRoutes.length,

        administrativeRouteCount:
            administrativeRoutes.length,

        routes:
            definitions,

        validators:
            validatorStatus,

        allValidatorsAvailable:
            validatorStatus.every(
                (item) =>
                    item.ready,
            ),

        administration:
            getNewsletterRouterSecurityStatus(),

        security: {
            newsletterRateLimiter: true,

            generalRateLimiter: true,

            csrfMiddlewareOnPostRoutes: true,

            administratorAuthentication: true,

            administratorPermissionChecks: true,

            jsonContentTypeEnforcement: true,

            noStoreResponses: true,

            missingValidatorsFailClosed: true,

            methodNotAllowedHandling: true,
        },
    };
}


/* =========================================================
   23. CENTRAL ROUTER INSTANCE
========================================================= */

export const newsletterRouter =
    createNewsletterRouter();


/* =========================================================
   24. ROUTER MANAGER
========================================================= */

export const newsletterRouterManager =
    Object.freeze({
        router:
            newsletterRouter,

        createRouter:
            createNewsletterRouter,

        registerRoute:
            registerNewsletterRoute,

        getDefinitions:
            getNewsletterRouteDefinitions,

        getDefinition:
            getNewsletterRouteDefinition,

        getConfiguration:
            getNewsletterRouterConfiguration,

        getValidatorStatus:
            getNewsletterValidatorStatus,

        configureSecurity:
            configureNewsletterRouterSecurity,

        getSecurityStatus:
            getNewsletterRouterSecurityStatus,
    });


/* =========================================================
   25. DEFAULT EXPORT
========================================================= */

export default newsletterRouter;
