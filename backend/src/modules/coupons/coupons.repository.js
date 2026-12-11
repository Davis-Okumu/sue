import {
    couponsConfig,
    ordersConfig,
    checkoutConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    CHECKOUT_REPOSITORY_LIMITS,
    CheckoutRepositoryError,
    findCheckoutCoupon,
    lockCheckoutCoupon,
    calculateCheckoutCouponDiscount,
    validateCheckoutCoupon,
    createOrderFromCheckout,
} from '../checkout/checkout.repository.js';

/* =========================================================
   SUE — COUPONS REPOSITORY

   File:
   src/modules/coupons/coupons.repository.js

   Responsibilities:
   - Coupon code normalization
   - Database-backed coupon lookup
   - Coupon availability assessment
   - Validity period assessment
   - Minimum purchase requirements
   - Percentage discount calculation
   - Fixed discount calculation
   - Discount limits
   - Global usage limits
   - Authoritative cart eligibility
   - Transactional coupon locking
   - Checkout redemption integration
   - Cancellation integration guards
   - Coupon reversal integration guards

   Architecture:
   Checkout remains the sole owner of final
   coupon redemption during order creation.

   This repository must never independently
   increment or decrement coupons.used_count.

   No unsupported database columns or tables
   are assumed.
========================================================= */

/* =========================================================
   REPOSITORY CONSTANTS
========================================================= */

export const COUPON_REPOSITORY_LIMITS =
    Object.freeze({
        MIN_CODE_LENGTH: 2,

        DATABASE_MAX_CODE_LENGTH: 50,

        MAX_CODE_LENGTH:
            Math.min(
                couponsConfig.codeMaxLength,
                50,
            ),

        MAX_DESCRIPTION_LENGTH: 500,

        MAX_UNSIGNED_BIGINT:
            '18446744073709551615',

        MAX_UNSIGNED_INT:
            4294967295,

        MAX_MONEY_MINOR_UNITS:
            999999999999,

        MIN_PERCENTAGE_BASIS_POINTS: 1,

        MAX_PERCENTAGE_BASIS_POINTS: 10000,

        DEFAULT_CURRENCY:
            CHECKOUT_REPOSITORY_LIMITS
                .DEFAULT_CURRENCY,
    });

/* =========================================================
   DISCOUNT TYPES
========================================================= */

export const COUPON_DISCOUNT_TYPES =
    Object.freeze({
        PERCENTAGE:
            'percentage',

        FIXED:
            'fixed',
    });

export const COUPON_DISCOUNT_TYPE_VALUES =
    Object.freeze(
        Object.values(
            COUPON_DISCOUNT_TYPES,
        ),
    );

/* =========================================================
   COUPON AVAILABILITY STATUSES

   These are derived application statuses.

   They are not additional database columns.
========================================================= */

export const COUPON_AVAILABILITY_STATUSES =
    Object.freeze({
        AVAILABLE:
            'available',

        DISABLED:
            'disabled',

        NOT_FOUND:
            'not_found',

        INACTIVE:
            'inactive',

        NOT_STARTED:
            'not_started',

        EXPIRED:
            'expired',

        USAGE_LIMIT_REACHED:
            'usage_limit_reached',

        MINIMUM_NOT_MET:
            'minimum_not_met',

        CURRENCY_MISMATCH:
            'currency_mismatch',

        UNAVAILABLE:
            'unavailable',
    });

/* =========================================================
   ERROR CODES
========================================================= */

export const COUPON_REPOSITORY_ERROR_CODES =
    Object.freeze({
        COUPONS_DISABLED:
            'COUPONS_DISABLED',

        INVALID_COUPON_CODE:
            'INVALID_COUPON_CODE',

        INVALID_COUPON_ID:
            'INVALID_COUPON_ID',

        INVALID_COUPON_DATA:
            'INVALID_COUPON_DATA',

        INVALID_COUPON_AMOUNT:
            'INVALID_COUPON_AMOUNT',

        INVALID_COUPON_DISCOUNT:
            'INVALID_COUPON_DISCOUNT',

        INVALID_COUPON_CURRENCY:
            'INVALID_COUPON_CURRENCY',

        INVALID_COUPON_DATE:
            'INVALID_COUPON_DATE',

        INVALID_COUPON_USAGE:
            'INVALID_COUPON_USAGE',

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

        COUPON_TRANSACTION_REQUIRED:
            'COUPON_TRANSACTION_REQUIRED',

        COUPON_CART_CONTEXT_REQUIRED:
            'COUPON_CART_CONTEXT_REQUIRED',

        COUPON_REDEMPTION_UNAVAILABLE:
            'COUPON_REDEMPTION_UNAVAILABLE',

        COUPON_DIRECT_REDEMPTION_UNSUPPORTED:
            'COUPON_DIRECT_REDEMPTION_UNSUPPORTED',

        COUPON_REVERSAL_UNAVAILABLE:
            'COUPON_REVERSAL_UNAVAILABLE',

        COUPON_MAXIMUM_DISCOUNT_UNSUPPORTED:
            'COUPON_MAXIMUM_DISCOUNT_UNSUPPORTED',

        COUPON_CUSTOMER_RESTRICTIONS_UNSUPPORTED:
            'COUPON_CUSTOMER_RESTRICTIONS_UNSUPPORTED',

        COUPON_INTEGRATION_UNAVAILABLE:
            'COUPON_INTEGRATION_UNAVAILABLE',
    });

/* =========================================================
   INTEGRATION CAPABILITIES

   Capabilities describe the existing
   architecture and database schema.

   They do not establish production readiness.
========================================================= */

export const COUPON_INTEGRATION_CAPABILITIES =
    Object.freeze({
        databaseBackedCoupons:
            true,

        uniqueCouponCodes:
            true,

        percentageDiscounts:
            true,

        fixedDiscounts:
            true,

        minimumPurchaseRequirements:
            true,

        activationStatus:
            true,

        scheduledValidity:
            true,

        expiration:
            true,

        globalUsageLimits:
            true,

        subtotalDiscountCap:
            true,

        configurableMaximumDiscount:
            false,

        couponSpecificCurrency:
            false,

        perCustomerUsageLimits:
            false,

        customerSpecificCoupons:
            false,

        productSpecificCoupons:
            false,

        categorySpecificCoupons:
            false,

        couponStacking:
            false,

        redemptionLedger:
            false,

        persistentRedemptionIdempotency:
            false,

        checkoutCouponRowLocking:
            true,

        checkoutAtomicUsageIncrement:
            true,

        checkoutRedemptionDelegation:
            true,

        independentRedemption:
            false,

        automaticCouponReversal:
            false,

        paymentSettlementIntegration:
            false,

        cancellationReversalIntegration:
            false,

        finalOrderCreationReady:
            false,
    });

/* =========================================================
   REPOSITORY ERROR CLASS
========================================================= */

export class CouponRepositoryError
    extends ApiError {
    constructor(
        message,

        code =
        COUPON_REPOSITORY_ERROR_CODES
            .INVALID_COUPON_DATA,

        statusCode = 422,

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
            'CouponRepositoryError';
    }
}

/* =========================================================
   ERROR FACTORY
========================================================= */

function createCouponError(
    message,

    code,

    statusCode = 422,

    details = null,
) {
    return new CouponRepositoryError(
        message,

        code,

        statusCode,

        details,
    );
}

/* =========================================================
   OBJECT VALIDATION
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

    field = 'coupon',
) {
    if (!isObject(value)) {
        throw createCouponError(
            `A valid ${field} object is required.`,

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_DATA,

            422,
        );
    }

    return value;
}

/* =========================================================
   FEATURE GUARD
========================================================= */

export function assertCouponsEnabled() {
    if (
        couponsConfig.enabled !== true
    ) {
        throw createCouponError(
            'Discount coupons are currently unavailable.',

            COUPON_REPOSITORY_ERROR_CODES
                .COUPONS_DISABLED,

            503,
        );
    }

    return true;
}

/* =========================================================
   COUPON CODE NORMALIZATION

   Matches the frontend coupon format.

   - Trim surrounding whitespace
   - Convert to uppercase
   - Permit letters, digits, underscores
     and hyphens
   - Respect database and configured limits
========================================================= */

export function normalizeCouponCode(
    value,
) {
    if (
        typeof value !== 'string'
    ) {
        throw createCouponError(
            'A coupon code is required.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_CODE,

            422,
        );
    }

    const code =
        value.trim().toUpperCase();

    if (
        code.length <
        COUPON_REPOSITORY_LIMITS
            .MIN_CODE_LENGTH

        || code.length >
        COUPON_REPOSITORY_LIMITS
            .MAX_CODE_LENGTH

        || !/^[A-Z0-9_-]+$/.test(code)
    ) {
        throw createCouponError(
            'Please enter a valid coupon code.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_CODE,

            422,
        );
    }

    return code;
}

/* =========================================================
   OPTIONAL COUPON CODE
========================================================= */

export function normalizeOptionalCouponCode(
    value,
) {
    if (
        value === undefined

        || value === null

        || (
            typeof value === 'string'
            && value.trim() === ''
        )
    ) {
        return null;
    }

    return normalizeCouponCode(
        value,
    );
}

/* =========================================================
   COUPON IDENTIFIER NORMALIZATION

   BIGINT identifiers remain strings to
   prevent JavaScript precision loss.
========================================================= */

export function normalizeCouponId(
    value,
) {
    let normalized;

    if (
        typeof value === 'bigint'
    ) {
        normalized =
            value.toString();
    } else if (
        typeof value === 'number'

        && Number.isSafeInteger(value)
    ) {
        normalized =
            String(value);
    } else if (
        typeof value === 'string'
    ) {
        normalized =
            value.trim();
    } else {
        throw createCouponError(
            'The coupon identifier is invalid.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_ID,

            422,
        );
    }

    if (
        !/^[1-9][0-9]{0,19}$/
            .test(normalized)

        || BigInt(normalized) >
        BigInt(
            COUPON_REPOSITORY_LIMITS
                .MAX_UNSIGNED_BIGINT,
        )
    ) {
        throw createCouponError(
            'The coupon identifier is invalid.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_ID,

            422,
        );
    }

    return normalized;
}

/* =========================================================
   CURRENCY NORMALIZATION
========================================================= */

export function normalizeCouponCurrency(
    value,
) {
    if (
        typeof value !== 'string'
    ) {
        throw createCouponError(
            'A valid currency is required.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_CURRENCY,

            422,
        );
    }

    const currency =
        value.trim().toUpperCase();

    if (
        !/^[A-Z]{3}$/.test(currency)
    ) {
        throw createCouponError(
            'The coupon currency is invalid.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_CURRENCY,

            422,
        );
    }

    return currency;
}

/* =========================================================
   MINOR UNIT VALIDATION

   All monetary calculations use integer
   minor units.

   Example:
   KES 1500.50 = 150050 minor units.
========================================================= */

export function assertCouponMinorUnits(
    value,
) {
    if (
        !Number.isSafeInteger(value)

        || value < 0

        || value >
        COUPON_REPOSITORY_LIMITS
            .MAX_MONEY_MINOR_UNITS
    ) {
        throw createCouponError(
            'The coupon monetary amount is invalid.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_AMOUNT,

            422,
        );
    }

    return value;
}

/* =========================================================
   DECIMAL MONEY TO MINOR UNITS

   Avoid floating-point multiplication
   when parsing database DECIMAL values.
========================================================= */

export function couponMoneyToMinorUnits(
    value,
) {
    if (
        typeof value !== 'string'

        && typeof value !== 'number'
    ) {
        throw createCouponError(
            'A valid monetary amount is required.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_AMOUNT,

            422,
        );
    }

    if (
        typeof value === 'number'

        && !Number.isFinite(value)
    ) {
        throw createCouponError(
            'The monetary amount is invalid.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_AMOUNT,

            422,
        );
    }

    const decimal =
        String(value).trim();

    if (
        !/^[0-9]{1,10}(?:\.[0-9]{1,2})?$/
            .test(decimal)
    ) {
        throw createCouponError(
            'The monetary amount must contain no more than two decimal places.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_AMOUNT,

            422,
        );
    }

    const [
        whole,

        fraction = '',
    ] = decimal.split('.');

    const minorUnits =
        BigInt(whole) * 100n

        + BigInt(
            fraction.padEnd(2, '0'),
        );

    if (
        minorUnits >
        BigInt(
            COUPON_REPOSITORY_LIMITS
                .MAX_MONEY_MINOR_UNITS,
        )
    ) {
        throw createCouponError(
            'The monetary amount exceeds the supported limit.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_AMOUNT,

            422,
        );
    }

    return assertCouponMinorUnits(
        Number(minorUnits),
    );
}

/* =========================================================
   MINOR UNITS TO DECIMAL MONEY
========================================================= */

export function couponMinorUnitsToMoney(
    value,
) {
    const minorUnits =
        assertCouponMinorUnits(
            value,
        );

    const whole =
        Math.floor(
            minorUnits / 100,
        );

    const fraction =
        String(
            minorUnits % 100,
        ).padStart(2, '0');

    return `${whole}.${fraction}`;
}

/* =========================================================
   DISCOUNT TYPE VALIDATION
========================================================= */

export function normalizeCouponDiscountType(
    value,
) {
    if (
        !COUPON_DISCOUNT_TYPE_VALUES
            .includes(value)
    ) {
        throw createCouponError(
            'The configured coupon discount type is unsupported.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_DISCOUNT,

            500,
        );
    }

    return value;
}

/* =========================================================
   USAGE COUNT VALIDATION
========================================================= */

function normalizeUsageInteger(
    value,

    field,
) {
    if (
        typeof value !== 'number'

        && typeof value !== 'string'
    ) {
        throw createCouponError(
            `The coupon ${field} is invalid.`,

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_USAGE,

            500,
        );
    }

    if (
        typeof value === 'string'

        && !/^[0-9]{1,10}$/
            .test(value)
    ) {
        throw createCouponError(
            `The coupon ${field} is invalid.`,

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_USAGE,

            500,
        );
    }

    const normalized =
        Number(value);

    if (
        !Number.isSafeInteger(normalized)

        || normalized < 0

        || normalized >
        COUPON_REPOSITORY_LIMITS
            .MAX_UNSIGNED_INT
    ) {
        throw createCouponError(
            `The coupon ${field} is invalid.`,

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_USAGE,

            500,
        );
    }

    return normalized;
}

/* =========================================================
   DATE NORMALIZATION

   Checkout already serializes database
   timestamps into public date values.

   Database UTC availability remains the
   authority for actual coupon eligibility.
========================================================= */

function normalizeCouponDate(
    value,

    field,
) {
    if (
        value === undefined

        || value === null
    ) {
        return null;
    }

    if (
        typeof value !== 'string'

        && !(value instanceof Date)
    ) {
        throw createCouponError(
            `The coupon ${field} is invalid.`,

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_DATE,

            500,
        );
    }

    let input = value;

    if (
        typeof input === 'string'

        && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/
            .test(input)
    ) {
        input =
            input.replace(' ', 'T')
            + 'Z';
    }

    const date =
        new Date(input);

    if (
        !Number.isFinite(
            date.getTime(),
        )
    ) {
        throw createCouponError(
            `The coupon ${field} is invalid.`,

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_DATE,

            500,
        );
    }

    return date.toISOString();
}

/* =========================================================
   CHECKOUT COUPON RECORD NORMALIZATION

   Consumes the existing Checkout coupon
   mapper rather than duplicating SQL.

   No new database columns are assumed.
========================================================= */

export function normalizeCouponRecord(
    coupon,
) {
    if (
        coupon === null

        || coupon === undefined
    ) {
        return null;
    }

    requireObject(
        coupon,
        'coupon record',
    );

    const id =
        normalizeCouponId(
            coupon.id,
        );

    const code =
        normalizeCouponCode(
            coupon.code,
        );

    const discountType =
        normalizeCouponDiscountType(
            coupon.discountType,
        );

    const discountValueMinorUnits =
        couponMoneyToMinorUnits(
            coupon.discountValueDecimal
            ?? coupon.discountValue,
        );

    if (
        discountValueMinorUnits <= 0
    ) {
        throw createCouponError(
            'The configured coupon discount must be greater than zero.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_DISCOUNT,

            500,
        );
    }

    if (
        discountType ===
        COUPON_DISCOUNT_TYPES
            .PERCENTAGE

        && discountValueMinorUnits >
        COUPON_REPOSITORY_LIMITS
            .MAX_PERCENTAGE_BASIS_POINTS
    ) {
        throw createCouponError(
            'A percentage discount cannot exceed 100 percent.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_DISCOUNT,

            500,
        );
    }

    const minimumOrderMinorUnits =
        couponMoneyToMinorUnits(
            coupon.minimumOrderAmount,
        );

    if (
        coupon.minimumOrderMinorUnits
        !== undefined

        && coupon.minimumOrderMinorUnits
        !== minimumOrderMinorUnits
    ) {
        throw createCouponError(
            'The coupon minimum order amount is inconsistent.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_DATA,

            500,
        );
    }

    const usageLimit =
        coupon.usageLimit === null

            || coupon.usageLimit === undefined

            ? null

            : normalizeUsageInteger(
                coupon.usageLimit,

                'usage limit',
            );

    const usedCount =
        normalizeUsageInteger(
            coupon.usedCount,

            'used count',
        );

    const startsAt =
        normalizeCouponDate(
            coupon.startsAt,

            'start date',
        );

    const expiresAt =
        normalizeCouponDate(
            coupon.expiresAt,

            'expiration date',
        );

    if (
        startsAt !== null

        && expiresAt !== null

        && Date.parse(expiresAt)
        <= Date.parse(startsAt)
    ) {
        throw createCouponError(
            'The coupon validity period is inconsistent.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_DATE,

            500,
        );
    }

    const remainingUses =
        usageLimit === null

            ? null

            : Math.max(
                usageLimit - usedCount,

                0,
            );

    return {
        id,

        code,

        description:
            coupon.description ?? null,

        discountType,

        discountValue:
            Number(
                couponMinorUnitsToMoney(
                    discountValueMinorUnits,
                ),
            ),

        discountValueDecimal:
            couponMinorUnitsToMoney(
                discountValueMinorUnits,
            ),

        discountValueMinorUnits,

        percentageBasisPoints:
            discountType ===
                COUPON_DISCOUNT_TYPES
                    .PERCENTAGE

                ? discountValueMinorUnits

                : null,

        fixedDiscountMinorUnits:
            discountType ===
                COUPON_DISCOUNT_TYPES
                    .FIXED

                ? discountValueMinorUnits

                : null,

        minimumOrderAmount:
            Number(
                couponMinorUnitsToMoney(
                    minimumOrderMinorUnits,
                ),
            ),

        minimumOrderMinorUnits,

        /*
         * No configurable maximum discount
         * exists in the current schema.
         */

        maximumDiscountAmount:
            null,

        maximumDiscountSupported:
            false,

        discountCappedAtSubtotal:
            true,

        usageLimit,

        usedCount,

        remainingUses,

        unlimitedUsage:
            usageLimit === null,

        isActive:
            coupon.isActive === true,

        isCurrentlyAvailable:
            coupon.isCurrentlyAvailable
            === true,

        startsAt,

        expiresAt,

        createdAt:
            normalizeCouponDate(
                coupon.createdAt,

                'creation date',
            ),

        updatedAt:
            normalizeCouponDate(
                coupon.updatedAt,

                'update date',
            ),

        currency:
            discountType ===
                COUPON_DISCOUNT_TYPES
                    .FIXED

                ? COUPON_REPOSITORY_LIMITS
                    .DEFAULT_CURRENCY

                : null,

        currencyStoredOnCoupon:
            false,
    };
}

/* =========================================================
   CHECKOUT ERROR TRANSLATION

   Preserve known coupon rejection codes.

   Unrelated Checkout, database and
   infrastructure errors are not swallowed.
========================================================= */

function translateCheckoutCouponError(
    error,
) {
    if (
        !(error instanceof
            CheckoutRepositoryError)
    ) {
        return error;
    }

    const supportedCodes =
        new Set([
            'COUPONS_DISABLED',

            'COUPON_UNAVAILABLE',

            'COUPON_MINIMUM_NOT_MET',

            'COUPON_USAGE_LIMIT_REACHED',

            'COUPON_CURRENCY_MISMATCH',

            'INVALID_COUPON_DISCOUNT',
        ]);

    if (
        !supportedCodes.has(
            error.code,
        )
    ) {
        return error;
    }

    const statusCode =
        Number.isInteger(
            error.statusCode,
        )

            ? error.statusCode

            : 500;

    return createCouponError(
        error.message,

        error.code,

        statusCode,

        error.details ?? null,
    );
}

/* =========================================================
   COUPON LOOKUP

   Read-only operation.

   Uses the existing Checkout database
   query and coupon mapper.
========================================================= */

export async function findCouponByCode(
    value,
) {
    assertCouponsEnabled();

    const code =
        normalizeCouponCode(
            value,
        );

    try {
        const coupon =
            await findCheckoutCoupon(
                code,
            );

        return normalizeCouponRecord(
            coupon,
        );
    } catch (error) {
        throw translateCheckoutCouponError(
            error,
        );
    }
}

/* =========================================================
   REQUIRED COUPON LOOKUP
========================================================= */

export async function requireCouponByCode(
    value,
) {
    const coupon =
        await findCouponByCode(
            value,
        );

    if (!coupon) {
        throw createCouponError(
            'The selected coupon is unavailable.',

            COUPON_REPOSITORY_ERROR_CODES
                .COUPON_UNAVAILABLE,

            404,
        );
    }

    return coupon;
}

/* =========================================================
   TRANSACTION VALIDATION

   Uses the existing database transaction
   interface.

   Structural validation alone does not
   prove that an active database transaction
   exists. Only trusted internal callers
   may supply this object.
========================================================= */

export function requireCouponTransaction(
    transaction,
) {
    if (
        !isObject(transaction)

        || typeof transaction.queryOne
        !== 'function'

        || typeof transaction.execute
        !== 'function'
    ) {
        throw createCouponError(
            'An active database transaction is required.',

            COUPON_REPOSITORY_ERROR_CODES
                .COUPON_TRANSACTION_REQUIRED,

            500,
        );
    }

    return transaction;
}

/* =========================================================
   TRANSACTIONAL COUPON LOOKUP

   Delegates to Checkout's SELECT FOR UPDATE.

   Does not increment coupon usage.

   Must be called inside an existing
   database transaction.
========================================================= */

export async function lockCouponByCode(
    transaction,

    value,
) {
    assertCouponsEnabled();

    requireCouponTransaction(
        transaction,
    );

    const code =
        normalizeCouponCode(
            value,
        );

    try {
        const coupon =
            await lockCheckoutCoupon(
                transaction,

                code,
            );

        return normalizeCouponRecord(
            coupon,
        );
    } catch (error) {
        throw translateCheckoutCouponError(
            error,
        );
    }
}

/* =========================================================
   REQUIRED TRANSACTIONAL LOOKUP
========================================================= */

export async function requireLockedCoupon(
    transaction,

    value,
) {
    const coupon =
        await lockCouponByCode(
            transaction,

            value,
        );

    if (!coupon) {
        throw createCouponError(
            'The selected coupon is unavailable.',

            COUPON_REPOSITORY_ERROR_CODES
                .COUPON_UNAVAILABLE,

            404,
        );
    }

    return coupon;
}

/* =========================================================
   USAGE LIMIT ASSESSMENT

   Derived information only.

   An availability preview does not
   reserve a remaining coupon use.
========================================================= */

export function evaluateCouponUsage(
    coupon,
) {
    requireObject(
        coupon,
        'coupon',
    );

    const usageLimit =
        coupon.usageLimit === null

            ? null

            : normalizeUsageInteger(
                coupon.usageLimit,

                'usage limit',
            );

    const usedCount =
        normalizeUsageInteger(
            coupon.usedCount,

            'used count',
        );

    const unlimited =
        usageLimit === null;

    const remainingUses =
        unlimited

            ? null

            : Math.max(
                usageLimit - usedCount,

                0,
            );

    const counterExhausted =
        usedCount >=
        COUPON_REPOSITORY_LIMITS
            .MAX_UNSIGNED_INT;

    const limitReached =
        !unlimited

        && remainingUses === 0;

    return {
        usageLimit,

        usedCount,

        remainingUses,

        unlimited,

        limitReached,

        counterExhausted,

        usageAvailable:
            !limitReached
            && !counterExhausted,

        usageReserved:
            false,

        perCustomerUsageSupported:
            false,
    };
}

/* =========================================================
   VALIDITY PERIOD ASSESSMENT

   Start time is inclusive.

   Expiration time is exclusive.

   Application-clock results are
   informational. Checkout's database
   UTC availability check is authoritative.
========================================================= */

export function evaluateCouponValidityPeriod(
    coupon,

    {
        now = new Date(),
    } = {},
) {
    requireObject(
        coupon,
        'coupon',
    );

    if (
        !(now instanceof Date)

        || !Number.isFinite(
            now.getTime(),
        )
    ) {
        throw createCouponError(
            'The coupon assessment date is invalid.',

            COUPON_REPOSITORY_ERROR_CODES
                .INVALID_COUPON_DATE,

            422,
        );
    }

    const startsAt =
        normalizeCouponDate(
            coupon.startsAt,

            'start date',
        );

    const expiresAt =
        normalizeCouponDate(
            coupon.expiresAt,

            'expiration date',
        );

    const timestamp =
        now.getTime();

    const hasStarted =
        startsAt === null

        || Date.parse(startsAt)
        <= timestamp;

    const hasExpired =
        expiresAt !== null

        && Date.parse(expiresAt)
        <= timestamp;

    return {
        startsAt,

        expiresAt,

        hasStarted,

        hasExpired,

        withinValidityPeriod:
            hasStarted
            && !hasExpired,

        assessedAt:
            now.toISOString(),

        informational:
            true,

        databaseClockAuthoritative:
            true,
    };
}

/* =========================================================
   AVAILABILITY RESULT FACTORY
========================================================= */

function createAvailabilityResult({
    available,

    status,

    code = null,

    message,

    usage = null,

    validity = null,
}) {
    return {
        available,

        status,

        code,

        message,

        usage,

        validity,

        isPreview:
            true,

        redeemed:
            false,

        usageReserved:
            false,
    };
}

/* =========================================================
   COUPON AVAILABILITY ASSESSMENT
========================================================= */

export function evaluateCouponAvailability(
    coupon,

    options = {},
) {
    const statuses =
        COUPON_AVAILABILITY_STATUSES;

    const errors =
        COUPON_REPOSITORY_ERROR_CODES;

    if (
        couponsConfig.enabled !== true
    ) {
        return createAvailabilityResult({
            available:
                false,

            status:
                statuses.DISABLED,

            code:
                errors.COUPONS_DISABLED,

            message:
                'Discount coupons are currently unavailable.',
        });
    }

    if (!coupon) {
        return createAvailabilityResult({
            available:
                false,

            status:
                statuses.NOT_FOUND,

            code:
                errors.COUPON_UNAVAILABLE,

            message:
                'The selected coupon is unavailable.',
        });
    }

    const usage =
        evaluateCouponUsage(
            coupon,
        );

    const validity =
        evaluateCouponValidityPeriod(
            coupon,

            options,
        );

    if (
        coupon.isActive !== true
    ) {
        return createAvailabilityResult({
            available:
                false,

            status:
                statuses.INACTIVE,

            code:
                errors.COUPON_INACTIVE,

            message:
                'The selected coupon is inactive.',

            usage,

            validity,
        });
    }

    if (
        !usage.usageAvailable
    ) {
        return createAvailabilityResult({
            available:
                false,

            status:
                statuses.USAGE_LIMIT_REACHED,

            code:
                errors.COUPON_USAGE_LIMIT_REACHED,

            message:
                'The selected coupon has reached its usage limit.',

            usage,

            validity,
        });
    }

    /*
     * The existing database-derived
     * availability value is authoritative.
     *
     * Local validity calculations explain
     * unavailable records but cannot
     * override database rejection.
     */

    if (
        coupon.isCurrentlyAvailable
        !== true
    ) {
        if (
            !validity.hasStarted
        ) {
            return createAvailabilityResult({
                available:
                    false,

                status:
                    statuses.NOT_STARTED,

                code:
                    errors.COUPON_NOT_STARTED,

                message:
                    'The selected coupon is not yet available.',

                usage,

                validity,
            });
        }

        if (
            validity.hasExpired
        ) {
            return createAvailabilityResult({
                available:
                    false,

                status:
                    statuses.EXPIRED,

                code:
                    errors.COUPON_EXPIRED,

                message:
                    'The selected coupon has expired.',

                usage,

                validity,
            });
        }

        return createAvailabilityResult({
            available:
                false,

            status:
                statuses.UNAVAILABLE,

            code:
                errors.COUPON_UNAVAILABLE,

            message:
                'The selected coupon is unavailable.',

            usage,

            validity,
        });
    }

    return createAvailabilityResult({
        available:
            true,

        status:
            statuses.AVAILABLE,

        message:
            'The coupon is currently available.',

        usage,

        validity,
    });
}

/* =========================================================
   MINIMUM PURCHASE ASSESSMENT

   Minimum purchase requirements apply
   to the merchandise subtotal.

   Delivery charges are not included.
========================================================= */

export function evaluateCouponMinimumPurchase({
    coupon,

    subtotalMinorUnits,
}) {
    requireObject(
        coupon,
        'coupon',
    );

    const subtotal =
        assertCouponMinorUnits(
            subtotalMinorUnits,
        );

    const minimum =
        assertCouponMinorUnits(
            coupon.minimumOrderMinorUnits,
        );

    const additionalAmountRequired =
        Math.max(
            minimum - subtotal,

            0,
        );

    return {
        eligible:
            subtotal >= minimum,

        subtotal:
            couponMinorUnitsToMoney(
                subtotal,
            ),

        subtotalMinorUnits:
            subtotal,

        minimumOrderAmount:
            couponMinorUnitsToMoney(
                minimum,
            ),

        minimumOrderMinorUnits:
            minimum,

        additionalAmountRequired:
            couponMinorUnitsToMoney(
                additionalAmountRequired,
            ),

        additionalAmountRequiredMinorUnits:
            additionalAmountRequired,

        deliveryIncluded:
            false,
    };
}

/* =========================================================
   CURRENCY COMPATIBILITY

   The coupons table has no currency
   column.

   Fixed discounts use the existing
   Checkout default currency.

   Percentage discounts remain relative
   to the qualifying merchandise subtotal.
========================================================= */

export function evaluateCouponCurrency({
    coupon,

    currency,
}) {
    requireObject(
        coupon,
        'coupon',
    );

    const normalizedCurrency =
        normalizeCouponCurrency(
            currency,
        );

    const discountType =
        normalizeCouponDiscountType(
            coupon.discountType,
        );

    const fixedDiscount =
        discountType ===
        COUPON_DISCOUNT_TYPES.FIXED;

    const supportedCurrency =
        fixedDiscount

            ? COUPON_REPOSITORY_LIMITS
                .DEFAULT_CURRENCY

            : null;

    return {
        currency:
            normalizedCurrency,

        supportedCurrency,

        compatible:
            !fixedDiscount

            || normalizedCurrency
            === supportedCurrency,

        couponSpecificCurrencySupported:
            false,
    };
}

/* =========================================================
   COMPLETE COUPON ELIGIBILITY ASSESSMENT

   This is a calculation helper.

   The subtotal must originate from a
   trusted database-backed cart or
   Checkout calculation.

   Passing a client-supplied subtotal
   does not establish authoritative pricing.
========================================================= */

export function evaluateCouponEligibility({
    coupon,

    subtotalMinorUnits,

    currency,
}) {
    const subtotal =
        assertCouponMinorUnits(
            subtotalMinorUnits,
        );

    const normalizedCurrency =
        normalizeCouponCurrency(
            currency,
        );

    const availability =
        evaluateCouponAvailability(
            coupon,
        );

    const base = {
        couponId:
            coupon?.id ?? null,

        code:
            coupon?.code ?? null,

        currency:
            normalizedCurrency,

        subtotal:
            couponMinorUnitsToMoney(
                subtotal,
            ),

        subtotalMinorUnits:
            subtotal,

        availability,

        isPreview:
            true,

        authoritativePricingVerified:
            false,

        redeemed:
            false,

        usageReserved:
            false,
    };

    if (
        !availability.available
    ) {
        return {
            ...base,

            eligible:
                false,

            valid:
                false,

            reason:
                availability.code,

            message:
                availability.message,

            minimumPurchase:
                null,

            currencyAssessment:
                null,
        };
    }

    const minimumPurchase =
        evaluateCouponMinimumPurchase({
            coupon,

            subtotalMinorUnits:
                subtotal,
        });

    const currencyAssessment =
        evaluateCouponCurrency({
            coupon,

            currency:
                normalizedCurrency,
        });

    if (
        !minimumPurchase.eligible
    ) {
        return {
            ...base,

            eligible:
                false,

            valid:
                false,

            reason:
                COUPON_REPOSITORY_ERROR_CODES
                    .COUPON_MINIMUM_NOT_MET,

            message:
                'The minimum coupon order amount has not been met.',

            minimumPurchase,

            currencyAssessment,
        };
    }

    if (
        !currencyAssessment.compatible
    ) {
        return {
            ...base,

            eligible:
                false,

            valid:
                false,

            reason:
                COUPON_REPOSITORY_ERROR_CODES
                    .COUPON_CURRENCY_MISMATCH,

            message:
                'The coupon does not support this currency.',

            minimumPurchase,

            currencyAssessment,
        };
    }

    return {
        ...base,

        eligible:
            true,

        valid:
            true,

        reason:
            null,

        message:
            'The coupon is eligible for the supplied subtotal.',

        minimumPurchase,

        currencyAssessment,
    };
}

/* =========================================================
   REQUIRED COUPON ELIGIBILITY
========================================================= */

export function assertCouponEligibility(
    input,
) {
    const eligibility =
        evaluateCouponEligibility(
            input,
        );

    if (
        !eligibility.eligible
    ) {
        let statusCode = 409;

        if (
            eligibility.reason ===
            COUPON_REPOSITORY_ERROR_CODES
                .COUPONS_DISABLED
        ) {
            statusCode = 503;
        }

        if (
            eligibility.reason ===
            COUPON_REPOSITORY_ERROR_CODES
                .COUPON_MINIMUM_NOT_MET
        ) {
            statusCode = 422;
        }

        throw createCouponError(
            eligibility.message,

            eligibility.reason,

            statusCode,
        );
    }

    return eligibility;
}

/* =========================================================
   MAXIMUM DISCOUNT ASSESSMENT

   Supported:
   - Discount cannot exceed subtotal.

   Unsupported:
   - A configurable coupon-specific
     maximum discount amount.

   No unsupported database field is read.
========================================================= */

export function evaluateCouponDiscountLimit({
    subtotalMinorUnits,

    discountMinorUnits,
}) {
    const subtotal =
        assertCouponMinorUnits(
            subtotalMinorUnits,
        );

    const discount =
        assertCouponMinorUnits(
            discountMinorUnits,
        );

    const effectiveDiscount =
        Math.min(
            subtotal,

            discount,
        );

    return {
        requestedDiscountMinorUnits:
            discount,

        effectiveDiscountMinorUnits:
            effectiveDiscount,

        maximumEffectiveDiscountMinorUnits:
            subtotal,

        capped:
            discount > subtotal,

        configurableMaximumDiscount:
            null,

        configurableMaximumDiscountSupported:
            false,

        subtotalCapSupported:
            true,
    };
}

/* =========================================================
   CONFIGURABLE MAXIMUM DISCOUNT GUARD
========================================================= */

export function assertConfigurableMaximumDiscountSupported() {
    throw createCouponError(
        'Configurable maximum coupon discounts require an additional database migration.',

        COUPON_REPOSITORY_ERROR_CODES
            .COUPON_MAXIMUM_DISCOUNT_UNSUPPORTED,

        503,
    );
}

/* =========================================================
   CUSTOMER-SPECIFIC RESTRICTIONS GUARD
========================================================= */

export function assertCustomerCouponRestrictionsSupported() {
    throw createCouponError(
        'Customer-specific coupon restrictions are not supported by the current database schema.',

        COUPON_REPOSITORY_ERROR_CODES
            .COUPON_CUSTOMER_RESTRICTIONS_UNSUPPORTED,

        503,
    );
}

/* =========================================================
   SHARED DISCOUNT CALCULATION

   Delegates percentage rounding and
   fixed discount calculations to Checkout.

   This avoids a second independent
   discount formula.
========================================================= */

export function calculateCouponDiscount({
    coupon,

    subtotalMinorUnits,

    currency,
}) {
    assertCouponsEnabled();

    const subtotal =
        assertCouponMinorUnits(
            subtotalMinorUnits,
        );

    const normalizedCurrency =
        normalizeCouponCurrency(
            currency,
        );

    const eligibility =
        assertCouponEligibility({
            coupon,

            subtotalMinorUnits:
                subtotal,

            currency:
                normalizedCurrency,
        });

    let discountMinorUnits;

    try {
        discountMinorUnits =
            calculateCheckoutCouponDiscount({
                coupon,

                subtotalMinorUnits:
                    subtotal,

                currency:
                    normalizedCurrency,
            });
    } catch (error) {
        throw translateCheckoutCouponError(
            error,
        );
    }

    const discountLimit =
        evaluateCouponDiscountLimit({
            subtotalMinorUnits:
                subtotal,

            discountMinorUnits,
        });

    const effectiveDiscount =
        discountLimit
            .effectiveDiscountMinorUnits;

    const discountedSubtotal =
        subtotal - effectiveDiscount;

    return {
        couponId:
            coupon.id,

        code:
            coupon.code,

        discountType:
            coupon.discountType,

        discountValue:
            coupon.discountValue,

        currency:
            normalizedCurrency,

        subtotal:
            couponMinorUnitsToMoney(
                subtotal,
            ),

        subtotalMinorUnits:
            subtotal,

        discount:
            couponMinorUnitsToMoney(
                effectiveDiscount,
            ),

        discountAmount:
            couponMinorUnitsToMoney(
                effectiveDiscount,
            ),

        discountMinorUnits:
            effectiveDiscount,

        discountedSubtotal:
            couponMinorUnitsToMoney(
                discountedSubtotal,
            ),

        discountedSubtotalMinorUnits:
            discountedSubtotal,

        eligibility,

        discountLimit,

        valid:
            true,

        isPreview:
            true,

        authoritativePricingVerified:
            false,

        redeemed:
            false,

        usageReserved:
            false,
    };
}

/* =========================================================
   NON-AUTHORITATIVE DISCOUNT PREVIEW

   Intended for trusted internal
   calculations and display estimates.

   Never use this result alone to
   persist an order or initiate payment.
========================================================= */

export async function previewCouponDiscount({
    code,

    subtotalMinorUnits,

    currency,
}) {
    assertCouponsEnabled();

    const normalizedCode =
        normalizeCouponCode(
            code,
        );

    const coupon =
        await findCouponByCode(
            normalizedCode,
        );

    const subtotal =
        assertCouponMinorUnits(
            subtotalMinorUnits,
        );

    const normalizedCurrency =
        normalizeCouponCurrency(
            currency,
        );

    const eligibility =
        evaluateCouponEligibility({
            coupon,

            subtotalMinorUnits:
                subtotal,

            currency:
                normalizedCurrency,
        });

    if (
        !eligibility.eligible
    ) {
        return {
            code:
                normalizedCode,

            valid:
                false,

            eligible:
                false,

            currency:
                normalizedCurrency,

            subtotal:
                couponMinorUnitsToMoney(
                    subtotal,
                ),

            discount:
                '0.00',

            discountAmount:
                '0.00',

            discountMinorUnits:
                0,

            discountedSubtotal:
                couponMinorUnitsToMoney(
                    subtotal,
                ),

            reason:
                eligibility.reason,

            message:
                eligibility.message,

            eligibility,

            isPreview:
                true,

            authoritativePricingVerified:
                false,

            redeemed:
                false,

            applied:
                false,

            usageReserved:
                false,

            validatedAt:
                new Date().toISOString(),
        };
    }

    return {
        ...calculateCouponDiscount({
            coupon,

            subtotalMinorUnits:
                subtotal,

            currency:
                normalizedCurrency,
        }),

        eligible:
            true,

        applied:
            false,

        validatedAt:
            new Date().toISOString(),
    };
}

/* =========================================================
   AUTHORITATIVE CART CONTEXT

   Owner must originate from trusted
   customer authentication or verified
   guest cart session context.

   The Checkout repository performs
   actual cart ownership enforcement.
========================================================= */

function normalizeCouponCartContext({
    cartId,

    owner,
}) {
    if (
        cartId === undefined

        || cartId === null
    ) {
        throw createCouponError(
            'A shopping cart is required.',

            COUPON_REPOSITORY_ERROR_CODES
                .COUPON_CART_CONTEXT_REQUIRED,

            422,
        );
    }

    if (
        !isObject(owner)
    ) {
        throw createCouponError(
            'A trusted cart ownership context is required.',

            COUPON_REPOSITORY_ERROR_CODES
                .COUPON_CART_CONTEXT_REQUIRED,

            401,
        );
    }

    return {
        cartId:
            normalizeCouponId(
                cartId,
            ),

        owner,
    };
}

/* =========================================================
   AUTHORITATIVE CART COUPON VALIDATION

   Uses the existing Checkout repository
   to resolve:

   - Cart ownership
   - Stored cart items
   - Database-backed book pricing
   - Current merchandise subtotal
   - Coupon availability
   - Minimum purchase requirements
   - Discount amount

   Does not apply or redeem the coupon.
========================================================= */

export async function validateCouponForCart({
    cartId,

    owner,

    code,
}) {
    assertCouponsEnabled();

    const normalizedCode =
        normalizeCouponCode(
            code,
        );

    const context =
        normalizeCouponCartContext({
            cartId,

            owner,
        });

    try {
        const result =
            await validateCheckoutCoupon({
                cartId:
                    context.cartId,

                owner:
                    context.owner,

                couponCode:
                    normalizedCode,
            });

        if (
            !isObject(result)

            || result.valid !== true

            || !isObject(result.coupon)

            || result.redeemed !== false
        ) {
            throw createCouponError(
                'The Checkout coupon validation result is inconsistent.',

                COUPON_REPOSITORY_ERROR_CODES
                    .COUPON_INTEGRATION_UNAVAILABLE,

                500,
            );
        }

        const coupon =
            normalizeCouponRecord(
                result.coupon,
            );

        const currency =
            normalizeCouponCurrency(
                result.currency,
            );

        const subtotalMinorUnits =
            couponMoneyToMinorUnits(
                result.subtotal,
            );

        const discountMinorUnits =
            couponMoneyToMinorUnits(
                result.discountAmount,
            );

        const discountedSubtotalMinorUnits =
            couponMoneyToMinorUnits(
                result.discountedSubtotal,
            );

        if (
            discountMinorUnits >
            subtotalMinorUnits

            || discountedSubtotalMinorUnits
            !== (
                subtotalMinorUnits
                - discountMinorUnits
            )
        ) {
            throw createCouponError(
                'The Checkout coupon discount totals are inconsistent.',

                COUPON_REPOSITORY_ERROR_CODES
                    .COUPON_INTEGRATION_UNAVAILABLE,

                500,
            );
        }

        return {
            coupon,

            couponId:
                coupon.id,

            code:
                coupon.code,

            cartId:
                context.cartId,

            valid:
                true,

            eligible:
                true,

            currency,

            subtotal:
                couponMinorUnitsToMoney(
                    subtotalMinorUnits,
                ),

            subtotalMinorUnits,

            discount:
                couponMinorUnitsToMoney(
                    discountMinorUnits,
                ),

            discountAmount:
                couponMinorUnitsToMoney(
                    discountMinorUnits,
                ),

            discountMinorUnits,

            discountedSubtotal:
                couponMinorUnitsToMoney(
                    discountedSubtotalMinorUnits,
                ),

            discountedSubtotalMinorUnits,

            message:
                'The coupon is eligible for this shopping cart.',

            authoritativePricingVerified:
                true,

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

            validatedAt:
                result.validatedAt
                ?? new Date().toISOString(),
        };
    } catch (error) {
        throw translateCheckoutCouponError(
            error,
        );
    }
}

/* =========================================================
   EXPECTED COUPON DISCOUNT ASSERTION

   Used to detect a changed discount
   between preview and final preparation.

   Expected values are comparisons only.
   They never determine the actual discount.
========================================================= */

export function assertExpectedCouponDiscount({
    calculation,

    expectedDiscount,

    expectedCurrency,
}) {
    requireObject(
        calculation,
        'coupon calculation',
    );

    const expectedMinorUnits =
        couponMoneyToMinorUnits(
            expectedDiscount,
        );

    const currency =
        normalizeCouponCurrency(
            expectedCurrency,
        );

    if (
        calculation.currency
        !== currency

        || calculation.discountMinorUnits
        !== expectedMinorUnits
    ) {
        throw createCouponError(
            'The coupon discount has changed. Review the updated checkout totals.',

            'COUPON_DISCOUNT_CHANGED',

            409,
        );
    }

    return true;
}

/* =========================================================
   TRANSACTIONAL COUPON PREPARATION

   Acquires the coupon row lock through
   the existing Checkout repository.

   This operation does not redeem the
   coupon or persist an order.

   The caller must already hold the
   appropriate cart and inventory locks
   in the established Checkout lock order.
========================================================= */

export async function prepareLockedCoupon({
    transaction,

    code,

    subtotalMinorUnits,

    currency,
}) {
    assertCouponsEnabled();

    requireCouponTransaction(
        transaction,
    );

    const coupon =
        await requireLockedCoupon(
            transaction,

            code,
        );

    const calculation =
        calculateCouponDiscount({
            coupon,

            subtotalMinorUnits,

            currency,
        });

    return {
        coupon,

        calculation,

        couponId:
            coupon.id,

        code:
            coupon.code,

        lockRequested:
            true,

        transactionScoped:
            true,

        finalPricingVerified:
            false,

        redeemed:
            false,

        usageReserved:
            false,

        preparedAt:
            new Date().toISOString(),
    };
}

/* =========================================================
   REDEMPTION INTEGRATION BLOCKERS

   These blockers must not be removed
   merely because a coupon feature flag
   has been enabled.
========================================================= */

export function getCouponRedemptionBlockers() {
    const blockers = [];

    if (
        couponsConfig.enabled !== true
    ) {
        blockers.push(
            'COUPONS_DISABLED',
        );
    }

    if (
        checkoutConfig.enabled !== true
    ) {
        blockers.push(
            'CHECKOUT_DISABLED',
        );
    }

    if (
        ordersConfig.enabled !== true
    ) {
        blockers.push(
            'ORDERS_DISABLED',
        );
    }

    if (
        ordersConfig.creationEnabled
        !== true
    ) {
        blockers.push(
            'ORDER_CREATION_DISABLED',
        );
    }

    /*
     * The existing Orders and Checkout
     * implementation does not establish
     * these final integration guarantees.
     */

    blockers.push(
        'FINAL_ORDER_CREATION_UNVERIFIED',

        'PERSISTENT_ORDER_IDEMPOTENCY_UNAVAILABLE',

        'INVENTORY_RESERVATION_UNVERIFIED',

        'FINAL_CHECKOUT_PRICING_UNVERIFIED',

        'COUPON_REDEMPTION_LIFECYCLE_UNVERIFIED',
    );

    return blockers;
}

/* =========================================================
   FINAL REDEMPTION READINESS GUARD
========================================================= */

export function assertCouponRedemptionReady() {
    assertCouponsEnabled();

    const blockers =
        getCouponRedemptionBlockers();

    if (
        blockers.length > 0
    ) {
        throw createCouponError(
            'Final coupon redemption is not currently available.',

            COUPON_REPOSITORY_ERROR_CODES
                .COUPON_REDEMPTION_UNAVAILABLE,

            503,

            {
                blockers,
            },
        );
    }

    return true;
}

/* =========================================================
   DIRECT COUPON REDEMPTION GUARD

   Never increment used_count separately
   from order creation.

   A coupon preview, row lock, payment
   attempt or successful sandbox payment
   does not authorize redemption.
========================================================= */

export function redeemCoupon() {
    throw createCouponError(
        'Coupons must be redeemed through the authoritative Checkout order creation transaction.',

        COUPON_REPOSITORY_ERROR_CODES
            .COUPON_DIRECT_REDEMPTION_UNSUPPORTED,

        503,
    );
}

/* =========================================================
   CHECKOUT ORDER REDEMPTION DELEGATION

   Existing Checkout repository signature:

   createOrderFromCheckout({
       cartId,
       owner,
       contact,
       address,
       couponCode,
       deliveryMethodId,
       deliveryMethodCode,
       expectedTotal,
       expectedCurrency,
       customerNotes
   })

   Checkout owns:
   - Transaction creation
   - Cart locking
   - Duplicate order protection
   - Coupon locking
   - Final pricing
   - Order persistence
   - Atomic coupon usage increment
   - Cart conversion
   - Transaction commit or rollback

   Do not wrap this function in a second
   transaction.

   Current integration guards deliberately
   prevent this delegation from executing
   until final order creation is supported.
========================================================= */

export async function redeemCouponThroughCheckout(
    input,
) {
    assertCouponsEnabled();

    requireObject(
        input,
        'checkout redemption',
    );

    const couponCode =
        normalizeCouponCode(
            input.couponCode,
        );

    const context =
        normalizeCouponCartContext({
            cartId:
                input.cartId,

            owner:
                input.owner,
        });

    const expectedCurrency =
        normalizeCouponCurrency(
            input.expectedCurrency,
        );

    const expectedTotal =
        couponMinorUnitsToMoney(
            couponMoneyToMinorUnits(
                input.expectedTotal,
            ),
        );

    /*
     * Fail closed before invoking any
     * order persistence operation.
     */

    assertCouponRedemptionReady();

    /*
     * Retained integration boundary.
     *
     * This branch is currently unreachable
     * because readiness blockers remain.
     */

    return createOrderFromCheckout({
        cartId:
            context.cartId,

        owner:
            context.owner,

        contact:
            input.contact,

        address:
            input.address,

        couponCode,

        deliveryMethodId:
            input.deliveryMethodId,

        deliveryMethodCode:
            input.deliveryMethodCode,

        expectedTotal,

        expectedCurrency,

        customerNotes:
            input.customerNotes ?? null,
    });
}

/* =========================================================
   COUPON REVERSAL ASSESSMENT

   Existing schema contains a global
   used_count but no redemption ledger.

   An order's coupon_id does not prove:
   - Whether its usage was incremented
   - Whether its usage was reversed
   - Whether reversal was already attempted

   Never decrement used_count based only
   on a cancelled or refunded order.
========================================================= */

export function evaluateCouponReversal({
    orderId,

    couponId = null,
}) {
    const normalizedOrderId =
        normalizeCouponId(
            orderId,
        );

    const normalizedCouponId =
        couponId === null

            ? null

            : normalizeCouponId(
                couponId,
            );

    const hasCoupon =
        normalizedCouponId !== null;

    return {
        orderId:
            normalizedOrderId,

        couponId:
            normalizedCouponId,

        hasCoupon,

        reversalAssessmentRequired:
            hasCoupon,

        redemptionVerified:
            false,

        reversalAlreadyPerformed:
            null,

        cancellationVerified:
            false,

        paymentSettlementVerified:
            false,

        persistentReversalIdempotency:
            false,

        canReverse:
            false,

        reversed:
            false,

        blockers:
            hasCoupon

                ? [
                    'COUPON_REDEMPTION_LEDGER_UNAVAILABLE',

                    'COUPON_REVERSAL_IDEMPOTENCY_UNAVAILABLE',

                    'ORDER_CANCELLATION_INTEGRATION_UNVERIFIED',

                    'PAYMENT_SETTLEMENT_INTEGRATION_UNVERIFIED',
                ]

                : [],

        assessedAt:
            new Date().toISOString(),
    };
}

/* =========================================================
   COUPON REVERSAL READINESS GUARD
========================================================= */

export function assertCouponReversalReady() {
    throw createCouponError(
        'Coupon reversal is not supported by the current order lifecycle and redemption schema.',

        COUPON_REPOSITORY_ERROR_CODES
            .COUPON_REVERSAL_UNAVAILABLE,

        503,
    );
}

/* =========================================================
   COUPON REVERSAL

   Intentionally unavailable.

   No database mutation is performed.
========================================================= */

export async function reverseCouponRedemption() {
    assertCouponReversalReady();
}

/* =========================================================
   REPOSITORY CONFIGURATION

   Internal configuration inspection.

   No database queries or mutations.
========================================================= */

export function getCouponRepositoryConfiguration() {
    return {
        enabled:
            couponsConfig.enabled === true,

        codeMinLength:
            COUPON_REPOSITORY_LIMITS
                .MIN_CODE_LENGTH,

        codeMaxLength:
            COUPON_REPOSITORY_LIMITS
                .MAX_CODE_LENGTH,

        databaseCodeMaxLength:
            COUPON_REPOSITORY_LIMITS
                .DATABASE_MAX_CODE_LENGTH,

        currency:
            COUPON_REPOSITORY_LIMITS
                .DEFAULT_CURRENCY,

        discountTypes:
            COUPON_DISCOUNT_TYPE_VALUES,

        lookupEnabled:
            couponsConfig.enabled === true,

        previewEnabled:
            couponsConfig.enabled === true,

        checkoutValidationConfigured:
            couponsConfig.enabled === true

            && checkoutConfig.enabled
            === true,

        configurableMaximumDiscountSupported:
            false,

        customerSpecificCouponsSupported:
            false,

        perCustomerUsageLimitsSupported:
            false,

        redemptionLedgerSupported:
            false,

        persistentRedemptionIdempotencySupported:
            false,

        independentRedemptionSupported:
            false,

        checkoutRedemptionDelegationSupported:
            true,

        finalRedemptionReady:
            false,

        automaticReversalSupported:
            false,

        redemptionBlockers:
            getCouponRedemptionBlockers(),

        capabilities:
            COUPON_INTEGRATION_CAPABILITIES,
    };
}

/* =========================================================
   DEFAULT REPOSITORY EXPORT
========================================================= */

const couponsRepository =
    Object.freeze({
        /*
         * Constants and configuration.
         */

        COUPON_REPOSITORY_LIMITS,

        COUPON_DISCOUNT_TYPES,

        COUPON_DISCOUNT_TYPE_VALUES,

        COUPON_AVAILABILITY_STATUSES,

        COUPON_REPOSITORY_ERROR_CODES,

        COUPON_INTEGRATION_CAPABILITIES,

        getCouponRepositoryConfiguration,

        /*
         * Feature guards.
         */

        assertCouponsEnabled,

        /*
         * Normalization.
         */

        normalizeCouponCode,

        normalizeOptionalCouponCode,

        normalizeCouponId,

        normalizeCouponCurrency,

        normalizeCouponDiscountType,

        normalizeCouponRecord,

        /*
         * Monetary helpers.
         */

        assertCouponMinorUnits,

        couponMoneyToMinorUnits,

        couponMinorUnitsToMoney,

        /*
         * Coupon lookup.
         */

        findCouponByCode,

        requireCouponByCode,

        /*
         * Transactional lookup.
         */

        requireCouponTransaction,

        lockCouponByCode,

        requireLockedCoupon,

        /*
         * Eligibility.
         */

        evaluateCouponUsage,

        evaluateCouponValidityPeriod,

        evaluateCouponAvailability,

        evaluateCouponMinimumPurchase,

        evaluateCouponCurrency,

        evaluateCouponEligibility,

        assertCouponEligibility,

        /*
         * Discount limits.
         */

        evaluateCouponDiscountLimit,

        assertConfigurableMaximumDiscountSupported,

        assertCustomerCouponRestrictionsSupported,

        /*
         * Discount calculation.
         */

        calculateCouponDiscount,

        previewCouponDiscount,

        validateCouponForCart,

        assertExpectedCouponDiscount,

        /*
         * Transactional preparation.
         */

        prepareLockedCoupon,

        /*
         * Redemption.
         */

        getCouponRedemptionBlockers,

        assertCouponRedemptionReady,

        redeemCoupon,

        redeemCouponThroughCheckout,

        /*
         * Reversal.
         */

        evaluateCouponReversal,

        assertCouponReversalReady,

        reverseCouponRedemption,
    });

export default couponsRepository;
