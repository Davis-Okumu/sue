import { Router } from 'express';
import sandboxCheckoutRouter from './providers/sandbox-checkout.routes.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    authenticateCustomer,
    isCustomerAuthenticated,
} from '../../middleware/authenticate.js';

import {
    PAYMENT_CONTROLLER_OPERATIONS,

    paymentResponseHeaders,

    resolvePaymentValidationOperation,

    getValidatedPaymentRequest,

    getValidatedPaymentSelection,

    getValidatedOrderSelection,

    getValidatedPaymentIdempotencyKey,

    getPaymentConfigController,

    getPaymentMethodsController,

    initiatePaymentController,

    getCustomerPaymentDetailsController,

    getCustomerPaymentStatusController,

    getCustomerOrderPaymentsController,

    retryPaymentController,

    cancelPaymentController,
} from './payments.controller.js';

import * as paymentsValidation
    from './payments.validation.js';

/* =========================================================
   SUE — PAYMENTS ROUTES

   File:
   src/modules/payments/payments.routes.js

   Primary mounting path:
   /payments

   Additional account integration:
   /account/orders

   Public operations:
   - Payment configuration
   - Payment methods

   Authenticated operations:
   - Payment initiation
   - Payment details
   - Payment status
   - Order payment history
   - Payment retry
   - Payment cancellation

   Security:
   - Private no-store responses
   - Verified customer authentication
   - Strict request validation
   - Validated idempotency keys
   - Centralized error handling
   - Global CSRF protection
   - Global rate limiting

   Restrictions:
   - No public sandbox operations
   - No public provider callbacks
   - No public reconciliation
   - No public settlement execution
   - No public program payment operations
   - No public refund execution
========================================================= */

/* =========================================================
   ROUTER CONFIGURATION
========================================================= */

export const PAYMENT_ROUTER_CONFIG =
    Object.freeze({
        BASE_PATH:
            '/payments',

        ACCOUNT_ORDERS_BASE_PATH:
            '/account/orders',

        VALIDATED_REQUEST_PROPERTY:
            'validatedPaymentRequest',

        IDEMPOTENCY_HEADER:
            'Idempotency-Key',

        PUBLIC_CONFIGURATION:
            true,

        PUBLIC_PAYMENT_METHODS:
            true,

        CONFIGURATION_WHEN_DISABLED:
            true,

        CUSTOMER_AUTHENTICATION_REQUIRED:
            true,

        PRIVATE_NO_STORE:
            true,

        GLOBAL_CSRF_PROTECTION:
            true,

        GLOBAL_RATE_LIMITING:
            true,

        PUBLIC_LIVE_PAYMENT_MUTATIONS:
            false,

        PUBLIC_SANDBOX_OPERATIONS:
            false,

        PUBLIC_RECONCILIATION_OPERATIONS:
            false,

        PUBLIC_SETTLEMENT_OPERATIONS:
            false,

        PUBLIC_PROGRAM_PAYMENT_OPERATIONS:
            false,

        PUBLIC_PROVIDER_CALLBACKS:
            false,

        PUBLIC_REFUND_OPERATIONS:
            false,
    });

/* =========================================================
   PAYMENT ROUTE PATHS

   Paths are relative to their respective
   router mounting points.
========================================================= */

export const PAYMENT_ROUTE_PATHS =
    Object.freeze({
        CONFIG:
            '/config',

        METHODS:
            '/methods',

        INITIATE:
            '/initiate',

        DETAILS:
            '/:id',

        STATUS:
            '/:id/status',

        RETRY:
            '/:id/retry',

        CANCEL:
            '/:id/cancel',

        ORDER_PAYMENTS:
            '/:id/payments',
    });

/* =========================================================
   ROUTE ERROR CODES
========================================================= */

export const PAYMENT_ROUTE_ERROR_CODES =
    Object.freeze({
        AUTH_REQUIRED:
            'AUTH_REQUIRED',

        INVALID_ROUTE_CONFIGURATION:
            'INVALID_PAYMENT_ROUTE_CONFIGURATION',

        VALIDATION_UNAVAILABLE:
            'PAYMENT_VALIDATION_UNAVAILABLE',

        VALIDATION_RESULT_REQUIRED:
            'PAYMENT_VALIDATION_RESULT_REQUIRED',

        INVALID_VALIDATION_OPERATION:
            'INVALID_PAYMENT_VALIDATION_OPERATION',

        INVALID_VALIDATION_RESULT:
            'INVALID_PAYMENT_VALIDATION_RESULT',

        VALIDATION_CONTRACT_MISMATCH:
            'PAYMENT_VALIDATION_CONTRACT_MISMATCH',

        LIVE_PAYMENTS_UNAVAILABLE:
            'LIVE_PAYMENTS_UNAVAILABLE',

        PAYMENT_RETRY_UNAVAILABLE:
            'PAYMENT_RETRY_UNAVAILABLE',

        PAYMENT_CANCELLATION_UNAVAILABLE:
            'PAYMENT_CANCELLATION_UNAVAILABLE',

        METHOD_NOT_ALLOWED:
            'METHOD_NOT_ALLOWED',
    });

/* =========================================================
   VALIDATION MIDDLEWARE EXPORT MAPPING

   These names follow the validation
   middleware convention used by the
   existing Delivery module.

   Confirm the exact export names against
   payments.validation.js before testing.

   Missing middleware fails closed.
========================================================= */

export const PAYMENT_ROUTE_VALIDATORS =
    Object.freeze({
        [PAYMENT_CONTROLLER_OPERATIONS.CONFIG]:
            'validateGetPaymentConfig',

        [PAYMENT_CONTROLLER_OPERATIONS.METHODS]:
            'validateGetPaymentMethods',

        [PAYMENT_CONTROLLER_OPERATIONS.INITIATE]:
            'validateInitiatePayment',

        [PAYMENT_CONTROLLER_OPERATIONS.DETAILS]:
            'validateGetCustomerPaymentDetails',

        [PAYMENT_CONTROLLER_OPERATIONS.STATUS]:
            'validateGetCustomerPaymentStatus',

        [PAYMENT_CONTROLLER_OPERATIONS.ORDER_PAYMENTS]:
            'validateGetCustomerOrderPayments',

        [PAYMENT_CONTROLLER_OPERATIONS.RETRY]:
            'validateRetryPayment',

        [PAYMENT_CONTROLLER_OPERATIONS.CANCEL]:
            'validateCancelPayment',
    });

/* =========================================================
   ROUTE ERROR CLASS
========================================================= */

export class PaymentRouteError extends ApiError {
    constructor(
        message,

        code =
        PAYMENT_ROUTE_ERROR_CODES
            .INVALID_ROUTE_CONFIGURATION,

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
            'PaymentRouteError';
    }
}

/* =========================================================
   ROUTE ERROR FACTORY
========================================================= */

function createPaymentRouteError(
    message,

    code,

    statusCode = 500,

    details = null,
) {
    return new PaymentRouteError(
        message,

        code,

        statusCode,

        details,
    );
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
   ASSERT SUPPORTED CONTROLLER OPERATION
========================================================= */

function assertPaymentControllerOperation(
    operation,
) {
    if (
        !Object.values(
            PAYMENT_CONTROLLER_OPERATIONS,
        ).includes(operation)
    ) {
        throw createPaymentRouteError(
            'The payment route operation is invalid.',

            PAYMENT_ROUTE_ERROR_CODES
                .INVALID_VALIDATION_OPERATION,

            500,
        );
    }

    return operation;
}

/* =========================================================
   ASSERT VALID MIDDLEWARE
========================================================= */

function assertMiddleware(
    middleware,

    name,
) {
    if (
        typeof middleware !== 'function'
    ) {
        throw new TypeError(
            `${name} must be an Express middleware function.`,
        );
    }

    return middleware;
}

/* =========================================================
   OPTIONAL ROUTE RATE LIMITER

   Global rate limiting is already applied
   by the application.

   No additional limiter is enabled by
   default.

   A dedicated payment limiter may be
   injected later without modifying the
   payment route definitions.
========================================================= */

function resolveOptionalRateLimiter(
    middleware,

    name,
) {
    if (
        middleware === undefined

        || middleware === null
    ) {
        return [];
    }

    return [
        assertMiddleware(
            middleware,

            name,
        ),
    ];
}

/* =========================================================
   AUTHENTICATED CUSTOMER GUARD

   This guard runs after authenticateCustomer.

   Authentication must be established by
   the trusted authentication middleware.

   Customer identifiers supplied through
   HTTP request bodies or query parameters
   are never used as authentication proof.
========================================================= */

export function requireAuthenticatedPaymentRouteCustomer(
    req,

    _res,

    next,
) {
    try {
        if (
            !isCustomerAuthenticated(req)
        ) {
            throw createPaymentRouteError(
                'Please sign in to continue.',

                PAYMENT_ROUTE_ERROR_CODES
                    .AUTH_REQUIRED,

                401,
            );
        }

        return next();
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   RESOLVE PAYMENT VALIDATION MIDDLEWARE

   No fallback parser is used.

   The existing validation module remains
   responsible for:
   - Zod request parsing
   - Strict request schemas
   - Parameter transformations
   - Query normalization
   - Idempotency header extraction
   - Request operation assignment
========================================================= */

export function resolvePaymentRouteValidator(
    operation,
) {
    assertPaymentControllerOperation(
        operation,
    );

    const exportName =
        PAYMENT_ROUTE_VALIDATORS[
            operation
        ];

    if (
        typeof exportName !== 'string'

        || !exportName
    ) {
        throw createPaymentRouteError(
            'The payment validation integration is unavailable.',

            PAYMENT_ROUTE_ERROR_CODES
                .VALIDATION_UNAVAILABLE,

            503,
        );
    }

    const validator =
        paymentsValidation[
            exportName
        ];

    if (
        typeof validator !== 'function'
    ) {
        throw createPaymentRouteError(
            'The payment request validator is unavailable.',

            PAYMENT_ROUTE_ERROR_CODES
                .VALIDATION_UNAVAILABLE,

            503,
        );
    }

    return validator;
}

/* =========================================================
   CREATE PAYMENT VALIDATION MIDDLEWARE

   The validation middleware is resolved
   when the request is received.

   This avoids an application startup
   failure if an integration export has
   not yet been reconciled.

   A missing validator never permits
   access to a controller.
========================================================= */

export function createPaymentRouteValidation(
    operation,
) {
    assertPaymentControllerOperation(
        operation,
    );

    return function validatePaymentRoute(
        req,

        res,

        next,
    ) {
        try {
            /*
             * Resolve the exact validation
             * operation expected by the
             * Step 31.4 controller.
             */

            resolvePaymentValidationOperation(
                operation,
            );

            const validator =
                resolvePaymentRouteValidator(
                    operation,
                );

            /*
             * Execute the validation module's
             * existing Express middleware.
             *
             * Do not create an alternative
             * validated request object here.
             */

            return Promise.resolve(
                validator(
                    req,

                    res,

                    next,
                ),
            ).catch(next);
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   ASSERT VALIDATED REQUEST STRUCTURE

   Expected request envelope:

   req.validatedPaymentRequest = {
       operation: ...,
       params: {...},
       query: {...},
       body: {...},
       idempotencyKey: ...
   };

   The validation module must create
   this object.

   The routes module only verifies it.
========================================================= */

export function createValidatedPaymentRequestGuard(
    operation,

    {
        paymentSelection = false,

        orderSelection = false,

        idempotencyRequired = false,
    } = {},
) {
    assertPaymentControllerOperation(
        operation,
    );

    if (
        paymentSelection
        && orderSelection
    ) {
        throw new TypeError(
            'A payment route cannot require both payment and order selections.',
        );
    }

    return function assertValidatedPaymentRequest(
        req,

        _res,

        next,
    ) {
        try {
            const property =
                PAYMENT_ROUTER_CONFIG
                    .VALIDATED_REQUEST_PROPERTY;

            const requestEnvelope =
                req[property];

            if (
                !isObject(
                    requestEnvelope,
                )
            ) {
                throw createPaymentRouteError(
                    'A validated payment request is required.',

                    PAYMENT_ROUTE_ERROR_CODES
                        .VALIDATION_RESULT_REQUIRED,

                    500,
                );
            }

            const expectedOperation =
                resolvePaymentValidationOperation(
                    operation,
                );

            if (
                requestEnvelope.operation
                !== expectedOperation
            ) {
                throw createPaymentRouteError(
                    'The validated payment operation is inconsistent.',

                    PAYMENT_ROUTE_ERROR_CODES
                        .INVALID_VALIDATION_OPERATION,

                    500,
                );
            }

            const validated =
                getValidatedPaymentRequest(
                    req,

                    operation,
                );

            if (
                !isObject(validated)

                || !isObject(validated.params)

                || !isObject(validated.query)

                || !isObject(validated.body)
            ) {
                throw createPaymentRouteError(
                    'The validated payment request is incomplete.',

                    PAYMENT_ROUTE_ERROR_CODES
                        .INVALID_VALIDATION_RESULT,

                    500,
                );
            }

            /*
             * Validate transformed payment
             * parameters.
             *
             * Expected:
             * { paymentId: '123' }
             *
             * OR:
             * { paymentReference: '...' }
             */

            if (paymentSelection) {
                getValidatedPaymentSelection(
                    validated,
                );
            }

            /*
             * Validate transformed order
             * parameters.
             *
             * Expected:
             * { orderId: '123' }
             *
             * OR:
             * { orderNumber: '...' }
             */

            if (orderSelection) {
                getValidatedOrderSelection(
                    validated,
                );
            }

            /*
             * Verify that the validated
             * idempotency key matches the
             * original HTTP header.
             *
             * No replacement key is generated.
             */

            if (idempotencyRequired) {
                getValidatedPaymentIdempotencyKey(
                    req,

                    validated,
                );
            }

            return next();
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   PAYMENT INITIATION INTEGRATION GUARD

   Public live payment initiation remains
   unavailable.

   This guard runs BEFORE the controller
   to prevent accidental side effects
   from incomplete service integrations.

   A sandbox configuration flag must
   never enable this public operation.
========================================================= */

export function requireLivePaymentInitiation(
    _req,

    _res,

    next,
) {
    return next(
        createPaymentRouteError(
            'Live payment initiation is not currently available.',

            PAYMENT_ROUTE_ERROR_CODES
                .LIVE_PAYMENTS_UNAVAILABLE,

            503,
        ),
    );
}

/* =========================================================
   PAYMENT RETRY INTEGRATION GUARD

   Retrying requires:
   - Persistent idempotency
   - Authoritative target validation
   - Duplicate attempt protection
   - Provider reconciliation
   - Verified retry eligibility

   No public retry mutation is currently
   supported.
========================================================= */

export function requireLivePaymentRetry(
    _req,

    _res,

    next,
) {
    return next(
        createPaymentRouteError(
            'Payment retry is not currently available.',

            PAYMENT_ROUTE_ERROR_CODES
                .PAYMENT_RETRY_UNAVAILABLE,

            503,
        ),
    );
}

/* =========================================================
   PAYMENT CANCELLATION INTEGRATION GUARD

   Cancellation requires:
   - Verified payment ownership
   - Persistent idempotency
   - Provider cancellation support
   - Settlement reconciliation
   - Order lifecycle coordination

   No public cancellation mutation is
   currently supported.
========================================================= */

export function requireLivePaymentCancellation(
    _req,

    _res,

    next,
) {
    return next(
        createPaymentRouteError(
            'Payment cancellation is not currently available.',

            PAYMENT_ROUTE_ERROR_CODES
                .PAYMENT_CANCELLATION_UNAVAILABLE,

            503,
        ),
    );
}

/* =========================================================
   CREATE PUBLIC PAYMENT HANDLERS

   Public configuration endpoints do not
   require authentication.

   They must remain available when live
   payments are disabled.

   No Checkout, Shipping or Orders
   availability guard is applied here.
========================================================= */

function createPublicPaymentHandlers({
    operation,

    controller,

    rateLimiter = null,
}) {
    return [
        paymentResponseHeaders,

        ...resolveOptionalRateLimiter(
            rateLimiter,

            'Public payment rate limiter',
        ),

        createPaymentRouteValidation(
            operation,
        ),

        createValidatedPaymentRequestGuard(
            operation,
        ),

        assertMiddleware(
            controller,

            'Payment controller',
        ),
    ];
}

/* =========================================================
   CREATE AUTHENTICATED PAYMENT HANDLERS

   Execution order:
   1. Private response headers
   2. Customer authentication
   3. Authentication verification
   4. Optional dedicated rate limiter
   5. Request validation
   6. Validated request verification
   7. Integration guard, when applicable
   8. Controller
========================================================= */

function createAuthenticatedPaymentHandlers({
    operation,

    controller,

    rateLimiter = null,

    paymentSelection = false,

    orderSelection = false,

    idempotencyRequired = false,

    integrationGuard = null,
}) {
    const handlers = [
        paymentResponseHeaders,

        authenticateCustomer,

        requireAuthenticatedPaymentRouteCustomer,

        ...resolveOptionalRateLimiter(
            rateLimiter,

            'Authenticated payment rate limiter',
        ),

        createPaymentRouteValidation(
            operation,
        ),

        createValidatedPaymentRequestGuard(
            operation,

            {
                paymentSelection,

                orderSelection,

                idempotencyRequired,
            },
        ),
    ];

    if (
        integrationGuard !== null
    ) {
        handlers.push(
            assertMiddleware(
                integrationGuard,

                'Payment integration guard',
            ),
        );
    }

    handlers.push(
        assertMiddleware(
            controller,

            'Payment controller',
        ),
    );

    return handlers;
}

/* =========================================================
   PAYMENT CONFIGURATION HANDLERS

   GET /payments/config
========================================================= */

export function createPaymentConfigHandlers({
    publicRateLimiter = null,
} = {}) {
    return createPublicPaymentHandlers({
        operation:
            PAYMENT_CONTROLLER_OPERATIONS
                .CONFIG,

        controller:
            getPaymentConfigController,

        rateLimiter:
            publicRateLimiter,
    });
}

/* =========================================================
   PAYMENT METHODS HANDLERS

   GET /payments/methods
========================================================= */

export function createPaymentMethodsHandlers({
    publicRateLimiter = null,
} = {}) {
    return createPublicPaymentHandlers({
        operation:
            PAYMENT_CONTROLLER_OPERATIONS
                .METHODS,

        controller:
            getPaymentMethodsController,

        rateLimiter:
            publicRateLimiter,
    });
}

/* =========================================================
   PAYMENT INITIATION HANDLERS

   POST /payments/initiate
========================================================= */

export function createPaymentInitiationHandlers({
    mutationRateLimiter = null,
} = {}) {
    return createAuthenticatedPaymentHandlers({
        operation:
            PAYMENT_CONTROLLER_OPERATIONS
                .INITIATE,

        controller:
            initiatePaymentController,

        rateLimiter:
            mutationRateLimiter,

        idempotencyRequired:
            true,

        integrationGuard:
            requireLivePaymentInitiation,
    });
}

/* =========================================================
   CUSTOMER PAYMENT DETAILS HANDLERS

   GET /payments/:id

   Historical payment access does not
   depend on Checkout being enabled.

   Ownership and record visibility
   remain service responsibilities.
========================================================= */

export function createCustomerPaymentDetailsHandlers({
    customerRateLimiter = null,
} = {}) {
    return createAuthenticatedPaymentHandlers({
        operation:
            PAYMENT_CONTROLLER_OPERATIONS
                .DETAILS,

        controller:
            getCustomerPaymentDetailsController,

        rateLimiter:
            customerRateLimiter,

        paymentSelection:
            true,
    });
}

/* =========================================================
   CUSTOMER PAYMENT STATUS HANDLERS

   GET /payments/:id/status

   Reads stored payment status only.

   Does not invoke a payment provider
   or perform external reconciliation.
========================================================= */

export function createCustomerPaymentStatusHandlers({
    customerRateLimiter = null,
} = {}) {
    return createAuthenticatedPaymentHandlers({
        operation:
            PAYMENT_CONTROLLER_OPERATIONS
                .STATUS,

        controller:
            getCustomerPaymentStatusController,

        rateLimiter:
            customerRateLimiter,

        paymentSelection:
            true,
    });
}

/* =========================================================
   CUSTOMER ORDER PAYMENT HISTORY HANDLERS

   GET /account/orders/:id/payments

   Exported separately for composition
   into the existing account Orders
   router.

   This avoids duplicate central router
   mounting paths.
========================================================= */

export function createCustomerOrderPaymentsHandlers({
    customerRateLimiter = null,
} = {}) {
    return createAuthenticatedPaymentHandlers({
        operation:
            PAYMENT_CONTROLLER_OPERATIONS
                .ORDER_PAYMENTS,

        controller:
            getCustomerOrderPaymentsController,

        rateLimiter:
            customerRateLimiter,

        orderSelection:
            true,
    });
}

/* =========================================================
   PAYMENT RETRY HANDLERS

   POST /payments/:id/retry
========================================================= */

export function createPaymentRetryHandlers({
    mutationRateLimiter = null,
} = {}) {
    return createAuthenticatedPaymentHandlers({
        operation:
            PAYMENT_CONTROLLER_OPERATIONS
                .RETRY,

        controller:
            retryPaymentController,

        rateLimiter:
            mutationRateLimiter,

        paymentSelection:
            true,

        idempotencyRequired:
            true,

        integrationGuard:
            requireLivePaymentRetry,
    });
}

/* =========================================================
   PAYMENT CANCELLATION HANDLERS

   POST /payments/:id/cancel
========================================================= */

export function createPaymentCancellationHandlers({
    mutationRateLimiter = null,
} = {}) {
    return createAuthenticatedPaymentHandlers({
        operation:
            PAYMENT_CONTROLLER_OPERATIONS
                .CANCEL,

        controller:
            cancelPaymentController,

        rateLimiter:
            mutationRateLimiter,

        paymentSelection:
            true,

        idempotencyRequired:
            true,

        integrationGuard:
            requireLivePaymentCancellation,
    });
}

/* =========================================================
   METHOD NOT ALLOWED HANDLER

   Used only for explicitly registered
   payment endpoint paths.

   No router-wide catch-all is installed.

   This is especially important for the
   shared account Orders mounting path.
========================================================= */

export function createPaymentMethodNotAllowed(
    allowedMethods,
) {
    if (
        !Array.isArray(allowedMethods)

        || allowedMethods.length === 0
    ) {
        throw new TypeError(
            'Allowed payment HTTP methods are required.',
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

    return function paymentMethodNotAllowed(
        req,

        res,

        next,
    ) {
        try {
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

            /*
             * Do not misclassify a supported
             * method as unsupported.
             */

            if (
                methods.has(
                    req.method,
                )
            ) {
                return next();
            }

            return next(
                createPaymentRouteError(
                    'The HTTP method is not supported by this payment endpoint.',

                    PAYMENT_ROUTE_ERROR_CODES
                        .METHOD_NOT_ALLOWED,

                    405,
                ),
            );
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   REGISTER METHOD FALLBACK

   Apply no-store headers to unsupported
   method responses as well.
========================================================= */

function registerMethodFallback(
    router,

    path,

    allowedMethods,
) {
    router.all(
        path,

        paymentResponseHeaders,

        createPaymentMethodNotAllowed(
            allowedMethods,
        ),
    );

    return router;
}

/* =========================================================
   NORMALIZE ROUTER OPTIONS
========================================================= */

function normalizePaymentRouterOptions(
    options = {},
) {
    if (
        !isObject(options)
    ) {
        throw new TypeError(
            'Payment router options must be an object.',
        );
    }

    const {
        publicRateLimiter = null,

        customerRateLimiter = null,

        mutationRateLimiter = null,
    } = options;

    resolveOptionalRateLimiter(
        publicRateLimiter,

        'Public payment rate limiter',
    );

    resolveOptionalRateLimiter(
        customerRateLimiter,

        'Customer payment rate limiter',
    );

    resolveOptionalRateLimiter(
        mutationRateLimiter,

        'Payment mutation rate limiter',
    );

    return {
        publicRateLimiter,

        customerRateLimiter,

        mutationRateLimiter,
    };
}

/* =========================================================
   CREATE PRIMARY PAYMENTS ROUTER

   Mount at:
   /api/v1/payments

   Static paths must be registered
   before dynamic payment identifiers.

   No internal payment operations
   are registered here.
========================================================= */

export function createPaymentsRouter(
    options = {},
) {
    const {
        publicRateLimiter,

        customerRateLimiter,

        mutationRateLimiter,
    } =
        normalizePaymentRouterOptions(
            options,
        );

    const router =
        Router();

    router.use('/sandbox/orders', sandboxCheckoutRouter);

    /* =====================================================
       PUBLIC CONFIGURATION

       GET /payments/config
    ===================================================== */

    router.get(
        PAYMENT_ROUTE_PATHS.CONFIG,

        ...createPaymentConfigHandlers({
            publicRateLimiter,
        }),
    );

    registerMethodFallback(
        router,

        PAYMENT_ROUTE_PATHS.CONFIG,

        ['GET'],
    );

    /* =====================================================
       PUBLIC PAYMENT METHODS

       GET /payments/methods
    ===================================================== */

    router.get(
        PAYMENT_ROUTE_PATHS.METHODS,

        ...createPaymentMethodsHandlers({
            publicRateLimiter,
        }),
    );

    registerMethodFallback(
        router,

        PAYMENT_ROUTE_PATHS.METHODS,

        ['GET'],
    );

    /* =====================================================
       PAYMENT INITIATION

       POST /payments/initiate
    ===================================================== */

    router.post(
        PAYMENT_ROUTE_PATHS.INITIATE,

        ...createPaymentInitiationHandlers({
            mutationRateLimiter,
        }),
    );

    registerMethodFallback(
        router,

        PAYMENT_ROUTE_PATHS.INITIATE,

        ['POST'],
    );

    /* =====================================================
       CUSTOMER PAYMENT STATUS

       GET /payments/:id/status
    ===================================================== */

    router.get(
        PAYMENT_ROUTE_PATHS.STATUS,

        ...createCustomerPaymentStatusHandlers({
            customerRateLimiter,
        }),
    );

    registerMethodFallback(
        router,

        PAYMENT_ROUTE_PATHS.STATUS,

        ['GET'],
    );

    /* =====================================================
       PAYMENT RETRY

       POST /payments/:id/retry
    ===================================================== */

    router.post(
        PAYMENT_ROUTE_PATHS.RETRY,

        ...createPaymentRetryHandlers({
            mutationRateLimiter,
        }),
    );

    registerMethodFallback(
        router,

        PAYMENT_ROUTE_PATHS.RETRY,

        ['POST'],
    );

    /* =====================================================
       PAYMENT CANCELLATION

       POST /payments/:id/cancel
    ===================================================== */

    router.post(
        PAYMENT_ROUTE_PATHS.CANCEL,

        ...createPaymentCancellationHandlers({
            mutationRateLimiter,
        }),
    );

    registerMethodFallback(
        router,

        PAYMENT_ROUTE_PATHS.CANCEL,

        ['POST'],
    );

    /* =====================================================
       CUSTOMER PAYMENT DETAILS

       GET /payments/:id

       Register the generic identifier
       route after the static paths.
    ===================================================== */

    router.get(
        PAYMENT_ROUTE_PATHS.DETAILS,

        ...createCustomerPaymentDetailsHandlers({
            customerRateLimiter,
        }),
    );

    registerMethodFallback(
        router,

        PAYMENT_ROUTE_PATHS.DETAILS,

        ['GET'],
    );

    /*
     * Do not add:
     *
     * router.use(notFound)
     * router.use(errorHandler)
     * router.all('*', ...)
     *
     * Unmatched requests must continue
     * to the application's centralized
     * routing and error middleware.
     */

    return router;
}

/* =========================================================
   CREATE ACCOUNT ORDER PAYMENTS ROUTER

   Relative mounting path:
   /account/orders

   Supported endpoint:
   GET /:id/payments

   This router does not own:
   - GET /
   - GET /:id
   - GET /:id/tracking
   - POST /:id/cancel

   Those remain Orders operations.
========================================================= */

export function createAccountOrderPaymentsRouter(
    options = {},
) {
    const {
        customerRateLimiter,
    } =
        normalizePaymentRouterOptions(
            options,
        );

    const router =
        Router();

    router.get(
        PAYMENT_ROUTE_PATHS.ORDER_PAYMENTS,

        ...createCustomerOrderPaymentsHandlers({
            customerRateLimiter,
        }),
    );

    registerMethodFallback(
        router,

        PAYMENT_ROUTE_PATHS.ORDER_PAYMENTS,

        ['GET'],
    );

    /*
     * No router-wide authentication
     * middleware or fallback is applied.
     *
     * Requests unrelated to order payment
     * history must pass through without
     * interception.
     */

    return router;
}

/* =========================================================
   VALIDATION INTEGRATION REPORT

   Internal configuration inspection.

   This helper does not expose an HTTP
   endpoint and does not execute payment
   operations or database queries.
========================================================= */

export function getPaymentRouteValidationIntegration() {
    const operations =
        Object.values(
            PAYMENT_CONTROLLER_OPERATIONS,
        );

    const validators =
        operations.map(
            (operation) => {
                const exportName =
                    PAYMENT_ROUTE_VALIDATORS[
                        operation
                    ];

                let validationOperation =
                    null;

                let operationAvailable =
                    false;

                try {
                    validationOperation =
                        resolvePaymentValidationOperation(
                            operation,
                        );

                    operationAvailable =
                        true;
                } catch {
                    operationAvailable =
                        false;
                }

                const validatorAvailable =
                    typeof paymentsValidation[
                        exportName
                    ] === 'function';

                return {
                    operation,

                    validationOperation,

                    exportName,

                    operationAvailable,

                    validatorAvailable,

                    available:
                        operationAvailable
                        && validatorAvailable,
                };
            },
        );

    const accessorAvailable =
        typeof paymentsValidation
            .requireValidatedPaymentRequest
        === 'function';

    const validationOperations =
        validators
            .filter(
                (validator) =>
                    validator.operationAvailable,
            )
            .map(
                (validator) =>
                    validator.validationOperation,
            );

    const uniqueOperations =
        new Set(
            validationOperations,
        );

    const operationsUnique =
        validationOperations.length
        === uniqueOperations.size;

    return {
        accessorAvailable,

        operationsUnique,

        allValidatorsAvailable:
            validators.every(
                (validator) =>
                    validator.available,
            ),

        validationIntegrationReady:
            accessorAvailable

            && operationsUnique

            && validators.every(
                (validator) =>
                    validator.available,
            ),

        validators,
    };
}

/* =========================================================
   PAYMENT ROUTE CONFIGURATION SUMMARY

   Internal inspection only.

   Does not expose provider credentials,
   sandbox controls or settlement
   operations.
========================================================= */

export function getPaymentsRouterConfiguration() {
    return {
        basePath:
            PAYMENT_ROUTER_CONFIG
                .BASE_PATH,

        accountOrdersBasePath:
            PAYMENT_ROUTER_CONFIG
                .ACCOUNT_ORDERS_BASE_PATH,

        primaryRouteCount:
            7,

        accountOrderPaymentRouteCount:
            1,

        totalPublicApiRouteCount:
            8,

        publicUnauthenticatedRouteCount:
            2,

        authenticatedRouteCount:
            6,

        guardedMutationRouteCount:
            3,

        publicConfigurationAvailableWhenDisabled:
            true,

        globalRateLimiting:
            true,

        globalCsrfProtection:
            true,

        privateNoStore:
            true,

        persistentIdempotencyImplementedByRouter:
            false,

        livePaymentInitiationAvailable:
            false,

        livePaymentRetryAvailable:
            false,

        livePaymentCancellationAvailable:
            false,

        sandboxRoutesRegistered:
            false,

        reconciliationRoutesRegistered:
            false,

        providerCallbackRoutesRegistered:
            false,

        settlementRoutesRegistered:
            false,

        programPaymentRoutesRegistered:
            false,

        refundRoutesRegistered:
            false,

        accountOrderRouterCompositionRequired:
            true,

        validation:
            getPaymentRouteValidationIntegration(),
    };
}

/* =========================================================
   DEFAULT ROUTER INSTANCES
========================================================= */

export const paymentsRouter =
    createPaymentsRouter();

export const accountOrderPaymentsRouter =
    createAccountOrderPaymentsRouter();

/* =========================================================
   PAYMENT ROUTER MAP

   This map documents the intended
   relative mounting paths.

   Do not register the account Orders
   mounting path twice in the central
   module registry.

   Step 31.6 must compose the account
   payment history router into the
   existing Orders router.
========================================================= */

export const paymentsRouterMap =
    Object.freeze({
        [PAYMENT_ROUTER_CONFIG.BASE_PATH]:
            paymentsRouter,

        [PAYMENT_ROUTER_CONFIG.ACCOUNT_ORDERS_BASE_PATH]:
            accountOrderPaymentsRouter,
    });

/* =========================================================
   DEFAULT EXPORT

   Export the primary router to support
   the existing central module registry.

   The account order payment router is
   available as a separate named export.
========================================================= */

export default paymentsRouter;
