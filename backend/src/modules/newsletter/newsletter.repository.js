// NEWSLETTER_TRANSACTIONAL_RECOVERY_V1
import {
    persistNewsletterTokenRecovery,
    removeNewsletterTokenRecovery,
} from './newsletter.token-recovery.js';

import {
    queryOne,
    queryMany,
    executeMutation,
    withTransaction,
} from '../../config/database.js';


/* =========================================================
   NEWSLETTER CONSTANTS
========================================================= */

export const NEWSLETTER_TABLE =
    'newsletter_subscribers';


export const NEWSLETTER_STATUSES = Object.freeze({
    PENDING: 'pending',
    SUBSCRIBED: 'subscribed',
    UNSUBSCRIBED: 'unsubscribed',
});


export const NEWSLETTER_REPOSITORY_LIMITS = Object.freeze({
    MAX_EMAIL_LENGTH: 254,
    MAX_NAME_LENGTH: 255,
    TOKEN_HASH_LENGTH: 64,
    DEFAULT_PAGE_SIZE: 20,
    MAX_PAGE_SIZE: 100,
    MAX_PAGE: 10000,
    MAX_SEARCH_LENGTH: 254,
    MAX_BATCH_SIZE: 1000,
    MAX_CONFIRMATION_TTL_SECONDS: 604800,
});


const VALID_STATUSES = new Set(
    Object.values(NEWSLETTER_STATUSES),
);


const TOKEN_HASH_PATTERN =
    /^[a-f0-9]{64}$/u;


const EMAIL_PATTERN =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;


const CONTROL_CHARACTER_PATTERN =
    /[\u0000-\u001f\u007f]/u;


const PUBLIC_COLUMNS = `
    id,
    email,
    name,
    status,
    subscribed_at,
    unsubscribed_at,
    created_at,
    updated_at
`;


const INTERNAL_COLUMNS = `
    ${PUBLIC_COLUMNS},
    confirmation_expires_at
`;


/* =========================================================
   INPUT NORMALIZATION
========================================================= */

export function normalizeNewsletterEmail(value) {
    if (typeof value !== 'string') {
        throw new TypeError(
            'Newsletter email must be a string.',
        );
    }

    const email = value.trim().toLowerCase();

    if (
        email.length === 0
        || email.length >
            NEWSLETTER_REPOSITORY_LIMITS.MAX_EMAIL_LENGTH
        || !EMAIL_PATTERN.test(email)
        || CONTROL_CHARACTER_PATTERN.test(email)
    ) {
        throw new TypeError(
            'Invalid newsletter email.',
        );
    }

    return email;
}


export function normalizeNewsletterName(value) {
    if (value === undefined || value === null) {
        return null;
    }

    if (typeof value !== 'string') {
        throw new TypeError(
            'Newsletter name must be a string.',
        );
    }

    const name = value.trim();

    if (!name) {
        return null;
    }

    if (
        name.length >
            NEWSLETTER_REPOSITORY_LIMITS.MAX_NAME_LENGTH
        || CONTROL_CHARACTER_PATTERN.test(name)
    ) {
        throw new TypeError(
            'Invalid newsletter subscriber name.',
        );
    }

    return name;
}


export function normalizeNewsletterTokenHash(value) {
    if (
        typeof value !== 'string'
        || !TOKEN_HASH_PATTERN.test(value)
    ) {
        throw new TypeError(
            'Invalid newsletter token hash.',
        );
    }

    return value;
}


export function normalizeNewsletterStatus(value) {
    if (!VALID_STATUSES.has(value)) {
        throw new TypeError(
            'Invalid newsletter subscription status.',
        );
    }

    return value;
}


export function normalizeNewsletterSubscriberId(value) {
    let id;

    if (typeof value === 'bigint') {
        id = value.toString();
    } else if (
        typeof value === 'number'
        && Number.isSafeInteger(value)
    ) {
        id = String(value);
    } else if (typeof value === 'string') {
        id = value.trim();
    } else {
        throw new TypeError(
            'Invalid newsletter subscriber identifier.',
        );
    }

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


export function normalizeConfirmationTtl(value) {
    if (
        !Number.isSafeInteger(value)
        || value < 1
        || value >
            NEWSLETTER_REPOSITORY_LIMITS
                .MAX_CONFIRMATION_TTL_SECONDS
    ) {
        throw new TypeError(
            'Invalid newsletter confirmation lifetime.',
        );
    }

    return value;
}


export function normalizeNewsletterPagination(
    options = {},
) {
    const page = options.page ?? 1;

    const pageSize =
        options.pageSize
        ?? NEWSLETTER_REPOSITORY_LIMITS.DEFAULT_PAGE_SIZE;

    if (
        !Number.isSafeInteger(page)
        || page < 1
        || page > NEWSLETTER_REPOSITORY_LIMITS.MAX_PAGE
    ) {
        throw new TypeError(
            'Invalid newsletter page.',
        );
    }

    if (
        !Number.isSafeInteger(pageSize)
        || pageSize < 1
        || pageSize >
            NEWSLETTER_REPOSITORY_LIMITS.MAX_PAGE_SIZE
    ) {
        throw new TypeError(
            'Invalid newsletter page size.',
        );
    }

    return {
        page,
        pageSize,
        offset: (page - 1) * pageSize,
    };
}


function normalizeNewsletterSearch(value) {
    if (value === undefined || value === null) {
        return '';
    }

    if (typeof value !== 'string') {
        throw new TypeError(
            'Invalid newsletter search.',
        );
    }

    const search = value.trim();

    if (
        search.length >
            NEWSLETTER_REPOSITORY_LIMITS.MAX_SEARCH_LENGTH
        || CONTROL_CHARACTER_PATTERN.test(search)
    ) {
        throw new TypeError(
            'Invalid newsletter search.',
        );
    }

    return search;
}


/* =========================================================
   ROW MAPPING
========================================================= */

export function mapNewsletterSubscriberRow(row) {
    if (!row) {
        return null;
    }

    return {
        id: String(row.id),

        email: row.email,

        name: row.name ?? null,

        status: row.status,

        subscribedAt:
            row.subscribed_at ?? null,

        unsubscribedAt:
            row.unsubscribed_at ?? null,

        createdAt:
            row.created_at ?? null,

        updatedAt:
            row.updated_at ?? null,
    };
}


function mapInternalSubscriberRow(row) {
    if (!row) {
        return null;
    }

    return {
        ...mapNewsletterSubscriberRow(row),

        confirmationExpiresAt:
            row.confirmation_expires_at ?? null,
    };
}


function normalizeCount(value) {
    const count = Number(value ?? 0);

    if (
        !Number.isSafeInteger(count)
        || count < 0
    ) {
        throw new Error(
            'Invalid newsletter database count.',
        );
    }

    return count;
}


function mutationAffectedRows(result) {
    const count = Number(result?.affectedRows ?? 0);

    if (
        !Number.isSafeInteger(count)
        || count < 0
    ) {
        throw new Error(
            'Invalid newsletter mutation result.',
        );
    }

    return count;
}


/* =========================================================
   FIND SUBSCRIBER BY ID
========================================================= */

export async function findNewsletterSubscriberById(id) {
    const subscriberId =
        normalizeNewsletterSubscriberId(id);

    const row = await queryOne(
        `
            SELECT ${PUBLIC_COLUMNS}
            FROM newsletter_subscribers
            WHERE id = ?
            LIMIT 1
        `,
        [subscriberId],
    );

    return mapNewsletterSubscriberRow(row);
}


/* =========================================================
   FIND SUBSCRIBER BY EMAIL

   Internal service use only.
   Never expose unrestricted email lookups publicly.
========================================================= */

export async function findNewsletterSubscriberByEmail(
    email,
) {
    const normalizedEmail =
        normalizeNewsletterEmail(email);

    const row = await queryOne(
        `
            SELECT ${INTERNAL_COLUMNS}
            FROM newsletter_subscribers
            WHERE email = ?
            LIMIT 1
        `,
        [normalizedEmail],
    );

    return mapInternalSubscriberRow(row);
}


/* =========================================================
   CHECK ACTIVE SUBSCRIPTION
========================================================= */

export async function isNewsletterEmailSubscribed(email) {
    const normalizedEmail =
        normalizeNewsletterEmail(email);

    const row = await queryOne(
        `
            SELECT id
            FROM newsletter_subscribers
            WHERE email = ?
              AND status = 'subscribed'
            LIMIT 1
        `,
        [normalizedEmail],
    );

    return Boolean(row);
}


/* =========================================================
   CREATE OR RENEW PENDING SUBSCRIPTION

   - Unique email prevents duplicate subscriber records.
   - Active subscriptions are never downgraded.
   - Unexpired confirmation tokens are preserved.
   - Expired pending subscriptions can be renewed.
   - Unsubscribed users must confirm again.
========================================================= */

export async function requestNewsletterSubscription(
    input,
) {
    const email =
        normalizeNewsletterEmail(input.email);

    const name =
        normalizeNewsletterName(input.name);

    const confirmationTokenHash =
        normalizeNewsletterTokenHash(
            input.confirmationTokenHash,
        );

    const confirmationTtlSeconds =
        normalizeConfirmationTtl(
            input.confirmationTtlSeconds,
        );

    return withTransaction(async (transaction) => {
        /*
         * A no-op duplicate-key update serializes
         * concurrent requests for an existing email.
         */

        await transaction.execute(
            `
                INSERT INTO newsletter_subscribers (
                    email,
                    name,
                    status,
                    confirmation_token_hash,
                    confirmation_expires_at
                )
                VALUES (
                    ?,
                    ?,
                    'pending',
                    ?,
                    DATE_ADD(
                        CURRENT_TIMESTAMP,
                        INTERVAL ? SECOND
                    )
                )
                ON DUPLICATE KEY UPDATE
                    id = id
            `,
            [
                email,
                name,
                confirmationTokenHash,
                confirmationTtlSeconds,
            ],
        );

        const row = await transaction.queryOne(
            `
                SELECT
                    ${INTERNAL_COLUMNS},
                    confirmation_token_hash,
                    (
                        confirmation_expires_at
                        > CURRENT_TIMESTAMP
                    ) AS confirmation_is_valid
                FROM newsletter_subscribers
                WHERE email = ?
                LIMIT 1
                FOR UPDATE
            `,
            [email],
        );

        if (!row) {
            throw new Error(
                'Newsletter subscriber could not be loaded.',
            );
        }

        if (
            row.status ===
            NEWSLETTER_STATUSES.SUBSCRIBED
        ) {
            return {
                outcome: 'already_subscribed',
                shouldSendConfirmation: false,
                subscriber:
                    mapNewsletterSubscriberRow(row),
            };
        }

        if (
            row.status ===
                NEWSLETTER_STATUSES.PENDING
            && row.confirmation_token_hash ===
                confirmationTokenHash
            && Number(row.confirmation_is_valid) === 1
        ) {
            return {
                outcome: 'confirmation_required',
                shouldSendConfirmation: true,
                subscriber:
                    mapNewsletterSubscriberRow(row),
            };
        }

        if (
            row.status ===
                NEWSLETTER_STATUSES.PENDING
            && row.confirmation_token_hash
            && Number(row.confirmation_is_valid) === 1
        ) {
            return {
                outcome: 'confirmation_pending',
                shouldSendConfirmation: false,
                subscriber:
                    mapNewsletterSubscriberRow(row),
            };
        }

        await transaction.execute(
            `
                UPDATE newsletter_subscribers
                SET
                    name = COALESCE(?, name),
                    status = 'pending',
                    confirmation_token_hash = ?,
                    confirmation_expires_at =
                        DATE_ADD(
                            CURRENT_TIMESTAMP,
                            INTERVAL ? SECOND
                        ),
                    unsubscribe_token_hash = NULL
                WHERE id = ?
            `,
            [
                name,
                confirmationTokenHash,
                confirmationTtlSeconds,
                String(row.id),
            ],
        );

        const updated = await transaction.queryOne(
            `
                SELECT ${PUBLIC_COLUMNS}
                FROM newsletter_subscribers
                WHERE id = ?
                LIMIT 1
            `,
            [String(row.id)],
        );

        return {
            outcome: 'confirmation_required',
            shouldSendConfirmation: true,
            subscriber:
                mapNewsletterSubscriberRow(updated),
        };
    });
}


/* =========================================================
   CONFIRM SUBSCRIPTION

   Atomic token consumption prevents reuse.
   Only unexpired pending subscriptions can be confirmed.
========================================================= */

export async function confirmNewsletterSubscription(
    input,
) {
    const confirmationTokenHash =
        normalizeNewsletterTokenHash(
            input.confirmationTokenHash,
        );

    const unsubscribeTokenHash =
        normalizeNewsletterTokenHash(
            input.unsubscribeTokenHash,
        );

    if (
        confirmationTokenHash === unsubscribeTokenHash
    ) {
        throw new TypeError(
            'Newsletter tokens must be independent.',
        );
    }

    return withTransaction(async (transaction) => {
        const row = await transaction.queryOne(
            `
                SELECT id
                FROM newsletter_subscribers
                WHERE confirmation_token_hash = ?
                  AND status = 'pending'
                  AND confirmation_expires_at >
                      CURRENT_TIMESTAMP
                LIMIT 1
                FOR UPDATE
            `,
            [confirmationTokenHash],
        );

        if (!row) {
            return {
                confirmed: false,
                subscriber: null,
            };
        }

        const result =
            await transaction.execute(
                `
                    UPDATE newsletter_subscribers
                    SET
                        status = 'subscribed',
                        subscribed_at = CURRENT_TIMESTAMP,
                        unsubscribed_at = NULL,
                        confirmation_token_hash = NULL,
                        confirmation_expires_at = NULL,
                        unsubscribe_token_hash = ?
                    WHERE id = ?
                      AND status = 'pending'
                      AND confirmation_token_hash = ?
                      AND confirmation_expires_at >
                          CURRENT_TIMESTAMP
                `,
                [
                    unsubscribeTokenHash,
                    String(row.id),
                    confirmationTokenHash,
                ],
            );

        if (mutationAffectedRows(result) !== 1) {
            return {
                confirmed: false,
                subscriber: null,
            };
        }

        const subscriber =
            await transaction.queryOne(
                `
                    SELECT ${PUBLIC_COLUMNS}
                    FROM newsletter_subscribers
                    WHERE id = ?
                    LIMIT 1
                `,
                [String(row.id)],
            );

        return {
            confirmed: true,
            subscriber:
                mapNewsletterSubscriberRow(subscriber),
        };
    });
}


/* =========================================================
   UNSUBSCRIBE USING TOKEN

   An unsubscribe token is consumed after use.
========================================================= */

export async function unsubscribeNewsletterByToken(
    tokenHash,
) {
    const unsubscribeTokenHash =
        normalizeNewsletterTokenHash(tokenHash);

    return withTransaction(
        async (transaction) => {
            const subscriber =
                await transaction.queryOne(
                    `
                        SELECT id
                        FROM newsletter_subscribers
                        WHERE unsubscribe_token_hash = ?
                          AND status = 'subscribed'
                        LIMIT 1
                        FOR UPDATE
                    `,
                    [unsubscribeTokenHash],
                );

            if (!subscriber) {
                return {
                    unsubscribed: false,
                };
            }

            const subscriberId =
                String(subscriber.id);

            const result =
                await transaction.execute(
                    `
                        UPDATE newsletter_subscribers

                        SET
                            status = 'unsubscribed',

                            unsubscribed_at =
                                CURRENT_TIMESTAMP,

                            confirmation_token_hash = NULL,

                            confirmation_expires_at = NULL,

                            unsubscribe_token_hash = NULL

                        WHERE id = ?
                          AND unsubscribe_token_hash = ?
                          AND status = 'subscribed'
                    `,
                    [
                        subscriberId,
                        unsubscribeTokenHash,
                    ],
                );

            if (
                mutationAffectedRows(result) !== 1
            ) {
                throw new Error(
                    'Newsletter unsubscribe mutation failed.',
                );
            }

            await removeNewsletterTokenRecovery(
                transaction,
                {
                    subscriberId,

                    tokenHash:
                        unsubscribeTokenHash,
                },
            );

            return {
                unsubscribed: true,
            };
        },
    );
}


/* =========================================================
   REVOKE FAILED CONFIRMATION REQUEST

   Used when a confirmation email cannot be delivered.

   Matching the exact hash prevents an older failed
   delivery from invalidating a newer request.
========================================================= */

export async function revokeNewsletterConfirmation(
    tokenHash,
) {
    const confirmationTokenHash =
        normalizeNewsletterTokenHash(tokenHash);

    const result = await executeMutation(
        `
            UPDATE newsletter_subscribers
            SET
                confirmation_token_hash = NULL,
                confirmation_expires_at = NULL
            WHERE confirmation_token_hash = ?
              AND status = 'pending'
        `,
        [confirmationTokenHash],
    );

    return {
        revoked:
            mutationAffectedRows(result) === 1,
    };
}


/* =========================================================
   ROTATE UNSUBSCRIBE TOKEN

   Trusted email delivery service use only.
========================================================= */

export async function rotateNewsletterUnsubscribeToken(
    input,
) {
    const subscriberId =
        normalizeNewsletterSubscriberId(
            input.subscriberId,
        );

    const tokenHash =
        normalizeNewsletterTokenHash(
            input.unsubscribeTokenHash,
        );

    const result = await executeMutation(
        `
            UPDATE newsletter_subscribers
            SET unsubscribe_token_hash = ?
            WHERE id = ?
              AND status = 'subscribed'
        `,
        [
            tokenHash,
            subscriberId,
        ],
    );

    return {
        updated:
            mutationAffectedRows(result) === 1,
    };
}


/* =========================================================
   TRUSTED ADMINISTRATIVE UNSUBSCRIBE

   Authorization must be enforced by the service.
   Never register this directly as a public endpoint.
========================================================= */

export async function unsubscribeNewsletterById(id) {
    const subscriberId =
        normalizeNewsletterSubscriberId(id);

    const result = await executeMutation(
        `
            UPDATE newsletter_subscribers
            SET
                status = 'unsubscribed',
                unsubscribed_at = CURRENT_TIMESTAMP,
                confirmation_token_hash = NULL,
                confirmation_expires_at = NULL,
                unsubscribe_token_hash = NULL
            WHERE id = ?
              AND status IN (
                  'pending',
                  'subscribed'
              )
        `,
        [subscriberId],
    );

    return {
        unsubscribed:
            mutationAffectedRows(result) === 1,
    };
}


/* =========================================================
   SUBSCRIBER LIST FILTERS
========================================================= */

function buildNewsletterFilters(options = {}) {
    const conditions = [];
    const parameters = [];

    if (
        options.status !== undefined
        && options.status !== null
        && options.status !== ''
    ) {
        conditions.push('status = ?');

        parameters.push(
            normalizeNewsletterStatus(options.status),
        );
    }

    const search =
        normalizeNewsletterSearch(options.search);

    if (search) {
        /*
         * LOCATE performs literal substring matching,
         * avoiding unintended LIKE wildcard behavior.
         */

        conditions.push(
            `(
                LOCATE(?, email) > 0
                OR LOCATE(?, COALESCE(name, '')) > 0
            )`,
        );

        parameters.push(
            search,
            search,
        );
    }

    return {
        sql: conditions.length
            ? `WHERE ${conditions.join(' AND ')}`
            : '',

        parameters,
    };
}


/* =========================================================
   LIST NEWSLETTER SUBSCRIBERS

   Restricted administrative use.
========================================================= */

export async function listNewsletterSubscribers(
    options = {},
) {
    const pagination =
        normalizeNewsletterPagination(options);

    const filters =
        buildNewsletterFilters(options);

    return withTransaction(
        async (transaction) => {
            const countRow =
                await transaction.queryOne(
                    `
                        SELECT COUNT(*) AS total
                        FROM newsletter_subscribers
                        ${filters.sql}
                    `,
                    filters.parameters,
                );

            const total =
                normalizeCount(countRow?.total);

            const rows =
                await transaction.queryMany(
                    `
                        SELECT ${PUBLIC_COLUMNS}
                        FROM newsletter_subscribers
                        ${filters.sql}
                        ORDER BY
                            created_at DESC,
                            id DESC
                        LIMIT ?
                        OFFSET ?
                    `,
                    [
                        ...filters.parameters,
                        pagination.pageSize,
                        pagination.offset,
                    ],
                );

            const totalPages =
                Math.ceil(
                    total / pagination.pageSize,
                );

            return {
                items:
                    rows.map(
                        mapNewsletterSubscriberRow,
                    ),

                pagination: {
                    page: pagination.page,

                    pageSize: pagination.pageSize,

                    totalItems: total,

                    totalPages,

                    hasNextPage:
                        pagination.page < totalPages,

                    hasPreviousPage:
                        pagination.page > 1,
                },
            };
        },
        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}


/* =========================================================
   NEWSLETTER STATISTICS

   Restricted administrative use.
========================================================= */

export async function getNewsletterStatistics() {
    const row = await queryOne(
        `
            SELECT
                COUNT(*) AS total,

                COALESCE(
                    SUM(status = 'pending'),
                    0
                ) AS pending,

                COALESCE(
                    SUM(status = 'subscribed'),
                    0
                ) AS subscribed,

                COALESCE(
                    SUM(status = 'unsubscribed'),
                    0
                ) AS unsubscribed,

                COALESCE(
                    SUM(
                        status = 'pending'
                        AND confirmation_expires_at
                            <= CURRENT_TIMESTAMP
                    ),
                    0
                ) AS expired_confirmations

            FROM newsletter_subscribers
        `,
        [],
    );

    return {
        total:
            normalizeCount(row?.total),

        pending:
            normalizeCount(row?.pending),

        subscribed:
            normalizeCount(row?.subscribed),

        unsubscribed:
            normalizeCount(row?.unsubscribed),

        expiredConfirmations:
            normalizeCount(
                row?.expired_confirmations,
            ),
    };
}


/* =========================================================
   ACTIVE SUBSCRIBER DELIVERY BATCH

   Keyset pagination for future email delivery jobs.

   The delivery worker must recheck subscription status
   before sending each marketing message.
========================================================= */

export async function listActiveNewsletterSubscribers(
    options = {},
) {
    const limit = options.limit ?? 100;

    if (
        !Number.isSafeInteger(limit)
        || limit < 1
        || limit >
            NEWSLETTER_REPOSITORY_LIMITS.MAX_BATCH_SIZE
    ) {
        throw new TypeError(
            'Invalid newsletter delivery batch size.',
        );
    }

    const afterId =
        options.afterId === undefined
        || options.afterId === null
            ? '0'
            : normalizeNewsletterSubscriberId(
                options.afterId,
            );

    const rows = await queryMany(
        `
            SELECT ${PUBLIC_COLUMNS}
            FROM newsletter_subscribers
            WHERE status = 'subscribed'
              AND id > ?
            ORDER BY id ASC
            LIMIT ?
        `,
        [
            afterId,
            limit,
        ],
    );

    const items =
        rows.map(mapNewsletterSubscriberRow);

    return {
        items,

        nextCursor:
            items.length === limit
                ? items[items.length - 1].id
                : null,
    };
}


/* =========================================================
   EXPIRED CONFIRMATION CLEANUP

   Retains subscriber records while removing expired
   authentication material.
========================================================= */

export async function cleanupExpiredNewsletterConfirmations(
    limit = 500,
) {
    if (
        !Number.isSafeInteger(limit)
        || limit < 1
        || limit >
            NEWSLETTER_REPOSITORY_LIMITS.MAX_BATCH_SIZE
    ) {
        throw new TypeError(
            'Invalid newsletter cleanup batch size.',
        );
    }

    const result = await executeMutation(
        `
            UPDATE newsletter_subscribers
            SET
                confirmation_token_hash = NULL,
                confirmation_expires_at = NULL
            WHERE status = 'pending'
              AND confirmation_expires_at
                  <= CURRENT_TIMESTAMP
            ORDER BY id ASC
            LIMIT ?
        `,
        [limit],
    );

    return {
        cleared:
            mutationAffectedRows(result),
    };
}


/* =========================================================
   REPOSITORY EXPORTS
========================================================= */

export const newsletterRepository = Object.freeze({
    findNewsletterSubscriberById,

    findNewsletterSubscriberByEmail,

    isNewsletterEmailSubscribed,

    requestNewsletterSubscription,

    confirmNewsletterSubscription,

    unsubscribeNewsletterByToken,

    revokeNewsletterConfirmation,

    rotateNewsletterUnsubscribeToken,

    unsubscribeNewsletterById,

    listNewsletterSubscribers,

    getNewsletterStatistics,

    listActiveNewsletterSubscribers,

    cleanupExpiredNewsletterConfirmations,
});


export default newsletterRepository;


/* =========================================================
   NEWSLETTER_CONSENT_PERSISTENCE_V1

   Consent-aware subscription persistence and
   persistent confirmation request rate limiting.
========================================================= */

export const NEWSLETTER_CONSENT_POLICY =
    Object.freeze({
        VERSION: 'newsletter-email-v1',

        MAX_PRIVACY_POLICY_VERSION_LENGTH: 50,

        RESEND_COOLDOWN_SECONDS: 120,

        REQUEST_WINDOW_SECONDS: 86400,

        MAX_REQUESTS_PER_WINDOW: 5,
    });


const NEWSLETTER_PRIVACY_VERSION_PATTERN =
    /^[a-zA-Z0-9._-]{1,50}$/u;


export function normalizeNewsletterPrivacyVersion(
    value,
) {
    if (
        typeof value !== 'string'
        || !NEWSLETTER_PRIVACY_VERSION_PATTERN
            .test(value)
    ) {
        throw new TypeError(
            'Invalid newsletter privacy policy version.',
        );
    }

    return value;
}


function normalizeNewsletterConsentInput(input) {
    if (
        !input
        || typeof input !== 'object'
        || input.consentAccepted !== true
    ) {
        throw new TypeError(
            'Explicit newsletter consent is required.',
        );
    }

    if (
        input.mode !== 'subscribe'
        && input.mode !== 'resend'
    ) {
        throw new TypeError(
            'Invalid newsletter subscription mode.',
        );
    }

    return {
        email:
            normalizeNewsletterEmail(
                input.email,
            ),

        name:
            normalizeNewsletterName(
                input.name,
            ),

        mode:
            input.mode,

        privacyPolicyVersion:
            normalizeNewsletterPrivacyVersion(
                input.privacyPolicyVersion,
            ),

        consentVersion:
            NEWSLETTER_CONSENT_POLICY.VERSION,

        confirmationTokenHash:
            normalizeNewsletterTokenHash(
                input.confirmationTokenHash,
            ),

        confirmationTtlSeconds:
            normalizeConfirmationTtl(
                input.confirmationTtlSeconds,
            ),
    };
}


/* =========================================================
   TRANSACTION MUTATION RESULT ADAPTER

   Supports direct mutation results and mysql2-style
   result tuples.
========================================================= */

function getNewsletterTransactionAffectedRows(
    result,
) {
    const mutation = Array.isArray(result)
        ? result[0]
        : result;

    const affectedRows =
        Number(mutation?.affectedRows);

    if (
        !Number.isSafeInteger(affectedRows)
        || affectedRows < 0
    ) {
        throw new Error(
            'Invalid newsletter transaction mutation result.',
        );
    }

    return affectedRows;
}


/* =========================================================
   ATOMIC SUBSCRIPTION AND CONSENT PERSISTENCE

   All consent timestamps are generated by MySQL.

   A locked subscriber row serializes concurrent
   subscription and resend requests.
========================================================= */

export async function requestNewsletterSubscriptionWithConsent(
    input,
) {
    const data =
        normalizeNewsletterConsentInput(input);

    const policy =
        NEWSLETTER_CONSENT_POLICY;

    return withTransaction(
        async (transaction) => {
            /*
             * Create a placeholder if the email does
             * not already exist.
             *
             * No consent or confirmation token is
             * recorded until the locked workflow
             * determines that the request is allowed.
             */

            await transaction.execute(
                `
                    INSERT INTO newsletter_subscribers (
                        email,
                        name,
                        status
                    )
                    VALUES (
                        ?,
                        ?,
                        'pending'
                    )
                    ON DUPLICATE KEY UPDATE
                        id = id
                `,
                [
                    data.email,
                    data.name,
                ],
            );

            const row =
                await transaction.queryOne(
                    `
                        SELECT
                            id,
                            status,
                            confirmation_token_hash,
                            consent_accepted_at,
                            privacy_policy_version,
                            consent_version,
                            confirmation_requested_at,
                            confirmation_request_count,
                            confirmation_window_started_at,

                            CASE
                                WHEN
                                    confirmation_requested_at
                                    IS NOT NULL
                                    AND TIMESTAMPDIFF(
                                        SECOND,
                                        confirmation_requested_at,
                                        CURRENT_TIMESTAMP
                                    ) < ?
                                THEN 1
                                ELSE 0
                            END AS cooldown_active,

                            CASE
                                WHEN
                                    confirmation_window_started_at
                                    IS NOT NULL
                                    AND TIMESTAMPDIFF(
                                        SECOND,
                                        confirmation_window_started_at,
                                        CURRENT_TIMESTAMP
                                    ) < ?
                                THEN 1
                                ELSE 0
                            END AS request_window_active,

                            CASE
                                WHEN
                                    confirmation_token_hash
                                    IS NOT NULL
                                    AND confirmation_expires_at
                                        > CURRENT_TIMESTAMP
                                THEN 1
                                ELSE 0
                            END AS confirmation_valid

                        FROM newsletter_subscribers
                        WHERE email = ?
                        LIMIT 1
                        FOR UPDATE
                    `,
                    [
                        policy.RESEND_COOLDOWN_SECONDS,
                        policy.REQUEST_WINDOW_SECONDS,
                        data.email,
                    ],
                );

            if (!row) {
                throw new Error(
                    'Newsletter subscriber could not be loaded.',
                );
            }

            /*
             * Preserve active subscriptions.
             */

            if (
                row.status ===
                NEWSLETTER_STATUSES.SUBSCRIBED
            ) {
                return {
                    outcome: 'already_subscribed',

                    shouldSendConfirmation: false,
                };
            }

            /*
             * Enforce the persistent cooldown.
             */

            if (Number(row.cooldown_active) === 1) {
                return {
                    outcome: 'cooldown_active',

                    shouldSendConfirmation: false,
                };
            }

            const windowActive =
                Number(row.request_window_active) === 1;

            const currentCount =
                normalizeCount(
                    row.confirmation_request_count,
                );

            if (
                windowActive
                && currentCount >=
                    policy.MAX_REQUESTS_PER_WINDOW
            ) {
                return {
                    outcome: 'request_limit_reached',

                    shouldSendConfirmation: false,
                };
            }

            /*
             * Ordinary duplicate subscription requests
             * preserve a valid existing confirmation.
             *
             * Explicit resend requests may replace it
             * after the persistent cooldown.
             */

            if (
                data.mode === 'subscribe'
                && row.status ===
                    NEWSLETTER_STATUSES.PENDING
                && Number(row.confirmation_valid) === 1
                && row.consent_accepted_at
                && row.privacy_policy_version ===
                    data.privacyPolicyVersion
                && row.consent_version ===
                    data.consentVersion
            ) {
                return {
                    outcome: 'confirmation_pending',

                    shouldSendConfirmation: false,
                };
            }

            /*
             * Do not create a new subscription through
             * a resend request alone.
             */

            if (
                data.mode === 'resend'
                && (
                    row.status !==
                        NEWSLETTER_STATUSES.PENDING
                    || !row.consent_accepted_at
                )
            ) {
                return {
                    outcome: 'confirmation_unavailable',

                    shouldSendConfirmation: false,
                };
            }

            const nextCount =
                windowActive
                    ? currentCount + 1
                    : 1;

            const result =
                await transaction.execute(
                    `
                        UPDATE newsletter_subscribers
                        SET
                            name = COALESCE(?, name),

                            status = 'pending',

                            consent_accepted_at =
                                CURRENT_TIMESTAMP,

                            privacy_policy_version = ?,

                            consent_version = ?,

                            confirmation_token_hash = ?,

                            confirmation_expires_at =
                                DATE_ADD(
                                    CURRENT_TIMESTAMP,
                                    INTERVAL ? SECOND
                                ),

                            confirmation_requested_at =
                                CURRENT_TIMESTAMP,

                            confirmation_request_count = ?,

                            confirmation_window_started_at =
                                CASE
                                    WHEN ? = 1
                                    THEN
                                        confirmation_window_started_at
                                    ELSE
                                        CURRENT_TIMESTAMP
                                END,

                            unsubscribe_token_hash = NULL

                        WHERE id = ?
                          AND status IN (
                              'pending',
                              'unsubscribed'
                          )
                    `,
                    [
                        data.name,

                        data.privacyPolicyVersion,

                        data.consentVersion,

                        data.confirmationTokenHash,

                        data.confirmationTtlSeconds,

                        nextCount,

                        windowActive ? 1 : 0,

                        String(row.id),
                    ],
                );

            if (
                getNewsletterTransactionAffectedRows(
                    result,
                ) !== 1
            ) {
                throw new Error(
                    'Newsletter consent persistence failed.',
                );
            }

            return {
                outcome: 'confirmation_required',

                shouldSendConfirmation: true,

                subscriberId:
                    String(row.id),
            };
        },
    );
}


/* =========================================================
   CONSENT-AWARE SUBSCRIPTION CONFIRMATION

   A valid confirmation token alone is insufficient.

   The pending subscriber must also have a recorded
   consent timestamp and consent policy versions.
========================================================= */

export async function confirmNewsletterSubscriptionWithConsent(
    input,
) {
    const confirmationTokenHash =
        normalizeNewsletterTokenHash(
            input.confirmationTokenHash,
        );

    const unsubscribeTokenHash =
        normalizeNewsletterTokenHash(
            input.unsubscribeTokenHash,
        );

    if (
        confirmationTokenHash ===
        unsubscribeTokenHash
    ) {
        throw new TypeError(
            'Newsletter tokens must be independent.',
        );
    }

    return withTransaction(
        async (transaction) => {
            const row =
                await transaction.queryOne(
                    `
                        SELECT
                            id,
                            email,
                            name,
                            consent_accepted_at,
                            privacy_policy_version,
                            consent_version

                        FROM newsletter_subscribers

                        WHERE confirmation_token_hash = ?
                          AND status = 'pending'
                          AND confirmation_expires_at
                              > CURRENT_TIMESTAMP
                          AND consent_accepted_at
                              IS NOT NULL
                          AND privacy_policy_version
                              IS NOT NULL
                          AND consent_version = ?

                        LIMIT 1
                        FOR UPDATE
                    `,
                    [
                        confirmationTokenHash,

                        NEWSLETTER_CONSENT_POLICY.VERSION,
                    ],
                );

            if (!row) {
                return {
                    confirmed: false,

                    subscriber: null,
                };
            }

            const result =
                await transaction.execute(
                    `
                        UPDATE newsletter_subscribers
                        SET
                            status = 'subscribed',

                            subscribed_at =
                                CURRENT_TIMESTAMP,

                            unsubscribed_at = NULL,

                            confirmation_token_hash = NULL,

                            confirmation_expires_at = NULL,

                            unsubscribe_token_hash = ?

                        WHERE id = ?
                          AND status = 'pending'
                          AND confirmation_token_hash = ?
                          AND confirmation_expires_at
                              > CURRENT_TIMESTAMP
                          AND consent_accepted_at
                              IS NOT NULL
                          AND privacy_policy_version
                              IS NOT NULL
                          AND consent_version = ?
                    `,
                    [
                        unsubscribeTokenHash,

                        String(row.id),

                        confirmationTokenHash,

                        NEWSLETTER_CONSENT_POLICY.VERSION,
                    ],
                );

            if (
                getNewsletterTransactionAffectedRows(
                    result,
                ) !== 1
            ) {
                return {
                    confirmed: false,

                    subscriber: null,
                };
            }

            await persistNewsletterTokenRecovery(
                transaction,
                {
                    subscriberId:
                        String(row.id),

                    unsubscribeTokenHash,

                    unsubscribeToken:
                        input.unsubscribeToken,
                },
            );

            const subscriber =
                await transaction.queryOne(
                    `
                        SELECT
                            ${PUBLIC_COLUMNS},

                            consent_accepted_at,

                            privacy_policy_version,

                            consent_version

                        FROM newsletter_subscribers
                        WHERE id = ?
                        LIMIT 1
                    `,
                    [String(row.id)],
                );

            if (!subscriber) {
                throw new Error(
                    'Confirmed subscriber could not be loaded.',
                );
            }

            return {
                confirmed: true,

                subscriber: {
                    ...mapNewsletterSubscriberRow(
                        subscriber,
                    ),

                    consentAcceptedAt:
                        subscriber.consent_accepted_at,

                    privacyPolicyVersion:
                        subscriber.privacy_policy_version,

                    consentVersion:
                        subscriber.consent_version,
                },
            };
        },
    );
}


/* =========================================================
   TRUSTED CONSENT RECORD LOOKUP

   Administrative or internal service use only.
========================================================= */

export async function getNewsletterConsentRecord(
    subscriberId,
) {
    const id =
        normalizeNewsletterSubscriberId(
            subscriberId,
        );

    const row = await queryOne(
        `
            SELECT
                id,
                status,
                consent_accepted_at,
                privacy_policy_version,
                consent_version,
                subscribed_at,
                unsubscribed_at

            FROM newsletter_subscribers
            WHERE id = ?
            LIMIT 1
        `,
        [id],
    );

    if (!row) {
        return null;
    }

    return {
        subscriberId:
            String(row.id),

        status:
            row.status,

        consentAccepted:
            Boolean(
                row.consent_accepted_at
                && row.privacy_policy_version
                && row.consent_version,
            ),

        consentAcceptedAt:
            row.consent_accepted_at ?? null,

        privacyPolicyVersion:
            row.privacy_policy_version ?? null,

        consentVersion:
            row.consent_version ?? null,

        subscribedAt:
            row.subscribed_at ?? null,

        unsubscribedAt:
            row.unsubscribed_at ?? null,
    };
}


/* =========================================================
   CONSENT-AWARE DELIVERY ELIGIBILITY

   Recheck immediately before sending marketing email.
========================================================= */

export async function isNewsletterSubscriberEligible(
    subscriberId,
) {
    const id =
        normalizeNewsletterSubscriberId(
            subscriberId,
        );

    const row = await queryOne(
        `
            SELECT id
            FROM newsletter_subscribers
            WHERE id = ?
              AND status = 'subscribed'
              AND consent_accepted_at IS NOT NULL
              AND privacy_policy_version IS NOT NULL
              AND consent_version = ?
            LIMIT 1
        `,
        [
            id,

            NEWSLETTER_CONSENT_POLICY.VERSION,
        ],
    );

    return Boolean(row);
}


/* =========================================================
   CONSENT-AWARE REPOSITORY EXPORT
========================================================= */

export const newsletterConsentRepository =
    Object.freeze({
        requestNewsletterSubscriptionWithConsent,

        confirmNewsletterSubscriptionWithConsent,

        getNewsletterConsentRecord,

        isNewsletterSubscriberEligible,
    });
