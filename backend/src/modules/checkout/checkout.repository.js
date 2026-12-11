import {
    randomBytes,
} from 'node:crypto';

/*
 * SUE_CHECKOUT_TRANSACTIONAL_INVENTORY_V1
 */

import {
    InventoryServiceError,
    reserveCheckoutInventory,
    assertOrderInventoryReserved,
} from '../inventory/inventory.service.js';

import {
    queryOne,
    queryMany,
    withTransaction,
} from '../../config/database.js';

import {
    cartConfig,
    checkoutConfig,
    couponsConfig,
    shippingConfig,
    ordersConfig,
    paymentsConfig,
} from '../../config/env.js';

import {
    CART_REPOSITORY_LIMITS,
    normalizeCartOwner,
    moneyToMinorUnits,
    minorUnitsToMoney,
    getCartSnapshot,
    getActiveCartSnapshot,
    lockCartForCheckout,
    markCartConverted,
    listActiveDeliveryMethods,
} from '../cart/cart.repository.js';

/* =========================================================
   SUE — CHECKOUT REPOSITORY

   File:
   src/modules/checkout/checkout.repository.js

   Responsibilities:
   - Authoritative checkout pricing
   - Cart ownership enforcement
   - Delivery method retrieval
   - Coupon validation
   - Transactional checkout preparation
   - Order persistence
   - Order item snapshots
   - Coupon redemption
   - Duplicate order protection
   - Cart conversion

   Important:
   No payment provider is called from this repository.
   No client-supplied prices are accepted.
========================================================= */

/* =========================================================
   CONSTANTS
========================================================= */

export const CHECKOUT_REPOSITORY_LIMITS =
    Object.freeze({
        DEFAULT_CURRENCY:
            CART_REPOSITORY_LIMITS.DEFAULT_CURRENCY,

        MAX_UNSIGNED_BIGINT:
            '18446744073709551615',

        MAX_MONEY_MINOR_UNITS:
            999999999999,

        MAX_ITEM_QUANTITY:
            CART_REPOSITORY_LIMITS.MAX_ITEM_QUANTITY,

        MAX_UNIQUE_ITEMS:
            CART_REPOSITORY_LIMITS.MAX_UNIQUE_ITEMS,

        MAX_CUSTOMER_NAME_LENGTH: 255,

        MAX_EMAIL_LENGTH: 254,

        MAX_PHONE_LENGTH: 30,

        MAX_ADDRESS_LENGTH: 500,

        MAX_CITY_LENGTH: 150,

        MAX_COUNTY_LENGTH: 150,

        MAX_DELIVERY_NOTES_LENGTH: 1000,

        MAX_CUSTOMER_NOTES_LENGTH: 5000,

        MAX_COUPON_CODE_LENGTH: 50,

        MAX_DELIVERY_CODE_LENGTH: 50,

        MAX_ORDER_NUMBER_LENGTH: 50,
    });

export const CHECKOUT_ORDER_STATUSES =
    Object.freeze({
        PENDING_PAYMENT: 'pending_payment',

        CONFIRMED: 'confirmed',

        PROCESSING: 'processing',

        SHIPPED: 'shipped',

        DELIVERED: 'delivered',

        CANCELLED: 'cancelled',

        REFUNDED: 'refunded',
    });

export const CHECKOUT_PAYMENT_STATUSES =
    Object.freeze({
        UNPAID: 'unpaid',

        PENDING: 'pending',

        PAID: 'paid',

        FAILED: 'failed',

        REFUNDED: 'refunded',
    });

export const CHECKOUT_REPOSITORY_ERROR_CODES =
    Object.freeze({
        INVALID_IDENTIFIER:
            'INVALID_IDENTIFIER',

        INVALID_AMOUNT:
            'INVALID_AMOUNT',

        INVALID_CURRENCY:
            'INVALID_CURRENCY',

        INVALID_CHECKOUT_DATA:
            'INVALID_CHECKOUT_DATA',

        CHECKOUT_DISABLED:
            'CHECKOUT_DISABLED',

        ORDERS_DISABLED:
            'ORDERS_DISABLED',

        CART_DISABLED:
            'CART_DISABLED',

        CART_NOT_FOUND:
            'CART_NOT_FOUND',

        CART_EMPTY:
            'CART_EMPTY',

        CART_REQUIRES_REVIEW:
            'CART_REQUIRES_REVIEW',

        CART_ALREADY_CONVERTED:
            'CART_ALREADY_CONVERTED',

        CART_CURRENCY_MISMATCH:
            'CART_CURRENCY_MISMATCH',

        DELIVERY_METHOD_REQUIRED:
            'DELIVERY_METHOD_REQUIRED',

        DELIVERY_METHOD_UNAVAILABLE:
            'DELIVERY_METHOD_UNAVAILABLE',

        DELIVERY_CURRENCY_MISMATCH:
            'DELIVERY_CURRENCY_MISMATCH',

        DELIVERY_DESTINATION_UNVERIFIED:
            'DELIVERY_DESTINATION_UNVERIFIED',

        COUPON_UNAVAILABLE:
            'COUPON_UNAVAILABLE',

        COUPON_MINIMUM_NOT_MET:
            'COUPON_MINIMUM_NOT_MET',

        COUPON_USAGE_LIMIT_REACHED:
            'COUPON_USAGE_LIMIT_REACHED',

        COUPONS_DISABLED:
            'COUPONS_DISABLED',

        INVALID_COUPON_DISCOUNT:
            'INVALID_COUPON_DISCOUNT',

        CHECKOUT_PRICE_CHANGED:
            'CHECKOUT_PRICE_CHANGED',

        CHECKOUT_INTEGRATION_INCOMPLETE:
            'CHECKOUT_INTEGRATION_INCOMPLETE',

        ORDER_CREATION_FAILED:
            'ORDER_CREATION_FAILED',

        ORDER_NOT_FOUND:
            'ORDER_NOT_FOUND',

        ORDER_ITEM_CREATION_FAILED:
            'ORDER_ITEM_CREATION_FAILED',
    });

/* =========================================================
   REPOSITORY ERROR
========================================================= */

export class CheckoutRepositoryError extends Error {
    constructor(
        message,
        code = 'CHECKOUT_REPOSITORY_ERROR',
        statusCode = 500,
        details = null,
    ) {
        super(message);

        this.name = 'CheckoutRepositoryError';

        this.code = code;

        this.statusCode = statusCode;

        this.status = statusCode;

        this.details = details;

        this.isOperational =
            statusCode < 500
            || statusCode === 503;

        Error.captureStackTrace?.(
            this,
            CheckoutRepositoryError,
        );
    }
}

/* =========================================================
   DATABASE EXECUTOR
========================================================= */

const database = Object.freeze({
    queryOne,
    queryMany,
});

function requireTransaction(transaction) {
    if (
        !transaction
        || typeof transaction.queryOne !== 'function'
        || typeof transaction.queryMany !== 'function'
        || typeof transaction.execute !== 'function'
    ) {
        throw new CheckoutRepositoryError(
            'An active checkout transaction is required.',
            'CHECKOUT_TRANSACTION_REQUIRED',
            500,
        );
    }

    return transaction;
}

/* =========================================================
   FEATURE GUARDS
========================================================= */

export function assertCheckoutRepositoryEnabled() {
    if (
        !cartConfig.enabled
        || !cartConfig.serverSyncEnabled
    ) {
        throw new CheckoutRepositoryError(
            'Server-side shopping carts are unavailable.',
            'CART_DISABLED',
            503,
        );
    }

    if (!checkoutConfig.enabled) {
        throw new CheckoutRepositoryError(
            'Checkout is currently unavailable.',
            'CHECKOUT_DISABLED',
            503,
        );
    }
}

export function assertOrderRepositoryEnabled() {
    assertCheckoutRepositoryEnabled();

    if (!ordersConfig.enabled) {
        throw new CheckoutRepositoryError(
            'Order creation is currently unavailable.',
            'ORDERS_DISABLED',
            503,
        );
    }
}

/* =========================================================
   IDENTIFIER NORMALIZATION
========================================================= */

function normalizeId(
    value,
    field = 'id',
    {
        nullable = false,
    } = {},
) {
    if (
        nullable
        && (value === null || value === undefined)
    ) {
        return null;
    }

    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        throw new CheckoutRepositoryError(
            `${field} is invalid.`,
            'INVALID_IDENTIFIER',
            422,
            { field },
        );
    }

    const normalized =
        String(value ?? '').trim();

    if (
        !/^[1-9]\d{0,19}$/.test(normalized)
        || BigInt(normalized) >
        BigInt(
            CHECKOUT_REPOSITORY_LIMITS
                .MAX_UNSIGNED_BIGINT,
        )
    ) {
        throw new CheckoutRepositoryError(
            `${field} is invalid.`,
            'INVALID_IDENTIFIER',
            422,
            { field },
        );
    }

    return normalized;
}

/* =========================================================
   TEXT NORMALIZATION
========================================================= */

function normalizeText(
    value,
    field,
    maxLength,
    {
        required = false,
    } = {},
) {
    if (
        value === null
        || value === undefined
    ) {
        if (!required) {
            return null;
        }

        throw new CheckoutRepositoryError(
            `${field} is required.`,
            'INVALID_CHECKOUT_DATA',
            422,
            { field },
        );
    }

    if (typeof value !== 'string') {
        throw new CheckoutRepositoryError(
            `${field} must be text.`,
            'INVALID_CHECKOUT_DATA',
            422,
            { field },
        );
    }

    const normalized = value.trim();

    if (!normalized) {
        if (!required) {
            return null;
        }

        throw new CheckoutRepositoryError(
            `${field} is required.`,
            'INVALID_CHECKOUT_DATA',
            422,
            { field },
        );
    }

    if (normalized.length > maxLength) {
        throw new CheckoutRepositoryError(
            `${field} exceeds the supported length.`,
            'INVALID_CHECKOUT_DATA',
            422,
            { field, maxLength },
        );
    }

    return normalized;
}

/* =========================================================
   CURRENCY NORMALIZATION
========================================================= */

function normalizeCurrency(value) {
    const currency =
        String(
            value
            ?? CHECKOUT_REPOSITORY_LIMITS
                .DEFAULT_CURRENCY,
        ).trim().toUpperCase();

    if (!/^[A-Z]{3}$/.test(currency)) {
        throw new CheckoutRepositoryError(
            'The checkout currency is invalid.',
            'INVALID_CURRENCY',
            422,
        );
    }

    return currency;
}

/* =========================================================
   MONEY HELPERS

   All arithmetic is performed using
   integer minor units.

   Database amounts are written as
   exact decimal strings.
========================================================= */

export function assertCheckoutMinorUnits(value) {
    if (
        !Number.isSafeInteger(value)
        || value < 0
        || value >
        CHECKOUT_REPOSITORY_LIMITS
            .MAX_MONEY_MINOR_UNITS
    ) {
        throw new CheckoutRepositoryError(
            'The checkout amount exceeds supported limits.',
            'INVALID_AMOUNT',
            422,
        );
    }

    return value;
}

function addMinorUnits(...values) {
    let result = 0;

    for (const value of values) {
        result +=
            assertCheckoutMinorUnits(value);

        assertCheckoutMinorUnits(result);
    }

    return result;
}

function toDatabaseMoney(value) {
    const minorUnits =
        assertCheckoutMinorUnits(value);

    const whole =
        Math.floor(minorUnits / 100);

    const fraction =
        String(minorUnits % 100)
            .padStart(2, '0');

    return `${whole}.${fraction}`;
}

function fromDatabaseMoney(value) {
    return assertCheckoutMinorUnits(
        moneyToMinorUnits(value),
    );
}

function toPublicMoney(value) {
    return minorUnitsToMoney(
        assertCheckoutMinorUnits(value),
    );
}

/* =========================================================
   DATE SERIALIZATION
========================================================= */

function serializeDate(value) {
    if (value === null || value === undefined) {
        return null;
    }

    const date =
        value instanceof Date
            ? value
            : new Date(value);

    if (Number.isNaN(date.getTime())) {
        return null;
    }

    return date.toISOString();
}

/* =========================================================
   ORDER NUMBER GENERATION

   Example:
   SUE-20261126-4F2A90BC12D8E3F1

   Database uniqueness remains the
   authoritative collision protection.
========================================================= */

export function generateOrderNumber() {
    const date =
        new Date()
            .toISOString()
            .slice(0, 10)
            .replaceAll('-', '');

    const suffix =
        randomBytes(8)
            .toString('hex')
            .toUpperCase();

    return `SUE-${date}-${suffix}`;
}

/* =========================================================
   CART SNAPSHOT RETRIEVAL
========================================================= */

export async function findCheckoutCart(
    cartId,
    owner,
) {
    assertCheckoutRepositoryEnabled();

    const normalizedId =
        normalizeId(cartId, 'cartId');

    const normalizedOwner =
        normalizeCartOwner(owner);

    return getCartSnapshot(
        normalizedId,
        normalizedOwner,
    );
}

export async function findActiveCheckoutCart(
    owner,
) {
    assertCheckoutRepositoryEnabled();

    return getActiveCartSnapshot(
        normalizeCartOwner(owner),
    );
}

/* =========================================================
   CHECKOUT CART ASSERTIONS
========================================================= */

export function assertCheckoutCart(snapshot) {
    if (!snapshot) {
        throw new CheckoutRepositoryError(
            'The shopping cart could not be found.',
            'CART_NOT_FOUND',
            404,
        );
    }

    if (snapshot.status !== 'active') {
        throw new CheckoutRepositoryError(
            'The shopping cart is no longer active.',
            'CART_ALREADY_CONVERTED',
            409,
        );
    }

    if (
        !Array.isArray(snapshot.items)
        || snapshot.items.length === 0
    ) {
        throw new CheckoutRepositoryError(
            'The shopping cart is empty.',
            'CART_EMPTY',
            409,
        );
    }

    if (
        snapshot.items.length >
        CHECKOUT_REPOSITORY_LIMITS
            .MAX_UNIQUE_ITEMS
    ) {
        throw new CheckoutRepositoryError(
            'The cart exceeds the supported item limit.',
            'CART_REQUIRES_REVIEW',
            409,
        );
    }

    const currency =
        normalizeCurrency(snapshot.currency);

    for (const item of snapshot.items) {
        if (
            !item.isAvailable
            || item.hasInvalidQuantity
            || !Number.isSafeInteger(item.quantity)
            || item.quantity < 1
            || item.quantity >
            CHECKOUT_REPOSITORY_LIMITS
                .MAX_ITEM_QUANTITY
        ) {
            throw new CheckoutRepositoryError(
                'One or more cart items are unavailable.',
                'CART_REQUIRES_REVIEW',
                409,
                {
                    bookId: item.bookId,

                    cartItemId: item.id,

                    quantity: item.quantity,

                    availableQuantity:
                        item.maximumQuantity,
                },
            );
        }

        if (item.currency !== currency) {
            throw new CheckoutRepositoryError(
                'Cart items must use the same currency.',
                'CART_CURRENCY_MISMATCH',
                409,
                {
                    bookId: item.bookId,
                },
            );
        }
    }

    return snapshot;
}

/* =========================================================
   DELIVERY METHOD SELECT
========================================================= */

const DELIVERY_METHOD_SELECT = `
    SELECT
        id,
        name,
        code,
        description,
        price,
        currency,
        estimated_delivery,
        is_pickup,
        is_active,
        sort_order,
        created_at,
        updated_at
    FROM delivery_methods
`;

/* =========================================================
   DELIVERY METHOD MAPPER
========================================================= */

function mapDeliveryMethod(row) {
    if (!row) {
        return null;
    }

    const priceMinorUnits =
        fromDatabaseMoney(row.price);

    return {
        id: String(row.id),

        name: row.name,

        code: row.code,

        description:
            row.description ?? null,

        price:
            toPublicMoney(priceMinorUnits),

        priceMinorUnits,

        currency:
            normalizeCurrency(row.currency),

        estimatedDelivery:
            row.estimated_delivery ?? null,

        isPickup:
            Number(row.is_pickup) === 1,

        isActive:
            Number(row.is_active) === 1,

        sortOrder:
            Number(row.sort_order ?? 0),

        createdAt:
            serializeDate(row.created_at),

        updatedAt:
            serializeDate(row.updated_at),
    };
}

/* =========================================================
   DELIVERY METHOD LOOKUP
========================================================= */

async function findDeliveryMethodInternal(
    {
        deliveryMethodId = null,

        deliveryMethodCode = null,
    },
    executor,
    {
        lock = false,
    } = {},
) {
    if (
        (deliveryMethodId === null)
        === (deliveryMethodCode === null)
    ) {
        throw new CheckoutRepositoryError(
            'Provide exactly one delivery method identifier.',
            'INVALID_CHECKOUT_DATA',
            422,
        );
    }

    const useId =
        deliveryMethodId !== null;

    const value =
        useId
            ? normalizeId(
                deliveryMethodId,
                'deliveryMethodId',
            )
            : normalizeText(
                deliveryMethodCode,
                'deliveryMethodCode',
                CHECKOUT_REPOSITORY_LIMITS
                    .MAX_DELIVERY_CODE_LENGTH,
                { required: true },
            );

    const row =
        await executor.queryOne(
            `
                ${DELIVERY_METHOD_SELECT}

                WHERE ${useId ? 'id' : 'code'} = ?

                LIMIT 1

                ${lock ? 'FOR UPDATE' : ''}
            `,
            [value],
        );

    return mapDeliveryMethod(row);
}

export async function findCheckoutDeliveryMethod(
    selection,
) {
    return findDeliveryMethodInternal(
        selection,
        database,
    );
}

export async function lockCheckoutDeliveryMethod(
    transaction,
    selection,
) {
    requireTransaction(transaction);

    return findDeliveryMethodInternal(
        selection,
        transaction,
        { lock: true },
    );
}

/* =========================================================
   AVAILABLE DELIVERY METHODS
========================================================= */

export async function listCheckoutDeliveryMethods({
    currency =
    CHECKOUT_REPOSITORY_LIMITS
        .DEFAULT_CURRENCY,
} = {}) {
    assertCheckoutRepositoryEnabled();

    if (!shippingConfig.enabled) {
        return [];
    }

    const methods =
        await listActiveDeliveryMethods({
            currency:
                normalizeCurrency(currency),
        });

    return methods.filter((method) => {
        if (!method.isActive) {
            return false;
        }

        if (method.isPickup) {
            return (
                shippingConfig.pickupEnabled
                && Boolean(
                    shippingConfig.pickupLocation,
                )
            );
        }

        return true;
    });
}

/* =========================================================
   DELIVERY ELIGIBILITY
========================================================= */

export function assertCheckoutDeliveryMethod(
    method,
    currency,
) {
    if (!shippingConfig.enabled) {
        throw new CheckoutRepositoryError(
            'Delivery services are unavailable.',
            'SHIPPING_DISABLED',
            503,
        );
    }

    if (!method || !method.isActive) {
        throw new CheckoutRepositoryError(
            'The selected delivery method is unavailable.',
            'DELIVERY_METHOD_UNAVAILABLE',
            409,
        );
    }

    if (
        method.currency !== currency
        || method.currency !== shippingConfig.currency
    ) {
        throw new CheckoutRepositoryError(
            'The delivery currency does not match the checkout currency.',
            'DELIVERY_CURRENCY_MISMATCH',
            409,
        );
    }

    if (
        method.isPickup
        && (
            !shippingConfig.pickupEnabled
            || !shippingConfig.pickupLocation
        )
    ) {
        throw new CheckoutRepositoryError(
            'The selected pickup method is unavailable.',
            'DELIVERY_METHOD_UNAVAILABLE',
            409,
        );
    }

    return method;
}

/* =========================================================
   COUPON SELECT

   Availability is evaluated using
   the database clock.
========================================================= */

const COUPON_SELECT = `
    SELECT
        id,
        code,
        description,
        discount_type,
        discount_value,
        minimum_order_amount,
        usage_limit,
        used_count,
        starts_at,
        expires_at,
        is_active,
        created_at,
        updated_at,

        CASE
            WHEN is_active = TRUE
            AND (
                starts_at IS NULL
                OR starts_at <= UTC_TIMESTAMP()
            )
            AND (
                expires_at IS NULL
                OR expires_at > UTC_TIMESTAMP()
            )
            AND (
                usage_limit IS NULL
                OR used_count < usage_limit
            )
            THEN TRUE
            ELSE FALSE
        END AS is_currently_available

    FROM coupons
`;

/* =========================================================
   COUPON MAPPER
========================================================= */

function mapCheckoutCoupon(row) {
    if (!row) {
        return null;
    }

    const minimumOrderMinorUnits =
        fromDatabaseMoney(
            row.minimum_order_amount,
        );

    return {
        id:
            String(row.id),

        code:
            row.code,

        description:
            row.description ?? null,

        discountType:
            row.discount_type,

        discountValue:
            Number(row.discount_value),

        discountValueDecimal:
            String(row.discount_value),

        minimumOrderAmount:
            toPublicMoney(
                minimumOrderMinorUnits,
            ),

        minimumOrderMinorUnits,

        usageLimit:
            row.usage_limit === null
                ? null
                : Number(row.usage_limit),

        usedCount:
            Number(row.used_count),

        isActive:
            Number(row.is_active) === 1,

        isCurrentlyAvailable:
            Number(
                row.is_currently_available,
            ) === 1,

        startsAt:
            serializeDate(row.starts_at),

        expiresAt:
            serializeDate(row.expires_at),

        createdAt:
            serializeDate(row.created_at),

        updatedAt:
            serializeDate(row.updated_at),
    };
}

/* =========================================================
   COUPON LOOKUP
========================================================= */

async function findCheckoutCouponInternal(
    code,
    executor,
    {
        lock = false,
    } = {},
) {
    const normalizedCode =
        normalizeText(
            code,
            'couponCode',
            CHECKOUT_REPOSITORY_LIMITS
                .MAX_COUPON_CODE_LENGTH,
            { required: true },
        ).toUpperCase();

    const row =
        await executor.queryOne(
            `
                ${COUPON_SELECT}

                WHERE code = ?

                LIMIT 1

                ${lock ? 'FOR UPDATE' : ''}
            `,
            [normalizedCode],
        );

    return mapCheckoutCoupon(row);
}

export async function findCheckoutCoupon(code) {
    return findCheckoutCouponInternal(
        code,
        database,
    );
}

export async function lockCheckoutCoupon(
    transaction,
    code,
) {
    requireTransaction(transaction);

    return findCheckoutCouponInternal(
        code,
        transaction,
        { lock: true },
    );
}

/* =========================================================
   COUPON DISCOUNT CALCULATION
========================================================= */

export function calculateCheckoutCouponDiscount({
    coupon,

    subtotalMinorUnits,

    currency,
}) {
    const subtotal =
        assertCheckoutMinorUnits(
            subtotalMinorUnits,
        );

    if (!coupon) {
        return 0;
    }

    if (!couponsConfig.enabled) {
        throw new CheckoutRepositoryError(
            'Discount coupons are unavailable.',
            'COUPONS_DISABLED',
            503,
        );
    }

    if (!coupon.isCurrentlyAvailable) {
        throw new CheckoutRepositoryError(
            'The selected coupon is unavailable.',
            'COUPON_UNAVAILABLE',
            409,
        );
    }

    if (
        subtotal <
        coupon.minimumOrderMinorUnits
    ) {
        throw new CheckoutRepositoryError(
            'The minimum coupon order amount has not been met.',
            'COUPON_MINIMUM_NOT_MET',
            422,
            {
                minimumOrderAmount:
                    coupon.minimumOrderAmount,

                subtotal:
                    toPublicMoney(subtotal),
            },
        );
    }

    let discount = 0;

    if (coupon.discountType === 'percentage') {
        const basisPoints =
            fromDatabaseMoney(
                coupon.discountValueDecimal,
            );

        if (
            basisPoints < 1
            || basisPoints > 10000
        ) {
            throw new CheckoutRepositoryError(
                'The configured coupon percentage is invalid.',
                'INVALID_COUPON_DISCOUNT',
                500,
            );
        }

        discount = Number(
            (
                BigInt(subtotal)
                * BigInt(basisPoints)
                + 5000n
            ) / 10000n,
        );
    } else if (
        coupon.discountType === 'fixed'
    ) {
        if (
            currency !==
            CHECKOUT_REPOSITORY_LIMITS
                .DEFAULT_CURRENCY
        ) {
            throw new CheckoutRepositoryError(
                'The coupon does not support this currency.',
                'COUPON_CURRENCY_MISMATCH',
                409,
            );
        }

        discount =
            fromDatabaseMoney(
                coupon.discountValueDecimal,
            );
    } else {
        throw new CheckoutRepositoryError(
            'The configured coupon type is unsupported.',
            'INVALID_COUPON_DISCOUNT',
            500,
        );
    }

    return assertCheckoutMinorUnits(
        Math.min(discount, subtotal),
    );
}

/* =========================================================
   CHECKOUT ITEM SNAPSHOTS

   All book details and prices originate
   from the database-backed cart snapshot.
========================================================= */

export function buildCheckoutItems(snapshot) {
    assertCheckoutCart(snapshot);

    return snapshot.items.map((item) => {
        const quantity =
            item.quantity;

        const unitPriceMinorUnits =
            fromDatabaseMoney(
                item.unitPrice,
            );

        const totalPriceMinorUnits =
            assertCheckoutMinorUnits(
                unitPriceMinorUnits
                * quantity,
            );

        return {
            cartItemId:
                normalizeId(
                    item.id,
                    'cartItemId',
                ),

            bookId:
                normalizeId(
                    item.bookId,
                    'bookId',
                ),

            title:
                item.title,

            author:
                item.author ?? null,

            image:
                item.coverImage
                ?? item.image
                ?? null,

            quantity,

            currency:
                snapshot.currency,

            unitPriceMinorUnits,

            totalPriceMinorUnits,

            unitPrice:
                toPublicMoney(
                    unitPriceMinorUnits,
                ),

            totalPrice:
                toPublicMoney(
                    totalPriceMinorUnits,
                ),
        };
    });
}

/* =========================================================
   AUTHORITATIVE CHECKOUT TOTALS

   The current orders schema has no
   separate tax amount column.

   A quote is not represented as a
   final payable amount until the
   missing tax policy is resolved.
========================================================= */

export function calculateCheckoutTotals({
    items,

    currency,

    coupon = null,

    deliveryMethod = null,
}) {
    const normalizedCurrency =
        normalizeCurrency(currency);

    let subtotalMinorUnits = 0;

    let totalQuantity = 0;

    for (const item of items) {
        if (
            item.currency !== normalizedCurrency
        ) {
            throw new CheckoutRepositoryError(
                'Checkout items use incompatible currencies.',
                'CART_CURRENCY_MISMATCH',
                409,
            );
        }

        subtotalMinorUnits =
            addMinorUnits(
                subtotalMinorUnits,

                item.totalPriceMinorUnits,
            );

        totalQuantity += item.quantity;
    }

    const discountMinorUnits =
        calculateCheckoutCouponDiscount({
            coupon,

            subtotalMinorUnits,

            currency:
                normalizedCurrency,
        });

    let deliveryMinorUnits = 0;

    if (deliveryMethod !== null) {
        assertCheckoutDeliveryMethod(
            deliveryMethod,
            normalizedCurrency,
        );

        deliveryMinorUnits =
            assertCheckoutMinorUnits(
                deliveryMethod.priceMinorUnits,
            );
    }

    const discountedSubtotalMinorUnits =
        subtotalMinorUnits
        - discountMinorUnits;

    const totalMinorUnits =
        addMinorUnits(
            discountedSubtotalMinorUnits,

            deliveryMinorUnits,
        );

    return {
        currency:
            normalizedCurrency,

        itemCount:
            totalQuantity,

        uniqueItemCount:
            items.length,

        subtotalMinorUnits,

        discountMinorUnits,

        discountedSubtotalMinorUnits,

        deliveryMinorUnits,

        totalMinorUnits,

        subtotal:
            toPublicMoney(
                subtotalMinorUnits,
            ),

        discountAmount:
            toPublicMoney(
                discountMinorUnits,
            ),

        discountedSubtotal:
            toPublicMoney(
                discountedSubtotalMinorUnits,
            ),

        deliveryAmount:
            toPublicMoney(
                deliveryMinorUnits,
            ),

        shippingAmount:
            toPublicMoney(
                deliveryMinorUnits,
            ),

        totalAmount:
            toPublicMoney(
                totalMinorUnits,
            ),

        grandTotal:
            toPublicMoney(
                totalMinorUnits,
            ),

        taxAmount: null,

        taxCalculated: false,

        deliveryCalculated:
            deliveryMethod !== null,

        isEstimate: true,

        isFinal: false,
    };
}

/* =========================================================
   CHECKOUT QUOTE PREPARATION

   A quote uses the latest available
   database-backed cart information.

   No inventory is deducted.
   No coupon is redeemed.
   No order is created.
========================================================= */

export async function getCheckoutQuoteData({
    cartId,

    owner,

    couponCode = undefined,

    deliveryMethodId = undefined,

    deliveryMethodCode = undefined,
}) {
    assertCheckoutRepositoryEnabled();

    const snapshot =
        assertCheckoutCart(
            await findCheckoutCart(
                cartId,
                owner,
            ),
        );

    const items =
        buildCheckoutItems(snapshot);

    let coupon = null;

    const selectedCouponCode =
        couponCode === undefined
            ? snapshot.couponCode
            : couponCode;

    if (selectedCouponCode) {
        coupon =
            await findCheckoutCoupon(
                selectedCouponCode,
            );

        if (!coupon) {
            throw new CheckoutRepositoryError(
                'The selected coupon is unavailable.',
                'COUPON_UNAVAILABLE',
                409,
            );
        }
    }

    let deliveryMethod = null;

    if (
        deliveryMethodId != null
        || deliveryMethodCode != null
    ) {
        deliveryMethod =
            await findCheckoutDeliveryMethod({
                deliveryMethodId:
                    deliveryMethodId ?? null,

                deliveryMethodCode:
                    deliveryMethodCode ?? null,
            });

        assertCheckoutDeliveryMethod(
            deliveryMethod,
            snapshot.currency,
        );
    } else if (
        deliveryMethodId === undefined
        && deliveryMethodCode === undefined
        && snapshot.deliveryMethodId !== null
    ) {
        deliveryMethod =
            await findCheckoutDeliveryMethod({
                deliveryMethodId:
                    snapshot.deliveryMethodId,
            });

        assertCheckoutDeliveryMethod(
            deliveryMethod,
            snapshot.currency,
        );
    }

    const totals =
        calculateCheckoutTotals({
            items,

            currency:
                snapshot.currency,

            coupon,

            deliveryMethod,
        });

    return {
        cartId:
            snapshot.id,

        customerId:
            snapshot.customerId,

        isGuest:
            snapshot.isGuest,

        currency:
            snapshot.currency,

        items,

        coupon,

        deliveryMethod,

        totals,

        quoteId: null,

        isEstimate: true,

        isFinal: false,

        inventoryReserved: false,

        destinationVerified:
            deliveryMethod?.isPickup === true,

        quotedAt:
            new Date().toISOString(),
    };
}

/* =========================================================
   COUPON VALIDATION FOR CHECKOUT

   Validation does not consume a coupon
   or modify the existing shopping cart.
========================================================= */

export async function validateCheckoutCoupon({
    cartId,

    owner,

    couponCode,
}) {
    assertCheckoutRepositoryEnabled();

    if (!couponsConfig.enabled) {
        throw new CheckoutRepositoryError(
            'Discount coupons are unavailable.',
            'COUPONS_DISABLED',
            503,
        );
    }

    const snapshot =
        assertCheckoutCart(
            await findCheckoutCart(
                cartId,
                owner,
            ),
        );

    const coupon =
        await findCheckoutCoupon(
            couponCode,
        );

    if (!coupon) {
        throw new CheckoutRepositoryError(
            'The coupon is unavailable.',
            'COUPON_UNAVAILABLE',
            404,
        );
    }

    const items =
        buildCheckoutItems(snapshot);

    const totals =
        calculateCheckoutTotals({
            items,

            currency:
                snapshot.currency,

            coupon,
        });

    return {
        valid: true,

        coupon,

        currency:
            snapshot.currency,

        subtotal:
            totals.subtotal,

        discountAmount:
            totals.discountAmount,

        discountedSubtotal:
            totals.discountedSubtotal,

        redeemed: false,

        validatedAt:
            new Date().toISOString(),
    };
}

/* =========================================================
   CUSTOMER CONTACT SNAPSHOT

   This function receives validated
   checkout contact information.

   Customer ownership must originate
   from authenticated middleware.

   Contact details do not establish
   account identity.
========================================================= */

export function normalizeCheckoutContact({
    name,

    email,

    phone = null,
} = {}) {
    const normalizedName =
        normalizeText(
            name,
            'customerName',
            CHECKOUT_REPOSITORY_LIMITS
                .MAX_CUSTOMER_NAME_LENGTH,
            { required: true },
        );

    const normalizedEmail =
        normalizeText(
            email,
            'customerEmail',
            CHECKOUT_REPOSITORY_LIMITS
                .MAX_EMAIL_LENGTH,
            { required: true },
        ).toLowerCase();

    if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/
            .test(normalizedEmail)
    ) {
        throw new CheckoutRepositoryError(
            'The customer email address is invalid.',
            'INVALID_CHECKOUT_DATA',
            422,
            {
                field: 'customerEmail',
            },
        );
    }

    return {
        name:
            normalizedName,

        email:
            normalizedEmail,

        phone:
            normalizeText(
                phone,
                'customerPhone',
                CHECKOUT_REPOSITORY_LIMITS
                    .MAX_PHONE_LENGTH,
            ),
    };
}

/* =========================================================
   DELIVERY ADDRESS SNAPSHOT

   The existing orders table stores
   a flattened delivery address.

   Saved address lookup is not assumed.
========================================================= */

export function normalizeCheckoutAddress({
    address = null,

    city = null,

    county = null,

    country = 'KE',

    notes = null,
} = {}, {
    isPickup = false,
} = {}) {
    const countryCode =
        String(country)
            .trim()
            .toUpperCase();

    if (!/^[A-Z]{2}$/.test(countryCode)) {
        throw new CheckoutRepositoryError(
            'The delivery country is invalid.',
            'INVALID_CHECKOUT_DATA',
            422,
        );
    }

    if (
        countryCode !==
        String(shippingConfig.country)
            .toUpperCase()
    ) {
        throw new CheckoutRepositoryError(
            'The delivery country is unsupported.',
            'SHIPPING_DESTINATION_UNSUPPORTED',
            422,
        );
    }

    return {
        address:
            normalizeText(
                address,
                'deliveryAddress',
                CHECKOUT_REPOSITORY_LIMITS
                    .MAX_ADDRESS_LENGTH,
                {
                    required: !isPickup,
                },
            ),

        city:
            normalizeText(
                city,
                'deliveryCity',
                CHECKOUT_REPOSITORY_LIMITS
                    .MAX_CITY_LENGTH,
                {
                    required: !isPickup,
                },
            ),

        county:
            normalizeText(
                county,
                'deliveryCounty',
                CHECKOUT_REPOSITORY_LIMITS
                    .MAX_COUNTY_LENGTH,
            ),

        country:
            countryCode,

        notes:
            normalizeText(
                notes,
                'deliveryNotes',
                CHECKOUT_REPOSITORY_LIMITS
                    .MAX_DELIVERY_NOTES_LENGTH,
            ),
    };
}

/* =========================================================
   ORDER SELECT
========================================================= */

const ORDER_SELECT = `
    SELECT
        id,
        order_number,
        customer_id,
        cart_id,
        delivery_method_id,
        coupon_id,
        customer_name,
        customer_email,
        customer_phone,
        delivery_address,
        delivery_city,
        delivery_county,
        delivery_country,
        delivery_notes,
        subtotal,
        discount_amount,
        delivery_amount,
        total_amount,
        currency,
        status,
        payment_status,
        tracking_number,
        tracking_url,
        customer_notes,
        expires_at,
        created_at,
        updated_at

    FROM orders
`;

/* =========================================================
   ORDER MAPPER

   Internal representation.

   The service must serialize this
   explicitly before returning it
   to a public API controller.
========================================================= */

function mapCheckoutOrder(row) {
    if (!row) {
        return null;
    }

    const subtotalMinorUnits =
        fromDatabaseMoney(row.subtotal);

    const discountMinorUnits =
        fromDatabaseMoney(
            row.discount_amount,
        );

    const deliveryMinorUnits =
        fromDatabaseMoney(
            row.delivery_amount,
        );

    const totalMinorUnits =
        fromDatabaseMoney(
            row.total_amount,
        );

    return {
        id:
            String(row.id),

        orderNumber:
            row.order_number,

        customerId:
            row.customer_id === null
                ? null
                : String(row.customer_id),

        cartId:
            row.cart_id === null
                ? null
                : String(row.cart_id),

        deliveryMethodId:
            row.delivery_method_id === null
                ? null
                : String(row.delivery_method_id),

        couponId:
            row.coupon_id === null
                ? null
                : String(row.coupon_id),

        customer: {
            name:
                row.customer_name,

            email:
                row.customer_email,

            phone:
                row.customer_phone ?? null,
        },

        deliveryAddress: {
            address:
                row.delivery_address ?? null,

            city:
                row.delivery_city ?? null,

            county:
                row.delivery_county ?? null,

            country:
                row.delivery_country,

            notes:
                row.delivery_notes ?? null,
        },

        currency:
            normalizeCurrency(row.currency),

        subtotal:
            toPublicMoney(
                subtotalMinorUnits,
            ),

        discountAmount:
            toPublicMoney(
                discountMinorUnits,
            ),

        deliveryAmount:
            toPublicMoney(
                deliveryMinorUnits,
            ),

        totalAmount:
            toPublicMoney(
                totalMinorUnits,
            ),

        subtotalMinorUnits,

        discountMinorUnits,

        deliveryMinorUnits,

        totalMinorUnits,

        status:
            row.status,

        paymentStatus:
            row.payment_status,

        trackingNumber:
            row.tracking_number ?? null,

        trackingUrl:
            row.tracking_url ?? null,

        customerNotes:
            row.customer_notes ?? null,

        expiresAt:
            serializeDate(row.expires_at),

        createdAt:
            serializeDate(row.created_at),

        updatedAt:
            serializeDate(row.updated_at),
    };
}

/* =========================================================
   ORDER ITEM SELECT
========================================================= */

const ORDER_ITEM_SELECT = `
    SELECT
        id,
        order_id,
        book_id,
        book_title,
        book_author,
        book_image,
        quantity,
        unit_price,
        total_price,
        created_at

    FROM order_items
`;

/* =========================================================
   ORDER ITEM MAPPER
========================================================= */

function mapCheckoutOrderItem(row) {
    const unitPriceMinorUnits =
        fromDatabaseMoney(
            row.unit_price,
        );

    const totalPriceMinorUnits =
        fromDatabaseMoney(
            row.total_price,
        );

    return {
        id:
            String(row.id),

        orderId:
            String(row.order_id),

        bookId:
            row.book_id === null
                ? null
                : String(row.book_id),

        title:
            row.book_title,

        author:
            row.book_author ?? null,

        image:
            row.book_image ?? null,

        quantity:
            Number(row.quantity),

        unitPrice:
            toPublicMoney(
                unitPriceMinorUnits,
            ),

        totalPrice:
            toPublicMoney(
                totalPriceMinorUnits,
            ),

        unitPriceMinorUnits,

        totalPriceMinorUnits,

        createdAt:
            serializeDate(row.created_at),
    };
}

/* =========================================================
   INTERNAL ORDER ITEM RETRIEVAL
========================================================= */

async function listOrderItemsInternal(
    orderId,
    executor,
) {
    const normalizedId =
        normalizeId(
            orderId,
            'orderId',
        );

    const rows =
        await executor.queryMany(
            `
                ${ORDER_ITEM_SELECT}

                WHERE order_id = ?

                ORDER BY id ASC
            `,
            [normalizedId],
        );

    return rows.map(
        mapCheckoutOrderItem,
    );
}

/* =========================================================
   CUSTOMER-OWNED ORDER LOOKUP

   An order number is an identifier,
   not an authentication credential.
========================================================= */

export async function findCustomerCheckoutOrder({
    customerId,

    orderId = null,

    orderNumber = null,
}) {
    const normalizedCustomerId =
        normalizeId(
            customerId,
            'customerId',
        );

    if (
        (orderId === null)
        === (orderNumber === null)
    ) {
        throw new CheckoutRepositoryError(
            'Provide exactly one order identifier.',
            'INVALID_IDENTIFIER',
            422,
        );
    }

    const useId =
        orderId !== null;

    const value =
        useId
            ? normalizeId(
                orderId,
                'orderId',
            )
            : normalizeText(
                orderNumber,
                'orderNumber',
                CHECKOUT_REPOSITORY_LIMITS
                    .MAX_ORDER_NUMBER_LENGTH,
                { required: true },
            );

    return withTransaction(
        async (transaction) => {
            const row =
                await transaction.queryOne(
                    `
                        ${ORDER_SELECT}

                        WHERE customer_id = ?

                        AND ${useId
        ? 'id'
        : 'order_number'
} = ?

                        LIMIT 1
                    `,
                    [
                        normalizedCustomerId,
                        value,
                    ],
                );

            const order =
                mapCheckoutOrder(row);

            if (!order) {
                return null;
            }

            const items =
                await listOrderItemsInternal(
                    order.id,
                    transaction,
                );

            return {
                ...order,

                items,
            };
        },
        {
            isolationLevel:
                'REPEATABLE READ',
        },
    );
}

/* =========================================================
   DUPLICATE ORDER CHECK

   Internal transaction helper.

   Must be called only after verifying
   ownership of the associated cart.

   Never expose an order based solely
   on an arbitrary cart ID.
========================================================= */

async function findExistingCartOrder(
    transaction,
    cartId,
) {
    requireTransaction(transaction);

    const row =
        await transaction.queryOne(
            `
                ${ORDER_SELECT}

                WHERE cart_id = ?

                LIMIT 1

                FOR UPDATE
            `,
            [
                normalizeId(
                    cartId,
                    'cartId',
                ),
            ],
        );

    return mapCheckoutOrder(row);
}

/* =========================================================
   LOCKED CHECKOUT PREPARATION

   Reuse the Cart repository's
   transaction-aware locking functions.

   No nested transaction is opened.
========================================================= */

export async function prepareLockedCheckout(
    transaction,
    {
        cartId,

        owner,

        couponCode = undefined,

        deliveryMethodId = undefined,

        deliveryMethodCode = undefined,
    },
) {
    requireTransaction(transaction);

    assertCheckoutRepositoryEnabled();

    const normalizedOwner =
        normalizeCartOwner(owner);

    const snapshot =
        assertCheckoutCart(
            await lockCartForCheckout(
                transaction,

                normalizeId(
                    cartId,
                    'cartId',
                ),

                normalizedOwner,
            ),
        );

    const existingOrder =
        await findExistingCartOrder(
            transaction,
            snapshot.id,
        );

    if (existingOrder) {
        throw new CheckoutRepositoryError(
            'An order already exists for this shopping cart.',
            'CART_ALREADY_CONVERTED',
            409,
        );
    }

    const items =
        buildCheckoutItems(snapshot);

    const selectedCouponCode =
        couponCode === undefined
            ? snapshot.couponCode
            : couponCode;

    let coupon = null;

    if (selectedCouponCode) {
        coupon =
            await lockCheckoutCoupon(
                transaction,
                selectedCouponCode,
            );

        if (!coupon) {
            throw new CheckoutRepositoryError(
                'The selected coupon is unavailable.',
                'COUPON_UNAVAILABLE',
                409,
            );
        }
    }

    let deliveryMethod = null;

    if (
        deliveryMethodId != null
        || deliveryMethodCode != null
    ) {
        deliveryMethod =
            await lockCheckoutDeliveryMethod(
                transaction,
                {
                    deliveryMethodId:
                        deliveryMethodId ?? null,

                    deliveryMethodCode:
                        deliveryMethodCode ?? null,
                },
            );
    } else if (
        deliveryMethodId === undefined
        && deliveryMethodCode === undefined
        && snapshot.deliveryMethodId !== null
    ) {
        deliveryMethod =
            await lockCheckoutDeliveryMethod(
                transaction,
                {
                    deliveryMethodId:
                        snapshot.deliveryMethodId,
                },
            );
    }

    if (!deliveryMethod) {
        throw new CheckoutRepositoryError(
            'A delivery or pickup method is required.',
            'DELIVERY_METHOD_REQUIRED',
            422,
        );
    }

    assertCheckoutDeliveryMethod(
        deliveryMethod,
        snapshot.currency,
    );

    const totals =
        calculateCheckoutTotals({
            items,

            currency:
                snapshot.currency,

            coupon,

            deliveryMethod,
        });

    return {
        cartId:
            snapshot.id,

        customerId:
            snapshot.customerId,

        isGuest:
            snapshot.isGuest,

        owner:
            normalizedOwner,

        snapshot,

        items,

        coupon,

        deliveryMethod,

        totals,

        inventoryLocked: true,

        inventoryReserved: false,

        destinationVerified:
            deliveryMethod.isPickup,

        finalPricingVerified: false,
    };
}

/* =========================================================
   EXPECTED PRICE ASSERTION

   A client may submit its previously
   displayed total for comparison.

   It never determines the amount
   actually charged.
========================================================= */

export function assertExpectedCheckoutTotal(
    totals,
    expectedTotal,
    expectedCurrency,
) {
    const normalizedCurrency =
        normalizeCurrency(
            expectedCurrency,
        );

    const expectedMinorUnits =
        fromDatabaseMoney(
            expectedTotal,
        );

    if (
        totals.currency !== normalizedCurrency
        || totals.totalMinorUnits
        !== expectedMinorUnits
    ) {
        throw new CheckoutRepositoryError(
            'Checkout pricing has changed. Review the updated totals.',
            'CHECKOUT_PRICE_CHANGED',
            409,
            {
                expectedTotal:
                    toPublicMoney(
                        expectedMinorUnits,
                    ),

                currentTotal:
                    totals.totalAmount,

                currency:
                    totals.currency,
            },
        );
    }
}

/* =========================================================
   COUPON REDEMPTION

   Must run within the same transaction
   as successful order creation.

   The database rechecks availability
   and remaining usage.
========================================================= */

async function redeemCheckoutCoupon(
    transaction,
    coupon,
) {
    requireTransaction(transaction);

    if (!coupon) {
        return null;
    }

    const result =
        await transaction.execute(
            `
                UPDATE coupons

                SET
                    used_count = used_count + 1,

                    updated_at = UTC_TIMESTAMP()

                WHERE id = ?

                AND is_active = TRUE

                AND (
                    starts_at IS NULL
                    OR starts_at <= UTC_TIMESTAMP()
                )

                AND (
                    expires_at IS NULL
                    OR expires_at > UTC_TIMESTAMP()
                )

                AND (
                    usage_limit IS NULL
                    OR used_count < usage_limit
                )
            `,
            [
                normalizeId(
                    coupon.id,
                    'couponId',
                ),
            ],
        );

    if (
        Number(result.affectedRows) !== 1
    ) {
        throw new CheckoutRepositoryError(
            'The selected coupon is no longer available.',
            'COUPON_USAGE_LIMIT_REACHED',
            409,
        );
    }

    return {
        couponId:
            coupon.id,

        redeemed: true,
    };
}

/* =========================================================
   INSERT ORDER RECORD

   Internal persistence primitive.

   Only call with a transaction-locked
   checkout context and final approved
   pricing.

   Does not independently reserve stock.
========================================================= */

async function insertCheckoutOrder(
    transaction,
    {
        prepared,

        contact,

        address,

        customerNotes = null,

        expiresAt = null,
    },
) {
    requireTransaction(transaction);

    const orderNumber =
        generateOrderNumber();

    const totals =
        prepared.totals;

    const result =
        await transaction.execute(
            `
                INSERT INTO orders (
                    order_number,
                    customer_id,
                    cart_id,
                    delivery_method_id,
                    coupon_id,

                    customer_name,
                    customer_email,
                    customer_phone,

                    delivery_address,
                    delivery_city,
                    delivery_county,
                    delivery_country,
                    delivery_notes,

                    subtotal,
                    discount_amount,
                    delivery_amount,
                    total_amount,
                    currency,

                    status,
                    payment_status,

                    customer_notes,
                    expires_at
                )

                VALUES (
                    ?, ?, ?, ?, ?,
                    ?, ?, ?,
                    ?, ?, ?, ?, ?,
                    ?, ?, ?, ?, ?,
                    'pending_payment',
                    'unpaid',
                    ?, ?
                )
            `,
            [
                orderNumber,

                prepared.customerId,

                prepared.cartId,

                prepared.deliveryMethod.id,

                prepared.coupon?.id ?? null,

                contact.name,

                contact.email,

                contact.phone,

                address.address,

                address.city,

                address.county,

                address.country,

                address.notes,

                toDatabaseMoney(
                    totals.subtotalMinorUnits,
                ),

                toDatabaseMoney(
                    totals.discountMinorUnits,
                ),

                toDatabaseMoney(
                    totals.deliveryMinorUnits,
                ),

                toDatabaseMoney(
                    totals.totalMinorUnits,
                ),

                totals.currency,

                customerNotes,

                expiresAt,
            ],
        );

    if (
        Number(result.affectedRows) !== 1
        || !result.insertId
    ) {
        throw new CheckoutRepositoryError(
            'The order could not be created.',
            'ORDER_CREATION_FAILED',
            500,
        );
    }

    return {
        orderId:
            normalizeId(
                result.insertId,
                'orderId',
            ),

        orderNumber,
    };
}

/* =========================================================
   INSERT ORDER ITEM SNAPSHOTS
========================================================= */

async function insertCheckoutOrderItems(
    transaction,
    orderId,
    items,
) {
    requireTransaction(transaction);

    const normalizedOrderId =
        normalizeId(
            orderId,
            'orderId',
        );

    for (const item of items) {
        const result =
            await transaction.execute(
                `
                    INSERT INTO order_items (
                        order_id,
                        book_id,
                        book_title,
                        book_author,
                        book_image,
                        quantity,
                        unit_price,
                        total_price
                    )

                    VALUES (
                        ?, ?, ?, ?,
                        ?, ?, ?, ?
                    )
                `,
                [
                    normalizedOrderId,

                    item.bookId,

                    item.title,

                    item.author,

                    item.image,

                    item.quantity,

                    toDatabaseMoney(
                        item.unitPriceMinorUnits,
                    ),

                    toDatabaseMoney(
                        item.totalPriceMinorUnits,
                    ),
                ],
            );

        if (
            Number(result.affectedRows) !== 1
        ) {
            throw new CheckoutRepositoryError(
                'An order item could not be created.',
                'ORDER_ITEM_CREATION_FAILED',
                500,
            );
        }
    }

    return {
        orderId:
            normalizedOrderId,

        insertedItems:
            items.length,
    };
}

/* =========================================================
   CHECKOUT INTEGRATION CAPABILITIES

   These values describe implementation
   readiness, not environment flags.

   They must not be overridden by
   request bodies or query parameters.
========================================================= */

export const CHECKOUT_INTEGRATION_CAPABILITIES =
    Object.freeze({
        authoritativeBookPricing: true,

        transactionalCartLocking: true,

        transactionalCouponRedemption: true,

        orderSnapshotPersistence: true,

        duplicateCartOrderConstraint: true,

        persistentIdempotency: false,

        persistentCheckoutQuotes: false,

        transactionalInventoryReservation: true,

        inventoryReservationLifecycle: false,

        inventoryReleaseLifecycle: false,

        destinationCoverageVerification: false,

        finalTaxPolicy: false,

        guestOrderAccessVerification: false,

        paymentLifecycleIntegration: false,
    });

/* =========================================================
   FINAL ORDER CREATION READINESS

   Fail closed while the current
   integration cannot safely establish
   a complete order lifecycle.
========================================================= */

function assertOrderCreationIntegrations(
    prepared,
) {
    const blockers = [];

    const capabilities =
        CHECKOUT_INTEGRATION_CAPABILITIES;

    if (!capabilities.persistentIdempotency) {
        blockers.push(
            'PERSISTENT_IDEMPOTENCY_REQUIRED',
        );
    }

    if (
        !capabilities.inventoryReservationLifecycle
        || !capabilities.inventoryReleaseLifecycle
    ) {
        blockers.push(
            'INVENTORY_LIFECYCLE_REQUIRED',
        );
    }

    if (!capabilities.finalTaxPolicy) {
        blockers.push(
            'FINAL_TAX_POLICY_REQUIRED',
        );
    }

    if (
        !prepared.deliveryMethod.isPickup
        && !capabilities
            .destinationCoverageVerification
    ) {
        blockers.push(
            'DELIVERY_DESTINATION_UNVERIFIED',
        );
    }

    if (
        prepared.isGuest
        && !capabilities
            .guestOrderAccessVerification
    ) {
        blockers.push(
            'GUEST_ORDER_VERIFICATION_REQUIRED',
        );
    }

    if (
        !capabilities.paymentLifecycleIntegration
    ) {
        blockers.push(
            'PAYMENT_LIFECYCLE_REQUIRED',
        );
    }

    if (blockers.length > 0) {
        throw new CheckoutRepositoryError(
            'Final order creation is not yet available.',
            'CHECKOUT_INTEGRATION_INCOMPLETE',
            503,
            {
                blockers,
            },
        );
    }
}

/* =========================================================
   TRANSACTIONAL ORDER CREATION

   Intended for the upcoming Orders
   service.

   Current integration guards prevent
   this operation from committing
   incomplete orders.

   Inventory reservation must be
   implemented before the guards
   are removed.
========================================================= */

/* =========================================================
   TRANSACTIONAL CHECKOUT INVENTORY

   Orders and order items must exist inside
   the current transaction before inventory
   reservations can reference them.

   No nested transaction is created.
========================================================= */

async function reserveCreatedCheckoutOrderInventory(
    transaction,
    orderId,
) {
    requireTransaction(transaction);

    const normalizedOrderId =
        normalizeId(
            orderId,
            'orderId',
        );

    try {
        const reservation =
            await reserveCheckoutInventory(
                transaction,
                {
                    orderId:
                        normalizedOrderId,
                },
            );

        if (
            !reservation
            || reservation.orderId !== normalizedOrderId
            || reservation.status !== 'reserved'
            || reservation.alreadyReserved === true
            || !Number.isSafeInteger(
                reservation.reservationCount,
            )
            || reservation.reservationCount < 1
        ) {
            throw new CheckoutRepositoryError(
                'The order inventory reservation could not be established.',
                'CHECKOUT_INVENTORY_RESERVATION_FAILED',
                500,
            );
        }

        const verified =
            await assertOrderInventoryReserved(
                transaction,
                normalizedOrderId,
            );

        if (
            !verified
            || verified.orderId !== normalizedOrderId
            || verified.state !== 'reserved'
            || verified.reservationCount
                !== reservation.reservationCount
            || verified.reservedQuantity
                !== reservation.reservedQuantity
        ) {
            throw new CheckoutRepositoryError(
                'The order inventory reservation could not be verified.',
                'CHECKOUT_INVENTORY_VERIFICATION_FAILED',
                500,
            );
        }

        return verified;
    } catch (error) {
        if (error instanceof CheckoutRepositoryError) {
            throw error;
        }

        if (error instanceof InventoryServiceError) {
            const conflictCodes = new Set([
                'INVENTORY_INSUFFICIENT_STOCK',
                'INSUFFICIENT_STOCK',
                'INVENTORY_BOOK_UNAVAILABLE',
                'BOOK_UNAVAILABLE',
                'INVENTORY_BOOK_NOT_FOUND',
                'BOOK_NOT_FOUND',
            ]);

            const isStockConflict =
                conflictCodes.has(error.code);

            const isUnavailable =
                error.statusCode === 503;

            const statusCode =
                isStockConflict
                    ? 409
                    : isUnavailable
                        ? 503
                        : 500;

            const checkoutError =
                new CheckoutRepositoryError(
                    isStockConflict
                        ? 'One or more books are no longer available in the requested quantity.'
                        : 'The order inventory could not be reserved.',

                    isStockConflict
                        ? 'CART_REQUIRES_REVIEW'
                        : isUnavailable
                            ? 'CHECKOUT_INTEGRATION_INCOMPLETE'
                            : 'CHECKOUT_INVENTORY_RESERVATION_FAILED',

                    statusCode,
                );

            checkoutError.cause = error;

            throw checkoutError;
        }

        const checkoutError =
            new CheckoutRepositoryError(
                'The order inventory operation failed.',
                'CHECKOUT_INVENTORY_RESERVATION_FAILED',
                500,
            );

        checkoutError.cause = error;

        throw checkoutError;
    }
}

export async function createOrderFromCheckout({
    cartId,

    owner,

    contact,

    address,

    couponCode = undefined,

    deliveryMethodId = undefined,

    deliveryMethodCode = undefined,

    expectedTotal,

    expectedCurrency,

    customerNotes = null,
}) {
    assertOrderRepositoryEnabled();

    const normalizedContact =
        normalizeCheckoutContact(
            contact,
        );

    const normalizedNotes =
        normalizeText(
            customerNotes,
            'customerNotes',
            CHECKOUT_REPOSITORY_LIMITS
                .MAX_CUSTOMER_NOTES_LENGTH,
        );

    if (
        expectedTotal === undefined
        || expectedCurrency === undefined
    ) {
        throw new CheckoutRepositoryError(
            'The previously reviewed checkout total and currency are required.',
            'INVALID_CHECKOUT_DATA',
            422,
        );
    }

    return withTransaction(
        async (transaction) => {
            const prepared =
                await prepareLockedCheckout(
                    transaction,
                    {
                        cartId,

                        owner,

                        couponCode,

                        deliveryMethodId,

                        deliveryMethodCode,
                    },
                );

            const normalizedAddress =
                normalizeCheckoutAddress(
                    address,
                    {
                        isPickup:
                            prepared.deliveryMethod
                                .isPickup,
                    },
                );

            assertExpectedCheckoutTotal(
                prepared.totals,

                expectedTotal,

                expectedCurrency,
            );

            /*
             * Do not bypass this guard.
             *
             * The existing schema and
             * repository do not yet provide
             * a complete inventory lifecycle.
             */

            assertOrderCreationIntegrations(
                prepared,
            );

            /*
             * Final pricing must be established before
             * order persistence.
             *
             * Inventory reservation is established after
             * order and order item insertion, but before
             * coupon redemption or cart conversion.
             */

            if (!prepared.finalPricingVerified) {
                throw new CheckoutRepositoryError(
                    'Verified final checkout pricing is required.',
                    'CHECKOUT_INTEGRATION_INCOMPLETE',
                    503,
                );
            }

            const createdOrder =
                await insertCheckoutOrder(
                    transaction,
                    {
                        prepared,

                        contact:
                            normalizedContact,

                        address:
                            normalizedAddress,

                        customerNotes:
                            normalizedNotes,
                    },
                );

            await insertCheckoutOrderItems(
                transaction,

                createdOrder.orderId,

                prepared.items,
            );

            /*
             * Reserve stock only after all order items
             * have been persisted.
             *
             * Any failure propagates to withTransaction
             * and prevents the order from being committed.
             */

            const inventoryReservation =
                await reserveCreatedCheckoutOrderInventory(
                    transaction,

                    createdOrder.orderId,
                );

            if (
                inventoryReservation.state !== 'reserved'
                || inventoryReservation.reservationCount < 1
            ) {
                throw new CheckoutRepositoryError(
                    'A complete inventory reservation is required.',
                    'CHECKOUT_INVENTORY_VERIFICATION_FAILED',
                    500,
                );
            }

            await redeemCheckoutCoupon(
                transaction,

                prepared.coupon,
            );

            await markCartConverted(
                transaction,

                prepared.cartId,

                prepared.owner,
            );

            const row =
                await transaction.queryOne(
                    `
                        ${ORDER_SELECT}

                        WHERE id = ?

                        LIMIT 1
                    `,
                    [
                        createdOrder.orderId,
                    ],
                );

            const order =
                mapCheckoutOrder(row);

            if (!order) {
                throw new CheckoutRepositoryError(
                    'The created order could not be retrieved.',
                    'ORDER_CREATION_FAILED',
                    500,
                );
            }

            const items =
                await listOrderItemsInternal(
                    order.id,

                    transaction,
                );

            return {
                ...order,

                items,

                created: true,

                paymentRequired:
                    order.totalMinorUnits > 0,

                paymentCreated: false,

                cartConverted: true,
            };
        },
        {
            isolationLevel:
                'READ COMMITTED',
        },
    );
}

/* =========================================================
   CHECKOUT CONFIRMATION DATA

   Only authenticated customer-owned
   order lookup is supported here.

   Guest confirmation requires a
   dedicated verification mechanism.
========================================================= */

export async function getCheckoutConfirmationData({
    customerId,

    orderId = null,

    orderNumber = null,
}) {
    if (customerId === null || customerId === undefined) {
        throw new CheckoutRepositoryError(
            'Verified customer access is required.',
            'AUTH_REQUIRED',
            401,
        );
    }

    const order =
        await findCustomerCheckoutOrder({
            customerId,

            orderId,

            orderNumber,
        });

    if (!order) {
        throw new CheckoutRepositoryError(
            'The order could not be found.',
            'ORDER_NOT_FOUND',
            404,
        );
    }

    return {
        order,

        paymentRequired:
            order.paymentStatus !== 'paid'
            && order.totalMinorUnits > 0,

        confirmed:
            [
                'confirmed',
                'processing',
                'shipped',
                'delivered',
            ].includes(order.status),

        paymentVerified:
            order.paymentStatus === 'paid',
    };
}

/* =========================================================
   CHECKOUT CONFIGURATION DATA

   Configuration only.

   This does not create a checkout
   session or initiate a payment.
========================================================= */

export function getCheckoutRepositoryConfiguration() {
    return {
        enabled:
            checkoutConfig.enabled,

        ordersEnabled:
            ordersConfig.enabled,

        cartEnabled:
            cartConfig.enabled,

        cartServerSyncEnabled:
            cartConfig.serverSyncEnabled,

        guestCheckoutEnabled:
            checkoutConfig.guestEnabled,

        requireTermsAcceptance:
            checkoutConfig.requireTermsAcceptance,

        couponsEnabled:
            couponsConfig.enabled,

        shippingEnabled:
            shippingConfig.enabled,

        shippingEstimatesEnabled:
            shippingConfig.estimatesEnabled,

        pickupEnabled:
            shippingConfig.pickupEnabled,

        pickupLocation:
            shippingConfig.pickupEnabled
                ? shippingConfig.pickupLocation
                : null,

        shippingCountry:
            shippingConfig.country,

        currency:
            CHECKOUT_REPOSITORY_LIMITS
                .DEFAULT_CURRENCY,

        paymentsEnabled:
            paymentsConfig.enabled,

        sandboxPaymentsEnabled:
            paymentsConfig.sandboxEnabled,

        realPaymentProcessingSupported:
            false,

        orderCreationReady:
            false,

        capabilities:
            CHECKOUT_INTEGRATION_CAPABILITIES,
    };
}

/* =========================================================
   DEFAULT REPOSITORY EXPORT
========================================================= */

const checkoutRepository = Object.freeze({
    /*
     * Configuration.
     */

    CHECKOUT_REPOSITORY_LIMITS,

    CHECKOUT_ORDER_STATUSES,

    CHECKOUT_PAYMENT_STATUSES,

    CHECKOUT_REPOSITORY_ERROR_CODES,

    CHECKOUT_INTEGRATION_CAPABILITIES,

    getCheckoutRepositoryConfiguration,

    /*
     * Feature guards.
     */

    assertCheckoutRepositoryEnabled,

    assertOrderRepositoryEnabled,

    /*
     * General helpers.
     */

    assertCheckoutMinorUnits,

    generateOrderNumber,

    /*
     * Cart integration.
     */

    findCheckoutCart,

    findActiveCheckoutCart,

    assertCheckoutCart,

    /*
     * Delivery integration.
     */

    findCheckoutDeliveryMethod,

    lockCheckoutDeliveryMethod,

    listCheckoutDeliveryMethods,

    assertCheckoutDeliveryMethod,

    /*
     * Coupon integration.
     */

    findCheckoutCoupon,

    lockCheckoutCoupon,

    calculateCheckoutCouponDiscount,

    validateCheckoutCoupon,

    /*
     * Authoritative pricing.
     */

    buildCheckoutItems,

    calculateCheckoutTotals,

    getCheckoutQuoteData,

    assertExpectedCheckoutTotal,

    /*
     * Checkout information.
     */

    normalizeCheckoutContact,

    normalizeCheckoutAddress,

    /*
     * Transactional order preparation.
     */

    prepareLockedCheckout,

    createOrderFromCheckout,

    /*
     * Confirmation.
     */

    findCustomerCheckoutOrder,

    getCheckoutConfirmationData,
});

export default checkoutRepository;
