/* =========================================================
   SUE - Inventory Constants
========================================================= */

export const INVENTORY_RESERVATION_STATUSES =
    Object.freeze({
        RESERVED: 'reserved',
        COMMITTED: 'committed',
        RELEASED: 'released',
    });


export const INVENTORY_MOVEMENT_TYPES =
    Object.freeze({
        RESERVATION: 'reservation',
        RESERVATION_COMMIT: 'reservation_commit',
        RESERVATION_RELEASE: 'reservation_release',

        RESTOCK: 'restock',
        SALE_RETURN: 'sale_return',

        ADJUSTMENT_INCREASE: 'adjustment_increase',
        ADJUSTMENT_DECREASE: 'adjustment_decrease',

        DAMAGE: 'damage',
        LOSS: 'loss',
    });


export const INVENTORY_RELEASE_REASONS =
    Object.freeze({
        ORDER_EXPIRED: 'order_expired',
        ORDER_CANCELLED: 'order_cancelled',
        PAYMENT_FAILED: 'payment_failed',
        ADMINISTRATIVE: 'administrative',
    });


export const INVENTORY_MOVEMENT_SOURCES =
    Object.freeze({
        CHECKOUT: 'checkout',
        PAYMENT: 'payment',
        CUSTOMER: 'customer',
        ADMINISTRATOR: 'administrator',
        BACKGROUND_JOB: 'background_job',
        SYSTEM: 'system',
    });


export const INVENTORY_ORDER_STATUSES =
    Object.freeze({
        PENDING_PAYMENT: 'pending_payment',
        CONFIRMED: 'confirmed',
        PROCESSING: 'processing',
        SHIPPED: 'shipped',
        DELIVERED: 'delivered',
        CANCELLED: 'cancelled',
        REFUNDED: 'refunded',
    });


export const INVENTORY_ORDER_PAYMENT_STATUSES =
    Object.freeze({
        UNPAID: 'unpaid',
        PENDING: 'pending',
        PAID: 'paid',
        FAILED: 'failed',
        REFUNDED: 'refunded',
    });


export const INVENTORY_PAYMENT_STATUSES =
    Object.freeze({
        PENDING: 'pending',
        COMPLETED: 'completed',
        FAILED: 'failed',
        CANCELLED: 'cancelled',
        REFUNDED: 'refunded',
    });


export const INVENTORY_LIMITS =
    Object.freeze({
        MIN_QUANTITY: 1,
        MAX_QUANTITY: 4294967295,

        MAX_UNSIGNED_BIGINT:
            '18446744073709551615',

        DEFAULT_BATCH_SIZE: 100,
        MAX_BATCH_SIZE: 500,

        DEFAULT_PAGE_SIZE: 25,
        MAX_PAGE_SIZE: 100,

        MAX_REFERENCE_LENGTH: 150,
        MAX_REASON_LENGTH: 500,
        MAX_IDEMPOTENCY_KEY_LENGTH: 128,
    });


export const INVENTORY_ERROR_CODES =
    Object.freeze({
        INVALID_INPUT:
            'INVENTORY_INVALID_INPUT',

        INVALID_TRANSACTION:
            'INVENTORY_INVALID_TRANSACTION',

        ORDER_NOT_FOUND:
            'INVENTORY_ORDER_NOT_FOUND',

        BOOK_NOT_FOUND:
            'INVENTORY_BOOK_NOT_FOUND',

        BOOK_UNAVAILABLE:
            'INVENTORY_BOOK_UNAVAILABLE',

        INSUFFICIENT_STOCK:
            'INVENTORY_INSUFFICIENT_STOCK',

        STOCK_OVERFLOW:
            'INVENTORY_STOCK_OVERFLOW',

        INVALID_ORDER_STATE:
            'INVENTORY_INVALID_ORDER_STATE',

        INVALID_PAYMENT_STATE:
            'INVENTORY_INVALID_PAYMENT_STATE',

        PAYMENT_PROTECTED:
            'INVENTORY_PAYMENT_PROTECTED',

        ORDER_EXPIRED:
            'INVENTORY_ORDER_EXPIRED',

        ORDER_NOT_EXPIRED:
            'INVENTORY_ORDER_NOT_EXPIRED',

        ORDER_ITEMS_MISSING:
            'INVENTORY_ORDER_ITEMS_MISSING',

        RESERVATION_NOT_FOUND:
            'INVENTORY_RESERVATION_NOT_FOUND',

        RESERVATION_CONFLICT:
            'INVENTORY_RESERVATION_CONFLICT',

        INVALID_RESERVATION_STATE:
            'INVENTORY_INVALID_RESERVATION_STATE',

        MUTATION_FAILED:
            'INVENTORY_MUTATION_FAILED',

        DATA_INCONSISTENT:
            'INVENTORY_DATA_INCONSISTENT',
    });
