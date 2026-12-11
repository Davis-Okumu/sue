/* =========================================================
   SUE - PAYMENT INVENTORY BRIDGE

   SUE_PAYMENT_INVENTORY_BRIDGE_V1

   Internal integration contracts for:

   - Verified payment settlement
   - Inventory reservation validation
   - Paid order inventory commitment
   - Definitively failed payment cancellation
   - Transactional inventory release

   This module does not independently verify providers,
   update payment records, change order status, or open
   database transactions.

   All mutation integration functions remain fail-closed
   until their authoritative parent integrations and
   runtime behaviour have been verified.
========================================================= */

import {
    INVENTORY_MOVEMENT_SOURCES,
} from '../inventory/inventory.constants.js';

import {
    lockInventoryOrder,
} from '../inventory/inventory.repository.js';

import {
    INVENTORY_LIFECYCLE_EVENTS,
    InventoryLifecycleError,
    normalizeInventoryLifecycleError,
    prepareInventoryForPaymentSettlement,
    finalizePaidOrderInventory,
    prepareInventoryForOrderCancellation,
    finalizeCancelledOrderInventory,
} from '../inventory/inventory.lifecycle.js';


// ==================================================
// CONSTANTS
// ==================================================

export const PAYMENT_INVENTORY_ERROR_CODES =
    Object.freeze({
        INVALID_INPUT:
            'PAYMENT_INVENTORY_INVALID_INPUT',

        TRANSACTION_REQUIRED:
            'PAYMENT_INVENTORY_TRANSACTION_REQUIRED',

        PAYMENT_NOT_FOUND:
            'PAYMENT_INVENTORY_PAYMENT_NOT_FOUND',

        INVALID_PAYMENT_TARGET:
            'PAYMENT_INVENTORY_INVALID_PAYMENT_TARGET',

        INVALID_PAYMENT_STATE:
            'PAYMENT_INVENTORY_INVALID_PAYMENT_STATE',

        INVALID_ORDER_STATE:
            'PAYMENT_INVENTORY_INVALID_ORDER_STATE',

        SANDBOX_PAYMENT_PROHIBITED:
            'PAYMENT_INVENTORY_SANDBOX_PAYMENT_PROHIBITED',

        AMOUNT_MISMATCH:
            'PAYMENT_INVENTORY_AMOUNT_MISMATCH',

        CURRENCY_MISMATCH:
            'PAYMENT_INVENTORY_CURRENCY_MISMATCH',

        PAYMENT_PROTECTED:
            'PAYMENT_INVENTORY_PAYMENT_PROTECTED',

        INTEGRATION_INCOMPLETE:
            'PAYMENT_INVENTORY_INTEGRATION_INCOMPLETE',

        INCONSISTENT_STATE:
            'PAYMENT_INVENTORY_INCONSISTENT_STATE',

        CANCELLED:
            'PAYMENT_INVENTORY_CANCELLED',

        OPERATION_FAILED:
            'PAYMENT_INVENTORY_OPERATION_FAILED',
    });


export const PAYMENT_INVENTORY_LIMITS =
    Object.freeze({
        MAX_UNSIGNED_BIGINT:
            '18446744073709551615',

        MAX_AMOUNT_MINOR_UNITS:
            '999999999999',

        MAX_AMOUNT_WHOLE_DIGITS: 10,

        AMOUNT_DECIMAL_PLACES: 2,
    });


const ERRORS = PAYMENT_INVENTORY_ERROR_CODES;

const LIMITS = PAYMENT_INVENTORY_LIMITS;

const SOURCE = INVENTORY_MOVEMENT_SOURCES;

const EVENTS = INVENTORY_LIFECYCLE_EVENTS;


const PAYMENT_STATUSES = new Set([
    'pending',
    'completed',
    'failed',
    'cancelled',
    'refunded',
]);


const RELEASE_SAFE_PAYMENT_STATUSES = new Set([
    'failed',
    'cancelled',
]);


// ==================================================
// ERROR CLASS
// ==================================================

export class PaymentInventoryError extends Error {
    constructor(
        code,
        message,
        {
            statusCode = 500,
            details = null,
            cause = null,
        } = {},
    ) {
        super(
            message,
            cause ? { cause } : undefined,
        );

        this.name = 'PaymentInventoryError';

        this.code = code;

        this.statusCode = statusCode;

        this.status = statusCode;

        this.details = details;

        this.isOperational = statusCode < 500;
    }
}


function fail(
    code,
    message,
    statusCode = 409,
    details = null,
) {
    throw new PaymentInventoryError(
        code,
        message,
        {
            statusCode,
            details,
        },
    );
}


// ==================================================
// ERROR NORMALIZATION
// ==================================================

export function normalizePaymentInventoryError(error) {
    if (error instanceof PaymentInventoryError) {
        return error;
    }

    const normalized =
        error instanceof InventoryLifecycleError
            ? error
            : normalizeInventoryLifecycleError(error);

    const statusCode =
        normalized.statusCode ?? 500;

    return new PaymentInventoryError(
        normalized.code ?? ERRORS.OPERATION_FAILED,

        statusCode < 500
            ? normalized.message
            : 'The payment inventory operation failed.',

        {
            statusCode,
            cause: error,
        },
    );
}


// ==================================================
// IDENTIFIER VALIDATION
// ==================================================

function normalizeId(value, field) {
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
        || BigInt(id) > BigInt(
            LIMITS.MAX_UNSIGNED_BIGINT,
        )
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            `Invalid ${field}.`,
            400,
        );
    }

    return id;
}


// ==================================================
// TRANSACTION VALIDATION
// ==================================================

function requireTransaction(transaction) {
    if (
        !transaction
        || typeof transaction.queryOne !== 'function'
        || typeof transaction.queryMany !== 'function'
        || typeof transaction.execute !== 'function'
    ) {
        fail(
            ERRORS.TRANSACTION_REQUIRED,
            'An active parent payment transaction is required.',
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
            'The payment inventory operation was cancelled.',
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
            'The payment inventory operation was cancelled.',
            503,
        );
    }
}


// ==================================================
// EXACT PAYMENT AMOUNT VALIDATION
// ==================================================

export function paymentInventoryAmountToMinorUnits(
    value,
) {
    if (typeof value !== 'string') {
        fail(
            ERRORS.INVALID_INPUT,
            'Payment amounts must be decimal strings.',
            400,
        );
    }

    const amount = value.trim();

    if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(amount)) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid payment amount.',
            400,
        );
    }

    const [
        whole,
        fraction = '',
    ] = amount.split('.');

    const minorUnits =
        (BigInt(whole) * 100n)
        + BigInt(
            fraction.padEnd(2, '0'),
        );

    if (
        minorUnits < 0n
        || minorUnits > BigInt(
            LIMITS.MAX_AMOUNT_MINOR_UNITS,
        )
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'Payment amount is outside the supported range.',
            400,
        );
    }

    return minorUnits;
}


// ==================================================
// CURRENCY VALIDATION
// ==================================================

export function normalizePaymentInventoryCurrency(
    value,
) {
    if (typeof value !== 'string') {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid payment currency.',
            400,
        );
    }

    const currency =
        value.trim().toUpperCase();

    if (!/^[A-Z]{3}$/.test(currency)) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid payment currency.',
            400,
        );
    }

    return currency;
}


// ==================================================
// AUTHORITATIVE AMOUNT COMPARISON
// ==================================================

export function assertPaymentInventoryAmounts({
    paymentAmount,
    paymentCurrency,
    expectedAmount,
    expectedCurrency,
} = {}) {
    const actualMinorUnits =
        paymentInventoryAmountToMinorUnits(
            paymentAmount,
        );

    const expectedMinorUnits =
        paymentInventoryAmountToMinorUnits(
            expectedAmount,
        );

    const actualCurrency =
        normalizePaymentInventoryCurrency(
            paymentCurrency,
        );

    const authoritativeCurrency =
        normalizePaymentInventoryCurrency(
            expectedCurrency,
        );

    if (actualCurrency !== authoritativeCurrency) {
        fail(
            ERRORS.CURRENCY_MISMATCH,
            'Payment currency does not match the authoritative currency.',
        );
    }

    if (
        actualMinorUnits <= 0n
        || expectedMinorUnits <= 0n
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'A positive payment amount is required.',
            400,
        );
    }

    if (actualMinorUnits !== expectedMinorUnits) {
        fail(
            ERRORS.AMOUNT_MISMATCH,
            'Payment amount does not match the authoritative amount.',
        );
    }

    return Object.freeze({
        matched: true,

        currency: actualCurrency,

        amountMinorUnits:
            actualMinorUnits.toString(),
    });
}


// ==================================================
// STORED PAYMENT FLAG VALIDATION
// ==================================================

function normalizeTestFlag(value) {
    if (
        value === true
        || value === 1
        || value === '1'
    ) {
        return true;
    }

    if (
        value === false
        || value === 0
        || value === '0'
    ) {
        return false;
    }

    fail(
        ERRORS.INCONSISTENT_STATE,
        'Invalid stored payment test flag.',
        500,
    );
}


// ==================================================
// PAYMENT RECORD MAPPING
// ==================================================

function mapPaymentRow(row, expectedOrderId) {
    if (!row || typeof row !== 'object') {
        fail(
            ERRORS.INCONSISTENT_STATE,
            'Invalid stored payment record.',
            500,
        );
    }

    const id = normalizeId(
        row.id,
        'paymentId',
    );

    const orderId = normalizeId(
        row.order_id,
        'orderId',
    );

    if (
        orderId !== expectedOrderId
        || row.program_registration_id !== null
    ) {
        fail(
            ERRORS.INVALID_PAYMENT_TARGET,
            'The payment does not belong exclusively to the specified order.',
        );
    }

    if (!PAYMENT_STATUSES.has(row.status)) {
        fail(
            ERRORS.INCONSISTENT_STATE,
            'Unknown stored payment status.',
            500,
        );
    }

    if (
        typeof row.method !== 'string'
        || row.method.trim() === ''
    ) {
        fail(
            ERRORS.INCONSISTENT_STATE,
            'Invalid stored payment method.',
            500,
        );
    }

    const amountMinorUnits =
        paymentInventoryAmountToMinorUnits(
            row.amount,
        );

    return Object.freeze({
        id,

        orderId,

        method: row.method,

        status: row.status,

        amount: row.amount,

        amountMinorUnits:
            amountMinorUnits.toString(),

        currency:
            normalizePaymentInventoryCurrency(
                row.currency,
            ),

        isTest:
            normalizeTestFlag(row.is_test),
    });
}


// ==================================================
// PAYMENT CONTEXT INSPECTION
//
// Lock ordering:
// 1. Parent order
// 2. Associated payments in ascending ID order
//
// The caller owns the transaction.
// ==================================================

export async function inspectPaymentInventoryContext(
    transaction,
    {
        orderId,
        paymentId,
        signal = null,
        assertLockOwnership = null,
        throwIfCancelled = null,
    } = {},
) {
    const tx = requireTransaction(transaction);

    const normalizedOrderId =
        normalizeId(orderId, 'orderId');

    const normalizedPaymentId =
        normalizeId(paymentId, 'paymentId');

    const operationContext = {
        signal,
        assertLockOwnership,
        throwIfCancelled,
    };

    try {
        await assertOperationActive(operationContext);

        const order =
            await lockInventoryOrder(
                tx,
                normalizedOrderId,
            );

        if (
            !order
            || normalizeId(order.id, 'orderId')
                !== normalizedOrderId
        ) {
            fail(
                ERRORS.INCONSISTENT_STATE,
                'The locked parent order is inconsistent.',
                500,
            );
        }

        await assertOperationActive(operationContext);

        const rows = await tx.queryMany(
            `
            SELECT
                id,
                order_id,
                program_registration_id,
                method,
                amount,
                currency,
                status,
                is_test

            FROM payments

            WHERE order_id = ?

            ORDER BY id ASC

            FOR UPDATE
            `,
            [normalizedOrderId],
        );

        if (!Array.isArray(rows)) {
            fail(
                ERRORS.INCONSISTENT_STATE,
                'Invalid payment record collection.',
                500,
            );
        }

        const payments = rows.map(
            (row) => mapPaymentRow(
                row,
                normalizedOrderId,
            ),
        );

        const paymentIds = new Set(
            payments.map(
                (payment) => payment.id,
            ),
        );

        if (paymentIds.size !== payments.length) {
            fail(
                ERRORS.INCONSISTENT_STATE,
                'Duplicate payment identifiers detected.',
                500,
            );
        }

        const payment = payments.find(
            (item) =>
                item.id === normalizedPaymentId,
        );

        if (!payment) {
            fail(
                ERRORS.PAYMENT_NOT_FOUND,
                'The payment does not belong to the specified order.',
                404,
            );
        }

        await assertOperationActive(operationContext);

        return Object.freeze({
            orderId: normalizedOrderId,

            paymentId: normalizedPaymentId,

            order: Object.freeze({
                ...order,
            }),

            payment,

            payments:
                Object.freeze(payments),

            paymentCount:
                payments.length,
        });
    } catch (error) {
        throw normalizePaymentInventoryError(error);
    }
}


// ==================================================
// SANDBOX PAYMENT PROTECTION
// ==================================================

function assertNonSandboxPayment(payment) {
    if (
        payment.isTest !== false
        || payment.method.trim().toLowerCase()
            === 'sandbox'
    ) {
        fail(
            ERRORS.SANDBOX_PAYMENT_PROHIBITED,
            'Sandbox payments cannot mutate order inventory.',
        );
    }
}


// ==================================================
// CONFLICTING PAYMENT PROTECTION
// ==================================================

function assertPaymentsSafeForRelease(payments) {
    for (const payment of payments) {
        if (
            !RELEASE_SAFE_PAYMENT_STATUSES.has(
                payment.status,
            )
        ) {
            fail(
                ERRORS.PAYMENT_PROTECTED,
                'An associated payment still requires protection.',
            );
        }
    }
}


function assertNoConflictingPayments(
    payments,
    selectedPaymentId,
) {
    for (const payment of payments) {
        if (
            payment.id !== selectedPaymentId
            && !RELEASE_SAFE_PAYMENT_STATUSES.has(
                payment.status,
            )
        ) {
            fail(
                ERRORS.PAYMENT_PROTECTED,
                'A conflicting payment attempt requires review.',
            );
        }
    }
}


// ==================================================
// INTEGRATION READINESS
//
// No environment flag or caller-supplied boolean can
// enable these incomplete mutation integrations.
// ==================================================

export function getPaymentInventorySettlementReadiness() {
    const blockers = Object.freeze([
        'LIVE_PAYMENT_SCHEMA_REQUIRED',

        'PROVIDER_VERIFICATION_REQUIRED',

        'PAYMENT_EVENT_PERSISTENCE_REQUIRED',

        'PARENT_LIFECYCLE_INTEGRATION_REQUIRED',

        'PAYMENT_IDEMPOTENCY_VERIFICATION_REQUIRED',

        'PARENT_CANCELLATION_INTEGRATION_REQUIRED',

        'INVENTORY_SCHEMA_VERIFICATION_REQUIRED',

        'RUNTIME_VERIFICATION_REQUIRED',
    ]);

    return Object.freeze({
        available: false,

        bridgeImplemented: true,

        paymentInspectionImplemented: true,

        amountValidationImplemented: true,

        sandboxProtectionImplemented: true,

        livePaymentSchemaReady: false,

        providerVerificationReady: false,

        paymentEventPersistenceReady: false,

        parentSettlementConnected: false,

        parentCancellationConnected: false,

        paymentIdempotencyVerified: false,

        inventorySchemaVerified: false,

        runtimeVerified: false,

        liveSettlementEnabled: false,

        failedPaymentReleaseEnabled: false,

        blockers,
    });
}


export function assertPaymentInventorySettlementReady() {
    const readiness =
        getPaymentInventorySettlementReadiness();

    if (readiness.available !== true) {
        fail(
            ERRORS.INTEGRATION_INCOMPLETE,

            'Payment inventory settlement is not available.',

            503,

            {
                blockers: readiness.blockers,
            },
        );
    }

    return readiness;
}


// ==================================================
// PRE-SETTLEMENT INVENTORY VALIDATION
//
// Provider verification and authoritative pricing
// must eventually be established by the parent
// payment settlement transaction.
// ==================================================

export async function prepareVerifiedPaymentInventory(
    transaction,
    {
        orderId,
        paymentId,
        expectedAmount,
        expectedCurrency,
        signal = null,
    } = {},
) {
    assertPaymentInventorySettlementReady();

    try {
        const context =
            await inspectPaymentInventoryContext(
                transaction,
                {
                    orderId,
                    paymentId,
                    signal,
                },
            );

        assertNonSandboxPayment(context.payment);

        if (context.payment.status !== 'pending') {
            fail(
                ERRORS.INVALID_PAYMENT_STATE,
                'The payment is not awaiting settlement.',
            );
        }

        if (
            context.order.status !== 'pending_payment'
            || !['unpaid', 'pending'].includes(
                context.order.paymentStatus,
            )
            || context.order.isExpired
        ) {
            fail(
                ERRORS.INVALID_ORDER_STATE,
                'The order cannot participate in payment settlement.',
            );
        }

        assertNoConflictingPayments(
            context.payments,
            context.paymentId,
        );

        const amount =
            assertPaymentInventoryAmounts({
                paymentAmount:
                    context.payment.amount,

                paymentCurrency:
                    context.payment.currency,

                expectedAmount,

                expectedCurrency,
            });

        await assertOperationActive({ signal });

        const inventory =
            await prepareInventoryForPaymentSettlement(
                transaction,
                {
                    orderId: context.orderId,
                    signal,
                },
            );

        if (
            inventory?.ready !== true
            || inventory.orderId !== context.orderId
        ) {
            fail(
                ERRORS.INCONSISTENT_STATE,
                'Inventory preparation could not be verified.',
                500,
            );
        }

        await assertOperationActive({ signal });

        return Object.freeze({
            orderId: context.orderId,

            paymentId: context.paymentId,

            ready: true,

            amount,

            inventory,
        });
    } catch (error) {
        throw normalizePaymentInventoryError(error);
    }
}


// ==================================================
// POST-SETTLEMENT INVENTORY COMMITMENT
//
// The verified payment and paid parent order must
// already have been persisted in this transaction.
// ==================================================

export async function finalizeVerifiedPaymentInventory(
    transaction,
    {
        orderId,
        paymentId,
        expectedAmount,
        expectedCurrency,
        signal = null,
    } = {},
) {
    assertPaymentInventorySettlementReady();

    try {
        const context =
            await inspectPaymentInventoryContext(
                transaction,
                {
                    orderId,
                    paymentId,
                    signal,
                },
            );

        assertNonSandboxPayment(context.payment);

        if (context.payment.status !== 'completed') {
            fail(
                ERRORS.INVALID_PAYMENT_STATE,
                'A completed verified payment is required.',
            );
        }

        if (
            context.order.paymentStatus !== 'paid'
            || ![
                'pending_payment',
                'confirmed',
                'processing',
            ].includes(context.order.status)
        ) {
            fail(
                ERRORS.INVALID_ORDER_STATE,
                'The parent order has not been settled.',
            );
        }

        assertNoConflictingPayments(
            context.payments,
            context.paymentId,
        );

        const amount =
            assertPaymentInventoryAmounts({
                paymentAmount:
                    context.payment.amount,

                paymentCurrency:
                    context.payment.currency,

                expectedAmount,

                expectedCurrency,
            });

        await assertOperationActive({ signal });

        const inventory =
            await finalizePaidOrderInventory(
                transaction,
                {
                    orderId: context.orderId,

                    paymentId: context.paymentId,

                    signal,
                },
            );

        if (
            inventory?.state !== 'committed'
            || inventory.orderId !== context.orderId
            || inventory.paymentId !== context.paymentId
        ) {
            fail(
                ERRORS.INCONSISTENT_STATE,
                'Inventory commitment could not be verified.',
                500,
            );
        }

        await assertOperationActive({ signal });

        return Object.freeze({
            orderId: context.orderId,

            paymentId: context.paymentId,

            state: 'committed',

            alreadyCommitted:
                inventory.alreadyCommitted === true,

            amount,

            inventory,
        });
    } catch (error) {
        throw normalizePaymentInventoryError(error);
    }
}


// ==================================================
// FAILED PAYMENT PREPARATION
//
// A failed payment alone does not authorize order
// cancellation or inventory restoration.
// ==================================================

export async function prepareFailedPaymentInventoryRelease(
    transaction,
    {
        orderId,
        paymentId,
        signal = null,
    } = {},
) {
    assertPaymentInventorySettlementReady();

    try {
        const context =
            await inspectPaymentInventoryContext(
                transaction,
                {
                    orderId,
                    paymentId,
                    signal,
                },
            );

        assertNonSandboxPayment(context.payment);

        if (
            !RELEASE_SAFE_PAYMENT_STATUSES.has(
                context.payment.status,
            )
        ) {
            fail(
                ERRORS.INVALID_PAYMENT_STATE,
                'A definitively failed or cancelled payment is required.',
            );
        }

        if (
            ![
                'pending_payment',
                'cancelled',
            ].includes(context.order.status)

            || ![
                'unpaid',
                'failed',
            ].includes(context.order.paymentStatus)
        ) {
            fail(
                ERRORS.INVALID_ORDER_STATE,
                'The order is not eligible for inventory release.',
            );
        }

        assertPaymentsSafeForRelease(
            context.payments,
        );

        await assertOperationActive({ signal });

        const inventory =
            await prepareInventoryForOrderCancellation(
                transaction,
                {
                    orderId: context.orderId,
                    signal,
                },
            );

        await assertOperationActive({ signal });

        return Object.freeze({
            orderId: context.orderId,

            paymentId: context.paymentId,

            inventory,

            parentCancellationRequired: true,
        });
    } catch (error) {
        throw normalizePaymentInventoryError(error);
    }
}


// ==================================================
// FAILED PAYMENT FINALIZATION
//
// Parent cancellation, coupon reconciliation and
// lifecycle auditing belong to the parent workflow.
// ==================================================

export async function finalizeFailedPaymentInventoryRelease(
    transaction,
    {
        orderId,
        paymentId,
        signal = null,
        assertLockOwnership = null,
        throwIfCancelled = null,
    } = {},
) {
    assertPaymentInventorySettlementReady();

    const operationContext = {
        signal,
        assertLockOwnership,
        throwIfCancelled,
    };

    try {
        await assertOperationActive(operationContext);

        const context =
            await inspectPaymentInventoryContext(
                transaction,
                {
                    orderId,
                    paymentId,
                    ...operationContext,
                },
            );

        assertNonSandboxPayment(context.payment);

        if (
            !RELEASE_SAFE_PAYMENT_STATUSES.has(
                context.payment.status,
            )
        ) {
            fail(
                ERRORS.INVALID_PAYMENT_STATE,
                'The payment is not definitively unsuccessful.',
            );
        }

        if (
            context.order.status !== 'cancelled'
            || ![
                'unpaid',
                'failed',
            ].includes(context.order.paymentStatus)
        ) {
            fail(
                ERRORS.INVALID_ORDER_STATE,
                'Parent order cancellation must precede inventory release.',
            );
        }

        assertPaymentsSafeForRelease(
            context.payments,
        );

        await assertOperationActive(operationContext);

        const inventory =
            await finalizeCancelledOrderInventory(
                transaction,
                {
                    orderId: context.orderId,

                    event: EVENTS.PAYMENT_FAILED,

                    source: SOURCE.PAYMENT,

                    ...operationContext,
                },
            );

        await assertOperationActive(operationContext);

        return Object.freeze({
            orderId: context.orderId,

            paymentId: context.paymentId,

            inventory,
        });
    } catch (error) {
        throw normalizePaymentInventoryError(error);
    }
}


// ==================================================
// CAPABILITY MANIFEST
// ==================================================

export function getPaymentInventoryCapabilities() {
    const readiness =
        getPaymentInventorySettlementReadiness();

    return Object.freeze({
        module: 'payments.inventory',

        bridgeImplemented: true,

        transactionRequired: true,

        nestedTransactionsSupported: false,

        orderFirstLockingImplemented: true,

        paymentRowLockingImplemented: true,

        paymentAmountValidationImplemented: true,

        exactMinorUnitComparisonImplemented: true,

        currencyValidationImplemented: true,

        sandboxMutationProhibited: true,

        preSettlementContractImplemented: true,

        postSettlementContractImplemented: true,

        failedPaymentPreparationImplemented: true,

        failedPaymentFinalizationImplemented: true,

        independentPaymentMutationSupported: false,

        independentOrderMutationSupported: false,

        independentInventoryReleaseSupported: false,

        providerVerificationImplemented: false,

        parentSettlementConnected: false,

        parentCancellationConnected: false,

        inventorySchemaVerified: false,

        runtimeVerified: false,

        available: readiness.available,

        blockers: readiness.blockers,
    });
}
