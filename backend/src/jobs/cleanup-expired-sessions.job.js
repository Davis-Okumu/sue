/* =========================================================
   SUE - Expired Customer Session Cleanup Job

   File:
   src/jobs/cleanup-expired-sessions.job.js
========================================================= */

import {
    JOB_NAMES,
    JOB_CATEGORIES,
} from './job.constants.js';

import {
    defineBackgroundJob,
} from './job.registry.js';

import {
    cleanupExpiredCustomerSessions,
} from '../modules/auth/session.service.js';


/* =========================================================
   1. JOB CONFIGURATION
========================================================= */

export const SESSION_CLEANUP_JOB_DEFAULTS = Object.freeze({
    ENABLED: false,

    INTERVAL_MS: 900000,

    TIMEOUT_MS: 60000,

    STARTUP_DELAY_MS: 30000,

    BATCH_SIZE: 500,

    MAX_BATCHES_PER_RUN: 10,

    MAX_ALLOWED_BATCH_SIZE: 1000,

    MAX_ALLOWED_BATCHES: 100,
});


function normalizeInteger(
    value,
    minimum,
    maximum,
    field,
) {
    if (
        !Number.isSafeInteger(value)
        || value < minimum
        || value > maximum
    ) {
        throw new TypeError(
            `Invalid session cleanup configuration: ${field}.`,
        );
    }

    return value;
}


/* =========================================================
   2. EXECUTION CONTEXT VALIDATION
========================================================= */

function assertExecutionContext(context) {
    if (
        !context
        || typeof context !== 'object'
        || typeof context.throwIfCancelled !== 'function'
        || typeof context.assertLockOwnership !== 'function'
    ) {
        throw new TypeError(
            'A persistent job execution context is required.',
        );
    }

    context.throwIfCancelled();
}


/* =========================================================
   3. SESSION CLEANUP EXECUTION
========================================================= */

export async function runExpiredSessionCleanup(
    context,
    {
        maxBatches =
        SESSION_CLEANUP_JOB_DEFAULTS.MAX_BATCHES_PER_RUN,
    } = {},
) {
    assertExecutionContext(context);

    const batchSize = normalizeInteger(
        context.batchSize,

        1,

        SESSION_CLEANUP_JOB_DEFAULTS
            .MAX_ALLOWED_BATCH_SIZE,

        'batchSize',
    );

    const maximumBatches = normalizeInteger(
        maxBatches,

        1,

        SESSION_CLEANUP_JOB_DEFAULTS
            .MAX_ALLOWED_BATCHES,

        'maxBatches',
    );

    let totalDeleted = 0;

    let completedBatches = 0;

    let exhausted = false;

    for (
        let batch = 0;
        batch < maximumBatches;
        batch += 1
    ) {
        context.throwIfCancelled();

        await context.assertLockOwnership();

        context.throwIfCancelled();

        const result =
            await cleanupExpiredCustomerSessions({
                limit: batchSize,
            });

        const deleted = result?.deleted;

        if (
            !Number.isSafeInteger(deleted)
            || deleted < 0
            || deleted > batchSize
        ) {
            throw new Error(
                'Invalid session cleanup result.',
            );
        }

        totalDeleted += deleted;

        completedBatches += 1;

        context.throwIfCancelled();

        if (deleted < batchSize) {
            exhausted = true;

            break;
        }
    }

    return {
        completed: true,

        totalDeleted,

        completedBatches,

        batchSize,

        exhausted,

        batchLimitReached:
            !exhausted
            && completedBatches === maximumBatches,
    };
}


/* =========================================================
   4. JOB DEFINITION FACTORY
========================================================= */

export function createExpiredSessionCleanupJob({
    enabled =
    SESSION_CLEANUP_JOB_DEFAULTS.ENABLED,

    intervalMs =
    SESSION_CLEANUP_JOB_DEFAULTS.INTERVAL_MS,

    timeoutMs =
    SESSION_CLEANUP_JOB_DEFAULTS.TIMEOUT_MS,

    startupDelayMs =
    SESSION_CLEANUP_JOB_DEFAULTS.STARTUP_DELAY_MS,

    batchSize =
    SESSION_CLEANUP_JOB_DEFAULTS.BATCH_SIZE,

    maxBatches =
    SESSION_CLEANUP_JOB_DEFAULTS.MAX_BATCHES_PER_RUN,

    runOnStartup = true,
} = {}) {
    normalizeInteger(
        batchSize,

        1,

        SESSION_CLEANUP_JOB_DEFAULTS
            .MAX_ALLOWED_BATCH_SIZE,

        'batchSize',
    );

    normalizeInteger(
        maxBatches,

        1,

        SESSION_CLEANUP_JOB_DEFAULTS
            .MAX_ALLOWED_BATCHES,

        'maxBatches',
    );

    return defineBackgroundJob({
        name:
            JOB_NAMES.CLEANUP_EXPIRED_SESSIONS,

        category:
            JOB_CATEGORIES.SESSION,

        description:
            'Remove expired customer sessions in bounded batches.',

        enabled,

        intervalMs,

        timeoutMs,

        startupDelayMs,

        batchSize,

        runOnStartup,

        async handler(context) {
            return runExpiredSessionCleanup(
                context,
                {
                    maxBatches,
                },
            );
        },
    });
}


export default createExpiredSessionCleanupJob;
