/* =========================================================
   SUE - Newsletter Welcome Delivery Recovery Job
========================================================= */

import {
    JOB_NAMES,
    JOB_CATEGORIES,
} from './job.constants.js';

import {
    defineBackgroundJob,
} from './job.registry.js';

import {
    recoverNewsletterWelcomeBatch,
    getNewsletterDeliveryRecoveryStatus,
    NEWSLETTER_DELIVERY_RECOVERY_LIMITS,
} from '../modules/newsletter/newsletter.delivery-recovery.js';


export const NEWSLETTER_RECOVERY_JOB_DEFAULTS =
    Object.freeze({
        ENABLED: false,

        INTERVAL_MS: 300000,

        TIMEOUT_MS: 600000,

        STARTUP_DELAY_MS: 150000,

        BATCH_SIZE: 25,
    });


export function createNewsletterDeliveryRecoveryJob({
    enabled = false,

    intervalMs = 300000,

    timeoutMs = 600000,

    startupDelayMs = 150000,

    batchSize = 25,

    runOnStartup = true,
} = {}) {
    if (
        !Number.isSafeInteger(batchSize)
        || batchSize < 1
        || batchSize >
            NEWSLETTER_DELIVERY_RECOVERY_LIMITS.MAX_BATCH_SIZE
    ) {
        throw new TypeError(
            'Invalid newsletter recovery batch size.',
        );
    }

    return defineBackgroundJob({
        name:
            JOB_NAMES.RECOVER_NEWSLETTER_DELIVERIES
            ?? 'recover-newsletter-deliveries',

        category:
            JOB_CATEGORIES.NEWSLETTER
            ?? JOB_CATEGORIES.MAINTENANCE,

        description:
            'Recover eligible newsletter welcome email deliveries.',

        enabled,

        intervalMs,

        timeoutMs,

        startupDelayMs,

        batchSize,

        runOnStartup,

        async handler(context) {
            context.throwIfCancelled();

            const readiness =
                getNewsletterDeliveryRecoveryStatus();

            if (!readiness.available) {
                const error = new Error(
                    'Newsletter recovery dependencies unavailable.',
                );

                error.code =
                    'NEWSLETTER_RECOVERY_UNAVAILABLE';

                throw error;
            }

            return recoverNewsletterWelcomeBatch(
                context,
            );
        },
    });
}


export default createNewsletterDeliveryRecoveryJob;
