import {
    getCampaignDeliveryConfiguration,
    getCampaignDeliveryStatus,
} from './delivery.config.js';

import {
    DELIVERY_CODES,
    DELIVERY_OUTCOMES,
} from './delivery.constants.js';

import {
    createDeliveryOutcome,
} from './delivery.provider.js';

import {
    createSuppressionAddressHash,
    evaluateDeliveryEligibility,
} from './delivery.eligibility.js';

import {
    personalizeCampaignMessage,
} from './delivery.personalization.js';

import * as repository from './delivery.repository.js';

export function getDeliveryInfrastructureStatus() {
    return {
        ...getCampaignDeliveryStatus(),
        personalizationAvailable: true,
        consentEvaluationAvailable: true,
        suppressionRepositoryAvailable: true,
        deliveryAttemptPersistenceIntegrated: false,
        testEmailAvailable: false,
        campaignSendingAvailable: false,
    };
}

export function createSuppressionChecker({
    keys,
    completeKeyRingVerified = false,
}) {
    if (
        completeKeyRingVerified !== true
        || !Array.isArray(keys)
        || keys.length === 0
        || keys.length > 20
    ) {
        throw new TypeError(
            'A complete verified suppression key ring is required.',
        );
    }

    const versions = new Set();

    const keyRing = keys.map((entry) => {
        if (
            !Number.isSafeInteger(entry.keyVersion)
            || entry.keyVersion < 1
            || entry.keyVersion > 65535
            || versions.has(entry.keyVersion)
            || !Buffer.isBuffer(entry.key)
            || entry.key.length < 32
        ) {
            throw new TypeError(
                'Invalid suppression key configuration.',
            );
        }

        versions.add(entry.keyVersion);

        return {
            keyVersion: entry.keyVersion,
            key: Buffer.from(entry.key),
        };
    });

    return async function checkSuppression(subscriber) {
        const addressHashes = keyRing.map((entry) => ({
            keyVersion: entry.keyVersion,
            hash: createSuppressionAddressHash(
                subscriber.email,
                entry.key,
            ),
        }));

        const rows = await repository.findActiveSuppressions({
            subscriberId: subscriber.id,
            addressHashes,
        });

        if (!Array.isArray(rows)) {
            throw new Error('Invalid suppression query result.');
        }

        return {
            checked: true,
            suppressed: rows.length > 0,
        };
    };
}

export async function inspectDeliveryEligibility({
    deliveryId,
    checkSuppression,
}) {
    const subscriber =
        await repository.findDeliverySubscriber(deliveryId);

    return evaluateDeliveryEligibility({
        subscriber,
        checkSuppression,
    });
}

export async function prepareDeliveryMessage({
    deliveryId,
    unsubscribeToken,
    checkSuppression,
}) {
    const configuration =
        getCampaignDeliveryConfiguration();

    if (!configuration.configured) {
        throw new Error(DELIVERY_CODES.CONFIGURATION);
    }

    const delivery =
        await repository.findDelivery(deliveryId);

    if (!delivery || delivery.status !== 'processing') {
        throw new Error(DELIVERY_CODES.QUEUE_REQUIRED);
    }

    const campaign =
        await repository.findDeliveryCampaign(deliveryId);

    if (!campaign || campaign.status !== 'sending') {
        throw new Error(DELIVERY_CODES.CAMPAIGN_UNAVAILABLE);
    }

    if (
        campaign.senderName !== configuration.senderName
        || campaign.senderEmail !== configuration.senderEmail
        || (campaign.replyToEmail ?? null)
            !== configuration.replyToEmail
    ) {
        throw new Error(DELIVERY_CODES.CONFIGURATION);
    }

    const subscriber =
        await repository.findDeliverySubscriber(deliveryId);

    const eligibility = await evaluateDeliveryEligibility({
        subscriber,
        checkSuppression,
    });

    if (!eligibility.eligible) {
        throw new Error(eligibility.code);
    }

    if (!unsubscribeToken) {
        throw new Error(DELIVERY_CODES.TOKEN_UNAVAILABLE);
    }

    const message = personalizeCampaignMessage({
        rendered: {
            subject: campaign.subject,
            html: campaign.html,
            text: campaign.text,
        },
        subscriber,
        unsubscribeToken,
        configuration,
    });

    // Preparation is not authorization to submit.
    // The future worker must recheck lease ownership,
    // campaign state and eligibility before submission.
    return {
        message,
        eligibility,
        deliveryAuthorized: false,
    };
}

export async function processCampaignDelivery() {
    return createDeliveryOutcome({
        outcome: DELIVERY_OUTCOMES.ABORTED,
        code: DELIVERY_CODES.QUEUE_REQUIRED,
    });
}

export async function sendCampaignTestEmail() {
    return createDeliveryOutcome({
        outcome: DELIVERY_OUTCOMES.ABORTED,
        code: DELIVERY_CODES.DISABLED,
    });
}
