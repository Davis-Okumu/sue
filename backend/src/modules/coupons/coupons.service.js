import {
    couponsConfig,
    cartConfig,
    checkoutConfig,
    ordersConfig,
    paymentsConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    isCustomerAuthenticated,
    getAuthenticatedCustomerId,
} from '../../middleware/authenticate.js';

import * as cartService from '../cart/cart.service.js';

import * as checkoutService from '../checkout/checkout.service.js';

import * as repository from './coupons.repository.js';

import * as validation from './coupons.validation.js';

/* =========================================================
   SUE — COUPONS SERVICE

   File:
   src/modules/coupons/coupons.service.js

   Responsibilities:
   - Coupon feature configuration
   - Customer and guest cart context resolution
   - Internal coupon lookup
   - Authoritative coupon validation
   - Percentage and fixed discount assessment
   - Minimum purchase requirements
   - Validity period assessment
   - Global usage limit assessment
   - Currency compatibility
   - Safe eligibility rejection responses
   - Frontend-compatible serialization
   - Transactional coupon preparation
   - Redemption integration guards
   - Reversal integration guards

   Architecture:
   Cart owns coupon application and removal.
   Checkout owns final order pricing and redemption.
   Orders owns the order lifecycle.
   Payments must not independently redeem coupons.

   Important:
   Client-supplied prices are never authoritative.
   Coupon validation never consumes coupon usage.
   Internal functions must not be mounted publicly.
========================================================= */

/* =========================================================
   1. SERVICE LIMITS
========================================================= */

export const COUPON_SERVICE_LIMITS =
    Object.freeze({
        DEFAULT_CURRENCY:
            validation.COUPON_VALIDATION_LIMITS
                .DEFAULT_CURRENCY,

        MIN_CODE_LENGTH:
            validation.COUPON_VALIDATION_LIMITS
                .MIN_CODE_LENGTH,

        MAX_CODE_LENGTH:
            validation.COUPON_VALIDATION_LIMITS
                .MAX_CODE_LENGTH,

        MAX_MONEY_MINOR_UNITS:
            validation.COUPON_VALIDATION_LIMITS
                .MAX_MONEY_MINOR_UNITS,

        MAX_PERCENTAGE_BASIS_POINTS:
            validation.COUPON_VALIDATION_LIMITS
                .MAX_PERCENTAGE_BASIS_POINTS,
    });

/* =========================================================
   2. SERVICE ERROR CODES
========================================================= */

export const COUPON_SERVICE_ERROR_CODES =
    Object.freeze({
        COUPONS_DISABLED:
            'COUPONS_DISABLED',

        CART_DISABLED:
            'CART_DISABLED',

        CHECKOUT_DISABLED:
            'CHECKOUT_DISABLED',

        CART_NOT_FOUND:
            'CART_NOT_FOUND',

        CART_EMPTY:
            'CART_EMPTY',

        AUTH_REQUIRED:
            'AUTH_REQUIRED',

        INVALID_COUPON_CODE:
            'INVALID_COUPON_CODE',

        INVALID_COUPON_RESULT:
            'INVALID_COUPON_RESULT',

        INVALID_COUPON_CONTEXT:
            'INVALID_COUPON_CONTEXT',

        INVALID_COUPON_RECORD:
            'INVALID_COUPON_RECORD',

        COUPON_NOT_FOUND:
            'COUPON_NOT_FOUND',

        COUPON_UNAVAILABLE:
            'COUPON_UNAVAILABLE',

        COUPON_INACTIVE:
            'COUPON_INACTIVE',

        COUPON_NOT_STARTED:
            'COUPON_NOT_STARTED',

        COUPON_EXPIRED:
            'COUPON_EXPIRED',

        COUPON_MINIMUM_NOT_MET:
            'COUPON_MINIMUM_NOT_MET',

        COUPON_USAGE_LIMIT_REACHED:
            'COUPON_USAGE_LIMIT_REACHED',

        COUPON_CURRENCY_MISMATCH:
            'COUPON_CURRENCY_MISMATCH',

        COUPON_REDEMPTION_UNAVAILABLE:
            'COUPON_REDEMPTION_UNAVAILABLE',

        COUPON_REVERSAL_UNAVAILABLE:
            'COUPON_REVERSAL_UNAVAILABLE',

        COUPON_DIRECT_REDEMPTION_UNSUPPORTED:
            'COUPON_DIRECT_REDEMPTION_UNSUPPORTED',

        COUPON_MAXIMUM_DISCOUNT_UNSUPPORTED:
            'COUPON_MAXIMUM_DISCOUNT_UNSUPPORTED',

        COUPON_CUSTOMER_RESTRICTIONS_UNSUPPORTED:
            'COUPON_CUSTOMER_RESTRICTIONS_UNSUPPORTED',

        COUPON_INTEGRATION_UNAVAILABLE:
            'COUPON_INTEGRATION_UNAVAILABLE',

        INVALID_INTERNAL_OPERATION:
            'INVALID_INTERNAL_COUPON_OPERATION',
    });

/* =========================================================
   3. SERVICE CAPABILITIES

   These describe the intended service boundary.

   They are not runtime test results.
========================================================= */

export const COUPON_SERVICE_CAPABILITIES =
    Object.freeze({
        couponCodeNormalization:
            true,

        customerCartContext:
            true,

        guestCartContext:
            true,

        authoritativeCartValidation:
            true,

        percentageDiscounts:
            true,

        fixedDiscounts:
            true,

        minimumPurchaseRequirements:
            true,

        validityPeriods:
            true,

        globalUsageLimits:
            true,

        discountCappedAtSubtotal:
            true,

        cartCouponApplicationDelegation:
            true,

        cartCouponRemovalDelegation:
            true,

        checkoutCouponValidationDelegation:
            true,

        configurableMaximumDiscount:
            false,

        customerSpecificCoupons:
            false,

        perCustomerUsageLimits:
            false,

        productSpecificCoupons:
            false,

        categorySpecificCoupons:
            false,

        couponStacking:
            false,

        couponCurrencyPersistence:
            false,

        couponUsageReservation:
            false,

        redemptionLedger:
            false,

        persistentRedemptionIdempotency:
            false,

        independentRedemption:
            false,

        automaticCouponReversal:
            false,

        publicCouponDiscovery:
            false,

        publicCouponAdministration:
            false,

        publicRedemption:
            false,

        publicReversal:
            false,
    });

/* =========================================================
   4. SERVICE ERROR CLASS
========================================================= */

export class CouponServiceError
    extends ApiError {
    constructor(
        message =
        'The coupon operation could not be completed.',

        code =
        COUPON_SERVICE_ERROR_CODES
            .COUPON_INTEGRATION_UNAVAILABLE,

        statusCode = 422,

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
            'CouponServiceError';
    }
}

/* =========================================================
   5. GENERAL HELPERS
========================================================= */

function isObject(value) {
    return (
        value !== null

        && typeof value === 'object'

        && !Array.isArray(value)
    );
}

function requireObject(
    value,

    name = 'coupon data',
) {
    if (!isObject(value)) {
        throw new CouponServiceError(
            `The internal ${name} is invalid.`,

            COUPON_SERVICE_ERROR_CODES
                .INVALID_COUPON_RESULT,

            500,
        );
    }

    return value;
}

function hasOwn(
    value,

    property,
) {
    return Object.prototype
        .hasOwnProperty.call(
            value,

            property,
        );
}

/* =========================================================
   6. REQUIRED INTEGRATION FUNCTION

   Prevent missing repository functions
   from being mistaken for successful
   coupon operations.
========================================================= */

function requireIntegrationFunction(
    module,

    functionName,
) {
    const handler =
        module[functionName];

    if (
        typeof handler !== 'function'
    ) {
        throw new CouponServiceError(
            'A required coupon integration is unavailable.',

            COUPON_SERVICE_ERROR_CODES
                .COUPON_INTEGRATION_UNAVAILABLE,

            503,
        );
    }

    return handler;
}

/* =========================================================
   7. REPOSITORY INVOCATION

   Keep repository access centralized.

   Unknown database and programming
   errors are forwarded unchanged.
========================================================= */

function callRepository(
    functionName,

    ...args
) {
    const handler =
        requireIntegrationFunction(
            repository,

            functionName,
        );

    return handler(...args);
}

/* =========================================================
   8. FEATURE CONFIGURATION
========================================================= */

export function isCouponsEnabled() {
    return (
        couponsConfig.enabled === true
    );
}

export function isCouponCartAvailable() {
    return (
        cartConfig.enabled === true

        && cartConfig.serverSyncEnabled === true
    );
}

export function isCouponCheckoutAvailable() {
    return (
        isCouponsEnabled()

        && isCouponCartAvailable()

        && checkoutConfig.enabled === true
    );
}

/* =========================================================
   9. FEATURE GUARDS
========================================================= */

export function assertCouponsEnabled() {
    if (!isCouponsEnabled()) {
        throw new CouponServiceError(
            'Discount coupons are currently unavailable.',

            COUPON_SERVICE_ERROR_CODES
                .COUPONS_DISABLED,

            503,
        );
    }

    validation.assertCouponValidationEnabled();

    return true;
}

export function assertCouponCartEnabled() {
    return validation
        .assertCouponCartIntegrationEnabled();
}

export function assertCouponCheckoutEnabled() {
    assertCouponsEnabled();

    assertCouponCartEnabled();

    validation
        .assertCouponCheckoutIntegrationEnabled();

    return true;
}

/* =========================================================
   10. PUBLIC-SAFE FEATURE CONFIGURATION

   This function is reusable by existing
   Cart and Checkout configuration
   serializers.

   It does not establish a new endpoint.
========================================================= */

export function getCouponConfig(
    query = {},
) {
    validation.parseCouponConfigQuery(
        query,
    );

    const enabled =
        isCouponsEnabled();

    const cartAvailable =
        isCouponCartAvailable();

    const checkoutAvailable =
        isCouponCheckoutAvailable();

    return {
        enabled,

        couponsEnabled:
            enabled,

        cartEnabled:
            cartAvailable,

        checkoutEnabled:
            checkoutConfig.enabled === true,

        canApplyCoupon:
            enabled && cartAvailable,

        canRemoveCoupon:
            cartAvailable,

        canValidateCoupon:
            checkoutAvailable,

        currency:
            COUPON_SERVICE_LIMITS
                .DEFAULT_CURRENCY,

        minimumCodeLength:
            COUPON_SERVICE_LIMITS
                .MIN_CODE_LENGTH,

        maximumCodeLength:
            COUPON_SERVICE_LIMITS
                .MAX_CODE_LENGTH,

        supportedDiscountTypes:
            [
                'percentage',

                'fixed',
            ],

        minimumPurchaseSupported:
            true,

        usageLimitsSupported:
            true,

        validityPeriodsSupported:
            true,

        maximumDiscountSupported:
            false,

        customerRestrictionsSupported:
            false,

        couponStackingSupported:
            false,

        redemptionAvailable:
            false,

        reversalAvailable:
            false,

        isMock:
            false,

        message:
            enabled

                ? 'Coupons can be evaluated against eligible shopping carts.'

                : 'Discount coupons are currently unavailable.',
    };
}

/* =========================================================
   11. NORMALIZATION HELPERS
========================================================= */

export function normalizeCouponCode(
    value,
) {
    return validation.parseCouponSchema(
        validation.couponCodeSchema,

        value,

        {
            message:
                'Enter a valid coupon code.',

            code:
                COUPON_SERVICE_ERROR_CODES
                    .INVALID_COUPON_CODE,
        },
    );
}

export function normalizeOptionalCouponCode(
    value,
) {
    return validation.parseCouponSchema(
        validation.optionalCouponCodeSchema,

        value,
    );
}

export function normalizeCouponIdentifier(
    value,
) {
    return validation.parseCouponSchema(
        validation.couponIdentifierSchema,

        value,
    );
}

export function normalizeCouponCurrency(
    value,
) {
    return validation.parseCouponSchema(
        validation.couponCurrencySchema,

        value,
    );
}

export function normalizeCouponMoney(
    value,
) {
    return validation.parseCouponSchema(
        validation.couponMoneySchema,

        value,
    );
}

export function normalizeCouponMinorUnits(
    value,
) {
    return validation.parseCouponSchema(
        validation.couponMinorUnitsSchema,

        value,
    );
}

/* =========================================================
   12. MONETARY CONVERSION

   Repository owns the monetary
   conversion implementation.

   No floating-point discount arithmetic
   is introduced in this service.
========================================================= */

export function couponMoneyToMinorUnits(
    value,
) {
    return validation.parseCouponSchema(
        validation.couponMoneyToMinorUnitsSchema,

        value,
    );
}

export function couponMinorUnitsToMoney(
    value,
) {
    const minorUnits =
        normalizeCouponMinorUnits(
            value,
        );

    return normalizeCouponMoney(
        callRepository(
            'couponMinorUnitsToMoney',

            minorUnits,
        ),
    );
}

export function couponMinorUnitsToPublicMoney(
    value,
) {
    return Number(
        couponMinorUnitsToMoney(
            value,
        ),
    );
}

/* =========================================================
   13. AUTHENTICATED CUSTOMER CONTEXT

   Authentication is established by
   the existing authentication middleware.

   Never accept customerId from
   request bodies or query strings.
========================================================= */

export function getCouponCustomerId(
    req,
) {
    if (
        !isCustomerAuthenticated(req)
    ) {
        return null;
    }

    const customerId =
        getAuthenticatedCustomerId(
            req,
        );

    return normalizeCouponIdentifier(
        customerId,
    );
}

export function requireCouponCustomerId(
    req,
) {
    const customerId =
        getCouponCustomerId(req);

    if (customerId === null) {
        throw new CouponServiceError(
            'Please sign in to continue.',

            COUPON_SERVICE_ERROR_CODES
                .AUTH_REQUIRED,

            401,
        );
    }

    return customerId;
}

/* =========================================================
   14. TRUSTED CART CONTEXT RESOLUTION

   Cart service owns:
   - Customer authentication resolution
   - Guest cart token handling
   - Session persistence
   - Guest token hashing
   - Active cart lookup

   Coupon validation does not create
   a shopping cart.
========================================================= */

export async function resolveCouponCartContext(
    req,

    {
        requestedCartId = undefined,
    } = {},
) {
    assertCouponCartEnabled();

    const resolveCart =
        requireIntegrationFunction(
            cartService,

            'requireCartContext',
        );

    const cartContext =
        await resolveCart(
            req,

            {
                create: false,
            },
        );

    const trustedContext =
        validation.toTrustedCouponCartContext(
            cartContext,
        );

    if (
        requestedCartId !== undefined
    ) {
        validation
            .assertRequestedCouponCartMatches(
                requestedCartId,

                trustedContext,
            );
    }

    const customerId =
        getCouponCustomerId(
            req,
        );

    const owner =
        trustedContext.owner;

    if (customerId !== null) {
        if (
            owner.customerId == null

            || normalizeCouponIdentifier(
                owner.customerId,
            ) !== customerId

            || owner.guestTokenHash != null
        ) {
            throw new CouponServiceError(
                'The shopping cart could not be found.',

                COUPON_SERVICE_ERROR_CODES
                    .CART_NOT_FOUND,

                404,
            );
        }
    } else {
        if (
            owner.customerId != null

            || typeof owner.guestTokenHash
            !== 'string'

            || !owner.guestTokenHash
        ) {
            throw new CouponServiceError(
                'The shopping cart could not be found.',

                COUPON_SERVICE_ERROR_CODES
                    .CART_NOT_FOUND,

                404,
            );
        }
    }

    const currency =
        normalizeCouponCurrency(
            cartContext.cart.currency,
        );

    /*
     * Internal context.
     *
     * Never serialize directly.
     * Contains private cart ownership data.
     */

    return {
        cartId:
            trustedContext.cartId,

        owner,

        customerId,

        isGuest:
            customerId === null,

        currency,

        cart:
            cartContext.cart,
    };
}

/* =========================================================
   15. CHECKOUT-SPECIFIC CONTEXT RESOLUTION

   Reuse Checkout authorization rather
   than implementing a separate guest
   checkout policy.
========================================================= */

export async function resolveCouponCheckoutContext(
    req,

    requestedCartId,
) {
    assertCouponCheckoutEnabled();

    const cartId =
        normalizeCouponIdentifier(
            requestedCartId,
        );

    const resolveCheckout =
        requireIntegrationFunction(
            checkoutService,

            'resolveCheckoutContext',
        );

    const context =
        await resolveCheckout(
            req,

            cartId,

            {
                validateCart: false,
            },
        );

    requireObject(
        context,

        'checkout context',
    );

    const trustedContext =
        validation.parseTrustedCouponCartContext({
            cartId:
                context.cartId,

            owner:
                context.owner,
        });

    validation
        .assertRequestedCouponCartMatches(
            cartId,

            trustedContext,
        );

    requireObject(
        context.cart,

        'checkout cart',
    );

    const customerId =
        getCouponCustomerId(req);

    if (
        context.isGuest !==
        (customerId === null)
    ) {
        throw new CouponServiceError(
            'The shopping cart context is invalid.',

            COUPON_SERVICE_ERROR_CODES
                .INVALID_COUPON_CONTEXT,

            500,
        );
    }

    if (customerId !== null) {
        if (
            trustedContext.owner.customerId == null

            || normalizeCouponIdentifier(
                trustedContext.owner.customerId,
            ) !== customerId

            || trustedContext.owner.guestTokenHash
            != null
        ) {
            throw new CouponServiceError(
                'The shopping cart could not be found.',

                COUPON_SERVICE_ERROR_CODES
                    .CART_NOT_FOUND,

                404,
            );
        }
    } else {
        if (
            trustedContext.owner.customerId
            != null

            || typeof trustedContext.owner
                .guestTokenHash !== 'string'

            || !trustedContext.owner
                .guestTokenHash
        ) {
            throw new CouponServiceError(
                'The shopping cart could not be found.',

                COUPON_SERVICE_ERROR_CODES
                    .CART_NOT_FOUND,

                404,
            );
        }
    }

    return {
        cartId:
            trustedContext.cartId,

        owner:
            trustedContext.owner,

        customerId,

        isGuest:
            customerId === null,

        currency:
            normalizeCouponCurrency(
                context.cart.currency,
            ),

        cart:
            context.cart,
    };
}

/* =========================================================
   16. TRUSTED REPOSITORY CONTEXT

   Extract only the fields consumed
   by the repository adapter.
========================================================= */

function toRepositoryCartContext(
    context,
) {
    return validation
        .parseTrustedCouponCartContext({
            cartId:
                context.cartId,

            owner:
                context.owner,
        });
}

/* =========================================================
   17. INTERNAL COUPON LOOKUP

   Not a public coupon discovery function.

   Never expose arbitrary coupon records,
   usage counts or unpublished promotions
   through a public lookup endpoint.
========================================================= */

export async function findCouponByCode(
    code,
) {
    assertCouponsEnabled();

    const input =
        validation.parseInternalCouponLookup({
            code,
        });

    const coupon =
        await callRepository(
            'findCouponByCode',

            input.code,
        );

    if (coupon === null) {
        return null;
    }

    return validation
        .parseInternalCouponRecord(
            coupon,
        );
}

/* =========================================================
   18. REQUIRE EXISTING COUPON
========================================================= */

export async function requireCouponByCode(
    code,
) {
    const coupon =
        await findCouponByCode(
            code,
        );

    if (coupon === null) {
        throw new CouponServiceError(
            'The coupon is unavailable.',

            COUPON_SERVICE_ERROR_CODES
                .COUPON_NOT_FOUND,

            404,
        );
    }

    return coupon;
}

/* =========================================================
   19. SAFE PUBLIC REJECTION MESSAGES

   Do not return database errors,
   raw repository details or private
   coupon configuration.
========================================================= */

const COUPON_REJECTION_MESSAGES =
    Object.freeze({
        COUPON_NOT_FOUND:
            'This coupon is unavailable.',

        COUPON_UNAVAILABLE:
            'This coupon is unavailable.',

        COUPON_INACTIVE:
            'This coupon is unavailable.',

        COUPON_NOT_STARTED:
            'This coupon is not currently available.',

        COUPON_EXPIRED:
            'This coupon has expired.',

        COUPON_MINIMUM_NOT_MET:
            'Your shopping cart does not meet the minimum purchase requirement.',

        COUPON_USAGE_LIMIT_REACHED:
            'This coupon has reached its usage limit.',

        COUPON_CURRENCY_MISMATCH:
            'This coupon cannot be used with the shopping cart currency.',

        CART_EMPTY:
            'Add eligible items to your shopping cart before using a coupon.',
    });

/* =========================================================
   20. REJECTION CODE NORMALIZATION
========================================================= */

function normalizeCouponRejectionCode(
    code,
) {
    if (
        typeof code !== 'string'

        || !hasOwn(
            COUPON_REJECTION_MESSAGES,

            code,
        )
    ) {
        return null;
    }

    return code;
}

/* =========================================================
   21. EXPECTED BUSINESS REJECTION

   Authentication failures, database
   failures, feature restrictions and
   programming errors must not become
   ordinary invalid-coupon responses.
========================================================= */

export function isCouponEligibilityRejection(
    error,
) {
    if (
        !(error instanceof ApiError)
    ) {
        return false;
    }

    if (
        ![
            404,

            409,

            422,
        ].includes(error.statusCode)
    ) {
        return false;
    }

    return (
        normalizeCouponRejectionCode(
            error.code,
        ) !== null
    );
}

/* =========================================================
   22. PUBLIC REJECTION REASON

   Avoid distinguishing unknown and
   inactive coupon codes publicly.
========================================================= */

function toPublicCouponRejectionCode(
    code,
) {
    if (
        [
            'COUPON_NOT_FOUND',

            'COUPON_INACTIVE',

            'COUPON_NOT_STARTED',
        ].includes(code)
    ) {
        return 'COUPON_UNAVAILABLE';
    }

    return code;
}

/* =========================================================
   23. INVALID COUPON RESPONSE

   Frontend-compatible response.

   No coupon usage has been consumed.
========================================================= */

export function buildCouponRejectionResponse({
    code,

    currency,

    reason,
}) {
    const normalizedCode =
        normalizeCouponCode(
            code,
        );

    const normalizedCurrency =
        normalizeCouponCurrency(
            currency,
        );

    const rejectionCode =
        normalizeCouponRejectionCode(
            reason,
        );

    if (rejectionCode === null) {
        throw new CouponServiceError(
            'The coupon rejection result is invalid.',

            COUPON_SERVICE_ERROR_CODES
                .INVALID_COUPON_RESULT,

            500,
        );
    }

    const publicReason =
        toPublicCouponRejectionCode(
            rejectionCode,
        );

    return {
        code:
            normalizedCode,

        valid:
            false,

        eligible:
            false,

        discount:
            0,

        discountAmount:
            0,

        currency:
            normalizedCurrency,

        reason:
            publicReason,

        message:
            COUPON_REJECTION_MESSAGES[
                publicReason
            ],

        applied:
            false,

        redeemed:
            false,

        usageReserved:
            false,

        isPreview:
            true,

        finalOrderPricingVerified:
            false,

        isMock:
            false,
    };
}

/* =========================================================
   24. PUBLIC COUPON PREVIEW SERIALIZATION

   Input must originate from the
   authoritative repository operation.

   Explicitly allowlist public fields.
========================================================= */

export function serializeAuthoritativeCouponPreview(
    result,
) {
    const preview =
        validation
            .parseAuthoritativeCouponPreviewResult(
                result,
            );

    return {
        code:
            preview.code,

        valid:
            true,

        eligible:
            true,

        discount:
            Number(
                preview.discount,
            ),

        discountAmount:
            Number(
                preview.discountAmount,
            ),

        subtotal:
            Number(
                preview.subtotal,
            ),

        discountedSubtotal:
            Number(
                preview.discountedSubtotal,
            ),

        currency:
            preview.currency,

        message:
            'The coupon is eligible for this shopping cart.',

        reason:
            null,

        applied:
            false,

        redeemed:
            false,

        usageReserved:
            false,

        authoritativePricingVerified:
            true,

        finalOrderPricingVerified:
            false,

        isPreview:
            true,

        validatedAt:
            preview.validatedAt,

        isMock:
            false,
    };
}

/* =========================================================
   25. CHECKOUT RESPONSE SERIALIZATION

   Existing Checkout service returns
   a different result shape from the
   standalone Coupons repository.

   Do not require repository-only
   metadata from the Checkout DTO.
========================================================= */

export function serializeCheckoutCouponResult(
    result,

    {
        requestedCode,

        expectedCurrency = undefined,
    },
) {
    requireObject(
        result,

        'checkout coupon result',
    );

    const code =
        normalizeCouponCode(
            result.code,
        );

    if (
        code !== normalizeCouponCode(
            requestedCode,
        )
    ) {
        throw new CouponServiceError(
            'The coupon validation result does not match the request.',

            COUPON_SERVICE_ERROR_CODES
                .INVALID_COUPON_RESULT,

            500,
        );
    }

    const currency =
        normalizeCouponCurrency(
            result.currency,
        );

    if (
        expectedCurrency !== undefined

        && currency !== normalizeCouponCurrency(
            expectedCurrency,
        )
    ) {
        throw new CouponServiceError(
            'The coupon result currency is inconsistent.',

            COUPON_SERVICE_ERROR_CODES
                .INVALID_COUPON_RESULT,

            500,
        );
    }

    if (
        result.applied !== false

        || result.redeemed !== false
    ) {
        throw new CouponServiceError(
            'Coupon validation returned an unexpected mutation result.',

            COUPON_SERVICE_ERROR_CODES
                .INVALID_COUPON_RESULT,

            500,
        );
    }

    if (
        result.valid === false
    ) {
        if (
            couponMoneyToMinorUnits(
                result.discount,
            ) !== 0

            || couponMoneyToMinorUnits(
                result.discountAmount,
            ) !== 0
        ) {
            throw new CouponServiceError(
                'An invalid coupon returned a non-zero discount.',

                COUPON_SERVICE_ERROR_CODES
                    .INVALID_COUPON_RESULT,

                500,
            );
        }

        return buildCouponRejectionResponse({
            code,

            currency,

            reason:
                result.reason,
        });
    }

    if (
        result.valid !== true
    ) {
        throw new CouponServiceError(
            'The coupon eligibility result is invalid.',

            COUPON_SERVICE_ERROR_CODES
                .INVALID_COUPON_RESULT,

            500,
        );
    }

    const discountMinorUnits =
        couponMoneyToMinorUnits(
            result.discount,
        );

    const discountAmountMinorUnits =
        couponMoneyToMinorUnits(
            result.discountAmount,
        );

    const subtotalMinorUnits =
        couponMoneyToMinorUnits(
            result.subtotal,
        );

    const discountedSubtotalMinorUnits =
        couponMoneyToMinorUnits(
            result.discountedSubtotal,
        );

    if (
        discountMinorUnits
        !== discountAmountMinorUnits

        || discountMinorUnits
        > subtotalMinorUnits

        || discountedSubtotalMinorUnits
        !== (
            subtotalMinorUnits
            - discountMinorUnits
        )
    ) {
        throw new CouponServiceError(
            'The coupon calculation result is inconsistent.',

            COUPON_SERVICE_ERROR_CODES
                .INVALID_COUPON_RESULT,

            500,
        );
    }

    const validatedAt =
        validation.parseCouponSchema(
            validation.couponDateSchema,

            result.validatedAt,

            {
                statusCode: 500,
            },
        );

    return {
        code,

        valid:
            true,

        eligible:
            true,

        discount:
            couponMinorUnitsToPublicMoney(
                discountMinorUnits,
            ),

        discountAmount:
            couponMinorUnitsToPublicMoney(
                discountMinorUnits,
            ),

        subtotal:
            couponMinorUnitsToPublicMoney(
                subtotalMinorUnits,
            ),

        discountedSubtotal:
            couponMinorUnitsToPublicMoney(
                discountedSubtotalMinorUnits,
            ),

        currency,

        reason:
            null,

        message:
            'The coupon is eligible for this shopping cart.',

        applied:
            false,

        redeemed:
            false,

        usageReserved:
            false,

        authoritativePricingVerified:
            true,

        finalOrderPricingVerified:
            false,

        isPreview:
            true,

        validatedAt,

        isMock:
            false,
    };
}

/* =========================================================
   26. PUBLIC CHECKOUT COUPON VALIDATION

   Existing endpoint:

   POST /checkout/coupons/validate

   Preserve the existing Checkout
   implementation as the public
   authoritative validation path.

   Do not independently repeat the
   same database calculation.
========================================================= */

export async function validateCoupon(
    req,

    body,
) {
    assertCouponCheckoutEnabled();

    const input =
        validation.parseValidateCouponBody(
            body,
        );

    const validateCheckoutCoupon =
        requireIntegrationFunction(
            checkoutService,

            'validateCheckoutCoupon',
        );

    const result =
        await validateCheckoutCoupon(
            req,

            input,
        );

    return serializeCheckoutCouponResult(
        result,

        {
            requestedCode:
                input.code,
        },
    );
}

/* =========================================================
   27. CHECKOUT VALIDATION ALIAS

   Reusable by future integration.

   Do not replace the existing Checkout
   service with a wrapper that calls
   this function recursively.
========================================================= */

export const validateCouponForCheckout =
    validateCoupon;

/* =========================================================
   28. DIRECT AUTHORITATIVE REPOSITORY VALIDATION

   Internal alternative for future
   service integration.

   Do not call both this operation and
   validateCoupon() for one request.

   Repository contract follows Step 32.2:
   validateCouponForCart({
       cartId,
       owner,
       code
   })
========================================================= */

export async function validateAuthoritativeCouponForCart(
    req,

    body,
) {
    assertCouponCheckoutEnabled();

    const input =
        validation.parseValidateCouponBody(
            body,
        );

    const context =
        await resolveCouponCheckoutContext(
            req,

            input.cartId,
        );

    const repositoryInput =
        validation
            .toCouponValidationRepositoryInput(
                input,

                toRepositoryCartContext(
                    context,
                ),
            );

    try {
        const result =
            await callRepository(
                'validateCouponForCart',

                repositoryInput,
            );

        const preview =
            validation
                .parseAuthoritativeCouponPreviewResult(
                    result,
                );

        if (
            preview.cartId
            !== context.cartId

            || preview.code
            !== input.code

            || preview.currency
            !== context.currency
        ) {
            throw new CouponServiceError(
                'The authoritative coupon result does not match the shopping cart.',

                COUPON_SERVICE_ERROR_CODES
                    .INVALID_COUPON_RESULT,

                500,
            );
        }

        return serializeAuthoritativeCouponPreview(
            result,
        );
    } catch (error) {
        if (
            isCouponEligibilityRejection(
                error,
            )
        ) {
            return buildCouponRejectionResponse({
                code:
                    input.code,

                currency:
                    context.currency,

                reason:
                    error.code,
            });
        }

        throw error;
    }
}

/* =========================================================
   29. APPLY COUPON TO CART

   Existing endpoint:

   POST /cart/coupon

   Delegate to the existing Cart service.

   Applying a coupon changes the
   cart selection, not its usage count.
========================================================= */

export async function applyCartCoupon(
    req,

    body,
) {
    assertCouponsEnabled();

    assertCouponCartEnabled();

    const input =
        validation.parseApplyCouponBody(
            body,
        );

    const applyCoupon =
        requireIntegrationFunction(
            cartService,

            'applyCartCoupon',
        );

    return applyCoupon(
        req,

        input,
    );
}

/* =========================================================
   30. REMOVE COUPON FROM CART

   Existing endpoint:

   DELETE /cart/coupon

   Intentionally do not require the
   coupon feature to be enabled.

   Removing a cart coupon must not
   decrement coupons.used_count.
========================================================= */

export async function removeCartCoupon(
    req,

    body = {},
) {
    assertCouponCartEnabled();

    validation.parseRemoveCouponBody(
        body,
    );

    const removeCoupon =
        requireIntegrationFunction(
            cartService,

            'removeCartCoupon',
        );

    return removeCoupon(
        req,
    );
}

/* =========================================================
   31. INTERNAL ELIGIBILITY ASSESSMENT

   The coupon record and subtotal must
   originate from trusted backend data.

   Never mount as a public route.
========================================================= */

export function evaluateCouponEligibility(
    input,
) {
    assertCouponsEnabled();

    const repositoryInput =
        validation
            .parseInternalCouponEligibility(
                input,
            );

    return callRepository(
        'evaluateCouponEligibility',

        repositoryInput,
    );
}

/* =========================================================
   32. INTERNAL DISCOUNT CALCULATION

   Repository owns:
   - Percentage rounding
   - Fixed discount calculation
   - Currency compatibility
   - Minimum purchase requirements
   - Discount cap at merchandise subtotal
========================================================= */

export function calculateCouponDiscount(
    input,
) {
    assertCouponsEnabled();

    const repositoryInput =
        validation
            .parseInternalCouponDiscount(
                input,
            );

    return callRepository(
        'calculateCouponDiscount',

        repositoryInput,
    );
}

/* =========================================================
   33. PERCENTAGE DISCOUNT CALCULATION

   Do not reproduce percentage
   arithmetic in the service.
========================================================= */

export function calculatePercentageCouponDiscount(
    input,
) {
    const repositoryInput =
        validation
            .parseInternalCouponDiscount(
                input,
            );

    if (
        repositoryInput.coupon.discountType
        !== 'percentage'
    ) {
        throw new CouponServiceError(
            'A percentage coupon record is required.',

            COUPON_SERVICE_ERROR_CODES
                .INVALID_COUPON_RECORD,

            500,
        );
    }

    return callRepository(
        'calculateCouponDiscount',

        repositoryInput,
    );
}

/* =========================================================
   34. FIXED DISCOUNT CALCULATION

   Fixed discounts follow the
   repository's default-currency policy.

   Do not introduce currency conversion.
========================================================= */

export function calculateFixedCouponDiscount(
    input,
) {
    const repositoryInput =
        validation
            .parseInternalCouponDiscount(
                input,
            );

    if (
        repositoryInput.coupon.discountType
        !== 'fixed'
    ) {
        throw new CouponServiceError(
            'A fixed discount coupon record is required.',

            COUPON_SERVICE_ERROR_CODES
                .INVALID_COUPON_RECORD,

            500,
        );
    }

    return callRepository(
        'calculateCouponDiscount',

        repositoryInput,
    );
}

/* =========================================================
   35. MINIMUM PURCHASE REQUIREMENTS
========================================================= */

export function evaluateCouponMinimumPurchase(
    input,
) {
    const repositoryInput =
        validation
            .parseInternalCouponMinimumPurchase(
                input,
            );

    return callRepository(
        'evaluateCouponMinimumPurchase',

        repositoryInput,
    );
}

/* =========================================================
   36. CURRENCY COMPATIBILITY
========================================================= */

export function evaluateCouponCurrency(
    input,
) {
    const repositoryInput =
        validation
            .parseInternalCouponCurrencyAssessment(
                input,
            );

    return callRepository(
        'evaluateCouponCurrency',

        repositoryInput,
    );
}

/* =========================================================
   37. DISCOUNT LIMIT ASSESSMENT

   Only the subtotal cap is supported.

   The database does not store a
   configurable maximum discount.
========================================================= */

export function evaluateCouponDiscountLimit(
    input,
) {
    const repositoryInput =
        validation
            .parseInternalCouponDiscountLimit(
                input,
            );

    return callRepository(
        'evaluateCouponDiscountLimit',

        repositoryInput,
    );
}

/* =========================================================
   38. INTERNAL VALIDITY PERIOD ASSESSMENT

   Database-backed availability remains
   authoritative.

   Do not use the application clock to
   override database eligibility.
========================================================= */

export function evaluateCouponValidityPeriod(
    coupon,
) {
    const record =
        validation.parseInternalCouponRecord(
            coupon,
        );

    return {
        startsAt:
            record.startsAt,

        expiresAt:
            record.expiresAt,

        isActive:
            record.isActive,

        isCurrentlyAvailable:
            record.isCurrentlyAvailable,

        databaseAvailabilitySnapshot:
            true,

        validityPeriodIndependentlyVerified:
            false,

        requiresTransactionalRecheck:
            true,
    };
}

/* =========================================================
   39. GLOBAL USAGE LIMIT ASSESSMENT

   This is a snapshot assessment only.

   Remaining usage can change before
   an order is created.
========================================================= */

export function evaluateCouponUsageLimit(
    coupon,
) {
    const record =
        validation.parseInternalCouponRecord(
            coupon,
        );

    const unlimited =
        record.usageLimit === null;

    const limitReached =
        !unlimited

        && record.usedCount >= record.usageLimit;

    return {
        usageLimit:
            record.usageLimit,

        usedCount:
            record.usedCount,

        remainingUses:
            record.remainingUses,

        unlimitedUsage:
            unlimited,

        usageLimitReached:
            limitReached,

        usageReserved:
            false,

        redeemed:
            false,

        requiresTransactionalRecheck:
            true,
    };
}

/* =========================================================
   40. INTERNAL DISCOUNT PREVIEW

   The supplied subtotal is internal
   data, not an authoritative cart
   price established by this function.

   Do not expose this operation
   through a public API.
========================================================= */

export async function previewCouponDiscount(
    input,
) {
    assertCouponsEnabled();

    const repositoryInput =
        validation
            .parseInternalCouponPreview(
                input,
            );

    const result =
        await callRepository(
            'previewCouponDiscount',

            repositoryInput,
        );

    return {
        result,

        authoritativeCartPricingVerified:
            false,

        finalOrderPricingVerified:
            false,

        isPreview:
            true,

        applied:
            false,

        redeemed:
            false,

        usageReserved:
            false,
    };
}

/* =========================================================
   41. EXPECTED DISCOUNT COMPARISON

   Expected values may be used to
   detect a stale quotation.

   They must never replace the
   authoritative calculated discount.
========================================================= */

export function assertExpectedCouponDiscount(
    input,
) {
    const repositoryInput =
        validation
            .toExpectedCouponDiscountInput(
                input,
            );

    return callRepository(
        'assertExpectedCouponDiscount',

        repositoryInput,
    );
}

/* =========================================================
   42. INTERNAL TRANSACTION VALIDATION
========================================================= */

export function requireCouponTransaction(
    transaction,
) {
    validation.validateCouponTransaction(
        transaction,
    );

    /*
     * Preserve the actual transaction
     * object rather than constructing
     * or cloning another executor.
     */

    return transaction;
}

/* =========================================================
   43. TRANSACTIONAL COUPON LOCK

   Caller must already be executing
   inside the authoritative Checkout
   transaction.

   Follow the established Checkout
   lock order to avoid deadlocks.

   Do not open a nested transaction.
========================================================= */

export async function lockCouponByCode(
    transaction,

    code,
) {
    assertCouponCheckoutEnabled();

    requireCouponTransaction(
        transaction,
    );

    const args =
        validation
            .toCouponLockRepositoryArguments({
                transaction,

                code,
            });

    const coupon =
        await callRepository(
            'lockCouponByCode',

            ...args,
        );

    if (coupon === null) {
        return null;
    }

    return validation
        .parseInternalCouponRecord(
            coupon,
        );
}

/* =========================================================
   44. LOCKED COUPON PREPARATION

   The caller must already have
   established the authoritative
   locked cart subtotal.

   This function:
   - Does not create an order
   - Does not reserve inventory
   - Does not consume coupon usage
   - Does not start a new transaction
========================================================= */

export async function prepareLockedCoupon(
    input,
) {
    assertCouponCheckoutEnabled();

    const repositoryInput =
        validation
            .toLockedCouponRepositoryInput(
                input,
            );

    requireCouponTransaction(
        repositoryInput.transaction,
    );

    const result =
        await callRepository(
            'prepareLockedCoupon',

            repositoryInput,
        );

    /*
     * Internal repository result.
     *
     * Preserve its original shape
     * until the exact transactional
     * DTO has been verified.
     *
     * Never serialize publicly.
     */

    return result;
}

/* =========================================================
   45. OPTIONAL LOCKED COUPON PREPARATION

   No coupon selected means no coupon
   preparation is necessary.
========================================================= */

export async function prepareOptionalLockedCoupon(
    input,
) {
    requireObject(
        input,

        'locked coupon input',
    );

    const allowedKeys =
        new Set([
            'transaction',

            'code',

            'subtotalMinorUnits',

            'currency',
        ]);

    if (
        Object.keys(input).some(
            (key) =>
                !allowedKeys.has(key),
        )
    ) {
        throw new CouponServiceError(
            'The locked coupon input contains unsupported fields.',

            COUPON_SERVICE_ERROR_CODES
                .INVALID_INTERNAL_OPERATION,

            500,
        );
    }

    const transaction =
        requireCouponTransaction(
            input.transaction,
        );

    const code =
        normalizeOptionalCouponCode(
            input.code,
        );

    const subtotalMinorUnits =
        normalizeCouponMinorUnits(
            input.subtotalMinorUnits,
        );

    const currency =
        normalizeCouponCurrency(
            input.currency,
        );

    if (code === null) {
        return null;
    }

    return prepareLockedCoupon({
        transaction,

        code,

        subtotalMinorUnits,

        currency,
    });
}

/* =========================================================
   46. REDEMPTION INTEGRATION BLOCKERS

   Feature flags are necessary but
   not sufficient for order creation.
========================================================= */

export function getCouponRedemptionBlockers() {
    const blockers =
        new Set();

    if (!isCouponsEnabled()) {
        blockers.add(
            'COUPONS_DISABLED',
        );
    }

    if (!isCouponCartAvailable()) {
        blockers.add(
            'CART_DISABLED',
        );
    }

    if (
        checkoutConfig.enabled !== true
    ) {
        blockers.add(
            'CHECKOUT_DISABLED',
        );
    }

    if (
        ordersConfig.enabled !== true
    ) {
        blockers.add(
            'ORDERS_DISABLED',
        );
    }

    if (
        ordersConfig.creationEnabled !== true
    ) {
        blockers.add(
            'ORDER_CREATION_DISABLED',
        );
    }

    /*
     * Repository-specific blockers
     * are internal diagnostic data.
     */

    const repositoryBlockers =
        callRepository(
            'getCouponRedemptionBlockers',
        );

    if (
        !Array.isArray(repositoryBlockers)
    ) {
        throw new CouponServiceError(
            'The coupon integration readiness result is invalid.',

            COUPON_SERVICE_ERROR_CODES
                .COUPON_INTEGRATION_UNAVAILABLE,

            500,
        );
    }

    for (
        const blocker of repositoryBlockers
    ) {
        if (
            typeof blocker === 'string'

            && blocker.length > 0
        ) {
            blockers.add(
                blocker,
            );
        } else if (
            isObject(blocker)

            && typeof blocker.code === 'string'

            && blocker.code.length > 0
        ) {
            blockers.add(
                blocker.code,
            );
        } else {
            throw new CouponServiceError(
                'A coupon integration blocker is invalid.',

                COUPON_SERVICE_ERROR_CODES
                    .COUPON_INTEGRATION_UNAVAILABLE,

                500,
            );
        }
    }

    /*
     * Explicit service-level blockers.
     *
     * Remove only after the associated
     * integration has been implemented
     * and verified.
     */

    blockers.add(
        'AUTHORITATIVE_ORDER_CREATION_INTEGRATION_UNVERIFIED',
    );

    blockers.add(
        'PERSISTENT_ORDER_IDEMPOTENCY_UNVERIFIED',
    );

    blockers.add(
        'INVENTORY_RESERVATION_INTEGRATION_UNVERIFIED',
    );

    blockers.add(
        'COUPON_REDEMPTION_LIFECYCLE_UNVERIFIED',
    );

    return [
        ...blockers,
    ];
}

/* =========================================================
   47. REDEMPTION READINESS ASSESSMENT

   Internal diagnostic function.

   Payment configuration is reported
   separately from coupon redemption.

   Payment availability alone cannot
   establish redemption readiness.
========================================================= */

export function getCouponRedemptionReadiness() {
    const blockers =
        getCouponRedemptionBlockers();

    return {
        couponsEnabled:
            isCouponsEnabled(),

        cartEnabled:
            isCouponCartAvailable(),

        checkoutEnabled:
            checkoutConfig.enabled === true,

        ordersEnabled:
            ordersConfig.enabled === true,

        orderCreationEnabled:
            ordersConfig.creationEnabled === true,

        paymentsEnabled:
            paymentsConfig.enabled === true,

        authoritativeOrderCreationVerified:
            false,

        finalOrderPricingVerified:
            false,

        persistentOrderIdempotencyVerified:
            false,

        inventoryReservationVerified:
            false,

        redemptionLedgerAvailable:
            false,

        redemptionReady:
            false,

        independentRedemptionSupported:
            false,

        paymentDrivenRedemptionSupported:
            false,

        blockers,
    };
}

/* =========================================================
   48. REDEMPTION READINESS GUARD
========================================================= */

export function assertCouponRedemptionReady() {
    assertCouponCheckoutEnabled();

    validation
        .assertCouponRedemptionValidationReady();

    /*
     * Independent fail-closed boundary.
     *
     * Do not allow a feature flag
     * change to bypass unresolved
     * integration requirements.
     */

    throw new CouponServiceError(
        'Final coupon redemption is currently unavailable.',

        COUPON_SERVICE_ERROR_CODES
            .COUPON_REDEMPTION_UNAVAILABLE,

        503,
    );
}

/* =========================================================
   49. DIRECT REDEMPTION GUARD

   No service operation may independently
   increment coupons.used_count.
========================================================= */

export function assertDirectCouponRedemptionUnsupported() {
    return validation
        .assertDirectCouponRedemptionUnsupported();
}

/* =========================================================
   50. INTERNAL REDEMPTION PREPARATION

   This is an integration guard,
   not an order creation operation.
========================================================= */

export function prepareCouponRedemption(
    input,
) {
    validation
        .parseInternalCouponRedemptionAssessment(
            input,
        );

    assertCouponRedemptionReady();

    throw new CouponServiceError(
        'Coupon redemption requires the complete Checkout order creation transaction.',

        COUPON_SERVICE_ERROR_CODES
            .COUPON_REDEMPTION_UNAVAILABLE,

        503,
    );
}

/* =========================================================
   51. CHECKOUT REDEMPTION INTEGRATION

   The repository may contain a
   redeemCouponThroughCheckout adapter.

   Do not invoke it until the full
   order creation contract is verified.

   Checkout remains the sole owner
   of final coupon redemption.
========================================================= */

export async function redeemCouponThroughCheckout(
    input,
) {
    return prepareCouponRedemption(
        input,
    );
}

/* =========================================================
   52. INDEPENDENT REDEMPTION

   Intentionally unsupported.
========================================================= */

export async function redeemCoupon() {
    return assertDirectCouponRedemptionUnsupported();
}

/* =========================================================
   53. PAYMENT INTEGRATION GUARD

   Payment initiation, callbacks,
   retries and reconciliation must
   not independently consume coupons.

   Otherwise a retry or duplicate
   callback could consume usage twice.
========================================================= */

export function assertPaymentCouponRedemptionUnsupported() {
    throw new CouponServiceError(
        'Payment operations cannot independently redeem coupons.',

        COUPON_SERVICE_ERROR_CODES
            .COUPON_DIRECT_REDEMPTION_UNSUPPORTED,

        503,
    );
}

/* =========================================================
   54. INTERNAL REVERSAL ASSESSMENT

   Input must originate from a trusted
   database-backed order.

   This function does not modify
   coupons.used_count.
========================================================= */

export async function evaluateCouponReversal(
    input,
) {
    const repositoryInput =
        validation
            .toCouponReversalAssessmentInput(
                input,
            );

    const result =
        await callRepository(
            'evaluateCouponReversal',

            repositoryInput,
        );

    return {
        assessment:
            result,

        reversalAvailable:
            false,

        reversalExecuted:
            false,

        usageCountChanged:
            false,

        requiresRedemptionLedger:
            true,

        requiresPersistentReversalIdempotency:
            true,
    };
}

/* =========================================================
   55. REVERSAL READINESS

   Reversal is not enabled merely
   because an order is cancelled,
   returned or refunded.

   A durable record is required to
   prove redemption and prevent
   repeated reversal.
========================================================= */

export function getCouponReversalReadiness() {
    return {
        ordersEnabled:
            ordersConfig.enabled === true,

        orderCancellationEnabled:
            ordersConfig.cancellationEnabled === true,

        redemptionLedgerAvailable:
            false,

        originalRedemptionVerified:
            false,

        reversalIdempotencyAvailable:
            false,

        automaticReversalSupported:
            false,

        reversalReady:
            false,

        blockers: [
            'COUPON_REDEMPTION_LEDGER_UNAVAILABLE',

            'COUPON_REVERSAL_IDEMPOTENCY_UNAVAILABLE',

            'ORDER_CANCELLATION_INTEGRATION_UNVERIFIED',

            'REFUND_REVERSAL_POLICY_UNVERIFIED',
        ],
    };
}

/* =========================================================
   56. REVERSAL READINESS GUARD
========================================================= */

export function assertCouponReversalReady() {
    validation
        .assertCouponReversalValidationReady();

    throw new CouponServiceError(
        'Automatic coupon reversal is currently unavailable.',

        COUPON_SERVICE_ERROR_CODES
            .COUPON_REVERSAL_UNAVAILABLE,

        503,
    );
}

/* =========================================================
   57. REVERSE COUPON REDEMPTION

   Intentionally fails closed.

   Never decrement coupons.used_count
   based solely on a cancelled or
   refunded order status.
========================================================= */

export async function reverseCouponRedemption(
    input,
) {
    validation
        .parseInternalCouponReversalAssessment(
            input,
        );

    assertCouponReversalReady();

    throw new CouponServiceError(
        'Coupon redemption reversal has not been implemented.',

        COUPON_SERVICE_ERROR_CODES
            .COUPON_REVERSAL_UNAVAILABLE,

        503,
    );
}

/* =========================================================
   58. UNSUPPORTED MAXIMUM DISCOUNT

   The subtotal cap is supported.

   A configurable maximum discount
   requires an explicit schema and
   business-policy extension.
========================================================= */

export function assertCouponMaximumDiscountSupported() {
    return validation
        .assertCouponMaximumDiscountSupported();
}

/* =========================================================
   59. UNSUPPORTED CUSTOMER RESTRICTIONS

   Do not infer customer-specific
   restrictions from global usage limits.
========================================================= */

export function assertCouponCustomerRestrictionsSupported() {
    return validation
        .assertCouponCustomerRestrictionsSupported();
}

/* =========================================================
   60. INTERNAL SERVICE CAPABILITIES

   Not intended for direct public
   serialization.
========================================================= */

export function getCouponServiceCapabilities() {
    return {
        ...COUPON_SERVICE_CAPABILITIES,

        enabled:
            isCouponsEnabled(),

        cartAvailable:
            isCouponCartAvailable(),

        checkoutAvailable:
            isCouponCheckoutAvailable(),

        publicCartApplicationAvailable:
            isCouponsEnabled()

            && isCouponCartAvailable(),

        publicCartRemovalAvailable:
            isCouponCartAvailable(),

        publicCheckoutValidationAvailable:
            isCouponCheckoutAvailable(),

        repositoryContractVerified:
            false,

        transactionalPreparationVerified:
            false,

        finalRedemptionReady:
            false,

        reversalReady:
            false,

        redemptionBlockers:
            getCouponRedemptionBlockers(),

        reversalBlockers:
            getCouponReversalReadiness()
                .blockers,
    };
}

/* =========================================================
   61. DEFAULT SERVICE EXPORT

   Default export contains the
   public-facing service operations.

   Internal functions remain available
   as named exports for trusted modules.

   Exporting a function does not
   authorize mounting it as an endpoint.
========================================================= */

const couponsService =
    Object.freeze({
        COUPON_SERVICE_LIMITS,

        COUPON_SERVICE_ERROR_CODES,

        /*
         * Configuration.
         */

        getCouponConfig,

        isCouponsEnabled,

        isCouponCartAvailable,

        isCouponCheckoutAvailable,

        /*
         * Feature guards.
         */

        assertCouponsEnabled,

        assertCouponCartEnabled,

        assertCouponCheckoutEnabled,

        /*
         * Public-facing operations.
         */

        validateCoupon,

        validateCouponForCheckout,

        applyCartCoupon,

        removeCartCoupon,
    });

export default couponsService;
