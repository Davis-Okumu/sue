import {
    createHmac,
} from 'node:crypto';

import {
    evaluateSubscriberConsent,
} from '../shared/newsletter.eligibility.js';

import {
    DELIVERY_CODES,
} from './delivery.constants.js';

export function createSuppressionAddressHash(
    email,
    key,
) {
    const normalized = String(email ?? '')
        .trim()
        .toLowerCase();

    if (
        !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/u
            .test(normalized)
        || normalized.length > 254
    ) {
        throw new TypeError('Invalid suppression address.');
    }

    if (
        !Buffer.isBuffer(key)
        || key.length < 32
    ) {
        throw new TypeError(
            'A valid suppression HMAC key is required.',
        );
    }

    return createHmac('sha256', key)
        .update(normalized, 'utf8')
        .digest('hex');
}

export async function evaluateDeliveryEligibility({
    subscriber,
    checkSuppression,
}) {
    const consent = evaluateSubscriberConsent(subscriber);

    if (!consent.consentEligible) {
        return {
            eligible: false,
            code: DELIVERY_CODES.CONSENT_REQUIRED,
            consentEligible: false,
            suppressionChecked: false,
            reasons: consent.reasons,
            policyVersion: consent.policyVersion,
        };
    }

    if (typeof checkSuppression !== 'function') {
        return {
            eligible: false,
            code: DELIVERY_CODES.SUPPRESSION_UNAVAILABLE,
            consentEligible: true,
            suppressionChecked: false,
            policyVersion: consent.policyVersion,
        };
    }

    let suppression;

    try {
        suppression = await checkSuppression(subscriber);
    } catch {
        suppression = null;
    }

    if (
        suppression?.checked !== true
        || typeof suppression.suppressed !== 'boolean'
    ) {
        return {
            eligible: false,
            code: DELIVERY_CODES.SUPPRESSION_UNAVAILABLE,
            consentEligible: true,
            suppressionChecked: false,
            policyVersion: consent.policyVersion,
        };
    }

    if (suppression.suppressed) {
        return {
            eligible: false,
            code: DELIVERY_CODES.SUPPRESSED,
            consentEligible: true,
            suppressionChecked: true,
            policyVersion: consent.policyVersion,
        };
    }

    return {
        eligible: true,
        code: null,
        consentEligible: true,
        suppressionChecked: true,
        policyVersion: consent.policyVersion,
    };
}
