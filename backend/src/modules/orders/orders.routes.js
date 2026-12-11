import {
    Router,
} from 'express';

import {
    ordersConfig,
    checkoutConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    authenticate,
    isCustomerAuthenticated,
} from '../../middleware/authenticate.js';

import {
    ORDERS_CONTROLLER_OPERATIONS,
    ordersResponseHeaders,
    createOrderController,
    getCustomerOrdersController,
    getCustomerOrderController,
    getCustomerOrderTrackingController,
    cancelOrderController,
} from './orders.controller.js';

import {
    validateCreateOrder,
    validateGetCustomerOrders,
    validateGetCustomerOrder,
    validateGetCustomerOrderTracking,
    validateCancelOrder,
} from './orders.validation.js';

import {
    accountOrderPaymentsRouter,
} from '../payments/payments.routes.js';

/* =========================================================
   SUE — ORDERS ROUTES

   File:
   src/modules/orders/orders.routes.js

   Public API endpoints:

   POST /orders

   GET  /account/orders

   GET  /account/orders/:id

   GET  /account/orders/:id/tracking

   POST /account/orders/:id/cancel

   Responsibilities:
   - Register Orders endpoints
   - Enforce customer authentication
   - Apply Orders feature guards
   - Apply private response headers
   - Execute request validation
   - Reconcile validated request operations
   - Preserve transformed route identifiers
   - Preserve validated idempotency keys
   - Support optional dedicated rate limiting
   - Forward errors to centralized error handling

   Global middleware:
   - General API rate limiting
   - Customer session handling
   - CSRF protection
   - Request deadlines
   - Request identification
   - Centralized error handling

   These global middleware components are not
   duplicated within this module.
========================================================= */

/* =========================================================
   ROUTER CONFIGURATION
========================================================= */

export const ORDERS_ROUTER_CONFIG =
    Object.freeze({
        ORDERS_BASE_PATH:
            '/orders',

        CUSTOMER_ORDERS_BASE_PATH:
            '/account/orders',

        VALIDATED_REQUEST_PROPERTY:
            'validatedOrdersRequest',

        IDEMPOTENCY_HEADER:
            'idempotency-key',

        AUTHENTICATION_REQUIRED:
            true,

        GUEST_ORDER_CREATION_SUPPORTED:
            false,

        GUEST_ORDER_ACCESS_SUPPORTED:
            false,

        GLOBAL_RATE_LIMITING_INHERITED:
            true,

        GLOBAL_CSRF_PROTECTION_INHERITED:
            true,

        PRIVATE_RESPONSE_HEADERS:
            true,
    });

/* =========================================================
   ROUTE PATHS

   Paths are relative to their respective
   central router mount points.
========================================================= */

export const ORDERS_ROUTE_PATHS =
    Object.freeze({
        CREATE_ORDER:
            '/',

        CUSTOMER_ORDERS:
            '/',

        CUSTOMER_ORDER:
            '/:id',

        ORDER_TRACKING:
            '/:id/tracking',

        CANCEL_ORDER:
            '/:id/cancel',
    });

/* =========================================================
   VALIDATION OPERATIONS

   These values correspond to the recovered
   Step 30.2 validation operation definitions.

   The controller operation constants must
   use these same values.
========================================================= */

export const ORDERS_ROUTE_OPERATIONS =
    Object.freeze({
        CREATE_ORDER:
            'createOrder',

        ORDER_HISTORY:
            'orderHistory',

        ORDER_DETAILS:
            'orderDetails',

        ORDER_TRACKING:
            'orderTracking',

        CANCEL_ORDER:
            'cancelOrder',
    });

/* =========================================================
   ROUTE ERROR CODES
========================================================= */

export const ORDERS_ROUTE_ERROR_CODES =
    Object.freeze({
        AUTH_REQUIRED:
            'AUTH_REQUIRED',

        ORDERS_DISABLED:
            'ORDERS_DISABLED',

        CHECKOUT_DISABLED:
            'CHECKOUT_DISABLED',

        ORDER_CREATION_DISABLED:
            'ORDER_CREATION_DISABLED',

        ORDER_CANCELLATION_DISABLED:
            'ORDER_CANCELLATION_DISABLED',

        ORDER_TRACKING_DISABLED:
            'ORDER_TRACKING_DISABLED',

        INVALID_ROUTER_CONFIGURATION:
            'INVALID_ORDERS_ROUTER_CONFIGURATION',

        VALIDATION_OPERATION_MISMATCH:
            'ORDERS_VALIDATION_OPERATION_MISMATCH',

        VALIDATED_REQUEST_REQUIRED:
            'VALIDATED_ORDERS_REQUEST_REQUIRED',

        INVALID_VALIDATED_REQUEST:
            'INVALID_VALIDATED_ORDERS_REQUEST',

        INVALID_ORDER_IDENTIFIER:
            'INVALID_ORDER_IDENTIFIER',

        IDEMPOTENCY_KEY_REQUIRED:
            'IDEMPOTENCY_KEY_REQUIRED',

        INVALID_IDEMPOTENCY_KEY:
            'INVALID_IDEMPOTENCY_KEY',

        METHOD_NOT_ALLOWED:
            'METHOD_NOT_ALLOWED',
    });

/* =========================================================
   ROUTE ERROR CLASS
========================================================= */

export class OrdersRouteError extends ApiError {
    constructor(
        message,

        code,

        statusCode = 500,

        details = null,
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
            'OrdersRouteError';
    }
}

/* =========================================================
   GENERIC OBJECT CHECK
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
========================================================= */

function createRouterConfigurationError(
    message,
) {
    return new OrdersRouteError(
        message,

        ORDERS_ROUTE_ERROR_CODES
            .INVALID_ROUTER_CONFIGURATION,

        500,
    );
}

/* =========================================================
   MIDDLEWARE VALIDATION

   Invalid middleware configuration must fail
   during router construction rather than
   silently omitting a security middleware.
========================================================= */

function requireMiddleware(
    middleware,

    name,
) {
    if (
        typeof middleware !== 'function'
    ) {
        throw createRouterConfigurationError(
            `${name} must be an Express middleware function.`,
        );
    }

    return middleware;
}

/* =========================================================
   OPTIONAL MIDDLEWARE VALIDATION
========================================================= */

function resolveOptionalMiddleware(
    middleware,

    name,
) {
    if (
        middleware === null

        || middleware === undefined
    ) {
        return [];
    }

    return [
        requireMiddleware(
            middleware,

            name,
        ),
    ];
}

/* =========================================================
   CONTROLLER OPERATION COMPATIBILITY

   Detect mismatched operation identifiers
   during router construction.

   Do not rewrite the operation identifiers
   produced by the validation middleware.
========================================================= */

export function assertOrdersControllerCompatibility() {
    const expectedOperations = {
        CREATE_ORDER:
            ORDERS_ROUTE_OPERATIONS
                .CREATE_ORDER,

        CUSTOMER_ORDERS:
            ORDERS_ROUTE_OPERATIONS
                .ORDER_HISTORY,

        CUSTOMER_ORDER:
            ORDERS_ROUTE_OPERATIONS
                .ORDER_DETAILS,

        ORDER_TRACKING:
            ORDERS_ROUTE_OPERATIONS
                .ORDER_TRACKING,

        CANCEL_ORDER:
            ORDERS_ROUTE_OPERATIONS
                .CANCEL_ORDER,
    };

    for (
        const [key, expectedValue]

        of Object.entries(
            expectedOperations,
        )
    ) {
        const actualValue =
            ORDERS_CONTROLLER_OPERATIONS[key];

        if (
            actualValue !== expectedValue
        ) {
            throw createRouterConfigurationError(
                `Orders controller operation ${key} must be "${expectedValue}".`,
            );
        }
    }

    return true;
}

/* =========================================================
   REQUIRED ROUTER DEPENDENCIES
========================================================= */

function assertOrdersRouterDependencies() {
    const dependencies = {
        authenticate,

        ordersResponseHeaders,

        validateCreateOrder,

        validateGetCustomerOrders,

        validateGetCustomerOrder,

        validateGetCustomerOrderTracking,

        validateCancelOrder,

        createOrderController,

        getCustomerOrdersController,

        getCustomerOrderController,

        getCustomerOrderTrackingController,

        cancelOrderController,
    };

    for (
        const [name, middleware]

        of Object.entries(
            dependencies,
        )
    ) {
        requireMiddleware(
            middleware,

            name,
        );
    }

    assertOrdersControllerCompatibility();

    return true;
}

/* =========================================================
   ORDERS FEATURE GUARD

   Applies to all Orders endpoints.

   Historical order retrieval must not depend
   on checkout, shipping, coupons or payment
   initiation being enabled.
========================================================= */

export function requireOrdersEnabled(
    _req,

    _res,

    next,
) {
    if (
        ordersConfig.enabled !== true
    ) {
        return next(
            new OrdersRouteError(
                'Order services are currently unavailable.',

                ORDERS_ROUTE_ERROR_CODES
                    .ORDERS_DISABLED,

                503,
            ),
        );
    }

    return next();
}

/* =========================================================
   ORDER CREATION FEATURE GUARD

   New order creation requires:

   - Orders enabled
   - Checkout enabled
   - Order creation enabled

   This guard does not establish that final
   order creation is operational.

   All service-level integration guards
   remain mandatory.
========================================================= */

export function requireOrderCreationEnabled(
    _req,

    _res,

    next,
) {
    if (
        ordersConfig.enabled !== true
    ) {
        return next(
            new OrdersRouteError(
                'Order services are currently unavailable.',

                ORDERS_ROUTE_ERROR_CODES
                    .ORDERS_DISABLED,

                503,
            ),
        );
    }

    if (
        checkoutConfig.enabled !== true
    ) {
        return next(
            new OrdersRouteError(
                'Checkout is currently unavailable.',

                ORDERS_ROUTE_ERROR_CODES
                    .CHECKOUT_DISABLED,

                503,
            ),
        );
    }

    if (
        ordersConfig.creationEnabled !== true
    ) {
        return next(
            new OrdersRouteError(
                'New order creation is currently unavailable.',

                ORDERS_ROUTE_ERROR_CODES
                    .ORDER_CREATION_DISABLED,

                503,
            ),
        );
    }

    return next();
}

/* =========================================================
   ORDER CANCELLATION FEATURE GUARD

   Cancellation is independent of whether
   new checkout transactions are enabled.

   If a cancellation feature flag exists,
   respect an explicitly disabled value.

   Otherwise, cancellation availability
   remains controlled by the Orders service.
========================================================= */

export function requireOrderCancellationEnabled(
    _req,

    _res,

    next,
) {
    if (
        ordersConfig.enabled !== true
    ) {
        return next(
            new OrdersRouteError(
                'Order services are currently unavailable.',

                ORDERS_ROUTE_ERROR_CODES
                    .ORDERS_DISABLED,

                503,
            ),
        );
    }

    if (
        ordersConfig.cancellationEnabled === false
    ) {
        return next(
            new OrdersRouteError(
                'Order cancellation is currently unavailable.',

                ORDERS_ROUTE_ERROR_CODES
                    .ORDER_CANCELLATION_DISABLED,

                503,
            ),
        );
    }

    return next();
}

/* =========================================================
   ORDER TRACKING FEATURE GUARD

   Stored tracking information must remain
   accessible independently of:

   - Shipping estimates
   - New delivery quotations
   - Carrier integrations
   - Live tracking integrations

   Any explicit Orders tracking restriction
   is preserved.
========================================================= */

export function requireOrderTrackingEnabled(
    _req,

    _res,

    next,
) {
    if (
        ordersConfig.enabled !== true
    ) {
        return next(
            new OrdersRouteError(
                'Order services are currently unavailable.',

                ORDERS_ROUTE_ERROR_CODES
                    .ORDERS_DISABLED,

                503,
            ),
        );
    }

    if (
        ordersConfig.trackingEnabled === false
    ) {
        return next(
            new OrdersRouteError(
                'Order tracking is currently unavailable.',

                ORDERS_ROUTE_ERROR_CODES
                    .ORDER_TRACKING_DISABLED,

                503,
            ),
        );
    }

    return next();
}

/* =========================================================
   AUTHENTICATED CUSTOMER GUARD

   This middleware runs after authenticate.

   Authentication must already have resolved
   and verified the customer's session.

   Never derive customer ownership from:
   - Request body
   - Request query
   - Route parameters
   - Arbitrary customer headers
========================================================= */

export function requireAuthenticatedOrdersCustomer(
    req,

    _res,

    next,
) {
    if (
        !isCustomerAuthenticated(req)
    ) {
        return next(
            new OrdersRouteError(
                'Please sign in to access your orders.',

                ORDERS_ROUTE_ERROR_CODES
                    .AUTH_REQUIRED,

                401,
            ),
        );
    }

    return next();
}

/* =========================================================
   IDEMPOTENCY HEADER EXTRACTION

   Node.js normalizes HTTP header names
   to lowercase.

   Reject duplicate Idempotency-Key headers
   rather than allowing ambiguous mutation
   identifiers.

   Semantic validation of the key remains
   the responsibility of orders.validation.js.
========================================================= */

export function getOrdersIdempotencyHeader(
    req,
) {
    const headerName =
        ORDERS_ROUTER_CONFIG
            .IDEMPOTENCY_HEADER;

    const rawHeaders =
        req.rawHeaders;

    if (
        Array.isArray(rawHeaders)
    ) {
        let occurrences = 0;

        for (
            let index = 0;

            index < rawHeaders.length;

            index += 2
        ) {
            const name =
                String(
                    rawHeaders[index],
                ).toLowerCase();

            if (
                name === headerName
            ) {
                occurrences += 1;
            }
        }

        if (
            occurrences > 1
        ) {
            throw new OrdersRouteError(
                'Only one Idempotency-Key header is permitted.',

                ORDERS_ROUTE_ERROR_CODES
                    .INVALID_IDEMPOTENCY_KEY,

                422,
            );
        }
    }

    const value =
        req.headers?.[headerName];

    if (
        value === undefined

        || value === null

        || value === ''
    ) {
        throw new OrdersRouteError(
            'An Idempotency-Key header is required.',

            ORDERS_ROUTE_ERROR_CODES
                .IDEMPOTENCY_KEY_REQUIRED,

            422,
        );
    }

    if (
        typeof value !== 'string'

        || value !== value.trim()

        || value.includes(',')

        || /[\u0000-\u001f\u007f]/
            .test(value)
    ) {
        throw new OrdersRouteError(
            'The Idempotency-Key header is invalid.',

            ORDERS_ROUTE_ERROR_CODES
                .INVALID_IDEMPOTENCY_KEY,

            422,
        );
    }

    return value;
}

/* =========================================================
   REQUIRED IDEMPOTENCY HEADER MIDDLEWARE

   This performs structural header checks.

   It does not:
   - Generate a replacement key
   - Accept a body-supplied key
   - Persist a key
   - Establish successful idempotency
========================================================= */

export function requireOrdersIdempotencyHeader(
    req,

    _res,

    next,
) {
    try {
        getOrdersIdempotencyHeader(
            req,
        );

        return next();
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   VALIDATED ORDER IDENTIFIER CHECK

   The validation layer must have transformed
   the raw :id route parameter into exactly
   one of:

   { orderId: '123' }

   { orderNumber: 'SUE-...' }

   Do not run the raw route parameter schema
   against these transformed parameters again.
========================================================= */

export function assertValidatedOrdersSelection(
    params,
) {
    if (
        !isObject(params)
    ) {
        throw new OrdersRouteError(
            'Validated order parameters are unavailable.',

            ORDERS_ROUTE_ERROR_CODES
                .INVALID_VALIDATED_REQUEST,

            500,
        );
    }

    const allowedFields =
        new Set([
            'orderId',

            'orderNumber',
        ]);

    if (
        Object.keys(params).some(
            (key) =>
                !allowedFields.has(key),
        )
    ) {
        throw new OrdersRouteError(
            'The validated order parameters contain unsupported fields.',

            ORDERS_ROUTE_ERROR_CODES
                .INVALID_ORDER_IDENTIFIER,

            500,
        );
    }

    const hasOrderId =
        typeof params.orderId === 'string'

        && params.orderId.length > 0;

    const hasOrderNumber =
        typeof params.orderNumber === 'string'

        && params.orderNumber.length > 0;

    if (
        hasOrderId === hasOrderNumber
    ) {
        throw new OrdersRouteError(
            'Exactly one validated order identifier is required.',

            ORDERS_ROUTE_ERROR_CODES
                .INVALID_ORDER_IDENTIFIER,

            500,
        );
    }

    return true;
}

/* =========================================================
   VALIDATED IDEMPOTENCY CHECK

   Ensure the validated key matches the
   original HTTP header.

   Never replace a missing validated key
   with an unvalidated header value.
========================================================= */

export function assertValidatedOrdersIdempotency(
    req,

    validatedRequest,
) {
    const headerKey =
        getOrdersIdempotencyHeader(
            req,
        );

    const validatedKey =
        validatedRequest.idempotencyKey;

    if (
        typeof validatedKey !== 'string'

        || !validatedKey
    ) {
        throw new OrdersRouteError(
            'Order idempotency validation was not completed.',

            ORDERS_ROUTE_ERROR_CODES
                .INVALID_VALIDATED_REQUEST,

            500,
        );
    }

    if (
        validatedKey !== headerKey
    ) {
        throw new OrdersRouteError(
            'The validated idempotency key does not match the request header.',

            ORDERS_ROUTE_ERROR_CODES
                .INVALID_IDEMPOTENCY_KEY,

            422,
        );
    }

    return true;
}

/* =========================================================
   VALIDATED REQUEST CONTRACT MIDDLEWARE

   Executes after the corresponding Zod
   validation middleware.

   This middleware checks the integration
   contract without parsing the request
   for a second time.

   It never changes:
   - Operation identifiers
   - Validated request body
   - Validated query parameters
   - Transformed order identifiers
   - Validated idempotency keys
========================================================= */

export function createOrdersValidationContractMiddleware(
    {
        operation,

        requiresOrderSelection = false,

        requiresIdempotency = false,
    } = {},
) {
    if (
        !Object.values(
            ORDERS_ROUTE_OPERATIONS,
        ).includes(operation)
    ) {
        throw createRouterConfigurationError(
            'An unsupported Orders validation operation was configured.',
        );
    }

    return function validateOrdersRequestContract(
        req,

        _res,

        next,
    ) {
        try {
            const validatedRequest =
                req[
                    ORDERS_ROUTER_CONFIG
                        .VALIDATED_REQUEST_PROPERTY
                ];

            if (
                !isObject(
                    validatedRequest,
                )
            ) {
                throw new OrdersRouteError(
                    'Order request validation was not completed.',

                    ORDERS_ROUTE_ERROR_CODES
                        .VALIDATED_REQUEST_REQUIRED,

                    500,
                );
            }

            if (
                validatedRequest.operation
                !== operation
            ) {
                throw new OrdersRouteError(
                    'The validated order operation does not match the registered route.',

                    ORDERS_ROUTE_ERROR_CODES
                        .VALIDATION_OPERATION_MISMATCH,

                    500,
                );
            }

            for (
                const field

                of [
                    'params',

                    'query',

                    'body',
                ]
            ) {
                if (
                    !isObject(
                        validatedRequest[field],
                    )
                ) {
                    throw new OrdersRouteError(
                        'The validated order request structure is incomplete.',

                        ORDERS_ROUTE_ERROR_CODES
                            .INVALID_VALIDATED_REQUEST,

                        500,

                        {
                            field,
                        },
                    );
                }
            }

            if (
                requiresOrderSelection
            ) {
                assertValidatedOrdersSelection(
                    validatedRequest.params,
                );
            }

            if (
                requiresIdempotency
            ) {
                assertValidatedOrdersIdempotency(
                    req,

                    validatedRequest,
                );
            }

            return next();
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   CREATE ORDER VALIDATION CONTRACT
========================================================= */

export const assertCreateOrderRequest =
    createOrdersValidationContractMiddleware({
        operation:
            ORDERS_ROUTE_OPERATIONS
                .CREATE_ORDER,

        requiresIdempotency:
            true,
    });

/* =========================================================
   ORDER HISTORY VALIDATION CONTRACT
========================================================= */

export const assertOrderHistoryRequest =
    createOrdersValidationContractMiddleware({
        operation:
            ORDERS_ROUTE_OPERATIONS
                .ORDER_HISTORY,
    });

/* =========================================================
   ORDER DETAILS VALIDATION CONTRACT
========================================================= */

export const assertOrderDetailsRequest =
    createOrdersValidationContractMiddleware({
        operation:
            ORDERS_ROUTE_OPERATIONS
                .ORDER_DETAILS,

        requiresOrderSelection:
            true,
    });

/* =========================================================
   ORDER TRACKING VALIDATION CONTRACT
========================================================= */

export const assertOrderTrackingRequest =
    createOrdersValidationContractMiddleware({
        operation:
            ORDERS_ROUTE_OPERATIONS
                .ORDER_TRACKING,

        requiresOrderSelection:
            true,
    });

/* =========================================================
   ORDER CANCELLATION VALIDATION CONTRACT
========================================================= */

export const assertCancelOrderRequest =
    createOrdersValidationContractMiddleware({
        operation:
            ORDERS_ROUTE_OPERATIONS
                .CANCEL_ORDER,

        requiresOrderSelection:
            true,

        requiresIdempotency:
            true,
    });

/* =========================================================
   OPTIONAL RATE LIMITER CONFIGURATION

   The application already provides a general
   API rate limiter.

   These optional middleware arguments allow
   future dedicated rate limiting without
   inventing unsupported configuration values.

   Default:
   - No additional Orders-specific limiter
========================================================= */

function resolveOrdersRouterOptions(
    options = {},
) {
    if (
        !isObject(options)
    ) {
        throw createRouterConfigurationError(
            'Orders router options must be an object.',
        );
    }

    const allowedOptions =
        new Set([
            'customerRateLimiter',

            'creationRateLimiter',

            'cancellationRateLimiter',

            'trackingRateLimiter',
        ]);

    for (
        const key

        of Object.keys(options)
    ) {
        if (
            !allowedOptions.has(key)
        ) {
            throw createRouterConfigurationError(
                `Unsupported Orders router option: ${key}.`,
            );
        }
    }

    return Object.freeze({
        customerRateLimiter:
            resolveOptionalMiddleware(
                options.customerRateLimiter,

                'customerRateLimiter',
            ),

        creationRateLimiter:
            resolveOptionalMiddleware(
                options.creationRateLimiter,

                'creationRateLimiter',
            ),

        cancellationRateLimiter:
            resolveOptionalMiddleware(
                options.cancellationRateLimiter,

                'cancellationRateLimiter',
            ),

        trackingRateLimiter:
            resolveOptionalMiddleware(
                options.trackingRateLimiter,

                'trackingRateLimiter',
            ),
    });
}

/* =========================================================
   METHOD NOT ALLOWED HANDLER

   Known paths with unsupported HTTP methods
   receive HTTP 405.

   Unknown paths continue to the application's
   centralized not-found middleware.

   OPTIONS requests are normally handled by
   global CORS middleware.
========================================================= */

export function createOrdersMethodNotAllowedHandler(
    allowedMethods,
) {
    if (
        !Array.isArray(allowedMethods)

        || allowedMethods.length === 0
    ) {
        throw createRouterConfigurationError(
            'Allowed Orders methods must be configured.',
        );
    }

    const methods =
        new Set(
            allowedMethods.map(
                (method) =>
                    String(method)
                        .toUpperCase(),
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

    return function ordersMethodNotAllowed(
        req,

        res,

        next,
    ) {
        res.setHeader(
            'Allow',

            allowHeader,
        );

        if (
            req.method === 'OPTIONS'
        ) {
            return res
                .status(204)
                .end();
        }

        return next(
            new OrdersRouteError(
                'The HTTP method is not supported for this order endpoint.',

                ORDERS_ROUTE_ERROR_CODES
                    .METHOD_NOT_ALLOWED,

                405,
            ),
        );
    };
}

/* =========================================================
   CREATE ORDER HANDLER CHAIN

   POST /orders

   Middleware order:

   1. Private response headers
   2. Customer authentication
   3. Defensive customer authentication check
   4. Optional customer rate limiter
   5. Optional creation rate limiter
   6. Order creation feature guard
   7. Required idempotency header
   8. Zod validation
   9. Validated request contract
   10. Orders controller

   Global CSRF protection has already executed
   before this route is reached.
========================================================= */

export function createOrderHandlers(
    options = {},
) {
    const resolved =
        resolveOrdersRouterOptions(
            options,
        );

    return [
        ordersResponseHeaders,

        authenticate,

        requireAuthenticatedOrdersCustomer,

        ...resolved.customerRateLimiter,

        ...resolved.creationRateLimiter,

        requireOrderCreationEnabled,

        requireOrdersIdempotencyHeader,

        validateCreateOrder,

        assertCreateOrderRequest,

        createOrderController,
    ];
}

/* =========================================================
   CUSTOMER ORDER HISTORY HANDLER CHAIN

   GET /account/orders
========================================================= */

export function createCustomerOrdersHandlers(
    options = {},
) {
    const resolved =
        resolveOrdersRouterOptions(
            options,
        );

    return [
        ordersResponseHeaders,

        authenticate,

        requireAuthenticatedOrdersCustomer,

        ...resolved.customerRateLimiter,

        requireOrdersEnabled,

        validateGetCustomerOrders,

        assertOrderHistoryRequest,

        getCustomerOrdersController,
    ];
}

/* =========================================================
   CUSTOMER ORDER DETAILS HANDLER CHAIN

   GET /account/orders/:id
========================================================= */

export function createCustomerOrderHandlers(
    options = {},
) {
    const resolved =
        resolveOrdersRouterOptions(
            options,
        );

    return [
        ordersResponseHeaders,

        authenticate,

        requireAuthenticatedOrdersCustomer,

        ...resolved.customerRateLimiter,

        requireOrdersEnabled,

        validateGetCustomerOrder,

        assertOrderDetailsRequest,

        getCustomerOrderController,
    ];
}

/* =========================================================
   CUSTOMER ORDER TRACKING HANDLER CHAIN

   GET /account/orders/:id/tracking

   This is the canonical frontend order
   tracking endpoint.

   Do not register another implementation
   for this same path in Delivery.
========================================================= */

export function createCustomerOrderTrackingHandlers(
    options = {},
) {
    const resolved =
        resolveOrdersRouterOptions(
            options,
        );

    return [
        ordersResponseHeaders,

        authenticate,

        requireAuthenticatedOrdersCustomer,

        ...resolved.customerRateLimiter,

        ...resolved.trackingRateLimiter,

        requireOrderTrackingEnabled,

        validateGetCustomerOrderTracking,

        assertOrderTrackingRequest,

        getCustomerOrderTrackingController,
    ];
}

/* =========================================================
   CUSTOMER ORDER CANCELLATION HANDLER CHAIN

   POST /account/orders/:id/cancel

   No direct order status mutation is
   performed by the router.

   The Orders service remains responsible
   for cancellation eligibility and all
   lifecycle integration requirements.
========================================================= */

export function createCancelOrderHandlers(
    options = {},
) {
    const resolved =
        resolveOrdersRouterOptions(
            options,
        );

    return [
        ordersResponseHeaders,

        authenticate,

        requireAuthenticatedOrdersCustomer,

        ...resolved.customerRateLimiter,

        ...resolved.cancellationRateLimiter,

        requireOrderCancellationEnabled,

        requireOrdersIdempotencyHeader,

        validateCancelOrder,

        assertCancelOrderRequest,

        cancelOrderController,
    ];
}

/* =========================================================
   ORDERS CREATION ROUTER

   Central mount path:
       /orders

   Registered endpoint:
       POST /
========================================================= */

export function createOrdersRouter(
    options = {},
) {
    assertOrdersRouterDependencies();

    resolveOrdersRouterOptions(
        options,
    );

    const router =
        Router({
            caseSensitive:
                true,

            strict:
                false,

            mergeParams:
                false,
        });

    /* -------------------------------------------------
       PRIVATE RESPONSE HEADERS

       Apply before route dispatch so that known
       path method errors are also private.
    ------------------------------------------------- */

    router.use(
        ordersResponseHeaders,
    );

    /* -------------------------------------------------
       CREATE ORDER
    ------------------------------------------------- */

    router.post(
        ORDERS_ROUTE_PATHS
            .CREATE_ORDER,

        ...createOrderHandlers(
            options,
        ),
    );

    /* -------------------------------------------------
       UNSUPPORTED HTTP METHODS
    ------------------------------------------------- */

    router.all(
        ORDERS_ROUTE_PATHS
            .CREATE_ORDER,

        createOrdersMethodNotAllowedHandler([
            'POST',
        ]),
    );

    return router;
}

/* =========================================================
   CUSTOMER ORDERS ROUTER

   Central mount path:
       /account/orders

   Registered endpoints:

       GET  /
       GET  /:id
       GET  /:id/tracking
       POST /:id/cancel
========================================================= */

export function createCustomerOrdersRouter(
    options = {},
) {
    assertOrdersRouterDependencies();

    resolveOrdersRouterOptions(
        options,
    );

    const router =
        Router({
            caseSensitive:
                true,

            strict:
                false,

            mergeParams:
                false,
        });

    /* -------------------------------------------------
       PRIVATE RESPONSE HEADERS
    ------------------------------------------------- */

    router.use(
        ordersResponseHeaders,
    );

    /* -------------------------------------------------
       CUSTOMER ORDER PAYMENT HISTORY

       GET /account/orders/:id/payments
    ------------------------------------------------- */

    router.use(
        accountOrderPaymentsRouter,
    );

    /* -------------------------------------------------
       CUSTOMER ORDER HISTORY
    ------------------------------------------------- */

    router.get(
        ORDERS_ROUTE_PATHS
            .CUSTOMER_ORDERS,

        ...createCustomerOrdersHandlers(
            options,
        ),
    );

    /* -------------------------------------------------
       CUSTOMER ORDER TRACKING

       Register specific nested routes before
       the general order details route.
    ------------------------------------------------- */

    router.get(
        ORDERS_ROUTE_PATHS
            .ORDER_TRACKING,

        ...createCustomerOrderTrackingHandlers(
            options,
        ),
    );

    /* -------------------------------------------------
       CUSTOMER ORDER CANCELLATION
    ------------------------------------------------- */

    router.post(
        ORDERS_ROUTE_PATHS
            .CANCEL_ORDER,

        ...createCancelOrderHandlers(
            options,
        ),
    );

    /* -------------------------------------------------
       CUSTOMER ORDER DETAILS
    ------------------------------------------------- */

    router.get(
        ORDERS_ROUTE_PATHS
            .CUSTOMER_ORDER,

        ...createCustomerOrderHandlers(
            options,
        ),
    );

    /* -------------------------------------------------
       UNSUPPORTED HISTORY METHODS
    ------------------------------------------------- */

    router.all(
        ORDERS_ROUTE_PATHS
            .CUSTOMER_ORDERS,

        createOrdersMethodNotAllowedHandler([
            'GET',
        ]),
    );

    /* -------------------------------------------------
       UNSUPPORTED TRACKING METHODS
    ------------------------------------------------- */

    router.all(
        ORDERS_ROUTE_PATHS
            .ORDER_TRACKING,

        createOrdersMethodNotAllowedHandler([
            'GET',
        ]),
    );

    /* -------------------------------------------------
       UNSUPPORTED CANCELLATION METHODS
    ------------------------------------------------- */

    router.all(
        ORDERS_ROUTE_PATHS
            .CANCEL_ORDER,

        createOrdersMethodNotAllowedHandler([
            'POST',
        ]),
    );

    /* -------------------------------------------------
       UNSUPPORTED ORDER DETAILS METHODS
    ------------------------------------------------- */

    router.all(
        ORDERS_ROUTE_PATHS
            .CUSTOMER_ORDER,

        createOrdersMethodNotAllowedHandler([
            'GET',
        ]),
    );

    return router;
}

/* =========================================================
   ORDERS MODULE ROUTER FACTORY

   Returns a map of actual mount paths
   to Express Router instances.

   This avoids introducing an additional
   /orders prefix on customer account routes.
========================================================= */

export function createOrdersModuleRouters(
    options = {},
) {
    return Object.freeze({
        [
        ORDERS_ROUTER_CONFIG
            .ORDERS_BASE_PATH
        ]:
            createOrdersRouter(
                options,
            ),

        [
        ORDERS_ROUTER_CONFIG
            .CUSTOMER_ORDERS_BASE_PATH
        ]:
            createCustomerOrdersRouter(
                options,
            ),
    });
}

/* =========================================================
   ROUTE REGISTRY

   Internal endpoint metadata.

   Registration does not establish that
   an endpoint is operational or that its
   service integrations are complete.
========================================================= */

export const ORDERS_ENDPOINTS =
    Object.freeze([
        Object.freeze({
            method:
                'POST',

            path:
                '/orders',

            operation:
                ORDERS_ROUTE_OPERATIONS
                    .CREATE_ORDER,

            authenticationRequired:
                true,

            idempotencyRequired:
                true,

            mutation:
                true,
        }),

        Object.freeze({
            method:
                'GET',

            path:
                '/account/orders',

            operation:
                ORDERS_ROUTE_OPERATIONS
                    .ORDER_HISTORY,

            authenticationRequired:
                true,

            idempotencyRequired:
                false,

            mutation:
                false,
        }),

        Object.freeze({
            method:
                'GET',

            path:
                '/account/orders/:id',

            operation:
                ORDERS_ROUTE_OPERATIONS
                    .ORDER_DETAILS,

            authenticationRequired:
                true,

            idempotencyRequired:
                false,

            mutation:
                false,
        }),

        Object.freeze({
            method:
                'GET',

            path:
                '/account/orders/:id/tracking',

            operation:
                ORDERS_ROUTE_OPERATIONS
                    .ORDER_TRACKING,

            authenticationRequired:
                true,

            idempotencyRequired:
                false,

            mutation:
                false,
        }),

        Object.freeze({
            method:
                'POST',

            path:
                '/account/orders/:id/cancel',

            operation:
                ORDERS_ROUTE_OPERATIONS
                    .CANCEL_ORDER,

            authenticationRequired:
                true,

            idempotencyRequired:
                true,

            mutation:
                true,
        }),
    ]);

/* =========================================================
   INTERNAL ROUTER CONFIGURATION SUMMARY

   Feature flags describe configured
   availability only.

   They do not indicate that final order
   creation or cancellation is operational.
========================================================= */

export function getOrdersRouteConfiguration() {
    const ordersEnabled =
        ordersConfig.enabled === true;

    const checkoutEnabled =
        checkoutConfig.enabled === true;

    return {
        ordersEnabled,

        checkoutEnabled,

        orderCreationConfigured:
            ordersEnabled

            && checkoutEnabled

            && ordersConfig.creationEnabled
            === true,

        orderCancellationExplicitlyDisabled:
            ordersConfig.cancellationEnabled
            === false,

        orderTrackingExplicitlyDisabled:
            ordersConfig.trackingEnabled
            === false,

        authenticationRequired:
            true,

        guestOrderCreationSupported:
            false,

        guestOrderAccessSupported:
            false,

        privateResponseHeaders:
            true,

        globalRateLimitingInherited:
            true,

        globalCsrfProtectionInherited:
            true,

        dedicatedRateLimitersConfiguredByDefault:
            false,

        persistentIdempotencyEstablishedByRouter:
            false,

        liveTrackingEstablishedByRouter:
            false,

        mountPaths: [
            ORDERS_ROUTER_CONFIG
                .ORDERS_BASE_PATH,

            ORDERS_ROUTER_CONFIG
                .CUSTOMER_ORDERS_BASE_PATH,
        ],

        endpoints:
            ORDERS_ENDPOINTS.map(
                (endpoint) => ({
                    ...endpoint,
                }),
            ),
    };
}

/* =========================================================
   DEFAULT ROUTER INSTANCES
========================================================= */

export const ordersRouter =
    createOrdersRouter();

export const customerOrdersRouter =
    createCustomerOrdersRouter();

/* =========================================================
   CENTRAL ROUTER MOUNT MAP

   Expected registration:

   /orders
       -> ordersRouter

   /account/orders
       -> customerOrdersRouter
========================================================= */

export const ordersModuleRouters =
    Object.freeze({
        [
        ORDERS_ROUTER_CONFIG
            .ORDERS_BASE_PATH
        ]:
            ordersRouter,

        [
        ORDERS_ROUTER_CONFIG
            .CUSTOMER_ORDERS_BASE_PATH
        ]:
            customerOrdersRouter,
    });

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default ordersModuleRouters;
