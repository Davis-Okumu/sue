/* =========================================================
   SUE - Expired Newsletter Confirmation Cleanup
========================================================= */

import {
    JOB_NAMES,
    JOB_CATEGORIES,
} from './job.constants.js';

import {
    defineBackgroundJob,
} from './job.registry.js';

import {
    cleanupExpiredNewsletterConfirmations,
} from '../modules/newsletter/newsletter.repository.js';


export const NEWSLETTER_CONFIRMATION_JOB_DEFAULTS =
    Object.freeze({
        ENABLED: false,

        INTERVAL_MS: 3600000,

        TIMEOUT_MS: 120000,

        STARTUP_DELAY_MS: 120000,

        BATCH_SIZE: 500,

        MAX_BATCHES: 10,
    });


export async function runNewsletterConfirmationCleanup(
    context,
    {
        maxBatches = 10,
    } = {},
) {
    const batchSize =
        context.batchSize;

    if (
        !Number.isSafeInteger(batchSize)
        || batchSize < 1
        || batchSize > 1000
        || !Number.isSafeInteger(maxBatches)
        || maxBatches < 1
        || maxBatches > 100
    ) {
        throw new TypeError(
            'Invalid newsletter cleanup configuration.',
        );
    }

    let cleared = 0;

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
            await cleanupExpiredNewsletterConfirmations(
                batchSize,
            );

        const affected =
            result?.cleared;

        if (
            !Number.isSafeInteger(affected)
            || affected < 0
            || affected > batchSize
        ) {
            throw new Error(
                'Invalid newsletter cleanup result.',
            );
        }

        cleared += affected;

        completedBatches += 1;

        context.throwIfCancelled();

        if (affected < batchSize) {
            exhausted = true;

            break;
        }
    }

    return {
        completed: true,

        cleared,

        completedBatches,

        exhausted,

        batchLimitReached:
            !exhausted
            && completedBatches === maxBatches,
    };
}


export function createNewsletterConfirmationCleanupJob({
    enabled = false,

    intervalMs = 3600000,

    timeoutMs = 120000,

    startupDelayMs = 120000,

    batchSize = 500,

    maxBatches = 10,

    runOnStartup = true,
} = {}) {
    if (
        !Number.isSafeInteger(batchSize)
        || batchSize < 1
        || batchSize > 1000
        || !Number.isSafeInteger(maxBatches)
        || maxBatches < 1
        || maxBatches > 100
    ) {
        throw new TypeError(
            'Invalid newsletter cleanup configuration.',
        );
    }

    return defineBackgroundJob({
        name:
            JOB_NAMES.CLEANUP_NEWSLETTER_CONFIRMATIONS
            ?? 'cleanup-newsletter-confirmations',

        category:
            JOB_CATEGORIES.NEWSLETTER
            ?? JOB_CATEGORIES.MAINTENANCE,

        description:
            'Remove expired newsletter confirmation credentials.',

        enabled,

        intervalMs,

        timeoutMs,

        startupDelayMs,

        batchSize,

        runOnStartup,

        async handler(context) {
            return runNewsletterConfirmationCleanup(
                context,
                {
                    maxBatches,
                },
            );
        },
    });
}


export default createNewsletterConfirmationCleanupJob;
