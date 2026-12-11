import {
    createHash,
    randomBytes,
} from 'node:crypto';

import {
    execute,
    queryOne,
    queryMany,
    withTransaction,
} from '../../config/database.js';

import {
    cartConfig,
} from '../../config/env.js';

/* =========================================================
   SUE — CART REPOSITORY

   File:
   src/modules/cart/cart.repository.js

   Responsibilities:
   - Guest cart persistence
   - Customer cart persistence
   - Cart ownership
   - Cart expiration
   - Cart item persistence
   - Transactional cart mutations
   - Authoritative book pricing
   - Inventory validation
   - Guest cart merging
   - Coupon persistence
   - Delivery method persistence
   - Cart validation data
   - Checkout integration
========================================================= */

/* =========================================================
   REPOSITORY CONSTANTS
========================================================= */

export const CART_STATUSES = Object.freeze({
    ACTIVE: 'active',
    CONVERTED: 'converted',
    ABANDONED: 'abandoned',
});

export const CART_OWNER_TYPES = Object.freeze({
    GUEST: 'guest',
    CUSTOMER: 'customer',
});

export const CART_REPOSITORY_LIMITS = Object.freeze({
    DEFAULT_CURRENCY: 'KES',

    MAX_ITEM_QUANTITY:
        cartConfig.maxItemQuantity ?? 10,

    MAX_UNIQUE_ITEMS:
        cartConfig.maxUniqueItems ?? 100,

    DEFAULT_GUEST_EXPIRY_DAYS: 30,

    MAX_GUEST_EXPIRY_DAYS: 365,

    MAX_COUPON_CODE_LENGTH: 50,

    MAX_DELIVERY_CODE_LENGTH: 50,

    MAX_UNSIGNED_BIGINT:
        '18446744073709551615',

    GUEST_TOKEN_BYTES: 32,

    CLEANUP_BATCH_SIZE: 500,
});

const database = Object.freeze({
    execute,
    queryOne,
    queryMany,
});

/* =========================================================
   REPOSITORY ERROR
========================================================= */

export class CartRepositoryError extends Error {
    constructor(
        message,
        code = 'CART_REPOSITORY_ERROR',
        statusCode = 500,
        details = undefined,
    ) {
        super(message);

        this.name = 'CartRepositoryError';
        this.code = code;
        this.statusCode = statusCode;
        this.status = statusCode;
        this.details = details;
        this.isOperational = statusCode < 500;

        Error.captureStackTrace?.(
            this,
            CartRepositoryError,
        );
    }
}

/* =========================================================
   GENERAL NORMALIZATION
========================================================= */

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : '';
}

function normalizeId(
    value,
    field = 'id',
) {
    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        throw new CartRepositoryError(
            `Invalid ${field}.`,
            'INVALID_IDENTIFIER',
            422,
            { field },
        );
    }

    const identifier =
        String(value ?? '').trim();

    if (
        !/^[1-9]\d{0,19}$/.test(identifier)
        || BigInt(identifier) >
        BigInt(
            CART_REPOSITORY_LIMITS
                .MAX_UNSIGNED_BIGINT,
        )
    ) {
        throw new CartRepositoryError(
            `Invalid ${field}.`,
            'INVALID_IDENTIFIER',
            422,
            { field },
        );
    }

    return identifier;
}

function normalizeCurrency(
    value = CART_REPOSITORY_LIMITS.DEFAULT_CURRENCY,
) {
    const currency =
        normalizeText(value).toUpperCase();

    if (!/^[A-Z]{3}$/.test(currency)) {
        throw new CartRepositoryError(
            'Invalid cart currency.',
            'INVALID_CURRENCY',
            422,
        );
    }

    return currency;
}

function normalizeQuantity(value) {
    if (
        typeof value !== 'number'
        && typeof value !== 'string'
    ) {
        throw new CartRepositoryError(
            'Invalid item quantity.',
            'INVALID_QUANTITY',
            422,
        );
    }

    const quantity = Number(value);

    if (
        !Number.isSafeInteger(quantity)
        || quantity < 1
        || quantity >
        CART_REPOSITORY_LIMITS
            .MAX_ITEM_QUANTITY
    ) {
        throw new CartRepositoryError(
            'The requested quantity is invalid.',
            'INVALID_QUANTITY',
            422,
            {
                minimum: 1,

                maximum:
                    CART_REPOSITORY_LIMITS
                        .MAX_ITEM_QUANTITY,
            },
        );
    }

    return quantity;
}

function normalizeBoolean(value) {
    return (
        value === true
        || value === 1
        || value === '1'
    );
}

function normalizeDate(value) {
    if (!value) {
        return null;
    }

    if (value instanceof Date) {
        return Number.isNaN(value.getTime())
            ? null
            : value.toISOString();
    }

    const text = String(value);

    const normalized =
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/
            .test(text)
            ? `${text.replace(' ', 'T')}Z`
            : text;

    const date = new Date(normalized);

    return Number.isNaN(date.getTime())
        ? null
        : date.toISOString();
}

function normalizeCouponCode(value) {
    const code =
        normalizeText(value).toUpperCase();

    if (
        !code
        || code.length >
        CART_REPOSITORY_LIMITS
            .MAX_COUPON_CODE_LENGTH
        || !/^[A-Z0-9_-]+$/.test(code)
    ) {
        throw new CartRepositoryError(
            'Invalid coupon code.',
            'INVALID_COUPON_CODE',
            422,
        );
    }

    return code;
}

function normalizeDeliveryCode(value) {
    const code = normalizeText(value);

    if (
        !code
        || code.length >
        CART_REPOSITORY_LIMITS
            .MAX_DELIVERY_CODE_LENGTH
    ) {
        throw new CartRepositoryError(
            'Invalid delivery method code.',
            'INVALID_DELIVERY_METHOD',
            422,
        );
    }

    return code;
}

/* =========================================================
   MONEY HELPERS

   Use integer minor units for internal
   arithmetic rather than repeatedly
   multiplying floating-point amounts.

   Current database monetary columns
   use DECIMAL(12,2).
========================================================= */

export function moneyToMinorUnits(value) {
    const text = String(value ?? '');

    if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
        throw new CartRepositoryError(
            'Invalid monetary value.',
            'INVALID_MONETARY_VALUE',
            500,
        );
    }

    const [whole, fraction = ''] =
        text.split('.');

    const minorUnits =
        BigInt(whole) * 100n
        + BigInt(fraction.padEnd(2, '0'));

    if (
        minorUnits >
        BigInt(Number.MAX_SAFE_INTEGER)
    ) {
        throw new CartRepositoryError(
            'Monetary value exceeds supported limits.',
            'MONETARY_VALUE_OVERFLOW',
            500,
        );
    }

    return Number(minorUnits);
}

export function minorUnitsToMoney(value) {
    if (
        !Number.isSafeInteger(value)
        || value < 0
    ) {
        throw new CartRepositoryError(
            'Invalid monetary minor units.',
            'INVALID_MONETARY_VALUE',
            500,
        );
    }

    return value / 100;
}

function multiplyMoney(
    minorUnits,
    quantity,
) {
    const total =
        minorUnits * quantity;

    if (!Number.isSafeInteger(total)) {
        throw new CartRepositoryError(
            'Cart monetary value exceeds supported limits.',
            'CART_TOTAL_OVERFLOW',
            500,
        );
    }

    return total;
}

/* =========================================================
   GUEST TOKEN MANAGEMENT

   Only token hashes are persisted.

   Raw guest tokens must remain within
   trusted server-side session handling.
========================================================= */

export function generateGuestCartToken() {
    return randomBytes(
        CART_REPOSITORY_LIMITS
            .GUEST_TOKEN_BYTES,
    ).toString('hex');
}

export function hashGuestCartToken(token) {
    if (
        typeof token !== 'string'
        || !/^[a-f0-9]{64}$/.test(token)
    ) {
        throw new CartRepositoryError(
            'Invalid guest cart credentials.',
            'INVALID_GUEST_CART_TOKEN',
            401,
        );
    }

    return createHash('sha256')
        .update(token, 'utf8')
        .digest('hex');
}

function normalizeGuestTokenHash(value) {
    if (
        typeof value !== 'string'
        || !/^[a-f0-9]{64}$/.test(value)
    ) {
        throw new CartRepositoryError(
            'Invalid guest cart credentials.',
            'INVALID_GUEST_CART_TOKEN_HASH',
            401,
        );
    }

    return value;
}

/* =========================================================
   CART OWNERSHIP

   Owner information must originate
   from authenticated customer context
   or trusted guest session context.

   Never construct ownership directly
   from arbitrary request body fields.
========================================================= */

export function normalizeCartOwner(owner) {
    if (
        !owner
        || typeof owner !== 'object'
        || Array.isArray(owner)
    ) {
        throw new CartRepositoryError(
            'Cart ownership is required.',
            'CART_OWNER_REQUIRED',
            401,
        );
    }

    const hasCustomer =
        owner.customerId != null;

    const hasGuest =
        owner.guestTokenHash != null;

    if (hasCustomer === hasGuest) {
        throw new CartRepositoryError(
            'Invalid cart ownership.',
            'INVALID_CART_OWNER',
            401,
        );
    }

    if (hasCustomer) {
        return {
            type: CART_OWNER_TYPES.CUSTOMER,

            customerId:
                normalizeId(
                    owner.customerId,
                    'customerId',
                ),

            guestTokenHash: null,
        };
    }

    return {
        type: CART_OWNER_TYPES.GUEST,

        customerId: null,

        guestTokenHash:
            normalizeGuestTokenHash(
                owner.guestTokenHash,
            ),
    };
}

function buildOwnerCondition(
    owner,
    alias = 'c',
) {
    const normalized =
        normalizeCartOwner(owner);

    if (
        normalized.type
        === CART_OWNER_TYPES.CUSTOMER
    ) {
        return {
            condition:
                `${alias}.customer_id = ?
                 AND ${alias}.guest_token_hash IS NULL`,

            parameters: [
                normalized.customerId,
            ],
        };
    }

    return {
        condition:
            `${alias}.guest_token_hash = ?
             AND ${alias}.customer_id IS NULL`,

        parameters: [
            normalized.guestTokenHash,
        ],
    };
}

/* =========================================================
   CART EXPIRATION
========================================================= */

function normalizeGuestExpiryDays(
    value =
    CART_REPOSITORY_LIMITS
        .DEFAULT_GUEST_EXPIRY_DAYS,
) {
    const days = Number(value);

    if (
        !Number.isInteger(days)
        || days < 1
        || days >
        CART_REPOSITORY_LIMITS
            .MAX_GUEST_EXPIRY_DAYS
    ) {
        throw new CartRepositoryError(
            'Invalid guest cart expiration.',
            'INVALID_CART_EXPIRATION',
            422,
        );
    }

    return days;
}

const ACTIVE_CART_CONDITION = `
    c.status = 'active'
    AND (
        c.expires_at IS NULL
        OR c.expires_at > UTC_TIMESTAMP()
    )
`;

/* =========================================================
   SQL SELECT DEFINITIONS
========================================================= */

const CART_SELECT = `
    SELECT
        CAST(c.id AS CHAR) AS id,
        CAST(c.customer_id AS CHAR) AS customer_id,
        c.currency,
        c.coupon_code,
        CAST(c.delivery_method_id AS CHAR)
            AS delivery_method_id,
        c.status,
        c.expires_at,
        c.created_at,
        c.updated_at
    FROM carts c
`;

const CART_ITEM_SELECT = `
    SELECT
        CAST(ci.id AS CHAR) AS id,
        CAST(ci.cart_id AS CHAR) AS cart_id,
        CAST(ci.book_id AS CHAR) AS book_id,
        ci.quantity,
        ci.created_at AS added_at,
        ci.updated_at,

        b.title,
        b.slug,
        b.author,
        b.isbn,
        b.format,
        b.language,
        b.cover_image,
        b.currency,
        b.stock_quantity,
        b.status AS book_status,

        CAST(b.price AS CHAR) AS price,
        CAST(b.compare_at_price AS CHAR)
            AS compare_at_price,

        bc.name AS category_name

    FROM cart_items ci

    INNER JOIN books b
        ON b.id = ci.book_id

    LEFT JOIN book_categories bc
        ON bc.id = b.category_id
`;

const CART_BOOK_SELECT = `
    SELECT
        CAST(b.id AS CHAR) AS id,
        b.title,
        b.slug,
        b.author,
        b.isbn,
        b.format,
        b.language,
        b.cover_image,
        b.currency,
        b.stock_quantity,
        b.status,

        CAST(b.price AS CHAR) AS price,
        CAST(b.compare_at_price AS CHAR)
            AS compare_at_price

    FROM books b
`;

const COUPON_SELECT = `
    SELECT
        CAST(cp.id AS CHAR) AS id,
        cp.code,
        cp.description,
        cp.discount_type,

        CAST(cp.discount_value AS CHAR)
            AS discount_value,

        CAST(cp.minimum_order_amount AS CHAR)
            AS minimum_order_amount,

        cp.usage_limit,
        cp.used_count,
        cp.starts_at,
        cp.expires_at,
        cp.is_active,
        cp.created_at,
        cp.updated_at,

        CASE
            WHEN cp.is_active = TRUE
                AND (
                    cp.starts_at IS NULL
                    OR cp.starts_at <= UTC_TIMESTAMP()
                )
                AND (
                    cp.expires_at IS NULL
                    OR cp.expires_at > UTC_TIMESTAMP()
                )
                AND (
                    cp.usage_limit IS NULL
                    OR cp.used_count < cp.usage_limit
                )
            THEN 1
            ELSE 0
        END AS is_currently_available

    FROM coupons cp
`;

const DELIVERY_SELECT = `
    SELECT
        CAST(dm.id AS CHAR) AS id,
        dm.name,
        dm.code,
        dm.description,

        CAST(dm.price AS CHAR) AS price,

        dm.currency,
        dm.estimated_delivery,
        dm.is_pickup,
        dm.is_active,
        dm.sort_order,
        dm.created_at,
        dm.updated_at

    FROM delivery_methods dm
`;

/* =========================================================
   CART ROW MAPPING
========================================================= */

function mapCartRow(row) {
    if (!row) {
        return null;
    }

    const id = String(row.id);

    const customerId =
        row.customer_id == null
            ? null
            : String(row.customer_id);

    return {
        id,
        cartId: id,

        customerId,

        ownerType:
            customerId === null
                ? CART_OWNER_TYPES.GUEST
                : CART_OWNER_TYPES.CUSTOMER,

        isGuest: customerId === null,

        currency: row.currency,

        couponCode:
            row.coupon_code ?? null,

        deliveryMethodId:
            row.delivery_method_id == null
                ? null
                : String(row.delivery_method_id),

        status: row.status,

        expiresAt:
            normalizeDate(row.expires_at),

        createdAt:
            normalizeDate(row.created_at),

        updatedAt:
            normalizeDate(row.updated_at),
    };
}

/* =========================================================
   BOOK ROW MAPPING
========================================================= */

function mapBookRow(row) {
    if (!row) {
        return null;
    }

    const stockQuantity =
        Number(row.stock_quantity);

    const priceMinorUnits =
        moneyToMinorUnits(row.price);

    const originalPriceMinorUnits =
        row.compare_at_price == null
            ? null
            : moneyToMinorUnits(
                row.compare_at_price,
            );

    const isAvailable =
        row.status === 'published'
        && stockQuantity > 0;

    return {
        id: String(row.id),

        title: row.title,
        slug: row.slug,
        author: row.author,
        isbn: row.isbn ?? null,
        format: row.format ?? null,
        language: row.language,

        image:
            row.cover_image ?? '',

        coverImage:
            row.cover_image ?? '',

        price:
            minorUnitsToMoney(
                priceMinorUnits,
            ),

        priceDecimal:
            String(row.price),

        priceMinorUnits,

        originalPrice:
            originalPriceMinorUnits !== null
                && originalPriceMinorUnits >
                priceMinorUnits
                ? minorUnitsToMoney(
                    originalPriceMinorUnits,
                )
                : null,

        currency: row.currency,

        stockQuantity,

        maximumQuantity:
            isAvailable
                ? Math.min(
                    stockQuantity,

                    CART_REPOSITORY_LIMITS
                        .MAX_ITEM_QUANTITY,
                )
                : 0,

        status: row.status,

        inStock: isAvailable,
        isAvailable,
    };
}

/* =========================================================
   CART ITEM ROW MAPPING
========================================================= */

function mapCartItemRow(row) {
    if (!row) {
        return null;
    }

    const quantity =
        Number(row.quantity);

    const stockQuantity =
        Number(row.stock_quantity);

    const priceMinorUnits =
        moneyToMinorUnits(row.price);

    const compareAtMinorUnits =
        row.compare_at_price == null
            ? null
            : moneyToMinorUnits(
                row.compare_at_price,
            );

    const originalPriceMinorUnits =
        compareAtMinorUnits !== null
            && compareAtMinorUnits > priceMinorUnits
            ? compareAtMinorUnits
            : null;

    const isAvailable =
        row.book_status === 'published'
        && stockQuantity > 0;

    const maximumQuantity =
        isAvailable
            ? Math.min(
                stockQuantity,

                CART_REPOSITORY_LIMITS
                    .MAX_ITEM_QUANTITY,
            )
            : 0;

    const lineSubtotalMinorUnits =
        multiplyMoney(
            priceMinorUnits,
            quantity,
        );

    const lineSavingsMinorUnits =
        originalPriceMinorUnits === null
            ? 0
            : multiplyMoney(
                originalPriceMinorUnits
                - priceMinorUnits,

                quantity,
            );

    return {
        id: String(row.id),

        cartItemId:
            String(row.id),

        cartId:
            String(row.cart_id),

        bookId:
            String(row.book_id),

        title: row.title,
        slug: row.slug,
        author: row.author,

        category:
            row.category_name ?? '',

        format:
            row.format ?? '',

        language:
            row.language ?? '',

        isbn:
            row.isbn ?? null,

        sku: null,

        image:
            row.cover_image ?? '',

        coverImage:
            row.cover_image ?? '',

        currency:
            row.currency,

        price:
            minorUnitsToMoney(
                priceMinorUnits,
            ),

        unitPrice:
            minorUnitsToMoney(
                priceMinorUnits,
            ),

        priceDecimal:
            String(row.price),

        priceMinorUnits,

        originalPrice:
            originalPriceMinorUnits === null
                ? null
                : minorUnitsToMoney(
                    originalPriceMinorUnits,
                ),

        quantity,

        stockQuantity,
        maximumQuantity,

        inStock: isAvailable,
        isAvailable,

        hasInvalidQuantity:
            quantity > maximumQuantity,

        lineSubtotal:
            minorUnitsToMoney(
                lineSubtotalMinorUnits,
            ),

        lineTotal:
            minorUnitsToMoney(
                lineSubtotalMinorUnits,
            ),

        lineSavings:
            minorUnitsToMoney(
                lineSavingsMinorUnits,
            ),

        lineSubtotalMinorUnits,
        lineSavingsMinorUnits,

        status:
            row.book_status,

        addedAt:
            normalizeDate(row.added_at),

        updatedAt:
            normalizeDate(row.updated_at),
    };
}

/* =========================================================
   COUPON ROW MAPPING
========================================================= */

function mapCouponRow(row) {
    if (!row) {
        return null;
    }

    return {
        id: String(row.id),

        code: row.code,

        description:
            row.description ?? '',

        type:
            row.discount_type,

        discountType:
            row.discount_type,

        value:
            Number(row.discount_value),

        discountValue:
            Number(row.discount_value),

        discountValueDecimal:
            String(row.discount_value),

        minimumOrderAmount:
            Number(row.minimum_order_amount),

        minimumOrderMinorUnits:
            moneyToMinorUnits(
                row.minimum_order_amount,
            ),

        usageLimit:
            row.usage_limit == null
                ? null
                : Number(row.usage_limit),

        usedCount:
            Number(row.used_count),

        startsAt:
            normalizeDate(row.starts_at),

        expiresAt:
            normalizeDate(row.expires_at),

        isActive:
            normalizeBoolean(row.is_active),

        isCurrentlyAvailable:
            normalizeBoolean(
                row.is_currently_available,
            ),

        createdAt:
            normalizeDate(row.created_at),

        updatedAt:
            normalizeDate(row.updated_at),
    };
}

/* =========================================================
   DELIVERY METHOD ROW MAPPING
========================================================= */

function mapDeliveryMethodRow(row) {
    if (!row) {
        return null;
    }

    const priceMinorUnits =
        moneyToMinorUnits(row.price);

    return {
        id: String(row.id),

        name: row.name,
        code: row.code,

        description:
            row.description ?? '',

        price:
            minorUnitsToMoney(
                priceMinorUnits,
            ),

        priceDecimal:
            String(row.price),

        priceMinorUnits,

        currency: row.currency,

        estimatedDelivery:
            row.estimated_delivery ?? null,

        isPickup:
            normalizeBoolean(row.is_pickup),

        isActive:
            normalizeBoolean(row.is_active),

        sortOrder:
            Number(row.sort_order),

        createdAt:
            normalizeDate(row.created_at),

        updatedAt:
            normalizeDate(row.updated_at),
    };
}

/* =========================================================
   CUSTOMER OWNERSHIP LOCK

   Serializes customer cart creation
   and mutations through this module.

   The current schema does not enforce
   a unique active cart per customer.
========================================================= */

async function lockActiveCustomer(
    transaction,
    customerId,
) {
    const id =
        normalizeId(
            customerId,
            'customerId',
        );

    const customer =
        await transaction.queryOne(
            `
                SELECT
                    CAST(id AS CHAR) AS id,
                    status
                FROM customers
                WHERE id = ?
                FOR UPDATE
            `,
            [id],
        );

    if (
        !customer
        || customer.status !== 'active'
    ) {
        throw new CartRepositoryError(
            'The customer account is unavailable.',
            'CUSTOMER_ACCOUNT_UNAVAILABLE',
            403,
        );
    }

    return customer;
}

/* =========================================================
   FIND ACTIVE CARTS
========================================================= */

async function findActiveCartInternal(
    owner,
    executor,
    {
        lock = false,
    } = {},
) {
    const {
        condition,
        parameters,
    } = buildOwnerCondition(owner);

    const rows =
        await executor.queryMany(
            `
                ${CART_SELECT}

                WHERE ${condition}

                AND ${ACTIVE_CART_CONDITION}

                ORDER BY c.id DESC

                LIMIT 2

                ${lock ? 'FOR UPDATE' : ''}
            `,
            parameters,
        );

    if (rows.length > 1) {
        throw new CartRepositoryError(
            'Multiple active carts require reconciliation.',
            'DUPLICATE_ACTIVE_CARTS',
            409,
        );
    }

    return mapCartRow(
        rows[0] ?? null,
    );
}

export async function findActiveCart(
    owner,
) {
    return findActiveCartInternal(
        owner,
        database,
    );
}

export async function findActiveCustomerCart(
    customerId,
) {
    return findActiveCart({
        customerId,
    });
}

export async function findActiveGuestCart(
    guestTokenHash,
) {
    return findActiveCart({
        guestTokenHash,
    });
}

/* =========================================================
   FIND CART BY ID AND OWNER
========================================================= */

async function findOwnedCartInternal(
    cartId,
    owner,
    executor,
    {
        activeOnly = true,
        lock = false,
    } = {},
) {
    const id =
        normalizeId(cartId, 'cartId');

    const {
        condition,
        parameters,
    } = buildOwnerCondition(owner);

    const row =
        await executor.queryOne(
            `
                ${CART_SELECT}

                WHERE c.id = ?

                AND ${condition}

                ${activeOnly
        ? `AND ${ACTIVE_CART_CONDITION}`
        : ''
}

                LIMIT 1

                ${lock ? 'FOR UPDATE' : ''}
            `,
            [
                id,
                ...parameters,
            ],
        );

    return mapCartRow(row);
}

export async function findCartById(
    cartId,
    owner,
) {
    return findOwnedCartInternal(
        cartId,
        owner,
        database,
    );
}

async function requireOwnedCart(
    cartId,
    owner,
    executor,
    {
        lock = false,
    } = {},
) {
    const cart =
        await findOwnedCartInternal(
            cartId,
            owner,
            executor,
            { lock },
        );

    if (!cart) {
        throw new CartRepositoryError(
            'The shopping cart could not be found.',
            'CART_NOT_FOUND',
            404,
        );
    }

    return cart;
}

/* =========================================================
   CART MUTATION TRANSACTION

   Lock order:
   1. Customer account, when applicable
   2. Parent cart
   3. Book and cart item records

   Every cart mutation must use the
   same parent-cart locking convention.
========================================================= */

async function withOwnedCartTransaction(
    cartId,
    owner,
    callback,
) {
    const normalizedOwner =
        normalizeCartOwner(owner);

    return withTransaction(
        async (transaction) => {
            if (
                normalizedOwner.type
                === CART_OWNER_TYPES.CUSTOMER
            ) {
                await lockActiveCustomer(
                    transaction,

                    normalizedOwner.customerId,
                );
            }

            const cart =
                await requireOwnedCart(
                    cartId,
                    normalizedOwner,
                    transaction,
                    {
                        lock: true,
                    },
                );

            return callback(
                transaction,
                cart,
                normalizedOwner,
            );
        },
        {
            isolationLevel: 'READ COMMITTED',
        },
    );
}

/* =========================================================
   CREATE CUSTOMER CART

   Customer cart creation is serialized
   using the customer account row.
========================================================= */

async function getOrCreateCustomerCartInternal(
    transaction,
    customerId,
    currency,
) {
    const owner = normalizeCartOwner({
        customerId,
    });

    await lockActiveCustomer(
        transaction,
        owner.customerId,
    );

    await transaction.execute(
        `
            UPDATE carts

            SET
                status = 'abandoned',
                updated_at = UTC_TIMESTAMP()

            WHERE customer_id = ?

            AND status = 'active'

            AND expires_at IS NOT NULL

            AND expires_at <= UTC_TIMESTAMP()
        `,
        [owner.customerId],
    );

    const existing =
        await findActiveCartInternal(
            owner,
            transaction,
            {
                lock: true,
            },
        );

    if (existing) {
        return {
            cart: existing,
            created: false,
        };
    }

    await transaction.execute(
        `
            INSERT INTO carts (
                customer_id,
                guest_token_hash,
                currency,
                status,
                expires_at
            )
            VALUES (
                ?,
                NULL,
                ?,
                'active',
                NULL
            )
        `,
        [
            owner.customerId,
            currency,
        ],
    );

    const cart =
        await findActiveCartInternal(
            owner,
            transaction,
            {
                lock: true,
            },
        );

    if (!cart) {
        throw new CartRepositoryError(
            'The customer cart could not be created.',
            'CART_CREATION_FAILED',
            500,
        );
    }

    return {
        cart,
        created: true,
    };
}

export async function getOrCreateCustomerCart(
    customerId,
    {
        currency =
        CART_REPOSITORY_LIMITS
            .DEFAULT_CURRENCY,
    } = {},
) {
    const resolvedCurrency =
        normalizeCurrency(currency);

    return withTransaction(
        (transaction) =>
            getOrCreateCustomerCartInternal(
                transaction,
                customerId,
                resolvedCurrency,
            ),

        {
            isolationLevel: 'READ COMMITTED',
        },
    );
}

/* =========================================================
   CREATE GUEST CART

   A unique token is generated by the
   server for each new guest cart.

   Never reactivate an abandoned or
   converted guest cart using its
   previous credentials.
========================================================= */

export async function createGuestCart({
    currency =
    CART_REPOSITORY_LIMITS
        .DEFAULT_CURRENCY,

    expiryDays =
    CART_REPOSITORY_LIMITS
        .DEFAULT_GUEST_EXPIRY_DAYS,
} = {}) {
    const resolvedCurrency =
        normalizeCurrency(currency);

    const days =
        normalizeGuestExpiryDays(expiryDays);

    const guestToken =
        generateGuestCartToken();

    const guestTokenHash =
        hashGuestCartToken(guestToken);

    const owner = {
        guestTokenHash,
    };

    return withTransaction(
        async (transaction) => {
            await transaction.execute(
                `
                    INSERT INTO carts (
                        customer_id,
                        guest_token_hash,
                        currency,
                        status,
                        expires_at
                    )

                    VALUES (
                        NULL,
                        ?,
                        ?,
                        'active',
                        DATE_ADD(
                            UTC_TIMESTAMP(),
                            INTERVAL ? DAY
                        )
                    )
                `,
                [
                    guestTokenHash,
                    resolvedCurrency,
                    days,
                ],
            );

            const cart =
                await findActiveCartInternal(
                    owner,
                    transaction,
                    {
                        lock: true,
                    },
                );

            if (!cart) {
                throw new CartRepositoryError(
                    'The guest cart could not be created.',
                    'CART_CREATION_FAILED',
                    500,
                );
            }

            return {
                cart,

                created: true,

                /*
                 * Internal session credentials.
                 * Do not serialize these fields
                 * into a public API response.
                 */

                guestToken,
                guestTokenHash,
            };
        },
        {
            isolationLevel: 'READ COMMITTED',
        },
    );
}

/* =========================================================
   GET OR CREATE GUEST CART

   Existing credentials must originate
   from trusted server session state.

   Missing or expired credentials
   result in a new guest cart.
========================================================= */

export async function getOrCreateGuestCart({
    guestTokenHash = null,

    currency =
    CART_REPOSITORY_LIMITS
        .DEFAULT_CURRENCY,

    expiryDays =
    CART_REPOSITORY_LIMITS
        .DEFAULT_GUEST_EXPIRY_DAYS,
} = {}) {
    if (guestTokenHash !== null) {
        const existing =
            await findActiveGuestCart(
                guestTokenHash,
            );

        if (existing) {
            return {
                cart: existing,
                created: false,
                guestTokenHash,
            };
        }
    }

    return createGuestCart({
        currency,
        expiryDays,
    });
}

/* =========================================================
   CART TIMESTAMP MANAGEMENT
========================================================= */

async function touchCartInternal(
    transaction,
    cartId,
) {
    await transaction.execute(
        `
            UPDATE carts

            SET updated_at = UTC_TIMESTAMP()

            WHERE id = ?

            AND status = 'active'
        `,
        [cartId],
    );
}

export async function refreshGuestCartExpiration(
    cartId,
    guestTokenHash,
    expiryDays =
    CART_REPOSITORY_LIMITS
        .DEFAULT_GUEST_EXPIRY_DAYS,
) {
    const days =
        normalizeGuestExpiryDays(expiryDays);

    const owner = {
        guestTokenHash,
    };

    return withOwnedCartTransaction(
        cartId,
        owner,

        async (transaction, cart) => {
            await transaction.execute(
                `
                    UPDATE carts

                    SET
                        expires_at = DATE_ADD(
                            UTC_TIMESTAMP(),
                            INTERVAL ? DAY
                        ),

                        updated_at = UTC_TIMESTAMP()

                    WHERE id = ?

                    AND status = 'active'
                `,
                [
                    days,
                    cart.id,
                ],
            );

            return requireOwnedCart(
                cart.id,
                owner,
                transaction,
            );
        },
    );
}

/* =========================================================
   BOOK LOOKUP FOR CART OPERATIONS
========================================================= */

async function findCartBookInternal(
    bookId,
    executor,
    {
        lock = false,
    } = {},
) {
    const id =
        normalizeId(bookId, 'bookId');

    const row =
        await executor.queryOne(
            `
                ${CART_BOOK_SELECT}

                WHERE b.id = ?

                LIMIT 1

                ${lock ? 'FOR UPDATE' : ''}
            `,
            [id],
        );

    return mapBookRow(row);
}

export async function findCartBook(
    bookId,
) {
    return findCartBookInternal(
        bookId,
        database,
    );
}

/* =========================================================
   BOOK PURCHASABILITY VALIDATION
========================================================= */

function assertBookPurchasable(
    book,
    quantity,
    currency,
) {
    if (
        !book
        || book.status !== 'published'
    ) {
        throw new CartRepositoryError(
            'This book is currently unavailable.',
            'BOOK_UNAVAILABLE',
            409,
        );
    }

    if (book.currency !== currency) {
        throw new CartRepositoryError(
            'The book currency does not match the cart currency.',
            'CART_CURRENCY_MISMATCH',
            409,
            {
                bookId: book.id,
                bookCurrency: book.currency,
                cartCurrency: currency,
            },
        );
    }

    if (
        quantity > book.maximumQuantity
        || !book.isAvailable
    ) {
        throw new CartRepositoryError(
            'The requested quantity is unavailable.',
            'INSUFFICIENT_STOCK',
            409,
            {
                bookId: book.id,

                requestedQuantity:
                    quantity,

                availableQuantity:
                    book.stockQuantity,

                maximumQuantity:
                    book.maximumQuantity,
            },
        );
    }
}

/* =========================================================
   CART ITEM QUERIES
========================================================= */

async function listCartItemsInternal(
    cartId,
    executor,
) {
    const rows =
        await executor.queryMany(
            `
                ${CART_ITEM_SELECT}

                WHERE ci.cart_id = ?

                ORDER BY
                    ci.created_at ASC,
                    ci.id ASC
            `,
            [cartId],
        );

    return rows.map(
        mapCartItemRow,
    );
}

export async function listCartItems(
    cartId,
    owner,
) {
    return withTransaction(
        async (transaction) => {
            const cart =
                await requireOwnedCart(
                    cartId,
                    owner,
                    transaction,
                );

            return listCartItemsInternal(
                cart.id,
                transaction,
            );
        },
        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

async function findCartItemInternal(
    cartId,
    itemId,
    executor,
) {
    const id =
        normalizeId(
            itemId,
            'cartItemId',
        );

    const row =
        await executor.queryOne(
            `
                ${CART_ITEM_SELECT}

                WHERE ci.cart_id = ?

                AND ci.id = ?

                LIMIT 1
            `,
            [
                cartId,
                id,
            ],
        );

    return mapCartItemRow(row);
}

export async function findCartItemById(
    cartId,
    itemId,
    owner,
) {
    return withTransaction(
        async (transaction) => {
            const cart =
                await requireOwnedCart(
                    cartId,
                    owner,
                    transaction,
                );

            return findCartItemInternal(
                cart.id,
                itemId,
                transaction,
            );
        },
        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

async function findCartItemByBookInternal(
    cartId,
    bookId,
    executor,
) {
    const row =
        await executor.queryOne(
            `
                ${CART_ITEM_SELECT}

                WHERE ci.cart_id = ?

                AND ci.book_id = ?

                LIMIT 1
            `,
            [
                cartId,
                bookId,
            ],
        );

    return mapCartItemRow(row);
}

export async function findCartItemByBookId(
    cartId,
    bookId,
    owner,
) {
    const id =
        normalizeId(bookId, 'bookId');

    return withTransaction(
        async (transaction) => {
            const cart =
                await requireOwnedCart(
                    cartId,
                    owner,
                    transaction,
                );

            return findCartItemByBookInternal(
                cart.id,
                id,
                transaction,
            );
        },
        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

/* =========================================================
   CART ITEM COUNT
========================================================= */

async function countCartItemsInternal(
    cartId,
    executor,
) {
    const row =
        await executor.queryOne(
            `
                SELECT
                    COUNT(*) AS unique_items,

                    COALESCE(
                        SUM(quantity),
                        0
                    ) AS total_quantity

                FROM cart_items

                WHERE cart_id = ?
            `,
            [cartId],
        );

    return {
        uniqueItems:
            Number(row?.unique_items ?? 0),

        totalQuantity:
            Number(row?.total_quantity ?? 0),
    };
}

export async function countCartItems(
    cartId,
    owner,
) {
    return withTransaction(
        async (transaction) => {
            const cart =
                await requireOwnedCart(
                    cartId,
                    owner,
                    transaction,
                );

            return countCartItemsInternal(
                cart.id,
                transaction,
            );
        },
        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

async function assertCartItemCapacity(
    cartId,
    executor,
) {
    const counts =
        await countCartItemsInternal(
            cartId,
            executor,
        );

    if (
        counts.uniqueItems >=
        CART_REPOSITORY_LIMITS
            .MAX_UNIQUE_ITEMS
    ) {
        throw new CartRepositoryError(
            'The cart contains too many distinct books.',
            'CART_LIMIT_REACHED',
            409,
            {
                maximum:
                    CART_REPOSITORY_LIMITS
                        .MAX_UNIQUE_ITEMS,
            },
        );
    }
}

/* =========================================================
   INTERNAL ADD ITEM OPERATION

   Must be called only while holding
   the parent cart lock.

   Existing book quantities are
   incremented rather than duplicated.
========================================================= */

async function addCartItemInternal(
    transaction,
    cart,
    bookId,
    quantity,
) {
    const id =
        normalizeId(bookId, 'bookId');

    const requestedQuantity =
        normalizeQuantity(quantity);

    const book =
        await findCartBookInternal(
            id,
            transaction,
            {
                lock: true,
            },
        );

    const existing =
        await findCartItemByBookInternal(
            cart.id,
            id,
            transaction,
        );

    const combinedQuantity =
        normalizeQuantity(
            (existing?.quantity ?? 0)
            + requestedQuantity,
        );

    assertBookPurchasable(
        book,
        combinedQuantity,
        cart.currency,
    );

    if (existing) {
        await transaction.execute(
            `
                UPDATE cart_items

                SET
                    quantity = ?,

                    updated_at = UTC_TIMESTAMP()

                WHERE id = ?

                AND cart_id = ?
            `,
            [
                combinedQuantity,
                existing.id,
                cart.id,
            ],
        );
    } else {
        await assertCartItemCapacity(
            cart.id,
            transaction,
        );

        await transaction.execute(
            `
                INSERT INTO cart_items (
                    cart_id,
                    book_id,
                    quantity
                )
                VALUES (?, ?, ?)
            `,
            [
                cart.id,
                id,
                combinedQuantity,
            ],
        );
    }

    await touchCartInternal(
        transaction,
        cart.id,
    );

    const item =
        await findCartItemByBookInternal(
            cart.id,
            id,
            transaction,
        );

    if (!item) {
        throw new CartRepositoryError(
            'The cart item could not be saved.',
            'CART_ITEM_SAVE_FAILED',
            500,
        );
    }

    return item;
}

/* =========================================================
   ADD CART ITEM
========================================================= */

export async function addCartItem({
    cartId,
    owner,
    bookId,
    quantity = 1,
} = {}) {
    return withOwnedCartTransaction(
        cartId,
        owner,

        (transaction, cart) =>
            addCartItemInternal(
                transaction,
                cart,
                bookId,
                quantity,
            ),
    );
}

/* =========================================================
   UPDATE CART ITEM QUANTITY

   Quantity is replaced, not added.

   Quantity zero is not supported.
   Use removeCartItem instead.
========================================================= */

export async function updateCartItem({
    cartId,
    owner,
    itemId,
    quantity,
} = {}) {
    const id =
        normalizeId(
            itemId,
            'cartItemId',
        );

    const resolvedQuantity =
        normalizeQuantity(quantity);

    return withOwnedCartTransaction(
        cartId,
        owner,

        async (transaction, cart) => {
            const existing =
                await findCartItemInternal(
                    cart.id,
                    id,
                    transaction,
                );

            if (!existing) {
                throw new CartRepositoryError(
                    'The cart item could not be found.',
                    'CART_ITEM_NOT_FOUND',
                    404,
                );
            }

            const book =
                await findCartBookInternal(
                    existing.bookId,
                    transaction,
                    {
                        lock: true,
                    },
                );

            assertBookPurchasable(
                book,
                resolvedQuantity,
                cart.currency,
            );

            await transaction.execute(
                `
                    UPDATE cart_items

                    SET
                        quantity = ?,

                        updated_at = UTC_TIMESTAMP()

                    WHERE id = ?

                    AND cart_id = ?
                `,
                [
                    resolvedQuantity,
                    id,
                    cart.id,
                ],
            );

            await touchCartInternal(
                transaction,
                cart.id,
            );

            return findCartItemInternal(
                cart.id,
                id,
                transaction,
            );
        },
    );
}

/* =========================================================
   REMOVE CART ITEM

   An item can be removed even when
   its associated book is unavailable.
========================================================= */

export async function removeCartItem({
    cartId,
    owner,
    itemId,
} = {}) {
    const id =
        normalizeId(
            itemId,
            'cartItemId',
        );

    return withOwnedCartTransaction(
        cartId,
        owner,

        async (transaction, cart) => {
            const result =
                await transaction.execute(
                    `
                        DELETE FROM cart_items

                        WHERE id = ?

                        AND cart_id = ?
                    `,
                    [
                        id,
                        cart.id,
                    ],
                );

            const removed =
                Number(result.affectedRows) > 0;

            if (removed) {
                await touchCartInternal(
                    transaction,
                    cart.id,
                );
            }

            return {
                cartId: cart.id,
                itemId: id,
                removed,
            };
        },
    );
}

/* =========================================================
   CLEAR CART

   Clear items and reset the coupon
   and delivery selection.
========================================================= */

export async function clearCart({
    cartId,
    owner,
} = {}) {
    return withOwnedCartTransaction(
        cartId,
        owner,

        async (transaction, cart) => {
            const result =
                await transaction.execute(
                    `
                        DELETE FROM cart_items

                        WHERE cart_id = ?
                    `,
                    [cart.id],
                );

            await transaction.execute(
                `
                    UPDATE carts

                    SET
                        coupon_code = NULL,

                        delivery_method_id = NULL,

                        updated_at = UTC_TIMESTAMP()

                    WHERE id = ?
                `,
                [cart.id],
            );

            return {
                cartId: cart.id,

                removedItems:
                    Number(
                        result.affectedRows ?? 0,
                    ),

                cleared: true,
            };
        },
    );
}

/* =========================================================
   MERGE ITEM NORMALIZATION
========================================================= */

function normalizeMergeItems(items) {
    if (
        !Array.isArray(items)
        || items.length >
        CART_REPOSITORY_LIMITS
            .MAX_UNIQUE_ITEMS
    ) {
        throw new CartRepositoryError(
            'Invalid cart merge items.',
            'INVALID_MERGE_ITEMS',
            422,
        );
    }

    const merged = new Map();

    for (const item of items) {
        const bookId =
            normalizeId(
                item?.bookId,
                'bookId',
            );

        const quantity =
            normalizeQuantity(
                item?.quantity,
            );

        const existingQuantity =
            merged.get(bookId) ?? 0;

        merged.set(
            bookId,

            normalizeQuantity(
                existingQuantity + quantity,
            ),
        );
    }

    /*
     * Consistent book lock ordering
     * reduces deadlock risk during
     * multi-item transactions.
     */

    return Array.from(
        merged.entries(),
    )
        .map(
            ([bookId, quantity]) => ({
                bookId,
                quantity,
            }),
        )
        .sort((first, second) => {
            const a = BigInt(first.bookId);
            const b = BigInt(second.bookId);

            return a < b
                ? -1
                : a > b
                    ? 1
                    : 0;
        });
}

/* =========================================================
   INTERNAL MERGE OPERATION

   All-or-nothing merge.

   If any requested book cannot be
   added, the complete transaction
   is rolled back.

   No silent quantity truncation.
========================================================= */

async function mergeItemsInternal(
    transaction,
    cart,
    items,
) {
    const normalizedItems =
        normalizeMergeItems(items);

    const mergedItems = [];

    for (const item of normalizedItems) {
        const result =
            await addCartItemInternal(
                transaction,
                cart,
                item.bookId,
                item.quantity,
            );

        mergedItems.push(result);
    }

    return mergedItems;
}

/* =========================================================
   MERGE PERSISTED GUEST CART

   Customer identity must come from
   authenticated session context.

   Guest ownership must come from
   trusted server-side guest credentials.

   Mark the source cart abandoned
   after successful merging so it
   cannot be merged twice.

   The "converted" status is reserved
   for successful order conversion.
========================================================= */

export async function mergeGuestCart({
    customerId,
    guestTokenHash,

    currency =
    CART_REPOSITORY_LIMITS
        .DEFAULT_CURRENCY,
} = {}) {
    const id =
        normalizeId(
            customerId,
            'customerId',
        );

    const hash =
        normalizeGuestTokenHash(
            guestTokenHash,
        );

    const resolvedCurrency =
        normalizeCurrency(currency);

    return withTransaction(
        async (transaction) => {
            const {
                cart: customerCart,
            } =
                await getOrCreateCustomerCartInternal(
                    transaction,
                    id,
                    resolvedCurrency,
                );

            const guestCart =
                await findActiveCartInternal(
                    {
                        guestTokenHash: hash,
                    },
                    transaction,
                    {
                        lock: true,
                    },
                );

            if (!guestCart) {
                return {
                    cartId:
                        customerCart.id,

                    merged: false,

                    mergedItems: [],

                    sourceCartId: null,

                    reason:
                        'NO_ACTIVE_GUEST_CART',
                };
            }

            if (
                guestCart.currency
                !== customerCart.currency
            ) {
                throw new CartRepositoryError(
                    'The guest and customer carts use different currencies.',
                    'CART_CURRENCY_MISMATCH',
                    409,
                );
            }

            const guestItems =
                await listCartItemsInternal(
                    guestCart.id,
                    transaction,
                );

            const mergedItems =
                await mergeItemsInternal(
                    transaction,
                    customerCart,

                    guestItems.map(
                        (item) => ({
                            bookId: item.bookId,
                            quantity: item.quantity,
                        }),
                    ),
                );

            /*
             * Preserve the customer's existing
             * coupon and delivery selection.
             *
             * Do not automatically inherit
             * unvalidated guest selections.
             */

            await transaction.execute(
                `
                    DELETE FROM cart_items

                    WHERE cart_id = ?
                `,
                [guestCart.id],
            );

            await transaction.execute(
                `
                    UPDATE carts

                    SET
                        status = 'abandoned',

                        coupon_code = NULL,

                        delivery_method_id = NULL,

                        updated_at = UTC_TIMESTAMP()

                    WHERE id = ?

                    AND status = 'active'
                `,
                [guestCart.id],
            );

            await touchCartInternal(
                transaction,
                customerCart.id,
            );

            return {
                cartId:
                    customerCart.id,

                sourceCartId:
                    guestCart.id,

                merged: true,

                mergedItems,
            };
        },
        {
            isolationLevel: 'READ COMMITTED',
        },
    );
}

/* =========================================================
   MERGE LOCAL FRONTEND CART

   The frontend submits:
   {
       items: [
           { bookId, quantity }
       ]
   }

   This operation is additive and
   therefore requires durable
   idempotency protection.

   The existing carts migration
   does not provide that storage.

   Fail closed until an idempotency
   repository is integrated into
   the same database transaction.
========================================================= */

export async function mergeLocalCartItems({
    customerId,
    items,
    idempotencyKey,
} = {}) {
    normalizeId(
        customerId,
        'customerId',
    );

    const normalizedItems =
        normalizeMergeItems(items);

    if (
        typeof idempotencyKey !== 'string'
        || !/^[A-Za-z0-9_-]{16,200}$/
            .test(idempotencyKey)
    ) {
        throw new CartRepositoryError(
            'A valid cart merge request identifier is required.',
            'IDEMPOTENCY_KEY_REQUIRED',
            422,
        );
    }

    if (normalizedItems.length === 0) {
        const { cart } =
            await getOrCreateCustomerCart(
                customerId,
            );

        return {
            cartId: cart.id,
            merged: false,
            mergedItems: [],
        };
    }

    throw new CartRepositoryError(
        'Local cart merging is unavailable until persistent request deduplication is configured.',
        'CART_MERGE_IDEMPOTENCY_UNAVAILABLE',
        503,
    );
}

/* =========================================================
   COUPON LOOKUP
========================================================= */

async function findCouponByCodeInternal(
    code,
    executor,
    {
        lock = false,
    } = {},
) {
    const normalizedCode =
        normalizeCouponCode(code);

    const row =
        await executor.queryOne(
            `
                ${COUPON_SELECT}

                WHERE cp.code = ?

                LIMIT 1

                ${lock ? 'FOR UPDATE' : ''}
            `,
            [normalizedCode],
        );

    return mapCouponRow(row);
}

export async function findCouponByCode(
    code,
) {
    return findCouponByCodeInternal(
        code,
        database,
    );
}

/* =========================================================
   CART ITEM SUBTOTAL

   Coupon eligibility is based on
   authoritative database prices.

   Invalid items prevent coupon
   application until corrected.
========================================================= */

function calculateEligibleSubtotal(
    items,
    currency,
) {
    let subtotalMinorUnits = 0;

    for (const item of items) {
        if (
            !item.isAvailable
            || item.hasInvalidQuantity
            || item.currency !== currency
        ) {
            throw new CartRepositoryError(
                'Resolve unavailable cart items before continuing.',
                'CART_REQUIRES_REVIEW',
                409,
                {
                    cartItemId: item.id,
                    bookId: item.bookId,
                },
            );
        }

        subtotalMinorUnits +=
            item.lineSubtotalMinorUnits;

        if (
            !Number.isSafeInteger(
                subtotalMinorUnits,
            )
        ) {
            throw new CartRepositoryError(
                'The cart total exceeds supported limits.',
                'CART_TOTAL_OVERFLOW',
                500,
            );
        }
    }

    return subtotalMinorUnits;
}

/* =========================================================
   APPLY COUPON

   Store the coupon code only.

   Do not consume a coupon usage
   allowance when adding it to a cart.

   Final redemption belongs to
   the Orders/Checkout transaction.
========================================================= */

export async function applyCartCoupon({
    cartId,
    owner,
    code,
} = {}) {
    const normalizedCode =
        normalizeCouponCode(code);

    return withOwnedCartTransaction(
        cartId,
        owner,

        async (transaction, cart) => {
            const coupon =
                await findCouponByCodeInternal(
                    normalizedCode,
                    transaction,
                    {
                        lock: true,
                    },
                );

            if (
                !coupon
                || !coupon.isCurrentlyAvailable
            ) {
                throw new CartRepositoryError(
                    'This coupon is currently unavailable.',
                    'COUPON_UNAVAILABLE',
                    409,
                );
            }

            /*
             * The coupons table does not
             * define a currency column.
             *
             * Fixed discounts are restricted
             * to the default store currency.
             */

            if (
                coupon.discountType === 'fixed'
                && cart.currency !==
                CART_REPOSITORY_LIMITS
                    .DEFAULT_CURRENCY
            ) {
                throw new CartRepositoryError(
                    'This coupon is not supported for the cart currency.',
                    'COUPON_CURRENCY_MISMATCH',
                    409,
                );
            }

            const items =
                await listCartItemsInternal(
                    cart.id,
                    transaction,
                );

            if (items.length === 0) {
                throw new CartRepositoryError(
                    'Add books before applying a coupon.',
                    'CART_EMPTY',
                    409,
                );
            }

            const subtotalMinorUnits =
                calculateEligibleSubtotal(
                    items,
                    cart.currency,
                );

            if (
                subtotalMinorUnits <
                coupon.minimumOrderMinorUnits
            ) {
                throw new CartRepositoryError(
                    'The cart does not meet the coupon minimum order amount.',
                    'COUPON_MINIMUM_NOT_MET',
                    409,
                    {
                        minimumOrderAmount:
                            coupon.minimumOrderAmount,

                        subtotal:
                            minorUnitsToMoney(
                                subtotalMinorUnits,
                            ),
                    },
                );
            }

            await transaction.execute(
                `
                    UPDATE carts

                    SET
                        coupon_code = ?,

                        updated_at = UTC_TIMESTAMP()

                    WHERE id = ?
                `,
                [
                    coupon.code,
                    cart.id,
                ],
            );

            return {
                cartId: cart.id,
                coupon,
                applied: true,
            };
        },
    );
}

/* =========================================================
   REMOVE CART COUPON
========================================================= */

export async function removeCartCoupon({
    cartId,
    owner,
} = {}) {
    return withOwnedCartTransaction(
        cartId,
        owner,

        async (transaction, cart) => {
            await transaction.execute(
                `
                    UPDATE carts

                    SET
                        coupon_code = NULL,

                        updated_at = UTC_TIMESTAMP()

                    WHERE id = ?
                `,
                [cart.id],
            );

            return {
                cartId: cart.id,
                coupon: null,
                removed: cart.couponCode !== null,
            };
        },
    );
}

/* =========================================================
   DELIVERY METHOD LOOKUP BY ID
========================================================= */

async function findDeliveryMethodByIdInternal(
    deliveryMethodId,
    executor,
    {
        lock = false,
    } = {},
) {
    const id =
        normalizeId(
            deliveryMethodId,
            'deliveryMethodId',
        );

    const row =
        await executor.queryOne(
            `
                ${DELIVERY_SELECT}

                WHERE dm.id = ?

                LIMIT 1

                ${lock ? 'FOR UPDATE' : ''}
            `,
            [id],
        );

    return mapDeliveryMethodRow(row);
}

export async function findDeliveryMethodById(
    deliveryMethodId,
) {
    return findDeliveryMethodByIdInternal(
        deliveryMethodId,
        database,
    );
}

/* =========================================================
   DELIVERY METHOD LOOKUP BY CODE
========================================================= */

async function findDeliveryMethodByCodeInternal(
    code,
    executor,
    {
        lock = false,
    } = {},
) {
    const normalizedCode =
        normalizeDeliveryCode(code);

    const row =
        await executor.queryOne(
            `
                ${DELIVERY_SELECT}

                WHERE dm.code = ?

                LIMIT 1

                ${lock ? 'FOR UPDATE' : ''}
            `,
            [normalizedCode],
        );

    return mapDeliveryMethodRow(row);
}

export async function findDeliveryMethodByCode(
    code,
) {
    return findDeliveryMethodByCodeInternal(
        code,
        database,
    );
}

/* =========================================================
   LIST AVAILABLE DELIVERY METHODS
========================================================= */

export async function listActiveDeliveryMethods({
    currency =
    CART_REPOSITORY_LIMITS
        .DEFAULT_CURRENCY,
} = {}) {
    const resolvedCurrency =
        normalizeCurrency(currency);

    const rows =
        await queryMany(
            `
                ${DELIVERY_SELECT}

                WHERE dm.is_active = TRUE

                AND dm.currency = ?

                ORDER BY
                    dm.sort_order ASC,
                    dm.name ASC,
                    dm.id ASC
            `,
            [resolvedCurrency],
        );

    return rows.map(
        mapDeliveryMethodRow,
    );
}

/* =========================================================
   SET CART DELIVERY METHOD

   Supports lookup by ID or code.

   Never accept shipping prices
   supplied by the frontend.
========================================================= */

export async function setCartDeliveryMethod({
    cartId,
    owner,

    deliveryMethodId = null,

    deliveryMethodCode = null,
} = {}) {
    if (
        (deliveryMethodId === null)
        === (deliveryMethodCode === null)
    ) {
        throw new CartRepositoryError(
            'Provide exactly one delivery method identifier.',
            'INVALID_DELIVERY_METHOD',
            422,
        );
    }

    return withOwnedCartTransaction(
        cartId,
        owner,

        async (transaction, cart) => {
            const deliveryMethod =
                deliveryMethodId !== null
                    ? await findDeliveryMethodByIdInternal(
                        deliveryMethodId,
                        transaction,
                        {
                            lock: true,
                        },
                    )
                    : await findDeliveryMethodByCodeInternal(
                        deliveryMethodCode,
                        transaction,
                        {
                            lock: true,
                        },
                    );

            if (
                !deliveryMethod
                || !deliveryMethod.isActive
            ) {
                throw new CartRepositoryError(
                    'The selected delivery method is unavailable.',
                    'DELIVERY_METHOD_UNAVAILABLE',
                    409,
                );
            }

            if (
                deliveryMethod.currency
                !== cart.currency
            ) {
                throw new CartRepositoryError(
                    'The delivery currency does not match the cart currency.',
                    'DELIVERY_CURRENCY_MISMATCH',
                    409,
                );
            }

            await transaction.execute(
                `
                    UPDATE carts

                    SET
                        delivery_method_id = ?,

                        updated_at = UTC_TIMESTAMP()

                    WHERE id = ?
                `,
                [
                    deliveryMethod.id,
                    cart.id,
                ],
            );

            return {
                cartId: cart.id,
                deliveryMethod,
                updated: true,
            };
        },
    );
}

/* =========================================================
   REMOVE CART DELIVERY METHOD
========================================================= */

export async function removeCartDeliveryMethod({
    cartId,
    owner,
} = {}) {
    return withOwnedCartTransaction(
        cartId,
        owner,

        async (transaction, cart) => {
            await transaction.execute(
                `
                    UPDATE carts

                    SET
                        delivery_method_id = NULL,

                        updated_at = UTC_TIMESTAMP()

                    WHERE id = ?
                `,
                [cart.id],
            );

            return {
                cartId: cart.id,
                deliveryMethod: null,

                removed:
                    cart.deliveryMethodId !== null,
            };
        },
    );
}

/* =========================================================
   CART BASE TOTALS

   Repository calculates item totals.

   Final coupon discount, shipping,
   tax and checkout totals are the
   responsibility of cart.service.js.

   No fabricated final payable total.
========================================================= */

export function calculateCartBaseTotals(
    items,
    currency,
) {
    let itemCount = 0;
    let subtotalMinorUnits = 0;
    let savingsMinorUnits = 0;

    let unavailableItemCount = 0;
    let invalidQuantityCount = 0;
    let currencyMismatchCount = 0;

    for (const item of items) {
        itemCount += item.quantity;

        if (!item.isAvailable) {
            unavailableItemCount += 1;
        }

        if (item.hasInvalidQuantity) {
            invalidQuantityCount += 1;
        }

        /*
         * Never combine amounts in
         * different currencies.
         */

        if (item.currency !== currency) {
            currencyMismatchCount += 1;
            continue;
        }

        subtotalMinorUnits +=
            item.lineSubtotalMinorUnits;

        savingsMinorUnits +=
            item.lineSavingsMinorUnits;

        if (
            !Number.isSafeInteger(
                subtotalMinorUnits,
            )
            || !Number.isSafeInteger(
                savingsMinorUnits,
            )
        ) {
            throw new CartRepositoryError(
                'The cart total exceeds supported limits.',
                'CART_TOTAL_OVERFLOW',
                500,
            );
        }
    }

    return {
        currency,

        itemCount,

        uniqueItemCount:
            items.length,

        subtotal:
            minorUnitsToMoney(
                subtotalMinorUnits,
            ),

        subtotalMinorUnits,

        savings:
            minorUnitsToMoney(
                savingsMinorUnits,
            ),

        savingsMinorUnits,

        unavailableItemCount,

        invalidQuantityCount,

        currencyMismatchCount,

        hasInvalidItems:
            unavailableItemCount > 0
            || invalidQuantityCount > 0
            || currencyMismatchCount > 0,

        isEmpty:
            items.length === 0,
    };
}

/* =========================================================
   COMPLETE CART SNAPSHOT

   Retrieve cart, items, coupon,
   delivery method and base totals
   from a consistent database snapshot.

   Expired or disabled selections are
   returned for service-layer review.
========================================================= */

async function getCartSnapshotInternal(
    cartId,
    owner,
    executor,
) {
    const cart =
        await requireOwnedCart(
            cartId,
            owner,
            executor,
        );

    const items =
        await listCartItemsInternal(
            cart.id,
            executor,
        );

    const coupon =
        cart.couponCode === null
            ? null
            : await findCouponByCodeInternal(
                cart.couponCode,
                executor,
            );

    const deliveryMethod =
        cart.deliveryMethodId === null
            ? null
            : await findDeliveryMethodByIdInternal(
                cart.deliveryMethodId,
                executor,
            );

    const baseTotals =
        calculateCartBaseTotals(
            items,
            cart.currency,
        );

    return {
        ...cart,

        items,

        coupon,

        deliveryMethod,

        baseTotals,

        isEmpty:
            items.length === 0,
    };
}

export async function getCartSnapshot(
    cartId,
    owner,
) {
    return withTransaction(
        (transaction) =>
            getCartSnapshotInternal(
                cartId,
                owner,
                transaction,
            ),

        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

export async function getActiveCartSnapshot(
    owner,
) {
    return withTransaction(
        async (transaction) => {
            const cart =
                await findActiveCartInternal(
                    owner,
                    transaction,
                );

            if (!cart) {
                return null;
            }

            return getCartSnapshotInternal(
                cart.id,
                owner,
                transaction,
            );
        },
        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

/* =========================================================
   CART VALIDATION DATA

   Returns structured inventory,
   currency and selection issues.

   Final checkout eligibility must
   also consider the Checkout service.
========================================================= */

export async function getCartValidationData(
    cartId,
    owner,
) {
    const cart =
        await getCartSnapshot(
            cartId,
            owner,
        );

    const issues = [];

    for (const item of cart.items) {
        if (!item.isAvailable) {
            issues.push({
                code: 'BOOK_UNAVAILABLE',

                message:
                    `${item.title} is currently unavailable.`,

                severity: 'error',

                cartItemId: item.id,

                bookId: item.bookId,

                requestedQuantity:
                    item.quantity,

                availableQuantity:
                    item.stockQuantity,
            });
        } else if (item.hasInvalidQuantity) {
            issues.push({
                code: 'INVALID_ITEM_QUANTITY',

                message:
                    `The requested quantity of ${item.title} is unavailable.`,

                severity: 'error',

                cartItemId: item.id,

                bookId: item.bookId,

                requestedQuantity:
                    item.quantity,

                availableQuantity:
                    item.maximumQuantity,
            });
        }

        if (item.currency !== cart.currency) {
            issues.push({
                code: 'CART_CURRENCY_MISMATCH',

                message:
                    `${item.title} uses a different currency.`,

                severity: 'error',

                cartItemId: item.id,

                bookId: item.bookId,
            });
        }
    }

    if (cart.couponCode !== null) {
        if (
            !cart.coupon
            || !cart.coupon.isCurrentlyAvailable
        ) {
            issues.push({
                code: 'COUPON_UNAVAILABLE',

                message:
                    'The applied coupon is no longer available.',

                severity: 'error',
            });
        } else {
            if (
                cart.baseTotals.subtotalMinorUnits <
                cart.coupon.minimumOrderMinorUnits
            ) {
                issues.push({
                    code: 'COUPON_MINIMUM_NOT_MET',

                    message:
                        'The cart no longer meets the coupon minimum order amount.',

                    severity: 'error',
                });
            }

            if (
                cart.coupon.discountType === 'fixed'
                && cart.currency !==
                CART_REPOSITORY_LIMITS
                    .DEFAULT_CURRENCY
            ) {
                issues.push({
                    code: 'COUPON_CURRENCY_MISMATCH',

                    message:
                        'The applied coupon does not support the cart currency.',

                    severity: 'error',
                });
            }
        }
    }

    if (cart.deliveryMethodId !== null) {
        if (
            !cart.deliveryMethod
            || !cart.deliveryMethod.isActive
        ) {
            issues.push({
                code: 'DELIVERY_METHOD_UNAVAILABLE',

                message:
                    'The selected delivery method is no longer available.',

                severity: 'error',
            });
        } else if (
            cart.deliveryMethod.currency
            !== cart.currency
        ) {
            issues.push({
                code: 'DELIVERY_CURRENCY_MISMATCH',

                message:
                    'The delivery method uses a different currency.',

                severity: 'error',
            });
        }
    }

    if (cart.items.length === 0) {
        issues.push({
            code: 'CART_EMPTY',

            message:
                'The shopping cart is empty.',

            severity: 'error',
        });
    }

    return {
        cart,

        issues,

        valid:
            !issues.some(
                (issue) =>
                    issue.severity === 'error',
            ),

        requiresReview:
            issues.length > 0,

        validatedAt:
            new Date().toISOString(),
    };
}

/* =========================================================
   CHECKOUT INTEGRATION

   These functions must be called
   inside an existing Checkout or
   Orders database transaction.

   Do not start a nested transaction.

   The caller must use the same
   transaction for:
   - Cart locking
   - Book inventory verification
   - Coupon redemption
   - Order creation
   - Inventory deduction
   - Cart conversion
========================================================= */

export async function lockCartForCheckout(
    transaction,
    cartId,
    owner,
) {
    const normalizedOwner =
        normalizeCartOwner(owner);

    if (
        normalizedOwner.type
        === CART_OWNER_TYPES.CUSTOMER
    ) {
        await lockActiveCustomer(
            transaction,
            normalizedOwner.customerId,
        );
    }

    const cart =
        await requireOwnedCart(
            cartId,
            normalizedOwner,
            transaction,
            {
                lock: true,
            },
        );

    const items =
        await listCartItemsInternal(
            cart.id,
            transaction,
        );

    if (items.length === 0) {
        throw new CartRepositoryError(
            'The shopping cart is empty.',
            'CART_EMPTY',
            409,
        );
    }

    const sortedItems =
        [...items].sort((first, second) => {
            const a = BigInt(first.bookId);
            const b = BigInt(second.bookId);

            return a < b
                ? -1
                : a > b
                    ? 1
                    : 0;
        });

    for (const item of sortedItems) {
        const book =
            await findCartBookInternal(
                item.bookId,
                transaction,
                {
                    lock: true,
                },
            );

        assertBookPurchasable(
            book,
            item.quantity,
            cart.currency,
        );
    }

    /*
     * Lock selected coupon and
     * delivery records so their
     * configuration cannot change
     * during the order transaction.
     */

    if (cart.couponCode !== null) {
        const coupon =
            await findCouponByCodeInternal(
                cart.couponCode,
                transaction,
                {
                    lock: true,
                },
            );

        if (
            !coupon
            || !coupon.isCurrentlyAvailable
        ) {
            throw new CartRepositoryError(
                'The selected coupon is unavailable.',
                'COUPON_UNAVAILABLE',
                409,
            );
        }
    }

    if (cart.deliveryMethodId !== null) {
        const deliveryMethod =
            await findDeliveryMethodByIdInternal(
                cart.deliveryMethodId,
                transaction,
                {
                    lock: true,
                },
            );

        if (
            !deliveryMethod
            || !deliveryMethod.isActive
            || deliveryMethod.currency
            !== cart.currency
        ) {
            throw new CartRepositoryError(
                'The selected delivery method is unavailable.',
                'DELIVERY_METHOD_UNAVAILABLE',
                409,
            );
        }
    }

    /*
     * Re-read using current locked
     * book records.
     *
     * The caller should use
     * READ COMMITTED isolation.
     */

    return getCartSnapshotInternal(
        cart.id,
        normalizedOwner,
        transaction,
    );
}

/* =========================================================
   MARK CART CONVERTED

   Internal Checkout/Orders helper.

   Call only after successfully
   inserting the order within the
   same database transaction.

   This function does not create an
   order or deduct inventory itself.
========================================================= */

export async function markCartConverted(
    transaction,
    cartId,
    owner,
) {
    const normalizedOwner =
        normalizeCartOwner(owner);

    if (
        normalizedOwner.type
        === CART_OWNER_TYPES.CUSTOMER
    ) {
        await lockActiveCustomer(
            transaction,
            normalizedOwner.customerId,
        );
    }

    const cart =
        await requireOwnedCart(
            cartId,
            normalizedOwner,
            transaction,
            {
                lock: true,
            },
        );

    const result =
        await transaction.execute(
            `
                UPDATE carts

                SET
                    status = 'converted',

                    updated_at = UTC_TIMESTAMP()

                WHERE id = ?

                AND status = 'active'
            `,
            [cart.id],
        );

    if (
        Number(result.affectedRows)
        !== 1
    ) {
        throw new CartRepositoryError(
            'The shopping cart could not be converted.',
            'CART_CONVERSION_FAILED',
            409,
        );
    }

    return {
        cartId: cart.id,

        status:
            CART_STATUSES.CONVERTED,

        converted: true,
    };
}

/* =========================================================
   ABANDON CART
========================================================= */

export async function abandonCart({
    cartId,
    owner,
} = {}) {
    return withOwnedCartTransaction(
        cartId,
        owner,

        async (transaction, cart) => {
            await transaction.execute(
                `
                    UPDATE carts

                    SET
                        status = 'abandoned',

                        coupon_code = NULL,

                        delivery_method_id = NULL,

                        updated_at = UTC_TIMESTAMP()

                    WHERE id = ?

                    AND status = 'active'
                `,
                [cart.id],
            );

            return {
                cartId: cart.id,

                status:
                    CART_STATUSES.ABANDONED,

                abandoned: true,
            };
        },
    );
}

/* =========================================================
   EXPIRED CART CLEANUP

   Intended for a future scheduled
   cleanup job.

   Mark expired carts abandoned
   instead of immediately deleting
   their historical records.
========================================================= */

export async function expireGuestCarts({
    limit =
    CART_REPOSITORY_LIMITS
        .CLEANUP_BATCH_SIZE,
} = {}) {
    const batchSize = Number(limit);

    if (
        !Number.isInteger(batchSize)
        || batchSize < 1
        || batchSize > 10000
    ) {
        throw new CartRepositoryError(
            'Invalid cart cleanup batch size.',
            'INVALID_CLEANUP_BATCH_SIZE',
            422,
        );
    }

    const result =
        await execute(
            `
                UPDATE carts

                SET
                    status = 'abandoned',

                    updated_at = UTC_TIMESTAMP()

                WHERE customer_id IS NULL

                AND status = 'active'

                AND expires_at IS NOT NULL

                AND expires_at <= UTC_TIMESTAMP()

                ORDER BY
                    expires_at ASC,
                    id ASC

                LIMIT ?
            `,
            [batchSize],
        );

    return {
        expiredCarts:
            Number(
                result.affectedRows ?? 0,
            ),
    };
}

/* =========================================================
   CART EXISTENCE CHECK
========================================================= */

export async function cartExists(
    cartId,
    owner,
) {
    const cart =
        await findCartById(
            cartId,
            owner,
        );

    return cart !== null;
}

/* =========================================================
   COMPATIBILITY ALIASES
========================================================= */

export {
    findActiveCustomerCart
    as findCustomerCart,

    findActiveGuestCart
    as findGuestCart,

    getCartSnapshot
    as getCartWithItems,

    getCartSnapshot
    as getCartDetails,

    updateCartItem
    as updateCartItemQuantity,

    removeCartItem
    as deleteCartItem,

    clearCart
    as clearCartItems,

    mergeGuestCart
    as mergeGuestCartIntoCustomerCart,

    applyCartCoupon
    as setCartCoupon,

    setCartDeliveryMethod
    as setCartShipping,

    removeCartDeliveryMethod
    as removeCartShipping,

    getCartValidationData
    as validateCartInventory,
};

/* =========================================================
   DEFAULT REPOSITORY EXPORT
========================================================= */

const cartRepository = Object.freeze({
    CART_STATUSES,

    CART_OWNER_TYPES,

    CART_REPOSITORY_LIMITS,

    /* -------------------------------------------------
       MONEY HELPERS
    ------------------------------------------------- */

    moneyToMinorUnits,

    minorUnitsToMoney,

    /* -------------------------------------------------
       GUEST TOKEN MANAGEMENT
    ------------------------------------------------- */

    generateGuestCartToken,

    hashGuestCartToken,

    normalizeCartOwner,

    /* -------------------------------------------------
       CART LOOKUP AND CREATION
    ------------------------------------------------- */

    findActiveCart,

    findActiveCustomerCart,

    findActiveGuestCart,

    findCartById,

    getOrCreateCustomerCart,

    createGuestCart,

    getOrCreateGuestCart,

    refreshGuestCartExpiration,

    cartExists,

    /* -------------------------------------------------
       BOOK LOOKUP
    ------------------------------------------------- */

    findCartBook,

    /* -------------------------------------------------
       CART ITEM OPERATIONS
    ------------------------------------------------- */

    listCartItems,

    findCartItemById,

    findCartItemByBookId,

    countCartItems,

    addCartItem,

    updateCartItem,

    removeCartItem,

    clearCart,

    /* -------------------------------------------------
       CART MERGING
    ------------------------------------------------- */

    mergeGuestCart,

    mergeLocalCartItems,

    /* -------------------------------------------------
       COUPONS
    ------------------------------------------------- */

    findCouponByCode,

    applyCartCoupon,

    removeCartCoupon,

    /* -------------------------------------------------
       DELIVERY METHODS
    ------------------------------------------------- */

    findDeliveryMethodById,

    findDeliveryMethodByCode,

    listActiveDeliveryMethods,

    setCartDeliveryMethod,

    removeCartDeliveryMethod,

    /* -------------------------------------------------
       CART TOTALS AND VALIDATION
    ------------------------------------------------- */

    calculateCartBaseTotals,

    getCartSnapshot,

    getActiveCartSnapshot,

    getCartValidationData,

    /* -------------------------------------------------
       CHECKOUT INTEGRATION
    ------------------------------------------------- */

    lockCartForCheckout,

    markCartConverted,

    /* -------------------------------------------------
       CART LIFECYCLE
    ------------------------------------------------- */

    abandonCart,

    expireGuestCarts,

    /* -------------------------------------------------
       COMPATIBILITY ALIASES
    ------------------------------------------------- */

    findCustomerCart:
        findActiveCustomerCart,

    findGuestCart:
        findActiveGuestCart,

    getCartWithItems:
        getCartSnapshot,

    getCartDetails:
        getCartSnapshot,

    updateCartItemQuantity:
        updateCartItem,

    deleteCartItem:
        removeCartItem,

    clearCartItems:
        clearCart,

    mergeGuestCartIntoCustomerCart:
        mergeGuestCart,

    setCartCoupon:
        applyCartCoupon,

    setCartShipping:
        setCartDeliveryMethod,

    removeCartShipping:
        removeCartDeliveryMethod,

    validateCartInventory:
        getCartValidationData,
});

export default cartRepository;
