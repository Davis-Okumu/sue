import { Router } from 'express';

import {
    validateCouponApplication,
    validateCouponRemoval,
} from '../coupons/coupons.validation.js';

import {
    createApplyCartCouponHandlers,
    createRemoveCartCouponHandlers,
} from '../coupons/coupons.routes.js';

import {
    SESSION_KEYS,
} from '../../config/session.js';

import {
    authenticate,
    clearRequestAuthentication,
} from '../../middleware/authenticate.js';

import {
    methodNotAllowed,
} from '../../middleware/not-found.js';

import {
    setCartResponseHeaders,

    getCartController,
    addCartItemController,
    updateCartItemController,
    removeCartItemController,
    clearCartController,
    mergeCartController,
    validateCartController,
    estimateCartShippingController,
    getCartSummaryController,
} from './cart.controller.js';

import {
    validateGetCart,
    validateAddCartItem,
    validateUpdateCartItem,
    validateRemoveCartItem,
    validateClearCart,
    validateMergeCart,
    validateCurrentCart,
    validateEstimateCartShipping,
    validateGetCartSummary,
} from './cart.validation.js';

import {
    assertCartServerSyncEnabled,
    assertGuestCartEnabled,
    assertCartMergeEnabled,
    assertCartValidationEnabled,
    assertCouponsEnabled,
    assertShippingEstimatesEnabled,
    getCartCustomerId,
} from './cart.service.js';

/* =========================================================
   SUE — CART ROUTES

   File:
   src/modules/cart/cart.routes.js

   Central mount:
   /api/v1/cart

   Responsibilities:
   - Register all eleven cart endpoints
   - Support guest and customer carts
   - Enforce customer authentication for merging
   - Apply CSRF protection
   - Enforce feature availability
   - Validate incoming requests
   - Prevent private response caching
   - Handle unsupported HTTP methods
========================================================= */

/* =========================================================
   ROUTER CONFIGURATION
========================================================= */

export const CART_ROUTE_PATHS = Object.freeze({
    ROOT: '/',

    ITEMS: '/items',

    ITEM: '/items/:itemId',

    MERGE: '/merge',

    VALIDATE: '/validate',

    COUPON: '/coupon',

    SHIPPING: '/shipping',

    SUMMARY: '/summary',
});

/* =========================================================
   FEATURE GUARD FACTORY

   Convert synchronous service assertions
   into standard Express middleware.

   All errors are forwarded to the
   application's global error handler.
========================================================= */

function createFeatureGuard(assertion) {
    if (typeof assertion !== 'function') {
        throw new TypeError(
            'A cart feature assertion is required.',
        );
    }

    return function cartFeatureGuard(
        _req,
        _res,
        next,
    ) {
        try {
            assertion();

            return next();
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   CART FEATURE GUARDS
========================================================= */

export const requireCartEnabled =
    createFeatureGuard(
        assertCartServerSyncEnabled,
    );

export const requireCartMergeEnabled =
    createFeatureGuard(
        assertCartMergeEnabled,
    );

export const requireCartValidationEnabled =
    createFeatureGuard(
        assertCartValidationEnabled,
    );

export const requireCartCouponsEnabled =
    createFeatureGuard(
        assertCouponsEnabled,
    );

export const requireCartShippingEnabled =
    createFeatureGuard(
        assertShippingEstimatesEnabled,
    );

/* =========================================================
   PRIVATE RESPONSE PROTECTION

   Apply cache protection before route
   authentication and validation.

   This also protects errors generated
   by subsequent route middleware.
========================================================= */

function protectCartResponse(
    _req,
    res,
    next,
) {
    setCartResponseHeaders(res);

    return next();
}

/* =========================================================
   OPTIONAL CART AUTHENTICATION

   Reuse the existing required customer
   authentication middleware whenever a
   customer session identifier exists.

   Genuine anonymous sessions may continue.

   Invalid authenticated sessions must
   not silently become guest sessions.

   No customer identity is accepted from:
   - Request bodies
   - Query parameters
   - Route parameters
   - Arbitrary request headers
========================================================= */

export function authenticateCartOwner(
    req,
    res,
    next,
) {
    const hasCustomerSession =
        req.session?.[
            SESSION_KEYS.CUSTOMER_ID
        ] != null;

    const hasAuthenticationContext =
        req.customerId != null
        || req.customer != null
        || req.auth?.authenticated === true;

    if (
        hasCustomerSession
        || hasAuthenticationContext
    ) {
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
}

/* =========================================================
   GUEST AND CUSTOMER ACCESS GUARD

   Authenticated customers may access
   their own carts.

   Anonymous visitors may access guest
   carts only when guest carts are enabled.
========================================================= */

export function requireCartOwnerAccess(
    req,
    _res,
    next,
) {
    try {
        const customerId =
            getCartCustomerId(req);

        if (customerId === null) {
            assertGuestCartEnabled();
        }

        return next();
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   SHARED OWNER MIDDLEWARE

   Used by routes supporting both
   customers and anonymous visitors.
========================================================= */

const cartOwnerMiddleware = [
    authenticateCartOwner,

    requireCartOwnerAccess,
];

/* =========================================================
   CREATE CART ROUTER

   The optional rate limiter arguments
   allow integration with the existing
   centralized rate limiting system.

   Do not create a separate in-memory
   rate limiting store in this module.
========================================================= */

export function createCartRouter({
    readRateLimiter = null,

    mutationRateLimiter = null,

    mergeRateLimiter = null,

    couponRateLimiter = null,

    shippingRateLimiter = null,
} = {}) {
    const router = Router();

    /* =====================================================
       RATE LIMITER CONFIGURATION
    ===================================================== */

    const configuredLimiters = {
        readRateLimiter,

        mutationRateLimiter,

        mergeRateLimiter,

        couponRateLimiter,

        shippingRateLimiter,
    };

    for (
        const [name, middleware]
        of Object.entries(configuredLimiters)
    ) {
        if (
            middleware !== null
            && typeof middleware !== 'function'
        ) {
            throw new TypeError(
                `${name} must be an Express middleware function.`,
            );
        }
    }

    function resolveRateLimiter(middleware) {
        return middleware
            ? [middleware]
            : [];
    }

    const readLimits =
        resolveRateLimiter(
            readRateLimiter,
        );

    const mutationLimits =
        resolveRateLimiter(
            mutationRateLimiter,
        );

    const mergeLimits =
        resolveRateLimiter(
            mergeRateLimiter
            ?? mutationRateLimiter,
        );

    const couponLimits =
        resolveRateLimiter(
            couponRateLimiter
            ?? mutationRateLimiter,
        );

    const shippingLimits =
        resolveRateLimiter(
            shippingRateLimiter
            ?? mutationRateLimiter,
        );

    /* =====================================================
       ROUTER-LEVEL MIDDLEWARE

       CSRF middleware automatically excludes
       GET, HEAD and OPTIONS requests.
    ===================================================== */

    router.use(
        protectCartResponse,
    );

    router.use(
        requireCartEnabled,
    );


    /* =====================================================
       1. GET CURRENT CART

       GET /api/v1/cart
    ===================================================== */

    router.get(
        CART_ROUTE_PATHS.ROOT,

        ...readLimits,

        ...cartOwnerMiddleware,

        validateGetCart,

        getCartController,
    );

    /* =====================================================
       2. ADD CART ITEM

       POST /api/v1/cart/items
    ===================================================== */

    router.post(
        CART_ROUTE_PATHS.ITEMS,

        ...mutationLimits,

        ...cartOwnerMiddleware,

        validateAddCartItem,

        addCartItemController,
    );

    /* =====================================================
       3. UPDATE CART ITEM

       PATCH /api/v1/cart/items/:itemId
    ===================================================== */

    router.patch(
        CART_ROUTE_PATHS.ITEM,

        ...mutationLimits,

        ...cartOwnerMiddleware,

        validateUpdateCartItem,

        updateCartItemController,
    );

    /* =====================================================
       4. REMOVE CART ITEM

       DELETE /api/v1/cart/items/:itemId
    ===================================================== */

    router.delete(
        CART_ROUTE_PATHS.ITEM,

        ...mutationLimits,

        ...cartOwnerMiddleware,

        validateRemoveCartItem,

        removeCartItemController,
    );

    /* =====================================================
       5. CLEAR CART

       DELETE /api/v1/cart
    ===================================================== */

    router.delete(
        CART_ROUTE_PATHS.ROOT,

        ...mutationLimits,

        ...cartOwnerMiddleware,

        validateClearCart,

        clearCartController,
    );

    /* =====================================================
       6. MERGE GUEST CART

       POST /api/v1/cart/merge

       Authentication is mandatory.

       The request must include a valid
       Idempotency-Key header.
    ===================================================== */

    router.post(
        CART_ROUTE_PATHS.MERGE,

        ...mergeLimits,

        authenticate,

        requireCartMergeEnabled,

        validateMergeCart,

        mergeCartController,
    );

    /* =====================================================
       7. VALIDATE CART

       POST /api/v1/cart/validate
    ===================================================== */

    router.post(
        CART_ROUTE_PATHS.VALIDATE,

        ...mutationLimits,

        ...cartOwnerMiddleware,

        requireCartValidationEnabled,

        validateCurrentCart,

        validateCartController,
    );

    /* =====================================================
       8. APPLY COUPON

       POST /api/v1/cart/coupon
    ===================================================== */

    router.post(
        CART_ROUTE_PATHS.COUPON,

        ...couponLimits,

        ...cartOwnerMiddleware,

        requireCartCouponsEnabled,

        ...createApplyCartCouponHandlers({
            validationMiddleware:
                validateCouponApplication,

            includeResponseHeaders:
                false,
        }),
    );

    /* =====================================================
       9. REMOVE COUPON

       DELETE /api/v1/cart/coupon

       Deliberately exclude the coupon
       feature guard.

       Existing coupons must remain
       removable when application
       of new coupons is disabled.
    ===================================================== */

    router.delete(
        CART_ROUTE_PATHS.COUPON,

        ...mutationLimits,

        ...cartOwnerMiddleware,

        ...createRemoveCartCouponHandlers({
            validationMiddleware:
                validateCouponRemoval,

            includeResponseHeaders:
                false,
        }),
    );

    /* =====================================================
       10. ESTIMATE SHIPPING

       POST /api/v1/cart/shipping

       Requires shipping and shipping
       estimates to be enabled.
    ===================================================== */

    router.post(
        CART_ROUTE_PATHS.SHIPPING,

        ...shippingLimits,

        ...cartOwnerMiddleware,

        requireCartShippingEnabled,

        validateEstimateCartShipping,

        estimateCartShippingController,
    );

    /* =====================================================
       11. GET CART SUMMARY

       GET /api/v1/cart/summary
    ===================================================== */

    router.get(
        CART_ROUTE_PATHS.SUMMARY,

        ...readLimits,

        ...cartOwnerMiddleware,

        validateGetCartSummary,

        getCartSummaryController,
    );

    /* =====================================================
       METHOD NOT ALLOWED

       Register after supported methods.

       Unknown paths are left to the
       application's centralized
       not-found middleware.

       OPTIONS is left to CORS and
       preflight handling.
    ===================================================== */

    function rejectUnsupportedMethods(
        allowedMethods,
    ) {
        const handler =
            methodNotAllowed(
                allowedMethods,
            );

        return function cartMethodNotAllowed(
            req,
            res,
            next,
        ) {
            if (req.method === 'OPTIONS') {
                return next();
            }

            return handler(
                req,
                res,
                next,
            );
        };
    }

    router.all(
        CART_ROUTE_PATHS.ROOT,

        rejectUnsupportedMethods([
            'GET',
            'HEAD',
            'DELETE',
        ]),
    );

    router.all(
        CART_ROUTE_PATHS.ITEMS,

        rejectUnsupportedMethods([
            'POST',
        ]),
    );

    router.all(
        CART_ROUTE_PATHS.ITEM,

        rejectUnsupportedMethods([
            'PATCH',
            'DELETE',
        ]),
    );

    router.all(
        CART_ROUTE_PATHS.MERGE,

        rejectUnsupportedMethods([
            'POST',
        ]),
    );

    router.all(
        CART_ROUTE_PATHS.VALIDATE,

        rejectUnsupportedMethods([
            'POST',
        ]),
    );

    router.all(
        CART_ROUTE_PATHS.COUPON,

        rejectUnsupportedMethods([
            'POST',
            'DELETE',
        ]),
    );

    router.all(
        CART_ROUTE_PATHS.SHIPPING,

        rejectUnsupportedMethods([
            'POST',
        ]),
    );

    router.all(
        CART_ROUTE_PATHS.SUMMARY,

        rejectUnsupportedMethods([
            'GET',
            'HEAD',
        ]),
    );

    return router;
}

/* =========================================================
   DEFAULT CART ROUTER

   Ready for central API registration.

   Uses application-level rate limiting
   where configured.

   Dedicated cart rate limiters can
   be injected through createCartRouter.
========================================================= */

export const cartRouter =
    createCartRouter();

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default cartRouter;
