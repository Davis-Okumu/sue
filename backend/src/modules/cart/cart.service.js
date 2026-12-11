import {
    cartConfig,
    checkoutConfig,
    couponsConfig,
    shippingConfig,
} from '../../config/env.js';

import {
    SESSION_KEYS,
    requireSession,
    saveSession,
} from '../../config/session.js';

import {
    isCustomerAuthenticated,
} from '../../middleware/authenticate.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import * as repository from './cart.repository.js';

import {
    CartValidationError,
    parseAddCartItemBody,
    parseUpdateCartItemBody,
    parseCartItemParams,
    parseMergeCartBody,
    parseApplyCartCouponBody,
    parseEstimateCartShippingBody,
    parseInternalCartOwner,
} from './cart.validation.js';

/* =========================================================
   SUE — CART SERVICE

   File:
   src/modules/cart/cart.service.js

   Responsibilities:
   - Cart feature enforcement
   - Guest and customer cart resolution
   - Trusted session ownership
   - Cart item management
   - Authoritative pricing
   - Coupon calculation
   - Shipping estimates
   - Guest cart reconciliation
   - Cart validation
   - Checkout eligibility
   - Public response serialization
========================================================= */

/* =========================================================
   SERVICE CONSTANTS
========================================================= */

export const CART_SERVICE_LIMITS = Object.freeze({
    DEFAULT_CURRENCY:
        repository.CART_REPOSITORY_LIMITS
            .DEFAULT_CURRENCY,

    MAX_ITEM_QUANTITY:
        cartConfig.maxItemQuantity,

    MAX_UNIQUE_ITEMS:
        cartConfig.maxUniqueItems,

    GUEST_EXPIRY_DAYS:
        cartConfig.guestExpiryDays,

    SHIPPING_COUNTRY:
        shippingConfig.country,

    SHIPPING_QUOTE_EXPIRY_MINUTES:
        shippingConfig.quoteExpiryMinutes,
});

export const CART_SERVICE_ERROR_CODES = Object.freeze({
    CART_DISABLED: 'CART_DISABLED',

    CART_SERVER_SYNC_DISABLED:
        'CART_SERVER_SYNC_DISABLED',

    GUEST_CART_DISABLED:
        'GUEST_CART_DISABLED',

    CART_MERGE_DISABLED:
        'CART_MERGE_DISABLED',

    CART_VALIDATION_DISABLED:
        'CART_VALIDATION_DISABLED',

    CART_NOT_FOUND:
        'CART_NOT_FOUND',

    CART_EMPTY:
        'CART_EMPTY',

    CART_ITEM_NOT_FOUND:
        'CART_ITEM_NOT_FOUND',

    CART_OWNER_REQUIRED:
        'CART_OWNER_REQUIRED',

    CART_MERGE_IDEMPOTENCY_UNAVAILABLE:
        'CART_MERGE_IDEMPOTENCY_UNAVAILABLE',

    COUPONS_DISABLED:
        'COUPONS_DISABLED',

    COUPON_UNAVAILABLE:
        'COUPON_UNAVAILABLE',

    COUPON_MINIMUM_NOT_MET:
        'COUPON_MINIMUM_NOT_MET',

    INVALID_COUPON_DISCOUNT:
        'INVALID_COUPON_DISCOUNT',

    SHIPPING_DISABLED:
        'SHIPPING_DISABLED',

    SHIPPING_ESTIMATES_DISABLED:
        'SHIPPING_ESTIMATES_DISABLED',

    SHIPPING_DESTINATION_UNSUPPORTED:
        'SHIPPING_DESTINATION_UNSUPPORTED',

    DELIVERY_METHOD_UNAVAILABLE:
        'DELIVERY_METHOD_UNAVAILABLE',

    DELIVERY_SELECTION_REQUIRED:
        'DELIVERY_SELECTION_REQUIRED',

    DELIVERY_DESTINATION_UNVERIFIED:
        'DELIVERY_DESTINATION_UNVERIFIED',

    CHECKOUT_DISABLED:
        'CHECKOUT_DISABLED',

    CHECKOUT_AUTH_REQUIRED:
        'CHECKOUT_AUTH_REQUIRED',

    CHECKOUT_VALIDATION_REQUIRED:
        'CHECKOUT_VALIDATION_REQUIRED',

    INVALID_CART_TOTAL:
        'INVALID_CART_TOTAL',
});

/* =========================================================
   SERVICE ERROR
========================================================= */

export class CartServiceError extends ApiError {
    constructor(
        message,
        code = 'CART_SERVICE_ERROR',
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

        this.name = 'CartServiceError';

        Error.captureStackTrace?.(
            this,
            CartServiceError,
        );
    }
}

/* =========================================================
   ERROR NORMALIZATION
========================================================= */

function normalizeCartServiceError(error) {
    if (error instanceof ApiError) {
        return error;
    }

    if (
        error instanceof repository.CartRepositoryError
        || error instanceof CartValidationError
    ) {
        return new CartServiceError(
            error.message,

            error.code,

            error.statusCode
            ?? error.status
            ?? 500,

            error.details
            ?? null,
        );
    }

    /*
     * Preserve database and session errors.
     *
     * The application's global error handler
     * remains responsible for these errors.
     */

    return error;
}

async function executeCartOperation(operation) {
    try {
        return await operation();
    } catch (error) {
        throw normalizeCartServiceError(error);
    }
}

/* =========================================================
   FEATURE FLAGS
========================================================= */

export function assertCartEnabled() {
    if (!cartConfig.enabled) {
        throw new CartServiceError(
            'The shopping cart is currently unavailable.',

            CART_SERVICE_ERROR_CODES
                .CART_DISABLED,

            503,
        );
    }
}

export function assertCartServerSyncEnabled() {
    assertCartEnabled();

    if (!cartConfig.serverSyncEnabled) {
        throw new CartServiceError(
            'Server-side cart synchronization is unavailable.',

            CART_SERVICE_ERROR_CODES
                .CART_SERVER_SYNC_DISABLED,

            503,
        );
    }
}

export function assertGuestCartEnabled() {
    if (!cartConfig.guestEnabled) {
        throw new CartServiceError(
            'Please sign in to use the shopping cart.',

            CART_SERVICE_ERROR_CODES
                .GUEST_CART_DISABLED,

            401,
        );
    }
}

export function assertCartMergeEnabled() {
    if (!cartConfig.guestMergeEnabled) {
        throw new CartServiceError(
            'Cart merging is currently unavailable.',

            CART_SERVICE_ERROR_CODES
                .CART_MERGE_DISABLED,

            503,
        );
    }
}

export function assertCartValidationEnabled() {
    if (!cartConfig.validationEnabled) {
        throw new CartServiceError(
            'Cart validation is currently unavailable.',

            CART_SERVICE_ERROR_CODES
                .CART_VALIDATION_DISABLED,

            503,
        );
    }
}

export function assertCouponsEnabled() {
    if (!couponsConfig.enabled) {
        throw new CartServiceError(
            'Discount coupons are currently unavailable.',

            CART_SERVICE_ERROR_CODES
                .COUPONS_DISABLED,

            503,
        );
    }
}

export function assertShippingEstimatesEnabled() {
    if (!shippingConfig.enabled) {
        throw new CartServiceError(
            'Delivery services are currently unavailable.',

            CART_SERVICE_ERROR_CODES
                .SHIPPING_DISABLED,

            503,
        );
    }

    if (!shippingConfig.estimatesEnabled) {
        throw new CartServiceError(
            'Shipping estimates are currently unavailable.',

            CART_SERVICE_ERROR_CODES
                .SHIPPING_ESTIMATES_DISABLED,

            503,
        );
    }
}

/* =========================================================
   GENERAL HELPERS
========================================================= */

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : '';
}

function createIssue(
    code,
    message,
    severity = 'error',
    details = {},
) {
    return {
        ...details,

        code,
        message,
        severity,
    };
}

function uniqueIssues(issues = []) {
    const result = new Map();

    for (const issue of issues) {
        const key = [
            issue.code,
            issue.cartItemId ?? '',
            issue.bookId ?? '',
        ].join(':');

        if (!result.has(key)) {
            result.set(key, issue);
        }
    }

    return Array.from(result.values());
}

function assertSafeMinorUnits(value) {
    if (
        !Number.isSafeInteger(value)
        || value < 0
    ) {
        throw new CartServiceError(
            'The cart total could not be calculated.',

            CART_SERVICE_ERROR_CODES
                .INVALID_CART_TOTAL,

            500,
        );
    }

    return value;
}

function addMinorUnits(...values) {
    let total = 0;

    for (const value of values) {
        total += assertSafeMinorUnits(value);

        assertSafeMinorUnits(total);
    }

    return total;
}

function toMoney(value) {
    return repository.minorUnitsToMoney(
        assertSafeMinorUnits(value),
    );
}

/* =========================================================
   AUTHENTICATED CUSTOMER CONTEXT

   Never obtain customer identity from
   request body, query or route parameters.
========================================================= */

export function getCartCustomerId(req) {
    if (isCustomerAuthenticated(req)) {
        return String(req.customerId);
    }

    /*
     * Do not silently downgrade a request with
     * incomplete authentication markers to
     * guest ownership.
     */

    if (
        req?.customerId != null
        || req?.customer != null
        || req?.auth?.authenticated === true
        || req?.session?.[
            SESSION_KEYS.CUSTOMER_ID
        ] != null
    ) {
        throw new CartServiceError(
            'The customer session could not be verified.',

            'INVALID_CUSTOMER_SESSION',

            401,
        );
    }

    return null;
}

export function requireCartCustomerId(req) {
    const customerId =
        getCartCustomerId(req);

    if (customerId === null) {
        throw new CartServiceError(
            'Please sign in to continue.',

            'AUTH_REQUIRED',

            401,
        );
    }

    return customerId;
}

/* =========================================================
   GUEST CART SESSION CREDENTIALS

   Repository tokens use exactly
   64 lowercase hexadecimal characters.

   Only the raw token is retained in
   trusted server-side session storage.

   Only its SHA-256 hash is stored
   in the carts table.
========================================================= */

export function getSessionGuestCartToken(req) {
    const token =
        req?.session?.[
            SESSION_KEYS.GUEST_CART_TOKEN
        ];

    if (
        typeof token !== 'string'
        || !/^[a-f0-9]{64}$/.test(token)
    ) {
        return null;
    }

    return token;
}

export function getSessionGuestCartTokenHash(req) {
    const token =
        getSessionGuestCartToken(req);

    return token === null
        ? null
        : repository.hashGuestCartToken(token);
}

async function storeGuestCartToken(
    req,
    token,
) {
    if (
        typeof token !== 'string'
        || !/^[a-f0-9]{64}$/.test(token)
    ) {
        throw new CartServiceError(
            'The guest cart session could not be initialized.',

            'INVALID_GUEST_CART_TOKEN',

            500,
        );
    }

    const session =
        requireSession(req);

    session[
        SESSION_KEYS.GUEST_CART_TOKEN
    ] = token;

    await saveSession(req);
}

async function removeGuestCartToken(req) {
    const session =
        requireSession(req);

    delete session[
        SESSION_KEYS.GUEST_CART_TOKEN
    ];

    await saveSession(req);
}

/* =========================================================
   CUSTOMER CART RESOLUTION
========================================================= */

async function resolveCustomerCart(
    customerId,
    {
        create = true,
    } = {},
) {
    const owner =
        parseInternalCartOwner({
            customerId,
        });

    if (!create) {
        const cart =
            await repository.findActiveCart(
                owner,
            );

        return {
            owner,
            cart,
            created: false,
        };
    }

    const result =
        await repository.getOrCreateCustomerCart(
            customerId,
            {
                currency:
                    CART_SERVICE_LIMITS
                        .DEFAULT_CURRENCY,
            },
        );

    return {
        owner,
        cart: result.cart,
        created: result.created,
    };
}

/* =========================================================
   GUEST CART RESOLUTION
========================================================= */

async function resolveGuestCart(
    req,
    {
        create = true,
    } = {},
) {
    assertGuestCartEnabled();

    requireSession(req);

    const guestTokenHash =
        getSessionGuestCartTokenHash(req);

    if (!create) {
        if (guestTokenHash === null) {
            return {
                owner: null,
                cart: null,
                created: false,
            };
        }

        const owner =
            parseInternalCartOwner({
                guestTokenHash,
            });

        const cart =
            await repository.findActiveCart(
                owner,
            );

        return {
            owner,
            cart,
            created: false,
        };
    }

    const result =
        await repository.getOrCreateGuestCart({
            guestTokenHash,

            currency:
                CART_SERVICE_LIMITS
                    .DEFAULT_CURRENCY,

            expiryDays:
                CART_SERVICE_LIMITS
                    .GUEST_EXPIRY_DAYS,
        });

    if (result.created) {
        await storeGuestCartToken(
            req,
            result.guestToken,
        );
    }

    const owner =
        parseInternalCartOwner({
            guestTokenHash:
                result.guestTokenHash,
        });

    return {
        owner,
        cart: result.cart,
        created: result.created,
    };
}

/* =========================================================
   RESOLVE CURRENT CART

   Authenticated customers always use
   their customer cart.

   Guest reconciliation is explicit
   through the merge operation.

   Internal return values must never
   be serialized directly by controllers.
========================================================= */

export async function resolveCartContext(
    req,
    {
        create = true,
    } = {},
) {
    assertCartServerSyncEnabled();

    const customerId =
        getCartCustomerId(req);

    if (customerId !== null) {
        return resolveCustomerCart(
            customerId,
            { create },
        );
    }

    return resolveGuestCart(
        req,
        { create },
    );
}

export async function requireCartContext(
    req,
    {
        create = false,
    } = {},
) {
    const context =
        await resolveCartContext(
            req,
            { create },
        );

    if (!context.cart || !context.owner) {
        throw new CartServiceError(
            'The shopping cart could not be found.',

            CART_SERVICE_ERROR_CODES
                .CART_NOT_FOUND,

            404,
        );
    }

    return context;
}

/* =========================================================
   ELIGIBLE SUBTOTAL

   Unavailable books, invalid quantities
   and incompatible currencies cannot
   contribute to coupon eligibility.
========================================================= */

export function calculateEligibleSubtotalMinorUnits(
    items,
    currency,
) {
    let subtotal = 0;

    for (const item of items) {
        if (
            !item.isAvailable
            || item.hasInvalidQuantity
            || item.currency !== currency
        ) {
            continue;
        }

        subtotal = addMinorUnits(
            subtotal,

            item.lineSubtotalMinorUnits,
        );
    }

    return subtotal;
}

/* =========================================================
   PERCENTAGE DISCOUNT

   Example:
   12.50 percent = 1250 basis points.

   BigInt prevents intermediate
   multiplication overflow.

   Discounts are rounded half-up
   to the nearest minor unit.
========================================================= */

function calculatePercentageDiscount(
    subtotalMinorUnits,
    percentageDecimal,
) {
    const basisPoints =
        repository.moneyToMinorUnits(
            percentageDecimal,
        );

    if (
        basisPoints <= 0
        || basisPoints > 10000
    ) {
        throw new CartServiceError(
            'The configured coupon discount is invalid.',

            CART_SERVICE_ERROR_CODES
                .INVALID_COUPON_DISCOUNT,

            500,
        );
    }

    const numerator =
        BigInt(subtotalMinorUnits)
        * BigInt(basisPoints);

    const rounded =
        (numerator + 5000n) / 10000n;

    return assertSafeMinorUnits(
        Number(rounded),
    );
}

/* =========================================================
   COUPON EVALUATION
========================================================= */

export function evaluateCartCoupon(snapshot) {
    const coupon =
        snapshot.coupon;

    const code =
        snapshot.couponCode;

    const result = {
        coupon: null,
        discountMinorUnits: 0,
        issues: [],
    };

    if (code === null || code === undefined) {
        return result;
    }

    if (!couponsConfig.enabled) {
        result.issues.push(
            createIssue(
                'COUPONS_DISABLED',

                'The applied coupon is no longer supported.',
            ),
        );

        return result;
    }

    if (
        !coupon
        || !coupon.isCurrentlyAvailable
    ) {
        result.issues.push(
            createIssue(
                'COUPON_UNAVAILABLE',

                'The applied coupon is no longer available.',
            ),
        );

        return result;
    }

    const eligibleSubtotal =
        calculateEligibleSubtotalMinorUnits(
            snapshot.items,
            snapshot.currency,
        );

    if (
        eligibleSubtotal <
        coupon.minimumOrderMinorUnits
    ) {
        result.issues.push(
            createIssue(
                'COUPON_MINIMUM_NOT_MET',

                'The cart does not meet the coupon minimum order amount.',

                'error',

                {
                    minimumOrderAmount:
                        coupon.minimumOrderAmount,

                    eligibleSubtotal:
                        toMoney(eligibleSubtotal),
                },
            ),
        );

        return result;
    }

    if (eligibleSubtotal === 0) {
        result.issues.push(
            createIssue(
                'COUPON_NO_ELIGIBLE_ITEMS',

                'The cart contains no eligible amount for this coupon.',
            ),
        );

        return result;
    }

    let discountMinorUnits = 0;

    switch (coupon.discountType) {
        case 'percentage':
            discountMinorUnits =
                calculatePercentageDiscount(
                    eligibleSubtotal,

                    coupon.discountValueDecimal,
                );

            break;

        case 'fixed':
            if (
                snapshot.currency !==
                CART_SERVICE_LIMITS
                    .DEFAULT_CURRENCY
            ) {
                result.issues.push(
                    createIssue(
                        'COUPON_CURRENCY_MISMATCH',

                        'The coupon does not support this cart currency.',
                    ),
                );

                return result;
            }

            discountMinorUnits =
                repository.moneyToMinorUnits(
                    coupon.discountValueDecimal,
                );

            break;

        default:
            result.issues.push(
                createIssue(
                    'INVALID_COUPON_DISCOUNT',

                    'The applied coupon cannot be calculated.',
                ),
            );

            return result;
    }

    /*
     * A coupon must never reduce the
     * merchandise subtotal below zero.
     */

    discountMinorUnits =
        Math.min(
            discountMinorUnits,
            eligibleSubtotal,
        );

    result.discountMinorUnits =
        discountMinorUnits;

    result.coupon = {
        id: coupon.id,
        code: coupon.code,

        description:
            coupon.description,

        type:
            coupon.discountType,

        discountType:
            coupon.discountType,

        value:
            coupon.discountValue,

        discountValue:
            coupon.discountValue,

        discountAmount:
            toMoney(discountMinorUnits),

        minimumOrderAmount:
            coupon.minimumOrderAmount,

        currency:
            snapshot.currency,

        expiresAt:
            coupon.expiresAt,

        isValid: true,
        applied: true,
    };

    return result;
}

/* =========================================================
   DELIVERY METHOD EVALUATION

   The current database supports
   configured flat-rate delivery methods.

   It does not establish whether a
   particular address is serviceable.
========================================================= */

export function evaluateCartDelivery(snapshot) {
    const result = {
        shipping: null,

        shippingMinorUnits: 0,

        shippingCalculated: false,

        destinationVerified: false,

        issues: [],
    };

    if (!snapshot.deliveryMethodId) {
        return result;
    }

    if (!shippingConfig.enabled) {
        result.issues.push(
            createIssue(
                'SHIPPING_DISABLED',

                'The selected delivery service is unavailable.',
            ),
        );

        return result;
    }

    const method =
        snapshot.deliveryMethod;

    if (!method || !method.isActive) {
        result.issues.push(
            createIssue(
                'DELIVERY_METHOD_UNAVAILABLE',

                'The selected delivery method is unavailable.',
            ),
        );

        return result;
    }

    if (
        method.currency !== snapshot.currency
        || method.currency !== shippingConfig.currency
    ) {
        result.issues.push(
            createIssue(
                'DELIVERY_CURRENCY_MISMATCH',

                'The delivery method does not support this currency.',
            ),
        );

        return result;
    }

    if (
        method.isPickup
        && (
            !shippingConfig.pickupEnabled
            || !normalizeText(
                shippingConfig.pickupLocation,
            )
        )
    ) {
        result.issues.push(
            createIssue(
                'PICKUP_UNAVAILABLE',

                'The selected pickup method is unavailable.',
            ),
        );

        return result;
    }

    if (snapshot.items.length === 0) {
        return result;
    }

    result.shippingMinorUnits =
        assertSafeMinorUnits(
            method.priceMinorUnits,
        );

    result.shippingCalculated = true;

    /*
     * Pickup can be evaluated against the
     * configured pickup location.
     *
     * Home delivery still requires
     * destination verification.
     */

    result.destinationVerified =
        method.isPickup === true;

    result.shipping = {
        id: method.id,

        methodId:
            method.id,

        code:
            method.code,

        name:
            method.name,

        description:
            method.description,

        price:
            toMoney(
                result.shippingMinorUnits,
            ),

        amount:
            toMoney(
                result.shippingMinorUnits,
            ),

        currency:
            method.currency,

        estimatedDelivery:
            method.estimatedDelivery,

        isPickup:
            method.isPickup,

        pickupLocation:
            method.isPickup
                ? shippingConfig.pickupLocation
                : null,

        destinationVerified:
            result.destinationVerified,

        isEstimate: true,
    };

    return result;
}

/* =========================================================
   CART TOTAL CALCULATION

   Compare-at-price savings are separate
   from coupon discounts.

   Shipping is added after merchandise
   discounts.

   Tax rules are not defined in the
   current cart schema. A zero tax
   placeholder is not a final tax quote.
========================================================= */

export function calculateCartTotals(
    snapshot,
    couponEvaluation =
    evaluateCartCoupon(snapshot),

    deliveryEvaluation =
    evaluateCartDelivery(snapshot),
) {
    const base =
        snapshot.baseTotals;

    const subtotalMinorUnits =
        assertSafeMinorUnits(
            base.subtotalMinorUnits,
        );

    const savingsMinorUnits =
        assertSafeMinorUnits(
            base.savingsMinorUnits,
        );

    const discountMinorUnits =
        Math.min(
            subtotalMinorUnits,

            assertSafeMinorUnits(
                couponEvaluation
                    .discountMinorUnits,
            ),
        );

    const shippingMinorUnits =
        assertSafeMinorUnits(
            deliveryEvaluation
                .shippingMinorUnits,
        );

    const taxMinorUnits = 0;

    const discountedSubtotalMinorUnits =
        subtotalMinorUnits
        - discountMinorUnits;

    const totalMinorUnits =
        addMinorUnits(
            discountedSubtotalMinorUnits,
            shippingMinorUnits,
            taxMinorUnits,
        );

    const totalSavingsMinorUnits =
        addMinorUnits(
            savingsMinorUnits,
            discountMinorUnits,
        );

    return {
        currency:
            snapshot.currency,

        itemCount:
            base.itemCount,

        totalQuantity:
            base.itemCount,

        uniqueItemCount:
            base.uniqueItemCount,

        subtotal:
            toMoney(subtotalMinorUnits),

        merchandiseSubtotal:
            toMoney(subtotalMinorUnits),

        discountedSubtotal:
            toMoney(
                discountedSubtotalMinorUnits,
            ),

        discount:
            toMoney(discountMinorUnits),

        discountAmount:
            toMoney(discountMinorUnits),

        couponDiscount:
            toMoney(discountMinorUnits),

        savings:
            toMoney(savingsMinorUnits),

        totalSavings:
            toMoney(totalSavingsMinorUnits),

        shipping:
            toMoney(shippingMinorUnits),

        shippingAmount:
            toMoney(shippingMinorUnits),

        shippingCost:
            toMoney(shippingMinorUnits),

        shippingCalculated:
            deliveryEvaluation
                .shippingCalculated,

        tax:
            toMoney(taxMinorUnits),

        taxAmount:
            toMoney(taxMinorUnits),

        taxCalculated: false,

        total:
            toMoney(totalMinorUnits),

        grandTotal:
            toMoney(totalMinorUnits),

        isEstimate: true,

        isFinal: false,

        unavailableItemCount:
            base.unavailableItemCount,

        invalidQuantityCount:
            base.invalidQuantityCount,

        currencyMismatchCount:
            base.currencyMismatchCount,

        hasInvalidItems:
            base.hasInvalidItems,

        isEmpty:
            base.isEmpty,

        /*
         * Internal minor-unit values
         * are retained for Checkout.
         */

        subtotalMinorUnits,

        savingsMinorUnits,

        discountMinorUnits,

        discountedSubtotalMinorUnits,

        shippingMinorUnits,

        taxMinorUnits,

        totalMinorUnits,

        totalSavingsMinorUnits,
    };
}

/* =========================================================
   CART ITEM VALIDATION
========================================================= */

function evaluateCartItems(snapshot) {
    const issues = [];

    if (snapshot.items.length === 0) {
        issues.push(
            createIssue(
                'CART_EMPTY',

                'The shopping cart is empty.',
            ),
        );
    }

    if (
        snapshot.items.length >
        CART_SERVICE_LIMITS.MAX_UNIQUE_ITEMS
    ) {
        issues.push(
            createIssue(
                'CART_LIMIT_REACHED',

                'The cart exceeds the permitted number of distinct books.',
            ),
        );
    }

    for (const item of snapshot.items) {
        const details = {
            cartItemId:
                item.id,

            bookId:
                item.bookId,

            requestedQuantity:
                item.quantity,

            availableQuantity:
                item.maximumQuantity,
        };

        if (!item.isAvailable) {
            issues.push(
                createIssue(
                    'BOOK_UNAVAILABLE',

                    `${item.title} is currently unavailable.`,

                    'error',

                    details,
                ),
            );
        } else if (
            item.hasInvalidQuantity
            || !Number.isSafeInteger(
                item.quantity,
            )
            || item.quantity < 1
            || item.quantity >
            CART_SERVICE_LIMITS
                .MAX_ITEM_QUANTITY
        ) {
            issues.push(
                createIssue(
                    'INVALID_ITEM_QUANTITY',

                    `The requested quantity of ${item.title} is unavailable.`,

                    'error',

                    details,
                ),
            );
        }

        if (
            item.currency !== snapshot.currency
        ) {
            issues.push(
                createIssue(
                    'CART_CURRENCY_MISMATCH',

                    `${item.title} uses a different currency.`,

                    'error',

                    details,
                ),
            );
        }
    }

    return issues;
}

/* =========================================================
   CHECKOUT ELIGIBILITY

   canProceedToCheckout:
   The customer may begin the Checkout flow.

   canPlaceOrder:
   Always false at the Cart layer.

   Only Checkout can establish final
   order eligibility, inventory reservation,
   delivery verification and payable totals.
========================================================= */

export function evaluateCheckoutEligibility(
    snapshot,
    issues = [],
    deliveryEvaluation =
    evaluateCartDelivery(snapshot),
) {
    const blockers = [];

    if (!checkoutConfig.enabled) {
        blockers.push(
            createIssue(
                'CHECKOUT_DISABLED',

                'Checkout is currently unavailable.',
            ),
        );
    }

    if (!cartConfig.validationEnabled) {
        blockers.push(
            createIssue(
                'CART_VALIDATION_DISABLED',

                'Cart validation must be available before checkout.',
            ),
        );
    }

    if (
        snapshot.isGuest
        && !checkoutConfig.guestEnabled
    ) {
        blockers.push(
            createIssue(
                'CHECKOUT_AUTH_REQUIRED',

                'Please sign in before proceeding to checkout.',
            ),
        );
    }

    blockers.push(
        ...issues.filter(
            (issue) =>
                issue.severity === 'error',
        ),
    );

    const entryBlockers =
        uniqueIssues(blockers);

    const orderBlockers = [
        ...entryBlockers,
    ];

    if (!deliveryEvaluation.shippingCalculated) {
        orderBlockers.push(
            createIssue(
                'DELIVERY_SELECTION_REQUIRED',

                'Select an available delivery or pickup method.',
            ),
        );
    } else if (
        !deliveryEvaluation.destinationVerified
    ) {
        orderBlockers.push(
            createIssue(
                'DELIVERY_DESTINATION_UNVERIFIED',

                'The delivery destination must be verified.',
            ),
        );
    }

    orderBlockers.push(
        createIssue(
            'CHECKOUT_VALIDATION_REQUIRED',

            'Final pricing and inventory must be verified during checkout.',
        ),
    );

    return {
        canCheckout:
            entryBlockers.length === 0,

        canProceedToCheckout:
            entryBlockers.length === 0,

        canPlaceOrder: false,

        requiresAuthentication:
            snapshot.isGuest
            && !checkoutConfig.guestEnabled,

        requiresDeliverySelection:
            !deliveryEvaluation
                .shippingCalculated,

        requiresDestinationVerification:
            !deliveryEvaluation
                .destinationVerified,

        requiresTermsAcceptance:
            checkoutConfig
                .requireTermsAcceptance,

        requiresInventoryReservation: true,

        requiresFinalPricing: true,

        blockers:
            entryBlockers,

        orderBlockers:
            uniqueIssues(orderBlockers),
    };
}

/* =========================================================
   PUBLIC CART ITEM SERIALIZATION
========================================================= */

export function serializeCartItem(item) {
    return {
        id: item.id,

        cartItemId:
            item.id,

        bookId:
            item.bookId,

        title:
            item.title,

        slug:
            item.slug,

        author:
            item.author,

        category:
            item.category,

        format:
            item.format,

        language:
            item.language,

        isbn:
            item.isbn,

        sku:
            item.sku,

        image:
            item.image,

        coverImage:
            item.coverImage,

        currency:
            item.currency,

        price:
            item.price,

        unitPrice:
            item.unitPrice,

        originalPrice:
            item.originalPrice,

        quantity:
            item.quantity,

        stockQuantity:
            item.stockQuantity,

        maximumQuantity:
            item.maximumQuantity,

        maxQuantity:
            item.maximumQuantity,

        inStock:
            item.inStock,

        isAvailable:
            item.isAvailable,

        hasInvalidQuantity:
            item.hasInvalidQuantity,

        lineSubtotal:
            item.lineSubtotal,

        lineTotal:
            item.lineTotal,

        lineSavings:
            item.lineSavings,

        status:
            item.status,

        addedAt:
            item.addedAt,

        updatedAt:
            item.updatedAt,
    };
}

/* =========================================================
   PUBLIC TOTALS SERIALIZATION
========================================================= */

export function serializeCartTotals(totals) {
    return {
        currency:
            totals.currency,

        itemCount:
            totals.itemCount,

        totalQuantity:
            totals.totalQuantity,

        uniqueItemCount:
            totals.uniqueItemCount,

        subtotal:
            totals.subtotal,

        merchandiseSubtotal:
            totals.merchandiseSubtotal,

        discountedSubtotal:
            totals.discountedSubtotal,

        discount:
            totals.discount,

        discountAmount:
            totals.discountAmount,

        couponDiscount:
            totals.couponDiscount,

        savings:
            totals.savings,

        totalSavings:
            totals.totalSavings,

        shipping:
            totals.shipping,

        shippingAmount:
            totals.shippingAmount,

        shippingCost:
            totals.shippingCost,

        shippingCalculated:
            totals.shippingCalculated,

        tax:
            totals.tax,

        taxAmount:
            totals.taxAmount,

        taxCalculated:
            totals.taxCalculated,

        total:
            totals.total,

        grandTotal:
            totals.grandTotal,

        unavailableItemCount:
            totals.unavailableItemCount,

        invalidQuantityCount:
            totals.invalidQuantityCount,

        currencyMismatchCount:
            totals.currencyMismatchCount,

        hasInvalidItems:
            totals.hasInvalidItems,

        isEmpty:
            totals.isEmpty,

        isEstimate:
            totals.isEstimate,

        isFinal:
            totals.isFinal,
    };
}

/* =========================================================
   COMPLETE CART RESPONSE

   Explicit serialization prevents
   guest credentials, internal owner
   data and database fields from leaking.
========================================================= */

export function buildCartResponse(
    snapshot,
    {
        additionalIssues = [],
    } = {},
) {
    if (!snapshot) {
        throw new CartServiceError(
            'The shopping cart could not be found.',

            'CART_NOT_FOUND',

            404,
        );
    }

    const couponEvaluation =
        evaluateCartCoupon(snapshot);

    const deliveryEvaluation =
        evaluateCartDelivery(snapshot);

    const totals =
        calculateCartTotals(
            snapshot,
            couponEvaluation,
            deliveryEvaluation,
        );

    const issues =
        uniqueIssues([
            ...evaluateCartItems(snapshot),

            ...couponEvaluation.issues,

            ...deliveryEvaluation.issues,

            ...additionalIssues,
        ]);

    const checkout =
        evaluateCheckoutEligibility(
            snapshot,
            issues,
            deliveryEvaluation,
        );

    /*
     * Preserve an invalid coupon code
     * so the frontend can display it
     * and allow the customer to remove it.
     */

    const coupon =
        couponEvaluation.coupon
        ?? (
            snapshot.couponCode
                ? {
                    code:
                        snapshot.couponCode,

                    discountAmount: 0,

                    currency:
                        snapshot.currency,

                    isValid: false,

                    applied: false,
                }
                : null
        );

    return {
        id:
            snapshot.id,

        cartId:
            snapshot.id,

        customerId:
            snapshot.customerId,

        isGuest:
            snapshot.isGuest,

        currency:
            snapshot.currency,

        status:
            snapshot.status,

        items:
            snapshot.items.map(
                serializeCartItem,
            ),

        totals:
            serializeCartTotals(totals),

        coupon,

        couponCode:
            snapshot.couponCode,

        shipping:
            deliveryEvaluation.shipping,

        deliveryMethodId:
            snapshot.deliveryMethodId,

        isEmpty:
            snapshot.items.length === 0,

        itemCount:
            totals.itemCount,

        uniqueItemCount:
            totals.uniqueItemCount,

        valid:
            !issues.some(
                (issue) =>
                    issue.severity === 'error',
            ),

        requiresReview:
            issues.length > 0,

        canCheckout:
            checkout.canCheckout,

        canProceedToCheckout:
            checkout.canProceedToCheckout,

        canPlaceOrder: false,

        checkout,

        issues,

        warnings:
            issues.filter(
                (issue) =>
                    issue.code !== 'CART_EMPTY',
            ),

        /*
         * No durable version column
         * exists in the current schema.
         */

        version: null,

        expiresAt:
            snapshot.expiresAt,

        createdAt:
            snapshot.createdAt,

        updatedAt:
            snapshot.updatedAt,
    };
}

/* =========================================================
   EMPTY CART RESPONSE

   Used when a read-only operation
   finds no existing active cart.
========================================================= */

export function buildEmptyCartResponse({
    customerId = null,

    currency =
    CART_SERVICE_LIMITS
        .DEFAULT_CURRENCY,
} = {}) {
    const snapshot = {
        id: null,

        customerId,

        isGuest:
            customerId === null,

        currency,

        status: 'active',

        couponCode: null,

        deliveryMethodId: null,

        items: [],

        coupon: null,

        deliveryMethod: null,

        baseTotals:
            repository.calculateCartBaseTotals(
                [],
                currency,
            ),

        isEmpty: true,

        expiresAt: null,

        createdAt: null,

        updatedAt: null,
    };

    return buildCartResponse(snapshot);
}

/* =========================================================
   SNAPSHOT HELPERS
========================================================= */

async function loadCartSnapshot(context) {
    return repository.getCartSnapshot(
        context.cart.id,
        context.owner,
    );
}

async function loadPublicCart(context) {
    const snapshot =
        await loadCartSnapshot(context);

    return buildCartResponse(snapshot);
}

async function buildMutationResponse(
    context,
    message,
    additionalData = {},
) {
    const cart =
        await loadPublicCart(context);

    return {
        ...additionalData,

        cart,

        message,

        warnings:
            cart.warnings,
    };
}

/* =========================================================
   1. GET CURRENT CART

   GET /cart
========================================================= */

export async function getCart(req) {
    return executeCartOperation(
        async () => {
            const context =
                await resolveCartContext(
                    req,
                    {
                        create: true,
                    },
                );

            return loadPublicCart(context);
        },
    );
}

/* =========================================================
   2. ADD BOOK TO CART

   POST /cart/items
========================================================= */

export async function addCartItem(
    req,
    body = req.body,
) {
    return executeCartOperation(
        async () => {
            assertCartServerSyncEnabled();

            const input =
                parseAddCartItemBody(body);

            const context =
                await requireCartContext(
                    req,
                    {
                        create: true,
                    },
                );

            await repository.addCartItem({
                cartId:
                    context.cart.id,

                owner:
                    context.owner,

                bookId:
                    input.bookId,

                quantity:
                    input.quantity,
            });

            return buildMutationResponse(
                context,

                'The book has been added to your cart.',
            );
        },
    );
}

/* =========================================================
   3. UPDATE CART ITEM

   PATCH /cart/items/:itemId
========================================================= */

export async function updateCartItem(
    req,
    itemId,
    body = req.body,
) {
    return executeCartOperation(
        async () => {
            assertCartServerSyncEnabled();

            const params =
                parseCartItemParams({
                    itemId,
                });

            const input =
                parseUpdateCartItemBody(body);

            const context =
                await requireCartContext(req);

            await repository.updateCartItem({
                cartId:
                    context.cart.id,

                owner:
                    context.owner,

                itemId:
                    params.itemId,

                quantity:
                    input.quantity,
            });

            return buildMutationResponse(
                context,

                'The cart item quantity has been updated.',
            );
        },
    );
}

/* =========================================================
   4. REMOVE CART ITEM

   DELETE /cart/items/:itemId

   Repeated removal is safe.
========================================================= */

export async function removeCartItem(
    req,
    itemId,
) {
    return executeCartOperation(
        async () => {
            assertCartServerSyncEnabled();

            const params =
                parseCartItemParams({
                    itemId,
                });

            const context =
                await resolveCartContext(
                    req,
                    {
                        create: false,
                    },
                );

            if (!context.cart) {
                return {
                    cart:
                        buildEmptyCartResponse({
                            customerId:
                                getCartCustomerId(req),
                        }),

                    removed: false,

                    message:
                        'The cart item is already absent.',

                    warnings: [],
                };
            }

            const result =
                await repository.removeCartItem({
                    cartId:
                        context.cart.id,

                    owner:
                        context.owner,

                    itemId:
                        params.itemId,
                });

            return buildMutationResponse(
                context,

                result.removed
                    ? 'The book has been removed from your cart.'
                    : 'The cart item is already absent.',

                {
                    removed:
                        result.removed,
                },
            );
        },
    );
}

/* =========================================================
   5. CLEAR CART

   DELETE /cart
========================================================= */

export async function clearCart(req) {
    return executeCartOperation(
        async () => {
            assertCartServerSyncEnabled();

            const context =
                await resolveCartContext(
                    req,
                    {
                        create: false,
                    },
                );

            if (!context.cart) {
                return {
                    cart:
                        buildEmptyCartResponse({
                            customerId:
                                getCartCustomerId(req),
                        }),

                    cleared: true,

                    removedItems: 0,

                    message:
                        'Your shopping cart is empty.',

                    warnings: [],
                };
            }

            const result =
                await repository.clearCart({
                    cartId:
                        context.cart.id,

                    owner:
                        context.owner,
                });

            return buildMutationResponse(
                context,

                'Your shopping cart has been cleared.',

                {
                    cleared: true,

                    removedItems:
                        result.removedItems,
                },
            );
        },
    );
}

/* =========================================================
   6. MERGE CART

   POST /cart/merge

   Supported:
   - Persisted guest cart reconciliation
   - Empty local cart requests

   Blocked:
   - Nonempty additive local imports
     until durable idempotency exists
========================================================= */

export async function mergeCart(
    req,
    body = req.body,
    {
        idempotencyKey = null,
    } = {},
) {
    return executeCartOperation(
        async () => {
            assertCartServerSyncEnabled();

            assertCartMergeEnabled();

            const customerId =
                requireCartCustomerId(req);

            const input =
                parseMergeCartBody(body);

            if (
                typeof idempotencyKey !== 'string'
                || !/^[A-Za-z0-9_-]{16,200}$/
                    .test(idempotencyKey)
            ) {
                throw new CartServiceError(
                    'A valid cart merge request identifier is required.',

                    'IDEMPOTENCY_KEY_REQUIRED',

                    422,
                );
            }

            /*
             * Reject local imports before
             * performing any persisted
             * guest cart mutation.
             *
             * This prevents partial merges.
             */

            if (input.items.length > 0) {
                throw new CartServiceError(
                    'Local cart merging is unavailable until persistent request deduplication is configured.',

                    CART_SERVICE_ERROR_CODES
                        .CART_MERGE_IDEMPOTENCY_UNAVAILABLE,

                    503,
                );
            }

            const guestTokenHash =
                getSessionGuestCartTokenHash(req);

            if (guestTokenHash === null) {
                const context =
                    await resolveCustomerCart(
                        customerId,
                    );

                return buildMutationResponse(
                    context,

                    'Your customer cart is up to date.',

                    {
                        merged: false,

                        mergedItems: [],

                        reason:
                            'NO_GUEST_CART',
                    },
                );
            }

            const result =
                await repository.mergeGuestCart({
                    customerId,

                    guestTokenHash,

                    currency:
                        CART_SERVICE_LIMITS
                            .DEFAULT_CURRENCY,
                });

            /*
             * Clear guest credentials only
             * after the database transaction
             * has completed successfully.
             *
             * If the session save fails,
             * the abandoned source cart
             * cannot be merged a second time.
             */

            await removeGuestCartToken(req);

            const owner =
                parseInternalCartOwner({
                    customerId,
                });

            const cart =
                await repository.findCartById(
                    result.cartId,
                    owner,
                );

            if (!cart) {
                throw new CartServiceError(
                    'The customer cart could not be retrieved.',

                    'CART_NOT_FOUND',

                    404,
                );
            }

            return buildMutationResponse(
                {
                    owner,
                    cart,
                },

                result.merged
                    ? 'Your guest cart has been merged successfully.'
                    : 'Your customer cart is up to date.',

                {
                    merged:
                        result.merged,

                    mergedItems:
                        result.mergedItems.map(
                            serializeCartItem,
                        ),

                    reason:
                        result.reason ?? null,
                },
            );
        },
    );
}

/* =========================================================
   7. VALIDATE CURRENT CART

   POST /cart/validate

   Validation is non-destructive.

   No items are removed or quantities
   changed without customer action.
========================================================= */

export async function validateCart(req) {
    return executeCartOperation(
        async () => {
            assertCartServerSyncEnabled();

            assertCartValidationEnabled();

            const context =
                await resolveCartContext(
                    req,
                    {
                        create: false,
                    },
                );

            if (!context.cart) {
                const cart =
                    buildEmptyCartResponse({
                        customerId:
                            getCartCustomerId(req),
                    });

                return {
                    valid: false,

                    isValid: false,

                    canCheckout: false,

                    canProceedToCheckout: false,

                    canPlaceOrder: false,

                    requiresReview: true,

                    cart,

                    issues:
                        cart.issues,

                    warnings:
                        cart.warnings,

                    validatedAt:
                        new Date().toISOString(),

                    message:
                        'The shopping cart is empty.',
                };
            }

            const validation =
                await repository.getCartValidationData(
                    context.cart.id,
                    context.owner,
                );

            const cart =
                buildCartResponse(
                    validation.cart,
                    {
                        additionalIssues:
                            validation.issues,
                    },
                );

            return {
                valid:
                    cart.valid,

                isValid:
                    cart.valid,

                canCheckout:
                    cart.canCheckout,

                canProceedToCheckout:
                    cart.canProceedToCheckout,

                canPlaceOrder: false,

                requiresReview:
                    cart.requiresReview,

                cart,

                issues:
                    cart.issues,

                warnings:
                    cart.warnings,

                validatedAt:
                    validation.validatedAt,

                message:
                    cart.valid
                        ? 'Your cart has been validated.'
                        : 'Your cart requires review before checkout.',
            };
        },
    );
}

/* =========================================================
   8. APPLY COUPON

   POST /cart/coupon
========================================================= */

export async function applyCartCoupon(
    req,
    body = req.body,
) {
    return executeCartOperation(
        async () => {
            assertCartServerSyncEnabled();

            assertCouponsEnabled();

            const input =
                parseApplyCartCouponBody(body);

            const context =
                await requireCartContext(req);

            await repository.applyCartCoupon({
                cartId:
                    context.cart.id,

                owner:
                    context.owner,

                code:
                    input.code,
            });

            const response =
                await buildMutationResponse(
                    context,

                    'The coupon has been applied.',
                );

            /*
             * The coupon may have become
             * unavailable between the
             * mutation and response snapshot.
             *
             * Do not report a valid discount
             * when the latest snapshot rejects it.
             */

            if (!response.cart.coupon?.isValid) {
                response.message =
                    'The coupon requires review and is not currently reducing the cart total.';
            }

            return response;
        },
    );
}

/* =========================================================
   9. REMOVE COUPON

   DELETE /cart/coupon

   Removal remains available even when
   the coupons feature has been disabled.
========================================================= */

export async function removeCartCoupon(req) {
    return executeCartOperation(
        async () => {
            assertCartServerSyncEnabled();

            const context =
                await resolveCartContext(
                    req,
                    {
                        create: false,
                    },
                );

            if (!context.cart) {
                return {
                    cart:
                        buildEmptyCartResponse({
                            customerId:
                                getCartCustomerId(req),
                        }),

                    message:
                        'No coupon is applied.',

                    warnings: [],
                };
            }

            await repository.removeCartCoupon({
                cartId:
                    context.cart.id,

                owner:
                    context.owner,
            });

            return buildMutationResponse(
                context,

                'The coupon has been removed.',
            );
        },
    );
}

/* =========================================================
   SHIPPING DESTINATION VALIDATION

   Current shipping configuration
   supports one configured country.

   County, city and postal code are
   accepted but cannot establish
   actual coverage without zone data.
========================================================= */

function assertSupportedShippingDestination(
    destination,
) {
    const configuredCountry =
        normalizeText(
            shippingConfig.country,
        ).toUpperCase();

    if (
        destination.countryCode
        !== configuredCountry
    ) {
        throw new CartServiceError(
            'Delivery is not currently supported for this country.',

            CART_SERVICE_ERROR_CODES
                .SHIPPING_DESTINATION_UNSUPPORTED,

            422,

            {
                countryCode:
                    destination.countryCode,

                supportedCountry:
                    configuredCountry,
            },
        );
    }
}

/* =========================================================
   SHIPPING METHOD SERIALIZATION
========================================================= */

function serializeShippingEstimate(
    method,
    {
        estimatedAt,
        expiresAt,
    },
) {
    return {
        id:
            method.id,

        methodId:
            method.id,

        deliveryMethodId:
            method.id,

        code:
            method.code,

        name:
            method.name,

        description:
            method.description,

        price:
            method.price,

        cost:
            method.price,

        amount:
            method.price,

        shippingCost:
            method.price,

        currency:
            method.currency,

        estimatedDelivery:
            method.estimatedDelivery,

        isPickup:
            method.isPickup,

        pickupLocation:
            method.isPickup
                ? shippingConfig.pickupLocation
                : null,

        isEstimate: true,

        isGuaranteed: false,

        destinationVerified:
            method.isPickup === true,

        requiresDestinationVerification:
            method.isPickup !== true,

        estimatedAt,

        expiresAt,
    };
}

/* =========================================================
   10. ESTIMATE SHIPPING

   POST /cart/shipping

   This operation does not select a
   delivery method or persist an address.

   Returned rates are provisional.
========================================================= */

export async function estimateCartShipping(
    req,
    body = req.body,
) {
    return executeCartOperation(
        async () => {
            assertCartServerSyncEnabled();

            assertShippingEstimatesEnabled();

            const input =
                parseEstimateCartShippingBody(
                    body,
                );

            const destination =
                input.destination;

            assertSupportedShippingDestination(
                destination,
            );

            const context =
                await requireCartContext(req);

            const snapshot =
                await loadCartSnapshot(context);

            if (snapshot.items.length === 0) {
                throw new CartServiceError(
                    'Add books to your cart before estimating shipping.',

                    'CART_EMPTY',

                    409,
                );
            }

            if (
                snapshot.currency
                !== shippingConfig.currency
            ) {
                throw new CartServiceError(
                    'Shipping is unavailable for the cart currency.',

                    'DELIVERY_CURRENCY_MISMATCH',

                    409,
                );
            }

            if (snapshot.baseTotals.hasInvalidItems) {
                throw new CartServiceError(
                    'Resolve the unavailable cart items before estimating shipping.',

                    'CART_REQUIRES_REVIEW',

                    409,
                );
            }

            const methods =
                await repository.listActiveDeliveryMethods({
                    currency:
                        snapshot.currency,
                });

            const eligibleMethods =
                methods.filter((method) => {
                    if (
                        !method.isActive
                        || method.currency
                        !== snapshot.currency
                    ) {
                        return false;
                    }

                    if (method.isPickup) {
                        return (
                            shippingConfig
                                .pickupEnabled

                            && Boolean(
                                normalizeText(
                                    shippingConfig
                                        .pickupLocation,
                                ),
                            )
                        );
                    }

                    return true;
                });

            const now =
                Date.now();

            const estimatedAt =
                new Date(now).toISOString();

            const expiresAt =
                new Date(
                    now
                    + (
                        shippingConfig
                            .quoteExpiryMinutes
                        * 60
                        * 1000
                    ),
                ).toISOString();

            const options =
                eligibleMethods.map(
                    (method) =>
                        serializeShippingEstimate(
                            method,
                            {
                                estimatedAt,
                                expiresAt,
                            },
                        ),
                );

            const warnings = [];

            if (
                options.some(
                    (method) =>
                        !method.isPickup,
                )
            ) {
                warnings.push(
                    createIssue(
                        'DELIVERY_DESTINATION_UNVERIFIED',

                        'Delivery rates are provisional. Address coverage must be confirmed during checkout.',

                        'warning',
                    ),
                );
            }

            if (options.length === 0) {
                warnings.push(
                    createIssue(
                        'NO_DELIVERY_METHODS',

                        'No delivery methods are currently available.',

                        'warning',
                    ),
                );
            }

            const lowestPrice =
                options.length > 0
                    ? Math.min(
                        ...options.map(
                            (method) =>
                                method.price,
                        ),
                    )
                    : null;

            return {
                cartId:
                    snapshot.id,

                destination,

                currency:
                    snapshot.currency,

                methods:
                    options,

                options,

                deliveryMethods:
                    options,

                shippingOptions:
                    options,

                available:
                    options.length > 0,

                lowestPrice,

                estimatedShipping:
                    lowestPrice,

                isEstimate: true,

                isGuaranteed: false,

                quoteId: null,

                destinationVerified: false,

                requiresDestinationVerification:
                    options.some(
                        (method) =>
                            !method.isPickup,
                    ),

                estimatedAt,

                expiresAt,

                warnings,

                message:
                    options.length > 0
                        ? 'Available delivery estimates have been retrieved.'
                        : 'No delivery estimates are currently available.',
            };
        },
    );
}

/* =========================================================
   11. GET CART SUMMARY

   GET /cart/summary
========================================================= */

export async function getCartSummary(req) {
    return executeCartOperation(
        async () => {
            assertCartServerSyncEnabled();

            const context =
                await resolveCartContext(
                    req,
                    {
                        create: false,
                    },
                );

            const cart =
                context.cart
                    ? await loadPublicCart(
                        context,
                    )
                    : buildEmptyCartResponse({
                        customerId:
                            getCartCustomerId(req),
                    });

            return {
                cartId:
                    cart.id,

                currency:
                    cart.currency,

                ...cart.totals,

                totals:
                    cart.totals,

                summary:
                    cart.totals,

                coupon:
                    cart.coupon,

                shipping:
                    cart.shipping,

                isGuest:
                    cart.isGuest,

                valid:
                    cart.valid,

                canCheckout:
                    cart.canCheckout,

                canProceedToCheckout:
                    cart.canProceedToCheckout,

                canPlaceOrder: false,

                checkout:
                    cart.checkout,

                warnings:
                    cart.warnings,

                updatedAt:
                    cart.updatedAt,
            };
        },
    );
}

/* =========================================================
   INTERNAL CHECKOUT INTEGRATION

   These helpers are not public endpoints.

   They provide preliminary cart data
   for the upcoming Checkout module.

   Checkout must perform its final
   validation and reservation within
   its own database transaction.
========================================================= */

export async function getCartForCheckout(req) {
    return executeCartOperation(
        async () => {
            assertCartServerSyncEnabled();

            assertCartValidationEnabled();

            if (!checkoutConfig.enabled) {
                throw new CartServiceError(
                    'Checkout is currently unavailable.',

                    'CHECKOUT_DISABLED',

                    503,
                );
            }

            const context =
                await requireCartContext(req);

            const validation =
                await repository.getCartValidationData(
                    context.cart.id,
                    context.owner,
                );

            const snapshot =
                validation.cart;

            const couponEvaluation =
                evaluateCartCoupon(snapshot);

            const deliveryEvaluation =
                evaluateCartDelivery(snapshot);

            const totals =
                calculateCartTotals(
                    snapshot,
                    couponEvaluation,
                    deliveryEvaluation,
                );

            const cart =
                buildCartResponse(
                    snapshot,
                    {
                        additionalIssues:
                            validation.issues,
                    },
                );

            if (!cart.canProceedToCheckout) {
                throw new CartServiceError(
                    'The cart is not ready for checkout.',

                    'CART_NOT_READY_FOR_CHECKOUT',

                    409,

                    {
                        issues:
                            cart.checkout.blockers,
                    },
                );
            }

            /*
             * Internal response.
             *
             * The owner object contains
             * sensitive ownership information.
             *
             * Never return this object
             * directly through an API controller.
             */

            return {
                cartId:
                    snapshot.id,

                owner:
                    context.owner,

                snapshot,

                cart,

                totals,

                couponEvaluation,

                deliveryEvaluation,

                validatedAt:
                    validation.validatedAt,

                requiresFinalValidation: true,

                inventoryReserved: false,

                finalPriceGuaranteed: false,
            };
        },
    );
}

/* =========================================================
   INTERNAL CART VALIDATION ASSERTION
========================================================= */

export async function assertCartReadyForCheckout(
    req,
) {
    return getCartForCheckout(req);
}

/* =========================================================
   FEATURE CONFIGURATION

   Public-safe cart capability metadata.
========================================================= */

export function getCartConfiguration() {
    return {
        enabled:
            cartConfig.enabled,

        serverSyncEnabled:
            cartConfig.serverSyncEnabled,

        guestEnabled:
            cartConfig.guestEnabled,

        guestMergeEnabled:
            cartConfig.guestMergeEnabled,

        localMergeEnabled: false,

        validationEnabled:
            cartConfig.validationEnabled,

        couponsEnabled:
            couponsConfig.enabled,

        shippingEnabled:
            shippingConfig.enabled,

        shippingEstimatesEnabled:
            shippingConfig.estimatesEnabled,

        checkoutEnabled:
            checkoutConfig.enabled,

        guestCheckoutEnabled:
            checkoutConfig.guestEnabled,

        maxItemQuantity:
            cartConfig.maxItemQuantity,

        maxUniqueItems:
            cartConfig.maxUniqueItems,

        guestExpiryDays:
            cartConfig.guestExpiryDays,

        currency:
            CART_SERVICE_LIMITS
                .DEFAULT_CURRENCY,
    };
}

/* =========================================================
   SERVICE ALIASES

   Compatibility names for controllers
   and other backend modules.
========================================================= */

export const getCurrentCart =
    getCart;

export const addBookToCart =
    addCartItem;

export const updateCartItemQuantity =
    updateCartItem;

export const deleteCartItem =
    removeCartItem;

export const emptyCart =
    clearCart;

export const mergeCustomerCart =
    mergeCart;

export const validateCurrentCart =
    validateCart;

export const applyCoupon =
    applyCartCoupon;

export const removeCoupon =
    removeCartCoupon;

export const estimateShipping =
    estimateCartShipping;

export const getSummary =
    getCartSummary;

/* =========================================================
   DEFAULT SERVICE EXPORT
========================================================= */

const cartService = Object.freeze({
    /*
     * Public endpoint operations.
     */

    getCart,

    addCartItem,

    updateCartItem,

    removeCartItem,

    clearCart,

    mergeCart,

    validateCart,

    applyCartCoupon,

    removeCartCoupon,

    estimateCartShipping,

    getCartSummary,

    /*
     * Ownership and context.
     */

    getCartCustomerId,

    requireCartCustomerId,

    getSessionGuestCartToken,

    getSessionGuestCartTokenHash,

    resolveCartContext,

    requireCartContext,

    /*
     * Feature guards.
     */

    assertCartEnabled,

    assertCartServerSyncEnabled,

    assertGuestCartEnabled,

    assertCartMergeEnabled,

    assertCartValidationEnabled,

    assertCouponsEnabled,

    assertShippingEstimatesEnabled,

    /*
     * Calculations and serialization.
     */

    calculateEligibleSubtotalMinorUnits,

    evaluateCartCoupon,

    evaluateCartDelivery,

    calculateCartTotals,

    evaluateCheckoutEligibility,

    serializeCartItem,

    serializeCartTotals,

    buildCartResponse,

    buildEmptyCartResponse,

    /*
     * Checkout integration.
     */

    getCartForCheckout,

    assertCartReadyForCheckout,

    getCartConfiguration,

    /*
     * Compatibility aliases.
     */

    getCurrentCart,

    addBookToCart,

    updateCartItemQuantity,

    deleteCartItem,

    emptyCart,

    mergeCustomerCart,

    validateCurrentCart,

    applyCoupon,

    removeCoupon,

    estimateShipping,

    getSummary,
});

export default cartService;
