/* =========================================================
   SUE - Newsletter Token Recovery

   File:
   src/modules/newsletter/newsletter.token-recovery.js
========================================================= */

import {
    queryOne,
    executeMutation,
} from '../../config/database.js';

import {
    encryptNewsletterUnsubscribeToken,
    decryptNewsletterUnsubscribeToken,
    getNewsletterTokenSecurityStatus,
} from './newsletter.token-security.js';


/* =========================================================
   1. CONSTANTS
========================================================= */

export const NEWSLETTER_RECOVERY_TABLE =
    'newsletter_token_recovery';

export const NEWSLETTER_WELCOME_STATUSES =
    Object.freeze({
        PENDING: 'pending',
        ACCEPTED: 'accepted',
        FAILED: 'failed',
        CANCELLED: 'cancelled',
    });


/* =========================================================
   2. INPUT NORMALIZATION
========================================================= */

function normalizeSubscriberId(value) {
    const id = String(value ?? '');

    if (
        !/^[1-9][0-9]{0,19}$/u.test(id)
        || BigInt(id) > 18446744073709551615n
    ) {
        throw new TypeError(
            'Invalid newsletter subscriber identifier.',
        );
    }

    return id;
}


function normalizeTokenHash(value) {
    if (
        typeof value !== 'string'
        || !/^[a-f0-9]{64}$/u.test(value)
    ) {
        throw new TypeError(
            'Invalid newsletter unsubscribe token hash.',
        );
    }

    return value;
}


function affectedRows(result) {
    const mutation =
        Array.isArray(result)
            ? result[0]
            : result;

    const count =
        Number(mutation?.affectedRows);

    if (
        !Number.isSafeInteger(count)
        || count < 0
    ) {
        throw new Error(
            'Invalid newsletter recovery mutation result.',
        );
    }

    return count;
}


/* =========================================================
   3. TRANSACTIONAL TOKEN PERSISTENCE

   Must be called inside the same transaction that
   confirms the subscriber and stores the token hash.
========================================================= */

export async function persistNewsletterTokenRecovery(
    transaction,
    input,
) {
    if (
        !transaction
        || typeof transaction.execute !== 'function'
        || typeof transaction.queryOne !== 'function'
    ) {
        throw new TypeError(
            'A database transaction is required.',
        );
    }

    if (
        !getNewsletterTokenSecurityStatus().available
    ) {
        throw new Error(
            'Newsletter token security is unavailable.',
        );
    }

    const subscriberId =
        normalizeSubscriberId(input.subscriberId);

    const tokenHash =
        normalizeTokenHash(input.unsubscribeTokenHash);

    const subscriber =
        await transaction.queryOne(
            `
                SELECT id
                FROM newsletter_subscribers
                WHERE id = ?
                  AND status = 'subscribed'
                  AND unsubscribe_token_hash = ?
                  AND consent_accepted_at IS NOT NULL
                  AND privacy_policy_version IS NOT NULL
                  AND consent_version = 'newsletter-email-v1'
                LIMIT 1
                FOR UPDATE
            `,
            [
                subscriberId,
                tokenHash,
            ],
        );

    if (!subscriber) {
        throw new Error(
            'Subscriber is not eligible for token recovery.',
        );
    }

    const encrypted =
        encryptNewsletterUnsubscribeToken({
            subscriberId,
            token: input.unsubscribeToken,
            tokenHash,
        });

    await transaction.execute(
        `
            INSERT INTO newsletter_token_recovery (
                subscriber_id,
                token_hash,
                encryption_version,
                encryption_key_id,
                encryption_iv,
                encryption_auth_tag,
                encrypted_token,
                welcome_status,
                welcome_attempt_count,
                welcome_last_attempt_at,
                welcome_accepted_at
            )
            VALUES (
                ?, ?, ?, ?, ?, ?, ?,
                'pending', 0, NULL, NULL
            )
            ON DUPLICATE KEY UPDATE
                token_hash = VALUES(token_hash),
                encryption_version = VALUES(encryption_version),
                encryption_key_id = VALUES(encryption_key_id),
                encryption_iv = VALUES(encryption_iv),
                encryption_auth_tag = VALUES(encryption_auth_tag),
                encrypted_token = VALUES(encrypted_token),
                welcome_status = 'pending',
                welcome_attempt_count = 0,
                welcome_last_attempt_at = NULL,
                welcome_accepted_at = NULL
        `,
        [
            subscriberId,
            tokenHash,
            encrypted.version,
            encrypted.keyId,
            encrypted.iv,
            encrypted.authTag,
            encrypted.ciphertext,
        ],
    );

    return {
        persisted: true,
        subscriberId,
    };
}


/* =========================================================
   4. RECOVER ACTIVE SUBSCRIBER TOKEN

   Never expose this operation through public API routes.
========================================================= */

export async function recoverNewsletterUnsubscribeToken(
    subscriberId,
) {
    const id =
        normalizeSubscriberId(subscriberId);

    const row = await queryOne(
        `
            SELECT
                s.id,
                s.unsubscribe_token_hash,
                r.encryption_version,
                r.encryption_key_id,
                r.encryption_iv,
                r.encryption_auth_tag,
                r.encrypted_token

            FROM newsletter_subscribers AS s

            INNER JOIN newsletter_token_recovery AS r
                ON r.subscriber_id = s.id
                AND r.token_hash = s.unsubscribe_token_hash

            WHERE s.id = ?
              AND s.status = 'subscribed'
              AND s.consent_accepted_at IS NOT NULL
              AND s.privacy_policy_version IS NOT NULL
              AND s.consent_version = 'newsletter-email-v1'
              AND r.welcome_status <> 'cancelled'

            LIMIT 1
        `,
        [id],
    );

    if (!row) {
        return null;
    }

    return decryptNewsletterUnsubscribeToken({
        subscriberId: String(row.id),

        tokenHash:
            row.unsubscribe_token_hash,

        encrypted: {
            version:
                row.encryption_version,

            keyId:
                row.encryption_key_id,

            iv:
                row.encryption_iv,

            authTag:
                row.encryption_auth_tag,

            ciphertext:
                row.encrypted_token,
        },
    });
}


/* =========================================================
   5. RECORD WELCOME DELIVERY ATTEMPT

   The token hash prevents stale delivery results from
   updating a newer subscription.
========================================================= */

export async function recordNewsletterWelcomeAttempt({
    subscriberId,
    tokenHash,
}) {
    const result = await executeMutation(
        `
            UPDATE newsletter_token_recovery AS r

            INNER JOIN newsletter_subscribers AS s
                ON s.id = r.subscriber_id
                AND s.unsubscribe_token_hash = r.token_hash

            SET
                r.welcome_attempt_count =
                    r.welcome_attempt_count + 1,

                r.welcome_last_attempt_at =
                    CURRENT_TIMESTAMP

            WHERE r.subscriber_id = ?
              AND r.token_hash = ?
              AND r.welcome_status IN (
                  'pending',
                  'failed'
              )
              AND s.status = 'subscribed'
        `,
        [
            normalizeSubscriberId(subscriberId),
            normalizeTokenHash(tokenHash),
        ],
    );

    return {
        recorded: affectedRows(result) === 1,
    };
}


/* =========================================================
   6. RECORD WELCOME DELIVERY RESULT
========================================================= */

export async function recordNewsletterWelcomeResult({
    subscriberId,
    tokenHash,
    accepted,
}) {
    if (typeof accepted !== 'boolean') {
        throw new TypeError(
            'Invalid welcome email delivery result.',
        );
    }

    const result = await executeMutation(
        `
            UPDATE newsletter_token_recovery AS r

            INNER JOIN newsletter_subscribers AS s
                ON s.id = r.subscriber_id
                AND s.unsubscribe_token_hash = r.token_hash

            SET
                r.welcome_status = ?,

                r.welcome_accepted_at =
                    CASE
                        WHEN ? = 1
                            THEN CURRENT_TIMESTAMP
                        ELSE NULL
                    END

            WHERE r.subscriber_id = ?
              AND r.token_hash = ?
              AND r.welcome_status IN (
                  'pending',
                  'failed'
              )
              AND s.status = 'subscribed'
        `,
        [
            accepted ? 'accepted' : 'failed',
            accepted ? 1 : 0,
            normalizeSubscriberId(subscriberId),
            normalizeTokenHash(tokenHash),
        ],
    );

    return {
        recorded: affectedRows(result) === 1,
    };
}


/* =========================================================
   7. SAFE DELIVERY STATUS

   Does not return encrypted or raw token material.
========================================================= */

export async function getNewsletterWelcomeStatus(
    subscriberId,
) {
    const row = await queryOne(
        `
            SELECT
                r.subscriber_id,
                r.welcome_status,
                r.welcome_attempt_count,
                r.welcome_last_attempt_at,
                r.welcome_accepted_at

            FROM newsletter_token_recovery AS r

            INNER JOIN newsletter_subscribers AS s
                ON s.id = r.subscriber_id
                AND s.unsubscribe_token_hash = r.token_hash

            WHERE r.subscriber_id = ?
              AND s.status = 'subscribed'

            LIMIT 1
        `,
        [
            normalizeSubscriberId(subscriberId),
        ],
    );

    if (!row) {
        return null;
    }

    return {
        subscriberId:
            String(row.subscriber_id),

        status:
            row.welcome_status,

        attemptCount:
            Number(row.welcome_attempt_count),

        lastAttemptAt:
            row.welcome_last_attempt_at ?? null,

        acceptedAt:
            row.welcome_accepted_at ?? null,
    };
}


/* =========================================================
   8. REMOVE TOKEN RECOVERY DATA

   Use within unsubscribe and token-rotation transactions.
========================================================= */

export async function removeNewsletterTokenRecovery(
    transaction,
    {
        subscriberId,
        tokenHash,
    },
) {
    if (
        !transaction
        || typeof transaction.execute !== 'function'
    ) {
        throw new TypeError(
            'A database transaction is required.',
        );
    }

    const result =
        await transaction.execute(
            `
                DELETE FROM newsletter_token_recovery
                WHERE subscriber_id = ?
                  AND token_hash = ?
            `,
            [
                normalizeSubscriberId(subscriberId),
                normalizeTokenHash(tokenHash),
            ],
        );

    return {
        removed: affectedRows(result) > 0,
    };
}


export default Object.freeze({
    persistNewsletterTokenRecovery,
    recoverNewsletterUnsubscribeToken,
    recordNewsletterWelcomeAttempt,
    recordNewsletterWelcomeResult,
    getNewsletterWelcomeStatus,
    removeNewsletterTokenRecovery,
});
