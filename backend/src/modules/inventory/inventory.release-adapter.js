/* =========================================================
   SUE - Inventory Release Worker Adapter

   SUE_INVENTORY_RELEASE_WORKER_ADAPTER_V1

   Connects expired-order processing to the inventory
   background worker through a bounded service contract.

   Automatic inventory restoration remains disabled
   until the parent order lifecycle is operational.
========================================================= */

import {
    createExpiredOrderProcessingService,
    getExpiredOrderProcessingReadiness,
} from '../orders/orders.expiry.js';


// ==================================================
// DEFAULTS
// ==================================================

export const INVENTORY_RELEASE_ADAPTER_DEFAULTS =
    Object.freeze({
        DEFAULT_BATCH_SIZE: 100,

        MIN_BATCH_SIZE: 1,

        MAX_BATCH_SIZE: 500,

        MAX_UNSIGNED_BIGINT:
            '18446744073709551615',
    });


const DEFAULTS =
    INVENTORY_RELEASE_ADAPTER_DEFAULTS;


// ==================================================
// ERROR CODES
// ==================================================

export const INVENTORY_RELEASE_ADAPTER_ERROR_CODES =
    Object.freeze({
        INVALID_INPUT:
            'INVENTORY_RELEASE_ADAPTER_INVALID_INPUT',

        INVALID_CONTEXT:
            'INVENTORY_RELEASE_ADAPTER_INVALID_CONTEXT',

        INVALID_RESULT:
            'INVENTORY_RELEASE_ADAPTER_INVALID_RESULT',

        UNAVAILABLE:
            'INVENTORY_RELEASE_ADAPTER_UNAVAILABLE',

        ALREADY_RUNNING:
            'INVENTORY_RELEASE_ADAPTER_ALREADY_RUNNING',

        CANCELLED:
            'INVENTORY_RELEASE_ADAPTER_CANCELLED',

        NO_PROGRESS:
            'INVENTORY_RELEASE_ADAPTER_NO_PROGRESS',

        PROCESSING_FAILED:
            'INVENTORY_RELEASE_ADAPTER_PROCESSING_FAILED',
    });


const ERRORS =
    INVENTORY_RELEASE_ADAPTER_ERROR_CODES;


// ==================================================
// ERROR CLASS
// ==================================================

export class InventoryReleaseAdapterError extends Error {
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
            'InventoryReleaseAdapterError';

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
    throw new InventoryReleaseAdapterError(
        code,
        message,
        options,
    );
}


// ==================================================
// ERROR NORMALIZATION
// ==================================================

export function normalizeInventoryReleaseAdapterError(
    error,
) {
    if (
        error instanceof InventoryReleaseAdapterError
    ) {
        return error;
    }

    if (
        error?.code ===
        'ORDER_EXPIRY_INTEGRATION_INCOMPLETE'
    ) {
        return new InventoryReleaseAdapterError(
            ERRORS.UNAVAILABLE,

            'Expired order processing is unavailable.',

            {
                statusCode: 503,

                blockers:
                    Array.isArray(error.blockers)
                        ? error.blockers
                        : [],

                cause: error,
            },
        );
    }

    if (
        error?.name === 'AbortError'
        || error?.code === 'ORDER_EXPIRY_CANCELLED'
    ) {
        return new InventoryReleaseAdapterError(
            ERRORS.CANCELLED,

            'Inventory release was cancelled.',

            {
                statusCode: 503,

                cause: error,
            },
        );
    }

    return new InventoryReleaseAdapterError(
        ERRORS.PROCESSING_FAILED,

        'Inventory release processing failed.',

        {
            cause: error,
        },
    );
}


// ==================================================
// LIMIT VALIDATION
// ==================================================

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

            'Invalid inventory release batch limit.',

            { statusCode: 400 },
        );
    }

    return value;
}


// ==================================================
// COUNT VALIDATION
// ==================================================

function normalizeCount(
    value,
    name,
    maximum = Number.MAX_SAFE_INTEGER,
) {
    if (
        !Number.isSafeInteger(value)
        || value < 0
        || value > maximum
    ) {
        fail(
            ERRORS.INVALID_RESULT,

            `Invalid inventory release count: ${name}.`,
        );
    }

    return value;
}


// ==================================================
// EXACT QUANTITY VALIDATION
// ==================================================

function normalizeQuantity(value) {
    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        fail(
            ERRORS.INVALID_RESULT,

            'Unsafe restored inventory quantity.',
        );
    }

    if (
        !['string', 'number', 'bigint']
            .includes(typeof value)
    ) {
        fail(
            ERRORS.INVALID_RESULT,

            'Invalid restored inventory quantity.',
        );
    }

    const normalized = String(value);

    if (
        !/^(0|[1-9]\d{0,19})$/.test(normalized)
    ) {
        fail(
            ERRORS.INVALID_RESULT,

            'Invalid restored inventory quantity.',
        );
    }

    const quantity = BigInt(normalized);

    if (
        quantity >
        BigInt(DEFAULTS.MAX_UNSIGNED_BIGINT)
    ) {
        fail(
            ERRORS.INVALID_RESULT,

            'Restored inventory quantity exceeds its supported range.',
        );
    }

    return quantity.toString();
}


// ==================================================
// WORKER CONTEXT
// ==================================================

function normalizeWorkerContext({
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

            'Worker cancellation and ownership callbacks are required.',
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

            'Invalid inventory worker cancellation signal.',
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

            'Inventory release was cancelled.',

            { statusCode: 503 },
        );
    }

    await context.assertLockOwnership();

    await context.throwIfCancelled();

    if (context.signal?.aborted) {
        fail(
            ERRORS.CANCELLED,

            'Inventory release was cancelled.',

            { statusCode: 503 },
        );
    }
}


// ==================================================
// BATCH RESULT NORMALIZATION
// ==================================================

export function normalizeInventoryReleaseBatchResult(
    result,
    limit = DEFAULTS.DEFAULT_BATCH_SIZE,
) {
    const batchSize =
        normalizeLimit(limit);

    if (
        !result
        || typeof result !== 'object'
        || Array.isArray(result)
    ) {
        fail(
            ERRORS.INVALID_RESULT,

            'Inventory release returned an invalid batch result.',
        );
    }

    const scanned =
        normalizeCount(
            result.scanned,
            'scanned',
            batchSize,
        );

    const released =
        normalizeCount(
            result.released,
            'released',
            scanned,
        );

    const skipped =
        normalizeCount(
            result.skipped,
            'skipped',
            scanned,
        );

    const releasedReservations =
        normalizeCount(
            result.releasedReservations,
            'releasedReservations',
        );

    const restoredQuantity =
        normalizeQuantity(
            result.restoredQuantity,
        );

    if (released + skipped !== scanned) {
        fail(
            ERRORS.INVALID_RESULT,

            'Inventory release batch accounting is inconsistent.',
        );
    }

    if (
        typeof result.hasMore !== 'boolean'
    ) {
        fail(
            ERRORS.INVALID_RESULT,

            'Inventory release continuation status is invalid.',
        );
    }

    if (
        released === 0
        && (
            releasedReservations !== 0
            || restoredQuantity !== '0'
        )
    ) {
        fail(
            ERRORS.INVALID_RESULT,

            'Inventory restoration was reported without a released order.',
        );
    }

    if (
        released > 0
        && releasedReservations < released
    ) {
        fail(
            ERRORS.INVALID_RESULT,

            'Released reservation accounting is inconsistent.',
        );
    }

    if (
        BigInt(restoredQuantity)
        < BigInt(releasedReservations)
    ) {
        fail(
            ERRORS.INVALID_RESULT,

            'Restored quantity is smaller than the released reservation count.',
        );
    }

    if (
        result.hasMore === true
        && released === 0
    ) {
        fail(
            ERRORS.NO_PROGRESS,

            'Inventory release cannot continue without processing progress.',
        );
    }

    return Object.freeze({
        scanned,

        released,

        skipped,

        releasedReservations,

        restoredQuantity,

        hasMore:
            result.hasMore,
    });
}


// ==================================================
// READINESS
//
// Function presence alone does not establish that
// the parent cancellation lifecycle is operational.
// ==================================================

export function getInventoryReleaseAdapterReadiness(
    parentCancellation = null,
) {
    const expiryReadiness =
        getExpiredOrderProcessingReadiness(
            parentCancellation,
        );

    const blockers = new Set(
        Array.isArray(expiryReadiness?.blockers)
            ? expiryReadiness.blockers
            : [],
    );

    blockers.add(
        'INVENTORY_RELEASE_RUNTIME_VERIFICATION_REQUIRED',
    );

    blockers.add(
        'AUTOMATIC_INVENTORY_RELEASE_NOT_ENABLED',
    );

    return Object.freeze({
        available: false,

        adapterImplemented: true,

        workerContractImplemented: true,

        parentCancellationVerified:
            expiryReadiness?.parentCancellationVerified
                === true,

        couponReconciliationVerified:
            expiryReadiness?.couponReconciliationVerified
                === true,

        lifecycleAuditingVerified:
            expiryReadiness?.lifecycleAuditingVerified
                === true,

        runtimeVerified: false,

        automaticReleaseEnabled: false,

        expiryReadiness,

        blockers:
            Object.freeze([...blockers]),
    });
}


function assertAdapterReady(
    parentCancellation,
) {
    const readiness =
        getInventoryReleaseAdapterReadiness(
            parentCancellation,
        );

    if (readiness.available !== true) {
        fail(
            ERRORS.UNAVAILABLE,

            'Automatic inventory release is not available.',

            {
                statusCode: 503,

                blockers:
                    readiness.blockers,
            },
        );
    }

    return readiness;
}


// ==================================================
// ADAPTER FACTORY
// ==================================================

export function createInventoryReleaseAdapter({
    parentCancellation = null,
} = {}) {
    const expiryService =
        createExpiredOrderProcessingService({
            parentCancellation,
        });

    let running = false;

    async function releaseExpiredReservations({
        limit = DEFAULTS.DEFAULT_BATCH_SIZE,

        signal = null,

        assertLockOwnership,

        throwIfCancelled,
    } = {}) {
        const batchSize =
            normalizeLimit(limit);

        const context =
            normalizeWorkerContext({
                signal,

                assertLockOwnership,

                throwIfCancelled,
            });

        assertAdapterReady(
            parentCancellation,
        );

        if (running) {
            fail(
                ERRORS.ALREADY_RUNNING,

                'An inventory release batch is already running.',

                { statusCode: 409 },
            );
        }

        running = true;

        try {
            await assertWorkerActive(
                context,
            );

            const result =
                await expiryService.processBatch({
                    limit: batchSize,

                    signal:
                        context.signal,

                    assertLockOwnership:
                        context.assertLockOwnership,

                    throwIfCancelled:
                        context.throwIfCancelled,
                });

            await assertWorkerActive(
                context,
            );

            return normalizeInventoryReleaseBatchResult(
                result,

                batchSize,
            );
        }
        catch (error) {
            throw normalizeInventoryReleaseAdapterError(
                error,
            );
        }
        finally {
            running = false;
        }
    }

    return Object.freeze({
        getReadiness() {
            return getInventoryReleaseAdapterReadiness(
                parentCancellation,
            );
        },

        isRunning() {
            return running;
        },

        releaseExpiredReservations,
    });
}


// ==================================================
// CENTRAL JOB DEPENDENCY FACTORY
//
// Never expose an unavailable mutation adapter as
// an operational background job dependency.
// ==================================================

export function createInventoryReleaseJobDependencies({
    parentCancellation = null,
} = {}) {
    const adapter =
        createInventoryReleaseAdapter({
            parentCancellation,
        });

    const readiness =
        adapter.getReadiness();

    return Object.freeze({
        readiness,

        releaseExpiredReservations:
            readiness.available === true
                ? adapter.releaseExpiredReservations
                : null,
    });
}


// ==================================================
// INTEGRATION STATUS
// ==================================================

export function getInventoryReleaseIntegrationStatus({
    parentCancellation = null,
} = {}) {
    const readiness =
        getInventoryReleaseAdapterReadiness(
            parentCancellation,
        );

    return Object.freeze({
        available:
            readiness.available,

        adapterImplemented: true,

        workerDependencyAvailable:
            readiness.available === true,

        parentCancellationVerified:
            readiness.parentCancellationVerified,

        couponReconciliationVerified:
            readiness.couponReconciliationVerified,

        lifecycleAuditingVerified:
            readiness.lifecycleAuditingVerified,

        runtimeVerified: false,

        automaticReleaseEnabled: false,

        blockers:
            readiness.blockers,
    });
}


// ==================================================
// CAPABILITY MANIFEST
// ==================================================

export function getInventoryReleaseAdapterCapabilities() {
    return Object.freeze({
        adapterImplemented: true,

        boundedBatchContract: true,

        exactQuantityAccounting: true,

        batchCountValidation: true,

        noProgressProtection: true,

        localConcurrencyProtection: true,

        cancellationPropagation: true,

        lockOwnershipPropagation: true,

        parentExpiryServiceDelegation: true,

        centralDependencyFactory: true,

        failClosedReadiness: true,

        parentCancellationImplemented: false,

        operationalInventoryRelease: false,

        runtimeVerified: false,

        automaticReleaseEnabled: false,
    });
}
