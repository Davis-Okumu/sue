/* =========================================================
   SUE - Newsletter Delivery Recovery

   File:
   src/modules/newsletter/newsletter.delivery-recovery.js
========================================================= */

import {
    queryMany,
    queryOne,
} from '../../config/database.js';

import {
    sendEmail,
    getEmailServiceAvailability,
} from '../../services/email/email.service.js';

import {
    getNewsletterIntegrationStatus,
    createNewsletterWelcomeEmail,
} from './newsletter.integration.js';

import {
    getNewsletterTokenSecurityStatus,
    hashRecoverableNewsletterToken,
} from './newsletter.token-security.js';

import {
    recoverNewsletterUnsubscribeToken,
    recordNewsletterWelcomeAttempt,
    recordNewsletterWelcomeResult,
} from './newsletter.token-recovery.js';


/* =========================================================
   1. RECOVERY POLICY
========================================================= */

export const NEWSLETTER_DELIVERY_RECOVERY_LIMITS =
    Object.freeze({
        DEFAULT_BATCH_SIZE: 25,

        MAX_BATCH_SIZE: 100,

        MAX_ATTEMPTS: 5,

        INITIAL_DELAY_SECONDS: 900,

        MAX_RECOVERY_AGE_HOURS: 23,
    });


const LIMITS =
    NEWSLETTER_DELIVERY_RECOVERY_LIMITS;


export const NEWSLETTER_DELIVERY_RECOVERY_CODES =
    Object.freeze({
        UNAVAILABLE:
            'NEWSLETTER_DELIVERY_RECOVERY_UNAVAILABLE',

        SKIPPED:
            'NEWSLETTER_DELIVERY_RECOVERY_SKIPPED',

        ACCEPTED:
            'NEWSLETTER_DELIVERY_ACCEPTED',

        FAILED:
            'NEWSLETTER_DELIVERY_FAILED',
    });


/* =========================================================
   2. CONFIGURATION VALIDATION
========================================================= */

function normalizeInteger(
    value,
    minimum,
    maximum,
    field,
) {
    if (
        !Number.isSafeInteger(value)
        || value < minimum
        || value > maximum
    ) {
        throw new TypeError(
            `Invalid newsletter recovery configuration: ${field}.`,
        );
    }

    return value;
}


function normalizeSubscriberId(value) {
    const id = String(value ?? '');

    if (!/^[1-9][0-9]{0,19}$/u.test(id)) {
        throw new TypeError(
            'Invalid newsletter subscriber identifier.',
        );
    }

    return id;
}


function assertExecutionContext(context) {
    if (
        !context
        || typeof context.throwIfCancelled !== 'function'
        || typeof context.assertLockOwnership !== 'function'
    ) {
        throw new TypeError(
            'Persistent job execution context required.',
        );
    }

    context.throwIfCancelled();
}


/* =========================================================
   3. RECOVERY READINESS
========================================================= */

export function getNewsletterDeliveryRecoveryStatus() {
    const integration =
        getNewsletterIntegrationStatus();

    const email =
        getEmailServiceAvailability();

    const security =
        getNewsletterTokenSecurityStatus();

    const available =
        integration.enabled === true
        && integration.emailProviderReady === true
        && Boolean(integration.frontendOrigin)
        && email.available === true
        && security.available === true;

    return {
        available,

        newsletterEnabled:
            integration.enabled === true,

        emailReady:
            email.available === true,

        encryptionReady:
            security.available === true,

        frontendOriginReady:
            Boolean(integration.frontendOrigin),
    };
}


/* =========================================================
   4. RECOVERY CANDIDATE SELECTION

   Only currently subscribed recipients with valid
   consent and matching unsubscribe token hashes
   may be selected.

   Accepted and cancelled deliveries are excluded.
========================================================= */

export async function listNewsletterRecoveryCandidates({
    limit = LIMITS.DEFAULT_BATCH_SIZE,
} = {}) {
    const batchSize = normalizeInteger(
        limit,
        1,
        LIMITS.MAX_BATCH_SIZE,
        'limit',
    );

    const rows = await queryMany(
        `
            SELECT
                r.subscriber_id,
                r.token_hash,
                r.welcome_attempt_count

            FROM newsletter_token_recovery r

            INNER JOIN newsletter_subscribers s
                ON s.id = r.subscriber_id

            WHERE s.status = 'subscribed'

              AND s.unsubscribe_token_hash =
                  r.token_hash

              AND s.consent_accepted_at IS NOT NULL

              AND s.privacy_policy_version IS NOT NULL

              AND s.consent_version =
                  'newsletter-email-v1'

              AND r.welcome_status IN (
                  'pending',
                  'failed'
              )

              AND r.welcome_attempt_count < ?

              AND r.created_at >= DATE_SUB(
                  CURRENT_TIMESTAMP,
                  INTERVAL ? HOUR
              )

              AND (
                  (
                      r.welcome_last_attempt_at IS NULL

                      AND r.created_at <= DATE_SUB(
                          CURRENT_TIMESTAMP,
                          INTERVAL 15 MINUTE
                      )
                  )

                  OR

                  (
                      r.welcome_last_attempt_at IS NOT NULL

                      AND TIMESTAMPDIFF(
                          SECOND,
                          r.welcome_last_attempt_at,
                          CURRENT_TIMESTAMP
                      ) >= CASE
                          WHEN r.welcome_attempt_count <= 1
                              THEN 900
                          WHEN r.welcome_attempt_count = 2
                              THEN 1800
                          WHEN r.welcome_attempt_count = 3
                              THEN 3600
                          ELSE 7200
                      END
                  )
              )

            ORDER BY
                r.welcome_last_attempt_at ASC,
                r.subscriber_id ASC

            LIMIT ?
        `,
        [
            LIMITS.MAX_ATTEMPTS,

            LIMITS.MAX_RECOVERY_AGE_HOURS,

            batchSize,
        ],
    );

    return rows.map((row) => ({
        subscriberId:
            normalizeSubscriberId(
                row.subscriber_id,
            ),

        tokenHash:
            row.token_hash,

        attemptCount:
            Number(row.welcome_attempt_count),
    }));
}


/* =========================================================
   5. CURRENT RECIPIENT ELIGIBILITY
========================================================= */

async function getEligibleRecipient(
    subscriberId,
    tokenHash,
) {
    return queryOne(
        `
            SELECT
                s.id,
                s.email,
                s.name

            FROM newsletter_subscribers s

            INNER JOIN newsletter_token_recovery r
                ON r.subscriber_id = s.id

            WHERE s.id = ?

              AND s.status = 'subscribed'

              AND s.unsubscribe_token_hash = ?

              AND r.token_hash = ?

              AND s.consent_accepted_at IS NOT NULL

              AND s.privacy_policy_version IS NOT NULL

              AND s.consent_version =
                  'newsletter-email-v1'

              AND r.welcome_status IN (
                  'pending',
                  'failed'
              )

            LIMIT 1
        `,
        [
            subscriberId,
            tokenHash,
            tokenHash,
        ],
    );
}


/* =========================================================
   6. STABLE DELIVERY IDENTIFIER

   Never use a raw unsubscribe token as an
   email provider idempotency key.
========================================================= */

export function createNewsletterWelcomeDeliveryKey(
    subscriberId,
    tokenHash,
) {
    const id =
        normalizeSubscriberId(subscriberId);

    if (
        typeof tokenHash !== 'string'
        || !/^[a-f0-9]{64}$/u.test(tokenHash)
    ) {
        throw new TypeError(
            'Invalid newsletter token fingerprint.',
        );
    }

    return `newsletter-welcome:${id}:${tokenHash}`;
}


/* =========================================================
   7. SINGLE DELIVERY RECOVERY
========================================================= */

export async function recoverNewsletterWelcomeDelivery(
    candidate,
    context,
) {
    assertExecutionContext(context);

    const subscriberId =
        normalizeSubscriberId(
            candidate.subscriberId,
        );

    const tokenHash =
        candidate.tokenHash;

    const readiness =
        getNewsletterDeliveryRecoveryStatus();

    if (!readiness.available) {
        return {
            accepted: false,
            skipped: true,
        };
    }

    await context.assertLockOwnership();

    context.throwIfCancelled();

    const recipient =
        await getEligibleRecipient(
            subscriberId,
            tokenHash,
        );

    if (!recipient) {
        return {
            accepted: false,
            skipped: true,
        };
    }

    const unsubscribeToken =
        await recoverNewsletterUnsubscribeToken(
            subscriberId,
        );

    if (
        !unsubscribeToken
        || hashRecoverableNewsletterToken(
            unsubscribeToken,
        ) !== tokenHash
    ) {
        return {
            accepted: false,
            skipped: true,
        };
    }

    const integration =
        getNewsletterIntegrationStatus();

    const message =
        createNewsletterWelcomeEmail(
            {
                email: recipient.email,

                name: recipient.name,

                unsubscribeToken,
            },
            {
                frontendOrigin:
                    integration.frontendOrigin,
            },
        );

    const idempotencyKey =
        createNewsletterWelcomeDeliveryKey(
            subscriberId,
            tokenHash,
        );

    context.throwIfCancelled();

    await context.assertLockOwnership();

    const attempt =
        await recordNewsletterWelcomeAttempt({
            subscriberId,
            tokenHash,
        });

    if (attempt?.recorded !== true) {
        return {
            accepted: false,
            skipped: true,
        };
    }

    let accepted = false;

    try {
        context.throwIfCancelled();

        const currentRecipient =
            await getEligibleRecipient(
                subscriberId,
                tokenHash,
            );

        if (
            currentRecipient
            && currentRecipient.email === recipient.email
            && currentRecipient.name === recipient.name
        ) {
            await context.assertLockOwnership();

            context.throwIfCancelled();

            const delivery = await sendEmail({
                ...message,
                idempotencyKey,
            });

            accepted =
                delivery?.accepted === true;
        }
    } finally {
        await recordNewsletterWelcomeResult({
            subscriberId,

            tokenHash,

            accepted,
        });
    }

    return {
        accepted,

        skipped: false,
    };
}


/* =========================================================
   8. BATCH DELIVERY RECOVERY
========================================================= */

export async function recoverNewsletterWelcomeBatch(
    context,
) {
    assertExecutionContext(context);

    const readiness =
        getNewsletterDeliveryRecoveryStatus();

    if (!readiness.available) {
        return {
            completed: false,

            unavailable: true,

            scanned: 0,

            accepted: 0,

            failed: 0,

            skipped: 0,
        };
    }

    await context.assertLockOwnership();

    const candidates =
        await listNewsletterRecoveryCandidates({
            limit: context.batchSize,
        });

    const result = {
        completed: true,

        unavailable: false,

        scanned: 0,

        accepted: 0,

        failed: 0,

        skipped: 0,
    };

    for (const candidate of candidates) {
        context.throwIfCancelled();

        await context.assertLockOwnership();

        result.scanned += 1;

        const delivery =
            await recoverNewsletterWelcomeDelivery(
                candidate,
                context,
            );

        if (delivery.skipped) {
            result.skipped += 1;
        } else if (delivery.accepted) {
            result.accepted += 1;
        } else {
            result.failed += 1;
        }

        context.throwIfCancelled();
    }

    return result;
}


export default Object.freeze({
    getNewsletterDeliveryRecoveryStatus,

    listNewsletterRecoveryCandidates,

    createNewsletterWelcomeDeliveryKey,

    recoverNewsletterWelcomeDelivery,

    recoverNewsletterWelcomeBatch,
});
