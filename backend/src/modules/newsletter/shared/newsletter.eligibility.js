import {
    NEWSLETTER_CONSENT_POLICY,
} from '../newsletter.repository.js';

import {
    ELIGIBILITY_POLICY_VERSION,
} from './newsletter.constants.js';

export function evaluateSubscriberConsent(subscriber) {
    const reasons = [];

    if (!subscriber) {
        reasons.push('SUBSCRIBER_NOT_FOUND');
    } else {
        if (subscriber.status !== 'subscribed') {
            reasons.push('NOT_SUBSCRIBED');
        }

        if (!subscriber.subscribed_at) {
            reasons.push('SUBSCRIPTION_DATE_MISSING');
        }

        if (!subscriber.consent_accepted_at) {
            reasons.push('CONSENT_NOT_RECORDED');
        }

        if (!String(
            subscriber.privacy_policy_version ?? '',
        ).trim()) {
            reasons.push('PRIVACY_POLICY_VERSION_MISSING');
        }

        if (
            subscriber.consent_version
            !== NEWSLETTER_CONSENT_POLICY.VERSION
        ) {
            reasons.push('CONSENT_VERSION_MISMATCH');
        }

        if (!subscriber.unsubscribe_token_hash) {
            reasons.push('UNSUBSCRIBE_TOKEN_MISSING');
        }
    }

    return {
        consentEligible: reasons.length === 0,
        reasons,
        policyVersion: ELIGIBILITY_POLICY_VERSION,

        // Consent alone does not authorize delivery.
        suppressionChecked: false,
        deliveryEligible: false,
    };
}
