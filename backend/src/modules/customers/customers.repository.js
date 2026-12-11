import {
    queryOne,
    withTransaction,
} from '../../config/database.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    findCustomerCredentialsById,
    changeCustomerPassword as changeAuthenticationPassword,
    incrementCustomerAuthVersion,
} from '../auth/auth.repository.js';

// ==================================================
// CUSTOMER ACCOUNT CONSTANTS
// ==================================================

export const CUSTOMER_STATUSES = Object.freeze({
    ACTIVE: 'active',
    SUSPENDED: 'suspended',
    INACTIVE: 'inactive',
});

export const CUSTOMER_REPOSITORY_ERROR_CODES = Object.freeze({
    NOT_FOUND: 'CUSTOMER_NOT_FOUND',

    ACCOUNT_UNAVAILABLE:
        'CUSTOMER_ACCOUNT_UNAVAILABLE',

    INVALID_IDENTIFIER:
        'INVALID_CUSTOMER_IDENTIFIER',

    INVALID_PROFILE:
        'INVALID_CUSTOMER_PROFILE',

    INVALID_PREFERENCES:
        'INVALID_CUSTOMER_PREFERENCES',

    INVALID_EMAIL:
        'INVALID_CUSTOMER_EMAIL',

    PHONE_REQUIRED:
        'CUSTOMER_PHONE_REQUIRED',

    UNSUPPORTED_FIELD:
        'UNSUPPORTED_CUSTOMER_FIELD',

    UPDATE_FAILED:
        'CUSTOMER_UPDATE_FAILED',

    PREFERENCES_UPDATE_FAILED:
        'CUSTOMER_PREFERENCES_UPDATE_FAILED',
});

const MAX_CUSTOMER_ID =
    18446744073709551615n;

// ==================================================
// CUSTOMER DATABASE COLUMNS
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
    last_login_at,
    terms_accepted_at,
    privacy_accepted_at,
    terms_version,
    privacy_policy_version,
    created_at,
    updated_at
`;

const CUSTOMER_AUTH_COLUMNS = `
    id,
    first_name,
    last_name,
    email,
    status,
    email_verified_at,
    auth_version
`;

const CUSTOMER_PREFERENCE_COLUMNS = `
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
// UPDATABLE PROFILE FIELDS
// ==================================================

export const CUSTOMER_PROFILE_FIELDS = Object.freeze({
    firstName: 'first_name',

    lastName: 'last_name',

    phone: 'phone',
});

// ==================================================
// UPDATABLE PREFERENCE FIELDS
// ==================================================

export const CUSTOMER_PREFERENCE_FIELDS = Object.freeze({
    newsletterSubscribed:
        'newsletter_enabled',

    emailNotifications:
        'email_notifications',

    smsNotifications:
        'sms_notifications',

    marketingEmails:
        'marketing_emails',

    marketingSms:
        'marketing_sms',

    orderNotifications:
        'order_notifications',

    programNotifications:
        'program_notifications',

    language:
        'language',

    timezone:
        'timezone',

    currency:
        'currency',
});

const BOOLEAN_PREFERENCE_FIELDS = Object.freeze([
    'newsletterSubscribed',

    'emailNotifications',

    'smsNotifications',

    'marketingEmails',

    'marketingSms',

    'orderNotifications',

    'programNotifications',
]);

// ==================================================
// DEFAULT CUSTOMER PREFERENCES
// ==================================================

export const DEFAULT_CUSTOMER_PREFERENCES = Object.freeze({
    newsletterSubscribed: false,

    emailNotifications: true,

    smsNotifications: false,

    marketingEmails: false,

    marketingSms: false,

    orderNotifications: true,

    programNotifications: true,

    language: 'en',

    timezone: 'Africa/Nairobi',

    currency: 'KES',
});

// ==================================================
// CUSTOMER IDENTIFIER VALIDATION
// ==================================================

export function normalizeCustomerIdentifier(value) {
    if (
        typeof value !== 'string'
        && typeof value !== 'number'
        && typeof value !== 'bigint'
    ) {
        throw ApiError.badRequest(
            'Invalid customer identifier.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_IDENTIFIER,
        );
    }

    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        throw ApiError.badRequest(
            'Invalid customer identifier.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_IDENTIFIER,
        );
    }

    const id = String(value);

    if (
        !/^[1-9][0-9]{0,19}$/u.test(id)
        || BigInt(id) > MAX_CUSTOMER_ID
    ) {
        throw ApiError.badRequest(
            'Invalid customer identifier.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_IDENTIFIER,
        );
    }

    return id;
}

// ==================================================
// CUSTOMER EMAIL NORMALIZATION
// ==================================================

function normalizeCustomerEmail(value) {
    if (typeof value !== 'string') {
        throw ApiError.badRequest(
            'Invalid customer email address.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_EMAIL,
        );
    }

    const email =
        value.trim().toLowerCase();

    if (
        email.length === 0
        || email.length > 254
        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)
    ) {
        throw ApiError.badRequest(
            'Invalid customer email address.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_EMAIL,
        );
    }

    return email;
}

// ==================================================
// DATABASE EXECUTOR RESOLUTION
// ==================================================

function getDatabaseExecutor(transaction) {
    if (transaction === null) {
        return {
            queryOne,
        };
    }

    if (
        !transaction
        || typeof transaction.queryOne !== 'function'
        || typeof transaction.execute !== 'function'
    ) {
        throw new TypeError(
            'Invalid database transaction.',
        );
    }

    return transaction;
}

// ==================================================
// UPDATE PAYLOAD VALIDATION
// ==================================================

function assertUpdatePayload(data, errorCode) {
    if (
        !data
        || typeof data !== 'object'
        || Array.isArray(data)
    ) {
        throw ApiError.badRequest(
            'A valid update payload is required.',
            errorCode,
        );
    }

    const prototype =
        Object.getPrototypeOf(data);

    if (
        prototype !== Object.prototype
        && prototype !== null
    ) {
        throw ApiError.badRequest(
            'Invalid update payload.',
            errorCode,
        );
    }

    if (Object.keys(data).length === 0) {
        throw ApiError.badRequest(
            'At least one update field is required.',
            errorCode,
        );
    }
}

function assertSupportedFields(
    data,
    allowedFields,
) {
    for (const field of Object.keys(data)) {
        if (!Object.hasOwn(allowedFields, field)) {
            throw ApiError.badRequest(
                'The update contains an unsupported field.',
                CUSTOMER_REPOSITORY_ERROR_CODES
                    .UNSUPPORTED_FIELD,
            );
        }
    }
}

// ==================================================
// PROFILE FIELD NORMALIZATION
// ==================================================

function normalizeCustomerName(value) {
    if (typeof value !== 'string') {
        throw ApiError.badRequest(
            'Customer names must be valid text.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_PROFILE,
        );
    }

    const name = value.trim();

    if (
        name.length === 0
        || Array.from(name).length > 100
        || /[\p{Cc}\p{Cs}]/u.test(name)
    ) {
        throw ApiError.badRequest(
            'Customer names must contain between 1 and 100 valid characters.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_PROFILE,
        );
    }

    return name;
}

function normalizeCustomerPhone(value) {
    if (
        value === null
        || value === ''
    ) {
        return null;
    }

    if (typeof value !== 'string') {
        throw ApiError.badRequest(
            'Invalid customer phone number.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_PROFILE,
        );
    }

    let phone = value
        .trim()
        .replace(/[\s().-]/gu, '');

    if (!phone) {
        return null;
    }

    if (phone.startsWith('00')) {
        phone = `+${phone.slice(2)}`;
    }

    if (/^0[17][0-9]{8}$/u.test(phone)) {
        phone = `+254${phone.slice(1)}`;
    } else if (
        /^[17][0-9]{8}$/u.test(phone)
    ) {
        phone = `+254${phone}`;
    } else if (
        /^254[17][0-9]{8}$/u.test(phone)
    ) {
        phone = `+${phone}`;
    }

    if (!/^\+[1-9][0-9]{7,14}$/u.test(phone)) {
        throw ApiError.badRequest(
            'A valid international phone number is required.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_PROFILE,
        );
    }

    return phone;
}

// ==================================================
// BUILD PROFILE UPDATE
// ==================================================

export function buildCustomerProfileUpdate(data) {
    assertUpdatePayload(
        data,
        CUSTOMER_REPOSITORY_ERROR_CODES
            .INVALID_PROFILE,
    );

    assertSupportedFields(
        data,
        CUSTOMER_PROFILE_FIELDS,
    );

    const fields = [];

    const values = [];

    for (
        const [field, column]
        of Object.entries(CUSTOMER_PROFILE_FIELDS)
    ) {
        if (!Object.hasOwn(data, field)) {
            continue;
        }

        const value = field === 'phone'
            ? normalizeCustomerPhone(data[field])
            : normalizeCustomerName(data[field]);

        fields.push(`${column} = ?`);

        values.push(value);
    }

    return {
        fields,
        values,
    };
}

// ==================================================
// PREFERENCE FIELD NORMALIZATION
// ==================================================

function normalizeBooleanPreference(value) {
    if (typeof value !== 'boolean') {
        throw ApiError.badRequest(
            'Notification and marketing preferences must be boolean values.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_PREFERENCES,
        );
    }

    return value ? 1 : 0;
}

function normalizeLanguagePreference(value) {
    if (typeof value !== 'string') {
        throw ApiError.badRequest(
            'Invalid language preference.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_PREFERENCES,
        );
    }

    const language = value.trim();

    if (
        language.length > 10
        || !/^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/u.test(language)
    ) {
        throw ApiError.badRequest(
            'Invalid language preference.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_PREFERENCES,
        );
    }

    try {
        const normalized =
            Intl.getCanonicalLocales(language)[0];

        if (normalized.length > 10) {
            throw new Error(
                'Language identifier exceeds database limit.',
            );
        }

        return normalized;
    } catch {
        throw ApiError.badRequest(
            'Unsupported language identifier.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_PREFERENCES,
        );
    }
}

function normalizeTimezonePreference(value) {
    if (
        typeof value !== 'string'
        || value.trim().length === 0
        || value.trim().length > 100
    ) {
        throw ApiError.badRequest(
            'Invalid timezone preference.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_PREFERENCES,
        );
    }

    try {
        return new Intl.DateTimeFormat(
            'en',
            {
                timeZone: value.trim(),
            },
        ).resolvedOptions().timeZone;
    } catch {
        throw ApiError.badRequest(
            'Unsupported timezone preference.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_PREFERENCES,
        );
    }
}

function normalizeCurrencyPreference(value) {
    if (typeof value !== 'string') {
        throw ApiError.badRequest(
            'Invalid currency preference.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_PREFERENCES,
        );
    }

    const currency =
        value.trim().toUpperCase();

    if (currency !== 'KES') {
        throw ApiError.badRequest(
            'The storefront currently supports Kenyan shillings only.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .INVALID_PREFERENCES,
        );
    }

    return currency;
}

function normalizePreferenceValue(field, value) {
    if (BOOLEAN_PREFERENCE_FIELDS.includes(field)) {
        return normalizeBooleanPreference(value);
    }

    switch (field) {
        case 'language':
            return normalizeLanguagePreference(value);

        case 'timezone':
            return normalizeTimezonePreference(value);

        case 'currency':
            return normalizeCurrencyPreference(value);

        default:
            throw ApiError.badRequest(
                'Unsupported customer preference.',
                CUSTOMER_REPOSITORY_ERROR_CODES
                    .UNSUPPORTED_FIELD,
            );
    }
}

// ==================================================
// BUILD PREFERENCE UPDATE
// ==================================================

export function buildCustomerPreferencesUpdate(data) {
    assertUpdatePayload(
        data,
        CUSTOMER_REPOSITORY_ERROR_CODES
            .INVALID_PREFERENCES,
    );

    assertSupportedFields(
        data,
        CUSTOMER_PREFERENCE_FIELDS,
    );

    const fields = [];

    const values = [];

    for (
        const [field, column]
        of Object.entries(CUSTOMER_PREFERENCE_FIELDS)
    ) {
        if (!Object.hasOwn(data, field)) {
            continue;
        }

        fields.push(`${column} = ?`);

        values.push(
            normalizePreferenceValue(
                field,
                data[field],
            ),
        );
    }

    return {
        fields,
        values,
    };
}

// ==================================================
// FIND CUSTOMER BY ID
// ==================================================

export async function findCustomerById(
    customerId,
    {
        transaction = null,
        lock = false,
    } = {},
) {
    const id =
        normalizeCustomerIdentifier(customerId);

    if (lock && !transaction) {
        throw new TypeError(
            'Customer row locking requires a transaction.',
        );
    }

    const database =
        getDatabaseExecutor(transaction);

    return database.queryOne(
        `
            SELECT
                ${CUSTOMER_COLUMNS}
            FROM customers
            WHERE id = ?
            LIMIT 1
            ${lock ? 'FOR UPDATE' : ''}
        `,
        [id],
    );
}

// ==================================================
// FIND CUSTOMER BY EMAIL
// ==================================================

export async function findCustomerByEmail(
    value,
    {
        transaction = null,
        lock = false,
    } = {},
) {
    const email =
        normalizeCustomerEmail(value);

    if (lock && !transaction) {
        throw new TypeError(
            'Customer row locking requires a transaction.',
        );
    }

    const database =
        getDatabaseExecutor(transaction);

    return database.queryOne(
        `
            SELECT
                ${CUSTOMER_COLUMNS}
            FROM customers
            WHERE email = ?
            LIMIT 1
            ${lock ? 'FOR UPDATE' : ''}
        `,
        [email],
    );
}

// ==================================================
// CUSTOMER EXISTENCE CHECK
// ==================================================

export async function customerExists(
    customerId,
    {
        transaction = null,
    } = {},
) {
    const id =
        normalizeCustomerIdentifier(customerId);

    const database =
        getDatabaseExecutor(transaction);

    const row = await database.queryOne(
        `
            SELECT id
            FROM customers
            WHERE id = ?
            LIMIT 1
        `,
        [id],
    );

    return Boolean(row);
}

// ==================================================
// CUSTOMER AUTHENTICATION RECORD
// ==================================================

export async function findCustomerAuthRecordById(
    customerId,
) {
    const id =
        normalizeCustomerIdentifier(customerId);

    const customer = await queryOne(
        `
            SELECT
                ${CUSTOMER_AUTH_COLUMNS}
            FROM customers
            WHERE id = ?
            LIMIT 1
        `,
        [id],
    );

    if (!customer) {
        return null;
    }

    return {
        id: String(customer.id),

        firstName:
            customer.first_name,

        lastName:
            customer.last_name,

        email:
            customer.email,

        status:
            customer.status,

        authVersion:
            Number(customer.auth_version),

        emailVerified:
            Boolean(customer.email_verified_at),

        phoneVerified: false,
    };
}

// ==================================================
// CUSTOMER ACCOUNT AVAILABILITY
// ==================================================

function assertCustomerAvailable(customer) {
    if (!customer) {
        throw ApiError.notFound(
            'Customer account not found.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .NOT_FOUND,
        );
    }

    if (
        customer.status !== CUSTOMER_STATUSES.ACTIVE
    ) {
        throw ApiError.forbidden(
            'This customer account is currently unavailable.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .ACCOUNT_UNAVAILABLE,
        );
    }

    return customer;
}

// ==================================================
// LOCK CUSTOMER RECORD
// ==================================================

export async function lockCustomerRecord(
    transaction,
    customerId,
) {
    return findCustomerById(
        customerId,
        {
            transaction,

            lock: true,
        },
    );
}

// ==================================================
// CUSTOMER LEGAL CONSENT
// ==================================================

export async function findCustomerLegalConsent(
    customerId,
    {
        transaction = null,
    } = {},
) {
    const id =
        normalizeCustomerIdentifier(customerId);

    const database =
        getDatabaseExecutor(transaction);

    return database.queryOne(
        `
            SELECT
                id,
                terms_accepted_at,
                privacy_accepted_at,
                terms_version,
                privacy_policy_version
            FROM customers
            WHERE id = ?
            LIMIT 1
        `,
        [id],
    );
}

// ==================================================
// FIND CUSTOMER PREFERENCES
// ==================================================

export async function findCustomerPreferences(
    customerId,
    {
        transaction = null,
        lock = false,
    } = {},
) {
    const id =
        normalizeCustomerIdentifier(customerId);

    if (lock && !transaction) {
        throw new TypeError(
            'Preference row locking requires a transaction.',
        );
    }

    const database =
        getDatabaseExecutor(transaction);

    return database.queryOne(
        `
            SELECT
                ${CUSTOMER_PREFERENCE_COLUMNS}
            FROM customer_preferences
            WHERE customer_id = ?
            LIMIT 1
            ${lock ? 'FOR UPDATE' : ''}
        `,
        [id],
    );
}

// ==================================================
// ENSURE CUSTOMER PREFERENCES EXIST
// ==================================================

async function ensurePreferencesRecord(
    transaction,
    customerId,
) {
    const id =
        normalizeCustomerIdentifier(customerId);

    await transaction.execute(
        `
            INSERT INTO customer_preferences (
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
                currency
            )
            VALUES (
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?
            )
            ON DUPLICATE KEY UPDATE
                customer_id =
                    customer_preferences.customer_id
        `,
        [
            id,

            Number(
                DEFAULT_CUSTOMER_PREFERENCES
                    .newsletterSubscribed,
            ),

            Number(
                DEFAULT_CUSTOMER_PREFERENCES
                    .emailNotifications,
            ),

            Number(
                DEFAULT_CUSTOMER_PREFERENCES
                    .smsNotifications,
            ),

            Number(
                DEFAULT_CUSTOMER_PREFERENCES
                    .marketingEmails,
            ),

            Number(
                DEFAULT_CUSTOMER_PREFERENCES
                    .marketingSms,
            ),

            Number(
                DEFAULT_CUSTOMER_PREFERENCES
                    .orderNotifications,
            ),

            Number(
                DEFAULT_CUSTOMER_PREFERENCES
                    .programNotifications,
            ),

            DEFAULT_CUSTOMER_PREFERENCES.language,

            DEFAULT_CUSTOMER_PREFERENCES.timezone,

            DEFAULT_CUSTOMER_PREFERENCES.currency,
        ],
    );

    return findCustomerPreferences(
        id,
        {
            transaction,

            lock: true,
        },
    );
}

// ==================================================
// INITIALIZE CUSTOMER PREFERENCES
// ==================================================

export async function initializeCustomerPreferences(
    customerId,
) {
    const id =
        normalizeCustomerIdentifier(customerId);

    return withTransaction(
        async (transaction) => {
            assertCustomerAvailable(
                await lockCustomerRecord(
                    transaction,
                    id,
                ),
            );

            return ensurePreferencesRecord(
                transaction,
                id,
            );
        },
    );
}

// ==================================================
// CUSTOMER PROFILE UPDATE
// ==================================================

export async function updateCustomerProfile(
    customerId,
    data,
) {
    const id =
        normalizeCustomerIdentifier(customerId);

    const update =
        buildCustomerProfileUpdate(data);

    return withTransaction(
        async (transaction) => {
            const customer =
                assertCustomerAvailable(
                    await lockCustomerRecord(
                        transaction,
                        id,
                    ),
                );

            const phoneProvided =
                Object.hasOwn(data, 'phone');

            const nextPhone = phoneProvided
                ? normalizeCustomerPhone(data.phone)
                : customer.phone;

            await transaction.execute(
                `
                    UPDATE customers
                    SET
                        ${update.fields.join(', ')},
                        updated_at = UTC_TIMESTAMP()
                    WHERE id = ?
                      AND status = 'active'
                `,
                [
                    ...update.values,
                    id,
                ],
            );

            // Disable SMS preferences when the
            // customer removes or changes their phone.
            //
            // Consent associated with an old number
            // must not automatically transfer.

            if (
                phoneProvided
                && (
                    nextPhone === null
                    || nextPhone !== customer.phone
                )
            ) {
                await transaction.execute(
                    `
                        UPDATE customer_preferences
                        SET
                            sms_notifications = FALSE,
                            marketing_sms = FALSE,
                            updated_at = UTC_TIMESTAMP()
                        WHERE customer_id = ?
                    `,
                    [id],
                );
            }

            const updatedCustomer =
                await findCustomerById(
                    id,
                    {
                        transaction,
                    },
                );

            if (!updatedCustomer) {
                throw ApiError.internal(
                    'Unable to retrieve the updated customer profile.',
                    {
                        code:
                            CUSTOMER_REPOSITORY_ERROR_CODES
                                .UPDATE_FAILED,
                    },
                );
            }

            return updatedCustomer;
        },
    );
}

// ==================================================
// SMS PREFERENCE ELIGIBILITY
// ==================================================

function assertSmsPreferencesAllowed(
    customer,
    preferences,
    data,
) {
    const nextSmsNotifications =
        Object.hasOwn(data, 'smsNotifications')
            ? data.smsNotifications
            : Boolean(
                preferences?.sms_notifications,
            );

    const nextMarketingSms =
        Object.hasOwn(data, 'marketingSms')
            ? data.marketingSms
            : Boolean(
                preferences?.marketing_sms,
            );

    if (
        (
            nextSmsNotifications
            || nextMarketingSms
        )
        && !customer.phone
    ) {
        throw ApiError.badRequest(
            'Add a valid phone number before enabling SMS preferences.',
            CUSTOMER_REPOSITORY_ERROR_CODES
                .PHONE_REQUIRED,
        );
    }
}

// ==================================================
// UPDATE CUSTOMER PREFERENCES
// ==================================================

export async function updateCustomerPreferences(
    customerId,
    data,
) {
    const id =
        normalizeCustomerIdentifier(customerId);

    const update =
        buildCustomerPreferencesUpdate(data);

    return withTransaction(
        async (transaction) => {
            // Maintain consistent lock ordering:
            // customer record first, preferences second.

            const customer =
                assertCustomerAvailable(
                    await lockCustomerRecord(
                        transaction,
                        id,
                    ),
                );

            const preferences =
                await ensurePreferencesRecord(
                    transaction,
                    id,
                );

            assertSmsPreferencesAllowed(
                customer,
                preferences,
                data,
            );

            await transaction.execute(
                `
                    UPDATE customer_preferences
                    SET
                        ${update.fields.join(', ')},
                        updated_at = UTC_TIMESTAMP()
                    WHERE customer_id = ?
                `,
                [
                    ...update.values,
                    id,
                ],
            );

            const updatedPreferences =
                await findCustomerPreferences(
                    id,
                    {
                        transaction,
                    },
                );

            if (!updatedPreferences) {
                throw ApiError.internal(
                    'Unable to retrieve the updated customer preferences.',
                    {
                        code:
                            CUSTOMER_REPOSITORY_ERROR_CODES
                                .PREFERENCES_UPDATE_FAILED,
                    },
                );
            }

            return updatedPreferences;
        },
    );
}

// ==================================================
// RESET CUSTOMER PREFERENCES
// ==================================================

export async function resetCustomerPreferences(
    customerId,
) {
    return updateCustomerPreferences(
        customerId,
        {
            ...DEFAULT_CUSTOMER_PREFERENCES,
        },
    );
}

// ==================================================
// CUSTOMER ACCOUNT SNAPSHOT
// ==================================================

export async function findCustomerAccountSnapshot(
    customerId,
) {
    const id =
        normalizeCustomerIdentifier(customerId);

    return withTransaction(
        async (transaction) => {
            const customer =
                await findCustomerById(
                    id,
                    {
                        transaction,
                    },
                );

            if (!customer) {
                return null;
            }

            const preferences =
                await findCustomerPreferences(
                    id,
                    {
                        transaction,
                    },
                );

            return {
                customer,

                preferences,
            };
        },
        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

// ==================================================
// CUSTOMER PASSWORD CREDENTIALS
// ==================================================

/**
 * Restricted internal operation.
 *
 * Only authentication and password-change services
 * should consume the returned credential record.
 *
 * Never serialize this result into an API response.
 */

export async function findCustomerPasswordCredentials(
    customerId,
    {
        transaction = null,
    } = {},
) {
    const id =
        normalizeCustomerIdentifier(customerId);

    return findCustomerCredentialsById(
        id,
        transaction,
    );
}

// ==================================================
// UPDATE CUSTOMER PASSWORD CREDENTIALS
// ==================================================

/**
 * Delegates credential replacement to the central
 * authentication repository.
 *
 * Password verification and hashing are performed
 * by the customer service before calling this method.
 */

export async function updateCustomerPasswordCredentials(
    customerId,
    {
        passwordHash,
        expectedAuthVersion,
        expectedPasswordHash,
    } = {},
) {
    const id =
        normalizeCustomerIdentifier(customerId);

    return changeAuthenticationPassword(
        id,
        {
            passwordHash,

            expectedAuthVersion,

            expectedPasswordHash,
        },
    );
}

// ==================================================
// AUTHENTICATION VERSION MANAGEMENT
// ==================================================

export async function incrementAuthVersion(
    customerId,
    {
        expectedAuthVersion = null,
    } = {},
) {
    const id =
        normalizeCustomerIdentifier(customerId);

    return incrementCustomerAuthVersion(
        id,
        {
            expectedAuthVersion,
        },
    );
}

// ==================================================
// CUSTOMER REPOSITORY INFORMATION
// ==================================================

export function getCustomerRepositoryInformation() {
    return {
        storage: 'mysql',

        customerTable: 'customers',

        preferencesTable: 'customer_preferences',

        profileFields:
            Object.keys(CUSTOMER_PROFILE_FIELDS),

        preferenceFields:
            Object.keys(CUSTOMER_PREFERENCE_FIELDS),

        defaultPreferences: {
            ...DEFAULT_CUSTOMER_PREFERENCES,
        },

        supportedCurrencies: [
            'KES',
        ],

        explicitColumnSelection: true,

        parameterizedQueries: true,

        transactionalProfileUpdates: true,

        transactionalPreferenceUpdates: true,

        customerRowLocking: true,

        credentialManagementDelegated: true,

        emailChangesSupported: false,

        phoneVerificationSupported: false,

        passwordHashesInProfileQueries: false,
    };
}

// ==================================================
// CENTRAL CUSTOMER REPOSITORY EXPORT
// ==================================================

export const customersRepository = Object.freeze({
    normalizeCustomerIdentifier,

    buildCustomerProfileUpdate,

    buildCustomerPreferencesUpdate,

    findCustomerById,

    findCustomerByEmail,

    customerExists,

    findCustomerAuthRecordById,

    lockCustomerRecord,

    findCustomerLegalConsent,

    findCustomerPreferences,

    initializeCustomerPreferences,

    updateCustomerProfile,

    updateCustomerPreferences,

    resetCustomerPreferences,

    findCustomerAccountSnapshot,

    findCustomerPasswordCredentials,

    updateCustomerPasswordCredentials,

    incrementAuthVersion,

    getCustomerRepositoryInformation,
});

export default customersRepository;
