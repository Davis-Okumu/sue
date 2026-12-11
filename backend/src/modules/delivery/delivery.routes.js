import { Router } from 'express';

import {
    shippingConfig,
    ordersConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    authenticate,
    isCustomerAuthenticated,
} from '../../middleware/authenticate.js';

import {
    DELIVERY_CONTROLLER_OPERATIONS,

    deliveryResponseHeaders,

    getDeliveryConfigController,
    getDeliveryMethodsController,
    getDeliveryMethodController,
    checkDeliveryCoverageController,
    createDeliveryEstimateController,
    getPickupOptionsController,
    getCustomerOrderDeliveryController,
    getCustomerOrderTrackingController,
    getOrderDeliveryHistoryController,
} from './delivery.controller.js';

import {
    DeliveryValidationError,

    validateGetDeliveryConfigRequest,
    validateGetDeliveryMethodsRequest,
    validateGetDeliveryMethodRequest,
    validateCheckDeliveryCoverageRequest,
    validateCreateDeliveryEstimateRequest,
    validateGetPickupOptionsRequest,
    validateGetCustomerOrderDeliveryRequest,
    validateGetCustomerOrderTrackingRequest,
    validateGetOrderDeliveryHistoryRequest,
} from './delivery.validation.js';

/* =========================================================
   SUE — DELIVERY ROUTES

   File:
   src/modules/delivery/delivery.routes.js

   Responsibilities:
   - Delivery endpoint registration
   - Public configuration discovery
   - Feature availability enforcement
   - Customer authentication
   - Operation-specific request validation
   - Validated request attachment
   - Optional dedicated rate limiting
   - Method restrictions
   - Centralized error forwarding

   Architectural boundaries:
   - Cart owns cart shipping selection.
   - Checkout owns checkout delivery discovery.
   - Checkout owns signed checkout quotations.
   - Orders owns customer order tracking endpoints.
   - Delivery provides reusable delivery functionality.

   Global middleware:
   - General API rate limiting
   - Session management
   - Content type validation
   - Request body parsing
   - CSRF protection
   - Request deadlines
   - Centralized error handling

   These global middleware operations must not be
   duplicated within this router.
========================================================= */

/* =========================================================
   ROUTER CONFIGURATION
========================================================= */

export const DELIVERY_ROUTER_CONFIG =
    Object.freeze({
        BASE_PATH:
            '/delivery',

        VALIDATED_REQUEST_PROPERTY:
            'validatedDeliveryRequest',

        PUBLIC_CONFIGURATION:
            true,

        GLOBAL_RATE_LIMITING:
            true,

        GLOBAL_CSRF_PROTECTION:
            true,

        GUEST_ORDER_ACCESS:
            false,

        REGISTER_ORDER_TRACKING_ROUTE:
            false,
    });

/* =========================================================
   RELATIVE ROUTE PATHS

   The central API router will mount this router at:

       /api/v1/delivery

   Do not include /api/v1 or /delivery in these
   relative route definitions.
========================================================= */

export const DELIVERY_ROUTE_PATHS =
    Object.freeze({
        CONFIG:
            '/config',

        METHODS:
            '/methods',

        METHOD:
            '/method',

        COVERAGE:
            '/coverage',

        ESTIMATE:
            '/estimate',

        PICKUP_OPTIONS:
            '/pickup-options',

        ORDER_DELIVERY:
            '/orders/:id',

        DELIVERY_HISTORY:
            '/history',
    });

/* =========================================================
   ROUTER ERROR CODES
========================================================= */

export const DELIVERY_ROUTE_ERROR_CODES =
    Object.freeze({
        DELIVERY_DISABLED:
            'DELIVERY_DISABLED',

        DELIVERY_ESTIMATES_DISABLED:
            'DELIVERY_ESTIMATES_DISABLED',

        PICKUP_DISABLED:
            'PICKUP_DISABLED',

        PICKUP_LOCATION_UNAVAILABLE:
            'PICKUP_LOCATION_UNAVAILABLE',

        ORDERS_DISABLED:
            'ORDERS_DISABLED',

        CUSTOMER_AUTH_REQUIRED:
            'CUSTOMER_AUTH_REQUIRED',

        VALIDATION_FAILED:
            'DELIVERY_VALIDATION_FAILED',

        INVALID_VALIDATION_RESULT:
            'INVALID_DELIVERY_VALIDATION_RESULT',

        INVALID_ROUTE_CONFIGURATION:
            'INVALID_DELIVERY_ROUTE_CONFIGURATION',

        METHOD_NOT_ALLOWED:
            'METHOD_NOT_ALLOWED',
    });

/* =========================================================
   INTERNAL OBJECT VALIDATION
========================================================= */

function isObject(value) {
    return (
        value !== null

        && typeof value === 'object'

        && !Array.isArray(value)
    );
}

/* =========================================================
   ROUTER CONFIGURATION ERROR

   Invalid middleware configuration is an application
   startup problem rather than a client request error.
========================================================= */

function createRouteConfigurationError(
    message,
) {
    return new ApiError(
        500,

        message,

        {
            code:
                DELIVERY_ROUTE_ERROR_CODES
                    .INVALID_ROUTE_CONFIGURATION,

            isOperational:
                false,

            expose:
                false,
        },
    );
}

/* =========================================================
   FEATURE UNAVAILABLE ERROR
========================================================= */

function createFeatureUnavailableError(
    message,

    code,
) {
    return new ApiError(
        503,

        message,

        {
            code,

            isOperational:
                true,

            expose:
                true,
        },
    );
}

/* =========================================================
   INVALID VALIDATION RESULT ERROR

   A validator returning an unexpected structure is
   an internal programming error.
========================================================= */

function createInvalidValidationResultError(
    message,
) {
    return new ApiError(
        500,

        message,

        {
            code:
                DELIVERY_ROUTE_ERROR_CODES
                    .INVALID_VALIDATION_RESULT,

            isOperational:
                false,

            expose:
                false,
        },
    );
}

/* =========================================================
   CUSTOMER AUTHENTICATION ERROR
========================================================= */

function createCustomerAuthenticationError() {
    return new ApiError(
        401,

        'Please sign in to access your order delivery information.',

        {
            code:
                DELIVERY_ROUTE_ERROR_CODES
                    .CUSTOMER_AUTH_REQUIRED,

            isOperational:
                true,

            expose:
                true,
        },
    );
}

/* =========================================================
   DELIVERY FEATURE GUARD

   Public configuration discovery must not use this
   middleware.

   This guard protects operational delivery endpoints
   when shipping is disabled.
========================================================= */

export function requireDeliveryEnabled(
    _req,

    _res,

    next,
) {
    try {
        if (
            shippingConfig.enabled !== true
        ) {
            throw createFeatureUnavailableError(
                'Delivery services are currently unavailable.',

                DELIVERY_ROUTE_ERROR_CODES
                    .DELIVERY_DISABLED,
            );
        }

        return next();
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   DELIVERY ESTIMATE FEATURE GUARD
========================================================= */

export function requireDeliveryEstimatesEnabled(
    _req,

    _res,

    next,
) {
    try {
        if (
            shippingConfig.enabled !== true
        ) {
            throw createFeatureUnavailableError(
                'Delivery services are currently unavailable.',

                DELIVERY_ROUTE_ERROR_CODES
                    .DELIVERY_DISABLED,
            );
        }

        if (
            shippingConfig.estimatesEnabled
            !== true
        ) {
            throw createFeatureUnavailableError(
                'Delivery estimates are currently unavailable.',

                DELIVERY_ROUTE_ERROR_CODES
                    .DELIVERY_ESTIMATES_DISABLED,
            );
        }

        return next();
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   PICKUP FEATURE GUARD

   Pickup requires:
   - Shipping enabled
   - Pickup enabled
   - A configured pickup location

   This guard does not establish pickup capacity,
   operating hours or verified fulfillment.
========================================================= */

export function requireDeliveryPickupEnabled(
    _req,

    _res,

    next,
) {
    try {
        if (
            shippingConfig.enabled !== true
        ) {
            throw createFeatureUnavailableError(
                'Delivery services are currently unavailable.',

                DELIVERY_ROUTE_ERROR_CODES
                    .DELIVERY_DISABLED,
            );
        }

        if (
            shippingConfig.pickupEnabled
            !== true
        ) {
            throw createFeatureUnavailableError(
                'Customer pickup is currently unavailable.',

                DELIVERY_ROUTE_ERROR_CODES
                    .PICKUP_DISABLED,
            );
        }

        if (
            typeof shippingConfig.pickupLocation
            !== 'string'

            || !shippingConfig.pickupLocation.trim()
        ) {
            throw createFeatureUnavailableError(
                'A customer pickup location has not been configured.',

                DELIVERY_ROUTE_ERROR_CODES
                    .PICKUP_LOCATION_UNAVAILABLE,
            );
        }

        return next();
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   ORDER DELIVERY FEATURE GUARD

   Historical order delivery information must not
   depend on current shipping availability.

   Customers should retain access to existing order
   delivery records when new shipping operations
   have been disabled.

   Order services themselves must remain enabled.
========================================================= */

export function requireOrderDeliveryEnabled(
    _req,

    _res,

    next,
) {
    try {
        if (
            ordersConfig.enabled !== true
        ) {
            throw createFeatureUnavailableError(
                'Order services are currently unavailable.',

                DELIVERY_ROUTE_ERROR_CODES
                    .ORDERS_DISABLED,
            );
        }

        return next();
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   AUTHENTICATED CUSTOMER GUARD

   This middleware must run after authenticate.

   The authentication middleware establishes the
   trusted customer identity.

   Never derive customer identity from:
   - req.body.customerId
   - req.query.customerId
   - req.params.customerId
   - An order number
   - A tracking number
   - A guest cart token
========================================================= */

export function requireAuthenticatedDeliveryCustomer(
    req,

    _res,

    next,
) {
    try {
        if (
            !isCustomerAuthenticated(req)
        ) {
            throw createCustomerAuthenticationError();
        }

        return next();
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   VALIDATION ERROR DETAILS

   Expose only recognized validation issue fields.

   Never include:
   - Raw request bodies
   - Authentication information
   - Session data
   - Stack traces
   - Internal database records
========================================================= */

function sanitizeValidationDetails(
    details,
) {
    if (!Array.isArray(details)) {
        return [];
    }

    return details
        .slice(0, 50)

        .filter(isObject)

        .map((issue) => {
            const result = {};

            if (
                typeof issue.field === 'string'
            ) {
                result.field =
                    issue.field.slice(0, 200);
            }

            if (
                typeof issue.path === 'string'
            ) {
                result.path =
                    issue.path.slice(0, 200);
            } else if (
                Array.isArray(issue.path)
            ) {
                result.path =
                    issue.path
                        .slice(0, 20)

                        .filter(
                            (part) =>
                                typeof part === 'string'

                                || Number.isSafeInteger(part),
                        )

                        .map(
                            (part) =>
                                typeof part === 'string'

                                    ? part.slice(0, 100)

                                    : part,
                        );
            }

            if (
                typeof issue.code === 'string'
            ) {
                result.code =
                    issue.code.slice(0, 100);
            }

            if (
                typeof issue.message === 'string'
            ) {
                result.message =
                    issue.message.slice(0, 500);
            }

            return result;
        });
}

/* =========================================================
   VALIDATION ERROR NORMALIZATION

   DeliveryValidationError extends Error rather than
   ApiError.

   Convert recognized validation errors to the
   application's centralized API error format.

   Unknown errors remain unchanged.
========================================================= */

export function normalizeDeliveryRouteError(
    error,
) {
    if (
        error instanceof ApiError
    ) {
        return error;
    }

    if (
        error instanceof DeliveryValidationError
    ) {
        const statusCode =
            Number.isInteger(error.statusCode)

                && error.statusCode >= 400

                && error.statusCode <= 499

                ? error.statusCode

                : 422;

        const code =
            typeof error.code === 'string'

                && /^[A-Z][A-Z0-9_]{0,99}$/
                    .test(error.code)

                ? error.code

                : DELIVERY_ROUTE_ERROR_CODES
                    .VALIDATION_FAILED;

        return new ApiError(
            statusCode,

            error.message,

            {
                code,

                details:
                    sanitizeValidationDetails(
                        error.details,
                    ),

                isOperational:
                    true,

                expose:
                    true,
            },
        );
    }

    return error;
}

/* =========================================================
   VALIDATION SOURCE EXTRACTION

   The full-request validators receive the original
   Express request sections.

   Do not mutate req.query because Express may expose
   it through a getter.

   Validation results are attached separately.
========================================================= */

function createDeliveryValidationInput(req) {
    return {
        params:
            req.params ?? {},

        query:
            req.query ?? {},

        body:
            req.body ?? {},
    };
}

/* =========================================================
   VALIDATED REQUEST RESULT CHECK

   All full-request validators must return:

   {
       params: {},
       query: {},
       body: {}
   }

   The contents may already have been transformed
   by Zod.

   Do not replace transformed values with raw
   request values.
========================================================= */

function assertValidatedDeliveryResult(
    validated,
) {
    if (!isObject(validated)) {
        throw createInvalidValidationResultError(
            'The delivery validator returned an invalid request structure.',
        );
    }

    for (
        const source
        of ['params', 'query', 'body']
    ) {
        if (
            !isObject(validated[source])
        ) {
            throw createInvalidValidationResultError(
                `The delivery validator returned an invalid ${source} structure.`,
            );
        }
    }

    return validated;
}

/* =========================================================
   VALIDATED REQUEST ATTACHMENT

   This is the exact interface consumed by
   delivery.controller.js.

   {
       operation: 'deliveryMethods',
       params: {},
       query: {},
       body: {}
   }
========================================================= */

function attachValidatedDeliveryRequest(
    req,

    operation,

    validated,
) {
    assertValidatedDeliveryResult(
        validated,
    );

    const result =
        Object.freeze({
            operation,

            params:
                validated.params,

            query:
                validated.query,

            body:
                validated.body,
        });

    req[
        DELIVERY_ROUTER_CONFIG
            .VALIDATED_REQUEST_PROPERTY
    ] = result;

    return result;
}

/* =========================================================
   VALIDATION MIDDLEWARE FACTORY

   Each route supplies:
   - A controller operation identifier
   - Its corresponding full-request validator

   Validation is performed before the controller
   receives the request.
========================================================= */

export function createDeliveryValidationMiddleware(
    operation,

    validator,
) {
    if (
        !Object.values(
            DELIVERY_CONTROLLER_OPERATIONS,
        ).includes(operation)
    ) {
        throw createRouteConfigurationError(
            `Unsupported delivery operation: ${operation}.`,
        );
    }

    if (
        typeof validator !== 'function'
    ) {
        throw createRouteConfigurationError(
            `A validator is required for delivery operation: ${operation}.`,
        );
    }

    return function validateDeliveryRouteRequest(
        req,

        _res,

        next,
    ) {
        try {
            /*
             * Prevent stale validation data from a
             * previous middleware operation from
             * being consumed by the controller.
             */

            delete req[
                DELIVERY_ROUTER_CONFIG
                    .VALIDATED_REQUEST_PROPERTY
            ];

            const input =
                createDeliveryValidationInput(
                    req,
                );

            const validated =
                validator(input);

            attachValidatedDeliveryRequest(
                req,

                operation,

                validated,
            );

            return next();
        } catch (error) {
            return next(
                normalizeDeliveryRouteError(
                    error,
                ),
            );
        }
    };
}

/* =========================================================
   OPERATION-SPECIFIC VALIDATION MIDDLEWARE
========================================================= */

export const validateDeliveryConfigRoute =
    createDeliveryValidationMiddleware(
        DELIVERY_CONTROLLER_OPERATIONS
            .CONFIG,

        validateGetDeliveryConfigRequest,
    );

export const validateDeliveryMethodsRoute =
    createDeliveryValidationMiddleware(
        DELIVERY_CONTROLLER_OPERATIONS
            .METHODS,

        validateGetDeliveryMethodsRequest,
    );

export const validateDeliveryMethodRoute =
    createDeliveryValidationMiddleware(
        DELIVERY_CONTROLLER_OPERATIONS
            .METHOD,

        validateGetDeliveryMethodRequest,
    );

export const validateDeliveryCoverageRoute =
    createDeliveryValidationMiddleware(
        DELIVERY_CONTROLLER_OPERATIONS
            .COVERAGE,

        validateCheckDeliveryCoverageRequest,
    );

export const validateDeliveryEstimateRoute =
    createDeliveryValidationMiddleware(
        DELIVERY_CONTROLLER_OPERATIONS
            .ESTIMATE,

        validateCreateDeliveryEstimateRequest,
    );

export const validateDeliveryPickupOptionsRoute =
    createDeliveryValidationMiddleware(
        DELIVERY_CONTROLLER_OPERATIONS
            .PICKUP_OPTIONS,

        validateGetPickupOptionsRequest,
    );

export const validateCustomerOrderDeliveryRoute =
    createDeliveryValidationMiddleware(
        DELIVERY_CONTROLLER_OPERATIONS
            .ORDER_DELIVERY,

        validateGetCustomerOrderDeliveryRequest,
    );

export const validateCustomerOrderTrackingRoute =
    createDeliveryValidationMiddleware(
        DELIVERY_CONTROLLER_OPERATIONS
            .ORDER_TRACKING,

        validateGetCustomerOrderTrackingRequest,
    );

export const validateOrderDeliveryHistoryRoute =
    createDeliveryValidationMiddleware(
        DELIVERY_CONTROLLER_OPERATIONS
            .DELIVERY_HISTORY,

        validateGetOrderDeliveryHistoryRequest,
    );

/* =========================================================
   OPTIONAL RATE LIMITER CONFIGURATION

   The application already applies general API
   rate limiting.

   Dedicated Delivery rate limiters may be supplied
   when separate policies become available.

   Do not reuse generalRateLimiter here because
   that would count the same request twice.
========================================================= */

function resolveOptionalRateLimiter(
    limiter,

    name,
) {
    if (limiter == null) {
        return [];
    }

    if (
        typeof limiter !== 'function'
    ) {
        throw createRouteConfigurationError(
            `The ${name} delivery rate limiter must be a middleware function.`,
        );
    }

    return [
        limiter,
    ];
}

/* =========================================================
   RATE LIMITER OPTIONS

   publicRateLimiter:
       Optional public discovery limiter.

   coverageRateLimiter:
       Optional coverage evaluation limiter.

   estimateRateLimiter:
       Optional delivery estimate limiter.

   customerRateLimiter:
       Optional authenticated customer limiter.

   All default to null because the current
   application already provides general rate
   limiting.
========================================================= */

function resolveDeliveryRateLimiters(
    options = {},
) {
    if (!isObject(options)) {
        throw createRouteConfigurationError(
            'Delivery router options must be an object.',
        );
    }

    return {
        public:
            resolveOptionalRateLimiter(
                options.publicRateLimiter,

                'public',
            ),

        coverage:
            resolveOptionalRateLimiter(
                options.coverageRateLimiter,

                'coverage',
            ),

        estimate:
            resolveOptionalRateLimiter(
                options.estimateRateLimiter,

                'estimate',
            ),

        customer:
            resolveOptionalRateLimiter(
                options.customerRateLimiter,

                'customer',
            ),
    };
}

/* =========================================================
   METHOD NOT ALLOWED MIDDLEWARE

   Return HTTP 405 for unsupported methods on known
   Delivery paths.

   Unknown paths remain the responsibility of the
   application's centralized not-found middleware.
========================================================= */

export function createDeliveryMethodNotAllowed(
    allowedMethods,
) {
    if (
        !Array.isArray(allowedMethods)

        || allowedMethods.length === 0
    ) {
        throw createRouteConfigurationError(
            'Allowed delivery HTTP methods must be configured.',
        );
    }

    const methods =
        new Set(
            allowedMethods.map(
                (method) =>
                    String(method).toUpperCase(),
            ),
        );

    if (
        methods.has('GET')
    ) {
        methods.add('HEAD');
    }

    methods.add('OPTIONS');

    const allowHeader =
        [...methods].join(', ');

    return function deliveryMethodNotAllowed(
        req,

        res,

        next,
    ) {
        try {
            /*
             * CORS middleware normally handles
             * preflight requests globally.
             *
             * Preserve OPTIONS support if a request
             * reaches this router.
             */

            if (
                req.method === 'OPTIONS'
            ) {
                res.set(
                    'Allow',

                    allowHeader,
                );

                return res
                    .status(204)
                    .end();
            }

            res.set(
                'Allow',

                allowHeader,
            );

            return next(
                new ApiError(
                    405,

                    'The requested HTTP method is not supported by this delivery endpoint.',

                    {
                        code:
                            DELIVERY_ROUTE_ERROR_CODES
                                .METHOD_NOT_ALLOWED,

                        isOperational:
                            true,

                        expose:
                            true,
                    },
                ),
            );
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   REUSABLE CUSTOMER ORDER DELIVERY HANDLERS

   This handler chain can be reused by the Orders
   module if necessary.

   The router below uses the same chain for the
   dedicated Delivery order endpoint.
========================================================= */

export function createCustomerOrderDeliveryHandlers({
    customerRateLimiter = null,
} = {}) {
    const rateLimiters =
        resolveOptionalRateLimiter(
            customerRateLimiter,

            'customer order delivery',
        );

    return [
        deliveryResponseHeaders,

        authenticate,

        requireAuthenticatedDeliveryCustomer,

        ...rateLimiters,

        requireOrderDeliveryEnabled,

        validateCustomerOrderDeliveryRoute,

        getCustomerOrderDeliveryController,
    ];
}

/* =========================================================
   REUSABLE CUSTOMER ORDER TRACKING HANDLERS

   Existing frontend endpoint:

       GET /api/v1/account/orders/:id/tracking

   This handler chain is exported for the future
   Orders router.

   It is deliberately not registered as a separate
   Delivery tracking endpoint.

   The route parameter must be named :id.
========================================================= */

export function createCustomerOrderTrackingHandlers({
    customerRateLimiter = null,
} = {}) {
    const rateLimiters =
        resolveOptionalRateLimiter(
            customerRateLimiter,

            'customer order tracking',
        );

    return [
        deliveryResponseHeaders,

        authenticate,

        requireAuthenticatedDeliveryCustomer,

        ...rateLimiters,

        requireOrderDeliveryEnabled,

        validateCustomerOrderTrackingRoute,

        getCustomerOrderTrackingController,
    ];
}

/* =========================================================
   REUSABLE CUSTOMER DELIVERY HISTORY HANDLERS
========================================================= */

export function createCustomerDeliveryHistoryHandlers({
    customerRateLimiter = null,
} = {}) {
    const rateLimiters =
        resolveOptionalRateLimiter(
            customerRateLimiter,

            'customer delivery history',
        );

    return [
        deliveryResponseHeaders,

        authenticate,

        requireAuthenticatedDeliveryCustomer,

        ...rateLimiters,

        requireOrderDeliveryEnabled,

        validateOrderDeliveryHistoryRoute,

        getOrderDeliveryHistoryController,
    ];
}

/* =========================================================
   DELIVERY ROUTER FACTORY

   Allows dedicated rate-limiting middleware to be
   injected without modifying route definitions.

   The default router requires no additional
   middleware configuration.
========================================================= */

export function createDeliveryRouter(
    options = {},
) {
    const router =
        Router({
            caseSensitive:
                true,

            strict:
                false,

            mergeParams:
                false,
        });

    const rateLimiters =
        resolveDeliveryRateLimiters(
            options,
        );

    /* =====================================================
       DELIVERY RESPONSE HEADERS

       Apply before feature guards, authentication
       and validation.

       Global middleware still executes before
       requests reach this router.
    ===================================================== */

    router.use(
        deliveryResponseHeaders,
    );

    /* =====================================================
       PUBLIC DELIVERY CONFIGURATION

       GET /api/v1/delivery/config

       No shipping feature guard.

       The frontend must be able to discover disabled
       features without receiving a 503 response.
    ===================================================== */

    router.get(
        DELIVERY_ROUTE_PATHS.CONFIG,

        ...rateLimiters.public,

        validateDeliveryConfigRoute,

        getDeliveryConfigController,
    );

    /* =====================================================
       PUBLIC DELIVERY METHODS

       GET /api/v1/delivery/methods

       Optional destination and currency filters are
       processed by the existing validation schema.

       This endpoint does not replace:

           GET /api/v1/checkout/delivery-methods
    ===================================================== */

    router.get(
        DELIVERY_ROUTE_PATHS.METHODS,

        ...rateLimiters.public,

        requireDeliveryEnabled,

        validateDeliveryMethodsRoute,

        getDeliveryMethodsController,
    );

    /* =====================================================
       PUBLIC DELIVERY METHOD DETAILS

       GET /api/v1/delivery/method

       Selection is supplied through query parameters.

       Examples:

           ?deliveryMethodId=1

           ?deliveryMethodCode=standard

       Exactly one method identifier is permitted.
    ===================================================== */

    router.get(
        DELIVERY_ROUTE_PATHS.METHOD,

        ...rateLimiters.public,

        requireDeliveryEnabled,

        validateDeliveryMethodRoute,

        getDeliveryMethodController,
    );

    /* =====================================================
       PUBLIC DESTINATION COVERAGE

       POST /api/v1/delivery/coverage

       This operation evaluates destination
       compatibility.

       It does not establish guaranteed coverage
       or final delivery availability.

       Global CSRF protection remains applicable.
    ===================================================== */

    router.post(
        DELIVERY_ROUTE_PATHS.COVERAGE,

        ...rateLimiters.coverage,

        requireDeliveryEnabled,

        validateDeliveryCoverageRoute,

        checkDeliveryCoverageController,
    );

    /* =====================================================
       PUBLIC DELIVERY ESTIMATE

       POST /api/v1/delivery/estimate

       Returns provisional delivery pricing.

       Does not:
       - Modify a cart
       - Persist a checkout quotation
       - Reserve delivery capacity
       - Create an order
       - Create a shipment

       Global CSRF protection remains applicable.
    ===================================================== */

    router.post(
        DELIVERY_ROUTE_PATHS.ESTIMATE,

        ...rateLimiters.estimate,

        requireDeliveryEstimatesEnabled,

        validateDeliveryEstimateRoute,

        createDeliveryEstimateController,
    );

    /* =====================================================
       PUBLIC PICKUP OPTIONS

       GET /api/v1/delivery/pickup-options

       Pickup options are based on the configured
       pickup location.

       Disabled pickup discovery is delegated to
       the service so that it can return its
       supported disabled-state response.

       The strict requireDeliveryPickupEnabled
       middleware remains available for future
       operations that require actual pickup
       availability.
    ===================================================== */

    router.get(
        DELIVERY_ROUTE_PATHS.PICKUP_OPTIONS,

        ...rateLimiters.public,

        validateDeliveryPickupOptionsRoute,

        getPickupOptionsController,
    );

    /* =====================================================
       AUTHENTICATED CUSTOMER ORDER DELIVERY

       GET /api/v1/delivery/orders/:id

       The route parameter is named :id because
       the validation schema transforms it into:

           { orderId: '...' }

       or:

           { orderNumber: '...' }

       Customer identity comes exclusively from
       the authenticated session.

       Historical delivery information remains
       accessible when current shipping is disabled,
       provided order services remain enabled.
    ===================================================== */

    router.get(
        DELIVERY_ROUTE_PATHS.ORDER_DELIVERY,

        authenticate,

        requireAuthenticatedDeliveryCustomer,

        ...rateLimiters.customer,

        requireOrderDeliveryEnabled,

        validateCustomerOrderDeliveryRoute,

        getCustomerOrderDeliveryController,
    );

    /* =====================================================
       AUTHENTICATED CUSTOMER DELIVERY HISTORY

       GET /api/v1/delivery/history

       Supports validated pagination.

       The repository must scope all records to
       the authenticated customer.
    ===================================================== */

    router.get(
        DELIVERY_ROUTE_PATHS.DELIVERY_HISTORY,

        authenticate,

        requireAuthenticatedDeliveryCustomer,

        ...rateLimiters.customer,

        requireOrderDeliveryEnabled,

        validateOrderDeliveryHistoryRoute,

        getOrderDeliveryHistoryController,
    );

    /* =====================================================
       ORDER TRACKING ENDPOINT OWNERSHIP

       Do not register:

           /delivery/orders/:id/tracking

       The existing frontend expects:

           /account/orders/:id/tracking

       The future Orders router may import:

           createCustomerOrderTrackingHandlers()

       This avoids duplicate endpoint ownership.
    ===================================================== */

    /* =====================================================
       HTTP METHOD RESTRICTIONS

       Register after supported route handlers.

       GET routes automatically support HEAD
       through Express.
    ===================================================== */

    router.all(
        DELIVERY_ROUTE_PATHS.CONFIG,

        createDeliveryMethodNotAllowed([
            'GET',
        ]),
    );

    router.all(
        DELIVERY_ROUTE_PATHS.METHODS,

        createDeliveryMethodNotAllowed([
            'GET',
        ]),
    );

    router.all(
        DELIVERY_ROUTE_PATHS.METHOD,

        createDeliveryMethodNotAllowed([
            'GET',
        ]),
    );

    router.all(
        DELIVERY_ROUTE_PATHS.COVERAGE,

        createDeliveryMethodNotAllowed([
            'POST',
        ]),
    );

    router.all(
        DELIVERY_ROUTE_PATHS.ESTIMATE,

        createDeliveryMethodNotAllowed([
            'POST',
        ]),
    );

    router.all(
        DELIVERY_ROUTE_PATHS.PICKUP_OPTIONS,

        createDeliveryMethodNotAllowed([
            'GET',
        ]),
    );

    router.all(
        DELIVERY_ROUTE_PATHS.ORDER_DELIVERY,

        createDeliveryMethodNotAllowed([
            'GET',
        ]),
    );

    router.all(
        DELIVERY_ROUTE_PATHS.DELIVERY_HISTORY,

        createDeliveryMethodNotAllowed([
            'GET',
        ]),
    );

    /* =====================================================
       ROUTER ERROR NORMALIZATION

       Normalize recognized Delivery validation
       errors raised inside service operations.

       Do not send error responses here.

       Forward all errors to the application's
       centralized error handler.
    ===================================================== */

    router.use(
        (
            error,

            _req,

            _res,

            next,
        ) => {
            return next(
                normalizeDeliveryRouteError(
                    error,
                ),
            );
        },
    );

    /* =====================================================
       UNKNOWN DELIVERY ENDPOINTS

       Do not install a router-wide 404 handler.

       Unknown routes must fall through to the
       application's centralized not-found middleware.
    ===================================================== */

    return router;
}

/* =========================================================
   DELIVERY ROUTE CONFIGURATION SUMMARY

   Internal configuration helper.

   This is not an additional public API endpoint.
========================================================= */

export function getDeliveryRouteConfiguration() {
    return {
        basePath:
            DELIVERY_ROUTER_CONFIG.BASE_PATH,

        configurationDiscovery:
            true,

        shippingEnabled:
            shippingConfig.enabled === true,

        estimatesEnabled:
            shippingConfig.enabled === true

            && shippingConfig.estimatesEnabled
            === true,

        pickupEnabled:
            shippingConfig.enabled === true

            && shippingConfig.pickupEnabled
            === true,

        pickupLocationConfigured:
            typeof shippingConfig.pickupLocation
            === 'string'

            && shippingConfig.pickupLocation
                .trim().length > 0,

        ordersEnabled:
            ordersConfig.enabled === true,

        customerDeliveryAccess:
            ordersConfig.enabled === true,

        guestOrderAccess:
            false,

        globalRateLimiting:
            true,

        globalCsrfProtection:
            true,

        orderTrackingOwnedByOrders:
            true,

        routes:
        {
            ...DELIVERY_ROUTE_PATHS,
        },
    };
}

/* =========================================================
   DEFAULT DELIVERY ROUTER

   The central API router will import this instance
   during Step 29.6.

   No dedicated rate limiters are configured by
   default because the existing application-level
   rate limiter already protects these endpoints.
========================================================= */

export const deliveryRouter =
    createDeliveryRouter();

export default deliveryRouter;
