import {
    queryOne,
    queryMany,
    withTransaction,
} from '../../config/database.js';

import {
    ordersConfig,
    checkoutConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    createOrderFromCheckout,
} from '../checkout/checkout.repository.js';

import {
    getCustomerOrderTracking as getStoredDeliveryTracking,
} from '../delivery/delivery.repository.js';

/* =========================================================
   SUE — ORDERS REPOSITORY

   File:
   src/modules/orders/orders.repository.js

   Responsibilities:
   - Customer-scoped order retrieval
   - Order history and pagination
   - Immutable order item snapshots
   - Historical customer and delivery information
   - Order totals
   - Stored payment references
   - Transactional order locking
   - Checkout persistence delegation
   - Order lifecycle validation
   - Cancellation eligibility
   - Stored tracking information
   - Integration readiness enforcement

   Database tables:
   - orders
   - order_items
   - payments
   - delivery_methods
   - carts

   Architectural boundaries:
   - Cart owns cart state.
   - Checkout owns final checkout preparation.
   - Checkout currently owns order persistence.
   - Delivery owns delivery pricing and tracking data.
   - Payments owns payment verification and settlement.
   - Orders owns order retrieval and lifecycle policy.

   No unsupported database tables or columns are used.
========================================================= */

/* =========================================================
   REPOSITORY ERROR
========================================================= */

export class OrdersRepositoryError extends ApiError {
    constructor(
        message,
        code = 'ORDERS_REPOSITORY_ERROR',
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

        this.name = 'OrdersRepositoryError';
    }
}

/* =========================================================
   REPOSITORY LIMITS
========================================================= */

export const ORDERS_REPOSITORY_LIMITS =
    Object.freeze({
        MAX_UNSIGNED_BIGINT:
            '18446744073709551615',

        MAX_MONEY_MINOR_UNITS:
            999999999999,

        MAX_ORDER_NUMBER_LENGTH:
            50,

        MAX_CUSTOMER_NAME_LENGTH:
            255,

        MAX_CUSTOMER_EMAIL_LENGTH:
            254,

        MAX_CUSTOMER_PHONE_LENGTH:
            30,

        MAX_TRACKING_NUMBER_LENGTH:
            150,

        MAX_TRACKING_URL_LENGTH:
            1000,

        MAX_SEARCH_LENGTH:
            200,

        MAX_CUSTOMER_NOTES_LENGTH:
            5000,

        MAX_OFFSET:
            100000,

        MAX_PAGE_SIZE:
            100,

        MAX_ORDER_ITEM_QUANTITY:
            4294967295,

        MAX_PAYMENT_REFERENCE_LENGTH:
            100,
    });

/* =========================================================
   DATABASE ORDER STATUSES
========================================================= */

export const ORDER_STATUSES =
    Object.freeze({
        PENDING_PAYMENT:
            'pending_payment',

        CONFIRMED:
            'confirmed',

        PROCESSING:
            'processing',

        SHIPPED:
            'shipped',

        DELIVERED:
            'delivered',

        CANCELLED:
            'cancelled',

        REFUNDED:
            'refunded',
    });

export const ORDER_PAYMENT_STATUSES =
    Object.freeze({
        UNPAID:
            'unpaid',

        PENDING:
            'pending',

        PAID:
            'paid',

        FAILED:
            'failed',

        REFUNDED:
            'refunded',
    });

export const PAYMENT_RECORD_STATUSES =
    Object.freeze({
        PENDING:
            'pending',

        COMPLETED:
            'completed',

        FAILED:
            'failed',

        CANCELLED:
            'cancelled',

        REFUNDED:
            'refunded',
    });

/* =========================================================
   PROPOSED ORDER LIFECYCLE POLICY

   These transitions describe allowed lifecycle
   relationships only.

   They do not authorize database mutations.

   Every transition must additionally satisfy its
   payment, inventory and fulfilment requirements.
========================================================= */

export const ORDER_STATUS_TRANSITIONS =
    Object.freeze({
        pending_payment:
            Object.freeze([
                'confirmed',
                'cancelled',
            ]),

        confirmed:
            Object.freeze([
                'processing',
                'cancelled',
            ]),

        processing:
            Object.freeze([
                'shipped',
                'cancelled',
            ]),

        shipped:
            Object.freeze([
                'delivered',
            ]),

        delivered:
            Object.freeze([
                'refunded',
            ]),

        cancelled:
            Object.freeze([
                'refunded',
            ]),

        refunded:
            Object.freeze([]),
    });

/* =========================================================
   PAYMENT STATUS TRANSITIONS

   Orders cannot independently declare a payment
   successful or refunded.
========================================================= */

export const ORDER_PAYMENT_STATUS_TRANSITIONS =
    Object.freeze({
        unpaid:
            Object.freeze([
                'pending',
            ]),

        pending:
            Object.freeze([
                'paid',
                'failed',
            ]),

        failed:
            Object.freeze([
                'pending',
            ]),

        paid:
            Object.freeze([
                'refunded',
            ]),

        refunded:
            Object.freeze([]),
    });

/* =========================================================
   ORDER SORT OPTIONS

   SQL fragments are selected exclusively from this
   allowlist. Never interpolate raw request input.
========================================================= */

export const ORDER_SORT_OPTIONS =
    Object.freeze({
        newest:
            'o.created_at DESC, o.id DESC',

        oldest:
            'o.created_at ASC, o.id ASC',

        total_asc:
            'o.total_amount ASC, o.id ASC',

        total_desc:
            'o.total_amount DESC, o.id DESC',
    });

/* =========================================================
   INTEGRATION CAPABILITIES

   Unsupported capabilities must remain false until
   their actual implementations are available.
========================================================= */

export const ORDERS_INTEGRATION_CAPABILITIES =
    Object.freeze({
        databaseOrderRecords:
            true,

        customerScopedOrderLookup:
            true,

        historicalCustomerSnapshots:
            true,

        historicalDeliveryAddress:
            true,

        immutableOrderItemSnapshots:
            true,

        historicalOrderTotals:
            true,

        customerOrderPagination:
            true,

        transactionRowLocking:
            true,

        uniqueCartOrderConstraint:
            true,

        checkoutPersistenceDelegation:
            true,

        storedTrackingInformation:
            true,

        storedPaymentReferences:
            true,

        testPaymentSchema:
            true,

        persistentIdempotency:
            false,

        persistentCheckoutQuotes:
            false,

        inventoryReservationLifecycle:
            false,

        inventoryReleaseLifecycle:
            false,

        finalPricingVerification:
            false,

        destinationCoverageVerification:
            false,

        savedAddressOwnershipIntegration:
            false,

        guestOrderAccessVerification:
            false,

        historicalDeliveryMethodSnapshots:
            false,

        historicalBillingAddress:
            false,

        orderStatusEventHistory:
            false,

        cancellationReasonPersistence:
            false,

        cancellationTimestampPersistence:
            false,

        couponReversalLifecycle:
            false,

        paymentCancellationIntegration:
            false,

        paymentSettlementIntegration:
            false,

        paymentRefundIntegration:
            false,

        livePaymentPersistence:
            false,

        shipmentLifecycle:
            false,

        carrierTrackingIntegration:
            false,

        persistentOrderConsent:
            false,
    });

/* =========================================================
   FEATURE GUARDS
========================================================= */

export function assertOrdersEnabled() {
    if (ordersConfig.enabled !== true) {
        throw new OrdersRepositoryError(
            'Order services are currently unavailable.',
            'ORDERS_DISABLED',
            503,
        );
    }
}

export function assertOrderCreationEnabled() {
    assertOrdersEnabled();

    if (
        ordersConfig.creationEnabled !== true
        || checkoutConfig.enabled !== true
    ) {
        throw new OrdersRepositoryError(
            'Order creation is currently unavailable.',
            'ORDER_CREATION_DISABLED',
            503,
        );
    }
}

export function assertOrderHistoryEnabled() {
    assertOrdersEnabled();

    if (ordersConfig.historyEnabled !== true) {
        throw new OrdersRepositoryError(
            'Order history is currently unavailable.',
            'ORDER_HISTORY_DISABLED',
            503,
        );
    }
}

export function assertOrderTrackingEnabled() {
    assertOrdersEnabled();

    if (ordersConfig.trackingEnabled !== true) {
        throw new OrdersRepositoryError(
            'Order tracking is currently unavailable.',
            'ORDER_TRACKING_DISABLED',
            503,
        );
    }
}

export function assertOrderCancellationEnabled() {
    assertOrdersEnabled();

    if (ordersConfig.cancellationEnabled !== true) {
        throw new OrdersRepositoryError(
            'Order cancellation is currently unavailable.',
            'ORDER_CANCELLATION_DISABLED',
            503,
        );
    }
}

/* =========================================================
   IDENTIFIER NORMALIZATION
========================================================= */

export function normalizeOrderIdentifier(
    value,
    field = 'orderId',
) {
    if (
        typeof value !== 'string'
        && typeof value !== 'number'
        && typeof value !== 'bigint'
    ) {
        throw new OrdersRepositoryError(
            `A valid ${field} is required.`,
            'INVALID_ORDER_IDENTIFIER',
            422,
        );
    }

    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        throw new OrdersRepositoryError(
            `The ${field} exceeds safe numeric precision.`,
            'INVALID_ORDER_IDENTIFIER',
            422,
        );
    }

    const normalized =
        String(value).trim();

    if (
        !/^[1-9]\d{0,19}$/.test(normalized)

        || BigInt(normalized) >
        BigInt(
            ORDERS_REPOSITORY_LIMITS
                .MAX_UNSIGNED_BIGINT,
        )
    ) {
        throw new OrdersRepositoryError(
            `The ${field} is invalid.`,
            'INVALID_ORDER_IDENTIFIER',
            422,
        );
    }

    return normalized;
}

function normalizeNullableIdentifier(
    value,
    field,
) {
    return value == null
        ? null
        : normalizeOrderIdentifier(value, field);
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
    if (value == null) {
        if (!required) {
            return null;
        }

        throw new OrdersRepositoryError(
            `${field} is required.`,
            'INVALID_ORDER_DATA',
            422,
        );
    }

    if (typeof value !== 'string') {
        throw new OrdersRepositoryError(
            `${field} must be a string.`,
            'INVALID_ORDER_DATA',
            422,
        );
    }

    const normalized = value.trim();

    if (
        normalized.length > maxLength

        || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/
            .test(normalized)

        || (required && !normalized)
    ) {
        throw new OrdersRepositoryError(
            `${field} is invalid.`,
            'INVALID_ORDER_DATA',
            422,
        );
    }

    return normalized || null;
}

/* =========================================================
   ORDER NUMBER NORMALIZATION
========================================================= */

export function normalizeOrderNumber(value) {
    return normalizeText(
        value,
        'orderNumber',
        ORDERS_REPOSITORY_LIMITS
            .MAX_ORDER_NUMBER_LENGTH,
        {
            required: true,
        },
    );
}

/* =========================================================
   ORDER SELECTION

   Exactly one identifier must be provided.
========================================================= */

export function normalizeOrderSelection({
    orderId = null,
    orderNumber = null,
} = {}) {
    const hasId =
        orderId !== null
        && orderId !== undefined;

    const hasNumber =
        orderNumber !== null
        && orderNumber !== undefined;

    if (hasId === hasNumber) {
        throw new OrdersRepositoryError(
            'Exactly one order identifier is required.',
            'INVALID_ORDER_SELECTION',
            422,
        );
    }

    return {
        orderId:
            hasId
                ? normalizeOrderIdentifier(orderId)
                : null,

        orderNumber:
            hasNumber
                ? normalizeOrderNumber(orderNumber)
                : null,
    };
}

/* =========================================================
   TRUSTED CUSTOMER IDENTIFIER

   This validates an identifier only.

   Authentication must already have been established
   by the middleware and Orders service.

   Never supply a customerId from the request body
   or query string.
========================================================= */

export function requireOrderCustomerId(customerId) {
    if (customerId == null) {
        throw new OrdersRepositoryError(
            'Customer authentication is required.',
            'CUSTOMER_AUTH_REQUIRED',
            401,
        );
    }

    return normalizeOrderIdentifier(
        customerId,
        'customerId',
    );
}

/* =========================================================
   MONEY CONVERSION

   Monetary calculations use integer minor units.
   Database amounts are returned as decimal strings.
========================================================= */

export function orderMoneyToMinorUnits(value) {
    if (
        typeof value !== 'string'
        && typeof value !== 'number'
    ) {
        throw new OrdersRepositoryError(
            'An invalid monetary value was supplied.',
            'INVALID_ORDER_AMOUNT',
            422,
        );
    }

    const text = String(value);

    if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(text)) {
        throw new OrdersRepositoryError(
            'Order amounts must be non-negative decimal values.',
            'INVALID_ORDER_AMOUNT',
            422,
        );
    }

    const [
        whole,
        fraction = '',
    ] = text.split('.');

    const minorUnits =
        Number(whole) * 100

        + Number(
            fraction.padEnd(2, '0'),
        );

    if (
        !Number.isSafeInteger(minorUnits)

        || minorUnits >
        ORDERS_REPOSITORY_LIMITS
            .MAX_MONEY_MINOR_UNITS
    ) {
        throw new OrdersRepositoryError(
            'The monetary value exceeds supported limits.',
            'INVALID_ORDER_AMOUNT',
            422,
        );
    }

    return minorUnits;
}

export function orderMinorUnitsToMoney(value) {
    if (
        !Number.isSafeInteger(value)

        || value < 0

        || value >
        ORDERS_REPOSITORY_LIMITS
            .MAX_MONEY_MINOR_UNITS
    ) {
        throw new OrdersRepositoryError(
            'Invalid order minor units.',
            'INVALID_ORDER_AMOUNT',
            422,
        );
    }

    const whole =
        Math.floor(value / 100);

    const fraction =
        String(value % 100).padStart(2, '0');

    return `${whole}.${fraction}`;
}

function normalizeMoney(value) {
    return orderMinorUnitsToMoney(
        orderMoneyToMinorUnits(value),
    );
}

/* =========================================================
   CURRENCY NORMALIZATION
========================================================= */

export function normalizeOrderCurrency(value) {
    if (
        typeof value !== 'string'
        || !/^[A-Z]{3}$/.test(value)
    ) {
        throw new OrdersRepositoryError(
            'A valid order currency is required.',
            'INVALID_ORDER_CURRENCY',
            422,
        );
    }

    return value;
}

/* =========================================================
   STATUS NORMALIZATION
========================================================= */

export function normalizeOrderStatus(value) {
    if (
        !Object.values(ORDER_STATUSES)
            .includes(value)
    ) {
        throw new OrdersRepositoryError(
            'The order status is invalid.',
            'INVALID_ORDER_STATUS',
            422,
        );
    }

    return value;
}

export function normalizeOrderPaymentStatus(value) {
    if (
        !Object.values(ORDER_PAYMENT_STATUSES)
            .includes(value)
    ) {
        throw new OrdersRepositoryError(
            'The order payment status is invalid.',
            'INVALID_ORDER_PAYMENT_STATUS',
            422,
        );
    }

    return value;
}

export function normalizePaymentRecordStatus(value) {
    if (
        !Object.values(PAYMENT_RECORD_STATUSES)
            .includes(value)
    ) {
        throw new OrdersRepositoryError(
            'The payment record status is invalid.',
            'INVALID_PAYMENT_STATUS',
            422,
        );
    }

    return value;
}

/* =========================================================
   DATE NORMALIZATION
========================================================= */

function normalizeDate(value) {
    if (value == null) {
        return null;
    }

    const date =
        value instanceof Date
            ? value
            : new Date(value);

    if (Number.isNaN(date.getTime())) {
        throw new OrdersRepositoryError(
            'An invalid order date was encountered.',
            'INVALID_ORDER_DATE',
            422,
        );
    }

    return date.toISOString();
}

function normalizeDateFilter(value, field) {
    if (value == null || value === '') {
        return null;
    }

    if (
        typeof value !== 'string'

        || !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/
            .test(value)
    ) {
        throw new OrdersRepositoryError(
            `${field} must contain a valid date.`,
            'INVALID_ORDER_DATE_FILTER',
            422,
        );
    }

    const normalized =
        normalizeDate(value);

    if (
        /^\d{4}-\d{2}-\d{2}$/.test(value)

        && normalized.slice(0, 10) !== value
    ) {
        throw new OrdersRepositoryError(
            `${field} must contain a valid calendar date.`,
            'INVALID_ORDER_DATE_FILTER',
            422,
        );
    }

    return normalized;
}

/* =========================================================
   DATABASE INTEGER NORMALIZATION
========================================================= */

function normalizeInteger(
    value,
    field,
    {
        minimum = 0,
        maximum = Number.MAX_SAFE_INTEGER,
    } = {},
) {
    if (
        typeof value !== 'number'

        && (
            typeof value !== 'string'
            || !/^\d+$/.test(value)
        )
    ) {
        throw new OrdersRepositoryError(
            `${field} must be an integer.`,
            'INVALID_ORDER_DATA',
            422,
        );
    }

    const normalized =
        Number(value);

    if (
        !Number.isSafeInteger(normalized)

        || normalized < minimum

        || normalized > maximum
    ) {
        throw new OrdersRepositoryError(
            `${field} exceeds supported limits.`,
            'INVALID_ORDER_DATA',
            422,
        );
    }

    return normalized;
}

/* =========================================================
   PAGINATION
========================================================= */

export function normalizeOrderPagination({
    page = 1,

    limit =
    ordersConfig.defaultPageSize,
} = {}) {
    const maximumPageSize =
        Math.min(
            ordersConfig.maxPageSize,
            ORDERS_REPOSITORY_LIMITS.MAX_PAGE_SIZE,
        );

    const normalizedPage =
        normalizeInteger(
            page,
            'page',
            {
                minimum: 1,
            },
        );

    const normalizedLimit =
        normalizeInteger(
            limit,
            'limit',
            {
                minimum: 1,
                maximum: maximumPageSize,
            },
        );

    const offset =
        (normalizedPage - 1)
        * normalizedLimit;

    if (
        !Number.isSafeInteger(offset)

        || offset >
        ORDERS_REPOSITORY_LIMITS.MAX_OFFSET
    ) {
        throw new OrdersRepositoryError(
            'The requested order page exceeds supported limits.',
            'ORDER_PAGINATION_LIMIT_EXCEEDED',
            422,
        );
    }

    return {
        page: normalizedPage,
        limit: normalizedLimit,
        offset,
    };
}

/* =========================================================
   TRACKING URL NORMALIZATION
========================================================= */

export function normalizeOrderTrackingUrl(value) {
    if (
        typeof value !== 'string'

        || value.length >
        ORDERS_REPOSITORY_LIMITS
            .MAX_TRACKING_URL_LENGTH
    ) {
        return null;
    }

    try {
        const url = new URL(value);

        if (
            !['https:', 'http:'].includes(url.protocol)

            || url.username

            || url.password
        ) {
            return null;
        }

        return url.toString();
    } catch {
        return null;
    }
}

/* =========================================================
   TRANSACTION REQUIREMENT
========================================================= */

function requireTransaction(transaction) {
    if (
        !transaction

        || typeof transaction.queryOne !== 'function'

        || typeof transaction.queryMany !== 'function'

        || typeof transaction.execute !== 'function'
    ) {
        throw new OrdersRepositoryError(
            'An active database transaction is required.',
            'ORDER_TRANSACTION_REQUIRED',
            500,
        );
    }

    return transaction;
}

/* =========================================================
   ORDER SELECT COLUMNS

   Explicit columns prevent accidental exposure
   of future database fields.
========================================================= */

const ORDER_COLUMNS = `
    o.id,
    o.order_number,
    o.customer_id,
    o.cart_id,
    o.delivery_method_id,
    o.coupon_id,

    o.customer_name,
    o.customer_email,
    o.customer_phone,

    o.delivery_address,
    o.delivery_city,
    o.delivery_county,
    o.delivery_country,
    o.delivery_notes,

    o.subtotal,
    o.discount_amount,
    o.delivery_amount,
    o.total_amount,
    o.currency,

    o.status,
    o.payment_status,

    o.tracking_number,
    o.tracking_url,

    o.customer_notes,
    o.expires_at,
    o.created_at,
    o.updated_at
`;

const ORDER_SELECT = `
    SELECT
        ${ORDER_COLUMNS}
    FROM orders AS o
`;

/* =========================================================
   ORDER ITEM SELECT COLUMNS
========================================================= */

const ORDER_ITEM_COLUMNS = `
    oi.id,
    oi.order_id,
    oi.book_id,
    oi.book_title,
    oi.book_author,
    oi.book_image,
    oi.quantity,
    oi.unit_price,
    oi.total_price,
    oi.created_at
`;

/* =========================================================
   PAYMENT SELECT COLUMNS
========================================================= */

const PAYMENT_COLUMNS = `
    p.id,
    p.payment_reference,
    p.order_id,
    p.method,
    p.amount,
    p.currency,
    p.status,
    p.is_test,
    p.completed_at,
    p.created_at,
    p.updated_at
`;

/* =========================================================
   ORDER TOTALS MAPPING

   Historical amounts are read directly from orders.

   Never recalculate historical prices using the
   current book catalogue or delivery method price.
========================================================= */

export function mapOrderTotals(row) {
    const subtotalMinorUnits =
        orderMoneyToMinorUnits(row.subtotal);

    const discountMinorUnits =
        orderMoneyToMinorUnits(row.discount_amount);

    const deliveryMinorUnits =
        orderMoneyToMinorUnits(row.delivery_amount);

    const totalMinorUnits =
        orderMoneyToMinorUnits(row.total_amount);

    const arithmeticConsistent =
        discountMinorUnits <= subtotalMinorUnits

        && subtotalMinorUnits
        - discountMinorUnits
        + deliveryMinorUnits
        === totalMinorUnits;

    return {
        currency:
            normalizeOrderCurrency(row.currency),

        subtotal:
            orderMinorUnitsToMoney(
                subtotalMinorUnits,
            ),

        discountAmount:
            orderMinorUnitsToMoney(
                discountMinorUnits,
            ),

        deliveryAmount:
            orderMinorUnitsToMoney(
                deliveryMinorUnits,
            ),

        shippingAmount:
            orderMinorUnitsToMoney(
                deliveryMinorUnits,
            ),

        total:
            orderMinorUnitsToMoney(
                totalMinorUnits,
            ),

        totalAmount:
            orderMinorUnitsToMoney(
                totalMinorUnits,
            ),

        subtotalMinorUnits,

        discountMinorUnits,

        deliveryMinorUnits,

        totalMinorUnits,

        taxAmount:
            null,

        taxSnapshotAvailable:
            false,

        historicalAmounts:
            true,

        arithmeticConsistent,
    };
}

/* =========================================================
   HISTORICAL ORDER ITEM MAPPING
========================================================= */

export function mapOrderItem(row) {
    if (!row) {
        return null;
    }

    const quantity =
        normalizeInteger(
            row.quantity,
            'quantity',
            {
                minimum: 1,

                maximum:
                    ORDERS_REPOSITORY_LIMITS
                        .MAX_ORDER_ITEM_QUANTITY,
            },
        );

    const unitPriceMinorUnits =
        orderMoneyToMinorUnits(
            row.unit_price,
        );

    const totalPriceMinorUnits =
        orderMoneyToMinorUnits(
            row.total_price,
        );

    const bookId =
        normalizeNullableIdentifier(
            row.book_id,
            'bookId',
        );

    return {
        id:
            normalizeOrderIdentifier(
                row.id,
                'orderItemId',
            ),

        orderId:
            normalizeOrderIdentifier(
                row.order_id,
            ),

        bookId,

        title:
            row.book_title,

        bookTitle:
            row.book_title,

        author:
            row.book_author ?? null,

        bookAuthor:
            row.book_author ?? null,

        image:
            row.book_image ?? null,

        bookImage:
            row.book_image ?? null,

        book: {
            id: bookId,

            title:
                row.book_title,

            author:
                row.book_author ?? null,

            image:
                row.book_image ?? null,
        },

        quantity,

        unitPrice:
            orderMinorUnitsToMoney(
                unitPriceMinorUnits,
            ),

        totalPrice:
            orderMinorUnitsToMoney(
                totalPriceMinorUnits,
            ),

        lineTotal:
            orderMinorUnitsToMoney(
                totalPriceMinorUnits,
            ),

        unitPriceMinorUnits,

        totalPriceMinorUnits,

        arithmeticConsistent:
            BigInt(unitPriceMinorUnits)
            * BigInt(quantity)
            === BigInt(totalPriceMinorUnits),

        historicalSnapshot:
            true,

        createdAt:
            normalizeDate(row.created_at),
    };
}

/* =========================================================
   PAYMENT RECORD MAPPING

   A stored payment record is not proof that a
   payment provider has verified settlement.
========================================================= */

export function mapOrderPayment(row) {
    if (!row) {
        return null;
    }

    return {
        id:
            normalizeOrderIdentifier(
                row.id,
                'paymentId',
            ),

        orderId:
            normalizeOrderIdentifier(
                row.order_id,
            ),

        paymentReference:
            row.payment_reference,

        reference:
            row.payment_reference,

        method:
            row.method,

        amount:
            normalizeMoney(row.amount),

        currency:
            normalizeOrderCurrency(
                row.currency,
            ),

        status:
            normalizePaymentRecordStatus(
                row.status,
            ),

        isTest:
            row.is_test === true
            || row.is_test === 1
            || row.is_test === '1',

        providerVerified:
            false,

        completedAt:
            normalizeDate(
                row.completed_at,
            ),

        createdAt:
            normalizeDate(
                row.created_at,
            ),

        updatedAt:
            normalizeDate(
                row.updated_at,
            ),
    };
}

/* =========================================================
   ORDER CUSTOMER SNAPSHOT
========================================================= */

function mapOrderCustomer(row) {
    return {
        id:
            normalizeNullableIdentifier(
                row.customer_id,
                'customerId',
            ),

        name:
            row.customer_name,

        fullName:
            row.customer_name,

        email:
            row.customer_email,

        phone:
            row.customer_phone ?? null,

        historicalSnapshot:
            true,
    };
}

/* =========================================================
   ORDER DELIVERY ADDRESS SNAPSHOT
========================================================= */

function mapOrderDeliveryAddress(row) {
    if (
        row.delivery_address == null

        && row.delivery_city == null

        && row.delivery_county == null
    ) {
        return null;
    }

    return {
        address:
            row.delivery_address ?? null,

        addressLine1:
            row.delivery_address ?? null,

        city:
            row.delivery_city ?? null,

        county:
            row.delivery_county ?? null,

        country:
            row.delivery_country ?? null,

        notes:
            row.delivery_notes ?? null,

        historicalSnapshot:
            true,
    };
}

/* =========================================================
   ORDER RECORD MAPPING

   Unsupported timestamps and fulfilment fields
   remain null rather than being inferred.
========================================================= */

export function mapOrder(row) {
    if (!row) {
        return null;
    }

    const id =
        normalizeOrderIdentifier(row.id);

    const totals =
        mapOrderTotals(row);

    const trackingNumber =
        row.tracking_number ?? null;

    const trackingUrl =
        normalizeOrderTrackingUrl(
            row.tracking_url,
        );

    return {
        id,

        orderId:
            id,

        orderNumber:
            row.order_number,

        customerId:
            normalizeNullableIdentifier(
                row.customer_id,
                'customerId',
            ),

        cartId:
            normalizeNullableIdentifier(
                row.cart_id,
                'cartId',
            ),

        couponId:
            normalizeNullableIdentifier(
                row.coupon_id,
                'couponId',
            ),

        deliveryMethodId:
            normalizeNullableIdentifier(
                row.delivery_method_id,
                'deliveryMethodId',
            ),

        customer:
            mapOrderCustomer(row),

        deliveryAddress:
            mapOrderDeliveryAddress(row),

        billingAddress:
            null,

        billingAddressSnapshotAvailable:
            false,

        deliveryMethod:
            null,

        historicalDeliveryMethodSnapshotAvailable:
            false,

        totals,

        currency:
            totals.currency,

        subtotal:
            totals.subtotal,

        discountAmount:
            totals.discountAmount,

        deliveryAmount:
            totals.deliveryAmount,

        totalAmount:
            totals.totalAmount,

        status:
            normalizeOrderStatus(
                row.status,
            ),

        orderStatus:
            row.status,

        paymentStatus:
            normalizeOrderPaymentStatus(
                row.payment_status,
            ),

        fulfilmentStatus:
            null,

        fulfilmentStatusAvailable:
            false,

        trackingNumber,

        trackingUrl,

        trackingAvailable:
            Boolean(
                trackingNumber
                || trackingUrl,
            ),

        shipments:
            [],

        shipmentLifecycleAvailable:
            false,

        items:
            [],

        itemCount:
            0,

        payments:
            [],

        paymentMethod:
            null,

        customerNotes:
            row.customer_notes ?? null,

        isGuest:
            row.customer_id == null,

        canCancel:
            false,

        canPay:
            false,

        canTrack:
            ordersConfig.enabled === true

            && ordersConfig.trackingEnabled === true

            && Boolean(
                trackingNumber
                || trackingUrl,
            ),

        paidAt:
            null,

        cancelledAt:
            null,

        deliveredAt:
            null,

        cancellationReason:
            null,

        expiresAt:
            normalizeDate(
                row.expires_at,
            ),

        createdAt:
            normalizeDate(
                row.created_at,
            ),

        updatedAt:
            normalizeDate(
                row.updated_at,
            ),
    };
}

/* =========================================================
   CUSTOMER ORDER SELECTION QUERY

   Customer ownership is enforced in SQL.

   An order number is never an authentication token.
========================================================= */

function buildCustomerOrderSelection({
    customerId,
    orderId = null,
    orderNumber = null,
} = {}) {
    const normalizedCustomerId =
        requireOrderCustomerId(
            customerId,
        );

    const selection =
        normalizeOrderSelection({
            orderId,
            orderNumber,
        });

    const conditions = [
        'o.customer_id = ?',
    ];

    const parameters = [
        normalizedCustomerId,
    ];

    if (selection.orderId !== null) {
        conditions.push(
            'o.id = ?',
        );

        parameters.push(
            selection.orderId,
        );
    } else {
        conditions.push(
            'o.order_number = ?',
        );

        parameters.push(
            selection.orderNumber,
        );
    }

    return {
        where:
            conditions.join(' AND '),

        parameters,

        customerId:
            normalizedCustomerId,

        selection,
    };
}

/* =========================================================
   INTERNAL CUSTOMER-SCOPED ORDER LOOKUP

   No public feature guard is applied here.

   Callers must enforce the appropriate operation
   guard before invoking this internal helper.
========================================================= */

async function findOwnedOrder(
    input,
    executor = null,
    {
        lock = false,
    } = {},
) {
    if (lock) {
        requireTransaction(executor);
    }

    const selection =
        buildCustomerOrderSelection(input);

    const sql = `
        ${ORDER_SELECT}

        WHERE ${selection.where}

        LIMIT 1

        ${lock ? 'FOR UPDATE' : ''}
    `;

    const row =
        executor

            ? await executor.queryOne(
                sql,
                selection.parameters,
            )

            : await queryOne(
                sql,
                selection.parameters,
            );

    return mapOrder(row);
}

/* =========================================================
   CUSTOMER ORDER LOOKUP
========================================================= */

export async function findCustomerOrder(input) {
    assertOrderHistoryEnabled();

    return findOwnedOrder(input);
}

export async function requireCustomerOrder(input) {
    const order =
        await findCustomerOrder(input);

    if (!order) {
        throw new OrdersRepositoryError(
            'The requested order could not be found.',
            'ORDER_NOT_FOUND',
            404,
        );
    }

    return order;
}

/* =========================================================
   CUSTOMER ORDER ROW LOCKING

   This function is intended for trusted internal
   lifecycle operations.

   It must be called within a database transaction.
========================================================= */

export async function lockCustomerOrder(
    transaction,
    input,
) {
    assertOrdersEnabled();

    requireTransaction(transaction);

    const order =
        await findOwnedOrder(
            input,
            transaction,
            {
                lock: true,
            },
        );

    if (!order) {
        throw new OrdersRepositoryError(
            'The requested order could not be found.',
            'ORDER_NOT_FOUND',
            404,
        );
    }

    return order;
}

/* =========================================================
   CUSTOMER ORDER ITEM RETRIEVAL

   The JOIN independently enforces customer
   ownership even if a caller supplies an order ID
   belonging to another customer.
========================================================= */

async function readOwnedOrderItems(
    {
        customerId,
        orderId,
    },
    executor = null,
) {
    const parameters = [
        requireOrderCustomerId(customerId),

        normalizeOrderIdentifier(orderId),
    ];

    const sql = `
        SELECT
            ${ORDER_ITEM_COLUMNS}

        FROM order_items AS oi

        INNER JOIN orders AS o
            ON o.id = oi.order_id

        WHERE o.customer_id = ?

        AND o.id = ?

        ORDER BY oi.id ASC
    `;

    const rows =
        executor

            ? await executor.queryMany(
                sql,
                parameters,
            )

            : await queryMany(
                sql,
                parameters,
            );

    return rows.map(mapOrderItem);
}

export async function listCustomerOrderItems(input) {
    assertOrderHistoryEnabled();

    return readOwnedOrderItems(input);
}

/* =========================================================
   CUSTOMER ORDER PAYMENT RETRIEVAL

   Payments for program registrations are excluded.

   No payment provider operation is performed.
========================================================= */

async function readOwnedOrderPayments(
    {
        customerId,
        orderId,
    },
    executor = null,
    {
        lock = false,
    } = {},
) {
    if (lock) {
        requireTransaction(executor);
    }

    const parameters = [
        requireOrderCustomerId(customerId),

        normalizeOrderIdentifier(orderId),
    ];

    const sql = `
        SELECT
            ${PAYMENT_COLUMNS}

        FROM payments AS p

        INNER JOIN orders AS o
            ON o.id = p.order_id

        WHERE o.customer_id = ?

        AND o.id = ?

        AND p.program_registration_id IS NULL

        ORDER BY
            p.created_at DESC,
            p.id DESC

        ${lock ? 'FOR UPDATE' : ''}
    `;

    const rows =
        executor

            ? await executor.queryMany(
                sql,
                parameters,
            )

            : await queryMany(
                sql,
                parameters,
            );

    return rows.map(mapOrderPayment);
}

export async function listCustomerOrderPayments(input) {
    assertOrderHistoryEnabled();

    return readOwnedOrderPayments(input);
}

/* =========================================================
   CUSTOMER-SCOPED PAYMENT REFERENCE LOOKUP
========================================================= */

export async function findCustomerOrderPaymentByReference({
    customerId,
    orderId,
    paymentReference,
} = {}) {
    assertOrderHistoryEnabled();

    const reference =
        normalizeText(
            paymentReference,
            'paymentReference',

            ORDERS_REPOSITORY_LIMITS
                .MAX_PAYMENT_REFERENCE_LENGTH,

            {
                required: true,
            },
        );

    const row =
        await queryOne(
            `
                SELECT
                    ${PAYMENT_COLUMNS}

                FROM payments AS p

                INNER JOIN orders AS o
                    ON o.id = p.order_id

                WHERE o.customer_id = ?

                AND o.id = ?

                AND p.payment_reference = ?

                AND p.program_registration_id IS NULL

                LIMIT 1
            `,
            [
                requireOrderCustomerId(
                    customerId,
                ),

                normalizeOrderIdentifier(
                    orderId,
                ),

                reference,
            ],
        );

    return mapOrderPayment(row);
}

/* =========================================================
   CURRENT DELIVERY METHOD METADATA

   The database does not contain a complete
   historical delivery method snapshot.

   Current method metadata is explicitly identified
   as current rather than historical.

   Current prices are intentionally excluded.
========================================================= */

async function readCurrentDeliveryMethod(
    deliveryMethodId,
    executor = null,
) {
    if (deliveryMethodId == null) {
        return null;
    }

    const parameters = [
        normalizeOrderIdentifier(
            deliveryMethodId,
            'deliveryMethodId',
        ),
    ];

    const sql = `
        SELECT
            id,
            name,
            code,
            estimated_delivery,
            is_pickup,
            is_active

        FROM delivery_methods

        WHERE id = ?

        LIMIT 1
    `;

    const row =
        executor

            ? await executor.queryOne(
                sql,
                parameters,
            )

            : await queryOne(
                sql,
                parameters,
            );

    if (!row) {
        return null;
    }

    const isPickup =
        row.is_pickup === true
        || row.is_pickup === 1
        || row.is_pickup === '1';

    return {
        id:
            normalizeOrderIdentifier(
                row.id,
                'deliveryMethodId',
            ),

        name:
            row.name,

        code:
            row.code,

        estimatedDelivery:
            row.estimated_delivery ?? null,

        isPickup,

        type:
            isPickup
                ? 'pickup'
                : 'delivery',

        isActive:
            row.is_active === true
            || row.is_active === 1
            || row.is_active === '1',

        historicalSnapshot:
            false,

        currentMetadata:
            true,
    };
}

/* =========================================================
   ORDER SNAPSHOT CONSISTENCY

   Historical inconsistencies are reported rather
   than silently corrected using current prices.
========================================================= */

export function evaluateOrderSnapshotConsistency(
    order,
    items,
) {
    if (
        !order
        || !Array.isArray(items)
    ) {
        throw new OrdersRepositoryError(
            'An order and its item snapshots are required.',
            'INVALID_ORDER_SNAPSHOT',
            500,
        );
    }

    const blockers = [];

    let itemSubtotal = 0n;

    for (const item of items) {
        itemSubtotal +=
            BigInt(
                item.totalPriceMinorUnits,
            );

        if (
            item.orderId !== order.id
        ) {
            blockers.push(
                'ORDER_ITEM_OWNERSHIP_MISMATCH',
            );
        }

        if (
            item.arithmeticConsistent !== true
        ) {
            blockers.push(
                'ORDER_ITEM_TOTAL_MISMATCH',
            );
        }
    }

    if (items.length === 0) {
        blockers.push(
            'ORDER_ITEM_SNAPSHOTS_MISSING',
        );
    }

    if (
        itemSubtotal !==
        BigInt(
            order.totals.subtotalMinorUnits,
        )
    ) {
        blockers.push(
            'ORDER_SUBTOTAL_MISMATCH',
        );
    }

    if (
        order.totals.arithmeticConsistent
        !== true
    ) {
        blockers.push(
            'ORDER_TOTAL_MISMATCH',
        );
    }

    return {
        consistent:
            blockers.length === 0,

        blockers:
            [...new Set(blockers)],

        itemSubtotalMinorUnits:
            itemSubtotal.toString(),

        storedSubtotalMinorUnits:
            order.totals.subtotalMinorUnits,

        historicalPricesPreserved:
            true,
    };
}

/* =========================================================
   PAYMENT SUMMARY

   Multiple payment attempts are supported by the
   existing schema.

   Never select the latest payment and assume it
   represents the entire settlement history.
========================================================= */

export function summarizeOrderPayments(
    order,
    payments,
) {
    if (
        !order
        || !Array.isArray(payments)
    ) {
        throw new OrdersRepositoryError(
            'Order payment information is invalid.',
            'INVALID_ORDER_PAYMENT_DATA',
            500,
        );
    }

    const completed =
        payments.filter(
            (payment) =>
                payment.status ===
                PAYMENT_RECORD_STATUSES.COMPLETED,
        );

    const pending =
        payments.filter(
            (payment) =>
                payment.status ===
                PAYMENT_RECORD_STATUSES.PENDING,
        );

    const refunded =
        payments.filter(
            (payment) =>
                payment.status ===
                PAYMENT_RECORD_STATUSES.REFUNDED,
        );

    const currencyMismatch =
        payments.some(
            (payment) =>
                payment.currency !== order.currency,
        );

    const ownershipMismatch =
        payments.some(
            (payment) =>
                payment.orderId !== order.id,
        );

    const completedAmount =
        completed

            .filter(
                (payment) =>
                    payment.currency === order.currency,
            )

            .reduce(
                (total, payment) =>
                    total

                    + BigInt(
                        orderMoneyToMinorUnits(
                            payment.amount,
                        ),
                    ),

                0n,
            );

    return {
        paymentCount:
            payments.length,

        completedCount:
            completed.length,

        pendingCount:
            pending.length,

        refundedCount:
            refunded.length,

        latestPayment:
            payments[0] ?? null,

        completedAmountMinorUnits:
            completedAmount.toString(),

        currency:
            order.currency,

        currencyMismatch,

        ownershipMismatch,

        hasCompletedPayment:
            completed.length > 0,

        hasPendingPayment:
            pending.length > 0,

        hasRefundedPayment:
            refunded.length > 0,

        testPaymentsOnly:
            payments.every(
                (payment) =>
                    payment.isTest === true,
            ),

        providerSettlementVerified:
            false,

        canConfirmOrder:
            false,

        canRefundOrder:
            false,
    };
}

/* =========================================================
   CUSTOMER CANCELLATION ASSESSMENT

   Separate status eligibility from operational
   cancellation readiness.

   Even an unpaid pending order may require
   inventory release, coupon reversal and payment
   attempt reconciliation.
========================================================= */

export function evaluateOrderCancellation(
    order,
    payments = [],
) {
    if (!order) {
        throw new OrdersRepositoryError(
            'An order is required.',
            'INVALID_ORDER_DATA',
            500,
        );
    }

    const blockers = [];

    const statusEligible =
        order.status ===
        ORDER_STATUSES.PENDING_PAYMENT;

    const paymentStatusEligible =
        [
            ORDER_PAYMENT_STATUSES.UNPAID,
            ORDER_PAYMENT_STATUSES.FAILED,
        ].includes(
            order.paymentStatus,
        );

    if (
        ordersConfig.enabled !== true

        || ordersConfig.cancellationEnabled !== true
    ) {
        blockers.push(
            'ORDER_CANCELLATION_DISABLED',
        );
    }

    if (!statusEligible) {
        blockers.push(
            'ORDER_STATUS_NOT_CANCELLABLE',
        );
    }

    if (!paymentStatusEligible) {
        blockers.push(
            'ORDER_PAYMENT_STATUS_NOT_CANCELLABLE',
        );
    }

    if (
        payments.some(
            (payment) =>
                [
                    PAYMENT_RECORD_STATUSES.PENDING,

                    PAYMENT_RECORD_STATUSES.COMPLETED,

                    PAYMENT_RECORD_STATUSES.REFUNDED,
                ].includes(payment.status),
        )
    ) {
        blockers.push(
            'PAYMENT_RECONCILIATION_REQUIRED',
        );
    }

    if (
        !ORDERS_INTEGRATION_CAPABILITIES
            .inventoryReleaseLifecycle
    ) {
        blockers.push(
            'INVENTORY_RELEASE_INTEGRATION_REQUIRED',
        );
    }

    if (
        order.couponId !== null

        && !ORDERS_INTEGRATION_CAPABILITIES
            .couponReversalLifecycle
    ) {
        blockers.push(
            'COUPON_REVERSAL_INTEGRATION_REQUIRED',
        );
    }

    if (
        !ORDERS_INTEGRATION_CAPABILITIES
            .paymentCancellationIntegration
    ) {
        blockers.push(
            'PAYMENT_CANCELLATION_INTEGRATION_REQUIRED',
        );
    }

    if (
        !ORDERS_INTEGRATION_CAPABILITIES
            .orderStatusEventHistory
    ) {
        blockers.push(
            'ORDER_STATUS_AUDIT_INTEGRATION_REQUIRED',
        );
    }

    return {
        statusEligible,

        paymentStatusEligible,

        canCancel:
            blockers.length === 0,

        requiresRefund:
            order.paymentStatus ===
            ORDER_PAYMENT_STATUSES.PAID

            || payments.some(
                (payment) =>
                    payment.status ===
                    PAYMENT_RECORD_STATUSES.COMPLETED,
            ),

        inventoryReleaseVerified:
            false,

        couponReversalVerified:
            false,

        paymentCancellationVerified:
            false,

        blockers:
            [...new Set(blockers)],
    };
}

/* =========================================================
   COMPLETE CUSTOMER ORDER HYDRATION
========================================================= */

async function hydrateCustomerOrder(
    order,
    executor = null,
) {
    if (!order) {
        return null;
    }

    const selection = {
        customerId:
            requireOrderCustomerId(
                order.customerId,
            ),

        orderId:
            order.id,
    };

    const items =
        await readOwnedOrderItems(
            selection,
            executor,
        );

    const payments =
        await readOwnedOrderPayments(
            selection,
            executor,
        );

    const deliveryMethod =
        await readCurrentDeliveryMethod(
            order.deliveryMethodId,
            executor,
        );

    const paymentSummary =
        summarizeOrderPayments(
            order,
            payments,
        );

    const cancellation =
        evaluateOrderCancellation(
            order,
            payments,
        );

    const snapshotConsistency =
        evaluateOrderSnapshotConsistency(
            order,
            items,
        );

    const itemCount =
        items.reduce(
            (total, item) =>
                total + item.quantity,

            0,
        );

    if (!Number.isSafeInteger(itemCount)) {
        throw new OrdersRepositoryError(
            'The order item count exceeds supported limits.',
            'INVALID_ORDER_ITEM_COUNT',
            500,
        );
    }

    return {
        ...order,

        items,

        itemCount,

        payments,

        paymentSummary,

        paymentMethod:
            paymentSummary.latestPayment?.method
            ?? null,

        deliveryMethod,

        cancellation,

        snapshotConsistency,

        canCancel:
            cancellation.canCancel,

        /*
         * Payment initiation remains owned by the
         * future Payments integration.
         */

        canPay:
            false,
    };
}

/* =========================================================
   CUSTOMER ORDER DETAILS

   A repeatable-read transaction keeps the order,
   item snapshots and payment records within the
   same database snapshot.
========================================================= */

export async function getCustomerOrderDetails(input) {
    assertOrderHistoryEnabled();

    return withTransaction(
        async (transaction) => {
            const order =
                await findOwnedOrder(
                    input,
                    transaction,
                );

            if (!order) {
                throw new OrdersRepositoryError(
                    'The requested order could not be found.',
                    'ORDER_NOT_FOUND',
                    404,
                );
            }

            return hydrateCustomerOrder(
                order,
                transaction,
            );
        },
        {
            isolationLevel:
                'REPEATABLE READ',
        },
    );
}

/* =========================================================
   SEARCH FILTER ESCAPING

   Escape LIKE wildcard characters so search text
   is treated as literal input.
========================================================= */

function escapeLike(value) {
    return value
        .replaceAll('!', '!!')
        .replaceAll('%', '!%')
        .replaceAll('_', '!_');
}

/* =========================================================
   CUSTOMER ORDER FILTERS
========================================================= */

export function normalizeCustomerOrderFilters({
    customerId,

    page = 1,

    limit =
    ordersConfig.defaultPageSize,

    search = null,

    status = null,

    paymentStatus = null,

    fulfilmentStatus = null,

    sort = 'newest',

    createdFrom = null,

    createdTo = null,
} = {}) {
    const pagination =
        normalizeOrderPagination({
            page,
            limit,
        });

    const normalizedSearch =
        normalizeText(
            search,
            'search',

            ORDERS_REPOSITORY_LIMITS
                .MAX_SEARCH_LENGTH,
        );

    if (
        !Object.hasOwn(
            ORDER_SORT_OPTIONS,
            sort,
        )
    ) {
        throw new OrdersRepositoryError(
            'The selected order sort option is unsupported.',
            'INVALID_ORDER_SORT',
            422,
        );
    }

    /*
     * There is no independent fulfilment status
     * column in the existing orders migration.
     */

    if (
        fulfilmentStatus != null

        && fulfilmentStatus !== ''

        && fulfilmentStatus !== 'all'
    ) {
        throw new OrdersRepositoryError(
            'Independent fulfilment filtering is not supported.',
            'ORDER_FULFILMENT_FILTER_UNSUPPORTED',
            422,
        );
    }

    const from =
        normalizeDateFilter(
            createdFrom,
            'createdFrom',
        );

    const to =
        normalizeDateFilter(
            createdTo,
            'createdTo',
        );

    if (
        from !== null

        && to !== null

        && Date.parse(from) > Date.parse(to)
    ) {
        throw new OrdersRepositoryError(
            'The selected order date range is invalid.',
            'INVALID_ORDER_DATE_RANGE',
            422,
        );
    }

    return {
        customerId:
            requireOrderCustomerId(
                customerId,
            ),

        ...pagination,

        search:
            normalizedSearch,

        status:
            status == null
                || status === ''
                || status === 'all'

                ? null

                : normalizeOrderStatus(status),

        paymentStatus:
            paymentStatus == null
                || paymentStatus === ''
                || paymentStatus === 'all'

                ? null

                : normalizeOrderPaymentStatus(
                    paymentStatus,
                ),

        sort,

        createdFrom:
            from,

        createdTo:
            to,

        createdToDateOnly:
            typeof createdTo === 'string'

            && /^\d{4}-\d{2}-\d{2}$/
                .test(createdTo),
    };
}

/* =========================================================
   CUSTOMER ORDER FILTER SQL
========================================================= */

function buildCustomerOrderFilters(filters) {
    const conditions = [
        'o.customer_id = ?',
    ];

    const parameters = [
        filters.customerId,
    ];

    if (filters.status !== null) {
        conditions.push(
            'o.status = ?',
        );

        parameters.push(
            filters.status,
        );
    }

    if (filters.paymentStatus !== null) {
        conditions.push(
            'o.payment_status = ?',
        );

        parameters.push(
            filters.paymentStatus,
        );
    }

    if (filters.search !== null) {
        const pattern =
            `%${escapeLike(filters.search)}%`;

        conditions.push(`
            (
                o.order_number LIKE ? ESCAPE '!'

                OR EXISTS (
                    SELECT 1

                    FROM order_items AS search_items

                    WHERE search_items.order_id = o.id

                    AND (
                        search_items.book_title
                            LIKE ? ESCAPE '!'

                        OR search_items.book_author
                            LIKE ? ESCAPE '!'
                    )
                )
            )
        `);

        parameters.push(
            pattern,
            pattern,
            pattern,
        );
    }

    if (filters.createdFrom !== null) {
        conditions.push(
            'o.created_at >= ?',
        );

        parameters.push(
            new Date(filters.createdFrom),
        );
    }

    if (filters.createdTo !== null) {
        if (filters.createdToDateOnly) {
            conditions.push(
                'o.created_at < DATE_ADD(?, INTERVAL 1 DAY)',
            );
        } else {
            conditions.push(
                'o.created_at <= ?',
            );
        }

        parameters.push(
            new Date(filters.createdTo),
        );
    }

    return {
        where:
            conditions.join(' AND '),

        parameters,

        orderBy:
            ORDER_SORT_OPTIONS[filters.sort],
    };
}

/* =========================================================
   BATCH ORDER ITEM RETRIEVAL

   Prevent an individual item query for every order
   displayed in a customer history page.
========================================================= */

async function readCustomerOrderItemsBatch(
    transaction,
    customerId,
    orderIds,
) {
    requireTransaction(transaction);

    if (orderIds.length === 0) {
        return new Map();
    }

    const ids =
        orderIds.map(
            (id) =>
                normalizeOrderIdentifier(id),
        );

    const placeholders =
        ids.map(() => '?').join(', ');

    const rows =
        await transaction.queryMany(
            `
                SELECT
                    ${ORDER_ITEM_COLUMNS}

                FROM order_items AS oi

                INNER JOIN orders AS o
                    ON o.id = oi.order_id

                WHERE o.customer_id = ?

                AND o.id IN (${placeholders})

                ORDER BY
                    oi.order_id ASC,
                    oi.id ASC
            `,
            [
                requireOrderCustomerId(
                    customerId,
                ),

                ...ids,
            ],
        );

    const grouped =
        new Map();

    for (const row of rows) {
        const item =
            mapOrderItem(row);

        if (!grouped.has(item.orderId)) {
            grouped.set(
                item.orderId,
                [],
            );
        }

        grouped
            .get(item.orderId)
            .push(item);
    }

    return grouped;
}

/* =========================================================
   CUSTOMER ORDER HISTORY

   Count and page retrieval share one database
   snapshot.

   Full payment attempt details and delivery notes
   are reserved for individual order retrieval.
========================================================= */

export async function listCustomerOrders(input = {}) {
    assertOrderHistoryEnabled();

    const filters =
        normalizeCustomerOrderFilters(input);

    const sqlFilters =
        buildCustomerOrderFilters(filters);

    return withTransaction(
        async (transaction) => {
            const countRow =
                await transaction.queryOne(
                    `
                        SELECT
                            COUNT(*) AS total

                        FROM orders AS o

                        WHERE ${sqlFilters.where}
                    `,
                    sqlFilters.parameters,
                );

            const total =
                normalizeInteger(
                    countRow?.total ?? 0,
                    'totalOrders',
                );

            const rows =
                await transaction.queryMany(
                    `
                        ${ORDER_SELECT}

                        WHERE ${sqlFilters.where}

                        ORDER BY ${sqlFilters.orderBy}

                        LIMIT ?

                        OFFSET ?
                    `,
                    [
                        ...sqlFilters.parameters,

                        filters.limit,

                        filters.offset,
                    ],
                );

            const orders =
                rows.map(mapOrder);

            const itemGroups =
                await readCustomerOrderItemsBatch(
                    transaction,

                    filters.customerId,

                    orders.map(
                        (order) => order.id,
                    ),
                );

            const items =
                orders.map((order) => {
                    const orderItems =
                        itemGroups.get(order.id)
                        ?? [];

                    const itemCount =
                        orderItems.reduce(
                            (sum, item) =>
                                sum + item.quantity,

                            0,
                        );

                    return {
                        ...order,

                        /*
                         * Minimize personal information
                         * in collection responses.
                         */

                        customer:
                            null,

                        deliveryAddress:
                            null,

                        customerNotes:
                            null,

                        items:
                            orderItems,

                        itemCount,

                        payments:
                            [],

                        paymentDetailsIncluded:
                            false,

                        canCancel:
                            false,

                        canPay:
                            false,

                        snapshotConsistency:
                            evaluateOrderSnapshotConsistency(
                                order,
                                orderItems,
                            ),
                    };
                });

            const totalPages =
                Math.ceil(
                    total / filters.limit,
                );

            return {
                items,

                orders:
                    items,

                pagination: {
                    page:
                        filters.page,

                    limit:
                        filters.limit,

                    pageSize:
                        filters.limit,

                    offset:
                        filters.offset,

                    total,

                    totalItems:
                        total,

                    totalPages,

                    hasNextPage:
                        filters.page < totalPages,

                    hasPreviousPage:
                        filters.page > 1,

                    hasMore:
                        filters.page < totalPages,
                },

                filters: {
                    search:
                        filters.search,

                    status:
                        filters.status,

                    paymentStatus:
                        filters.paymentStatus,

                    sort:
                        filters.sort,

                    createdFrom:
                        filters.createdFrom,

                    createdTo:
                        filters.createdTo,
                },
            };
        },
        {
            isolationLevel:
                'REPEATABLE READ',
        },
    );
}

/* =========================================================
   CUSTOMER ORDER LOOKUP BY CART

   The unique cart_id constraint supports duplicate
   order detection.

   It is not a replacement for a persistent
   idempotency key and request fingerprint.
========================================================= */

export async function findCustomerOrderByCart({
    customerId,
    cartId,
} = {}) {
    assertOrdersEnabled();

    const row =
        await queryOne(
            `
                ${ORDER_SELECT}

                WHERE o.customer_id = ?

                AND o.cart_id = ?

                LIMIT 1
            `,
            [
                requireOrderCustomerId(
                    customerId,
                ),

                normalizeOrderIdentifier(
                    cartId,
                    'cartId',
                ),
            ],
        );

    return mapOrder(row);
}

/* =========================================================
   TRANSACTIONAL CART ORDER LOOKUP
========================================================= */

export async function lockCustomerOrderByCart(
    transaction,
    {
        customerId,
        cartId,
    } = {},
) {
    assertOrdersEnabled();

    requireTransaction(transaction);

    const row =
        await transaction.queryOne(
            `
                ${ORDER_SELECT}

                WHERE o.customer_id = ?

                AND o.cart_id = ?

                LIMIT 1

                FOR UPDATE
            `,
            [
                requireOrderCustomerId(
                    customerId,
                ),

                normalizeOrderIdentifier(
                    cartId,
                    'cartId',
                ),
            ],
        );

    return mapOrder(row);
}

/* =========================================================
   CART OWNERSHIP VERIFICATION

   Used for internal transaction preparation.

   The Checkout persistence implementation must
   still lock and revalidate the cart independently
   inside its own creation transaction.
========================================================= */

export async function lockCustomerOrderCart(
    transaction,
    {
        customerId,
        cartId,
    } = {},
) {
    assertOrderCreationEnabled();

    requireTransaction(transaction);

    const normalizedCustomerId =
        requireOrderCustomerId(
            customerId,
        );

    const normalizedCartId =
        normalizeOrderIdentifier(
            cartId,
            'cartId',
        );

    const row =
        await transaction.queryOne(
            `
                SELECT
                    id,
                    customer_id,
                    currency,
                    status,
                    expires_at,

                    CASE
                        WHEN expires_at IS NOT NULL

                        AND expires_at <= UTC_TIMESTAMP()

                        THEN 1

                        ELSE 0
                    END AS is_expired

                FROM carts

                WHERE id = ?

                AND customer_id = ?

                LIMIT 1

                FOR UPDATE
            `,
            [
                normalizedCartId,
                normalizedCustomerId,
            ],
        );

    if (!row) {
        throw new OrdersRepositoryError(
            'The requested cart could not be found.',
            'CART_NOT_FOUND',
            404,
        );
    }

    if (row.status !== 'active') {
        throw new OrdersRepositoryError(
            'The cart is no longer active.',
            'CART_NOT_ACTIVE',
            409,
        );
    }

    if (
        row.is_expired === 1

        || row.is_expired === true

        || row.is_expired === '1'
    ) {
        throw new OrdersRepositoryError(
            'The cart has expired.',
            'CART_EXPIRED',
            409,
        );
    }

    return {
        id:
            normalizedCartId,

        cartId:
            normalizedCartId,

        customerId:
            normalizedCustomerId,

        currency:
            normalizeOrderCurrency(
                row.currency,
            ),

        status:
            row.status,

        expiresAt:
            normalizeDate(
                row.expires_at,
            ),

        locked:
            true,
    };
}

/* =========================================================
   ORDER CREATION INTEGRATION BLOCKERS
========================================================= */

export function getOrderCreationBlockers() {
    const capabilities =
        ORDERS_INTEGRATION_CAPABILITIES;

    const blockers = [];

    if (
        ordersConfig.enabled !== true

        || ordersConfig.creationEnabled !== true

        || checkoutConfig.enabled !== true
    ) {
        blockers.push(
            'ORDER_CREATION_DISABLED',
        );
    }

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

    if (!capabilities.finalPricingVerification) {
        blockers.push(
            'FINAL_PRICING_VERIFICATION_REQUIRED',
        );
    }

    if (!capabilities.destinationCoverageVerification) {
        blockers.push(
            'DESTINATION_COVERAGE_INTEGRATION_REQUIRED',
        );
    }

    if (!capabilities.paymentSettlementIntegration) {
        blockers.push(
            'PAYMENT_INTEGRATION_REQUIRED',
        );
    }

    if (!capabilities.persistentOrderConsent) {
        blockers.push(
            'ORDER_CONSENT_PERSISTENCE_REQUIRED',
        );
    }

    return blockers;
}

export function assertOrderCreationIntegrationsReady() {
    assertOrderCreationEnabled();

    const blockers =
        getOrderCreationBlockers();

    if (blockers.length > 0) {
        throw new OrdersRepositoryError(
            'Required order creation integrations are incomplete.',

            'ORDER_CREATION_INTEGRATION_INCOMPLETE',

            503,

            {
                blockers,
            },
        );
    }
}

/* =========================================================
   TRANSACTIONAL ORDER CREATION PREPARATION

   Performs ownership and duplicate-order checks.

   Does not insert orders, reserve stock, redeem
   coupons or create payment records.

   The returned object is not an authorization to
   persist an order.
========================================================= */

export async function prepareLockedOrderCreation(
    transaction,
    {
        customerId,
        cartId,
        expectedTotal,
        expectedCurrency,
    } = {},
) {
    assertOrderCreationEnabled();

    requireTransaction(transaction);

    const normalizedCustomerId =
        requireOrderCustomerId(
            customerId,
        );

    const normalizedCartId =
        normalizeOrderIdentifier(
            cartId,
            'cartId',
        );

    const totalMinorUnits =
        orderMoneyToMinorUnits(
            expectedTotal,
        );

    const currency =
        normalizeOrderCurrency(
            expectedCurrency,
        );

    /*
     * Maintain cart-first lock ordering.
     *
     * This preparation helper is not called inside
     * createOrderFromCheckout because Checkout owns
     * its own transaction.
     */

    const cart =
        await lockCustomerOrderCart(
            transaction,
            {
                customerId:
                    normalizedCustomerId,

                cartId:
                    normalizedCartId,
            },
        );

    const existingOrder =
        await lockCustomerOrderByCart(
            transaction,
            {
                customerId:
                    normalizedCustomerId,

                cartId:
                    normalizedCartId,
            },
        );

    if (existingOrder) {
        throw new OrdersRepositoryError(
            'An order already exists for this cart.',
            'ORDER_ALREADY_EXISTS',
            409,
        );
    }

    if (cart.currency !== currency) {
        throw new OrdersRepositoryError(
            'The cart currency has changed.',
            'ORDER_CURRENCY_MISMATCH',
            409,
        );
    }

    return {
        customerId:
            normalizedCustomerId,

        cartId:
            normalizedCartId,

        expectedTotal:
            orderMinorUnitsToMoney(
                totalMinorUnits,
            ),

        expectedTotalMinorUnits:
            totalMinorUnits,

        expectedCurrency:
            currency,

        cartLocked:
            true,

        cartOwnershipVerified:
            true,

        duplicateOrderFound:
            false,

        persistentIdempotencyVerified:
            false,

        inventoryReserved:
            false,

        finalPricingVerified:
            false,

        deliveryVerified:
            false,

        paymentReady:
            false,

        canCreateOrder:
            false,

        blockers:
            getOrderCreationBlockers(),
    };
}

/* =========================================================
   GUEST ORDER ACCESS GUARD

   Email addresses, phone numbers and order numbers
   are not sufficient guest ownership credentials.
========================================================= */

export function assertGuestOrderAccessSupported() {
    throw new OrdersRepositoryError(
        'Verified guest order access is not currently supported.',

        'GUEST_ORDER_ACCESS_UNSUPPORTED',

        401,
    );
}

/* =========================================================
   ORDER CREATION DELEGATION

   Existing Checkout persistence remains the single
   owner of:

   - Final checkout locking
   - Order insertion
   - Order item insertion
   - Coupon redemption
   - Cart conversion

   Do not wrap this function in another transaction.

   The owner object must come from the authenticated
   Cart/Checkout service, never from request input.
========================================================= */

export async function createCustomerOrderFromCheckout({
    customerId,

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
} = {}) {
    assertOrderCreationEnabled();

    const normalizedCustomerId =
        requireOrderCustomerId(
            customerId,
        );

    const normalizedCartId =
        normalizeOrderIdentifier(
            cartId,
            'cartId',
        );

    if (
        !owner

        || typeof owner !== 'object'

        || Array.isArray(owner)

        || owner.customerId == null
    ) {
        throw new OrdersRepositoryError(
            'An authenticated checkout owner is required.',
            'INVALID_CHECKOUT_OWNER',
            401,
        );
    }

    const ownerCustomerId =
        requireOrderCustomerId(
            owner.customerId,
        );

    if (
        ownerCustomerId !== normalizedCustomerId

        || owner.isGuest === true

        || owner.guestTokenHash != null
    ) {
        throw new OrdersRepositoryError(
            'The checkout owner does not match the authenticated customer.',
            'CHECKOUT_OWNER_MISMATCH',
            403,
        );
    }

    const normalizedTotal =
        normalizeMoney(
            expectedTotal,
        );

    const normalizedCurrency =
        normalizeOrderCurrency(
            expectedCurrency,
        );

    const normalizedNotes =
        normalizeText(
            customerNotes,
            'customerNotes',

            ORDERS_REPOSITORY_LIMITS
                .MAX_CUSTOMER_NOTES_LENGTH,
        );

    /*
     * Fail closed.
     *
     * Never allow client-provided booleans to bypass
     * these integration requirements.
     */

    assertOrderCreationIntegrationsReady();

    /*
     * This delegation becomes reachable only after
     * the missing integrations are implemented.
     *
     * Checkout retains its own independent guards.
     */

    return createOrderFromCheckout({
        cartId:
            normalizedCartId,

        owner,

        contact,

        address,

        couponCode,

        deliveryMethodId,

        deliveryMethodCode,

        expectedTotal:
            normalizedTotal,

        expectedCurrency:
            normalizedCurrency,

        customerNotes:
            normalizedNotes,
    });
}

/* =========================================================
   ORDER STATUS TRANSITION VALIDATION
========================================================= */

export function canTransitionOrderStatus(
    currentStatus,
    nextStatus,
) {
    const current =
        normalizeOrderStatus(
            currentStatus,
        );

    const next =
        normalizeOrderStatus(
            nextStatus,
        );

    return ORDER_STATUS_TRANSITIONS[current]
        .includes(next);
}

export function assertOrderStatusTransition(
    currentStatus,
    nextStatus,
) {
    if (
        !canTransitionOrderStatus(
            currentStatus,
            nextStatus,
        )
    ) {
        throw new OrdersRepositoryError(
            'The requested order status transition is not allowed.',

            'INVALID_ORDER_STATUS_TRANSITION',

            409,

            {
                currentStatus,
                nextStatus,
            },
        );
    }

    return true;
}

/* =========================================================
   PAYMENT STATUS TRANSITION VALIDATION
========================================================= */

export function canTransitionOrderPaymentStatus(
    currentStatus,
    nextStatus,
) {
    const current =
        normalizeOrderPaymentStatus(
            currentStatus,
        );

    const next =
        normalizeOrderPaymentStatus(
            nextStatus,
        );

    return ORDER_PAYMENT_STATUS_TRANSITIONS[current]
        .includes(next);
}

export function assertOrderPaymentStatusTransition(
    currentStatus,
    nextStatus,
) {
    if (
        !canTransitionOrderPaymentStatus(
            currentStatus,
            nextStatus,
        )
    ) {
        throw new OrdersRepositoryError(
            'The requested payment status transition is not allowed.',

            'INVALID_ORDER_PAYMENT_STATUS_TRANSITION',

            409,

            {
                currentStatus,
                nextStatus,
            },
        );
    }

    return true;
}

/* =========================================================
   STATUS TRANSITION INTEGRATION ASSESSMENT
========================================================= */

export function evaluateOrderStatusTransition(
    order,
    nextStatus,
) {
    if (!order) {
        throw new OrdersRepositoryError(
            'An order is required.',
            'INVALID_ORDER_DATA',
            500,
        );
    }

    const allowed =
        canTransitionOrderStatus(
            order.status,
            nextStatus,
        );

    const blockers = [];

    if (!allowed) {
        blockers.push(
            'INVALID_ORDER_STATUS_TRANSITION',
        );
    }

    switch (nextStatus) {
        case ORDER_STATUSES.CONFIRMED:
            if (
                order.paymentStatus !==
                ORDER_PAYMENT_STATUSES.PAID
            ) {
                blockers.push(
                    'ORDER_PAYMENT_REQUIRED',
                );
            }

            blockers.push(
                'PAYMENT_SETTLEMENT_VERIFICATION_REQUIRED',

                'INVENTORY_RESERVATION_VERIFICATION_REQUIRED',
            );

            break;

        case ORDER_STATUSES.PROCESSING:
            blockers.push(
                'ORDER_FULFILMENT_INTEGRATION_REQUIRED',
            );

            break;

        case ORDER_STATUSES.SHIPPED:
        case ORDER_STATUSES.DELIVERED:
            blockers.push(
                'SHIPMENT_LIFECYCLE_INTEGRATION_REQUIRED',
            );

            break;

        case ORDER_STATUSES.CANCELLED:
            blockers.push(
                'ORDER_CANCELLATION_WORKFLOW_REQUIRED',
            );

            break;

        case ORDER_STATUSES.REFUNDED:
            blockers.push(
                'PAYMENT_REFUND_VERIFICATION_REQUIRED',
            );

            break;

        default:
            blockers.push(
                'ORDER_TRANSITION_UNSUPPORTED',
            );
    }

    if (
        !ORDERS_INTEGRATION_CAPABILITIES
            .orderStatusEventHistory
    ) {
        blockers.push(
            'ORDER_STATUS_AUDIT_INTEGRATION_REQUIRED',
        );
    }

    return {
        currentStatus:
            order.status,

        nextStatus,

        transitionAllowed:
            allowed,

        canApply:
            blockers.length === 0,

        blockers:
            [...new Set(blockers)],
    };
}

/* =========================================================
   TRANSACTIONAL STATUS TRANSITION PREPARATION

   No public generic UPDATE status operation is
   exposed while lifecycle integrations are missing.
========================================================= */

export async function prepareLockedOrderStatusTransition(
    transaction,
    {
        customerId,

        orderId = null,

        orderNumber = null,

        expectedStatus,

        nextStatus,
    } = {},
) {
    assertOrdersEnabled();

    requireTransaction(transaction);

    const order =
        await lockCustomerOrder(
            transaction,
            {
                customerId,
                orderId,
                orderNumber,
            },
        );

    const normalizedExpectedStatus =
        normalizeOrderStatus(
            expectedStatus,
        );

    if (
        order.status !== normalizedExpectedStatus
    ) {
        throw new OrdersRepositoryError(
            'The order status has changed.',
            'ORDER_STATUS_CONFLICT',
            409,
        );
    }

    assertOrderStatusTransition(
        order.status,
        nextStatus,
    );

    const assessment =
        evaluateOrderStatusTransition(
            order,
            nextStatus,
        );

    return {
        order,

        ...assessment,

        orderLocked:
            true,

        expectedStatusVerified:
            true,

        mutationApplied:
            false,
    };
}

/* =========================================================
   CUSTOMER CANCELLATION ELIGIBILITY LOOKUP
========================================================= */

export async function getCustomerOrderCancellationEligibility(
    input,
) {
    assertOrderCancellationEnabled();

    return withTransaction(
        async (transaction) => {
            const order =
                await findOwnedOrder(
                    input,
                    transaction,
                );

            if (!order) {
                throw new OrdersRepositoryError(
                    'The requested order could not be found.',
                    'ORDER_NOT_FOUND',
                    404,
                );
            }

            const payments =
                await readOwnedOrderPayments(
                    {
                        customerId:
                            order.customerId,

                        orderId:
                            order.id,
                    },

                    transaction,
                );

            return {
                orderId:
                    order.id,

                orderNumber:
                    order.orderNumber,

                orderStatus:
                    order.status,

                paymentStatus:
                    order.paymentStatus,

                ...evaluateOrderCancellation(
                    order,
                    payments,
                ),
            };
        },
        {
            isolationLevel:
                'REPEATABLE READ',
        },
    );
}

/* =========================================================
   TRANSACTIONAL CANCELLATION PREPARATION

   Lock order first, then related payment records.

   The future Payments module must preserve this
   lock ordering for cancellation and settlement.
========================================================= */

export async function prepareLockedOrderCancellation(
    transaction,
    input,
) {
    assertOrderCancellationEnabled();

    requireTransaction(transaction);

    const order =
        await lockCustomerOrder(
            transaction,
            input,
        );

    const payments =
        await readOwnedOrderPayments(
            {
                customerId:
                    order.customerId,

                orderId:
                    order.id,
            },

            transaction,

            {
                lock: true,
            },
        );

    const cancellation =
        evaluateOrderCancellation(
            order,
            payments,
        );

    return {
        order,

        payments,

        cancellation,

        orderLocked:
            true,

        existingPaymentRowsLocked:
            true,

        inventoryReleased:
            false,

        couponReversed:
            false,

        paymentCancelled:
            false,

        cancellationApplied:
            false,
    };
}

/* =========================================================
   CUSTOMER ORDER CANCELLATION

   Intentionally fails closed until the complete
   cancellation workflow exists.

   Never mark an order cancelled without releasing
   inventory and reconciling payments and coupons.
========================================================= */

export async function cancelCustomerOrder(input) {
    assertOrderCancellationEnabled();

    return withTransaction(
        async (transaction) => {
            const prepared =
                await prepareLockedOrderCancellation(
                    transaction,
                    input,
                );

            const assessment =
                prepared.cancellation;

            if (
                !assessment.statusEligible

                || !assessment.paymentStatusEligible
            ) {
                throw new OrdersRepositoryError(
                    'This order is not eligible for customer cancellation.',

                    'ORDER_NOT_CANCELLABLE',

                    409,

                    {
                        blockers:
                            assessment.blockers,
                    },
                );
            }

            throw new OrdersRepositoryError(
                'The required order cancellation integrations are incomplete.',

                'ORDER_CANCELLATION_INTEGRATION_INCOMPLETE',

                503,

                {
                    blockers:
                        assessment.blockers,
                },
            );
        },
    );
}

/* =========================================================
   CUSTOMER ORDER TRACKING

   Delegate stored tracking retrieval to Delivery.

   Orders adds its own tracking feature guard.

   Do not generate tracking events, carrier names
   or shipment records.
========================================================= */

export async function getCustomerOrderTracking(input) {
    assertOrderTrackingEnabled();

    const customerId =
        requireOrderCustomerId(
            input?.customerId,
        );

    const selection =
        normalizeOrderSelection({
            orderId:
                input?.orderId ?? null,

            orderNumber:
                input?.orderNumber ?? null,
        });

    const tracking =
        await getStoredDeliveryTracking({
            customerId,

            ...selection,
        });

    if (!tracking) {
        throw new OrdersRepositoryError(
            'The requested order could not be found.',
            'ORDER_NOT_FOUND',
            404,
        );
    }

    const trackingUrl =
        normalizeOrderTrackingUrl(
            tracking.trackingUrl,
        );

    return {
        orderId:
            tracking.orderId,

        orderNumber:
            tracking.orderNumber,

        status:
            tracking.orderStatus
            ?? tracking.status,

        orderStatus:
            tracking.orderStatus
            ?? tracking.status,

        paymentStatus:
            tracking.paymentStatus,

        deliveryMethodId:
            tracking.deliveryMethodId ?? null,

        deliveryMethod:
            tracking.deliveryMethod ?? null,

        trackingNumber:
            tracking.trackingNumber ?? null,

        trackingUrl,

        trackingAvailable:
            Boolean(
                tracking.trackingNumber
                || trackingUrl,
            ),

        deliveryStatus:
            null,

        fulfilmentStatus:
            null,

        carrier:
            null,

        shipmentId:
            null,

        shipments:
            [],

        events:
            [],

        trackingEvents:
            [],

        estimatedArrival:
            null,

        shippedAt:
            null,

        deliveredAt:
            null,

        liveTrackingAvailable:
            false,

        trackingHistoryAvailable:
            false,

        updatedAt:
            tracking.updatedAt ?? null,
    };
}

/* =========================================================
   PENDING ORDER EXPIRY ASSESSMENT

   An expired timestamp does not authorize an
   automatic cancellation.

   Inventory and payment reconciliation must
   occur before an expiry mutation.
========================================================= */

export function evaluatePendingOrderExpiry(
    order,
    {
        now = new Date(),
    } = {},
) {
    if (!order) {
        throw new OrdersRepositoryError(
            'An order is required.',
            'INVALID_ORDER_DATA',
            500,
        );
    }

    const normalizedNow =
        normalizeDate(now);

    if (!normalizedNow) {
        throw new OrdersRepositoryError(
            'An expiry assessment date is required.',
            'INVALID_ORDER_DATE',
            422,
        );
    }

    const pendingPayment =
        order.status ===
        ORDER_STATUSES.PENDING_PAYMENT;

    const hasExpiry =
        order.expiresAt !== null

        && order.expiresAt !== undefined;

    const expired =
        pendingPayment

        && hasExpiry

        && Date.parse(order.expiresAt)
        <= Date.parse(normalizedNow);

    return {
        orderId:
            order.id,

        pendingPayment,

        expiresAt:
            order.expiresAt ?? null,

        expired,

        canAutomaticallyCancel:
            false,

        requiresPaymentReconciliation:
            expired,

        requiresInventoryRelease:
            expired,

        assessedAt:
            normalizedNow,
    };
}

/* =========================================================
   ORDER REPOSITORY CONFIGURATION

   Feature flags describe configured availability.

   Readiness flags describe actual integration
   readiness.

   These concepts must not be conflated.
========================================================= */

export function getOrdersRepositoryConfiguration() {
    const enabled =
        ordersConfig.enabled === true;

    const creationBlockers =
        getOrderCreationBlockers();

    return {
        enabled,

        creationEnabled:
            enabled

            && ordersConfig.creationEnabled === true

            && checkoutConfig.enabled === true,

        historyEnabled:
            enabled

            && ordersConfig.historyEnabled === true,

        trackingEnabled:
            enabled

            && ordersConfig.trackingEnabled === true,

        cancellationEnabled:
            enabled

            && ordersConfig.cancellationEnabled === true,

        orderNumberPrefix:
            ordersConfig.numberPrefix,

        defaultPageSize:
            ordersConfig.defaultPageSize,

        maxPageSize:
            ordersConfig.maxPageSize,

        pendingExpiryMinutes:
            ordersConfig.pendingExpiryMinutes,

        inventoryReservationMinutes:
            ordersConfig.inventoryReservationMinutes,

        orderCreationReady:
            creationBlockers.length === 0,

        orderCancellationReady:
            false,

        paymentInitiationReady:
            false,

        livePaymentsSupported:
            false,

        guestOrderAccessSupported:
            false,

        persistentIdempotencySupported:
            false,

        historicalOrderItemsSupported:
            true,

        storedTrackingSupported:
            true,

        liveTrackingSupported:
            false,

        creationBlockers,

        capabilities:
            ORDERS_INTEGRATION_CAPABILITIES,
    };
}

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default Object.freeze({
    OrdersRepositoryError,

    ORDERS_REPOSITORY_LIMITS,

    ORDER_STATUSES,

    ORDER_PAYMENT_STATUSES,

    PAYMENT_RECORD_STATUSES,

    ORDER_STATUS_TRANSITIONS,

    ORDER_PAYMENT_STATUS_TRANSITIONS,

    ORDER_SORT_OPTIONS,

    ORDERS_INTEGRATION_CAPABILITIES,

    assertOrdersEnabled,

    assertOrderCreationEnabled,

    assertOrderHistoryEnabled,

    assertOrderTrackingEnabled,

    assertOrderCancellationEnabled,

    normalizeOrderIdentifier,

    normalizeOrderNumber,

    normalizeOrderSelection,

    requireOrderCustomerId,

    orderMoneyToMinorUnits,

    orderMinorUnitsToMoney,

    normalizeOrderCurrency,

    normalizeOrderStatus,

    normalizeOrderPaymentStatus,

    normalizePaymentRecordStatus,

    normalizeOrderPagination,

    normalizeOrderTrackingUrl,

    mapOrderTotals,

    mapOrderItem,

    mapOrderPayment,

    mapOrder,

    findCustomerOrder,

    requireCustomerOrder,

    lockCustomerOrder,

    listCustomerOrderItems,

    listCustomerOrderPayments,

    findCustomerOrderPaymentByReference,

    evaluateOrderSnapshotConsistency,

    summarizeOrderPayments,

    evaluateOrderCancellation,

    getCustomerOrderDetails,

    normalizeCustomerOrderFilters,

    listCustomerOrders,

    findCustomerOrderByCart,

    lockCustomerOrderByCart,

    lockCustomerOrderCart,

    getOrderCreationBlockers,

    assertOrderCreationIntegrationsReady,

    prepareLockedOrderCreation,

    assertGuestOrderAccessSupported,

    createCustomerOrderFromCheckout,

    canTransitionOrderStatus,

    assertOrderStatusTransition,

    canTransitionOrderPaymentStatus,

    assertOrderPaymentStatusTransition,

    evaluateOrderStatusTransition,

    prepareLockedOrderStatusTransition,

    getCustomerOrderCancellationEligibility,

    prepareLockedOrderCancellation,

    cancelCustomerOrder,

    getCustomerOrderTracking,

    evaluatePendingOrderExpiry,

    getOrdersRepositoryConfiguration,
});
