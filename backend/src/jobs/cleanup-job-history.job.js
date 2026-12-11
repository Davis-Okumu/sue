/* =========================================================
   SUE - Background Job History Cleanup
========================================================= */

import {
    JOB_NAMES,
    JOB_CATEGORIES,
} from './job.constants.js';

import {
    defineBackgroundJob,
} from './job.registry.js';

import {
    cleanupBackgroundJobHistory,
} from './job.repository.js';


export const JOB_HISTORY_CLEANUP_DEFAULTS =
    Object.freeze({
        ENABLED: false,

        INTERVAL_MS: 86400000,

        TIMEOUT_MS: 120000,

        STARTUP_DELAY_MS: 180000,

        BATCH_SIZE: 1000,

        MAX_BATCHES: 10,

        RETENTION_DAYS: 90,
    });


function validateConfiguration({
    batchSize,
    maxBatches,
    retentionDays,
}) {
    if (
        !Number.isSafeInteger(batchSize)
        || batchSize < 1
        || batchSize > 10000
        || !Number.isSafeInteger(maxBatches)
        || maxBatches < 1
        || maxBatches > 100
        || !Number.isSafeInteger(retentionDays)
        || retentionDays < 1
        || retentionDays > 3650
    ) {
        throw new TypeError(
            'Invalid job history retention configuration.',
        );
    }
}


export async function runJobHistoryCleanup(
    context,
    {
        retentionDays = 90,

        maxBatches = 10,
    } = {},
) {
    const batchSize =
        context.batchSize;

    validateConfiguration({
        batchSize,
        maxBatches,
        retentionDays,
    });

    let deleted = 0;

    let completedBatches = 0;

    let exhausted = false;

    for (
        let batch = 0;
        batch < maxBatches;
        batch += 1
    ) {
        context.throwIfCancelled();

        await context.assertLockOwnership();

        context.throwIfCancelled();

        const result =
            await cleanupBackgroundJobHistory({
                retentionDays,

                limit: batchSize,
            });

        const affected =
            result?.deleted;

        if (
            !Number.isSafeInteger(affected)
            || affected < 0
            || affected > batchSize
        ) {
            throw new Error(
                'Invalid job history cleanup result.',
            );
        }

        deleted += affected;

        completedBatches += 1;

        context.throwIfCancelled();

        if (affected < batchSize) {
            exhausted = true;

            break;
        }
    }

    return {
        completed: true,

        deleted,

        completedBatches,

        retentionDays,

        exhausted,
    };
}


export function createJobHistoryCleanupJob({
    enabled = false,

    intervalMs = 86400000,

    timeoutMs = 120000,

    startupDelayMs = 180000,

    batchSize = 1000,

    maxBatches = 10,

    retentionDays = 90,

    runOnStartup = true,
} = {}) {
    validateConfiguration({
        batchSize,
        maxBatches,
        retentionDays,
    });

    return defineBackgroundJob({
        name:
            JOB_NAMES.CLEANUP_JOB_HISTORY
            ?? 'cleanup-job-history',

        category:
            JOB_CATEGORIES.SYSTEM,

        description:
            'Remove completed background job history beyond its retention period.',

        enabled,

        intervalMs,

        timeoutMs,

        startupDelayMs,

        batchSize,

        runOnStartup,

        async handler(context) {
            return runJobHistoryCleanup(
                context,
                {
                    retentionDays,

                    maxBatches,
                },
            );
        },
    });
}


export default createJobHistoryCleanupJob;
