/* =========================================================
   SUE - INVENTORY LIFECYCLE ADAPTER

   SUE_INVENTORY_PARENT_LIFECYCLE_V1

   Internal transactional integration for:
   - Verified payment settlement
   - Order cancellation
   - Definitively failed payments
   - Expired order cancellation
   - Administrative cancellation

   This module does not verify external payments.
   This module does not independently change order status.
   This module does not create nested transactions.
========================================================= */

import {
    INVENTORY_MOVEMENT_SOURCES,
} from './inventory.constants.js';

import {
    lockInventoryOrder,
} from './inventory.repository.js';

import {
    InventoryServiceError,
    getOrderInventoryState,
    assertOrderInventoryReserved,
    assertOrderInventoryCommitted,
    commitPaidOrderInventory,
    releaseCancelledOrderInventory,
    releaseFailedPaymentInventory,
    releaseExpiredOrderInventory,
    releaseAdministrativeOrderInventory,
    normalizeInventoryServiceError,
} from './inventory.service.js';


// ==================================================
// CONSTANTS
// ==================================================

const SOURCE = INVENTORY_MOVEMENT_SOURCES;

export const INVENTORY_LIFECYCLE_EVENTS =
    Object.freeze({
        PAYMENT_SETTLED: 'payment_settled',

        ORDER_CANCELLED: 'order_cancelled',

        PAYMENT_FAILED: 'payment_failed',

        ORDER_EXPIRED: 'order_expired',

        ADMINISTRATIVE_CANCELLATION:
            'administrative_cancellation',
    });


export const INVENTORY_LIFECYCLE_ERROR_CODES =
    Object.freeze({
        INVALID_INPUT:
            'INVENTORY_LIFECYCLE_INVALID_INPUT',

        TRANSACTION_REQUIRED:
            'INVENTORY_LIFECYCLE_TRANSACTION_REQUIRED',

        INVALID_ORDER_STATE:
            'INVENTORY_LIFECYCLE_INVALID_ORDER_STATE',

        PAYMENT_PROTECTED:
            'INVENTORY_LIFECYCLE_PAYMENT_PROTECTED',

        PAYMENT_NOT_SETTLED:
            'INVENTORY_LIFECYCLE_PAYMENT_NOT_SETTLED',

        RESERVATION_REQUIRED:
            'INVENTORY_LIFECYCLE_RESERVATION_REQUIRED',

        INCONSISTENT_STATE:
            'INVENTORY_LIFECYCLE_INCONSISTENT_STATE',

        OPERATION_FAILED:
            'INVENTORY_LIFECYCLE_OPERATION_FAILED',

        CANCELLED:
            'INVENTORY_LIFECYCLE_CANCELLED',
    });


const ERRORS = INVENTORY_LIFECYCLE_ERROR_CODES;


// ==================================================
// ERROR CLASS
// ==================================================

export class InventoryLifecycleError extends Error {
    constructor(
        code,
        message,
        {
            statusCode = 500,
            cause = null,
        } = {},
    ) {
        super(
            message,
            cause ? { cause } : undefined,
        );

        this.name = 'InventoryLifecycleError';
        this.code = code;
        this.statusCode = statusCode;
        this.status = statusCode;
        this.isOperational = statusCode < 500;
    }
}


function fail(
    code,
    message,
    statusCode = 409,
) {
    throw new InventoryLifecycleError(
        code,
        message,
        { statusCode },
    );
}


// ==================================================
// INPUT VALIDATION
// ==================================================

function normalizeId(value, field = 'orderId') {
    if (
        !['string', 'number', 'bigint']
            .includes(typeof value)
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            `Invalid ${field}.`,
            400,
        );
    }

    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            `Invalid ${field}.`,
            400,
        );
    }

    const id = String(value).trim();

    if (
        !/^[1-9]\d{0,19}$/.test(id)
        || BigInt(id) > 18446744073709551615n
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            `Invalid ${field}.`,
            400,
        );
    }

    return id;
}


function requireTransaction(transaction) {
    if (
        !transaction
        || typeof transaction.queryOne !== 'function'
        || typeof transaction.queryMany !== 'function'
        || typeof transaction.execute !== 'function'
    ) {
        fail(
            ERRORS.TRANSACTION_REQUIRED,
            'An active parent transaction is required.',
            500,
        );
    }

    return transaction;
}


// ==================================================
// OPERATION CONTEXT
// ==================================================

async function assertOperationActive({
    signal = null,
    assertLockOwnership = null,
    throwIfCancelled = null,
} = {}) {
    if (signal?.aborted) {
        fail(
            ERRORS.CANCELLED,
            'The inventory lifecycle operation was cancelled.',
            503,
        );
    }

    if (throwIfCancelled !== null) {
        if (typeof throwIfCancelled !== 'function') {
            fail(
                ERRORS.INVALID_INPUT,
                'Invalid cancellation callback.',
                400,
            );
        }

        await throwIfCancelled();
    }

    if (assertLockOwnership !== null) {
        if (typeof assertLockOwnership !== 'function') {
            fail(
                ERRORS.INVALID_INPUT,
                'Invalid lock ownership callback.',
                400,
            );
        }

        await assertLockOwnership();
    }

    if (signal?.aborted) {
        fail(
            ERRORS.CANCELLED,
            'The inventory lifecycle operation was cancelled.',
            503,
        );
    }
}


// ==================================================
// ERROR NORMALIZATION
// ==================================================

export function normalizeInventoryLifecycleError(error) {
    if (error instanceof InventoryLifecycleError) {
        return error;
    }

    const normalized =
        error instanceof InventoryServiceError
            ? error
            : normalizeInventoryServiceError(error);

    return new InventoryLifecycleError(
        normalized.code ?? ERRORS.OPERATION_FAILED,

        normalized.statusCode < 500
            ? normalized.message
            : 'The inventory lifecycle operation failed.',

        {
            statusCode:
                normalized.statusCode ?? 500,

            cause: error,
        },
    );
}


// ==================================================
// SHARED TRANSACTION WRAPPER
// ==================================================

async function executeLifecycleOperation(
    transaction,
    operation,
    context = {},
) {
    requireTransaction(transaction);

    try {
        await assertOperationActive(context);

        const result =
            await operation(transaction);

        await assertOperationActive(context);

        return result;
    } catch (error) {
        throw normalizeInventoryLifecycleError(error);
    }
}


// ==================================================
// PAYMENT ROW LOCKING
//
// The parent order must be locked first.
// All payment mutation paths must eventually follow
// this same lock ordering convention.
// ==================================================

async function lockOrderPaymentRows(
    transaction,
    orderId,
) {
    requireTransaction(transaction);

    const id = normalizeId(orderId);

    const rows = await transaction.queryMany(
        `
        SELECT
            id,
            order_id,
            status,
            amount,
            currency,
            is_test

        FROM payments

        WHERE order_id = ?

        ORDER BY id ASC

        FOR UPDATE
        `,
        [id],
    );

    if (!Array.isArray(rows)) {
        fail(
            ERRORS.INCONSISTENT_STATE,
            'Invalid order payment collection.',
            500,
        );
    }

    return rows.map((row) => ({
        id: normalizeId(row.id, 'paymentId'),

        orderId: normalizeId(
            row.order_id,
            'orderId',
        ),

        status: row.status,

        amount: String(row.amount),

        currency: row.currency,

        isTest: Number(row.is_test) === 1,
    }));
}


// ==================================================
// PAYMENT PROTECTION
//
// Only explicitly failed or cancelled payment rows
// are eligible for inventory release.
//
// Unknown states fail closed.
// ==================================================

function assertPaymentsSafeForRelease(payments) {
    const safeStatuses = new Set([
        'failed',
        'cancelled',
    ]);

    for (const payment of payments) {
        if (!safeStatuses.has(payment.status)) {
            fail(
                ERRORS.PAYMENT_PROTECTED,
                'Inventory cannot be released while an order payment requires protection.',
            );
        }
    }
}


// ==================================================
// PRE-SETTLEMENT RESERVATION VALIDATION
//
// Call after provider verification, but before
// changing the order to paid.
// ==================================================

export async function prepareInventoryForPaymentSettlement(
    transaction,
    {
        orderId,
        signal = null,
    } = {},
) {
    const id = normalizeId(orderId);

    return executeLifecycleOperation(
        transaction,

        async (tx) => {
            const order =
                await lockInventoryOrder(
                    tx,
                    id,
                );

            if (order.status !== 'pending_payment') {
                fail(
                    ERRORS.INVALID_ORDER_STATE,
                    'The order is not awaiting payment.',
                );
            }

            if (
                !['unpaid', 'pending']
                    .includes(order.paymentStatus)
            ) {
                fail(
                    ERRORS.INVALID_ORDER_STATE,
                    'The order payment state is invalid.',
                );
            }

            if (order.isExpired) {
                fail(
                    ERRORS.INVALID_ORDER_STATE,
                    'The order has expired and requires settlement review.',
                );
            }

            const payments =
                await lockOrderPaymentRows(
                    tx,
                    id,
                );

            const inventory =
                await assertOrderInventoryReserved(
                    tx,
                    id,
                );

            return {
                orderId: id,

                ready: true,

                reservationCount:
                    inventory.reservationCount,

                reservedQuantity:
                    inventory.reservedQuantity,

                paymentCount:
                    payments.length,
            };
        },

        { signal },
    );
}


// ==================================================
// POST-SETTLEMENT INVENTORY COMMITMENT
//
// The verified payment and paid order state must
// already have been persisted in this transaction.
//
// A completed payment row is necessary but is not
// itself evidence of external provider verification.
// ==================================================

export async function finalizePaidOrderInventory(
    transaction,
    {
        orderId,
        paymentId,
        signal = null,
    } = {},
) {
    const id = normalizeId(orderId);

    const normalizedPaymentId =
        normalizeId(
            paymentId,
            'paymentId',
        );

    return executeLifecycleOperation(
        transaction,

        async (tx) => {
            const order =
                await lockInventoryOrder(
                    tx,
                    id,
                );

            if (
                order.paymentStatus !== 'paid'
                || ![
                    'pending_payment',
                    'confirmed',
                    'processing',
                ].includes(order.status)
            ) {
                fail(
                    ERRORS.INVALID_ORDER_STATE,
                    'The order is not in a valid paid state.',
                );
            }

            const payments =
                await lockOrderPaymentRows(
                    tx,
                    id,
                );

            const payment = payments.find(
                (item) =>
                    item.id === normalizedPaymentId,
            );

            if (
                !payment
                || payment.orderId !== id
                || payment.status !== 'completed'
            ) {
                fail(
                    ERRORS.PAYMENT_NOT_SETTLED,
                    'A completed payment belonging to the order is required.',
                );
            }

            const current =
                await getOrderInventoryState(
                    id,
                    { transaction: tx },
                );

            if (current.state === 'committed') {
                const verified =
                    await assertOrderInventoryCommitted(
                        tx,
                        id,
                    );

                return {
                    orderId: id,

                    paymentId: normalizedPaymentId,

                    state: 'committed',

                    alreadyCommitted: true,

                    reservationCount:
                        verified.reservationCount,

                    committedQuantity:
                        verified.committedQuantity,
                };
            }

            if (current.state !== 'reserved') {
                fail(
                    ERRORS.RESERVATION_REQUIRED,
                    'A complete reserved inventory set is required.',
                );
            }

            await assertOrderInventoryReserved(
                tx,
                id,
            );

            await commitPaidOrderInventory(
                tx,
                {
                    orderId: id,
                    signal,
                },
            );

            const verified =
                await assertOrderInventoryCommitted(
                    tx,
                    id,
                );

            return {
                orderId: id,

                paymentId: normalizedPaymentId,

                state: 'committed',

                alreadyCommitted: false,

                reservationCount:
                    verified.reservationCount,

                committedQuantity:
                    verified.committedQuantity,
            };
        },

        { signal },
    );
}


// ==================================================
// PRE-CANCELLATION VALIDATION
//
// This function does not cancel an order.
// It only establishes whether inventory can safely
// participate in the parent cancellation transaction.
// ==================================================

export async function prepareInventoryForOrderCancellation(
    transaction,
    {
        orderId,
        signal = null,
    } = {},
) {
    const id = normalizeId(orderId);

    return executeLifecycleOperation(
        transaction,

        async (tx) => {
            const order =
                await lockInventoryOrder(
                    tx,
                    id,
                );

            if (
                ![
                    'pending_payment',
                    'cancelled',
                ].includes(order.status)
                || ![
                    'unpaid',
                    'failed',
                ].includes(order.paymentStatus)
            ) {
                fail(
                    ERRORS.INVALID_ORDER_STATE,
                    'The order is not eligible for inventory release.',
                );
            }

            const payments =
                await lockOrderPaymentRows(
                    tx,
                    id,
                );

            assertPaymentsSafeForRelease(payments);

            const inventory =
                await getOrderInventoryState(
                    id,
                    { transaction: tx },
                );

            if (
                inventory.state === 'committed'
                || inventory.state === 'inconsistent'
            ) {
                fail(
                    ERRORS.INCONSISTENT_STATE,
                    'The inventory state requires administrative review.',
                );
            }

            if (inventory.state === 'reserved') {
                await assertOrderInventoryReserved(
                    tx,
                    id,
                );
            }

            if (
                inventory.state === 'released'
                && order.status !== 'cancelled'
            ) {
                fail(
                    ERRORS.INCONSISTENT_STATE,
                    'Inventory was released before order cancellation.',
                );
            }

            return {
                orderId: id,

                eligible: true,

                inventoryState:
                    inventory.state,

                hasReservations:
                    inventory.hasReservations,

                reservationCount:
                    inventory.reservationCount,

                reservedQuantity:
                    inventory.reservedQuantity,
            };
        },

        { signal },
    );
}


// ==================================================
// POST-CANCELLATION INVENTORY RELEASE
//
// The parent transaction must already have changed
// the order status to cancelled.
// ==================================================

export async function finalizeCancelledOrderInventory(
    transaction,
    {
        orderId,

        event =
        INVENTORY_LIFECYCLE_EVENTS.ORDER_CANCELLED,

        source = SOURCE.CUSTOMER,

        signal = null,

        assertLockOwnership = null,

        throwIfCancelled = null,
    } = {},
) {
    const id = normalizeId(orderId);

    const allowedEvents = [
        INVENTORY_LIFECYCLE_EVENTS.ORDER_CANCELLED,

        INVENTORY_LIFECYCLE_EVENTS.PAYMENT_FAILED,

        INVENTORY_LIFECYCLE_EVENTS.ORDER_EXPIRED,

        INVENTORY_LIFECYCLE_EVENTS
            .ADMINISTRATIVE_CANCELLATION,
    ];

    if (!allowedEvents.includes(event)) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid inventory release event.',
            400,
        );
    }

    const context = {
        signal,
        assertLockOwnership,
        throwIfCancelled,
    };

    return executeLifecycleOperation(
        transaction,

        async (tx) => {
            const order =
                await lockInventoryOrder(
                    tx,
                    id,
                );

            if (
                order.status !== 'cancelled'
                || ![
                    'unpaid',
                    'failed',
                ].includes(order.paymentStatus)
            ) {
                fail(
                    ERRORS.INVALID_ORDER_STATE,
                    'A cancelled unpaid or failed-payment order is required.',
                );
            }

            if (
                event === INVENTORY_LIFECYCLE_EVENTS
                    .PAYMENT_FAILED
                && order.paymentStatus !== 'failed'
            ) {
                fail(
                    ERRORS.INVALID_ORDER_STATE,
                    'The order payment must be definitively failed.',
                );
            }

            if (
                event === INVENTORY_LIFECYCLE_EVENTS
                    .ORDER_EXPIRED
                && !order.isExpired
            ) {
                fail(
                    ERRORS.INVALID_ORDER_STATE,
                    'The order has not expired.',
                );
            }

            const payments =
                await lockOrderPaymentRows(
                    tx,
                    id,
                );

            assertPaymentsSafeForRelease(payments);

            const before =
                await getOrderInventoryState(
                    id,
                    { transaction: tx },
                );

            // Legacy orders may have no reservations.
            // Never restore stock without a reservation.

            if (before.state === 'none') {
                return {
                    orderId: id,

                    event,

                    state: 'none',

                    hasReservations: false,

                    alreadyReleased: false,

                    releasedReservations: 0,

                    restoredQuantity: '0',
                };
            }

            if (before.state === 'released') {
                return {
                    orderId: id,

                    event,

                    state: 'released',

                    hasReservations: true,

                    alreadyReleased: true,

                    releasedReservations: 0,

                    restoredQuantity: '0',
                };
            }

            if (before.state !== 'reserved') {
                fail(
                    ERRORS.INCONSISTENT_STATE,
                    'The inventory cannot safely be released.',
                );
            }

            await assertOrderInventoryReserved(
                tx,
                id,
            );

            let result;

            switch (event) {
                case INVENTORY_LIFECYCLE_EVENTS
                    .PAYMENT_FAILED:

                    result =
                        await releaseFailedPaymentInventory(
                            tx,
                            {
                                orderId: id,
                                signal,
                            },
                        );

                    break;

                case INVENTORY_LIFECYCLE_EVENTS
                    .ORDER_EXPIRED:

                    result =
                        await releaseExpiredOrderInventory(
                            tx,
                            {
                                orderId: id,
                                signal,
                                assertLockOwnership,
                            },
                        );

                    break;

                case INVENTORY_LIFECYCLE_EVENTS
                    .ADMINISTRATIVE_CANCELLATION:

                    result =
                        await releaseAdministrativeOrderInventory(
                            tx,
                            {
                                orderId: id,
                                signal,
                            },
                        );

                    break;

                default:

                    result =
                        await releaseCancelledOrderInventory(
                            tx,
                            {
                                orderId: id,
                                source,
                                signal,
                            },
                        );
            }

            const after =
                await getOrderInventoryState(
                    id,
                    { transaction: tx },
                );

            if (
                after.state !== 'released'
                || after.reservationCount
                    !== before.reservationCount
                || after.releasedQuantity
                    !== before.reservedQuantity
                || String(result?.restoredQuantity)
                    !== before.reservedQuantity
            ) {
                fail(
                    ERRORS.INCONSISTENT_STATE,
                    'The inventory release could not be verified.',
                    500,
                );
            }

            return {
                orderId: id,

                event,

                state: 'released',

                hasReservations: true,

                alreadyReleased: false,

                releasedReservations:
                    after.releasedCount,

                restoredQuantity:
                    after.releasedQuantity,
            };
        },

        context,
    );
}


// ==================================================
// READ-ONLY LIFECYCLE INSPECTION
// ==================================================

export async function inspectOrderInventoryLifecycle(
    transaction,
    {
        orderId,
        signal = null,
    } = {},
) {
    const id = normalizeId(orderId);

    return executeLifecycleOperation(
        transaction,

        async (tx) => {
            const order =
                await lockInventoryOrder(
                    tx,
                    id,
                );

            const payments =
                await lockOrderPaymentRows(
                    tx,
                    id,
                );

            const inventory =
                await getOrderInventoryState(
                    id,
                    { transaction: tx },
                );

            const protectedPayments =
                payments.filter(
                    (payment) =>
                        ![
                            'failed',
                            'cancelled',
                        ].includes(payment.status),
                );

            return {
                orderId: id,

                orderStatus:
                    order.status,

                paymentStatus:
                    order.paymentStatus,

                isExpired:
                    order.isExpired === true,

                inventoryState:
                    inventory.state,

                reservationCount:
                    inventory.reservationCount,

                reservedQuantity:
                    inventory.reservedQuantity,

                committedQuantity:
                    inventory.committedQuantity,

                releasedQuantity:
                    inventory.releasedQuantity,

                paymentCount:
                    payments.length,

                protectedPaymentCount:
                    protectedPayments.length,

                hasProtectedPayments:
                    protectedPayments.length > 0,

                requiresReview:
                    inventory.state === 'inconsistent'
                    || (
                        order.status === 'cancelled'
                        && inventory.state === 'committed'
                    )
                    || (
                        order.paymentStatus === 'paid'
                        && inventory.state !== 'committed'
                    ),
            };
        },

        { signal },
    );
}


// ==================================================
// CAPABILITY MANIFEST
// ==================================================

export function getInventoryLifecycleCapabilities() {
    return Object.freeze({
        sharedTransactionAdapter: true,

        paymentReservationPreparation: true,

        paidOrderInventoryCommitment: true,

        cancellationPreparation: true,

        cancelledOrderInventoryRelease: true,

        failedPaymentInventoryRelease: true,

        expiredOrderInventoryRelease: true,

        administrativeInventoryRelease: true,

        duplicateCommitProtection: true,

        duplicateReleaseProtection: true,

        legacyOrderProtection: true,

        unresolvedPaymentProtection: true,

        lifecycleInspection: true,

        externalPaymentVerification: false,

        independentOrderStatusMutation: false,

        independentPaymentStatusMutation: false,

        standaloneInventoryTransactions: false,

        automaticRefundRestocking: false,

        parentPaymentIntegrationInstalled: false,

        parentCancellationIntegrationInstalled: false,

        backgroundWorkerIntegrationInstalled: false,
    });
}
