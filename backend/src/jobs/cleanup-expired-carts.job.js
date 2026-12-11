/* =========================================================
   SUE - Expired Cart Cleanup Background Job
========================================================= */

import {
    JOB_NAMES,
    JOB_CATEGORIES,
} from './job.constants.js';

import {
    defineBackgroundJob,
} from './job.registry.js';

import {
    expireGuestCarts,
} from '../modules/cart/cart.repository.js';


export const EXPIRED_CART_CLEANUP_DEFAULTS =
    Object.freeze({
        ENABLED: false,
        INTERVAL_MS: 1800000,
        TIMEOUT_MS: 120000,
        STARTUP_DELAY_MS: 60000,
        BATCH_SIZE: 500,
        MAX_BATCH_SIZE: 1000,
        MAX_BATCHES: 10,
    });


const DEFAULTS =
    EXPIRED_CART_CLEANUP_DEFAULTS;


function createError(code) {
    const error = new Error(
        'Expired cart cleanup could not complete.',
    );

    error.name = 'ExpiredCartCleanupError';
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
            'INVALID_CART_CLEANUP_CONFIGURATION',
        );
    }

    return value;
}


export async function runExpiredCartCleanup(
    context,
    {
        maxBatches = DEFAULTS.MAX_BATCHES,
    } = {},
) {
    if (
        !context
        || typeof context.throwIfCancelled !== 'function'
        || typeof context.assertLockOwnership !== 'function'
    ) {
        throw createError(
            'INVALID_CART_CLEANUP_CONTEXT',
        );
    }

    const batchSize = validateInteger(
        context.batchSize,
        1,
        DEFAULTS.MAX_BATCH_SIZE,
    );

    validateInteger(maxBatches, 1, 100);

    let expiredCarts = 0;
    let batchesProcessed = 0;
    let exhausted = false;

    for (
        let index = 0;
        index < maxBatches;
        index += 1
    ) {
        context.throwIfCancelled();

        await context.assertLockOwnership();

        context.throwIfCancelled();

        const result = await expireGuestCarts({
            limit: batchSize,
        });

        const count = result?.expiredCarts;

        if (
            !Number.isSafeInteger(count)
            || count < 0
            || count > batchSize
        ) {
            throw createError(
                'INVALID_CART_CLEANUP_RESULT',
            );
        }

        expiredCarts += count;
        batchesProcessed += 1;

        if (count < batchSize) {
            exhausted = true;
            break;
        }
    }

    context.throwIfCancelled();

    return {
        completed: true,
        expiredCarts,
        batchesProcessed,
        exhausted,
        hasMore: !exhausted,
    };
}


export function createExpiredCartCleanupJob({
    enabled = DEFAULTS.ENABLED,

    intervalMs = DEFAULTS.INTERVAL_MS,

    timeoutMs = DEFAULTS.TIMEOUT_MS,

    startupDelayMs = DEFAULTS.STARTUP_DELAY_MS,

    batchSize = DEFAULTS.BATCH_SIZE,

    maxBatches = DEFAULTS.MAX_BATCHES,

    runOnStartup = true,
} = {}) {
    validateInteger(
        batchSize,
        1,
        DEFAULTS.MAX_BATCH_SIZE,
    );

    validateInteger(maxBatches, 1, 100);

    return defineBackgroundJob({
        name: JOB_NAMES.CLEANUP_EXPIRED_CARTS,

        category: JOB_CATEGORIES.CART,

        description:
            'Mark expired active guest carts as abandoned.',

        enabled,
        intervalMs,
        timeoutMs,
        startupDelayMs,
        batchSize,
        runOnStartup,

        async handler(context) {
            return runExpiredCartCleanup(
                context,
                { maxBatches },
            );
        },
    });
}


export default createExpiredCartCleanupJob;
