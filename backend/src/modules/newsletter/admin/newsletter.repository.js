import {
    queryOne,
    queryMany,
    withTransaction,
} from '../../../config/database.js';

import {
    findNewsletterSubscriberById,
    listNewsletterSubscribers,
    getNewsletterStatistics,
    NEWSLETTER_CONSENT_POLICY,
} from '../newsletter.repository.js';

import {
    getNewsletterWelcomeStatus,
} from '../newsletter.token-recovery.js';

import { ApiError } from '../../../utils/api-error.js';

function normalizeCount(value) {
    const count = Number(value ?? 0);

    if (!Number.isSafeInteger(count) || count < 0) {
        throw new ApiError(
            500,
            'Invalid newsletter statistics.',
            {
                code: 'ADMIN_NEWSLETTER_INVALID_COUNT',
                expose: false,
            },
        );
    }

    return count;
}

export async function getAdminNewsletterOverview() {
    const statistics = await getNewsletterStatistics();

    const consent = await queryOne(
        `
            SELECT
                COUNT(*) AS eligible
            FROM newsletter_subscribers
            WHERE status = 'subscribed'
              AND subscribed_at IS NOT NULL
              AND consent_accepted_at IS NOT NULL
              AND privacy_policy_version IS NOT NULL
              AND privacy_policy_version <> ''
              AND consent_version = ?
        `,
        [NEWSLETTER_CONSENT_POLICY.VERSION],
    );

    const eligible = normalizeCount(consent?.eligible);

    return {
        ...statistics,
        eligibleSubscribers: eligible,
        consentVersion: NEWSLETTER_CONSENT_POLICY.VERSION,
    };
}

export async function listAdminNewsletterSubscribers(options) {
    return listNewsletterSubscribers(options);
}

export async function findAdminNewsletterSubscriber(id) {
    return findNewsletterSubscriberById(id);
}

export async function findAdminNewsletterDelivery(id) {
    return getNewsletterWelcomeStatus(id);
}

export async function exportAdminNewsletterSubscribers({
    limit,
    afterId = '0',
}) {
    const rows = await queryMany(
        `
            SELECT
                id,
                email,
                name,
                subscribed_at,
                consent_accepted_at,
                privacy_policy_version,
                consent_version
            FROM newsletter_subscribers
            WHERE status = 'subscribed'
              AND subscribed_at IS NOT NULL
              AND consent_accepted_at IS NOT NULL
              AND privacy_policy_version IS NOT NULL
              AND privacy_policy_version <> ''
              AND consent_version = ?
              AND id > ?
            ORDER BY id ASC
            LIMIT ?
        `,
        [
            NEWSLETTER_CONSENT_POLICY.VERSION,
            afterId,
            limit + 1,
        ],
    );

    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit);

    return {
        items: items.map((row) => ({
            id: String(row.id),
            email: row.email,
            name: row.name ?? '',
            subscribedAt: row.subscribed_at,
            consentAcceptedAt: row.consent_accepted_at,
            privacyPolicyVersion: row.privacy_policy_version,
            consentVersion: row.consent_version,
        })),

        hasMore,

        nextCursor:
            hasMore && items.length
                ? String(items[items.length - 1].id)
                : null,
    };
}

export async function unsubscribeAdminNewsletterSubscriber(id) {
    return withTransaction(
        async (transaction) => {
            const subscriber = await transaction.queryOne(
                `
                    SELECT id, status
                    FROM newsletter_subscribers
                    WHERE id = ?
                    FOR UPDATE
                `,
                [id],
            );

            if (!subscriber) {
                throw ApiError.notFound(
                    'Newsletter subscriber not found.',
                    'NEWSLETTER_SUBSCRIBER_NOT_FOUND',
                );
            }

            const changed =
                subscriber.status !== 'unsubscribed';

            if (changed) {
                await transaction.execute(
                    `
                        UPDATE newsletter_subscribers
                        SET
                            status = 'unsubscribed',
                            unsubscribed_at = CURRENT_TIMESTAMP,
                            confirmation_token_hash = NULL,
                            confirmation_expires_at = NULL,
                            unsubscribe_token_hash = NULL,
                            updated_at = CURRENT_TIMESTAMP
                        WHERE id = ?
                    `,
                    [id],
                );
            } else {
                await transaction.execute(
                    `
                        UPDATE newsletter_subscribers
                        SET
                            confirmation_token_hash = NULL,
                            confirmation_expires_at = NULL,
                            unsubscribe_token_hash = NULL
                        WHERE id = ?
                          AND (
                              confirmation_token_hash IS NOT NULL
                              OR confirmation_expires_at IS NOT NULL
                              OR unsubscribe_token_hash IS NOT NULL
                          )
                    `,
                    [id],
                );
            }

            /*
             * Remove all recovery material belonging to
             * this subscriber, including stale records.
             *
             * The subscriber lock and transaction ensure
             * that status and recovery cleanup are atomic.
             */

            await transaction.execute(
                `
                    DELETE FROM newsletter_token_recovery
                    WHERE subscriber_id = ?
                `,
                [id],
            );

            return {
                id: String(id),
                accepted: true,
                changed,
                status: 'unsubscribed',
            };
        },
        {
            isolationLevel: 'READ COMMITTED',
        },
    );
}
