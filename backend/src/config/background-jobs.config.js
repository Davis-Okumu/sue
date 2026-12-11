/* =========================================================
   SUE - Central Background Job Configuration

   File:
   src/config/background-jobs.config.js
========================================================= */

import {
    jobsConfig,
    readBoolean,
    readInteger,
} from './env.js';

import {
    JOB_LIMITS,
    JOB_DEFAULTS,
} from '../jobs/job.constants.js';


function readJobOptions(prefix, defaults = {}) {
    return Object.freeze({
        enabled: readBoolean(
            `${prefix}_ENABLED`,
            defaults.enabled ?? false,
        ),

        intervalMs: readInteger(
            `${prefix}_INTERVAL_MS`,
            defaults.intervalMs
                ?? JOB_DEFAULTS.INTERVAL_MS,
            {
                min: JOB_LIMITS.MIN_INTERVAL_MS,
                max: JOB_LIMITS.MAX_INTERVAL_MS,
            },
        ),

        runOnStartup: readBoolean(
            `${prefix}_RUN_ON_STARTUP`,
            true,
        ),
    });
}


export function loadBackgroundJobsConfiguration() {
    const configuration = {
        enabled: jobsConfig.enabled === true,

        shutdownTimeoutMs: readInteger(
            'BACKGROUND_JOB_SHUTDOWN_TIMEOUT_MS',
            30000,
            {
                min: 1000,
                max: JOB_LIMITS.MAX_SHUTDOWN_TIMEOUT_MS,
            },
        ),

        sessionCleanup: readJobOptions(
            'SESSION_CLEANUP_JOB',
            {
                enabled:
                    jobsConfig.sessionCleanup.enabled,

                intervalMs:
                    jobsConfig.sessionCleanup.intervalMs,
            },
        ),

        authTokenCleanup: readJobOptions(
            'AUTH_TOKEN_CLEANUP_JOB',
            {
                intervalMs: 3600000,
            },
        ),

        newsletterConfirmationCleanup: readJobOptions(
            'NEWSLETTER_CONFIRMATION_CLEANUP_JOB',
            {
                intervalMs: 3600000,
            },
        ),

        newsletterDeliveryRecovery: readJobOptions(
            'NEWSLETTER_DELIVERY_RECOVERY_JOB',
            {
                intervalMs: 300000,
            },
        ),

        historyCleanup: readJobOptions(
            'JOB_HISTORY_CLEANUP_JOB',
            {
                intervalMs: 86400000,
            },
        ),

        paymentReconciliation: readJobOptions(
            'PAYMENT_RECONCILIATION_JOB',
            {
                intervalMs: 60000,
            },
        ),

        notificationProcessing: readJobOptions(
            'NOTIFICATION_PROCESSING_JOB',
            {
                intervalMs: 30000,
            },
        ),

        cartCleanup: readJobOptions(
            'CART_CLEANUP_JOB',
            {
                enabled:
                    jobsConfig.cartCleanup?.enabled === true,

                intervalMs:
                    jobsConfig.cartCleanup?.intervalMs
                    ?? 1800000,
            },
        ),

        inventoryRelease: readJobOptions(
            'INVENTORY_RELEASE_JOB',
            {
                intervalMs: 300000,
            },
        ),

        unsupported: Object.freeze({
            orderExpiryRequested:
                jobsConfig.orderExpiry?.enabled === true,
        }),
    };

    return Object.freeze(configuration);
}


export default loadBackgroundJobsConfiguration;
