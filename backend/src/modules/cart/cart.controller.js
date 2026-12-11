import {
    sendOk,
    sendCreated,
} from '../../utils/api-response.js';

import * as cartService from './cart.service.js';

import {
    getValidatedCartRequest,

    parseGetCartRequest,
    parseAddCartItemRequest,
    parseUpdateCartItemRequest,
    parseRemoveCartItemRequest,
    parseClearCartRequest,
    parseMergeCartRequest,
    parseValidateCartRequest,
    parseApplyCartCouponRequest,
    parseRemoveCartCouponRequest,
    parseEstimateCartShippingRequest,
    parseGetCartSummaryRequest,
} from './cart.validation.js';

/* =========================================================
   SUE — CART CONTROLLER

   File:
   src/modules/cart/cart.controller.js

   Responsibilities:
   - Cart endpoint request handling
   - Validated request extraction
   - Trusted session context forwarding
   - Idempotency header handling
   - Cart service integration
   - Standard API responses
   - Private response cache protection
   - Centralized error forwarding
========================================================= */

/* =========================================================
   CONTROLLER CONFIGURATION
========================================================= */

export const CART_CONTROLLER_CONFIG = Object.freeze({
    CACHE_CONTROL: 'private, no-store, max-age=0',

    PRAGMA: 'no-cache',

    IDEMPOTENCY_HEADER: 'idempotency-key',
});

/* =========================================================
   PRIVATE RESPONSE HEADERS

   Shopping cart responses are specific
   to the current customer or guest session.

   They must not be cached by browsers,
   shared proxies or CDN services.
========================================================= */

export function setCartResponseHeaders(res) {
    res.set(
        'Cache-Control',
        CART_CONTROLLER_CONFIG.CACHE_CONTROL,
    );

    res.set(
        'Pragma',
        CART_CONTROLLER_CONFIG.PRAGMA,
    );

    res.set(
        'Expires',
        '0',
    );

    res.vary('Cookie');

    res.vary('Authorization');

    return res;
}

/* =========================================================
   VALIDATED REQUEST EXTRACTION

   Prefer the normalized request provided
   by cart validation middleware.

   Use the endpoint-specific parser as a
   fallback when necessary.

   Never overwrite req.query, req.body,
   req.params or req.session.
========================================================= */

function getCartRequest(
    req,
    parser,
) {
    return getValidatedCartRequest(
        req,
        parser,
    );
}

/* =========================================================
   CONTROLLER EXECUTION WRAPPER

   - Apply private response headers.
   - Execute the endpoint handler.
   - Forward errors to the global handler.
   - Avoid duplicate error responses.

   Authentication and CSRF protection
   remain the responsibility of middleware.
========================================================= */

function createCartController(handler) {
    if (typeof handler !== 'function') {
        throw new TypeError(
            'A cart controller handler is required.',
        );
    }

    return async function cartController(
        req,
        res,
        next,
    ) {
        try {
            setCartResponseHeaders(res);

            return await handler(
                req,
                res,
            );
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   IDEMPOTENCY HEADER PROTECTION

   Node.js may combine repeated HTTP
   header values.

   Inspect rawHeaders to reject duplicate
   Idempotency-Key headers explicitly.

   The validation module remains responsible
   for validating the key's format and length.
========================================================= */

function assertSingleIdempotencyHeader(req) {
    if (!Array.isArray(req.rawHeaders)) {
        return;
    }

    let occurrences = 0;

    for (
        let index = 0;
        index < req.rawHeaders.length;
        index += 2
    ) {
        const headerName =
            String(
                req.rawHeaders[index],
            ).toLowerCase();

        if (
            headerName ===
            CART_CONTROLLER_CONFIG.IDEMPOTENCY_HEADER
        ) {
            occurrences += 1;
        }
    }

    if (occurrences > 1) {
        throw new cartService.CartServiceError(
            'Multiple Idempotency-Key headers are not permitted.',

            'INVALID_IDEMPOTENCY_KEY',

            422,
        );
    }
}

/* =========================================================
   CART RESPONSE SERIALIZATION

   The service already serializes public
   cart objects and excludes internal
   ownership credentials.

   Do not return:
   - Raw guest tokens
   - Guest token hashes
   - Express session objects
   - Internal cart ownership objects
   - Raw database snapshots
   - Internal checkout context
========================================================= */

function serializeCartResult(result) {
    return result;
}

/* =========================================================
   1. GET CURRENT CART

   GET /api/v1/cart

   Access:
   - Authenticated customers
   - Guest sessions

   Behaviour:
   - Resolve the current cart.
   - Create an active cart when necessary.
   - Retrieve authoritative prices.
   - Calculate cart totals.
   - Return the public cart representation.
========================================================= */

export const getCartController =
    createCartController(
        async (req, res) => {
            getCartRequest(
                req,
                parseGetCartRequest,
            );

            const cart =
                await cartService.getCart(req);

            return sendOk(
                res,

                serializeCartResult(cart),
            );
        },
    );

/* =========================================================
   2. ADD ITEM TO CART

   POST /api/v1/cart/items

   Body:
   {
       bookId: "123",
       quantity: 2
   }

   Behaviour:
   - Validate the book identifier.
   - Validate the requested quantity.
   - Resolve trusted cart ownership.
   - Add or increment the book quantity.
   - Return updated cart totals.
========================================================= */

export const addCartItemController =
    createCartController(
        async (req, res) => {
            assertSingleIdempotencyHeader(req);

            const input =
                getCartRequest(
                    req,
                    parseAddCartItemRequest,
                );

            const result =
                await cartService.addCartItem(
                    req,
                    input.body,
                );

            return sendOk(
                res,

                serializeCartResult(result),
            );
        },
    );

/* =========================================================
   3. UPDATE CART ITEM QUANTITY

   PATCH /api/v1/cart/items/:itemId

   Body:
   {
       quantity: 3
   }

   Behaviour:
   - Validate the cart item identifier.
   - Validate the replacement quantity.
   - Enforce ownership.
   - Revalidate stock availability.
   - Return the updated cart.
========================================================= */

export const updateCartItemController =
    createCartController(
        async (req, res) => {
            assertSingleIdempotencyHeader(req);

            const input =
                getCartRequest(
                    req,
                    parseUpdateCartItemRequest,
                );

            const result =
                await cartService.updateCartItem(
                    req,

                    input.params.itemId,

                    input.body,
                );

            return sendOk(
                res,

                serializeCartResult(result),
            );
        },
    );

/* =========================================================
   4. REMOVE CART ITEM

   DELETE /api/v1/cart/items/:itemId

   Behaviour:
   - Validate the item identifier.
   - Resolve the current cart.
   - Remove only an owned cart item.
   - Recalculate totals and discounts.
   - Return the updated cart.

   Repeated removal remains safe.
========================================================= */

export const removeCartItemController =
    createCartController(
        async (req, res) => {
            const input =
                getCartRequest(
                    req,
                    parseRemoveCartItemRequest,
                );

            const result =
                await cartService.removeCartItem(
                    req,

                    input.params.itemId,
                );

            return sendOk(
                res,

                serializeCartResult(result),
            );
        },
    );

/* =========================================================
   5. CLEAR CURRENT CART

   DELETE /api/v1/cart

   Behaviour:
   - Resolve trusted cart ownership.
   - Remove all cart items.
   - Reset the applied coupon.
   - Reset the delivery selection.
   - Return the empty cart representation.

   Do not destroy the customer session.
========================================================= */

export const clearCartController =
    createCartController(
        async (req, res) => {
            getCartRequest(
                req,
                parseClearCartRequest,
            );

            const result =
                await cartService.clearCart(req);

            return sendOk(
                res,

                serializeCartResult(result),
            );
        },
    );

/* =========================================================
   6. MERGE GUEST CART

   POST /api/v1/cart/merge

   Required header:
   Idempotency-Key

   Body:
   {
       items: []
   }

   Access:
   Authenticated customers only.

   Behaviour:
   - Verify authenticated customer context.
   - Validate the merge request.
   - Validate the idempotency key.
   - Reconcile the persisted guest cart.
   - Preserve customer cart ownership.
   - Return the merged cart.

   Nonempty local imports remain blocked
   until durable idempotency is implemented.
========================================================= */

export const mergeCartController =
    createCartController(
        async (req, res) => {
            /*
             * The route must also use required
             * customer authentication middleware.
             *
             * This assertion provides an additional
             * service-level authentication check.
             */

            cartService.requireCartCustomerId(
                req,
            );

            assertSingleIdempotencyHeader(req);

            const input =
                getCartRequest(
                    req,
                    parseMergeCartRequest,
                );

            const result =
                await cartService.mergeCart(
                    req,

                    input.body,

                    {
                        idempotencyKey:
                            input.idempotencyKey,
                    },
                );

            return sendOk(
                res,

                serializeCartResult(result),
            );
        },
    );

/* =========================================================
   7. VALIDATE CURRENT CART

   POST /api/v1/cart/validate

   Body:
   {}

   Behaviour:
   - Resolve the current cart.
   - Validate current book availability.
   - Validate quantities.
   - Validate current prices.
   - Reevaluate coupon eligibility.
   - Evaluate delivery selection.
   - Evaluate checkout readiness.

   Validation is non-destructive.

   An invalid cart is a successful
   validation operation with valid=false,
   not necessarily an HTTP error.
========================================================= */

export const validateCartController =
    createCartController(
        async (req, res) => {
            getCartRequest(
                req,
                parseValidateCartRequest,
            );

            const result =
                await cartService.validateCart(
                    req,
                );

            return sendOk(
                res,

                serializeCartResult(result),
            );
        },
    );

/* =========================================================
   8. APPLY CART COUPON

   POST /api/v1/cart/coupon

   Body:
   {
       code: "WELCOME10"
   }

   Behaviour:
   - Validate the coupon code.
   - Resolve the current cart.
   - Validate coupon availability.
   - Calculate the authoritative discount.
   - Recalculate cart totals.
   - Return the updated cart.

   Never accept a client-supplied
   discount amount or percentage.
========================================================= */

export const applyCartCouponController =
    createCartController(
        async (req, res) => {
            assertSingleIdempotencyHeader(req);

            const input =
                getCartRequest(
                    req,
                    parseApplyCartCouponRequest,
                );

            const result =
                await cartService.applyCartCoupon(
                    req,

                    input.body,
                );

            return sendOk(
                res,

                serializeCartResult(result),
            );
        },
    );

/* =========================================================
   9. REMOVE CART COUPON

   DELETE /api/v1/cart/coupon

   Behaviour:
   - Resolve the current cart.
   - Remove the applied coupon.
   - Recalculate cart totals.
   - Return the updated cart.

   Coupon removal remains available
   when coupon application is disabled.
========================================================= */

export const removeCartCouponController =
    createCartController(
        async (req, res) => {
            getCartRequest(
                req,
                parseRemoveCartCouponRequest,
            );

            const result =
                await cartService.removeCartCoupon(
                    req,
                );

            return sendOk(
                res,

                serializeCartResult(result),
            );
        },
    );

/* =========================================================
   10. ESTIMATE CART SHIPPING

   POST /api/v1/cart/shipping

   Behaviour:
   - Validate the shipping destination.
   - Resolve the current cart.
   - Retrieve configured delivery methods.
   - Calculate provisional shipping costs.
   - Return available delivery estimates.

   This operation does not:
   - Persist a delivery address.
   - Select a delivery method.
   - Guarantee destination coverage.
   - Generate a durable shipping quote.
   - Create an order.
========================================================= */

export const estimateCartShippingController =
    createCartController(
        async (req, res) => {
            const input =
                getCartRequest(
                    req,
                    parseEstimateCartShippingRequest,
                );

            const result =
                await cartService.estimateCartShipping(
                    req,

                    input.body,
                );

            return sendOk(
                res,

                serializeCartResult(result),
            );
        },
    );

/* =========================================================
   11. GET CART SUMMARY

   GET /api/v1/cart/summary

   Behaviour:
   - Resolve the current cart.
   - Retrieve the current totals.
   - Retrieve coupon information.
   - Retrieve delivery information.
   - Return checkout eligibility.

   Does not create a new cart when
   an active cart does not exist.
========================================================= */

export const getCartSummaryController =
    createCartController(
        async (req, res) => {
            getCartRequest(
                req,
                parseGetCartSummaryRequest,
            );

            const result =
                await cartService.getCartSummary(
                    req,
                );

            return sendOk(
                res,

                serializeCartResult(result),
            );
        },
    );

/* =========================================================
   CONTROLLER ALIASES

   Compatibility exports for route
   registration and naming consistency.
========================================================= */

export const getCurrentCartController =
    getCartController;

export const addBookToCartController =
    addCartItemController;

export const updateCartItemQuantityController =
    updateCartItemController;

export const deleteCartItemController =
    removeCartItemController;

export const emptyCartController =
    clearCartController;

export const mergeGuestCartController =
    mergeCartController;

export const mergeCustomerCartController =
    mergeCartController;

export const validateCurrentCartController =
    validateCartController;

export const applyCouponController =
    applyCartCouponController;

export const removeCouponController =
    removeCartCouponController;

export const estimateShippingController =
    estimateCartShippingController;

export const getSummaryController =
    getCartSummaryController;

/* =========================================================
   CONTROLLER REGISTRY

   Maps each supported endpoint operation
   to its corresponding controller.
========================================================= */

export const CART_CONTROLLERS = Object.freeze({
    GET_CART:
        getCartController,

    ADD_ITEM:
        addCartItemController,

    UPDATE_ITEM:
        updateCartItemController,

    REMOVE_ITEM:
        removeCartItemController,

    CLEAR_CART:
        clearCartController,

    MERGE_CART:
        mergeCartController,

    VALIDATE_CART:
        validateCartController,

    APPLY_COUPON:
        applyCartCouponController,

    REMOVE_COUPON:
        removeCartCouponController,

    ESTIMATE_SHIPPING:
        estimateCartShippingController,

    GET_SUMMARY:
        getCartSummaryController,
});

/* =========================================================
   DEFAULT CONTROLLER EXPORT
========================================================= */

const cartController = Object.freeze({
    getCartController,

    addCartItemController,

    updateCartItemController,

    removeCartItemController,

    clearCartController,

    mergeCartController,

    validateCartController,

    applyCartCouponController,

    removeCartCouponController,

    estimateCartShippingController,

    getCartSummaryController,

    /*
     * Compatibility aliases.
     */

    getCurrentCartController,

    addBookToCartController,

    updateCartItemQuantityController,

    deleteCartItemController,

    emptyCartController,

    mergeGuestCartController,

    mergeCustomerCartController,

    validateCurrentCartController,

    applyCouponController,

    removeCouponController,

    estimateShippingController,

    getSummaryController,
});

export default cartController;
