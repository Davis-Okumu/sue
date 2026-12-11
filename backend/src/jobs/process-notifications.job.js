/* =========================================================
   SUE - Notification Processing Background Job
========================================================= */

import {
    JOB_NAMES,

    JOB_CATEGORIES,
} from './job.constants.js';

import {
    defineBackgroundJob,
} from './job.registry.js';

import {
    NOTIFICATION_JOB_DEFAULTS,

    NOTIFICATION_LIMITS,

    NOTIFICATION_ERROR_CODES,
} from '../services/notifications/notification.constants.js';

import {
    NotificationProcessingError,
} from '../services/notifications/notification.processor.js';


const DEFAULTS =
    NOTIFICATION_JOB_DEFAULTS;

const LIMITS =
    NOTIFICATION_LIMITS;

const CODES =
    NOTIFICATION_ERROR_CODES;


function isProcessorValid(processor) {
    return Boolean(
        processor

        && typeof processor.getStatus === 'function'

        && typeof processor.processBatch === 'function',
    );
}


export function getNotificationJobReadiness(
    processor,
) {
    if (!isProcessorValid(processor)) {
        return {
            available: false,

            processorConfigured: false,

            availableChannels: [],
        };
    }

    const status =
        processor.getStatus();

    return {
        available:
            status?.available === true

            && status?.persistenceConfigured === true,

        processorConfigured: true,

        availableChannels:
            Array.isArray(
                status?.availableChannels,
            )

                ? [...status.availableChannels]

                : [],
    };
}


export async function runNotificationProcessing(
    context,
    processor,
) {
    if (
        !context

        || typeof context.throwIfCancelled !== 'function'

        || typeof context.assertLockOwnership !== 'function'
    ) {
        throw new NotificationProcessingError(
            CODES.INVALID_CONFIGURATION,
        );
    }

    context.throwIfCancelled();

    if (
        !getNotificationJobReadiness(
            processor,
        ).available
    ) {
        throw new NotificationProcessingError(
            CODES.PROCESSOR_UNAVAILABLE,
        );
    }

    await context.assertLockOwnership();

    context.throwIfCancelled();

    const result =
        await processor.processBatch(
            context,
        );

    context.throwIfCancelled();

    if (
        result?.completed !== true

        || result.processingErrors > 0
    ) {
        throw new NotificationProcessingError(
            CODES.DELIVERY_FAILED,
        );
    }

    return result;
}


export function createNotificationProcessingJob({
    enabled =
    DEFAULTS.ENABLED,

    intervalMs =
    DEFAULTS.INTERVAL_MS,

    timeoutMs =
    DEFAULTS.TIMEOUT_MS,

    startupDelayMs =
    DEFAULTS.STARTUP_DELAY_MS,

    batchSize =
    DEFAULTS.BATCH_SIZE,

    processor = null,

    runOnStartup = true,
} = {}) {
    if (
        typeof enabled !== 'boolean'

        || !Number.isSafeInteger(batchSize)

        || batchSize < 1

        || batchSize > LIMITS.MAX_BATCH_SIZE
    ) {
        throw new NotificationProcessingError(
            CODES.INVALID_CONFIGURATION,
        );
    }

    if (
        processor !== null

        && !isProcessorValid(processor)
    ) {
        throw new NotificationProcessingError(
            CODES.INVALID_CONFIGURATION,
        );
    }

    if (
        enabled

        && !getNotificationJobReadiness(
            processor,
        ).available
    ) {
        throw new NotificationProcessingError(
            CODES.PROCESSOR_UNAVAILABLE,
        );
    }

    return defineBackgroundJob({
        name:
            JOB_NAMES.PROCESS_NOTIFICATIONS

            ?? 'process-notifications',

        category:
            JOB_CATEGORIES.NOTIFICATION,

        description:
            'Process eligible queued notifications through configured delivery providers.',

        enabled,

        intervalMs,

        timeoutMs,

        startupDelayMs,

        batchSize,

        runOnStartup,

        async handler(context) {
            return runNotificationProcessing(
                context,

                processor,
            );
        },
    });
}


export default createNotificationProcessingJob;
