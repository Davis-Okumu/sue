import {
    evaluateDeliveryEligibility,
} from '../delivery/delivery.eligibility.js';

import {
    checkSuppressionWithinTransaction,
} from '../suppressions/suppressions.service.js';

export async function lockNewsletterSubscriber(
    connection,
    subscriberId,
) {
    if (!/^[1-9]\d{0,19}$/u.test(String(subscriberId))) {
        throw new TypeError('Invalid subscriber identifier.');
    }

    return connection.queryOne(`
        SELECT
            CAST(id AS CHAR) AS id,
            email,
            name,
            status,
            subscribed_at,
            unsubscribed_at,
            consent_accepted_at,
            privacy_policy_version,
            consent_version,
            unsubscribe_token_hash
        FROM newsletter_subscribers
        WHERE id = ?
        FOR UPDATE
    `, [subscriberId]);
}

export function createTransactionalSuppressionChecker(
    connection,
    {
        keys,
        completeKeyRingVerified = false,
    },
) {
    if (
        completeKeyRingVerified !== true
        || !Array.isArray(keys)
        || keys.length === 0
    ) {
        throw new Error('SUPPRESSION_CONFIGURATION_REQUIRED');
    }

    return subscriber =>
        checkSuppressionWithinTransaction(connection, {
            subscriberId: subscriber.id,
            email: subscriber.email,
            keys,
            completeKeyRingVerified,
        });
}

export async function verifySubscriberConsentWithinTransaction(
    connection,
    {
        subscriberId,
        keys,
        completeKeyRingVerified = false,
    },
) {
    const subscriber = await lockNewsletterSubscriber(
        connection,
        subscriberId,
    );

    const checkSuppression =
        createTransactionalSuppressionChecker(
            connection,
            {
                keys,
                completeKeyRingVerified,
            },
        );

    const eligibility = await evaluateDeliveryEligibility({
        subscriber,
        checkSuppression,
    });

    return {
        ...eligibility,
        subscriberId: subscriber?.id ?? null,
        consentVersion: subscriber?.consent_version ?? null,
        consentAcceptedAt:
            subscriber?.consent_accepted_at ?? null,
        privacyPolicyVersion:
            subscriber?.privacy_policy_version ?? null,
    };
}
