import {
    randomUUID,
} from 'node:crypto';

import {
    queryOne,
    queryMany,
    withTransaction,
} from '../../config/database.js';

import {
    paymentsConfig,
    ordersConfig,
    programsConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

/* =========================================================
   SUE — PAYMENTS REPOSITORY

   File:
   src/modules/payments/payments.repository.js

   Responsibilities:
   - Customer-scoped payment retrieval
   - Order payment ownership verification
   - Program registration payment ownership
   - Authoritative amount verification
   - Currency verification
   - Transactional sandbox payment creation
   - Concurrent duplicate payment protection
   - Payment status transition validation
   - Sandbox simulation persistence
   - Payment cancellation preparation
   - Payment retry preparation
   - Payment reconciliation preparation
   - Payment lifecycle integration guards

   Important:
   The current database supports test payments only.

   This repository does not:
   - Initiate real M-Pesa transactions
   - Process card payments
   - Verify external provider callbacks
   - Store card credentials
   - Confirm real financial settlement
   - Confirm orders automatically
   - Confirm program registrations automatically
   - Release or reserve inventory
   - Execute real refunds
   - Fabricate provider confirmations
========================================================= */

/* =========================================================
   REPOSITORY LIMITS
========================================================= */

export const PAYMENTS_REPOSITORY_LIMITS =
    Object.freeze({
        MAX_UNSIGNED_BIGINT:
            '18446744073709551615',

        MAX_MONEY_MINOR_UNITS:
            999999999999,

        MAX_REFERENCE_LENGTH:
            100,

        MAX_METHOD_LENGTH:
            50,

        MAX_PARENT_REFERENCE_LENGTH:
            50,

        MAX_IDEMPOTENCY_KEY_LENGTH:
            200,

        DEFAULT_PAGE_SIZE:
            25,

        MAX_PAGE_SIZE:
            100,

        MAX_OFFSET:
            100000,
    });

/* =========================================================
   PAYMENT TARGET TYPES
========================================================= */

export const PAYMENT_TARGET_TYPES =
    Object.freeze({
        ORDER:
            'order',

        PROGRAM_REGISTRATION:
            'program_registration',
    });

/* =========================================================
   DATABASE PAYMENT METHODS

   The current database supports sandbox
   records only.
========================================================= */

export const PAYMENT_RECORD_METHODS =
    Object.freeze({
        SANDBOX:
            'sandbox',
    });

/* =========================================================
   DATABASE PAYMENT STATUSES
========================================================= */

export const PAYMENT_RECORD_STATUSES =
    Object.freeze([
        'pending',

        'completed',

        'failed',

        'cancelled',

        'refunded',
    ]);

/* =========================================================
   PARENT PAYMENT STATUSES

   Used by orders and program registrations.
========================================================= */

export const PARENT_PAYMENT_STATUSES =
    Object.freeze([
        'unpaid',

        'pending',

        'paid',

        'failed',

        'refunded',
    ]);

/* =========================================================
   PAYMENT STATUS TRANSITIONS

   These describe permitted lifecycle transitions.

   They do not authorize real financial settlement
   or refund execution.
========================================================= */

export const PAYMENT_STATUS_TRANSITIONS =
    Object.freeze({
        pending: Object.freeze([
            'completed',

            'failed',

            'cancelled',
        ]),

        completed: Object.freeze([
            'refunded',
        ]),

        failed: Object.freeze([]),

        cancelled: Object.freeze([]),

        refunded: Object.freeze([]),
    });

/* =========================================================
   SANDBOX STATUS TRANSITIONS
========================================================= */

export const SANDBOX_PAYMENT_TRANSITIONS =
    Object.freeze({
        pending: Object.freeze([
            'completed',

            'failed',

            'cancelled',
        ]),

        completed: Object.freeze([]),

        failed: Object.freeze([]),

        cancelled: Object.freeze([]),

        refunded: Object.freeze([]),
    });

/* =========================================================
   PAYMENT INTEGRATION CAPABILITIES
========================================================= */

export const PAYMENT_INTEGRATION_CAPABILITIES =
    Object.freeze({
        databasePaymentRecords:
            true,

        customerScopedPaymentLookup:
            true,

        orderPaymentReferences:
            true,

        programRegistrationPaymentReferences:
            true,

        authoritativeStoredAmounts:
            true,

        authoritativeStoredCurrency:
            true,

        uniquePaymentReferences:
            true,

        transactionRowLocking:
            true,

        sandboxPaymentRecords:
            true,

        sandboxSimulationRecords:
            true,

        persistentIdempotency:
            false,

        databaseEnforcedActivePaymentUniqueness:
            false,

        livePaymentPersistence:
            false,

        providerTransactionReferences:
            false,

        providerCallbackPersistence:
            false,

        providerSignatureVerification:
            false,

        providerSettlementVerification:
            false,

        paymentEventHistory:
            false,

        paymentExpiryPersistence:
            false,

        paymentRetryRelationships:
            false,

        paymentCancellationReasonPersistence:
            false,

        orderSettlementIntegration:
            false,

        programSettlementIntegration:
            false,

        inventorySettlementIntegration:
            false,

        inventoryReleaseIntegration:
            false,

        couponReversalIntegration:
            false,

        refundPersistence:
            false,

        refundProviderIntegration:
            false,

        guestPaymentOwnership:
            false,
    });

/* =========================================================
   REPOSITORY ERROR CODES
========================================================= */

export const PAYMENTS_REPOSITORY_ERROR_CODES =
    Object.freeze({
        REPOSITORY_ERROR:
            'PAYMENTS_REPOSITORY_ERROR',

        AUTH_REQUIRED:
            'AUTH_REQUIRED',

        INVALID_IDENTIFIER:
            'INVALID_PAYMENT_IDENTIFIER',

        INVALID_REFERENCE:
            'INVALID_PAYMENT_REFERENCE',

        INVALID_TARGET:
            'INVALID_PAYMENT_TARGET',

        INVALID_AMOUNT:
            'INVALID_PAYMENT_AMOUNT',

        INVALID_CURRENCY:
            'INVALID_PAYMENT_CURRENCY',

        INVALID_STATUS:
            'INVALID_PAYMENT_STATUS',

        INVALID_METHOD:
            'INVALID_PAYMENT_METHOD',

        INVALID_TRANSITION:
            'INVALID_PAYMENT_STATUS_TRANSITION',

        INVALID_PAGINATION:
            'INVALID_PAYMENT_PAGINATION',

        INVALID_IDEMPOTENCY_KEY:
            'INVALID_IDEMPOTENCY_KEY',

        PAYMENT_NOT_FOUND:
            'PAYMENT_NOT_FOUND',

        ORDER_NOT_FOUND:
            'ORDER_NOT_FOUND',

        REGISTRATION_NOT_FOUND:
            'PROGRAM_REGISTRATION_NOT_FOUND',

        PAYMENTS_DISABLED:
            'PAYMENTS_DISABLED',

        SANDBOX_DISABLED:
            'PAYMENT_SANDBOX_DISABLED',

        SIMULATION_DISABLED:
            'PAYMENT_SIMULATION_DISABLED',

        LIVE_PAYMENTS_UNAVAILABLE:
            'LIVE_PAYMENTS_UNAVAILABLE',

        ORDERS_DISABLED:
            'ORDERS_DISABLED',

        PROGRAMS_DISABLED:
            'PROGRAMS_DISABLED',

        AMOUNT_MISMATCH:
            'PAYMENT_AMOUNT_MISMATCH',

        CURRENCY_MISMATCH:
            'PAYMENT_CURRENCY_MISMATCH',

        TARGET_NOT_PAYABLE:
            'PAYMENT_TARGET_NOT_PAYABLE',

        TARGET_EXPIRED:
            'PAYMENT_TARGET_EXPIRED',

        PAYMENT_ALREADY_PENDING:
            'PAYMENT_ALREADY_PENDING',

        PAYMENT_ALREADY_COMPLETED:
            'PAYMENT_ALREADY_COMPLETED',

        PAYMENT_STATE_CONFLICT:
            'PAYMENT_STATE_CONFLICT',

        PAYMENT_INTEGRATION_INCOMPLETE:
            'PAYMENT_INTEGRATION_INCOMPLETE',

        PAYMENT_OWNERSHIP_MISMATCH:
            'PAYMENT_OWNERSHIP_MISMATCH',

        PAYMENT_DATA_INCONSISTENT:
            'PAYMENT_DATA_INCONSISTENT',

        PERSISTENT_IDEMPOTENCY_UNAVAILABLE:
            'PERSISTENT_IDEMPOTENCY_UNAVAILABLE',

        GUEST_PAYMENT_UNSUPPORTED:
            'GUEST_PAYMENT_UNSUPPORTED',
    });

/* =========================================================
   REPOSITORY ERROR
========================================================= */

export class PaymentsRepositoryError extends ApiError {
    constructor(
        message,

        code =
        PAYMENTS_REPOSITORY_ERROR_CODES
            .REPOSITORY_ERROR,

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

        this.name =
            'PaymentsRepositoryError';
    }
}

/* =========================================================
   PRIVATE ERROR HELPER
========================================================= */

function paymentError(
    message,

    code,

    statusCode = 422,

    details = null,
) {
    return new PaymentsRepositoryError(
        message,

        code,

        statusCode,

        details,
    );
}

/* =========================================================
   DATABASE COLUMN SELECTION

   Only columns supported by the existing
   payments migration are selected.
========================================================= */

const PAYMENT_COLUMNS = `
    p.id,
    p.payment_reference,
    p.order_id,
    p.program_registration_id,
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
   CUSTOMER PAYMENT OWNERSHIP JOINS
========================================================= */

const PAYMENT_OWNERSHIP_JOINS = `
    LEFT JOIN orders o
        ON o.id = p.order_id

    LEFT JOIN program_registrations pr
        ON pr.id = p.program_registration_id
`;

/* =========================================================
   CUSTOMER PAYMENT OWNERSHIP CONDITION

   Guest orders and deleted customer ownership
   records cannot establish authenticated access.
========================================================= */

const PAYMENT_CUSTOMER_CONDITION = `
    (
        (
            p.order_id IS NOT NULL
            AND p.program_registration_id IS NULL
            AND o.customer_id = ?
        )
        OR
        (
            p.order_id IS NULL
            AND p.program_registration_id IS NOT NULL
            AND pr.customer_id = ?
        )
    )
`;

/* =========================================================
   STATIC TARGET DEFINITIONS

   SQL identifiers originate exclusively from
   this internal allowlist.
========================================================= */

const PAYMENT_TARGET_DEFINITIONS =
    Object.freeze({
        order: Object.freeze({
            table:
                'orders',

            referenceColumn:
                'order_number',

            amountColumn:
                'total_amount',

            paymentForeignKey:
                'order_id',

            payableStatus:
                'pending_payment',

            expiryColumn:
                'expires_at',

            notFoundCode:
                'ORDER_NOT_FOUND',
        }),

        program_registration: Object.freeze({
            table:
                'program_registrations',

            referenceColumn:
                'registration_number',

            amountColumn:
                'amount',

            paymentForeignKey:
                'program_registration_id',

            payableStatus:
                'pending',

            expiryColumn:
                null,

            notFoundCode:
                'PROGRAM_REGISTRATION_NOT_FOUND',
        }),
    });

/* =========================================================
   GENERIC OBJECT CHECK
========================================================= */

function isObject(value) {
    return (
        value !== null
        && typeof value === 'object'
        && !Array.isArray(value)
    );
}

/* =========================================================
   IDENTIFIER NORMALIZATION

   BIGINT identifiers remain strings to avoid
   JavaScript integer precision loss.
========================================================= */

export function normalizePaymentIdentifier(
    value,

    field = 'id',
) {
    let normalized;

    if (typeof value === 'bigint') {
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
        throw paymentError(
            `${field} is invalid.`,

            'INVALID_PAYMENT_IDENTIFIER',
        );
    }

    if (
        !/^[1-9]\d{0,19}$/
            .test(normalized)
    ) {
        throw paymentError(
            `${field} must be a positive identifier.`,

            'INVALID_PAYMENT_IDENTIFIER',
        );
    }

    if (
        BigInt(normalized)
        > BigInt(
            PAYMENTS_REPOSITORY_LIMITS
                .MAX_UNSIGNED_BIGINT,
        )
    ) {
        throw paymentError(
            `${field} exceeds the supported identifier range.`,

            'INVALID_PAYMENT_IDENTIFIER',
        );
    }

    return normalized;
}

/* =========================================================
   NULLABLE IDENTIFIER NORMALIZATION
========================================================= */

function normalizeNullableIdentifier(
    value,

    field,
) {
    if (
        value === null
        || value === undefined
    ) {
        return null;
    }

    return normalizePaymentIdentifier(
        value,

        field,
    );
}

/* =========================================================
   TRUSTED CUSTOMER IDENTIFIER

   The caller must obtain this value from verified
   authentication middleware.

   This function validates identifier structure;
   it does not authenticate an HTTP request.
========================================================= */

export function requirePaymentCustomerId(
    customerId,
) {
    if (
        customerId === null
        || customerId === undefined
        || customerId === ''
    ) {
        throw paymentError(
            'Customer authentication is required.',

            'AUTH_REQUIRED',

            401,
        );
    }

    return normalizePaymentIdentifier(
        customerId,

        'customerId',
    );
}

/* =========================================================
   GUEST PAYMENT GUARD
========================================================= */

export function assertGuestPaymentAccessSupported() {
    throw paymentError(
        'Guest payment ownership verification is unavailable.',

        'GUEST_PAYMENT_UNSUPPORTED',

        401,
    );
}

/* =========================================================
   REFERENCE NORMALIZATION
========================================================= */

function normalizeReference(
    value,

    maximumLength,

    field,
) {
    if (
        typeof value !== 'string'
    ) {
        throw paymentError(
            `${field} is invalid.`,

            'INVALID_PAYMENT_REFERENCE',
        );
    }

    const normalized =
        value.trim();

    if (
        !normalized
        || normalized.length > maximumLength
        || /[\u0000-\u001f\u007f]/
            .test(normalized)
    ) {
        throw paymentError(
            `${field} is invalid.`,

            'INVALID_PAYMENT_REFERENCE',
        );
    }

    return normalized;
}

export function normalizePaymentReference(
    value,
) {
    return normalizeReference(
        value,

        PAYMENTS_REPOSITORY_LIMITS
            .MAX_REFERENCE_LENGTH,

        'paymentReference',
    );
}

export function normalizePaymentParentReference(
    value,
) {
    return normalizeReference(
        value,

        PAYMENTS_REPOSITORY_LIMITS
            .MAX_PARENT_REFERENCE_LENGTH,

        'targetReference',
    );
}

/* =========================================================
   PAYMENT SELECTION

   Exactly one payment identifier is required.
========================================================= */

export function normalizePaymentSelection({
    paymentId = null,

    paymentReference = null,
} = {}) {
    const hasId =
        paymentId !== null
        && paymentId !== undefined;

    const hasReference =
        paymentReference !== null
        && paymentReference !== undefined;

    if (
        hasId === hasReference
    ) {
        throw paymentError(
            'Exactly one payment identifier is required.',

            'INVALID_PAYMENT_IDENTIFIER',
        );
    }

    return {
        paymentId:
            hasId
                ? normalizePaymentIdentifier(
                    paymentId,

                    'paymentId',
                )
                : null,

        paymentReference:
            hasReference
                ? normalizePaymentReference(
                    paymentReference,
                )
                : null,
    };
}

/* =========================================================
   PAYMENT TARGET TYPE NORMALIZATION
========================================================= */

export function normalizePaymentTargetType(
    value,
) {
    if (
        typeof value !== 'string'
        || !Object.hasOwn(
            PAYMENT_TARGET_DEFINITIONS,

            value,
        )
    ) {
        throw paymentError(
            'The payment target type is unsupported.',

            'INVALID_PAYMENT_TARGET',
        );
    }

    return value;
}

/* =========================================================
   PAYMENT TARGET SELECTION

   Exactly one order or program registration
   must be selected.

   Supported selectors:
   - orderId
   - orderNumber
   - programRegistrationId
   - registrationNumber
========================================================= */

export function normalizePaymentTargetSelection({
    orderId = null,

    orderNumber = null,

    programRegistrationId = null,

    registrationNumber = null,
} = {}) {
    const selectors = [
        orderId,

        orderNumber,

        programRegistrationId,

        registrationNumber,
    ].filter(
        (value) =>
            value !== null
            && value !== undefined,
    );

    if (
        selectors.length !== 1
    ) {
        throw paymentError(
            'Exactly one order or program registration identifier is required.',

            'INVALID_PAYMENT_TARGET',
        );
    }

    if (
        orderId !== null
        && orderId !== undefined
    ) {
        return {
            targetType:
                PAYMENT_TARGET_TYPES.ORDER,

            targetId:
                normalizePaymentIdentifier(
                    orderId,

                    'orderId',
                ),

            targetReference:
                null,
        };
    }

    if (
        orderNumber !== null
        && orderNumber !== undefined
    ) {
        return {
            targetType:
                PAYMENT_TARGET_TYPES.ORDER,

            targetId:
                null,

            targetReference:
                normalizePaymentParentReference(
                    orderNumber,
                ),
        };
    }

    if (
        programRegistrationId !== null
        && programRegistrationId !== undefined
    ) {
        return {
            targetType:
                PAYMENT_TARGET_TYPES
                    .PROGRAM_REGISTRATION,

            targetId:
                normalizePaymentIdentifier(
                    programRegistrationId,

                    'programRegistrationId',
                ),

            targetReference:
                null,
        };
    }

    return {
        targetType:
            PAYMENT_TARGET_TYPES
                .PROGRAM_REGISTRATION,

        targetId:
            null,

        targetReference:
            normalizePaymentParentReference(
                registrationNumber,
            ),
    };
}

/* =========================================================
   INTERNAL TARGET SELECTION

   Accepts normalized repository selectors only.
========================================================= */

function normalizeInternalTargetSelection({
    targetType,

    targetId = null,

    targetReference = null,
} = {}) {
    const type =
        normalizePaymentTargetType(
            targetType,
        );

    const hasId =
        targetId !== null
        && targetId !== undefined;

    const hasReference =
        targetReference !== null
        && targetReference !== undefined;

    if (
        hasId === hasReference
    ) {
        throw paymentError(
            'Exactly one payment target identifier is required.',

            'INVALID_PAYMENT_TARGET',
        );
    }

    return {
        targetType:
            type,

        targetId:
            hasId
                ? normalizePaymentIdentifier(
                    targetId,

                    'targetId',
                )
                : null,

        targetReference:
            hasReference
                ? normalizePaymentParentReference(
                    targetReference,
                )
                : null,
    };
}

/* =========================================================
   MONEY NORMALIZATION

   DECIMAL(12,2):
   Maximum value = 9,999,999,999.99

   All arithmetic uses integer minor units.
========================================================= */

export function paymentMoneyToMinorUnits(
    value,

    field = 'amount',
) {
    let normalized;

    if (
        typeof value === 'string'
    ) {
        normalized =
            value.trim();
    } else if (
        typeof value === 'number'
        && Number.isFinite(value)
        && value >= 0
    ) {
        normalized =
            String(value);
    } else {
        throw paymentError(
            `${field} is invalid.`,

            'INVALID_PAYMENT_AMOUNT',
        );
    }

    if (
        !/^\d{1,10}(?:\.\d{1,2})?$/
            .test(normalized)
    ) {
        throw paymentError(
            `${field} must contain at most two decimal places.`,

            'INVALID_PAYMENT_AMOUNT',
        );
    }

    const [
        whole,

        fraction = '',
    ] = normalized.split('.');

    const minorUnits =
        (
            BigInt(whole) * 100n
        )
        + BigInt(
            fraction.padEnd(2, '0'),
        );

    if (
        minorUnits
        > BigInt(
            PAYMENTS_REPOSITORY_LIMITS
                .MAX_MONEY_MINOR_UNITS,
        )
    ) {
        throw paymentError(
            `${field} exceeds the supported amount range.`,

            'INVALID_PAYMENT_AMOUNT',
        );
    }

    return Number(minorUnits);
}

/* =========================================================
   MINOR UNITS TO DATABASE DECIMAL
========================================================= */

export function paymentMinorUnitsToMoney(
    minorUnits,
) {
    if (
        !Number.isSafeInteger(minorUnits)
        || minorUnits < 0
        || minorUnits
        > PAYMENTS_REPOSITORY_LIMITS
            .MAX_MONEY_MINOR_UNITS
    ) {
        throw paymentError(
            'The payment amount is invalid.',

            'INVALID_PAYMENT_AMOUNT',
        );
    }

    const value =
        BigInt(minorUnits);

    const whole =
        value / 100n;

    const fraction =
        value % 100n;

    return (
        `${whole}.${String(fraction).padStart(2, '0')}`
    );
}

/* =========================================================
   PAYMENT CURRENCY NORMALIZATION
========================================================= */

export function normalizePaymentCurrency(
    value,
) {
    if (
        typeof value !== 'string'
    ) {
        throw paymentError(
            'The payment currency is invalid.',

            'INVALID_PAYMENT_CURRENCY',
        );
    }

    const normalized =
        value.trim().toUpperCase();

    if (
        !/^[A-Z]{3}$/
            .test(normalized)
    ) {
        throw paymentError(
            'A valid three-letter currency code is required.',

            'INVALID_PAYMENT_CURRENCY',
        );
    }

    return normalized;
}

/* =========================================================
   PAYMENT STATUS NORMALIZATION
========================================================= */

export function normalizePaymentRecordStatus(
    value,
) {
    if (
        !PAYMENT_RECORD_STATUSES.includes(
            value,
        )
    ) {
        throw paymentError(
            'The payment status is unsupported.',

            'INVALID_PAYMENT_STATUS',
        );
    }

    return value;
}

export function normalizeParentPaymentStatus(
    value,
) {
    if (
        !PARENT_PAYMENT_STATUSES.includes(
            value,
        )
    ) {
        throw paymentError(
            'The associated payment status is unsupported.',

            'INVALID_PAYMENT_STATUS',
        );
    }

    return value;
}

/* =========================================================
   PAYMENT METHOD NORMALIZATION

   Real payment methods are intentionally
   rejected by the current persistence layer.
========================================================= */

export function normalizePaymentRecordMethod(
    value = PAYMENT_RECORD_METHODS.SANDBOX,
) {
    if (
        typeof value !== 'string'
        || value !== PAYMENT_RECORD_METHODS.SANDBOX
    ) {
        throw paymentError(
            'Only sandbox payment records are currently supported.',

            'INVALID_PAYMENT_METHOD',
        );
    }

    return value;
}

/* =========================================================
   IDEMPOTENCY KEY NORMALIZATION

   Validating a key does not mean that the key
   has been persisted or that a replay can be
   safely recognized.
========================================================= */

export function normalizePaymentIdempotencyKey(
    value,
) {
    if (
        typeof value !== 'string'
        || value.length < 8
        || value.length
        > PAYMENTS_REPOSITORY_LIMITS
            .MAX_IDEMPOTENCY_KEY_LENGTH
        || !/^[A-Za-z0-9._:-]+$/
            .test(value)
    ) {
        throw paymentError(
            'The payment idempotency key is invalid.',

            'INVALID_IDEMPOTENCY_KEY',
        );
    }

    return value;
}

/* =========================================================
   PAYMENT PAGINATION
========================================================= */

export function normalizePaymentPagination({
    page = 1,

    limit =
    PAYMENTS_REPOSITORY_LIMITS
        .DEFAULT_PAGE_SIZE,
} = {}) {
    function parseInteger(value) {
        if (
            typeof value === 'string'
            && /^[1-9]\d*$/.test(value)
        ) {
            return Number(value);
        }

        return value;
    }

    const normalizedPage =
        parseInteger(page);

    const normalizedLimit =
        parseInteger(limit);

    if (
        !Number.isSafeInteger(
            normalizedPage,
        )
        || normalizedPage < 1
        || !Number.isSafeInteger(
            normalizedLimit,
        )
        || normalizedLimit < 1
        || normalizedLimit
        > PAYMENTS_REPOSITORY_LIMITS
            .MAX_PAGE_SIZE
    ) {
        throw paymentError(
            'The payment pagination parameters are invalid.',

            'INVALID_PAYMENT_PAGINATION',
        );
    }

    const offset =
        (
            normalizedPage - 1
        ) * normalizedLimit;

    if (
        !Number.isSafeInteger(offset)
        || offset
        > PAYMENTS_REPOSITORY_LIMITS
            .MAX_OFFSET
    ) {
        throw paymentError(
            'The requested payment page exceeds the supported range.',

            'INVALID_PAYMENT_PAGINATION',
        );
    }

    return {
        page:
            normalizedPage,

        limit:
            normalizedLimit,

        offset,
    };
}

/* =========================================================
   PAYMENT FEATURE GUARDS
========================================================= */

export function assertPaymentsEnabled() {
    if (
        paymentsConfig.enabled !== true
        && paymentsConfig.sandboxEnabled !== true
    ) {
        throw paymentError(
            'Payment services are currently unavailable.',

            'PAYMENTS_DISABLED',

            503,
        );
    }

    return true;
}

/* =========================================================
   SANDBOX FEATURE GUARD
========================================================= */

export function assertSandboxPaymentsEnabled() {
    if (
        paymentsConfig.sandboxEnabled !== true
        || process.env.NODE_ENV === 'production'
    ) {
        throw paymentError(
            'Sandbox payments are currently unavailable.',

            'PAYMENT_SANDBOX_DISABLED',

            503,
        );
    }

    return true;
}

/* =========================================================
   SANDBOX SIMULATION FEATURE GUARD
========================================================= */

export function assertPaymentSimulationEnabled() {
    assertSandboxPaymentsEnabled();

    if (
        paymentsConfig.simulationEnabled !== true
    ) {
        throw paymentError(
            'Payment simulation is currently unavailable.',

            'PAYMENT_SIMULATION_DISABLED',

            503,
        );
    }

    return true;
}

/* =========================================================
   LIVE PAYMENT GUARD

   The existing migration explicitly requires
   is_test = TRUE.
========================================================= */

export function assertLivePaymentsSupported() {
    throw paymentError(
        'Live payment persistence is not supported by the current database schema.',

        'LIVE_PAYMENTS_UNAVAILABLE',

        503,
    );
}

/* =========================================================
   PERSISTENT IDEMPOTENCY GUARD
========================================================= */

export function assertPersistentPaymentIdempotencySupported() {
    throw paymentError(
        'Persistent payment idempotency is not implemented.',

        'PERSISTENT_IDEMPOTENCY_UNAVAILABLE',

        503,
    );
}

/* =========================================================
   PAYMENT TARGET FEATURE GUARD

   Applied to new payment attempts.

   Historical payment retrieval does not depend
   on new order creation or program registration
   availability.
========================================================= */

export function assertPaymentTargetEnabled(
    targetType,
) {
    const type =
        normalizePaymentTargetType(
            targetType,
        );

    if (
        type === PAYMENT_TARGET_TYPES.ORDER
        && ordersConfig.enabled !== true
    ) {
        throw paymentError(
            'Order payment operations are unavailable.',

            'ORDERS_DISABLED',

            503,
        );
    }

    if (
        type
        === PAYMENT_TARGET_TYPES
            .PROGRAM_REGISTRATION
        && programsConfig.enabled !== true
    ) {
        throw paymentError(
            'Program payment operations are unavailable.',

            'PROGRAMS_DISABLED',

            503,
        );
    }

    return true;
}

/* =========================================================
   DATABASE BOOLEAN NORMALIZATION
========================================================= */

function normalizeDatabaseBoolean(value) {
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

    throw paymentError(
        'The stored payment environment is invalid.',

        'PAYMENT_DATA_INCONSISTENT',

        500,
    );
}

/* =========================================================
   PAYMENT REFERENCE GENERATION

   References are generated by the server.

   A unique payment reference is not equivalent
   to a persistent request idempotency key.
========================================================= */

export function generatePaymentReference() {
    const prefix =
        paymentsConfig.referencePrefix;

    if (
        typeof prefix !== 'string'
        || !/^[A-Za-z0-9_-]{1,16}$/
            .test(prefix)
    ) {
        throw paymentError(
            'The configured payment reference prefix is invalid.',

            'PAYMENTS_REPOSITORY_ERROR',

            500,
        );
    }

    const date =
        new Date()
            .toISOString()
            .slice(0, 10)
            .replaceAll('-', '');

    const identifier =
        randomUUID()
            .replaceAll('-', '')
            .toUpperCase();

    return normalizePaymentReference(
        `${prefix}-${date}-${identifier}`,
    );
}

/* =========================================================
   PAYMENT RECORD MAPPING

   No provider verification is inferred from
   a completed database record.
========================================================= */

export function mapPaymentRecord(row) {
    if (!row) {
        return null;
    }

    const orderId =
        normalizeNullableIdentifier(
            row.order_id,

            'orderId',
        );

    const programRegistrationId =
        normalizeNullableIdentifier(
            row.program_registration_id,

            'programRegistrationId',
        );

    if (
        Boolean(orderId)
        === Boolean(programRegistrationId)
    ) {
        throw paymentError(
            'The stored payment target is inconsistent.',

            'PAYMENT_DATA_INCONSISTENT',

            500,
        );
    }

    const amountMinorUnits =
        paymentMoneyToMinorUnits(
            row.amount,
        );

    const status =
        normalizePaymentRecordStatus(
            row.status,
        );

    const isTest =
        normalizeDatabaseBoolean(
            row.is_test,
        );

    if (!isTest) {
        throw paymentError(
            'A live payment record is incompatible with the current schema.',

            'PAYMENT_DATA_INCONSISTENT',

            500,
        );
    }

    const id =
        normalizePaymentIdentifier(
            row.id,

            'paymentId',
        );

    const reference =
        normalizePaymentReference(
            row.payment_reference,
        );

    return {
        id,

        paymentId:
            id,

        paymentReference:
            reference,

        reference,

        orderId,

        programRegistrationId,

        targetType:
            orderId
                ? PAYMENT_TARGET_TYPES.ORDER
                : PAYMENT_TARGET_TYPES
                    .PROGRAM_REGISTRATION,

        targetId:
            orderId
            ?? programRegistrationId,

        method:
            row.method,

        amount:
            paymentMinorUnitsToMoney(
                amountMinorUnits,
            ),

        amountMinorUnits,

        currency:
            normalizePaymentCurrency(
                row.currency,
            ),

        status,

        recordStatus:
            status,

        isTest,

        isSandbox:
            isTest
            && row.method
            === PAYMENT_RECORD_METHODS.SANDBOX,

        simulationCompleted:
            isTest
            && row.method
            === PAYMENT_RECORD_METHODS.SANDBOX
            && status === 'completed',

        provider:
            null,

        providerReference:
            null,

        transactionId:
            null,

        providerVerified:
            false,

        settlementVerified:
            false,

        financiallySettled:
            false,

        completedAt:
            row.completed_at ?? null,

        createdAt:
            row.created_at ?? null,

        updatedAt:
            row.updated_at ?? null,

        expiresAt:
            null,

        expiryPersisted:
            false,

        canRetry:
            false,

        canCancel:
            false,

        canRefund:
            false,
    };
}

/* =========================================================
   PAYMENT TARGET MAPPING
========================================================= */

function mapPaymentTarget(
    row,

    targetType,
) {
    if (!row) {
        return null;
    }

    const type =
        normalizePaymentTargetType(
            targetType,
        );

    const id =
        normalizePaymentIdentifier(
            row.id,

            'targetId',
        );

    const amountMinorUnits =
        paymentMoneyToMinorUnits(
            row.authoritative_amount,
        );

    return {
        id,

        targetId:
            id,

        targetType:
            type,

        targetReference:
            normalizePaymentParentReference(
                row.target_reference,
            ),

        customerId:
            normalizeNullableIdentifier(
                row.customer_id,

                'customerId',
            ),

        orderId:
            type === PAYMENT_TARGET_TYPES.ORDER
                ? id
                : null,

        programRegistrationId:
            type
                === PAYMENT_TARGET_TYPES
                    .PROGRAM_REGISTRATION
                ? id
                : null,

        amount:
            paymentMinorUnitsToMoney(
                amountMinorUnits,
            ),

        amountMinorUnits,

        currency:
            normalizePaymentCurrency(
                row.currency,
            ),

        status:
            row.status,

        paymentStatus:
            normalizeParentPaymentStatus(
                row.payment_status,
            ),

        expiresAt:
            row.expires_at ?? null,

        expired:
            normalizeDatabaseBoolean(
                row.target_expired,
            ),

        authoritativeStoredAmount:
            true,

        authoritativeStoredCurrency:
            true,

        finalSettlementVerified:
            false,
    };
}

/* =========================================================
   BUILD PAYMENT SELECTOR
========================================================= */

function buildPaymentSelector(
    selection,
) {
    const normalized =
        normalizePaymentSelection(
            selection,
        );

    if (
        normalized.paymentId !== null
    ) {
        return {
            condition:
                'p.id = ?',

            value:
                normalized.paymentId,
        };
    }

    return {
        condition:
            'p.payment_reference = ?',

        value:
            normalized.paymentReference,
    };
}

/* =========================================================
   BUILD PAYMENT TARGET QUERY

   All SQL identifiers originate from the static
   PAYMENT_TARGET_DEFINITIONS allowlist.

   All request values use SQL placeholders.
========================================================= */

function buildPaymentTargetQuery({
    customerId,

    selection,

    lock = false,
}) {
    const ownerId =
        requirePaymentCustomerId(
            customerId,
        );

    const normalized =
        normalizeInternalTargetSelection(
            selection,
        );

    const definition =
        PAYMENT_TARGET_DEFINITIONS[
            normalized.targetType
        ];

    const selectorColumn =
        normalized.targetId !== null
            ? 'id'
            : definition.referenceColumn;

    const selectorValue =
        normalized.targetId
        ?? normalized.targetReference;

    const expiryExpression =
        definition.expiryColumn
            ? definition.expiryColumn
            : 'NULL';

    const expiredExpression =
        definition.expiryColumn
            ? `
                CASE
                    WHEN ${definition.expiryColumn}
                        IS NOT NULL
                    AND ${definition.expiryColumn}
                        <= CURRENT_TIMESTAMP
                    THEN 1
                    ELSE 0
                END
            `
            : '0';

    return {
        sql: `
            SELECT
                id,
                customer_id,

                ${definition.referenceColumn}
                    AS target_reference,

                ${definition.amountColumn}
                    AS authoritative_amount,

                currency,
                status,
                payment_status,

                ${expiryExpression}
                    AS expires_at,

                ${expiredExpression}
                    AS target_expired

            FROM ${definition.table}

            WHERE customer_id = ?
                AND ${selectorColumn} = ?

            LIMIT 1

            ${lock ? 'FOR UPDATE' : ''}
        `,

        params: [
            ownerId,

            selectorValue,
        ],

        targetType:
            normalized.targetType,
    };
}

/* =========================================================
   FIND CUSTOMER PAYMENT

   Customer ownership is enforced directly
   in the SQL query.
========================================================= */

export async function findCustomerPayment({
    customerId,

    paymentId = null,

    paymentReference = null,
} = {}) {
    const ownerId =
        requirePaymentCustomerId(
            customerId,
        );

    const selector =
        buildPaymentSelector({
            paymentId,

            paymentReference,
        });

    const row =
        await queryOne(
            `
                SELECT
                    ${PAYMENT_COLUMNS}

                FROM payments p

                ${PAYMENT_OWNERSHIP_JOINS}

                WHERE ${selector.condition}
                    AND ${PAYMENT_CUSTOMER_CONDITION}

                LIMIT 1
            `,

            [
                selector.value,

                ownerId,

                ownerId,
            ],
        );

    return mapPaymentRecord(
        row,
    );
}

/* =========================================================
   REQUIRE CUSTOMER PAYMENT

   Missing and unauthorized records produce
   the same response.
========================================================= */

export async function requireCustomerPayment(
    input,
) {
    const payment =
        await findCustomerPayment(
            input,
        );

    if (!payment) {
        throw paymentError(
            'The requested payment was not found.',

            'PAYMENT_NOT_FOUND',

            404,
        );
    }

    return payment;
}

/* =========================================================
   FIND CUSTOMER PAYMENT BY REFERENCE
========================================================= */

export async function findCustomerPaymentByReference({
    customerId,

    paymentReference,
} = {}) {
    return findCustomerPayment({
        customerId,

        paymentReference,
    });
}

/* =========================================================
   FIND CUSTOMER PAYMENT BY ID
========================================================= */

export async function findCustomerPaymentById({
    customerId,

    paymentId,
} = {}) {
    return findCustomerPayment({
        customerId,

        paymentId,
    });
}

/* =========================================================
   FIND CUSTOMER PAYMENT TARGET
========================================================= */

export async function findCustomerPaymentTarget({
    customerId,

    ...selection
} = {}) {
    const normalized =
        normalizePaymentTargetSelection(
            selection,
        );

    const query =
        buildPaymentTargetQuery({
            customerId,

            selection:
                normalized,
        });

    const row =
        await queryOne(
            query.sql,

            query.params,
        );

    return mapPaymentTarget(
        row,

        query.targetType,
    );
}

/* =========================================================
   REQUIRE CUSTOMER PAYMENT TARGET
========================================================= */

export async function requireCustomerPaymentTarget(
    input,
) {
    const selection =
        normalizePaymentTargetSelection(
            input,
        );

    const target =
        await findCustomerPaymentTarget(
            input,
        );

    if (!target) {
        const definition =
            PAYMENT_TARGET_DEFINITIONS[
                selection.targetType
            ];

        throw paymentError(
            'The requested payment target was not found.',

            definition.notFoundCode,

            404,
        );
    }

    return target;
}

/* =========================================================
   LOCK CUSTOMER PAYMENT TARGET

   The parent order or registration is locked
   before locking or creating payment records.

   All payment mutation paths must follow
   this same lock order.
========================================================= */

export async function lockCustomerPaymentTarget(
    transaction,

    {
        customerId,

        ...selection
    } = {},
) {
    const normalized =
        normalizePaymentTargetSelection(
            selection,
        );

    return lockNormalizedPaymentTarget(
        transaction,

        {
            customerId,

            ...normalized,
        },
    );
}

/* =========================================================
   LOCK NORMALIZED PAYMENT TARGET
========================================================= */

async function lockNormalizedPaymentTarget(
    transaction,

    {
        customerId,

        ...selection
    },
) {
    const query =
        buildPaymentTargetQuery({
            customerId,

            selection,

            lock:
                true,
        });

    const row =
        await transaction.queryOne(
            query.sql,

            query.params,
        );

    if (!row) {
        const definition =
            PAYMENT_TARGET_DEFINITIONS[
                query.targetType
            ];

        throw paymentError(
            'The requested payment target was not found.',

            definition.notFoundCode,

            404,
        );
    }

    return mapPaymentTarget(
        row,

        query.targetType,
    );
}

/* =========================================================
   TARGET PAYMENT SELECTOR

   Converts a verified target into the existing
   payment foreign key structure.
========================================================= */

function getPaymentTargetForeignKey(
    target,
) {
    const type =
        normalizePaymentTargetType(
            target.targetType,
        );

    return {
        column:
            PAYMENT_TARGET_DEFINITIONS[
                type
            ].paymentForeignKey,

        value:
            normalizePaymentIdentifier(
                target.targetId,

                'targetId',
            ),
    };
}

/* =========================================================
   READ TARGET PAYMENT RECORDS

   Private helper.

   The caller must first establish customer
   ownership of the parent target.
========================================================= */

async function readTargetPaymentRecords(
    executor,

    target,

    {
        lock = false,
    } = {},
) {
    const selector =
        getPaymentTargetForeignKey(
            target,
        );

    const rows =
        await executor.queryMany(
            `
                SELECT
                    ${PAYMENT_COLUMNS}

                FROM payments p

                WHERE p.${selector.column} = ?

                ORDER BY p.id ASC

                ${lock ? 'FOR UPDATE' : ''}
            `,

            [
                selector.value,
            ],
        );

    return rows.map(
        mapPaymentRecord,
    );
}

/* =========================================================
   LOCK EXISTING TARGET PAYMENT RECORDS
========================================================= */

export async function lockTargetPaymentRecords(
    transaction,

    target,
) {
    return readTargetPaymentRecords(
        transaction,

        target,

        {
            lock:
                true,
        },
    );
}

/* =========================================================
   FIND PAYMENT WITHIN LOCKED TARGET

   Private helper.

   Never performs an unscoped payment mutation.
========================================================= */

async function findLockedTargetPayment(
    transaction,

    target,

    selection,
) {
    const targetSelector =
        getPaymentTargetForeignKey(
            target,
        );

    const paymentSelector =
        buildPaymentSelector(
            selection,
        );

    const row =
        await transaction.queryOne(
            `
                SELECT
                    ${PAYMENT_COLUMNS}

                FROM payments p

                WHERE p.${targetSelector.column} = ?
                    AND ${paymentSelector.condition}

                LIMIT 1

                FOR UPDATE
            `,

            [
                targetSelector.value,

                paymentSelector.value,
            ],
        );

    if (!row) {
        throw paymentError(
            'The requested payment was not found.',

            'PAYMENT_NOT_FOUND',

            404,
        );
    }

    return mapPaymentRecord(
        row,
    );
}

/* =========================================================
   LOCK CUSTOMER PAYMENT

   Lock sequence:

   1. Resolve customer-owned payment.
   2. Lock associated order or registration.
   3. Lock payment record.
   4. Revalidate ownership through the parent.
========================================================= */

export async function lockCustomerPayment(
    transaction,

    {
        customerId,

        paymentId = null,

        paymentReference = null,
    } = {},
) {
    const ownerId =
        requirePaymentCustomerId(
            customerId,
        );

    const selector =
        buildPaymentSelector({
            paymentId,

            paymentReference,
        });

    const row =
        await transaction.queryOne(
            `
                SELECT
                    ${PAYMENT_COLUMNS}

                FROM payments p

                ${PAYMENT_OWNERSHIP_JOINS}

                WHERE ${selector.condition}
                    AND ${PAYMENT_CUSTOMER_CONDITION}

                LIMIT 1
            `,

            [
                selector.value,

                ownerId,

                ownerId,
            ],
        );

    if (!row) {
        throw paymentError(
            'The requested payment was not found.',

            'PAYMENT_NOT_FOUND',

            404,
        );
    }

    const payment =
        mapPaymentRecord(
            row,
        );

    const target =
        await lockNormalizedPaymentTarget(
            transaction,

            {
                customerId:
                    ownerId,

                targetType:
                    payment.targetType,

                targetId:
                    payment.targetId,
            },
        );

    const lockedPayment =
        await findLockedTargetPayment(
            transaction,

            target,

            {
                paymentId:
                    payment.id,
            },
        );

    return {
        target,

        payment:
            lockedPayment,

        targetLocked:
            true,

        paymentLocked:
            true,

        ownershipVerified:
            true,
    };
}

/* =========================================================
   PAYMENT TARGET CONSISTENCY
========================================================= */

export function assertPaymentTargetConsistency(
    payment,

    target,
) {
    if (
        payment.targetType
        !== target.targetType

        || payment.targetId
        !== target.targetId
    ) {
        throw paymentError(
            'The payment does not belong to the expected target.',

            'PAYMENT_OWNERSHIP_MISMATCH',

            409,
        );
    }

    if (
        payment.currency
        !== target.currency
    ) {
        throw paymentError(
            'The payment currency does not match the associated record.',

            'PAYMENT_CURRENCY_MISMATCH',

            409,
        );
    }

    if (
        payment.amountMinorUnits
        !== target.amountMinorUnits
    ) {
        throw paymentError(
            'The payment amount does not match the associated record.',

            'PAYMENT_AMOUNT_MISMATCH',

            409,
        );
    }

    return true;
}

/* =========================================================
   AUTHORITATIVE PAYMENT AMOUNT VERIFICATION

   Expected values are optional comparison values.

   They never override the stored order total
   or registration amount.
========================================================= */

export function assertAuthoritativePaymentAmount(
    target,

    {
        expectedAmount = undefined,

        expectedCurrency = undefined,
    } = {},
) {
    if (
        !isObject(target)
    ) {
        throw paymentError(
            'The authoritative payment target is unavailable.',

            'INVALID_PAYMENT_TARGET',
        );
    }

    if (
        expectedAmount !== undefined
    ) {
        const expectedMinorUnits =
            paymentMoneyToMinorUnits(
                expectedAmount,

                'expectedAmount',
            );

        if (
            expectedMinorUnits
            !== target.amountMinorUnits
        ) {
            throw paymentError(
                'The payable amount has changed. Refresh the payment details.',

                'PAYMENT_AMOUNT_MISMATCH',

                409,
            );
        }
    }

    if (
        expectedCurrency !== undefined
    ) {
        const currency =
            normalizePaymentCurrency(
                expectedCurrency,
            );

        if (
            currency !== target.currency
        ) {
            throw paymentError(
                'The payment currency does not match the associated record.',

                'PAYMENT_CURRENCY_MISMATCH',

                409,
            );
        }
    }

    return {
        amount:
            target.amount,

        amountMinorUnits:
            target.amountMinorUnits,

        currency:
            target.currency,

        authoritativeAmountVerified:
            true,

        authoritativeCurrencyVerified:
            true,
    };
}

/* =========================================================
   PAYMENT TARGET ELIGIBILITY
========================================================= */

export function evaluatePaymentTargetEligibility(
    target,
) {
    const definition =
        PAYMENT_TARGET_DEFINITIONS[
            normalizePaymentTargetType(
                target.targetType,
            )
        ];

    const blockers = [];

    if (
        !target.customerId
    ) {
        blockers.push(
            'CUSTOMER_OWNERSHIP_REQUIRED',
        );
    }

    if (
        target.status
        !== definition.payableStatus
    ) {
        blockers.push(
            'TARGET_STATUS_NOT_PAYABLE',
        );
    }

    if (
        ![
            'unpaid',

            'pending',

            'failed',
        ].includes(
            target.paymentStatus,
        )
    ) {
        blockers.push(
            'TARGET_PAYMENT_STATUS_NOT_PAYABLE',
        );
    }

    if (
        target.expired === true
    ) {
        blockers.push(
            'PAYMENT_TARGET_EXPIRED',
        );
    }

    if (
        target.amountMinorUnits <= 0
    ) {
        blockers.push(
            'NO_POSITIVE_PAYMENT_AMOUNT',
        );
    }

    return {
        targetType:
            target.targetType,

        targetId:
            target.targetId,

        targetStatus:
            target.status,

        paymentStatus:
            target.paymentStatus,

        eligible:
            blockers.length === 0,

        blockers,
    };
}

/* =========================================================
   REQUIRE PAYABLE TARGET
========================================================= */

export function assertPaymentTargetPayable(
    target,
) {
    const assessment =
        evaluatePaymentTargetEligibility(
            target,
        );

    if (
        !assessment.eligible
    ) {
        throw paymentError(
            'The associated record is not eligible for a new payment attempt.',

            target.expired
                ? 'PAYMENT_TARGET_EXPIRED'
                : 'PAYMENT_TARGET_NOT_PAYABLE',

            409,

            {
                blockers:
                    assessment.blockers,
            },
        );
    }

    return assessment;
}

/* =========================================================
   PAYMENT RECORD SUMMARY

   Sandbox completion amounts are separated
   from real settlement amounts.
========================================================= */

export function summarizeTargetPayments(
    target,

    payments = [],
) {
    if (
        !Array.isArray(payments)
    ) {
        throw paymentError(
            'The associated payment records are invalid.',

            'PAYMENT_DATA_INCONSISTENT',

            500,
        );
    }

    let pendingCount = 0;

    let completedCount = 0;

    let failedCount = 0;

    let cancelledCount = 0;

    let refundedCount = 0;

    let sandboxCompletedMinorUnits = 0n;

    let amountMismatch = false;

    let currencyMismatch = false;

    let ownershipMismatch = false;

    let unsupportedMethodFound = false;

    for (
        const payment of payments
    ) {
        if (
            payment.targetType
            !== target.targetType

            || payment.targetId
            !== target.targetId
        ) {
            ownershipMismatch =
                true;
        }

        if (
            payment.currency
            !== target.currency
        ) {
            currencyMismatch =
                true;
        }

        if (
            payment.amountMinorUnits
            !== target.amountMinorUnits
        ) {
            amountMismatch =
                true;
        }

        if (
            payment.method
            !== PAYMENT_RECORD_METHODS.SANDBOX
        ) {
            unsupportedMethodFound =
                true;
        }

        switch (
            payment.status
        ) {
            case 'pending':
                pendingCount += 1;

                break;

            case 'completed':
                completedCount += 1;

                if (
                    payment.isSandbox === true
                    && payment.currency
                    === target.currency
                ) {
                    sandboxCompletedMinorUnits +=
                        BigInt(
                            payment.amountMinorUnits,
                        );
                }

                break;

            case 'failed':
                failedCount += 1;

                break;

            case 'cancelled':
                cancelledCount += 1;

                break;

            case 'refunded':
                refundedCount += 1;

                break;

            default:
                break;
        }
    }

    return {
        paymentCount:
            payments.length,

        pendingCount,

        completedCount,

        failedCount,

        cancelledCount,

        refundedCount,

        hasPendingPayment:
            pendingCount > 0,

        hasCompletedPayment:
            completedCount > 0,

        hasRefundedPayment:
            refundedCount > 0,

        duplicatePendingPayments:
            pendingCount > 1,

        duplicateCompletedPayments:
            completedCount > 1,

        sandboxCompletedMinorUnits:
            sandboxCompletedMinorUnits
                .toString(),

        verifiedSettlementMinorUnits:
            '0',

        amountMismatch,

        currencyMismatch,

        ownershipMismatch,

        unsupportedMethodFound,

        providerSettlementVerified:
            false,

        financiallySettled:
            false,

        parentPaymentStatus:
            target.paymentStatus,

        canConfirmParent:
            false,

        canRefundParent:
            false,
    };
}

/* =========================================================
   DUPLICATE PAYMENT PROTECTION

   Parent-row locking serializes payment
   creation through this repository.

   The schema does not provide a unique active
   payment constraint or persistent idempotency.
========================================================= */

export function assertNoConflictingPaymentAttempts(
    target,

    payments,
) {
    const summary =
        summarizeTargetPayments(
            target,

            payments,
        );

    if (
        summary.ownershipMismatch

        || summary.currencyMismatch

        || summary.amountMismatch

        || summary.unsupportedMethodFound
    ) {
        throw paymentError(
            'Existing payment records require reconciliation.',

            'PAYMENT_DATA_INCONSISTENT',

            409,
        );
    }

    if (
        summary.hasCompletedPayment
    ) {
        throw paymentError(
            'A completed payment record already exists for this target.',

            'PAYMENT_ALREADY_COMPLETED',

            409,
        );
    }

    if (
        summary.hasPendingPayment
    ) {
        throw paymentError(
            'A pending payment attempt already exists.',

            'PAYMENT_ALREADY_PENDING',

            409,
        );
    }

    if (
        summary.hasRefundedPayment
    ) {
        throw paymentError(
            'Refunded payment records require lifecycle reconciliation.',

            'PAYMENT_STATE_CONFLICT',

            409,
        );
    }

    if (
        target.paymentStatus === 'pending'
    ) {
        throw paymentError(
            'The associated record has an unresolved payment state.',

            'PAYMENT_STATE_CONFLICT',

            409,
        );
    }

    return summary;
}

/* =========================================================
   PAYMENT CREATION INTEGRATION BLOCKERS
========================================================= */

export function getPaymentCreationBlockers({
    targetType,

    requirePersistentIdempotency = true,
} = {}) {
    const type =
        normalizePaymentTargetType(
            targetType,
        );

    const blockers = [];

    if (
        paymentsConfig.enabled !== true
    ) {
        blockers.push(
            'LIVE_PAYMENTS_DISABLED',
        );
    }

    if (
        !PAYMENT_INTEGRATION_CAPABILITIES
            .livePaymentPersistence
    ) {
        blockers.push(
            'LIVE_PAYMENT_SCHEMA_REQUIRED',
        );
    }

    if (
        requirePersistentIdempotency
        && !PAYMENT_INTEGRATION_CAPABILITIES
            .persistentIdempotency
    ) {
        blockers.push(
            'PERSISTENT_IDEMPOTENCY_REQUIRED',
        );
    }

    if (
        !PAYMENT_INTEGRATION_CAPABILITIES
            .providerSettlementVerification
    ) {
        blockers.push(
            'PROVIDER_SETTLEMENT_VERIFICATION_REQUIRED',
        );
    }

    if (
        type === PAYMENT_TARGET_TYPES.ORDER
    ) {
        blockers.push(
            'ORDER_SETTLEMENT_INTEGRATION_REQUIRED',

            'INVENTORY_SETTLEMENT_INTEGRATION_REQUIRED',
        );
    } else {
        blockers.push(
            'PROGRAM_SETTLEMENT_INTEGRATION_REQUIRED',
        );
    }

    return blockers;
}

/* =========================================================
   PREPARE LOCKED PAYMENT CREATION

   No database payment record is inserted by
   this preparation function.
========================================================= */

export async function prepareLockedPaymentCreation(
    transaction,

    {
        customerId,

        orderId = null,

        orderNumber = null,

        programRegistrationId = null,

        registrationNumber = null,

        expectedAmount = undefined,

        expectedCurrency = undefined,
    } = {},
) {
    const ownerId =
        requirePaymentCustomerId(
            customerId,
        );

    const selection =
        normalizePaymentTargetSelection({
            orderId,

            orderNumber,

            programRegistrationId,

            registrationNumber,
        });

    assertPaymentTargetEnabled(
        selection.targetType,
    );

    const target =
        await lockNormalizedPaymentTarget(
            transaction,

            {
                customerId:
                    ownerId,

                ...selection,
            },
        );

    const eligibility =
        assertPaymentTargetPayable(
            target,
        );

    const authoritativePricing =
        assertAuthoritativePaymentAmount(
            target,

            {
                expectedAmount,

                expectedCurrency,
            },
        );

    const payments =
        await lockTargetPaymentRecords(
            transaction,

            target,
        );

    const paymentSummary =
        assertNoConflictingPaymentAttempts(
            target,

            payments,
        );

    return {
        target,

        eligibility,

        authoritativePricing,

        paymentSummary,

        targetLocked:
            true,

        existingPaymentRowsLocked:
            true,

        ownershipVerified:
            true,

        duplicateAttemptFound:
            false,

        persistentIdempotencyVerified:
            false,

        paymentCreated:
            false,

        providerInitiated:
            false,

        canCreateLivePayment:
            false,

        blockers:
            getPaymentCreationBlockers({
                targetType:
                    target.targetType,
            }),
    };
}

/* =========================================================
   PREPARE CUSTOMER PAYMENT CREATION

   Read-only transactional preparation.

   Locks are released when the transaction ends.

   The returned preparation is not authorization
   to perform a later unguarded insert.
========================================================= */

export async function prepareCustomerPaymentCreation(
    input,
) {
    assertPaymentsEnabled();

    return withTransaction(
        async (transaction) =>
            prepareLockedPaymentCreation(
                transaction,

                input,
            ),
    );
}

/* =========================================================
   INSERT LOCKED SANDBOX PAYMENT

   Private persistence helper.

   Only called after:
   - Sandbox configuration verification
   - Parent ownership verification
   - Parent row locking
   - Authoritative amount verification
   - Duplicate attempt verification
========================================================= */

async function insertLockedSandboxPayment(
    transaction,

    target,
) {
    assertSandboxPaymentsEnabled();

    const reference =
        generatePaymentReference();

    const orderId =
        target.targetType
            === PAYMENT_TARGET_TYPES.ORDER
            ? target.targetId
            : null;

    const programRegistrationId =
        target.targetType
            === PAYMENT_TARGET_TYPES
                .PROGRAM_REGISTRATION
            ? target.targetId
            : null;

    const result =
        await transaction.execute(
            `
                INSERT INTO payments (
                    payment_reference,
                    order_id,
                    program_registration_id,
                    method,
                    amount,
                    currency,
                    status,
                    is_test,
                    completed_at
                )
                VALUES (
                    ?,
                    ?,
                    ?,
                    ?,
                    ?,
                    ?,
                    'pending',
                    TRUE,
                    NULL
                )
            `,

            [
                reference,

                orderId,

                programRegistrationId,

                PAYMENT_RECORD_METHODS.SANDBOX,

                target.amount,

                target.currency,
            ],
        );

    if (
        result.affectedRows !== 1
    ) {
        throw paymentError(
            'The sandbox payment record could not be created.',

            'PAYMENTS_REPOSITORY_ERROR',

            500,
        );
    }

    /*
     * Retrieve by the unique reference instead
     * of relying on potentially unsafe numeric
     * conversion of BIGINT insertId.
     */

    const payment =
        await findLockedTargetPayment(
            transaction,

            target,

            {
                paymentReference:
                    reference,
            },
        );

    assertPaymentTargetConsistency(
        payment,

        target,
    );

    return payment;
}

/* =========================================================
   CREATE INTERNAL SANDBOX PAYMENT

   This is an internal development operation.

   It does not:
   - Initiate an external payment
   - Charge a customer
   - Mark the parent record paid
   - Provide persistent idempotency

   Public payment initiation must not bypass
   its persistent idempotency requirement by
   directly exposing this function.
========================================================= */

export async function createSandboxPayment(
    input = {},
) {
    assertSandboxPaymentsEnabled();

    if (
        input.idempotencyKey !== undefined
    ) {
        normalizePaymentIdempotencyKey(
            input.idempotencyKey,
        );

        assertPersistentPaymentIdempotencySupported();
    }

    if (
        input.method !== undefined
    ) {
        normalizePaymentRecordMethod(
            input.method,
        );
    }

    if (
        input.isTest !== undefined
        && input.isTest !== true
    ) {
        assertLivePaymentsSupported();
    }

    return withTransaction(
        async (transaction) => {
            const preparation =
                await prepareLockedPaymentCreation(
                    transaction,

                    input,
                );

            const payment =
                await insertLockedSandboxPayment(
                    transaction,

                    preparation.target,
                );

            return {
                payment,

                paymentCreated:
                    true,

                isTest:
                    true,

                providerInitiated:
                    false,

                providerVerified:
                    false,

                financiallySettled:
                    false,

                persistentIdempotencyVerified:
                    false,

                parentStatusChanged:
                    false,

                parentPaymentStatusChanged:
                    false,
            };
        },
    );
}

/* =========================================================
   CREATE CUSTOMER PAYMENT

   Public-facing persistence entry point.

   Final payment initiation remains blocked
   until the required integrations exist.
========================================================= */

export async function createCustomerPayment({
    customerId,

    idempotencyKey,

    ...input
} = {}) {
    assertPaymentsEnabled();

    requirePaymentCustomerId(
        customerId,
    );

    normalizePaymentIdempotencyKey(
        idempotencyKey,
    );

    const selection =
        normalizePaymentTargetSelection(
            input,
        );

    assertPaymentTargetEnabled(
        selection.targetType,
    );

    assertPersistentPaymentIdempotencySupported();

    /*
     * Unreachable with the current schema.
     * Future implementation must coordinate
     * persistence with the provider and the
     * owning lifecycle service.
     */

    assertLivePaymentsSupported();
}

/* =========================================================
   CUSTOMER PAYMENT LIST FILTERS
========================================================= */

export function normalizeCustomerPaymentFilters({
    customerId,

    page = 1,

    limit =
    PAYMENTS_REPOSITORY_LIMITS
        .DEFAULT_PAGE_SIZE,

    status = null,

    targetType = null,
} = {}) {
    const ownerId =
        requirePaymentCustomerId(
            customerId,
        );

    const pagination =
        normalizePaymentPagination({
            page,

            limit,
        });

    return {
        customerId:
            ownerId,

        ...pagination,

        status:
            status === null
                || status === ''
                || status === 'all'
                ? null
                : normalizePaymentRecordStatus(
                    status,
                ),

        targetType:
            targetType === null
                || targetType === ''
                || targetType === 'all'
                ? null
                : normalizePaymentTargetType(
                    targetType,
                ),
    };
}

/* =========================================================
   BUILD CUSTOMER PAYMENT FILTER CONDITIONS
========================================================= */

function buildCustomerPaymentFilters(
    filters,
) {
    const conditions = [
        PAYMENT_CUSTOMER_CONDITION,
    ];

    const params = [
        filters.customerId,

        filters.customerId,
    ];

    if (
        filters.status !== null
    ) {
        conditions.push(
            'p.status = ?',
        );

        params.push(
            filters.status,
        );
    }

    if (
        filters.targetType
        === PAYMENT_TARGET_TYPES.ORDER
    ) {
        conditions.push(
            'p.order_id IS NOT NULL',
        );
    }

    if (
        filters.targetType
        === PAYMENT_TARGET_TYPES
            .PROGRAM_REGISTRATION
    ) {
        conditions.push(
            'p.program_registration_id IS NOT NULL',
        );
    }

    return {
        where:
            conditions.join(' AND '),

        params,
    };
}

/* =========================================================
   PAGINATION RESPONSE
========================================================= */

function buildPaymentPagination(
    filters,

    total,
) {
    if (
        !Number.isSafeInteger(total)
        || total < 0
    ) {
        throw paymentError(
            'The stored payment count is invalid.',

            'PAYMENT_DATA_INCONSISTENT',

            500,
        );
    }

    const totalPages =
        Math.ceil(
            total / filters.limit,
        );

    return {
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
    };
}

/* =========================================================
   LIST CUSTOMER PAYMENTS

   Historical payment access does not require
   new payment initiation to be enabled.

   Public route availability remains controlled
   by the Payments service and router.
========================================================= */

export async function listCustomerPayments(
    input = {},
) {
    const filters =
        normalizeCustomerPaymentFilters(
            input,
        );

    const query =
        buildCustomerPaymentFilters(
            filters,
        );

    return withTransaction(
        async (transaction) => {
            const count =
                await transaction.queryOne(
                    `
                        SELECT
                            COUNT(*) AS total

                        FROM payments p

                        ${PAYMENT_OWNERSHIP_JOINS}

                        WHERE ${query.where}
                    `,

                    query.params,
                );

            const rows =
                await transaction.queryMany(
                    `
                        SELECT
                            ${PAYMENT_COLUMNS}

                        FROM payments p

                        ${PAYMENT_OWNERSHIP_JOINS}

                        WHERE ${query.where}

                        ORDER BY
                            p.created_at DESC,
                            p.id DESC

                        LIMIT ?
                        OFFSET ?
                    `,

                    [
                        ...query.params,

                        filters.limit,

                        filters.offset,
                    ],
                );

            const items =
                rows.map(
                    mapPaymentRecord,
                );

            return {
                items,

                payments:
                    items,

                pagination:
                    buildPaymentPagination(
                        filters,

                        Number(count?.total ?? 0),
                    ),

                filters: {
                    status:
                        filters.status,

                    targetType:
                        filters.targetType,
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
   LIST CUSTOMER TARGET PAYMENTS

   The parent ownership query and payment
   retrieval use the same transaction snapshot.
========================================================= */

export async function listCustomerTargetPayments({
    customerId,

    ...selection
} = {}) {
    const ownerId =
        requirePaymentCustomerId(
            customerId,
        );

    const normalized =
        normalizePaymentTargetSelection(
            selection,
        );

    const query =
        buildPaymentTargetQuery({
            customerId:
                ownerId,

            selection:
                normalized,
        });

    return withTransaction(
        async (transaction) => {
            const row =
                await transaction.queryOne(
                    query.sql,

                    query.params,
                );

            if (!row) {
                throw paymentError(
                    'The requested payment target was not found.',

                    PAYMENT_TARGET_DEFINITIONS[
                        normalized.targetType
                    ].notFoundCode,

                    404,
                );
            }

            const target =
                mapPaymentTarget(
                    row,

                    normalized.targetType,
                );

            const payments =
                await readTargetPaymentRecords(
                    transaction,

                    target,
                );

            return {
                target,

                items:
                    payments,

                payments,

                summary:
                    summarizeTargetPayments(
                        target,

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
   LIST CUSTOMER ORDER PAYMENTS
========================================================= */

export async function listCustomerOrderPayments({
    customerId,

    orderId = null,

    orderNumber = null,
} = {}) {
    return listCustomerTargetPayments({
        customerId,

        orderId,

        orderNumber,
    });
}

/* =========================================================
   LIST CUSTOMER PROGRAM REGISTRATION PAYMENTS
========================================================= */

export async function listCustomerProgramRegistrationPayments({
    customerId,

    programRegistrationId = null,

    registrationNumber = null,
} = {}) {
    return listCustomerTargetPayments({
        customerId,

        programRegistrationId,

        registrationNumber,
    });
}

/* =========================================================
   CUSTOMER PAYMENT DETAILS

   Payment and target information are read
   using a consistent transaction snapshot.
========================================================= */

export async function getCustomerPaymentDetails({
    customerId,

    paymentId = null,

    paymentReference = null,
} = {}) {
    const ownerId =
        requirePaymentCustomerId(
            customerId,
        );

    const selector =
        buildPaymentSelector({
            paymentId,

            paymentReference,
        });

    return withTransaction(
        async (transaction) => {
            const row =
                await transaction.queryOne(
                    `
                        SELECT
                            ${PAYMENT_COLUMNS}

                        FROM payments p

                        ${PAYMENT_OWNERSHIP_JOINS}

                        WHERE ${selector.condition}
                            AND ${PAYMENT_CUSTOMER_CONDITION}

                        LIMIT 1
                    `,

                    [
                        selector.value,

                        ownerId,

                        ownerId,
                    ],
                );

            if (!row) {
                throw paymentError(
                    'The requested payment was not found.',

                    'PAYMENT_NOT_FOUND',

                    404,
                );
            }

            const payment =
                mapPaymentRecord(
                    row,
                );

            const query =
                buildPaymentTargetQuery({
                    customerId:
                        ownerId,

                    selection: {
                        targetType:
                            payment.targetType,

                        targetId:
                            payment.targetId,
                    },
                });

            const targetRow =
                await transaction.queryOne(
                    query.sql,

                    query.params,
                );

            if (!targetRow) {
                throw paymentError(
                    'The requested payment was not found.',

                    'PAYMENT_NOT_FOUND',

                    404,
                );
            }

            const target =
                mapPaymentTarget(
                    targetRow,

                    payment.targetType,
                );

            const amountMatches =
                payment.amountMinorUnits
                === target.amountMinorUnits;

            const currencyMatches =
                payment.currency
                === target.currency;

            return {
                payment,

                target,

                consistency: {
                    ownershipVerified:
                        true,

                    amountMatches,

                    currencyMatches,

                    consistent:
                        amountMatches
                        && currencyMatches,
                },

                providerVerified:
                    false,

                financiallySettled:
                    false,

                canRetry:
                    false,

                canCancel:
                    false,

                canRefund:
                    false,
            };
        },

        {
            isolationLevel:
                'REPEATABLE READ',
        },
    );
}

/* =========================================================
   CUSTOMER PAYMENT STATUS

   This returns stored database status only.

   It does not query a payment provider.
========================================================= */

export async function getCustomerPaymentStatus(
    input,
) {
    const result =
        await getCustomerPaymentDetails(
            input,
        );

    const {
        payment,

        target,
    } = result;

    return {
        id:
            payment.id,

        paymentId:
            payment.id,

        paymentReference:
            payment.paymentReference,

        orderId:
            payment.orderId,

        programRegistrationId:
            payment.programRegistrationId,

        status:
            payment.status,

        recordStatus:
            payment.recordStatus,

        parentPaymentStatus:
            target.paymentStatus,

        parentStatus:
            target.status,

        amount:
            payment.amount,

        currency:
            payment.currency,

        isTest:
            payment.isTest,

        simulationCompleted:
            payment.simulationCompleted,

        providerVerified:
            false,

        financiallySettled:
            false,

        liveStatusAvailable:
            false,

        completedAt:
            payment.completedAt,

        updatedAt:
            payment.updatedAt,

        canRetry:
            false,

        canCancel:
            false,

        canRefund:
            false,
    };
}

/* =========================================================
   PAYMENT STATUS TRANSITION CHECK
========================================================= */

export function canTransitionPaymentStatus(
    currentStatus,

    nextStatus,
) {
    const current =
        normalizePaymentRecordStatus(
            currentStatus,
        );

    const next =
        normalizePaymentRecordStatus(
            nextStatus,
        );

    return PAYMENT_STATUS_TRANSITIONS[
        current
    ].includes(next);
}

/* =========================================================
   REQUIRE PAYMENT STATUS TRANSITION
========================================================= */

export function assertPaymentStatusTransition(
    currentStatus,

    nextStatus,
) {
    if (
        !canTransitionPaymentStatus(
            currentStatus,

            nextStatus,
        )
    ) {
        throw paymentError(
            'The requested payment status transition is not permitted.',

            'INVALID_PAYMENT_STATUS_TRANSITION',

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
   SANDBOX STATUS TRANSITION CHECK
========================================================= */

export function assertSandboxPaymentStatusTransition(
    currentStatus,

    nextStatus,
) {
    const current =
        normalizePaymentRecordStatus(
            currentStatus,
        );

    const next =
        normalizePaymentRecordStatus(
            nextStatus,
        );

    if (
        !SANDBOX_PAYMENT_TRANSITIONS[
            current
        ].includes(next)
    ) {
        throw paymentError(
            'The requested sandbox payment transition is not permitted.',

            'INVALID_PAYMENT_STATUS_TRANSITION',

            409,
        );
    }

    return true;
}

/* =========================================================
   REQUIRE SANDBOX PAYMENT RECORD
========================================================= */

function assertSandboxPaymentRecord(
    payment,
) {
    if (
        payment.isTest !== true

        || payment.method
        !== PAYMENT_RECORD_METHODS.SANDBOX
    ) {
        throw paymentError(
            'The payment is not a supported sandbox record.',

            'PAYMENT_STATE_CONFLICT',

            409,
        );
    }

    return true;
}

/* =========================================================
   UPDATE LOCKED SANDBOX PAYMENT STATUS

   Private mutation helper.

   Parent order and registration statuses are
   deliberately not updated.
========================================================= */

async function updateLockedSandboxPaymentStatus(
    transaction,

    {
        payment,

        target,

        expectedStatus,

        nextStatus,
    },
) {
    assertSandboxPaymentsEnabled();

    assertSandboxPaymentRecord(
        payment,
    );

    assertPaymentTargetConsistency(
        payment,

        target,
    );

    const expected =
        normalizePaymentRecordStatus(
            expectedStatus,
        );

    const next =
        normalizePaymentRecordStatus(
            nextStatus,
        );

    if (
        payment.status !== expected
    ) {
        throw paymentError(
            'The payment status has changed.',

            'PAYMENT_STATE_CONFLICT',

            409,
        );
    }

    assertSandboxPaymentStatusTransition(
        expected,

        next,
    );

    const targetSelector =
        getPaymentTargetForeignKey(
            target,
        );

    const result =
        await transaction.execute(
            `
                UPDATE payments

                SET
                    status = ?,

                    completed_at =
                        CASE
                            WHEN ? = 'completed'
                            THEN CURRENT_TIMESTAMP
                            ELSE NULL
                        END

                WHERE id = ?
                    AND ${targetSelector.column} = ?
                    AND status = ?
                    AND is_test = TRUE
                    AND method = 'sandbox'
            `,

            [
                next,

                next,

                payment.id,

                targetSelector.value,

                expected,
            ],
        );

    if (
        result.affectedRows !== 1
    ) {
        throw paymentError(
            'The sandbox payment status could not be updated.',

            'PAYMENT_STATE_CONFLICT',

            409,
        );
    }

    return findLockedTargetPayment(
        transaction,

        target,

        {
            paymentId:
                payment.id,
        },
    );
}

/* =========================================================
   SIMULATE SANDBOX PAYMENT OUTCOME

   Internal development operation only.

   A simulated completed payment is not
   evidence of real financial settlement.
========================================================= */

export async function simulateSandboxPaymentOutcome({
    customerId,

    paymentId = null,

    paymentReference = null,

    outcome,
} = {}) {
    assertPaymentSimulationEnabled();

    if (
        ![
            'completed',

            'failed',

            'cancelled',
        ].includes(outcome)
    ) {
        throw paymentError(
            'The sandbox simulation outcome is invalid.',

            'INVALID_PAYMENT_STATUS',
        );
    }

    return withTransaction(
        async (transaction) => {
            const locked =
                await lockCustomerPayment(
                    transaction,

                    {
                        customerId,

                        paymentId,

                        paymentReference,
                    },
                );

            assertSandboxPaymentRecord(
                locked.payment,
            );

            if (
                outcome === 'completed'
            ) {
                assertPaymentTargetPayable(
                    locked.target,
                );

                const payments =
                    await lockTargetPaymentRecords(
                        transaction,

                        locked.target,
                    );

                const conflictingPayment =
                    payments.some(
                        (payment) =>
                            payment.id
                            !== locked.payment.id

                            && [
                                'pending',

                                'completed',

                                'refunded',
                            ].includes(
                                payment.status,
                            ),
                    );

                if (
                    conflictingPayment
                ) {
                    throw paymentError(
                        'Conflicting payment records require reconciliation.',

                        'PAYMENT_STATE_CONFLICT',

                        409,
                    );
                }
            }

            const payment =
                await updateLockedSandboxPaymentStatus(
                    transaction,

                    {
                        payment:
                            locked.payment,

                        target:
                            locked.target,

                        expectedStatus:
                            'pending',

                        nextStatus:
                            outcome,
                    },
                );

            return {
                payment,

                simulationApplied:
                    true,

                isTest:
                    true,

                providerVerified:
                    false,

                financiallySettled:
                    false,

                parentStatusChanged:
                    false,

                parentPaymentStatusChanged:
                    false,

                inventoryChanged:
                    false,
            };
        },
    );
}

/* =========================================================
   PAYMENT CANCELLATION ELIGIBILITY
========================================================= */

export function evaluatePaymentCancellation(
    payment,

    target,
) {
    const blockers = [];

    if (
        payment.status !== 'pending'
    ) {
        blockers.push(
            'PAYMENT_NOT_PENDING',
        );
    }

    if (
        payment.isSandbox !== true
    ) {
        blockers.push(
            'SANDBOX_PAYMENT_REQUIRED',
        );
    }

    if (
        payment.targetType
        !== target.targetType

        || payment.targetId
        !== target.targetId
    ) {
        blockers.push(
            'PAYMENT_TARGET_MISMATCH',
        );
    }

    if (
        paymentsConfig.sandboxEnabled !== true

        || process.env.NODE_ENV === 'production'
    ) {
        blockers.push(
            'SANDBOX_DISABLED',
        );
    }

    if (
        ![
            'unpaid',

            'failed',
        ].includes(
            target.paymentStatus,
        )
    ) {
        blockers.push(
            'PARENT_PAYMENT_RECONCILIATION_REQUIRED',
        );
    }

    return {
        paymentId:
            payment.id,

        paymentStatus:
            payment.status,

        targetType:
            target.targetType,

        targetId:
            target.targetId,

        sandboxCancellationEligible:
            blockers.length === 0,

        canCancel:
            false,

        requiresProviderCancellation:
            payment.isTest !== true,

        cancellationReasonPersisted:
            false,

        blockers,
    };
}

/* =========================================================
   PREPARE LOCKED PAYMENT CANCELLATION
========================================================= */

export async function prepareLockedPaymentCancellation(
    transaction,

    input,
) {
    const locked =
        await lockCustomerPayment(
            transaction,

            input,
        );

    const cancellation =
        evaluatePaymentCancellation(
            locked.payment,

            locked.target,
        );

    return {
        ...locked,

        cancellation,

        cancellationApplied:
            false,

        providerCancellationVerified:
            false,

        parentStatusChanged:
            false,
    };
}

/* =========================================================
   GET CUSTOMER PAYMENT CANCELLATION ELIGIBILITY
========================================================= */

export async function getCustomerPaymentCancellationEligibility(
    input,
) {
    const result =
        await getCustomerPaymentDetails(
            input,
        );

    return evaluatePaymentCancellation(
        result.payment,

        result.target,
    );
}

/* =========================================================
   CANCEL INTERNAL SANDBOX PAYMENT

   Cancels the test payment record only.

   Does not cancel the associated order or
   program registration.
========================================================= */

export async function cancelSandboxPayment(
    input,
) {
    assertSandboxPaymentsEnabled();

    return withTransaction(
        async (transaction) => {
            const preparation =
                await prepareLockedPaymentCancellation(
                    transaction,

                    input,
                );

            if (
                !preparation.cancellation
                    .sandboxCancellationEligible
            ) {
                throw paymentError(
                    'The sandbox payment cannot be cancelled.',

                    'PAYMENT_STATE_CONFLICT',

                    409,

                    {
                        blockers:
                            preparation.cancellation
                                .blockers,
                    },
                );
            }

            const payment =
                await updateLockedSandboxPaymentStatus(
                    transaction,

                    {
                        payment:
                            preparation.payment,

                        target:
                            preparation.target,

                        expectedStatus:
                            'pending',

                        nextStatus:
                            'cancelled',
                    },
                );

            return {
                payment,

                paymentCancelled:
                    true,

                isTest:
                    true,

                providerCancellationVerified:
                    false,

                parentCancelled:
                    false,

                inventoryReleased:
                    false,
            };
        },
    );
}

/* =========================================================
   CANCEL CUSTOMER PAYMENT

   Public-facing cancellation remains guarded.

   Do not use the internal sandbox operation
   as a substitute for real provider cancellation.
========================================================= */

export async function cancelCustomerPayment({
    customerId,

    idempotencyKey,

    ...selection
} = {}) {
    requirePaymentCustomerId(
        customerId,
    );

    normalizePaymentIdempotencyKey(
        idempotencyKey,
    );

    await requireCustomerPayment({
        customerId,

        ...selection,
    });

    assertPersistentPaymentIdempotencySupported();
}

/* =========================================================
   PAYMENT RETRY ELIGIBILITY

   Retrying creates a new payment attempt.

   Existing failed or cancelled records are
   not reset to pending.
========================================================= */

export function evaluatePaymentRetry(
    payment,

    target,

    payments = [],
) {
    const blockers = [];

    if (
        ![
            'failed',

            'cancelled',
        ].includes(
            payment.status,
        )
    ) {
        blockers.push(
            'PAYMENT_STATUS_NOT_RETRYABLE',
        );
    }

    if (
        payment.isSandbox !== true
    ) {
        blockers.push(
            'SANDBOX_PAYMENT_REQUIRED',
        );
    }

    const targetEligibility =
        evaluatePaymentTargetEligibility(
            target,
        );

    blockers.push(
        ...targetEligibility.blockers,
    );

    const summary =
        summarizeTargetPayments(
            target,

            payments,
        );

    if (
        summary.hasPendingPayment
    ) {
        blockers.push(
            'PENDING_PAYMENT_EXISTS',
        );
    }

    if (
        summary.hasCompletedPayment
    ) {
        blockers.push(
            'COMPLETED_PAYMENT_EXISTS',
        );
    }

    if (
        summary.hasRefundedPayment
    ) {
        blockers.push(
            'REFUNDED_PAYMENT_REQUIRES_RECONCILIATION',
        );
    }

    if (
        summary.amountMismatch

        || summary.currencyMismatch

        || summary.ownershipMismatch

        || summary.unsupportedMethodFound
    ) {
        blockers.push(
            'PAYMENT_DATA_INCONSISTENT',
        );
    }

    if (
        target.paymentStatus === 'pending'
    ) {
        blockers.push(
            'PARENT_PAYMENT_RECONCILIATION_REQUIRED',
        );
    }

    return {
        paymentId:
            payment.id,

        sandboxRetryEligible:
            blockers.length === 0,

        canRetry:
            false,

        createsNewPaymentRecord:
            true,

        retryRelationshipPersisted:
            false,

        persistentIdempotencyVerified:
            false,

        blockers,
    };
}

/* =========================================================
   PREPARE LOCKED PAYMENT RETRY
========================================================= */

export async function prepareLockedPaymentRetry(
    transaction,

    input,
) {
    const locked =
        await lockCustomerPayment(
            transaction,

            input,
        );

    const payments =
        await lockTargetPaymentRecords(
            transaction,

            locked.target,
        );

    const retry =
        evaluatePaymentRetry(
            locked.payment,

            locked.target,

            payments,
        );

    return {
        ...locked,

        payments,

        retry,

        retryApplied:
            false,
    };
}

/* =========================================================
   RETRY INTERNAL SANDBOX PAYMENT
========================================================= */

export async function retrySandboxPayment(
    input,
) {
    assertSandboxPaymentsEnabled();

    if (
        input.idempotencyKey !== undefined
    ) {
        normalizePaymentIdempotencyKey(
            input.idempotencyKey,
        );

        assertPersistentPaymentIdempotencySupported();
    }

    return withTransaction(
        async (transaction) => {
            const preparation =
                await prepareLockedPaymentRetry(
                    transaction,

                    input,
                );

            assertPaymentTargetEnabled(
                preparation.target.targetType,
            );

            if (
                !preparation.retry
                    .sandboxRetryEligible
            ) {
                throw paymentError(
                    'The sandbox payment cannot be retried.',

                    'PAYMENT_STATE_CONFLICT',

                    409,

                    {
                        blockers:
                            preparation.retry
                                .blockers,
                    },
                );
            }

            assertAuthoritativePaymentAmount(
                preparation.target,

                {
                    expectedAmount:
                        input.expectedAmount,

                    expectedCurrency:
                        input.expectedCurrency,
                },
            );

            const payment =
                await insertLockedSandboxPayment(
                    transaction,

                    preparation.target,
                );

            return {
                payment,

                previousPaymentId:
                    preparation.payment.id,

                paymentCreated:
                    true,

                retryApplied:
                    true,

                retryRelationshipPersisted:
                    false,

                persistentIdempotencyVerified:
                    false,

                providerInitiated:
                    false,

                financiallySettled:
                    false,
            };
        },
    );
}

/* =========================================================
   RETRY CUSTOMER PAYMENT

   Public retry remains blocked until durable
   request idempotency is implemented.
========================================================= */

export async function retryCustomerPayment({
    customerId,

    idempotencyKey,

    ...selection
} = {}) {
    assertPaymentsEnabled();

    requirePaymentCustomerId(
        customerId,
    );

    normalizePaymentIdempotencyKey(
        idempotencyKey,
    );

    await requireCustomerPayment({
        customerId,

        ...selection,
    });

    assertPersistentPaymentIdempotencySupported();
}

/* =========================================================
   PAYMENT RECONCILIATION ASSESSMENT

   This compares existing stored records.

   It does not establish that money was received.
========================================================= */

export function evaluatePaymentReconciliation(
    target,

    payments = [],
) {
    const summary =
        summarizeTargetPayments(
            target,

            payments,
        );

    const inconsistencies = [];

    if (
        summary.ownershipMismatch
    ) {
        inconsistencies.push(
            'PAYMENT_OWNERSHIP_MISMATCH',
        );
    }

    if (
        summary.currencyMismatch
    ) {
        inconsistencies.push(
            'PAYMENT_CURRENCY_MISMATCH',
        );
    }

    if (
        summary.amountMismatch
    ) {
        inconsistencies.push(
            'PAYMENT_AMOUNT_MISMATCH',
        );
    }

    if (
        summary.duplicatePendingPayments
    ) {
        inconsistencies.push(
            'MULTIPLE_PENDING_PAYMENTS',
        );
    }

    if (
        summary.duplicateCompletedPayments
    ) {
        inconsistencies.push(
            'MULTIPLE_COMPLETED_PAYMENTS',
        );
    }

    if (
        summary.unsupportedMethodFound
    ) {
        inconsistencies.push(
            'UNSUPPORTED_PAYMENT_METHOD',
        );
    }

    if (
        target.paymentStatus === 'paid'
    ) {
        inconsistencies.push(
            'PARENT_PAID_WITHOUT_VERIFIED_LIVE_SETTLEMENT',
        );
    }

    if (
        target.paymentStatus === 'pending'
        && !summary.hasPendingPayment
    ) {
        inconsistencies.push(
            'PARENT_PENDING_WITHOUT_PENDING_PAYMENT',
        );
    }

    const blockers = [
        'LIVE_PAYMENT_SCHEMA_REQUIRED',

        'PROVIDER_SETTLEMENT_VERIFICATION_REQUIRED',

        'PAYMENT_EVENT_PERSISTENCE_REQUIRED',
    ];

    if (
        target.targetType
        === PAYMENT_TARGET_TYPES.ORDER
    ) {
        blockers.push(
            'ORDER_SETTLEMENT_INTEGRATION_REQUIRED',

            'INVENTORY_SETTLEMENT_INTEGRATION_REQUIRED',
        );
    } else {
        blockers.push(
            'PROGRAM_SETTLEMENT_INTEGRATION_REQUIRED',
        );
    }

    return {
        targetType:
            target.targetType,

        targetId:
            target.targetId,

        parentStatus:
            target.status,

        parentPaymentStatus:
            target.paymentStatus,

        summary,

        inconsistencies,

        consistentStoredRecords:
            inconsistencies.length === 0,

        requiresManualReview:
            inconsistencies.length > 0,

        providerSettlementVerified:
            false,

        financiallySettled:
            false,

        canApplySettlement:
            false,

        canUpdateParentPaymentStatus:
            false,

        canConfirmOrder:
            false,

        canConfirmProgramRegistration:
            false,

        blockers,
    };
}

/* =========================================================
   GET CUSTOMER PAYMENT RECONCILIATION

   Customer-scoped, read-only assessment.
========================================================= */

export async function getCustomerPaymentReconciliation(
    input,
) {
    const result =
        await listCustomerTargetPayments(
            input,
        );

    return evaluatePaymentReconciliation(
        result.target,

        result.payments,
    );
}

/* =========================================================
   PREPARE LOCKED PAYMENT RECONCILIATION

   No provider calls or parent status mutations.
========================================================= */

export async function prepareLockedPaymentReconciliation(
    transaction,

    input,
) {
    const target =
        await lockCustomerPaymentTarget(
            transaction,

            input,
        );

    const payments =
        await lockTargetPaymentRecords(
            transaction,

            target,
        );

    const reconciliation =
        evaluatePaymentReconciliation(
            target,

            payments,
        );

    return {
        target,

        payments,

        reconciliation,

        targetLocked:
            true,

        paymentRowsLocked:
            true,

        settlementApplied:
            false,

        parentStatusChanged:
            false,
    };
}

/* =========================================================
   APPLY VERIFIED PAYMENT SETTLEMENT

   Deliberately unavailable.

   A caller-provided boolean, receipt number or
   status is insufficient evidence of settlement.
========================================================= */

export async function applyVerifiedPaymentSettlement() {
    throw paymentError(
        'Verified live payment settlement is not implemented.',

        'PAYMENT_INTEGRATION_INCOMPLETE',

        503,

        {
            blockers: [
                'LIVE_PAYMENT_SCHEMA_REQUIRED',

                'PROVIDER_VERIFICATION_REQUIRED',

                'PAYMENT_EVENT_PERSISTENCE_REQUIRED',

                'PARENT_LIFECYCLE_INTEGRATION_REQUIRED',
            ],
        },
    );
}

/* =========================================================
   PAYMENT EXPIRY ASSESSMENT

   The payments table has no expires_at column.

   The configured expiry is an advisory age
   threshold calculated from created_at.

   Exceeding the threshold does not prove that
   a provider payment has expired.
========================================================= */

export function evaluatePaymentExpiry(
    payment,

    {
        now = new Date(),
    } = {},
) {
    const currentTime =
        now instanceof Date
            ? now
            : new Date(now);

    const createdAt =
        payment.createdAt
            ? new Date(
                payment.createdAt,
            )
            : null;

    if (
        Number.isNaN(
            currentTime.getTime(),
        )

        || !createdAt

        || Number.isNaN(
            createdAt.getTime(),
        )
    ) {
        throw paymentError(
            'The payment expiry assessment cannot be completed.',

            'PAYMENT_DATA_INCONSISTENT',

            500,
        );
    }

    const expiryMinutes =
        paymentsConfig.expiryMinutes;

    if (
        !Number.isSafeInteger(
            expiryMinutes,
        )

        || expiryMinutes < 1
    ) {
        throw paymentError(
            'The payment expiry configuration is invalid.',

            'PAYMENTS_REPOSITORY_ERROR',

            500,
        );
    }

    const advisoryExpiry =
        new Date(
            createdAt.getTime()
            + expiryMinutes * 60000,
        );

    const pending =
        payment.status === 'pending';

    const ageThresholdExceeded =
        pending

        && currentTime.getTime()
        >= advisoryExpiry.getTime();

    return {
        paymentId:
            payment.id,

        pending,

        advisoryExpiresAt:
            advisoryExpiry.toISOString(),

        ageThresholdExceeded,

        expiryPersisted:
            false,

        providerExpiryVerified:
            false,

        canAutomaticallyExpire:
            false,

        requiresReconciliation:
            ageThresholdExceeded,

        assessedAt:
            currentTime.toISOString(),
    };
}

/* =========================================================
   PAYMENT REFUND ASSESSMENT
========================================================= */

export function evaluatePaymentRefund(
    payment,

    target,
) {
    const blockers = [];

    if (
        payment.status !== 'completed'
    ) {
        blockers.push(
            'PAYMENT_NOT_COMPLETED',
        );
    }

    if (
        payment.isTest === true
    ) {
        blockers.push(
            'SANDBOX_PAYMENT_NOT_FINANCIALLY_SETTLED',
        );
    }

    if (
        payment.targetId
        !== target.targetId

        || payment.targetType
        !== target.targetType
    ) {
        blockers.push(
            'PAYMENT_TARGET_MISMATCH',
        );
    }

    blockers.push(
        'PROVIDER_SETTLEMENT_VERIFICATION_REQUIRED',

        'REFUND_PERSISTENCE_REQUIRED',

        'REFUND_PROVIDER_INTEGRATION_REQUIRED',

        'PARENT_REFUND_LIFECYCLE_REQUIRED',
    );

    return {
        paymentId:
            payment.id,

        targetId:
            target.targetId,

        paymentStatus:
            payment.status,

        refundableAmount:
            null,

        verifiedRefundableMinorUnits:
            '0',

        canRefund:
            false,

        blockers,
    };
}

/* =========================================================
   PREPARE LOCKED PAYMENT REFUND
========================================================= */

export async function prepareLockedPaymentRefund(
    transaction,

    input,
) {
    const locked =
        await lockCustomerPayment(
            transaction,

            input,
        );

    return {
        ...locked,

        refund:
            evaluatePaymentRefund(
                locked.payment,

                locked.target,
            ),

        refundApplied:
            false,

        providerRefundInitiated:
            false,

        parentStatusChanged:
            false,
    };
}

/* =========================================================
   APPLY PAYMENT REFUND

   Current schema cannot persist real refund
   transactions or provider confirmations.
========================================================= */

export async function refundCustomerPayment({
    customerId,

    ...selection
} = {}) {
    requirePaymentCustomerId(
        customerId,
    );

    await requireCustomerPayment({
        customerId,

        ...selection,
    });

    throw paymentError(
        'Payment refunds are currently unavailable.',

        'PAYMENT_INTEGRATION_INCOMPLETE',

        503,

        {
            blockers: [
                'REFUND_PERSISTENCE_REQUIRED',

                'PROVIDER_REFUND_INTEGRATION_REQUIRED',

                'PARENT_REFUND_LIFECYCLE_REQUIRED',
            ],
        },
    );
}

/* =========================================================
   REPOSITORY CONFIGURATION

   Internal configuration summary.

   Does not expose payment credentials or
   imply that provider integrations are ready.
========================================================= */

export function getPaymentsRepositoryConfiguration() {
    const sandboxEnabled =
        paymentsConfig.sandboxEnabled === true

        && process.env.NODE_ENV !== 'production';

    return {
        enabled:
            paymentsConfig.enabled === true,

        sandboxEnabled,

        simulationEnabled:
            sandboxEnabled

            && paymentsConfig.simulationEnabled
            === true,

        mpesaEnabled:
            false,

        cardEnabled:
            false,

        cashOnDeliveryEnabled:
            false,

        configuredMethods:
            Array.isArray(
                paymentsConfig.methods,
            )
                ? [
                    ...paymentsConfig.methods,
                ]
                : [],

        supportedDatabaseMethods: [
            PAYMENT_RECORD_METHODS.SANDBOX,
        ],

        supportedDatabaseStatuses: [
            ...PAYMENT_RECORD_STATUSES,
        ],

        referencePrefix:
            paymentsConfig.referencePrefix,

        expiryMinutes:
            paymentsConfig.expiryMinutes,

        orderPaymentsSupported:
            true,

        programRegistrationPaymentsSupported:
            true,

        historicalPaymentRetrievalSupported:
            true,

        sandboxPersistenceSupported:
            sandboxEnabled,

        livePaymentInitiationReady:
            false,

        publicPaymentInitiationReady:
            false,

        persistentIdempotencySupported:
            false,

        providerVerificationSupported:
            false,

        automaticSettlementSupported:
            false,

        automaticRefundsSupported:
            false,

        guestPaymentAccessSupported:
            false,

        capabilities:
            PAYMENT_INTEGRATION_CAPABILITIES,
    };
}

/* =========================================================
   DEFAULT REPOSITORY EXPORT
========================================================= */

const paymentsRepository =
    Object.freeze({
        /*
         * Constants.
         */

        PAYMENTS_REPOSITORY_LIMITS,

        PAYMENT_TARGET_TYPES,

        PAYMENT_RECORD_METHODS,

        PAYMENT_RECORD_STATUSES,

        PARENT_PAYMENT_STATUSES,

        PAYMENT_STATUS_TRANSITIONS,

        SANDBOX_PAYMENT_TRANSITIONS,

        PAYMENT_INTEGRATION_CAPABILITIES,

        PAYMENTS_REPOSITORY_ERROR_CODES,

        PaymentsRepositoryError,

        /*
         * Normalization.
         */

        normalizePaymentIdentifier,

        requirePaymentCustomerId,

        normalizePaymentReference,

        normalizePaymentParentReference,

        normalizePaymentSelection,

        normalizePaymentTargetType,

        normalizePaymentTargetSelection,

        paymentMoneyToMinorUnits,

        paymentMinorUnitsToMoney,

        normalizePaymentCurrency,

        normalizePaymentRecordStatus,

        normalizeParentPaymentStatus,

        normalizePaymentRecordMethod,

        normalizePaymentIdempotencyKey,

        normalizePaymentPagination,

        normalizeCustomerPaymentFilters,

        /*
         * Feature and integration guards.
         */

        assertPaymentsEnabled,

        assertSandboxPaymentsEnabled,

        assertPaymentSimulationEnabled,

        assertLivePaymentsSupported,

        assertPersistentPaymentIdempotencySupported,

        assertGuestPaymentAccessSupported,

        assertPaymentTargetEnabled,

        /*
         * Reference generation and mapping.
         */

        generatePaymentReference,

        mapPaymentRecord,

        /*
         * Customer payment retrieval.
         */

        findCustomerPayment,

        requireCustomerPayment,

        findCustomerPaymentByReference,

        findCustomerPaymentById,

        getCustomerPaymentDetails,

        getCustomerPaymentStatus,

        listCustomerPayments,

        /*
         * Payment targets.
         */

        findCustomerPaymentTarget,

        requireCustomerPaymentTarget,

        lockCustomerPaymentTarget,

        lockTargetPaymentRecords,

        lockCustomerPayment,

        listCustomerTargetPayments,

        listCustomerOrderPayments,

        listCustomerProgramRegistrationPayments,

        /*
         * Payment verification.
         */

        assertPaymentTargetConsistency,

        assertAuthoritativePaymentAmount,

        evaluatePaymentTargetEligibility,

        assertPaymentTargetPayable,

        summarizeTargetPayments,

        assertNoConflictingPaymentAttempts,

        /*
         * Payment creation.
         */

        getPaymentCreationBlockers,

        prepareLockedPaymentCreation,

        prepareCustomerPaymentCreation,

        createSandboxPayment,

        createCustomerPayment,

        /*
         * Payment status transitions.
         */

        canTransitionPaymentStatus,

        assertPaymentStatusTransition,

        assertSandboxPaymentStatusTransition,

        simulateSandboxPaymentOutcome,

        /*
         * Payment cancellation.
         */

        evaluatePaymentCancellation,

        prepareLockedPaymentCancellation,

        getCustomerPaymentCancellationEligibility,

        cancelSandboxPayment,

        cancelCustomerPayment,

        /*
         * Payment retry.
         */

        evaluatePaymentRetry,

        prepareLockedPaymentRetry,

        retrySandboxPayment,

        retryCustomerPayment,

        /*
         * Payment reconciliation.
         */

        evaluatePaymentReconciliation,

        getCustomerPaymentReconciliation,

        prepareLockedPaymentReconciliation,

        applyVerifiedPaymentSettlement,

        /*
         * Payment expiry.
         */

        evaluatePaymentExpiry,

        /*
         * Payment refunds.
         */

        evaluatePaymentRefund,

        prepareLockedPaymentRefund,

        refundCustomerPayment,

        /*
         * Configuration.
         */

        getPaymentsRepositoryConfiguration,
    });

export default paymentsRepository;
