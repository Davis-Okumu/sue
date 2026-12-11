/* =========================================================
   SUE - ORDER INVENTORY CANCELLATION ADAPTER

   SUE_ORDER_INVENTORY_CANCELLATION_V1

   Internal transaction-scoped cancellation contract.

   Responsibilities:
   - Validate cancellation inventory eligibility.
   - Protect unresolved payments.
   - Restore recorded inventory reservations.
   - Prevent duplicate stock restoration.
   - Protect legacy orders.
   - Support future expired-order processing.

   This module does not authorize customer requests.
   This module does not independently cancel orders.
   This module does not independently mutate payments.
   This module does not create standalone transactions.
========================================================= */

import {
    INVENTORY_MOVEMENT_SOURCES,
} from '../inventory/inventory.constants.js';

import {
    lockInventoryOrder,
} from '../inventory/inventory.repository.js';

import {
    INVENTORY_LIFECYCLE_EVENTS,
    prepareInventoryForOrderCancellation,
    finalizeCancelledOrderInventory,
    inspectOrderInventoryLifecycle,
    normalizeInventoryLifecycleError,
} from '../inventory/inventory.lifecycle.js';


// ==================================================
// CONSTANTS
// ==================================================

const SOURCE = INVENTORY_MOVEMENT_SOURCES;

const EVENT = INVENTORY_LIFECYCLE_EVENTS;


export const ORDER_INVENTORY_CANCELLATION_TYPES =
    Object.freeze({
        CUSTOMER: 'customer',

        ADMINISTRATIVE: 'administrative',

        EXPIRED: 'expired',

        PAYMENT_FAILED: 'payment_failed',
    });


const TYPE = ORDER_INVENTORY_CANCELLATION_TYPES;


export const ORDER_INVENTORY_ERROR_CODES =
    Object.freeze({
        INVALID_INPUT:
            'ORDER_INVENTORY_INVALID_INPUT',

        TRANSACTION_REQUIRED:
            'ORDER_INVENTORY_TRANSACTION_REQUIRED',

        INVALID_ORDER_STATE:
            'ORDER_INVENTORY_INVALID_ORDER_STATE',

        INVALID_PAYMENT_STATE:
            'ORDER_INVENTORY_INVALID_PAYMENT_STATE',

        PAYMENT_PROTECTED:
            'ORDER_INVENTORY_PAYMENT_PROTECTED',

        ORDER_NOT_EXPIRED:
            'ORDER_INVENTORY_ORDER_NOT_EXPIRED',

        INCONSISTENT_STATE:
            'ORDER_INVENTORY_INCONSISTENT_STATE',

        RELEASE_FAILED:
            'ORDER_INVENTORY_RELEASE_FAILED',

        CANCELLED:
            'ORDER_INVENTORY_CANCELLED',

        OPERATION_FAILED:
            'ORDER_INVENTORY_OPERATION_FAILED',
    });


const ERRORS = ORDER_INVENTORY_ERROR_CODES;


// ==================================================
// ERROR CLASS
// ==================================================

export class OrderInventoryError extends Error {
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

        this.name = 'OrderInventoryError';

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
    throw new OrderInventoryError(
        code,
        message,
        { statusCode },
    );
}


// ==================================================
// INPUT VALIDATION
// ==================================================

function normalizeOrderId(value) {
    if (
        !['string', 'number', 'bigint']
            .includes(typeof value)
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid order identifier.',
            400,
        );
    }

    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid order identifier.',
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
            'Invalid order identifier.',
            400,
        );
    }

    return id;
}


function normalizeCancellationType(value) {
    if (!Object.values(TYPE).includes(value)) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid order cancellation type.',
            400,
        );
    }

    return value;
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
// ERROR NORMALIZATION
// ==================================================

export function normalizeOrderInventoryError(error) {
    if (error instanceof OrderInventoryError) {
        return error;
    }

    const normalized =
        normalizeInventoryLifecycleError(error);

    const statusCode =
        normalized.statusCode ?? 500;

    return new OrderInventoryError(
        normalized.code ?? ERRORS.OPERATION_FAILED,

        statusCode < 500
            ? normalized.message
            : 'The order inventory operation failed.',

        {
            statusCode,
            cause: error,
        },
    );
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
            'The order inventory operation was cancelled.',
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
            'The order inventory operation was cancelled.',
            503,
        );
    }
}


// ==================================================
// TRANSACTION-SCOPED EXECUTION
// ==================================================

async function executeOrderInventoryOperation(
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
        throw normalizeOrderInventoryError(error);
    }
}


// ==================================================
// CANCELLATION EVENT MAPPING
// ==================================================

function resolveCancellationEvent(type) {
    switch (type) {
        case TYPE.CUSTOMER:
            return {
                event: EVENT.ORDER_CANCELLED,
                source: SOURCE.CUSTOMER,
            };

        case TYPE.ADMINISTRATIVE:
            return {
                event: EVENT.ADMINISTRATIVE_CANCELLATION,
                source: SOURCE.ADMINISTRATOR,
            };

        case TYPE.EXPIRED:
            return {
                event: EVENT.ORDER_EXPIRED,
                source: SOURCE.BACKGROUND_JOB,
            };

        case TYPE.PAYMENT_FAILED:
            return {
                event: EVENT.PAYMENT_FAILED,
                source: SOURCE.PAYMENT,
            };

        default:
            fail(
                ERRORS.INVALID_INPUT,
                'Invalid cancellation event.',
                400,
            );
    }
}


// ==================================================
// ORDER STATE VALIDATION
// ==================================================

function assertCancellationOrderState(
    order,
    {
        type,
        finalized = false,
    },
) {
    const allowedStatuses =
        finalized
            ? ['cancelled']
            : ['pending_payment', 'cancelled'];

    if (!allowedStatuses.includes(order.status)) {
        fail(
            ERRORS.INVALID_ORDER_STATE,
            'The order is not eligible for inventory cancellation.',
        );
    }

    if (
        !['unpaid', 'failed']
            .includes(order.paymentStatus)
    ) {
        fail(
            ERRORS.INVALID_PAYMENT_STATE,
            'The order payment requires resolution.',
        );
    }

    if (
        type === TYPE.EXPIRED
        && order.isExpired !== true
    ) {
        fail(
            ERRORS.ORDER_NOT_EXPIRED,
            'The order has not expired.',
        );
    }

    if (
        type === TYPE.PAYMENT_FAILED
        && order.paymentStatus !== 'failed'
    ) {
        fail(
            ERRORS.INVALID_PAYMENT_STATE,
            'A definitively failed payment state is required.',
        );
    }
}


// ==================================================
// PREPARE ORDER INVENTORY CANCELLATION
//
// Call before the parent order status mutation.
//
// The parent caller remains responsible for:
// - Authentication and authorization.
// - Order ownership.
// - Cancellation policy.
// - Payment outcome verification.
// - Coupon reconciliation.
// - Lifecycle auditing.
// ==================================================

export async function prepareOrderInventoryCancellation(
    transaction,
    {
        orderId,

        type = TYPE.CUSTOMER,

        signal = null,

        assertLockOwnership = null,

        throwIfCancelled = null,
    } = {},
) {
    const id = normalizeOrderId(orderId);

    const cancellationType =
        normalizeCancellationType(type);

    const context = {
        signal,
        assertLockOwnership,
        throwIfCancelled,
    };

    return executeOrderInventoryOperation(
        transaction,

        async (tx) => {
            const order =
                await lockInventoryOrder(
                    tx,
                    id,
                );

            assertCancellationOrderState(
                order,
                {
                    type: cancellationType,
                },
            );

            const preparation =
                await prepareInventoryForOrderCancellation(
                    tx,
                    {
                        orderId: id,
                        signal,
                    },
                );

            if (
                preparation?.eligible !== true
                || preparation.orderId !== id
            ) {
                fail(
                    ERRORS.INCONSISTENT_STATE,
                    'Inventory cancellation preparation failed.',
                    500,
                );
            }

            if (
                !['none', 'reserved', 'released']
                    .includes(preparation.inventoryState)
            ) {
                fail(
                    ERRORS.INCONSISTENT_STATE,
                    'Inventory requires administrative review.',
                );
            }

            return {
                orderId: id,

                type: cancellationType,

                eligible: true,

                orderStatus: order.status,

                paymentStatus: order.paymentStatus,

                inventoryState:
                    preparation.inventoryState,

                hasReservations:
                    preparation.hasReservations,

                reservationCount:
                    preparation.reservationCount,

                reservedQuantity:
                    preparation.reservedQuantity,

                alreadyCancelled:
                    order.status === 'cancelled',
            };
        },

        context,
    );
}


// ==================================================
// FINALIZE ORDER INVENTORY CANCELLATION
//
// Call after the parent order has been cancelled
// within the same active transaction.
//
// Failure must propagate to the parent transaction.
// ==================================================

export async function finalizeOrderInventoryCancellation(
    transaction,
    {
        orderId,

        type = TYPE.CUSTOMER,

        signal = null,

        assertLockOwnership = null,

        throwIfCancelled = null,
    } = {},
) {
    const id = normalizeOrderId(orderId);

    const cancellationType =
        normalizeCancellationType(type);

    const context = {
        signal,
        assertLockOwnership,
        throwIfCancelled,
    };

    const mapping =
        resolveCancellationEvent(cancellationType);

    return executeOrderInventoryOperation(
        transaction,

        async (tx) => {
            const order =
                await lockInventoryOrder(
                    tx,
                    id,
                );

            assertCancellationOrderState(
                order,
                {
                    type: cancellationType,
                    finalized: true,
                },
            );

            const result =
                await finalizeCancelledOrderInventory(
                    tx,
                    {
                        orderId: id,

                        event: mapping.event,

                        source: mapping.source,

                        signal,

                        assertLockOwnership,

                        throwIfCancelled,
                    },
                );

            if (
                !result
                || result.orderId !== id
                || !['none', 'released']
                    .includes(result.state)
            ) {
                fail(
                    ERRORS.RELEASE_FAILED,
                    'Inventory cancellation could not be finalized.',
                    500,
                );
            }

            if (
                !Number.isSafeInteger(
                    result.releasedReservations,
                )
                || result.releasedReservations < 0
                || !/^\d+$/.test(
                    String(result.restoredQuantity),
                )
            ) {
                fail(
                    ERRORS.INCONSISTENT_STATE,
                    'Invalid inventory release result.',
                    500,
                );
            }

            const restoredQuantity =
                BigInt(result.restoredQuantity);

            if (
                result.state === 'none'
                || result.alreadyReleased === true
            ) {
                if (
                    result.releasedReservations !== 0
                    || restoredQuantity !== 0n
                ) {
                    fail(
                        ERRORS.INCONSISTENT_STATE,
                        'Unexpected duplicate or legacy stock restoration.',
                        500,
                    );
                }
            } else if (
                result.releasedReservations < 1
                || restoredQuantity < 1n
            ) {
                fail(
                    ERRORS.INCONSISTENT_STATE,
                    'Expected inventory restoration was not recorded.',
                    500,
                );
            }

            return {
                orderId: id,

                type: cancellationType,

                orderStatus: 'cancelled',

                inventoryState: result.state,

                hasReservations:
                    result.hasReservations,

                alreadyReleased:
                    result.alreadyReleased,

                releasedReservations:
                    result.releasedReservations,

                restoredQuantity:
                    restoredQuantity.toString(),
            };
        },

        context,
    );
}


// ==================================================
// CUSTOMER CANCELLATION CONTRACT
// ==================================================

export async function prepareCustomerOrderInventoryCancellation(
    transaction,
    options = {},
) {
    return prepareOrderInventoryCancellation(
        transaction,
        {
            ...options,
            type: TYPE.CUSTOMER,
        },
    );
}


export async function finalizeCustomerOrderInventoryCancellation(
    transaction,
    options = {},
) {
    return finalizeOrderInventoryCancellation(
        transaction,
        {
            ...options,
            type: TYPE.CUSTOMER,
        },
    );
}


// ==================================================
// ADMINISTRATIVE CANCELLATION CONTRACT
// ==================================================

export async function prepareAdministrativeOrderInventoryCancellation(
    transaction,
    options = {},
) {
    return prepareOrderInventoryCancellation(
        transaction,
        {
            ...options,
            type: TYPE.ADMINISTRATIVE,
        },
    );
}


export async function finalizeAdministrativeOrderInventoryCancellation(
    transaction,
    options = {},
) {
    return finalizeOrderInventoryCancellation(
        transaction,
        {
            ...options,
            type: TYPE.ADMINISTRATIVE,
        },
    );
}


// ==================================================
// EXPIRED ORDER CANCELLATION CONTRACT
// ==================================================

export async function prepareExpiredOrderInventoryCancellation(
    transaction,
    options = {},
) {
    return prepareOrderInventoryCancellation(
        transaction,
        {
            ...options,
            type: TYPE.EXPIRED,
        },
    );
}


export async function finalizeExpiredOrderInventoryCancellation(
    transaction,
    options = {},
) {
    return finalizeOrderInventoryCancellation(
        transaction,
        {
            ...options,
            type: TYPE.EXPIRED,
        },
    );
}


// ==================================================
// FAILED PAYMENT CANCELLATION CONTRACT
// ==================================================

export async function prepareFailedPaymentOrderInventoryCancellation(
    transaction,
    options = {},
) {
    return prepareOrderInventoryCancellation(
        transaction,
        {
            ...options,
            type: TYPE.PAYMENT_FAILED,
        },
    );
}


export async function finalizeFailedPaymentOrderInventoryCancellation(
    transaction,
    options = {},
) {
    return finalizeOrderInventoryCancellation(
        transaction,
        {
            ...options,
            type: TYPE.PAYMENT_FAILED,
        },
    );
}


// ==================================================
// READ-ONLY CANCELLATION ASSESSMENT
//
// This is an inventory assessment only.
// It is not authorization to cancel an order.
// ==================================================

export async function inspectOrderInventoryCancellation(
    transaction,
    {
        orderId,
        signal = null,
    } = {},
) {
    const id = normalizeOrderId(orderId);

    return executeOrderInventoryOperation(
        transaction,

        async (tx) => {
            const lifecycle =
                await inspectOrderInventoryLifecycle(
                    tx,
                    {
                        orderId: id,
                        signal,
                    },
                );

            const blockers = [];

            if (
                !['pending_payment', 'cancelled']
                    .includes(lifecycle.orderStatus)
            ) {
                blockers.push(
                    'ORDER_STATUS_NOT_ELIGIBLE',
                );
            }

            if (
                !['unpaid', 'failed']
                    .includes(lifecycle.paymentStatus)
            ) {
                blockers.push(
                    'ORDER_PAYMENT_REQUIRES_RESOLUTION',
                );
            }

            if (lifecycle.hasProtectedPayments) {
                blockers.push(
                    'PROTECTED_PAYMENT_EXISTS',
                );
            }

            if (
                !['none', 'reserved', 'released']
                    .includes(lifecycle.inventoryState)
                || lifecycle.requiresReview
            ) {
                blockers.push(
                    'INVENTORY_REQUIRES_REVIEW',
                );
            }

            if (
                lifecycle.inventoryState === 'released'
                && lifecycle.orderStatus !== 'cancelled'
            ) {
                blockers.push(
                    'PREMATURE_INVENTORY_RELEASE',
                );
            }

            return {
                ...lifecycle,

                inventoryCancellationEligible:
                    blockers.length === 0,

                expiryCancellationEligible:
                    blockers.length === 0
                    && lifecycle.isExpired === true
                    && lifecycle.orderStatus
                        === 'pending_payment',

                blockers,

                authorizationVerified: false,

                cancellationExecuted: false,
            };
        },

        { signal },
    );
}


// ==================================================
// CAPABILITY MANIFEST
// ==================================================

export function getOrderInventoryCapabilities() {
    return Object.freeze({
        transactionScopedPreparation: true,

        transactionScopedFinalization: true,

        customerCancellationContract: true,

        administrativeCancellationContract: true,

        expiredOrderCancellationContract: true,

        failedPaymentCancellationContract: true,

        unresolvedPaymentProtection: true,

        duplicateRestorationProtection: true,

        legacyOrderProtection: true,

        cancellationInventoryInspection: true,

        customerAuthorizationImplemented: false,

        administrativeAuthorizationImplemented: false,

        independentOrderMutation: false,

        independentPaymentMutation: false,

        couponReconciliationImplemented: false,

        lifecycleAuditImplemented: false,

        parentCancellationConnected: false,

        backgroundWorkerConnected: false,

        cancellationReady: false,
    });
}
