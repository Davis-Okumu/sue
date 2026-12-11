import { Router } from 'express';

import {
    validateCouponEligibility,
} from '../coupons/coupons.validation.js';

import {
    createValidateCheckoutCouponHandlers,
} from '../coupons/coupons.routes.js';

import {
    authConfig,
    cartConfig,
    checkoutConfig,
    rateLimitConfig,
} from '../../config/env.js';

import {
    requireSession,
} from '../../config/session.js';

import {
    authenticate,
    clearRequestAuthentication,
    hasCustomerSessionMarkers,
    isCustomerAuthenticated,
} from '../../middleware/authenticate.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import * as checkoutController
    from './checkout.controller.js';

import * as checkoutService
    from './checkout.service.js';

import * as checkoutValidation
    from './checkout.validation.js';

/* =========================================================
   SUE — CHECKOUT ROUTES

   File:
   src/modules/checkout/checkout.routes.js

   Mount:
   /api/v1/checkout

   Responsibilities:
   - Checkout endpoint registration
   - Feature availability guards
   - Customer authentication
   - Guest checkout authorization
   - Request validation integration
   - Private response headers
   - Rate limiter integration
   - HTTP method enforcement

   Important:
   Global CSRF protection is handled by app.js.

   Order creation belongs to the Orders module.
   Payment processing belongs to the Payments module.
========================================================= */

/* =========================================================
   ROUTE PATHS
========================================================= */

export const CHECKOUT_ROUTE_PATHS =
    Object.freeze({
        CONFIG:
            '/config',

        DELIVERY_METHODS:
            '/delivery-methods',

        QUOTE:
            '/quote',

        VALIDATE_COUPON:
            '/coupons/validate',

        CONFIRMATION:
            '/confirmation',
    });

/* =========================================================
   VALIDATION OPERATIONS

   These values must match the operation names
   expected by checkout.controller.js.
========================================================= */

export const CHECKOUT_VALIDATION_OPERATIONS =
    Object.freeze({
        DELIVERY_METHODS:
            'deliveryMethods',

        QUOTE:
            'quote',

        COUPON_VALIDATION:
            'couponValidation',

        CONFIRMATION:
            'confirmation',
    });

/* =========================================================
   ROUTE ERROR CODES
========================================================= */

export const CHECKOUT_ROUTE_ERROR_CODES =
    Object.freeze({
        CHECKOUT_DISABLED:
            'CHECKOUT_DISABLED',

        AUTH_DISABLED:
            'AUTH_DISABLED',

        AUTH_REQUIRED:
            'AUTH_REQUIRED',

        GUEST_CHECKOUT_DISABLED:
            'GUEST_CHECKOUT_DISABLED',

        INVALID_AUTH_CONTEXT:
            'INVALID_AUTH_CONTEXT',

        VALIDATION_UNAVAILABLE:
            'CHECKOUT_VALIDATION_UNAVAILABLE',

        INVALID_VALIDATION_RESULT:
            'INVALID_CHECKOUT_VALIDATION_RESULT',

        METHOD_NOT_ALLOWED:
            'METHOD_NOT_ALLOWED',
    });

/* =========================================================
   ROUTE ERROR CREATION
========================================================= */

function createRouteError(
    statusCode,
    code,
    message,
    details = null,
) {
    return new ApiError(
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
}

/* =========================================================
   MIDDLEWARE WRAPPER

   Supports synchronous and asynchronous guards
   while forwarding exceptions to the central
   Express error handler.
========================================================= */

function createCheckoutMiddleware(handler) {
    return async function checkoutMiddleware(
        req,
        res,
        next,
    ) {
        try {
            await handler(req, res);

            return next();
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   GENERAL OBJECT VALIDATION
========================================================= */

function isObject(value) {
    return (
        value !== null
        && typeof value === 'object'
        && !Array.isArray(value)
    );
}

/* =========================================================
   CHECKOUT FEATURE GUARD

   Configuration remains discoverable through
   GET /checkout/config.

   Operational endpoints require Checkout
   to be enabled.
========================================================= */

export const requireCheckoutEnabled =
    createCheckoutMiddleware(() => {
        checkoutService.assertCheckoutEnabled();
    });

/* =========================================================
   CHECKOUT PREVIEW GUARD
========================================================= */

export const requireCheckoutPreviewEnabled =
    createCheckoutMiddleware(() => {
        checkoutService
            .assertCheckoutPreviewEnabled();
    });

/* =========================================================
   SHIPPING FEATURE GUARD
========================================================= */

export const requireCheckoutShippingEnabled =
    createCheckoutMiddleware(() => {
        checkoutService
            .assertCheckoutShippingEnabled();
    });

/* =========================================================
   COUPON FEATURE GUARD
========================================================= */

export const requireCheckoutCouponsEnabled =
    createCheckoutMiddleware(() => {
        checkoutService
            .assertCheckoutCouponsEnabled();
    });

/* =========================================================
   AUTHENTICATION AVAILABILITY GUARD
========================================================= */

export const requireCheckoutAuthenticationEnabled =
    createCheckoutMiddleware(() => {
        if (!authConfig.enabled) {
            throw createRouteError(
                503,

                CHECKOUT_ROUTE_ERROR_CODES
                    .AUTH_DISABLED,

                'Customer authentication is currently unavailable.',
            );
        }
    });

/* =========================================================
   CUSTOMER AUTHENTICATION MARKERS

   The existing authentication middleware checks
   customer ID, authentication timestamp and
   authentication version session markers.

   Additional request-level authentication markers
   are checked to prevent an inconsistent customer
   context from silently becoming a guest.
========================================================= */

function hasCheckoutAuthenticationMarkers(req) {
    return (
        hasCustomerSessionMarkers(req)

        || req.customerId != null

        || req.customer != null

        || req.auth?.authenticated === true

        || req.auth?.type === 'customer'

        || req.auth?.customerId != null
    );
}

/* =========================================================
   OPTIONAL CHECKOUT AUTHENTICATION

   Genuine guests may proceed to the guest
   checkout availability guard.

   Requests containing customer authentication
   markers must pass required authentication.

   Invalid or expired authenticated sessions
   must not silently become guest sessions.
========================================================= */

export function authenticateCheckoutVisitor(
    req,
    res,
    next,
) {
    try {
        requireSession(req);

        if (
            hasCheckoutAuthenticationMarkers(req)
        ) {
            if (!authConfig.enabled) {
                return next(
                    createRouteError(
                        503,

                        CHECKOUT_ROUTE_ERROR_CODES
                            .AUTH_DISABLED,

                        'Customer authentication is currently unavailable.',
                    ),
                );
            }

            return authenticate(
                req,
                res,
                next,
            );
        }

        clearRequestAuthentication(
            req,
            res,
        );

        return next();
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   CHECKOUT VISITOR AUTHORIZATION

   Authenticated customers are permitted.

   Guests are permitted only when both:
   - Guest shopping carts are enabled.
   - Guest checkout is enabled.

   Cart ownership is independently verified
   by checkout.service.js.
========================================================= */

export const requireCheckoutVisitorAccess =
    createCheckoutMiddleware((req) => {
        requireSession(req);

        if (isCustomerAuthenticated(req)) {
            checkoutService
                .requireCheckoutCustomerId(req);

            return;
        }

        if (
            hasCheckoutAuthenticationMarkers(req)
        ) {
            throw createRouteError(
                401,

                CHECKOUT_ROUTE_ERROR_CODES
                    .INVALID_AUTH_CONTEXT,

                'A valid customer session is required.',
            );
        }

        if (
            !cartConfig.guestEnabled
            || !checkoutConfig.guestEnabled
        ) {
            throw createRouteError(
                401,

                CHECKOUT_ROUTE_ERROR_CODES
                    .GUEST_CHECKOUT_DISABLED,

                'Please sign in before proceeding to checkout.',
            );
        }
    });

/* =========================================================
   REQUIRED CUSTOMER ACCESS

   Used by order confirmation.

   Guest confirmation remains unavailable until
   verified guest order access is implemented.
========================================================= */

export const requireCheckoutCustomerAccess =
    createCheckoutMiddleware((req) => {
        requireSession(req);

        if (!isCustomerAuthenticated(req)) {
            throw createRouteError(
                401,

                CHECKOUT_ROUTE_ERROR_CODES
                    .AUTH_REQUIRED,

                'Please sign in to retrieve your order.',
            );
        }

        checkoutService
            .requireCheckoutCustomerId(req);
    });

/* =========================================================
   VALIDATION EXPORT NAMES

   These correspond to the previously generated
   Step 28.2 checkout.validation.js functions.
========================================================= */

export const CHECKOUT_VALIDATOR_NAMES =
    Object.freeze({
        DELIVERY_METHODS:
            'validateGetCheckoutDeliveryMethodsRequest',

        QUOTE:
            'validateGetCheckoutQuoteRequest',

        COUPON_VALIDATION:
            'validateCheckoutCouponRequest',

        CONFIRMATION:
            'validateGetCheckoutConfirmationRequest',
    });

/* =========================================================
   VALIDATION AVAILABILITY

   Missing validation functions must never result
   in unvalidated requests reaching controllers.

   Namespace imports allow the router to report
   an unavailable validator without falling back
   to raw client input.
========================================================= */

export function getCheckoutValidationAvailability() {
    const validators = Object.values(
        CHECKOUT_VALIDATOR_NAMES,
    );

    const missing = validators.filter(
        (name) =>
            typeof checkoutValidation[name]
            !== 'function',
    );

    return {
        ready:
            missing.length === 0,

        missing,
    };
}

/* =========================================================
   VALIDATED REQUEST ADAPTER

   Step 28.2 validators return:

   {
       params: {},
       query: {},
       body: {}
   }

   Step 28.4 controllers expect:

   req.validatedCheckoutRequest = {
       operation: 'quote',
       params: {},
       query: {},
       body: {}
   };

   This adapter reconciles both interfaces.

   No unvalidated request fallback is permitted.
========================================================= */

export function createCheckoutValidationMiddleware({
    operation,
    validatorName,
}) {
    return async function validateCheckoutRequest(
        req,
        _res,
        next,
    ) {
        try {
            /*
             * Remove any previous checkout
             * validation result.
             */

            delete req.validatedCheckoutRequest;

            const validator =
                checkoutValidation[validatorName];

            if (
                typeof validator !== 'function'
            ) {
                throw createRouteError(
                    503,

                    CHECKOUT_ROUTE_ERROR_CODES
                        .VALIDATION_UNAVAILABLE,

                    'Checkout request validation is currently unavailable.',
                );
            }

            /*
             * Provide the request components
             * expected by Step 28.2.
             *
             * The validator is responsible for
             * parsing and normalizing these values.
             */

            const validated =
                await validator({
                    params:
                        req.params ?? {},

                    query:
                        req.query ?? {},

                    body:
                        req.body,
                });

            if (
                !isObject(validated)

                || !isObject(validated.params)

                || !isObject(validated.query)

                || !isObject(validated.body)
            ) {
                throw createRouteError(
                    500,

                    CHECKOUT_ROUTE_ERROR_CODES
                        .INVALID_VALIDATION_RESULT,

                    'The checkout validator returned an invalid request structure.',
                );
            }

            /*
             * Only normalized validator output
             * reaches the Checkout controller.
             */

            req.validatedCheckoutRequest =
                Object.freeze({
                    operation,

                    params:
                        validated.params,

                    query:
                        validated.query,

                    body:
                        validated.body,
                });

            return next();
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   DELIVERY METHODS VALIDATION
========================================================= */

export const validateCheckoutDeliveryMethods =
    createCheckoutValidationMiddleware({
        operation:
            CHECKOUT_VALIDATION_OPERATIONS
                .DELIVERY_METHODS,

        validatorName:
            CHECKOUT_VALIDATOR_NAMES
                .DELIVERY_METHODS,
    });

/* =========================================================
   QUOTATION VALIDATION
========================================================= */

export const validateCheckoutQuote =
    createCheckoutValidationMiddleware({
        operation:
            CHECKOUT_VALIDATION_OPERATIONS
                .QUOTE,

        validatorName:
            CHECKOUT_VALIDATOR_NAMES
                .QUOTE,
    });

/* =========================================================
   COUPON VALIDATION
========================================================= */

export const validateCheckoutCoupon =
    createCheckoutValidationMiddleware({
        operation:
            CHECKOUT_VALIDATION_OPERATIONS
                .COUPON_VALIDATION,

        validatorName:
            CHECKOUT_VALIDATOR_NAMES
                .COUPON_VALIDATION,
    });

/* =========================================================
   CONFIRMATION VALIDATION
========================================================= */

export const validateCheckoutConfirmation =
    createCheckoutValidationMiddleware({
        operation:
            CHECKOUT_VALIDATION_OPERATIONS
                .CONFIRMATION,

        validatorName:
            CHECKOUT_VALIDATOR_NAMES
                .CONFIRMATION,
    });

/* =========================================================
   RATE LIMITER INTEGRATION

   The application already applies a general
   API rate limiter globally.

   Dedicated Checkout rate limiters may be
   injected when constructing the router.

   Do not reuse login or password reset limits
   for ordinary checkout activity.

   No duplicate general limiter is registered.
========================================================= */

function normalizeRateLimiter(
    limiter,
    name,
) {
    if (limiter == null) {
        return null;
    }

    if (typeof limiter !== 'function') {
        throw new TypeError(
            `${name} must be an Express middleware function.`,
        );
    }

    return limiter;
}

/* =========================================================
   RATE LIMITER RESOLUTION
========================================================= */

function resolveCheckoutRateLimiters({
    readRateLimiter = null,

    mutationRateLimiter = null,

    quoteRateLimiter = null,

    couponRateLimiter = null,

    confirmationRateLimiter = null,
} = {}) {
    const read = normalizeRateLimiter(
        readRateLimiter,
        'readRateLimiter',
    );

    const mutation = normalizeRateLimiter(
        mutationRateLimiter,
        'mutationRateLimiter',
    );

    const quote = normalizeRateLimiter(
        quoteRateLimiter,
        'quoteRateLimiter',
    );

    const coupon = normalizeRateLimiter(
        couponRateLimiter,
        'couponRateLimiter',
    );

    const confirmation = normalizeRateLimiter(
        confirmationRateLimiter,
        'confirmationRateLimiter',
    );

    if (!rateLimitConfig.enabled) {
        return {
            read: [],

            quote: [],

            coupon: [],

            confirmation: [],
        };
    }

    return {
        read:
            read
                ? [read]
                : [],

        quote:
            quote
                ? [quote]
                : mutation
                    ? [mutation]
                    : [],

        coupon:
            coupon
                ? [coupon]
                : mutation
                    ? [mutation]
                    : [],

        confirmation:
            confirmation
                ? [confirmation]
                : mutation
                    ? [mutation]
                    : [],
    };
}

/* =========================================================
   METHOD NOT ALLOWED

   Known Checkout endpoints return HTTP 405
   when accessed using unsupported methods.

   OPTIONS requests are forwarded so existing
   CORS and preflight handling remain intact.
========================================================= */

function createMethodNotAllowedHandler(
    allowedMethods,
) {
    const methods = [
        ...new Set([
            ...allowedMethods,

            'OPTIONS',
        ]),
    ];

    return function checkoutMethodNotAllowed(
        req,
        res,
        next,
    ) {
        if (req.method === 'OPTIONS') {
            return next();
        }

        res.setHeader(
            'Allow',

            methods.join(', '),
        );

        return next(
            createRouteError(
                405,

                CHECKOUT_ROUTE_ERROR_CODES
                    .METHOD_NOT_ALLOWED,

                'The requested HTTP method is not supported for this checkout endpoint.',

                {
                    allowedMethods:
                        methods,
                },
            ),
        );
    };
}

/* =========================================================
   CHECKOUT ROUTER FACTORY
========================================================= */

export function createCheckoutRouter(
    options = {},
) {
    const router = Router();

    const rateLimiters =
        resolveCheckoutRateLimiters(options);

    /*
     * Apply private response headers before
     * route-level authentication, validation
     * and feature availability checks.
     */

    router.use(
        checkoutController
            .checkoutResponseHeaders,
    );

    /* =====================================================
       1. CHECKOUT CONFIGURATION

       GET /api/v1/checkout/config

       Access:
       Public.

       Configuration is not blocked by the
       operational Checkout feature guard.
    ===================================================== */

    router.get(
        CHECKOUT_ROUTE_PATHS.CONFIG,

        ...rateLimiters.read,

        checkoutController
            .getCheckoutConfigController,
    );

    /* =====================================================
       2. AVAILABLE DELIVERY METHODS

       GET /api/v1/checkout/delivery-methods

       Access:
       Public.

       Query:
       - country
       - county
       - city
       - area
       - Other supported destination fields

       Only normalized validation output is
       forwarded to the service.
    ===================================================== */

    router.get(
        CHECKOUT_ROUTE_PATHS.DELIVERY_METHODS,

        ...rateLimiters.read,

        requireCheckoutEnabled,

        requireCheckoutShippingEnabled,

        validateCheckoutDeliveryMethods,

        checkoutController
            .getCheckoutDeliveryMethodsController,
    );

    /* =====================================================
       3. CHECKOUT QUOTATION

       POST /api/v1/checkout/quote

       Access:
       Authenticated customer or eligible guest.

       Security:
       - Valid session
       - Strict customer authentication
       - Guest checkout feature checks
       - Cart ownership verification
       - Validated quotation request
       - Authoritative service pricing
       - Signed quotation generation

       Global CSRF protection applies.
    ===================================================== */

    router.post(
        CHECKOUT_ROUTE_PATHS.QUOTE,

        ...rateLimiters.quote,

        requireCheckoutPreviewEnabled,

        authenticateCheckoutVisitor,

        requireCheckoutVisitorAccess,

        validateCheckoutQuote,

        checkoutController
            .getCheckoutQuoteController,
    );

    /* =====================================================
       4. COUPON ELIGIBILITY VALIDATION

       POST /api/v1/checkout/coupons/validate

       Access:
       Authenticated customer or eligible guest.

       Security:
       - Valid session
       - Cart ownership verification
       - Coupon feature availability
       - Validated coupon code

       This endpoint does not redeem coupons
       or consume coupon usage.

       Global CSRF protection applies.
    ===================================================== */

    router.post(
        CHECKOUT_ROUTE_PATHS.VALIDATE_COUPON,

        ...rateLimiters.coupon,

        requireCheckoutPreviewEnabled,

        requireCheckoutCouponsEnabled,

        authenticateCheckoutVisitor,

        requireCheckoutVisitorAccess,

        ...createValidateCheckoutCouponHandlers({
            validationMiddleware:
                validateCouponEligibility,

            includeResponseHeaders:
                false,
        }),
    );

    /* =====================================================
       5. ORDER CONFIRMATION

       POST /api/v1/checkout/confirmation

       Access:
       Authenticated customer only.

       This endpoint retrieves an existing
       authorized order.

       It does not:
       - Create an order
       - Confirm a payment
       - Change an order status

       Do not require preview availability here.
       Existing customers should be able to
       retrieve orders independently of new
       checkout quotation availability.

       Global CSRF protection applies.
    ===================================================== */

    router.post(
        CHECKOUT_ROUTE_PATHS.CONFIRMATION,

        ...rateLimiters.confirmation,

        requireCheckoutAuthenticationEnabled,

        authenticate,

        requireCheckoutCustomerAccess,

        validateCheckoutConfirmation,

        checkoutController
            .getCheckoutConfirmationController,
    );

    /* =====================================================
       HTTP METHOD ENFORCEMENT
    ===================================================== */

    router.all(
        CHECKOUT_ROUTE_PATHS.CONFIG,

        createMethodNotAllowedHandler([
            'GET',

            'HEAD',
        ]),
    );

    router.all(
        CHECKOUT_ROUTE_PATHS.DELIVERY_METHODS,

        createMethodNotAllowedHandler([
            'GET',

            'HEAD',
        ]),
    );

    router.all(
        CHECKOUT_ROUTE_PATHS.QUOTE,

        createMethodNotAllowedHandler([
            'POST',
        ]),
    );

    router.all(
        CHECKOUT_ROUTE_PATHS.VALIDATE_COUPON,

        createMethodNotAllowedHandler([
            'POST',
        ]),
    );

    router.all(
        CHECKOUT_ROUTE_PATHS.CONFIRMATION,

        createMethodNotAllowedHandler([
            'POST',
        ]),
    );

    /*
     * Unknown routes are forwarded to the
     * existing central not-found middleware.
     */

    return router;
}

/* =========================================================
   DEFAULT CHECKOUT ROUTER

   Uses the existing application-level general
   rate limiter.

   Dedicated Checkout limiters can be supplied
   through createCheckoutRouter() during central
   registration when configured.
========================================================= */

export const checkoutRouter =
    createCheckoutRouter();

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default checkoutRouter;
