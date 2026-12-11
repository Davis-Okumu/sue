/* =========================================================
   SUE - Expired Inventory Reservation Release Job
========================================================= */

import {
    JOB_CATEGORIES,
} from './job.constants.js';

import {
    defineBackgroundJob,
} from './job.registry.js';


export const INVENTORY_RELEASE_JOB_DEFAULTS =
    Object.freeze({
        ENABLED: false,
        INTERVAL_MS: 300000,
        TIMEOUT_MS: 120000,
        STARTUP_DELAY_MS: 90000,
        BATCH_SIZE: 100,
        MAX_BATCH_SIZE: 500,
        MAX_BATCHES: 10,
    });


const DEFAULTS =
    INVENTORY_RELEASE_JOB_DEFAULTS;


function createError(code) {
    const error = new Error(
        'Inventory reservation release could not complete.',
    );

    error.name = 'InventoryReservationReleaseError';
    error.code = code;

    return error;
}


function validateInteger(value, minimum, maximum) {
    if (
        !Number.isSafeInteger(value)
        || value < minimum
        || value > maximum
    ) {
        throw createError(
            'INVALID_INVENTORY_RELEASE_CONFIGURATION',
        );
    }

    return value;
}


/*
 * SUE_INVENTORY_WORKER_READINESS_V2
 *
 * A configured callback is not proof of transactional
 * correctness or operational readiness.
 *
 * Keep this worker unavailable until the parent lifecycle,
 * inventory schema and runtime safeguards are verified.
 */

export function getInventoryReleaseJobReadiness(
    releaseExpiredReservations,
) {
    const callbackConfigured =
        typeof releaseExpiredReservations === 'function';

    const prerequisites = Object.freeze({
        trustedAdapterVerified: false,

        parentCancellationVerified: false,

        couponReconciliationVerified: false,

        lifecycleAuditingVerified: false,

        inventorySchemaVerified: false,

        paymentProtectionVerified: false,

        transactionalConsistencyVerified: false,

        runtimeVerified: false,

        automaticReleaseEnabled: false,
    });

    const blockers = [];

    if (!callbackConfigured) {
        blockers.push(
            'INVENTORY_RELEASE_CALLBACK_REQUIRED',
        );
    }

    for (const [name, verified] of Object.entries(prerequisites)) {
        if (verified !== true) {
            blockers.push(name);
        }
    }

    return Object.freeze({
        available:
            callbackConfigured
            && Object.values(prerequisites).every(
                (verified) => verified === true,
            ),

        callbackConfigured,

        transactionalAdapterConfigured:
            callbackConfigured
            && prerequisites.trustedAdapterVerified,

        ...prerequisites,

        blockers: Object.freeze(blockers),
    });
}


/*
 * Required transactional adapter guarantees:
 *
 * 1. Lock the reservation and associated order.
 * 2. Recheck reservation expiry.
 * 3. Recheck authoritative payment status.
 * 4. Exclude paid or otherwise protected orders.
 * 5. Release inventory exactly once.
 * 6. Record the inventory movement.
 * 7. Update reservation and order state atomically.
 * 8. Return bounded aggregate counts.
 */


export async function runExpiredInventoryRelease(
    context,
    {
        releaseExpiredReservations,

        maxBatches = DEFAULTS.MAX_BATCHES,
    } = {},
) {
    if (
        !context
        || typeof context.throwIfCancelled !== 'function'
        || typeof context.assertLockOwnership !== 'function'
    ) {
        throw createError(
            'INVALID_INVENTORY_RELEASE_CONTEXT',
        );
    }

    if (
        !getInventoryReleaseJobReadiness(
            releaseExpiredReservations,
        ).available
    ) {
        throw createError(
            'INVENTORY_RELEASE_ADAPTER_UNAVAILABLE',
        );
    }

    const batchSize = validateInteger(
        context.batchSize,
        1,
        DEFAULTS.MAX_BATCH_SIZE,
    );

    validateInteger(maxBatches, 1, 100);

    const summary = {
        completed: true,
        scanned: 0,
        released: 0,
        skipped: 0,
        batchesProcessed: 0,
        hasMore: false,
    };

    for (
        let index = 0;
        index < maxBatches;
        index += 1
    ) {
        context.throwIfCancelled();

        await context.assertLockOwnership();

        context.throwIfCancelled();

        const result =
            await releaseExpiredReservations({
                limit: batchSize,

                signal: context.signal,

                assertLockOwnership:
                    context.assertLockOwnership,

                throwIfCancelled:
                    context.throwIfCancelled,
            });

        if (
            !result
            || typeof result.hasMore !== 'boolean'
        ) {
            throw createError(
                'INVALID_INVENTORY_RELEASE_RESULT',
            );
        }

        const scanned = validateInteger(
            result.scanned,
            0,
            batchSize,
        );

        const released = validateInteger(
            result.released,
            0,
            scanned,
        );

        const skipped = validateInteger(
            result.skipped,
            0,
            scanned,
        );

        if (released + skipped !== scanned) {
            throw createError(
                'INCONSISTENT_INVENTORY_RELEASE_RESULT',
            );
        }

        summary.scanned += scanned;
        summary.released += released;
        summary.skipped += skipped;
        summary.batchesProcessed += 1;
        summary.hasMore = result.hasMore;

        if (!result.hasMore) {
            break;
        }

        if (released === 0) {
            throw createError(
                'INVENTORY_RELEASE_NO_PROGRESS',
            );
        }
    }

    context.throwIfCancelled();

    return summary;
}


export function createExpiredInventoryReleaseJob({
    enabled = DEFAULTS.ENABLED,

    intervalMs = DEFAULTS.INTERVAL_MS,

    timeoutMs = DEFAULTS.TIMEOUT_MS,

    startupDelayMs = DEFAULTS.STARTUP_DELAY_MS,

    batchSize = DEFAULTS.BATCH_SIZE,

    maxBatches = DEFAULTS.MAX_BATCHES,

    releaseExpiredReservations = null,

    runOnStartup = true,
} = {}) {
    validateInteger(
        batchSize,
        1,
        DEFAULTS.MAX_BATCH_SIZE,
    );

    validateInteger(maxBatches, 1, 100);

    if (
        enabled
        && !getInventoryReleaseJobReadiness(
            releaseExpiredReservations,
        ).available
    ) {
        throw createError(
            'INVENTORY_RELEASE_ACTIVATION_BLOCKED',
        );
    }

    return defineBackgroundJob({
        name: 'release-expired-inventory',

        category: JOB_CATEGORIES.INVENTORY,

        description:
            'Release expired inventory reservations through transactional order and payment safeguards.',

        enabled,
        intervalMs,
        timeoutMs,
        startupDelayMs,
        batchSize,
        runOnStartup,

        async handler(context) {
            return runExpiredInventoryRelease(
                context,
                {
                    releaseExpiredReservations,
                    maxBatches,
                },
            );
        },
    });
}


export default createExpiredInventoryReleaseJob;
