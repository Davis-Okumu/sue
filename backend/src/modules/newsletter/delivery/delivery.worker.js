import {
    getCampaignDeliveryConfiguration,
} from './delivery.config.js';

import {
    prepareDeliveryMessage,
} from './delivery.service.js';

import {
    beginDeliveryAttempt,
    markSubmissionStarted,
    completeDeliveryAttempt,
} from './delivery-attempts.service.js';

import {
    submitPreparedMessage,
} from './delivery.transport.js';

// Remains disabled until token recovery, transaction-scoped
// suppression checks and scheduler integration are verified.
const WORKER_INTEGRATION_READY = false;

export function getCampaignWorkerStatus() {
    const configuration = getCampaignDeliveryConfiguration();

    return {
        enabled: configuration.enabled && WORKER_INTEGRATION_READY,
        integrationReady: WORKER_INTEGRATION_READY,
        attemptPersistenceAvailable: true,
        providerTransportAvailable: true,
        automaticUncertainRetry: false,
    };
}

export async function processClaimedDelivery({
    claim,
    resolveUnsubscribeToken,
    verifyCurrentConsent,
    checkSuppression,
}) {
    if (!getCampaignWorkerStatus().enabled) {
        return {
            processed: false,
            code: 'CAMPAIGN_WORKER_DISABLED',
        };
    }

    if (
        typeof resolveUnsubscribeToken !== 'function'
        || typeof verifyCurrentConsent !== 'function'
        || typeof checkSuppression !== 'function'
    ) {
        throw new Error('DELIVERY_DEPENDENCIES_REQUIRED');
    }

    const unsubscribeToken = await resolveUnsubscribeToken(
        claim.deliveryId,
    );

    const prepared = await prepareDeliveryMessage({
        deliveryId: claim.deliveryId,
        unsubscribeToken,
        checkSuppression,
    });

    const consent = await verifyCurrentConsent(claim);

    if (
        consent?.eligible !== true
        || consent?.suppressionChecked !== true
    ) {
        return {
            processed: false,
            code: 'DELIVERY_CONSENT_NOT_VERIFIED',
        };
    }

    const attempt = await beginDeliveryAttempt(claim, consent);

    let submissionRecorded = false;
    let outcome;

    try {
        const latestConsent = await verifyCurrentConsent(claim);

        if (
            latestConsent?.eligible !== true
            || latestConsent?.suppressionChecked !== true
            || latestConsent.consentVersion !== consent.consentVersion
        ) {
            outcome = {
                status: 'aborted',
                code: 'DELIVERY_CONSENT_CHANGED',
            };
        } else {
            await markSubmissionStarted(claim, attempt.id);

            submissionRecorded = true;

            outcome = await submitPreparedMessage({
                message: prepared.message,
                idempotencyKey: attempt.idempotencyKey,
                authorization: {
                    submissionRecorded: true,
                    consentVerified: true,
                    leaseVerified: true,
                },
            });

            if (outcome.status === 'aborted') {
                outcome = {
                    status: 'uncertain',
                    code: 'SUBMISSION_STATE_UNCONFIRMED',
                };
            }
        }
    } catch {
        outcome = submissionRecorded
            ? {
                status: 'uncertain',
                code: 'SUBMISSION_STATE_UNCONFIRMED',
            }
            : {
                status: 'aborted',
                code: 'DELIVERY_PREPARATION_FAILED',
            };
    }

    const result = await completeDeliveryAttempt(
        claim,
        attempt.id,
        outcome,
    );

    return {
        processed: true,
        ...result,
    };
}
