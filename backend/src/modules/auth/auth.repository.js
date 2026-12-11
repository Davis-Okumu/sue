import {
    queryOne,
    queryMany,
    execute,
    withTransaction,
} from '../../config/database.js';

import {
    authConfig,
} from '../../config/env.js';

// ==================================================
// DATABASE COLUMN DEFINITIONS
// ==================================================

const CUSTOMER_COLUMNS = `
    id,
    first_name,
    last_name,
    email,
    phone,
    status,
    email_verified_at,
    auth_version,
    failed_login_attempts,
    locked_until,
    last_login_at,
    terms_accepted_at,
    privacy_accepted_at,
    terms_version,
    privacy_policy_version,
    created_at,
    updated_at
`;

const CUSTOMER_CREDENTIAL_COLUMNS = `
    ${CUSTOMER_COLUMNS},
    password_hash
`;

const AUTH_CODE_COLUMNS = `
    id,
    customer_id,
    purpose,
    code_hash,
    attempts,
    expires_at,
    used_at,
    created_at
`;

const RESET_TOKEN_COLUMNS = `
    id,
    customer_id,
    token_hash,
    expires_at,
    used_at,
    created_at
`;

const PREFERENCE_COLUMNS = `
    customer_id,
    newsletter_enabled,
    email_notifications,
    sms_notifications,
    marketing_emails,
    marketing_sms,
    order_notifications,
    program_notifications,
    language,
    timezone,
    currency,
    updated_at
`;

// ==================================================
// REPOSITORY CONSTANTS
// ==================================================

export const AUTH_CODE_PURPOSES = Object.freeze({
    EMAIL_VERIFICATION: 'email_verification',
    PHONE_VERIFICATION: 'phone_verification',
});

export const AUTH_CUSTOMER_STATUSES = Object.freeze({
    ACTIVE: 'active',
    SUSPENDED: 'suspended',
    INACTIVE: 'inactive',
});

export const AUTH_OPERATION_RESULTS = Object.freeze({
    SUCCESS: 'success',
    NOT_FOUND: 'not_found',
    ACCOUNT_UNAVAILABLE: 'account_unavailable',
    ACCOUNT_LOCKED: 'account_locked',
    ALREADY_VERIFIED: 'already_verified',
    COOLDOWN_ACTIVE: 'cooldown_active',
    EXPIRED: 'expired',
    ALREADY_USED: 'already_used',
    INVALID_CODE: 'invalid_code',
    INVALID_TOKEN: 'invalid_token',
    MAX_ATTEMPTS_REACHED: 'max_attempts_reached',
    CREDENTIALS_CHANGED: 'credentials_changed',
    LEGAL_VERSION_CHANGED: 'legal_version_changed',
    LEGAL_DOCUMENTS_UNAVAILABLE: 'legal_documents_unavailable',
});

// ==================================================
// INTERNAL VALIDATION
// ==================================================

function normalizeCustomerId(value) {
    if (
        typeof value !== 'string'
        && typeof value !== 'number'
        && typeof value !== 'bigint'
    ) {
        throw new TypeError('Invalid customer identifier.');
    }

    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        throw new TypeError('Invalid customer identifier.');
    }

    const id = String(value);

    if (
        !/^[1-9][0-9]{0,19}$/u.test(id)
        || BigInt(id) > 18446744073709551615n
    ) {
        throw new TypeError('Invalid customer identifier.');
    }

    return id;
}

function normalizeRecordId(value) {
    return normalizeCustomerId(value);
}

function normalizeEmail(value) {
    if (typeof value !== 'string') {
        throw new TypeError('Invalid email address.');
    }

    const email = value.trim().toLowerCase();

    if (!email || email.length > 254) {
        throw new TypeError('Invalid email address.');
    }

    return email;
}

function normalizePurpose(purpose) {
    if (
        !Object.values(AUTH_CODE_PURPOSES)
            .includes(purpose)
    ) {
        throw new TypeError(
            'Unsupported authentication code purpose.',
        );
    }

    return purpose;
}

function normalizePositiveInteger(
    value,
    name,
    maximum = Number.MAX_SAFE_INTEGER,
) {
    if (
        !Number.isSafeInteger(value)
        || value < 1
        || value > maximum
    ) {
        throw new TypeError(`Invalid ${name}.`);
    }

    return value;
}

function normalizeAuthVersion(value) {
    const version = Number(value);

    return normalizePositiveInteger(
        version,
        'authentication version',
        4294967295,
    );
}

function normalizeHash(value, maximumLength = 255) {
    if (
        typeof value !== 'string'
        || !value
        || value.length > maximumLength
    ) {
        throw new TypeError('Invalid authentication hash.');
    }

    return value;
}

function normalizeTokenHash(value) {
    if (
        typeof value !== 'string'
        || !/^[a-f0-9]{64}$/u.test(value)
    ) {
        throw new TypeError(
            'Invalid password reset token hash.',
        );
    }

    return value;
}

function normalizeCleanupLimit(value) {
    return normalizePositiveInteger(
        value,
        'cleanup limit',
        10000,
    );
}

// ==================================================
// DATABASE EXECUTOR
// ==================================================

const defaultExecutor = Object.freeze({
    queryOne,
    queryMany,
    execute,
});

function getExecutor(transaction = null) {
    return transaction ?? defaultExecutor;
}

function requireTransaction(transaction) {
    if (
        !transaction
        || typeof transaction.queryOne !== 'function'
        || typeof transaction.execute !== 'function'
    ) {
        throw new TypeError(
            'An active database transaction is required.',
        );
    }

    return transaction;
}

function buildResult(status, data = {}) {
    return {
        success: status === AUTH_OPERATION_RESULTS.SUCCESS,
        status,
        ...data,
    };
}

// ==================================================
// CUSTOMER LOOKUP
// ==================================================

export async function findCustomerById(
    customerId,
    {
        transaction = null,
        includeCredentials = false,
    } = {},
) {
    const executor = getExecutor(transaction);
    const id = normalizeCustomerId(customerId);

    const columns = includeCredentials
        ? CUSTOMER_CREDENTIAL_COLUMNS
        : CUSTOMER_COLUMNS;

    return executor.queryOne(
        `
            SELECT ${columns}
            FROM customers
            WHERE id = ?
            LIMIT 1
        `,
        [id],
    );
}

export async function findCustomerByEmail(
    email,
    {
        transaction = null,
        includeCredentials = true,
    } = {},
) {
    const executor = getExecutor(transaction);
    const normalizedEmail = normalizeEmail(email);

    const columns = includeCredentials
        ? CUSTOMER_CREDENTIAL_COLUMNS
        : CUSTOMER_COLUMNS;

    return executor.queryOne(
        `
            SELECT ${columns}
            FROM customers
            WHERE email = ?
            LIMIT 1
        `,
        [normalizedEmail],
    );
}

export async function findCustomerCredentialsById(
    customerId,
    transaction = null,
) {
    return findCustomerById(customerId, {
        transaction,
        includeCredentials: true,
    });
}

export async function findCustomerCredentialsByEmail(
    email,
    transaction = null,
) {
    return findCustomerByEmail(email, {
        transaction,
        includeCredentials: true,
    });
}

export async function customerEmailExists(
    email,
    transaction = null,
) {
    const executor = getExecutor(transaction);

    const result = await executor.queryOne(
        `
            SELECT id
            FROM customers
            WHERE email = ?
            LIMIT 1
        `,
        [normalizeEmail(email)],
    );

    return Boolean(result);
}

// ==================================================
// CUSTOMER ROW LOCKING
// ==================================================

export async function lockCustomerById(
    transaction,
    customerId,
) {
    const executor = requireTransaction(transaction);

    return executor.queryOne(
        `
            SELECT
                ${CUSTOMER_CREDENTIAL_COLUMNS},

                CASE
                    WHEN locked_until IS NOT NULL
                    AND locked_until > UTC_TIMESTAMP()
                    THEN 1
                    ELSE 0
                END AS is_locked

            FROM customers
            WHERE id = ?
            LIMIT 1
            FOR UPDATE
        `,
        [normalizeCustomerId(customerId)],
    );
}

export async function lockCustomerByEmail(
    transaction,
    email,
) {
    const executor = requireTransaction(transaction);

    return executor.queryOne(
        `
            SELECT
                ${CUSTOMER_CREDENTIAL_COLUMNS},

                CASE
                    WHEN locked_until IS NOT NULL
                    AND locked_until > UTC_TIMESTAMP()
                    THEN 1
                    ELSE 0
                END AS is_locked

            FROM customers
            WHERE email = ?
            LIMIT 1
            FOR UPDATE
        `,
        [normalizeEmail(email)],
    );
}

// ==================================================
// CUSTOMER AUTHENTICATION STATE
// ==================================================

export async function findCustomerAuthenticationState(
    customerId,
    transaction = null,
) {
    const executor = getExecutor(transaction);

    return executor.queryOne(
        `
            SELECT
                id,
                email,
                status,
                email_verified_at,
                auth_version,
                failed_login_attempts,
                locked_until,
                last_login_at,

                CASE
                    WHEN locked_until IS NOT NULL
                    AND locked_until > UTC_TIMESTAMP()
                    THEN 1
                    ELSE 0
                END AS is_locked,

                CASE
                    WHEN locked_until > UTC_TIMESTAMP()
                    THEN TIMESTAMPDIFF(
                        SECOND,
                        UTC_TIMESTAMP(),
                        locked_until
                    )
                    ELSE 0
                END AS lockout_remaining_seconds

            FROM customers
            WHERE id = ?
            LIMIT 1
        `,
        [normalizeCustomerId(customerId)],
    );
}

// ==================================================
// LEGAL DOCUMENTS
// ==================================================

export async function findPublishedLegalDocuments(
    {
        transaction = null,
        lock = false,
    } = {},
) {
    if (lock) {
        requireTransaction(transaction);
    }

    const executor = getExecutor(transaction);

    const rows = await executor.queryMany(
        `
            SELECT
                page_key,
                title,
                version,
                effective_date,
                published_at

            FROM website_pages

            WHERE page_key IN (
                'terms',
                'privacy-policy'
            )

            AND status = 'published'
            AND version IS NOT NULL
            AND version <> ''
            AND effective_date IS NOT NULL
            AND effective_date <= UTC_DATE()
            AND published_at IS NOT NULL
            AND published_at <= UTC_TIMESTAMP()

            ORDER BY page_key

            ${lock ? 'FOR SHARE' : ''}
        `,
    );

    return {
        terms: rows.find(
            (row) => row.page_key === 'terms',
        ) ?? null,

        privacyPolicy: rows.find(
            (row) => row.page_key === 'privacy-policy',
        ) ?? null,
    };
}

// ==================================================
// CUSTOMER PREFERENCES
// ==================================================

export async function createCustomerPreferences(
    transaction,
    customerId,
    {
        newsletterSubscribed = false,
        marketingEmails = false,
        marketingSms = false,
    } = {},
) {
    const executor = requireTransaction(transaction);

    const id = normalizeCustomerId(customerId);

    await executor.execute(
        `
            INSERT INTO customer_preferences (
                customer_id,
                newsletter_enabled,
                marketing_emails,
                marketing_sms
            )
            VALUES (?, ?, ?, ?)
        `,
        [
            id,
            newsletterSubscribed === true,
            marketingEmails === true,
            marketingSms === true,
        ],
    );

    return executor.queryOne(
        `
            SELECT ${PREFERENCE_COLUMNS}
            FROM customer_preferences
            WHERE customer_id = ?
            LIMIT 1
        `,
        [id],
    );
}

export async function findAuthenticationPreferences(
    customerId,
    transaction = null,
) {
    const executor = getExecutor(transaction);

    return executor.queryOne(
        `
            SELECT ${PREFERENCE_COLUMNS}
            FROM customer_preferences
            WHERE customer_id = ?
            LIMIT 1
        `,
        [normalizeCustomerId(customerId)],
    );
}

// ==================================================
// CUSTOMER REGISTRATION
// ==================================================

export async function createCustomer(
    data,
    {
        requirePublishedLegalDocuments = true,
    } = {},
) {
    const email = normalizeEmail(data.email);

    const passwordHash = normalizeHash(
        data.passwordHash,
    );

    if (
        data.acceptedTerms !== true
        || data.acceptedPrivacyPolicy !== true
    ) {
        throw new TypeError(
            'Legal consent is required for registration.',
        );
    }

    return withTransaction(async (transaction) => {
        let termsVersion = null;
        let privacyPolicyVersion = null;

        if (requirePublishedLegalDocuments) {
            const documents =
                await findPublishedLegalDocuments({
                    transaction,
                    lock: true,
                });

            if (
                !documents.terms
                || !documents.privacyPolicy
            ) {
                return buildResult(
                    AUTH_OPERATION_RESULTS
                        .LEGAL_DOCUMENTS_UNAVAILABLE,
                );
            }

            termsVersion = documents.terms.version;

            privacyPolicyVersion =
                documents.privacyPolicy.version;

            if (
                data.termsVersion !== termsVersion
                || data.privacyPolicyVersion
                !== privacyPolicyVersion
            ) {
                return buildResult(
                    AUTH_OPERATION_RESULTS
                        .LEGAL_VERSION_CHANGED,
                    {
                        termsVersion,
                        privacyPolicyVersion,
                    },
                );
            }
        }

        await transaction.execute(
            `
                INSERT INTO customers (
                    first_name,
                    last_name,
                    email,
                    phone,
                    password_hash,
                    status,
                    auth_version,
                    failed_login_attempts,
                    terms_accepted_at,
                    privacy_accepted_at,
                    terms_version,
                    privacy_policy_version
                )
                VALUES (
                    ?, ?, ?, ?, ?,
                    'active',
                    1,
                    0,
                    UTC_TIMESTAMP(),
                    UTC_TIMESTAMP(),
                    ?,
                    ?
                )
            `,
            [
                data.firstName,
                data.lastName,
                email,
                data.phone || null,
                passwordHash,
                termsVersion,
                privacyPolicyVersion,
            ],
        );

        // Retrieve the identifier as a string to preserve
        // the precision of MySQL BIGINT identifiers.

        const inserted = await transaction.queryOne(
            `
                SELECT CAST(
                    LAST_INSERT_ID() AS CHAR
                ) AS customer_id
            `,
        );

        const customerId = normalizeCustomerId(
            inserted.customer_id,
        );

        const preferences =
            await createCustomerPreferences(
                transaction,
                customerId,
                {
                    newsletterSubscribed:
                        data.newsletterSubscribed === true,

                    marketingEmails:
                        data.marketingEmails === true,

                    marketingSms:
                        data.marketingSms === true,
                },
            );

        const customer = await findCustomerById(
            customerId,
            { transaction },
        );

        return buildResult(
            AUTH_OPERATION_RESULTS.SUCCESS,
            {
                customer,
                preferences,
            },
        );
    });
}

// ==================================================
// FAILED LOGIN TRACKING
// ==================================================

export async function recordFailedLogin(
    customerId,
    {
        expectedAuthVersion,
        maxAttempts = authConfig.maxLoginAttempts,
        lockoutMinutes = authConfig.lockoutMinutes,
    } = {},
) {
    const id = normalizeCustomerId(customerId);

    const expectedVersion =
        normalizeAuthVersion(expectedAuthVersion);

    const maximum = normalizePositiveInteger(
        maxAttempts,
        'maximum login attempts',
        1000,
    );

    const duration = normalizePositiveInteger(
        lockoutMinutes,
        'lockout duration',
        525600,
    );

    return withTransaction(async (transaction) => {
        const customer = await lockCustomerById(
            transaction,
            id,
        );

        if (!customer) {
            return buildResult(
                AUTH_OPERATION_RESULTS.NOT_FOUND,
            );
        }

        if (
            Number(customer.auth_version)
            !== expectedVersion
        ) {
            return buildResult(
                AUTH_OPERATION_RESULTS.CREDENTIALS_CHANGED,
            );
        }

        if (
            customer.status
            !== AUTH_CUSTOMER_STATUSES.ACTIVE
        ) {
            return buildResult(
                AUTH_OPERATION_RESULTS.ACCOUNT_UNAVAILABLE,
            );
        }

        if (Number(customer.is_locked) === 1) {
            return buildResult(
                AUTH_OPERATION_RESULTS.ACCOUNT_LOCKED,
                {
                    failedAttempts: Number(
                        customer.failed_login_attempts,
                    ),

                    lockedUntil: customer.locked_until,
                },
            );
        }

        // A previously expired lockout begins a new
        // failed-login attempt window.

        const previousAttempts = customer.locked_until
            ? 0
            : Number(customer.failed_login_attempts);

        const failedAttempts = Math.min(
            previousAttempts + 1,
            maximum,
        );

        const shouldLock = failedAttempts >= maximum;

        await transaction.execute(
            `
                UPDATE customers

                SET failed_login_attempts = ?,

                    locked_until = CASE
                        WHEN ? = 1
                        THEN TIMESTAMPADD(
                            MINUTE,
                            ?,
                            UTC_TIMESTAMP()
                        )
                        ELSE NULL
                    END

                WHERE id = ?
            `,
            [
                failedAttempts,
                shouldLock ? 1 : 0,
                duration,
                id,
            ],
        );

        const state =
            await findCustomerAuthenticationState(
                id,
                transaction,
            );

        return buildResult(
            shouldLock
                ? AUTH_OPERATION_RESULTS.ACCOUNT_LOCKED
                : AUTH_OPERATION_RESULTS.SUCCESS,
            {
                failedAttempts,

                remainingAttempts: Math.max(
                    0,
                    maximum - failedAttempts,
                ),

                locked: shouldLock,

                lockedUntil:
                    state?.locked_until ?? null,

                retryAfterSeconds:
                    Number(
                        state?.lockout_remaining_seconds ?? 0,
                    ),
            },
        );
    });
}

// ==================================================
// SUCCESSFUL LOGIN TRACKING
// ==================================================

export async function recordSuccessfulLogin(
    customerId,
    {
        expectedAuthVersion,
        requireVerifiedEmail =
        authConfig.emailVerification.enabled,
    } = {},
) {
    const id = normalizeCustomerId(customerId);

    const expectedVersion =
        normalizeAuthVersion(expectedAuthVersion);

    return withTransaction(async (transaction) => {
        const customer = await lockCustomerById(
            transaction,
            id,
        );

        if (!customer) {
            return buildResult(
                AUTH_OPERATION_RESULTS.NOT_FOUND,
            );
        }

        if (
            Number(customer.auth_version)
            !== expectedVersion
        ) {
            return buildResult(
                AUTH_OPERATION_RESULTS.CREDENTIALS_CHANGED,
            );
        }

        if (
            customer.status
            !== AUTH_CUSTOMER_STATUSES.ACTIVE
        ) {
            return buildResult(
                AUTH_OPERATION_RESULTS.ACCOUNT_UNAVAILABLE,
            );
        }

        if (Number(customer.is_locked) === 1) {
            return buildResult(
                AUTH_OPERATION_RESULTS.ACCOUNT_LOCKED,
                {
                    lockedUntil: customer.locked_until,
                },
            );
        }

        if (
            requireVerifiedEmail
            && !customer.email_verified_at
        ) {
            return {
                success: false,
                status: 'email_verification_required',
            };
        }

        await transaction.execute(
            `
                UPDATE customers

                SET
                    failed_login_attempts = 0,
                    locked_until = NULL,
                    last_login_at = UTC_TIMESTAMP()

                WHERE id = ?
            `,
            [id],
        );

        return buildResult(
            AUTH_OPERATION_RESULTS.SUCCESS,
            {
                customer: await findCustomerById(
                    id,
                    { transaction },
                ),
            },
        );
    });
}

// ==================================================
// AUTHENTICATION CODE LOOKUP
// ==================================================

export async function findLatestAuthenticationCode(
    customerId,
    purpose,
    {
        transaction = null,
        lock = false,
    } = {},
) {
    if (lock) {
        requireTransaction(transaction);
    }

    const executor = getExecutor(transaction);

    return executor.queryOne(
        `
            SELECT
                ${AUTH_CODE_COLUMNS},

                CASE
                    WHEN expires_at <= UTC_TIMESTAMP()
                    THEN 1
                    ELSE 0
                END AS is_expired,

                TIMESTAMPDIFF(
                    SECOND,
                    created_at,
                    UTC_TIMESTAMP()
                ) AS age_seconds

            FROM auth_codes

            WHERE customer_id = ?
              AND purpose = ?

            ORDER BY id DESC
            LIMIT 1

            ${lock ? 'FOR UPDATE' : ''}
        `,
        [
            normalizeCustomerId(customerId),
            normalizePurpose(purpose),
        ],
    );
}

export async function findAuthenticationCodeById(
    codeId,
    transaction = null,
) {
    const executor = getExecutor(transaction);

    return executor.queryOne(
        `
            SELECT
                ${AUTH_CODE_COLUMNS},

                CASE
                    WHEN expires_at <= UTC_TIMESTAMP()
                    THEN 1
                    ELSE 0
                END AS is_expired

            FROM auth_codes
            WHERE id = ?
            LIMIT 1
        `,
        [normalizeRecordId(codeId)],
    );
}

// ==================================================
// AUTHENTICATION CODE INVALIDATION
// ==================================================

export async function invalidateAuthenticationCodes(
    transaction,
    customerId,
    purpose,
) {
    const executor = requireTransaction(transaction);

    const result = await executor.execute(
        `
            UPDATE auth_codes

            SET used_at = UTC_TIMESTAMP()

            WHERE customer_id = ?
              AND purpose = ?
              AND used_at IS NULL
        `,
        [
            normalizeCustomerId(customerId),
            normalizePurpose(purpose),
        ],
    );

    return result.affectedRows;
}

// ==================================================
// CREATE EMAIL VERIFICATION CODE
// ==================================================

export async function createEmailVerificationCode(
    customerId,
    {
        codeHash,
        expiryMinutes =
        authConfig.emailVerification.expiryMinutes,

        resendSeconds =
        authConfig.emailVerification.resendSeconds,
    } = {},
) {
    const id = normalizeCustomerId(customerId);
    const hash = normalizeHash(codeHash);

    const expiry = normalizePositiveInteger(
        expiryMinutes,
        'verification expiry',
        1440,
    );

    const cooldown = normalizePositiveInteger(
        resendSeconds,
        'verification cooldown',
        86400,
    );

    return withTransaction(async (transaction) => {
        const customer = await lockCustomerById(
            transaction,
            id,
        );

        if (!customer) {
            return buildResult(
                AUTH_OPERATION_RESULTS.NOT_FOUND,
            );
        }

        if (
            customer.status
            !== AUTH_CUSTOMER_STATUSES.ACTIVE
        ) {
            return buildResult(
                AUTH_OPERATION_RESULTS.ACCOUNT_UNAVAILABLE,
            );
        }

        if (customer.email_verified_at) {
            return buildResult(
                AUTH_OPERATION_RESULTS.ALREADY_VERIFIED,
            );
        }

        const previous =
            await findLatestAuthenticationCode(
                id,
                AUTH_CODE_PURPOSES.EMAIL_VERIFICATION,
                {
                    transaction,
                    lock: true,
                },
            );

        if (
            previous
            && Number(previous.age_seconds) < cooldown
        ) {
            return buildResult(
                AUTH_OPERATION_RESULTS.COOLDOWN_ACTIVE,
                {
                    retryAfterSeconds: Math.max(
                        1,
                        cooldown - Number(
                            previous.age_seconds,
                        ),
                    ),
                },
            );
        }

        await invalidateAuthenticationCodes(
            transaction,
            id,
            AUTH_CODE_PURPOSES.EMAIL_VERIFICATION,
        );

        await transaction.execute(
            `
                INSERT INTO auth_codes (
                    customer_id,
                    purpose,
                    code_hash,
                    attempts,
                    expires_at
                )

                VALUES (
                    ?,
                    'email_verification',
                    ?,
                    0,
                    TIMESTAMPADD(
                        MINUTE,
                        ?,
                        UTC_TIMESTAMP()
                    )
                )
            `,
            [
                id,
                hash,
                expiry,
            ],
        );

        const code =
            await findLatestAuthenticationCode(
                id,
                AUTH_CODE_PURPOSES.EMAIL_VERIFICATION,
                { transaction },
            );

        return buildResult(
            AUTH_OPERATION_RESULTS.SUCCESS,
            {
                codeId: String(code.id),
                customerId: id,
                email: customer.email,
                expiresAt: code.expires_at,
                resendAfterSeconds: cooldown,
            },
        );
    });
}

// ==================================================
// EMAIL VERIFICATION COMPLETION
// ==================================================

export async function completeEmailVerification(
    customerId,
    {
        codeId,
        expectedCodeHash,
        matches,
        maxAttempts =
        authConfig.emailVerification.maxAttempts,
    } = {},
) {
    const id = normalizeCustomerId(customerId);
    const verificationId = normalizeRecordId(codeId);

    const hash = normalizeHash(expectedCodeHash);

    const maximum = normalizePositiveInteger(
        maxAttempts,
        'maximum verification attempts',
        100,
    );

    if (typeof matches !== 'boolean') {
        throw new TypeError(
            'A verification result is required.',
        );
    }

    return withTransaction(async (transaction) => {
        const customer = await lockCustomerById(
            transaction,
            id,
        );

        if (!customer) {
            return buildResult(
                AUTH_OPERATION_RESULTS.NOT_FOUND,
            );
        }

        if (
            customer.status
            !== AUTH_CUSTOMER_STATUSES.ACTIVE
        ) {
            return buildResult(
                AUTH_OPERATION_RESULTS.ACCOUNT_UNAVAILABLE,
            );
        }

        if (customer.email_verified_at) {
            return buildResult(
                AUTH_OPERATION_RESULTS.ALREADY_VERIFIED,
            );
        }

        const code =
            await findLatestAuthenticationCode(
                id,
                AUTH_CODE_PURPOSES.EMAIL_VERIFICATION,
                {
                    transaction,
                    lock: true,
                },
            );

        if (
            !code
            || String(code.id) !== verificationId
            || code.code_hash !== hash
        ) {
            return buildResult(
                AUTH_OPERATION_RESULTS.INVALID_CODE,
            );
        }

        if (code.used_at) {
            return buildResult(
                AUTH_OPERATION_RESULTS.ALREADY_USED,
            );
        }

        if (Number(code.is_expired) === 1) {
            return buildResult(
                AUTH_OPERATION_RESULTS.EXPIRED,
            );
        }

        const attempts = Number(code.attempts);

        if (attempts >= maximum) {
            return buildResult(
                AUTH_OPERATION_RESULTS.MAX_ATTEMPTS_REACHED,
            );
        }

        if (!matches) {
            const nextAttempts = attempts + 1;

            await transaction.execute(
                `
                    UPDATE auth_codes
                    SET attempts = ?
                    WHERE id = ?
                `,
                [
                    nextAttempts,
                    verificationId,
                ],
            );

            return buildResult(
                nextAttempts >= maximum
                    ? AUTH_OPERATION_RESULTS
                        .MAX_ATTEMPTS_REACHED
                    : AUTH_OPERATION_RESULTS.INVALID_CODE,
                {
                    remainingAttempts: Math.max(
                        0,
                        maximum - nextAttempts,
                    ),
                },
            );
        }

        await transaction.execute(
            `
                UPDATE customers

                SET email_verified_at = UTC_TIMESTAMP()

                WHERE id = ?
                  AND email_verified_at IS NULL
            `,
            [id],
        );

        await invalidateAuthenticationCodes(
            transaction,
            id,
            AUTH_CODE_PURPOSES.EMAIL_VERIFICATION,
        );

        return buildResult(
            AUTH_OPERATION_RESULTS.SUCCESS,
            {
                customer: await findCustomerById(
                    id,
                    { transaction },
                ),
            },
        );
    });
}

// ==================================================
// PASSWORD RESET TOKEN LOOKUP
// ==================================================

export async function findPasswordResetTokenByHash(
    tokenHash,
    {
        transaction = null,
        lock = false,
    } = {},
) {
    if (lock) {
        requireTransaction(transaction);
    }

    const executor = getExecutor(transaction);

    return executor.queryOne(
        `
            SELECT
                ${RESET_TOKEN_COLUMNS},

                CASE
                    WHEN expires_at <= UTC_TIMESTAMP()
                    THEN 1
                    ELSE 0
                END AS is_expired

            FROM password_reset_tokens

            WHERE token_hash = ?

            LIMIT 1

            ${lock ? 'FOR UPDATE' : ''}
        `,
        [normalizeTokenHash(tokenHash)],
    );
}

export async function findLatestPasswordResetToken(
    customerId,
    {
        transaction = null,
        lock = false,
    } = {},
) {
    if (lock) {
        requireTransaction(transaction);
    }

    const executor = getExecutor(transaction);

    return executor.queryOne(
        `
            SELECT
                ${RESET_TOKEN_COLUMNS},

                TIMESTAMPDIFF(
                    SECOND,
                    created_at,
                    UTC_TIMESTAMP()
                ) AS age_seconds

            FROM password_reset_tokens

            WHERE customer_id = ?

            ORDER BY id DESC
            LIMIT 1

            ${lock ? 'FOR UPDATE' : ''}
        `,
        [normalizeCustomerId(customerId)],
    );
}

// ==================================================
// INVALIDATE PASSWORD RESET TOKENS
// ==================================================

export async function invalidatePasswordResetTokens(
    transaction,
    customerId,
) {
    const executor = requireTransaction(transaction);

    const result = await executor.execute(
        `
            UPDATE password_reset_tokens

            SET used_at = UTC_TIMESTAMP()

            WHERE customer_id = ?
              AND used_at IS NULL
        `,
        [normalizeCustomerId(customerId)],
    );

    return result.affectedRows;
}

// ==================================================
// CREATE PASSWORD RESET TOKEN
// ==================================================

export async function createPasswordResetToken(
    customerId,
    {
        tokenHash,
        expiryMinutes =
        authConfig.passwordReset.expiryMinutes,

        resendSeconds = 60,
    } = {},
) {
    const id = normalizeCustomerId(customerId);

    const hash = normalizeTokenHash(tokenHash);

    const expiry = normalizePositiveInteger(
        expiryMinutes,
        'password reset expiry',
        1440,
    );

    const cooldown = normalizePositiveInteger(
        resendSeconds,
        'password reset cooldown',
        86400,
    );

    return withTransaction(async (transaction) => {
        const customer = await lockCustomerById(
            transaction,
            id,
        );

        if (!customer) {
            return buildResult(
                AUTH_OPERATION_RESULTS.NOT_FOUND,
            );
        }

        if (
            customer.status
            !== AUTH_CUSTOMER_STATUSES.ACTIVE
            || !customer.password_hash
        ) {
            return buildResult(
                AUTH_OPERATION_RESULTS.ACCOUNT_UNAVAILABLE,
            );
        }

        const previous =
            await findLatestPasswordResetToken(
                id,
                {
                    transaction,
                    lock: true,
                },
            );

        if (
            previous
            && Number(previous.age_seconds) < cooldown
        ) {
            return buildResult(
                AUTH_OPERATION_RESULTS.COOLDOWN_ACTIVE,
                {
                    retryAfterSeconds: Math.max(
                        1,
                        cooldown - Number(
                            previous.age_seconds,
                        ),
                    ),
                },
            );
        }

        await invalidatePasswordResetTokens(
            transaction,
            id,
        );

        await transaction.execute(
            `
                INSERT INTO password_reset_tokens (
                    customer_id,
                    token_hash,
                    expires_at
                )

                VALUES (
                    ?,
                    ?,
                    TIMESTAMPADD(
                        MINUTE,
                        ?,
                        UTC_TIMESTAMP()
                    )
                )
            `,
            [
                id,
                hash,
                expiry,
            ],
        );

        const token =
            await findPasswordResetTokenByHash(
                hash,
                { transaction },
            );

        return buildResult(
            AUTH_OPERATION_RESULTS.SUCCESS,
            {
                tokenId: String(token.id),
                customerId: id,
                email: customer.email,
                expiresAt: token.expires_at,
            },
        );
    });
}

// ==================================================
// VALIDATE PASSWORD RESET TOKEN
// ==================================================

export async function getPasswordResetTokenState(
    tokenHash,
) {
    const token =
        await findPasswordResetTokenByHash(tokenHash);

    if (!token) {
        return buildResult(
            AUTH_OPERATION_RESULTS.INVALID_TOKEN,
        );
    }

    if (token.used_at) {
        return buildResult(
            AUTH_OPERATION_RESULTS.ALREADY_USED,
        );
    }

    if (Number(token.is_expired) === 1) {
        return buildResult(
            AUTH_OPERATION_RESULTS.EXPIRED,
        );
    }

    const customer = await findCustomerById(
        token.customer_id,
    );

    if (
        !customer
        || customer.status
        !== AUTH_CUSTOMER_STATUSES.ACTIVE
    ) {
        return buildResult(
            AUTH_OPERATION_RESULTS.ACCOUNT_UNAVAILABLE,
        );
    }

    return buildResult(
        AUTH_OPERATION_RESULTS.SUCCESS,
        {
            customerId: String(token.customer_id),
            expiresAt: token.expires_at,
        },
    );
}

// ==================================================
// INTERNAL PASSWORD UPDATE
// ==================================================

async function updatePasswordCredentials(
    transaction,
    customerId,
    passwordHash,
) {
    const executor = requireTransaction(transaction);

    const id = normalizeCustomerId(customerId);
    const hash = normalizeHash(passwordHash);

    const result = await executor.execute(
        `
            UPDATE customers

            SET
                password_hash = ?,
                auth_version = auth_version + 1,
                failed_login_attempts = 0,
                locked_until = NULL

            WHERE id = ?
              AND status = 'active'
        `,
        [
            hash,
            id,
        ],
    );

    if (result.affectedRows !== 1) {
        throw new Error(
            'The customer password could not be updated.',
        );
    }

    await invalidatePasswordResetTokens(
        transaction,
        id,
    );

    return findCustomerById(
        id,
        { transaction },
    );
}

// ==================================================
// COMPLETE PASSWORD RESET
// ==================================================

export async function completePasswordReset(
    {
        tokenHash,
        passwordHash,
    } = {},
) {
    const hash = normalizeTokenHash(tokenHash);

    const newPasswordHash =
        normalizeHash(passwordHash);

    // Locate the owner before starting the transaction.
    // The token is checked again after acquiring locks.

    const initialToken =
        await findPasswordResetTokenByHash(hash);

    if (!initialToken) {
        return buildResult(
            AUTH_OPERATION_RESULTS.INVALID_TOKEN,
        );
    }

    const customerId = normalizeCustomerId(
        initialToken.customer_id,
    );

    return withTransaction(async (transaction) => {
        // Always lock the customer before authentication
        // records to maintain consistent lock ordering.

        const customer = await lockCustomerById(
            transaction,
            customerId,
        );

        if (
            !customer
            || customer.status
            !== AUTH_CUSTOMER_STATUSES.ACTIVE
        ) {
            return buildResult(
                AUTH_OPERATION_RESULTS.ACCOUNT_UNAVAILABLE,
            );
        }

        const token =
            await findPasswordResetTokenByHash(
                hash,
                {
                    transaction,
                    lock: true,
                },
            );

        if (
            !token
            || String(token.customer_id) !== customerId
        ) {
            return buildResult(
                AUTH_OPERATION_RESULTS.INVALID_TOKEN,
            );
        }

        if (token.used_at) {
            return buildResult(
                AUTH_OPERATION_RESULTS.ALREADY_USED,
            );
        }

        if (Number(token.is_expired) === 1) {
            return buildResult(
                AUTH_OPERATION_RESULTS.EXPIRED,
            );
        }

        const updatedCustomer =
            await updatePasswordCredentials(
                transaction,
                customerId,
                newPasswordHash,
            );

        return buildResult(
            AUTH_OPERATION_RESULTS.SUCCESS,
            {
                customerId,

                authVersion: Number(
                    updatedCustomer.auth_version,
                ),

                requiresLogin: true,
            },
        );
    });
}

// ==================================================
// AUTHENTICATED PASSWORD CHANGE
// ==================================================

export async function changeCustomerPassword(
    customerId,
    {
        passwordHash,
        expectedAuthVersion,
        expectedPasswordHash,
    } = {},
) {
    const id = normalizeCustomerId(customerId);

    const newHash = normalizeHash(passwordHash);

    const previousHash = normalizeHash(
        expectedPasswordHash,
    );

    const expectedVersion =
        normalizeAuthVersion(expectedAuthVersion);

    return withTransaction(async (transaction) => {
        const customer = await lockCustomerById(
            transaction,
            id,
        );

        if (!customer) {
            return buildResult(
                AUTH_OPERATION_RESULTS.NOT_FOUND,
            );
        }

        if (
            customer.status
            !== AUTH_CUSTOMER_STATUSES.ACTIVE
        ) {
            return buildResult(
                AUTH_OPERATION_RESULTS.ACCOUNT_UNAVAILABLE,
            );
        }

        if (
            Number(customer.auth_version)
            !== expectedVersion
            || customer.password_hash !== previousHash
        ) {
            return buildResult(
                AUTH_OPERATION_RESULTS.CREDENTIALS_CHANGED,
            );
        }

        const updatedCustomer =
            await updatePasswordCredentials(
                transaction,
                id,
                newHash,
            );

        return buildResult(
            AUTH_OPERATION_RESULTS.SUCCESS,
            {
                customerId: id,

                authVersion: Number(
                    updatedCustomer.auth_version,
                ),

                requiresLogin: true,
            },
        );
    });
}

// ==================================================
// AUTHENTICATION VERSION MANAGEMENT
// ==================================================

export async function getCustomerAuthVersion(
    customerId,
    transaction = null,
) {
    const executor = getExecutor(transaction);

    const row = await executor.queryOne(
        `
            SELECT auth_version
            FROM customers
            WHERE id = ?
            LIMIT 1
        `,
        [normalizeCustomerId(customerId)],
    );

    return row
        ? Number(row.auth_version)
        : null;
}

export async function incrementCustomerAuthVersion(
    customerId,
    {
        expectedAuthVersion = null,
    } = {},
) {
    const id = normalizeCustomerId(customerId);

    return withTransaction(async (transaction) => {
        const customer = await lockCustomerById(
            transaction,
            id,
        );

        if (!customer) {
            return buildResult(
                AUTH_OPERATION_RESULTS.NOT_FOUND,
            );
        }

        if (
            expectedAuthVersion !== null
            && Number(customer.auth_version)
            !== normalizeAuthVersion(
                expectedAuthVersion,
            )
        ) {
            return buildResult(
                AUTH_OPERATION_RESULTS.CREDENTIALS_CHANGED,
            );
        }

        await transaction.execute(
            `
                UPDATE customers

                SET auth_version = auth_version + 1

                WHERE id = ?
            `,
            [id],
        );

        return buildResult(
            AUTH_OPERATION_RESULTS.SUCCESS,
            {
                customerId: id,

                authVersion:
                    await getCustomerAuthVersion(
                        id,
                        transaction,
                    ),
            },
        );
    });
}

// ==================================================
// RESET LOGIN SECURITY STATE
// ==================================================

export async function clearCustomerLoginFailures(
    customerId,
    transaction = null,
) {
    const executor = getExecutor(transaction);

    const result = await executor.execute(
        `
            UPDATE customers

            SET
                failed_login_attempts = 0,
                locked_until = NULL

            WHERE id = ?
        `,
        [normalizeCustomerId(customerId)],
    );

    return result.affectedRows;
}

// ==================================================
// AUTHENTICATION CODE CLEANUP
// ==================================================

export async function deleteExpiredAuthenticationCodes(
    {
        retentionDays = 7,
        limit = 1000,
    } = {},
) {
    const retention = normalizePositiveInteger(
        retentionDays,
        'authentication code retention',
        365,
    );

    const batchSize = normalizeCleanupLimit(limit);

    const result = await execute(
        `
            DELETE FROM auth_codes

            WHERE expires_at <= TIMESTAMPADD(
                DAY,
                ?,
                UTC_TIMESTAMP()
            )

            ORDER BY expires_at

            LIMIT ?
        `,
        [
            -retention,
            batchSize,
        ],
    );

    return result.affectedRows;
}

// ==================================================
// PASSWORD RESET TOKEN CLEANUP
// ==================================================

export async function deleteExpiredPasswordResetTokens(
    {
        retentionDays = 7,
        limit = 1000,
    } = {},
) {
    const retention = normalizePositiveInteger(
        retentionDays,
        'password reset token retention',
        365,
    );

    const batchSize = normalizeCleanupLimit(limit);

    const result = await execute(
        `
            DELETE FROM password_reset_tokens

            WHERE expires_at <= TIMESTAMPADD(
                DAY,
                ?,
                UTC_TIMESTAMP()
            )

            ORDER BY expires_at

            LIMIT ?
        `,
        [
            -retention,
            batchSize,
        ],
    );

    return result.affectedRows;
}

// ==================================================
// COMBINED AUTHENTICATION CLEANUP
// ==================================================

export async function cleanupExpiredAuthenticationRecords(
    {
        retentionDays = 7,
        limit = 1000,
    } = {},
) {
    const deletedCodes =
        await deleteExpiredAuthenticationCodes({
            retentionDays,
            limit,
        });

    const deletedResetTokens =
        await deleteExpiredPasswordResetTokens({
            retentionDays,
            limit,
        });

    return {
        deletedCodes,
        deletedResetTokens,

        totalDeleted:
            deletedCodes + deletedResetTokens,
    };
}

// ==================================================
// CENTRAL REPOSITORY EXPORT
// ==================================================

export const authRepository = Object.freeze({
    findCustomerById,
    findCustomerByEmail,

    findCustomerCredentialsById,
    findCustomerCredentialsByEmail,

    customerEmailExists,

    lockCustomerById,
    lockCustomerByEmail,

    findCustomerAuthenticationState,

    findPublishedLegalDocuments,

    createCustomerPreferences,
    findAuthenticationPreferences,

    createCustomer,

    recordFailedLogin,
    recordSuccessfulLogin,

    findLatestAuthenticationCode,
    findAuthenticationCodeById,
    invalidateAuthenticationCodes,

    createEmailVerificationCode,
    completeEmailVerification,

    findPasswordResetTokenByHash,
    findLatestPasswordResetToken,
    invalidatePasswordResetTokens,

    createPasswordResetToken,
    getPasswordResetTokenState,
    completePasswordReset,

    changeCustomerPassword,

    getCustomerAuthVersion,
    incrementCustomerAuthVersion,

    clearCustomerLoginFailures,

    deleteExpiredAuthenticationCodes,
    deleteExpiredPasswordResetTokens,
    cleanupExpiredAuthenticationRecords,
});

export default authRepository;
