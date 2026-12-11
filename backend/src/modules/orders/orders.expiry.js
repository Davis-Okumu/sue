/* =========================================================
   SUE - Expired Order Processing

   SUE_EXPIRED_ORDER_TRANSACTIONAL_PROCESSING_V1

   Provides:
   - Expired inventory candidate discovery.
   - Bounded processing contracts.
   - Cancellation and ownership validation.
   - Parent cancellation dependency inspection.
   - Fail-closed expiry processing.

   Automatic mutation remains unavailable until the
   complete parent cancellation transaction is implemented.
========================================================= */

import {
    listExpiredInventoryOrders,
} from '../inventory/inventory.repository.js';


// ==================================================
// DEFAULTS
// ==================================================

export const EXPIRED_ORDER_PROCESSING_DEFAULTS =
    Object.freeze({
        DEFAULT_BATCH_SIZE: 100,

        MAX_BATCH_SIZE: 500,

        MIN_BATCH_SIZE: 1,

        MAX_UNSIGNED_BIGINT:
            '18446744073709551615',
    });


const DEFAULTS =
    EXPIRED_ORDER_PROCESSING_DEFAULTS;


// ==================================================
// ERROR CODES
// ==================================================

export const EXPIRED_ORDER_PROCESSING_ERROR_CODES =
    Object.freeze({
        INVALID_INPUT:
            'ORDER_EXPIRY_INVALID_INPUT',

        INVALID_CONTEXT:
            'ORDER_EXPIRY_INVALID_CONTEXT',

        INVALID_RESULT:
            'ORDER_EXPIRY_INVALID_RESULT',

        INTEGRATION_INCOMPLETE:
            'ORDER_EXPIRY_INTEGRATION_INCOMPLETE',

        CANCELLED:
            'ORDER_EXPIRY_CANCELLED',

        PROCESSING_FAILED:
            'ORDER_EXPIRY_PROCESSING_FAILED',
    });


const ERRORS =
    EXPIRED_ORDER_PROCESSING_ERROR_CODES;


// ==================================================
// ERROR CLASS
// ==================================================

export class ExpiredOrderProcessingError extends Error {
    constructor(
        code,
        message,
        {
            statusCode = 500,
            blockers = [],
            cause = null,
        } = {},
    ) {
        super(
            message,
            cause ? { cause } : undefined,
        );

        this.name =
            'ExpiredOrderProcessingError';

        this.code = code;

        this.statusCode = statusCode;

        this.status = statusCode;

        this.blockers =
            Object.freeze([...blockers]);
    }
}


function fail(
    code,
    message,
    options = {},
) {
    throw new ExpiredOrderProcessingError(
        code,
        message,
        options,
    );
}


// ==================================================
// INPUT VALIDATION
// ==================================================

function normalizeOrderId(value) {
    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'Unsafe order identifier.',
            { statusCode: 400 },
        );
    }

    if (
        !['string', 'number', 'bigint']
            .includes(typeof value)
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'An order identifier is required.',
            { statusCode: 400 },
        );
    }

    const normalized = String(value);

    if (
        !/^[1-9]\d{0,19}$/.test(normalized)
        || BigInt(normalized) >
            BigInt(DEFAULTS.MAX_UNSIGNED_BIGINT)
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid order identifier.',
            { statusCode: 400 },
        );
    }

    return normalized;
}


function normalizeLimit(
    value = DEFAULTS.DEFAULT_BATCH_SIZE,
) {
    if (
        !Number.isSafeInteger(value)
        || value < DEFAULTS.MIN_BATCH_SIZE
        || value > DEFAULTS.MAX_BATCH_SIZE
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid expired order batch limit.',
            { statusCode: 400 },
        );
    }

    return value;
}


// ==================================================
// WORKER CONTEXT
// ==================================================

function normalizeContext({
    signal = null,

    assertLockOwnership,

    throwIfCancelled,
} = {}) {
    if (
        typeof assertLockOwnership !== 'function'
        || typeof throwIfCancelled !== 'function'
    ) {
        fail(
            ERRORS.INVALID_CONTEXT,
            'Worker ownership and cancellation callbacks are required.',
        );
    }

    if (
        signal !== null
        && (
            typeof signal !== 'object'
            || typeof signal.aborted !== 'boolean'
        )
    ) {
        fail(
            ERRORS.INVALID_CONTEXT,
            'Invalid worker cancellation signal.',
        );
    }

    return {
        signal,

        assertLockOwnership,

        throwIfCancelled,
    };
}


async function assertWorkerActive(context) {
    await context.throwIfCancelled();

    if (context.signal?.aborted) {
        fail(
            ERRORS.CANCELLED,
            'Expired order processing was cancelled.',
            { statusCode: 503 },
        );
    }

    await context.assertLockOwnership();

    await context.throwIfCancelled();

    if (context.signal?.aborted) {
        fail(
            ERRORS.CANCELLED,
            'Expired order processing was cancelled.',
            { statusCode: 503 },
        );
    }
}


// ==================================================
// PARENT CANCELLATION READINESS
//
// An injected function does not establish that the
// complete parent transaction is implemented.
// ==================================================

export function getExpiredOrderProcessingReadiness(
    parentCancellation = null,
) {
    const adapterConfigured =
        typeof parentCancellation === 'function'
        || (
            parentCancellation !== null
            && typeof parentCancellation === 'object'
            && typeof parentCancellation.cancelExpiredOrder
                === 'function'
        );

    const blockers = [
        'PARENT_CANCELLATION_TRANSACTION_UNVERIFIED',

        'PAYMENT_PROTECTION_TRANSACTION_UNVERIFIED',

        'COUPON_RECONCILIATION_UNVERIFIED',

        'LIFECYCLE_AUDITING_UNVERIFIED',

        'INVENTORY_RELEASE_TRANSACTION_UNVERIFIED',

        'ORDER_EXPIRY_RUNTIME_VERIFICATION_REQUIRED',
    ];

    if (!adapterConfigured) {
        blockers.unshift(
            'PARENT_CANCELLATION_ADAPTER_MISSING',
        );
    }

    return Object.freeze({
        available: false,

        adapterConfigured,

        candidateDiscoveryImplemented: true,

        parentCancellationVerified: false,

        couponReconciliationVerified: false,

        lifecycleAuditingVerified: false,

        runtimeVerified: false,

        automaticExpiryEnabled: false,

        blockers:
            Object.freeze(blockers),
    });
}


function assertProcessingReady(
    parentCancellation,
) {
    const readiness =
        getExpiredOrderProcessingReadiness(
            parentCancellation,
        );

    if (readiness.available !== true) {
        fail(
            ERRORS.INTEGRATION_INCOMPLETE,

            'Expired order mutation is not available.',

            {
                statusCode: 503,

                blockers: readiness.blockers,
            },
        );
    }

    return readiness;
}


// ==================================================
// READ-ONLY CANDIDATE DISCOVERY
// ==================================================

export async function listExpiredOrderCandidates({
    limit = DEFAULTS.DEFAULT_BATCH_SIZE,
} = {}) {
    const batchSize =
        normalizeLimit(limit);

    const candidates =
        await listExpiredInventoryOrders({
            limit: batchSize,
        });

    if (
        !Array.isArray(candidates)
        || candidates.length > batchSize
    ) {
        fail(
            ERRORS.INVALID_RESULT,
            'Invalid expired order candidate result.',
        );
    }

    const seen = new Set();

    return candidates.map((candidate) => {
        if (
            !candidate
            || typeof candidate !== 'object'
        ) {
            fail(
                ERRORS.INVALID_RESULT,
                'Invalid expired order candidate.',
            );
        }

        const orderId =
            normalizeOrderId(candidate.orderId);

        if (seen.has(orderId)) {
            fail(
                ERRORS.INVALID_RESULT,
                'Duplicate expired order candidate.',
            );
        }

        seen.add(orderId);

        return Object.freeze({
            orderId,

            orderNumber:
                candidate.orderNumber,

            expiresAt:
                candidate.expiresAt,
        });
    });
}


// ==================================================
// SINGLE ORDER PROCESSING
//
// The mutation contract is intentionally blocked.
// No independent stock restoration or order update
// is permitted here.
// ==================================================

export async function processExpiredOrder({
    orderId,

    parentCancellation = null,

    signal = null,

    assertLockOwnership,

    throwIfCancelled,
} = {}) {
    normalizeOrderId(orderId);

    const context = normalizeContext({
        signal,

        assertLockOwnership,

        throwIfCancelled,
    });

    assertProcessingReady(
        parentCancellation,
    );

    await assertWorkerActive(context);

    fail(
        ERRORS.INTEGRATION_INCOMPLETE,

        'The parent expiry transaction has not been implemented.',

        { statusCode: 503 },
    );
}


// ==================================================
// BATCH RESULT CONTRACT
// ==================================================

export function createEmptyExpiredOrderBatchResult() {
    return Object.freeze({
        scanned: 0,

        released: 0,

        skipped: 0,

        releasedReservations: 0,

        restoredQuantity: '0',

        hasMore: false,
    });
}


// ==================================================
// BATCH PROCESSING
//
// Never return an empty successful result when the
// lifecycle is unavailable. This would incorrectly
// report that all expired orders were processed.
// ==================================================

export async function processExpiredOrderBatch({
    limit = DEFAULTS.DEFAULT_BATCH_SIZE,

    parentCancellation = null,

    signal = null,

    assertLockOwnership,

    throwIfCancelled,
} = {}) {
    normalizeLimit(limit);

    const context = normalizeContext({
        signal,

        assertLockOwnership,

        throwIfCancelled,
    });

    assertProcessingReady(
        parentCancellation,
    );

    await assertWorkerActive(context);

    fail(
        ERRORS.INTEGRATION_INCOMPLETE,

        'The expired order batch transaction is not implemented.',

        { statusCode: 503 },
    );
}


// ==================================================
// SERVICE FACTORY
// ==================================================

export function createExpiredOrderProcessingService({
    parentCancellation = null,
} = {}) {
    return Object.freeze({
        getReadiness() {
            return getExpiredOrderProcessingReadiness(
                parentCancellation,
            );
        },

        listCandidates(options = {}) {
            return listExpiredOrderCandidates(
                options,
            );
        },

        processOrder(options = {}) {
            return processExpiredOrder({
                ...options,

                parentCancellation,
            });
        },

        processBatch(options = {}) {
            return processExpiredOrderBatch({
                ...options,

                parentCancellation,
            });
        },
    });
}


// ==================================================
// CAPABILITY MANIFEST
// ==================================================

export function getExpiredOrderProcessingCapabilities() {
    return Object.freeze({
        candidateDiscovery: true,

        boundedCandidateDiscovery: true,

        exactOrderIdentifiers: true,

        duplicateCandidateProtection: true,

        cancellationContract: true,

        lockOwnershipContract: true,

        workerBatchResultContract: true,

        parentCancellationImplemented: false,

        transactionalOrderCancellation: false,

        transactionalInventoryRelease: false,

        couponReconciliationVerified: false,

        lifecycleAuditingVerified: false,

        runtimeVerified: false,

        automaticExpiryEnabled: false,
    });
}
