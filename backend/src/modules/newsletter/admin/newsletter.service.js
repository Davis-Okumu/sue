import { ApiError } from '../../../utils/api-error.js';

import {
    serializeNewsletterSubscriber,
    serializeNewsletterSubscriberList,
} from '../newsletter.controller.js';

import {
    NEWSLETTER_CONSENT_POLICY,
} from '../newsletter.repository.js';

import {
    getAdminNewsletterOverview,
    listAdminNewsletterSubscribers,
    findAdminNewsletterSubscriber,
    findAdminNewsletterDelivery,
    exportAdminNewsletterSubscribers,
    unsubscribeAdminNewsletterSubscriber,
} from './newsletter.repository.js';

function addConsentEligibility(subscriber) {
    const result = serializeNewsletterSubscriber(subscriber);

    return {
        ...result,

        consentRecorded: Boolean(
            result.consentAcceptedAt
            && result.privacyPolicyVersion
            && result.consentVersion,
        ),

        eligibleForMarketing: Boolean(
            result.status === 'subscribed'
            && result.subscribedAt
            && result.consentAcceptedAt
            && result.privacyPolicyVersion
            && result.consentVersion
                === NEWSLETTER_CONSENT_POLICY.VERSION,
        ),
    };
}

export async function getNewsletterOverview() {
    return getAdminNewsletterOverview();
}

export async function getNewsletterSubscribers(options) {
    const result =
        await listAdminNewsletterSubscribers(options);

    const serialized =
        serializeNewsletterSubscriberList(result);

    return {
        items: result.items.map(addConsentEligibility),
        pagination: serialized.pagination,
    };
}

export async function getNewsletterSubscriber(id) {
    const subscriber =
        await findAdminNewsletterSubscriber(id);

    if (!subscriber) {
        throw ApiError.notFound(
            'Newsletter subscriber not found.',
            'NEWSLETTER_SUBSCRIBER_NOT_FOUND',
        );
    }

    return addConsentEligibility(subscriber);
}

export async function getNewsletterSubscriberDelivery(id) {
    const subscriber =
        await getNewsletterSubscriber(id);

    const delivery =
        await findAdminNewsletterDelivery(id);

    return {
        subscriberId: subscriber.id,

        subscriptionStatus: subscriber.status,

        welcomeDelivery: delivery
            ? {
                status: delivery.status,
                attemptCount: delivery.attemptCount,
                lastAttemptAt: delivery.lastAttemptAt,
                acceptedAt: delivery.acceptedAt,
            }
            : null,

        deliveryRecordAvailable: Boolean(delivery),

        inboxDeliveryVerified: false,
    };
}

/*
 * CSV formula-injection protection.
 *
 * Quote all fields and neutralize spreadsheet formulas.
 * Preserve ordinary email addresses and subscriber names.
 */

function csvCell(value) {
    let text = value === null || value === undefined
        ? ''
        : String(value);

    if (/^[\s\uFEFF]*[=+\-@]/u.test(text)
        || /^[\t\r\n]/u.test(text)) {
        text = "'" + text;
    }

    return '"' + text.replace(/"/gu, '""') + '"';
}

export async function exportNewsletterSubscribers(options) {
    const result =
        await exportAdminNewsletterSubscribers(options);

    const columns = [
        'id',
        'email',
        'name',
        'subscribedAt',
        'consentAcceptedAt',
        'privacyPolicyVersion',
        'consentVersion',
    ];

    const lines = [
        columns.map(csvCell).join(','),
    ];

    for (const subscriber of result.items) {
        lines.push(
            columns
                .map((column) => csvCell(subscriber[column]))
                .join(','),
        );
    }

    return {
        csv: '\uFEFF' + lines.join('\r\n') + '\r\n',

        count: result.items.length,

        hasMore: result.hasMore,

        nextCursor: result.nextCursor,
    };
}

export async function unsubscribeNewsletterSubscriber(id) {
    return unsubscribeAdminNewsletterSubscriber(id);
}
