import {
    CAMPAIGN_DELIVERY_ENABLED,
} from '../shared/newsletter.constants.js';

import {
    QUEUE_PREPARATION_ENABLED,
} from '../queue/queue.constants.js';

import {
    getCampaignDeliveryConfiguration,
} from '../delivery/delivery.config.js';

import {
    getCampaignWorkerStatus,
} from '../delivery/delivery.worker.js';

import {
    WEBHOOK_INGESTION_ENABLED,
} from '../webhooks/webhooks.service.js';

import {
    WEBHOOK_PROCESSOR_ENABLED,
} from '../webhooks/webhooks.processor.js';

/**
 * Deployment prerequisites remain explicitly false until
 * verified during platform integration.
 *
 * Environment variables alone must not bypass these guards.
 */
const DEPLOYMENT_PREREQUISITES = Object.freeze({
    migrationsVerified: false,
    databaseContractsVerified: false,
    runtimeContractsVerified: false,
    consentIntegrationVerified: false,
    suppressionKeyRingVerified: false,
    unsubscribeRecoveryVerified: false,
    originalRecipientIdentityVerified: false,
    providerIntegrationVerified: false,
    webhookRouteRegistered: false,
    schedulerRegistered: false,
    automationExecutionVerified: false,
});

function feature({
    installed = true,
    available = false,
    blockers = [],
} = {}) {
    return {
        installed,
        available,
        status: available
            ? 'available'
            : installed
                ? 'restricted'
                : 'unavailable',
        blockers,
    };
}

function collectBlockers(requirements) {
    return requirements
        .filter(requirement => !requirement.ready)
        .map(requirement => requirement.code);
}

export function getMarketingOperationalReadiness() {
    const configuration =
        getCampaignDeliveryConfiguration();

    const worker = getCampaignWorkerStatus();

    const prerequisites = DEPLOYMENT_PREREQUISITES;

    const databaseBlockers = collectBlockers([
        {
            ready: prerequisites.migrationsVerified,
            code: 'MIGRATIONS_NOT_VERIFIED',
        },
        {
            ready: prerequisites.databaseContractsVerified,
            code: 'DATABASE_CONTRACTS_NOT_VERIFIED',
        },
        {
            ready: prerequisites.runtimeContractsVerified,
            code: 'RUNTIME_CONTRACTS_NOT_VERIFIED',
        },
    ]);

    const approvalBlockers = [
        ...databaseBlockers,
        ...collectBlockers([
            {
                ready: QUEUE_PREPARATION_ENABLED,
                code: 'QUEUE_PREPARATION_DISABLED',
            },
            {
                ready: prerequisites.consentIntegrationVerified,
                code: 'CONSENT_INTEGRATION_REQUIRED',
            },
            {
                ready: prerequisites.suppressionKeyRingVerified,
                code: 'SUPPRESSION_KEY_RING_REQUIRED',
            },
        ]),
    ];

    const deliveryBlockers = [
        ...approvalBlockers,
        ...collectBlockers([
            {
                ready: CAMPAIGN_DELIVERY_ENABLED,
                code: 'CAMPAIGN_DELIVERY_DISABLED',
            },
            {
                ready: configuration.enabled === true,
                code: 'DELIVERY_CONFIGURATION_NOT_READY',
            },
            {
                ready: prerequisites.unsubscribeRecoveryVerified,
                code: 'UNSUBSCRIBE_RECOVERY_REQUIRED',
            },
            {
                ready: prerequisites.providerIntegrationVerified,
                code: 'PROVIDER_INTEGRATION_REQUIRED',
            },
            {
                ready: prerequisites.schedulerRegistered,
                code: 'SCHEDULER_INTEGRATION_REQUIRED',
            },
        ]),
    ];

    const webhookBlockers = [
        ...databaseBlockers,
        ...collectBlockers([
            {
                ready: WEBHOOK_INGESTION_ENABLED,
                code: 'WEBHOOK_INGESTION_DISABLED',
            },
            {
                ready: WEBHOOK_PROCESSOR_ENABLED,
                code: 'WEBHOOK_PROCESSOR_DISABLED',
            },
            {
                ready: prerequisites.webhookRouteRegistered,
                code: 'WEBHOOK_ROUTE_REQUIRED',
            },
            {
                ready:
                    prerequisites.originalRecipientIdentityVerified,
                code: 'ORIGINAL_RECIPIENT_IDENTITY_REQUIRED',
            },
            {
                ready: prerequisites.suppressionKeyRingVerified,
                code: 'SUPPRESSION_KEY_RING_REQUIRED',
            },
        ]),
    ];

    const automationBlockers = [
        ...deliveryBlockers,
        ...collectBlockers([
            {
                ready:
                    prerequisites.automationExecutionVerified,
                code: 'AUTOMATION_EXECUTION_NOT_VERIFIED',
            },
        ]),
    ];

    return {
        schemaVersion: 1,

        mode: 'development',

        operational: false,

        database: {
            verified: false,
            blockers: databaseBlockers,
        },

        features: {
            subscriberManagement: feature({
                blockers: databaseBlockers,
            }),

            templateManagement: feature({
                blockers: databaseBlockers,
            }),

            audienceManagement: feature({
                blockers: databaseBlockers,
            }),

            campaignManagement: feature({
                blockers: databaseBlockers,
            }),

            campaignApproval: feature({
                blockers: approvalBlockers,
            }),

            campaignScheduling: feature({
                blockers: deliveryBlockers,
            }),

            campaignDelivery: feature({
                blockers: deliveryBlockers,
            }),

            testEmail: feature({
                blockers: deliveryBlockers,
            }),

            campaignAnalytics: feature({
                blockers: databaseBlockers,
            }),

            webhookProcessing: feature({
                blockers: webhookBlockers,
            }),

            suppressionManagement: feature({
                blockers: [
                    ...databaseBlockers,
                    'SUPPRESSION_INTEGRATION_NOT_VERIFIED',
                ],
            }),

            automationExecution: feature({
                installed: false,
                blockers: automationBlockers,
            }),
        },

        provider: {
            name: 'resend',
            configured: configuration.configured === true,
            enabled: configuration.enabled === true,
            verified: false,
        },

        worker: {
            installed: Boolean(worker),
            enabled: false,
            schedulerRegistered: false,
        },

        privacy: {
            marketingConsentRequired: true,
            suppressionChecksRequired: true,
            unsubscribeRequired: true,
            engagementTrackingEnabled: false,
            inboxDeliveryVerified: false,
        },

        prerequisites: {
            ...prerequisites,
        },

        generatedAt: new Date().toISOString(),
    };
}

export function assertMarketingDeliveryReady() {
    const readiness = getMarketingOperationalReadiness();

    if (!readiness.features.campaignDelivery.available) {
        const error = new Error(
            'Newsletter marketing delivery is not operational.',
        );

        error.code = 'MARKETING_DELIVERY_NOT_READY';

        throw error;
    }

    return readiness;
}
