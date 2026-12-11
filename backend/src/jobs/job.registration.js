// SUE_CENTRAL_INVENTORY_DEPENDENCY_V1

import {
    createInventoryReleaseJobDependencies,
    getInventoryReleaseAdapterReadiness,
} from '../modules/inventory/inventory.release-adapter.js';

// SUE_CART_INVENTORY_JOB_REGISTRATION_V1

import {
    createExpiredCartCleanupJob,
} from './cleanup-expired-carts.job.js';

import {
    createExpiredInventoryReleaseJob,
    getInventoryReleaseJobReadiness,
} from './release-expired-inventory.job.js';

/* =========================================================
   SUE - Central Background Job Registration

   File:
   src/jobs/job.registration.js
========================================================= */

import {
    createExpiredSessionCleanupJob,
} from './cleanup-expired-sessions.job.js';

import {
    createExpiredAuthTokenCleanupJob,
} from './cleanup-expired-auth-tokens.job.js';

import {
    createNewsletterConfirmationCleanupJob,
} from './cleanup-newsletter-confirmations.job.js';

import {
    createNewsletterDeliveryRecoveryJob,
} from './recover-newsletter-deliveries.job.js';

import {
    createJobHistoryCleanupJob,
} from './cleanup-job-history.job.js';

import {
    createPaymentReconciliationJob,
    getPaymentReconciliationJobReadiness,
} from './reconcile-payments.job.js';

import {
    createNotificationProcessingJob,
    getNotificationJobReadiness,
} from './process-notifications.job.js';

import {
    getNewsletterDeliveryRecoveryStatus,
} from '../modules/newsletter/newsletter.delivery-recovery.js';

import {
    getCommunicationsLifecycleStatus,
} from '../services/communications.lifecycle.js';


function registrationError(code) {
    const error = new Error(
        'Background job registration requirements were not satisfied.',
    );

    error.name = 'BackgroundJobRegistrationError';
    error.code = code;

    return error;
}


export function buildBackgroundJobDefinitions(
    configuration,
    {
        reconciliationService = null,
        notificationProcessor = null,
        releaseExpiredReservations = null,
        parentCancellation = null,
    } = {},
) {
    if (!configuration || typeof configuration !== 'object') {
        throw registrationError(
            'JOB_CONFIGURATION_REQUIRED',
        );
    }

    const active = configuration.enabled === true;

    const communications =
        getCommunicationsLifecycleStatus();

    /*
     * SUE_INVENTORY_CENTRAL_READINESS_V2
     *
     * Inventory release must use the internal dependency
     * factory. External callback overrides are prohibited.
     *
     * Database schema verification, transactional payment
     * protection and parent lifecycle integration remain
     * incomplete. Activation therefore remains blocked.
     */

    const inventoryReleaseRequested =
        active
        && configuration.inventoryRelease.enabled === true;

    let resolvedInventoryReleaseAdapter = null;

    if (inventoryReleaseRequested) {
        if (releaseExpiredReservations !== null) {
            throw registrationError(
                'INVENTORY_RELEASE_OVERRIDE_PROHIBITED',
            );
        }

        const inventoryReleaseReadiness =
            getInventoryReleaseAdapterReadiness(
                parentCancellation,
            );

        const prerequisites = Object.freeze({
            adapterAvailable:
                inventoryReleaseReadiness.available === true,

            parentCancellationVerified:
                inventoryReleaseReadiness.parentCancellationVerified
                    === true,

            couponReconciliationVerified:
                inventoryReleaseReadiness.couponReconciliationVerified
                    === true,

            lifecycleAuditingVerified:
                inventoryReleaseReadiness.lifecycleAuditingVerified
                    === true,

            runtimeVerified:
                inventoryReleaseReadiness.runtimeVerified
                    === true,

            automaticReleaseEnabled:
                inventoryReleaseReadiness.automaticReleaseEnabled
                    === true,

            // These prerequisites cannot be established
            // until the remaining integration work and
            // dedicated verification phase are completed.

            inventorySchemaVerified: false,

            paymentProtectionVerified: false,

            transactionalConsistencyVerified: false,
        });

        if (
            Object.values(prerequisites).some(
                (verified) => verified !== true,
            )
        ) {
            throw registrationError(
                'INVENTORY_RELEASE_ADAPTER_UNAVAILABLE',
            );
        }

        const inventoryReleaseDependencies =
            createInventoryReleaseJobDependencies({
                parentCancellation,
            });

        if (
            inventoryReleaseDependencies.readiness.available !== true
            || typeof inventoryReleaseDependencies.releaseExpiredReservations
                !== 'function'
        ) {
            throw registrationError(
                'INVENTORY_RELEASE_ADAPTER_UNAVAILABLE',
            );
        }

        resolvedInventoryReleaseAdapter =
            inventoryReleaseDependencies.releaseExpiredReservations;

        if (
            !getInventoryReleaseJobReadiness(
                resolvedInventoryReleaseAdapter,
            ).available
        ) {
            throw registrationError(
                'INVENTORY_RELEASE_ADAPTER_UNAVAILABLE',
            );
        }
    }

    if (
        active
        && configuration.unsupported.orderExpiryRequested
    ) {
        throw registrationError(
            'ORDER_EXPIRY_HANDLER_UNAVAILABLE',
        );
    }

    if (
        active
        && configuration.newsletterConfirmationCleanup.enabled
        && !communications.persistenceReady
    ) {
        throw registrationError(
            'NEWSLETTER_PERSISTENCE_UNAVAILABLE',
        );
    }

    if (
        active
        && configuration.newsletterDeliveryRecovery.enabled
        && !getNewsletterDeliveryRecoveryStatus().available
    ) {
        throw registrationError(
            'NEWSLETTER_RECOVERY_UNAVAILABLE',
        );
    }

    if (
        active
        && configuration.paymentReconciliation.enabled
        && !getPaymentReconciliationJobReadiness(
            reconciliationService,
        ).available
    ) {
        throw registrationError(
            'PAYMENT_RECONCILIATION_ACTIVATION_BLOCKED',
        );
    }

    if (
        active
        && configuration.notificationProcessing.enabled
        && !getNotificationJobReadiness(
            notificationProcessor,
        ).available
    ) {
        throw registrationError(
            'NOTIFICATION_PROCESSOR_UNAVAILABLE',
        );
    }

    function options(settings) {
        return {
            ...settings,
            enabled: active && settings.enabled === true,
        };
    }

    return Object.freeze([
        createExpiredSessionCleanupJob(
            options(configuration.sessionCleanup),
        ),

        createExpiredAuthTokenCleanupJob(
            options(configuration.authTokenCleanup),
        ),

        createExpiredCartCleanupJob(
            options(configuration.cartCleanup),
        ),

        createExpiredInventoryReleaseJob({
            ...options(configuration.inventoryRelease),

            releaseExpiredReservations: resolvedInventoryReleaseAdapter,
        }),

        createNewsletterConfirmationCleanupJob(
            options(
                configuration.newsletterConfirmationCleanup,
            ),
        ),

        createNewsletterDeliveryRecoveryJob(
            options(
                configuration.newsletterDeliveryRecovery,
            ),
        ),

        createJobHistoryCleanupJob(
            options(configuration.historyCleanup),
        ),

        createPaymentReconciliationJob({
            ...options(configuration.paymentReconciliation),
            reconciliationService,
        }),

        createNotificationProcessingJob({
            ...options(configuration.notificationProcessing),
            processor: notificationProcessor,
        }),
    ]);
}


export function registerBackgroundJobDefinitions(
    registry,
    definitions,
) {
    if (
        !registry
        || typeof registry.register !== 'function'
        || typeof registry.get !== 'function'
        || typeof registry.remove !== 'function'
        || !Array.isArray(definitions)
    ) {
        throw registrationError(
            'JOB_REGISTRATION_INVALID',
        );
    }

    const names = new Set();

    for (const definition of definitions) {
        if (
            names.has(definition.name)
            || registry.get(definition.name)
        ) {
            throw registrationError(
                'JOB_DUPLICATE_REGISTRATION',
            );
        }

        names.add(definition.name);
    }

    const registered = [];

    try {
        for (const definition of definitions) {
            registry.register(definition);

            registered.push(definition.name);
        }
    } catch (error) {
        for (const name of registered.reverse()) {
            registry.remove(name);
        }

        throw error;
    }

    return Object.freeze([...registered]);
}


export default Object.freeze({
    buildBackgroundJobDefinitions,
    registerBackgroundJobDefinitions,
});
