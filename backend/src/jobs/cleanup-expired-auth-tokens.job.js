/* =========================================================
   SUE - Expired Authentication Token Cleanup Job

   File:
   src/jobs/cleanup-expired-auth-tokens.job.js
========================================================= */

import {
    JOB_NAMES,
    JOB_CATEGORIES,
} from './job.constants.js';

import {
    defineBackgroundJob,
} from './job.registry.js';

import {
    deleteExpiredAuthenticationCodes,

    deleteExpiredPasswordResetTokens,
} from '../modules/auth/auth.repository.js';


/* =========================================================
   1. JOB CONFIGURATION
========================================================= */

export const AUTH_TOKEN_CLEANUP_JOB_DEFAULTS = Object.freeze({
    ENABLED: false,

    INTERVAL_MS: 3600000,

    TIMEOUT_MS: 120000,

    STARTUP_DELAY_MS: 45000,

    BATCH_SIZE: 500,

    MAX_BATCHES_PER_RECORD_TYPE: 10,

    RETENTION_DAYS: 7,

    MAX_RETENTION_DAYS: 365,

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
            `Invalid authentication cleanup configuration: ${field}.`,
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
   3. BOUNDED RECORD CLEANUP
========================================================= */

async function cleanupRecordType({
    context,

    operation,

    retentionDays,

    batchSize,

    maxBatches,
}) {
    let totalDeleted = 0;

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

        const deleted = await operation({
            retentionDays,

            limit: batchSize,
        });

        if (
            !Number.isSafeInteger(deleted)
            || deleted < 0
            || deleted > batchSize
        ) {
            throw new Error(
                'Invalid authentication cleanup result.',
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
        totalDeleted,

        completedBatches,

        exhausted,

        batchLimitReached:
            !exhausted
            && completedBatches === maxBatches,
    };
}


/* =========================================================
   4. AUTHENTICATION CLEANUP EXECUTION
========================================================= */

export async function runExpiredAuthTokenCleanup(
    context,
    {
        retentionDays =
        AUTH_TOKEN_CLEANUP_JOB_DEFAULTS.RETENTION_DAYS,

        maxBatches =
        AUTH_TOKEN_CLEANUP_JOB_DEFAULTS
            .MAX_BATCHES_PER_RECORD_TYPE,
    } = {},
) {
    assertExecutionContext(context);

    const retention = normalizeInteger(
        retentionDays,

        1,

        AUTH_TOKEN_CLEANUP_JOB_DEFAULTS
            .MAX_RETENTION_DAYS,

        'retentionDays',
    );

    const batchSize = normalizeInteger(
        context.batchSize,

        1,

        AUTH_TOKEN_CLEANUP_JOB_DEFAULTS
            .MAX_ALLOWED_BATCH_SIZE,

        'batchSize',
    );

    const maximumBatches = normalizeInteger(
        maxBatches,

        1,

        AUTH_TOKEN_CLEANUP_JOB_DEFAULTS
            .MAX_ALLOWED_BATCHES,

        'maxBatches',
    );

    const authenticationCodes =
        await cleanupRecordType({
            context,

            operation:
                deleteExpiredAuthenticationCodes,

            retentionDays: retention,

            batchSize,

            maxBatches: maximumBatches,
        });

    context.throwIfCancelled();

    const passwordResetTokens =
        await cleanupRecordType({
            context,

            operation:
                deleteExpiredPasswordResetTokens,

            retentionDays: retention,

            batchSize,

            maxBatches: maximumBatches,
        });

    return {
        completed: true,

        retentionDays: retention,

        batchSize,

        authenticationCodes,

        passwordResetTokens,

        totalDeleted:
            authenticationCodes.totalDeleted
            + passwordResetTokens.totalDeleted,
    };
}


/* =========================================================
   5. JOB DEFINITION FACTORY
========================================================= */

export function createExpiredAuthTokenCleanupJob({
    enabled =
    AUTH_TOKEN_CLEANUP_JOB_DEFAULTS.ENABLED,

    intervalMs =
    AUTH_TOKEN_CLEANUP_JOB_DEFAULTS.INTERVAL_MS,

    timeoutMs =
    AUTH_TOKEN_CLEANUP_JOB_DEFAULTS.TIMEOUT_MS,

    startupDelayMs =
    AUTH_TOKEN_CLEANUP_JOB_DEFAULTS.STARTUP_DELAY_MS,

    batchSize =
    AUTH_TOKEN_CLEANUP_JOB_DEFAULTS.BATCH_SIZE,

    retentionDays =
    AUTH_TOKEN_CLEANUP_JOB_DEFAULTS.RETENTION_DAYS,

    maxBatches =
    AUTH_TOKEN_CLEANUP_JOB_DEFAULTS
        .MAX_BATCHES_PER_RECORD_TYPE,

    runOnStartup = true,
} = {}) {
    normalizeInteger(
        retentionDays,

        1,

        AUTH_TOKEN_CLEANUP_JOB_DEFAULTS
            .MAX_RETENTION_DAYS,

        'retentionDays',
    );

    normalizeInteger(
        batchSize,

        1,

        AUTH_TOKEN_CLEANUP_JOB_DEFAULTS
            .MAX_ALLOWED_BATCH_SIZE,

        'batchSize',
    );

    normalizeInteger(
        maxBatches,

        1,

        AUTH_TOKEN_CLEANUP_JOB_DEFAULTS
            .MAX_ALLOWED_BATCHES,

        'maxBatches',
    );

    return defineBackgroundJob({
        name:
            JOB_NAMES.CLEANUP_EXPIRED_AUTH_TOKENS,

        category:
            JOB_CATEGORIES.AUTHENTICATION,

        description:
            'Remove expired authentication codes and password reset tokens after their retention period.',

        enabled,

        intervalMs,

        timeoutMs,

        startupDelayMs,

        batchSize,

        runOnStartup,

        async handler(context) {
            return runExpiredAuthTokenCleanup(
                context,
                {
                    retentionDays,

                    maxBatches,
                },
            );
        },
    });
}


export default createExpiredAuthTokenCleanupJob;
