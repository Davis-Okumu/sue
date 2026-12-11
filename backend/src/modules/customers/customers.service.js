import {
    authConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    hashPassword,
    verifyPassword,
} from '../../utils/password.js';

import {
    toISOString,
} from '../../utils/date.js';

import {
    AUTH_OPERATION_RESULTS,
} from '../auth/auth.repository.js';

import {
    CUSTOMER_STATUSES,
    DEFAULT_CUSTOMER_PREFERENCES,
    normalizeCustomerIdentifier,
    findCustomerById,
    findCustomerLegalConsent,
    findCustomerAccountSnapshot,
    findCustomerPasswordCredentials,
    initializeCustomerPreferences,
    updateCustomerProfile,
    updateCustomerPreferences,
    resetCustomerPreferences,
    updateCustomerPasswordCredentials,
} from './customers.repository.js';

import {
    validateCustomerPayload,
} from './customers.validation.js';

// ==================================================
// CUSTOMER SERVICE ERROR CODES
// ==================================================

export const CUSTOMER_SERVICE_ERROR_CODES = Object.freeze({
    AUTH_DISABLED:
        'AUTH_DISABLED',

    CUSTOMER_NOT_FOUND:
        'CUSTOMER_NOT_FOUND',

    ACCOUNT_UNAVAILABLE:
        'CUSTOMER_ACCOUNT_UNAVAILABLE',

    INVALID_CURRENT_PASSWORD:
        'INVALID_CURRENT_PASSWORD',

    PASSWORD_UNAVAILABLE:
        'CUSTOMER_PASSWORD_UNAVAILABLE',

    PASSWORD_UNCHANGED:
        'PASSWORD_UNCHANGED',

    CREDENTIALS_CHANGED:
        'CUSTOMER_CREDENTIALS_CHANGED',

    PASSWORD_CHANGE_FAILED:
        'PASSWORD_CHANGE_FAILED',

    PREFERENCES_UNAVAILABLE:
        'CUSTOMER_PREFERENCES_UNAVAILABLE',

    INVALID_CUSTOMER_RECORD:
        'INVALID_CUSTOMER_RECORD',
});

// ==================================================
// AUTHENTICATION FEATURE CHECK
// ==================================================

function assertCustomerAuthenticationEnabled() {
    if (authConfig.enabled !== true) {
        throw ApiError.featureDisabled(
            'Customer accounts are currently unavailable.',
            CUSTOMER_SERVICE_ERROR_CODES.AUTH_DISABLED,
        );
    }
}

// ==================================================
// CUSTOMER ACCOUNT AVAILABILITY
// ==================================================

function assertCustomerAvailable(customer) {
    if (!customer) {
        throw ApiError.notFound(
            'Customer account not found.',
            CUSTOMER_SERVICE_ERROR_CODES
                .CUSTOMER_NOT_FOUND,
        );
    }

    if (
        customer.status !== CUSTOMER_STATUSES.ACTIVE
    ) {
        throw ApiError.forbidden(
            'This customer account is currently unavailable.',
            CUSTOMER_SERVICE_ERROR_CODES
                .ACCOUNT_UNAVAILABLE,
        );
    }

    return customer;
}

// ==================================================
// SERIALIZATION HELPERS
// ==================================================

function normalizeText(value, fallback = '') {
    return typeof value === 'string'
        ? value.trim()
        : fallback;
}

function normalizeBoolean(value, fallback = false) {
    if (value === true || value === 1 || value === '1') {
        return true;
    }

    if (value === false || value === 0 || value === '0') {
        return false;
    }

    return fallback;
}

function serializeDate(value) {
    if (
        value === null
        || value === undefined
        || value === ''
    ) {
        return null;
    }

    return toISOString(value);
}

// ==================================================
// CUSTOMER SERIALIZATION
// ==================================================

/**
 * Converts a database customer record into the
 * public customer representation.
 *
 * Sensitive authentication fields are deliberately
 * excluded, even when the supplied record contains
 * credential information.
 */

export function serializeCustomer(customer) {
    if (!customer) {
        return null;
    }

    const id = normalizeCustomerIdentifier(
        customer.id,
    );

    const firstName = normalizeText(
        customer.first_name ?? customer.firstName,
    );

    const lastName = normalizeText(
        customer.last_name ?? customer.lastName,
    );

    const fullName = [
        firstName,
        lastName,
    ]
        .filter(Boolean)
        .join(' ');

    const email = normalizeText(
        customer.email,
    ).toLowerCase();

    if (!email) {
        throw ApiError.internal(
            'Unable to serialize the customer account.',
            {
                code:
                    CUSTOMER_SERVICE_ERROR_CODES
                        .INVALID_CUSTOMER_RECORD,
            },
        );
    }

    const emailVerifiedAt = serializeDate(
        customer.email_verified_at
        ?? customer.emailVerifiedAt,
    );

    return {
        id,

        firstName,

        lastName,

        fullName,

        name: fullName,

        email,

        phone: normalizeText(
            customer.phone,
        ),

        status: normalizeText(
            customer.status,
        ),

        emailVerified: normalizeBoolean(
            customer.emailVerified,
            Boolean(emailVerifiedAt),
        ),

        emailVerifiedAt,

        // Phone ownership verification has not
        // yet been implemented in the database.

        phoneVerified: false,

        phoneVerifiedAt: null,

        createdAt: serializeDate(
            customer.created_at
            ?? customer.createdAt,
        ),

        updatedAt: serializeDate(
            customer.updated_at
            ?? customer.updatedAt,
        ),

        lastLoginAt: serializeDate(
            customer.last_login_at
            ?? customer.lastLoginAt,
        ),
    };
}

// ==================================================
// CUSTOMER PREFERENCES SERIALIZATION
// ==================================================

export function serializePreferences(preferences) {
    const source = preferences ?? {};

    const defaults =
        DEFAULT_CUSTOMER_PREFERENCES;

    return {
        newsletterSubscribed: normalizeBoolean(
            source.newsletter_enabled
            ?? source.newsletterSubscribed,

            defaults.newsletterSubscribed,
        ),

        emailNotifications: normalizeBoolean(
            source.email_notifications
            ?? source.emailNotifications,

            defaults.emailNotifications,
        ),

        smsNotifications: normalizeBoolean(
            source.sms_notifications
            ?? source.smsNotifications,

            defaults.smsNotifications,
        ),

        marketingEmails: normalizeBoolean(
            source.marketing_emails
            ?? source.marketingEmails,

            defaults.marketingEmails,
        ),

        marketingSms: normalizeBoolean(
            source.marketing_sms
            ?? source.marketingSms,

            defaults.marketingSms,
        ),

        orderNotifications: normalizeBoolean(
            source.order_notifications
            ?? source.orderNotifications,

            defaults.orderNotifications,
        ),

        programNotifications: normalizeBoolean(
            source.program_notifications
            ?? source.programNotifications,

            defaults.programNotifications,
        ),

        language:
            normalizeText(source.language)
            || defaults.language,

        timezone:
            normalizeText(source.timezone)
            || defaults.timezone,

        currency:
            normalizeText(source.currency)
            || defaults.currency,

        updatedAt: serializeDate(
            source.updated_at
            ?? source.updatedAt,
        ),
    };
}

// ==================================================
// CUSTOMER LEGAL CONSENT SERIALIZATION
// ==================================================

export function serializeLegalConsent(record) {
    if (!record) {
        return null;
    }

    const termsAcceptedAt = serializeDate(
        record.terms_accepted_at,
    );

    const privacyAcceptedAt = serializeDate(
        record.privacy_accepted_at,
    );

    return {
        terms: {
            accepted:
                Boolean(termsAcceptedAt),

            acceptedAt:
                termsAcceptedAt,

            version:
                record.terms_version ?? null,
        },

        privacyPolicy: {
            accepted:
                Boolean(privacyAcceptedAt),

            acceptedAt:
                privacyAcceptedAt,

            version:
                record.privacy_policy_version
                ?? null,
        },
    };
}

// ==================================================
// GET ACTIVE CUSTOMER RECORD
// ==================================================

async function getActiveCustomerRecord(customerId) {
    assertCustomerAuthenticationEnabled();

    const id =
        normalizeCustomerIdentifier(customerId);

    const customer =
        await findCustomerById(id);

    return assertCustomerAvailable(customer);
}

// ==================================================
// GET CUSTOMER PROFILE
// ==================================================

/**
 * GET /api/v1/account/profile
 */

export async function getCustomerProfile(
    customerId,
) {
    const customer =
        await getActiveCustomerRecord(customerId);

    return serializeCustomer(customer);
}

// ==================================================
// UPDATE CUSTOMER PROFILE
// ==================================================

/**
 * PATCH /api/v1/account/profile
 *
 * The customer identifier must originate from
 * authenticated request context.
 */

export async function changeCustomerProfile(
    customerId,
    payload,
) {
    assertCustomerAuthenticationEnabled();

    const id =
        normalizeCustomerIdentifier(customerId);

    const data = validateCustomerPayload(
        'updateProfile',
        payload,
    );

    const customer =
        await updateCustomerProfile(
            id,
            data,
        );

    return serializeCustomer(
        assertCustomerAvailable(customer),
    );
}

// ==================================================
// GET CUSTOMER PREFERENCES
// ==================================================

/**
 * GET /api/v1/account/preferences
 *
 * This operation is also consumed by the
 * authentication service when building session
 * responses.
 */

export async function getCustomerPreferences(
    customerId,
) {
    assertCustomerAuthenticationEnabled();

    const id =
        normalizeCustomerIdentifier(customerId);

    const snapshot =
        await findCustomerAccountSnapshot(id);

    assertCustomerAvailable(
        snapshot?.customer,
    );

    if (!snapshot.preferences) {
        // Read operations do not silently create
        // database records. Missing preferences
        // are represented using documented defaults.

        return serializePreferences(null);
    }

    return serializePreferences(
        snapshot.preferences,
    );
}

// ==================================================
// INITIALIZE CUSTOMER ACCOUNT PREFERENCES
// ==================================================

/**
 * Explicit initialization operation for internal
 * account maintenance and legacy customer records.
 */

export async function ensureCustomerPreferences(
    customerId,
) {
    assertCustomerAuthenticationEnabled();

    const id =
        normalizeCustomerIdentifier(customerId);

    const preferences =
        await initializeCustomerPreferences(id);

    if (!preferences) {
        throw ApiError.internal(
            'Unable to initialize customer preferences.',
            {
                code:
                    CUSTOMER_SERVICE_ERROR_CODES
                        .PREFERENCES_UNAVAILABLE,
            },
        );
    }

    return serializePreferences(preferences);
}

// ==================================================
// UPDATE CUSTOMER PREFERENCES
// ==================================================

/**
 * PATCH /api/v1/account/preferences
 *
 * Account-dependent validation, including phone
 * eligibility for SMS preferences, is enforced
 * inside the repository transaction.
 */

export async function changeCustomerPreferences(
    customerId,
    payload,
) {
    assertCustomerAuthenticationEnabled();

    const id =
        normalizeCustomerIdentifier(customerId);

    const data = validateCustomerPayload(
        'updatePreferences',
        payload,
    );

    const preferences =
        await updateCustomerPreferences(
            id,
            data,
        );

    if (!preferences) {
        throw ApiError.internal(
            'Unable to retrieve customer preferences.',
            {
                code:
                    CUSTOMER_SERVICE_ERROR_CODES
                        .PREFERENCES_UNAVAILABLE,
            },
        );
    }

    return serializePreferences(preferences);
}

// ==================================================
// RESTORE CUSTOMER PREFERENCE DEFAULTS
// ==================================================

/**
 * Internal account operation.
 *
 * No public preference reset endpoint is introduced
 * until the corresponding route is explicitly added.
 */

export async function restoreCustomerPreferences(
    customerId,
) {
    assertCustomerAuthenticationEnabled();

    const id =
        normalizeCustomerIdentifier(customerId);

    const preferences =
        await resetCustomerPreferences(id);

    return serializePreferences(preferences);
}

// ==================================================
// GET CUSTOMER LEGAL CONSENT
// ==================================================

export async function getCustomerLegalConsent(
    customerId,
) {
    const customer =
        await getActiveCustomerRecord(customerId);

    const consent =
        await findCustomerLegalConsent(
            customer.id,
        );

    if (!consent) {
        throw ApiError.notFound(
            'Customer legal consent record not found.',
            CUSTOMER_SERVICE_ERROR_CODES
                .CUSTOMER_NOT_FOUND,
        );
    }

    return serializeLegalConsent(consent);
}

// ==================================================
// GET COMPLETE CUSTOMER ACCOUNT
// ==================================================

/**
 * Internal account aggregation operation.
 *
 * Customer and preference information is retrieved
 * using a consistent repository snapshot.
 */

export async function getCustomerAccount(
    customerId,
) {
    assertCustomerAuthenticationEnabled();

    const id =
        normalizeCustomerIdentifier(customerId);

    const snapshot =
        await findCustomerAccountSnapshot(id);

    const customer =
        assertCustomerAvailable(
            snapshot?.customer,
        );

    return {
        customer:
            serializeCustomer(customer),

        preferences:
            serializePreferences(
                snapshot.preferences,
            ),

        legalConsent:
            serializeLegalConsent(customer),
    };
}

// ==================================================
// PASSWORD CREDENTIAL AVAILABILITY
// ==================================================

function assertPasswordCredentialsAvailable(
    customer,
) {
    assertCustomerAvailable(customer);

    if (
        typeof customer.password_hash !== 'string'
        || customer.password_hash.length === 0
    ) {
        throw ApiError.conflict(
            'Password changes are unavailable for this account.',
            CUSTOMER_SERVICE_ERROR_CODES
                .PASSWORD_UNAVAILABLE,
        );
    }

    const authVersion =
        Number(customer.auth_version);

    if (
        !Number.isSafeInteger(authVersion)
        || authVersion < 1
        || authVersion > 4294967295
    ) {
        throw ApiError.internal(
            'Unable to validate customer credentials.',
            {
                code:
                    CUSTOMER_SERVICE_ERROR_CODES
                        .INVALID_CUSTOMER_RECORD,
            },
        );
    }

    return {
        passwordHash:
            customer.password_hash,

        authVersion,
    };
}

// ==================================================
// PASSWORD CHANGE RESULT HANDLING
// ==================================================

function assertPasswordChangeSucceeded(result) {
    if (
        result?.success === true
        && result.status === AUTH_OPERATION_RESULTS.SUCCESS
    ) {
        return result;
    }

    switch (result?.status) {
        case AUTH_OPERATION_RESULTS.NOT_FOUND:
            throw ApiError.notFound(
                'Customer account not found.',
                CUSTOMER_SERVICE_ERROR_CODES
                    .CUSTOMER_NOT_FOUND,
            );

        case AUTH_OPERATION_RESULTS.ACCOUNT_UNAVAILABLE:
            throw ApiError.forbidden(
                'This customer account is currently unavailable.',
                CUSTOMER_SERVICE_ERROR_CODES
                    .ACCOUNT_UNAVAILABLE,
            );

        case AUTH_OPERATION_RESULTS.CREDENTIALS_CHANGED:
            throw ApiError.conflict(
                'Your account credentials have changed. Sign in again before retrying.',
                CUSTOMER_SERVICE_ERROR_CODES
                    .CREDENTIALS_CHANGED,
            );

        default:
            throw ApiError.internal(
                'Unable to change the customer password.',
                {
                    code:
                        CUSTOMER_SERVICE_ERROR_CODES
                            .PASSWORD_CHANGE_FAILED,
                },
            );
    }
}

// ==================================================
// CHANGE CUSTOMER PASSWORD
// ==================================================

/**
 * POST /api/v1/account/change-password
 *
 * Security requirements:
 *
 * 1. An authenticated customer is required.
 * 2. The current password must be verified.
 * 3. The new password must satisfy current policy.
 * 4. The new password must differ from the old one.
 * 5. Credential replacement must be transactional.
 * 6. Concurrent credential changes must be rejected.
 * 7. Existing sessions must become invalid.
 *
 * The controller remains responsible for destroying
 * the current browser session and clearing its cookie.
 */

export async function changeCustomerPassword(
    customerId,
    payload,
    {
        expectedAuthVersion = null,
    } = {},
) {
    assertCustomerAuthenticationEnabled();

    const id =
        normalizeCustomerIdentifier(customerId);

    const data = validateCustomerPayload(
        'changePassword',
        payload,
    );

    const customer =
        await findCustomerPasswordCredentials(id);

    const credentials =
        assertPasswordCredentialsAvailable(
            customer,
        );

    if (
        expectedAuthVersion !== null
        && Number(expectedAuthVersion)
        !== credentials.authVersion
    ) {
        throw ApiError.unauthorized(
            'Your session is no longer valid. Please sign in again.',
            'SESSION_REVOKED',
        );
    }

    // Verify the supplied current password.

    const currentPasswordMatches =
        await verifyPassword(
            data.currentPassword,
            credentials.passwordHash,
        );

    if (!currentPasswordMatches) {
        throw ApiError.badRequest(
            'The current password is incorrect.',
            CUSTOMER_SERVICE_ERROR_CODES
                .INVALID_CURRENT_PASSWORD,
        );
    }

    // Also compare against the stored hash rather
    // than relying only on string equality.

    const newPasswordMatches =
        await verifyPassword(
            data.newPassword,
            credentials.passwordHash,
        );

    if (newPasswordMatches) {
        throw ApiError.badRequest(
            'Choose a password different from your current password.',
            CUSTOMER_SERVICE_ERROR_CODES
                .PASSWORD_UNCHANGED,
        );
    }

    // Password hashing takes place outside the
    // database transaction to minimize lock duration.

    const passwordHash =
        await hashPassword(
            data.newPassword,
        );

    // The authentication repository rechecks both
    // the version and previous password hash under
    // a customer row lock before replacing credentials.

    const result =
        await updateCustomerPasswordCredentials(
            id,
            {
                passwordHash,

                expectedAuthVersion:
                    credentials.authVersion,

                expectedPasswordHash:
                    credentials.passwordHash,
            },
        );

    assertPasswordChangeSucceeded(result);

    return {
        changed: true,

        passwordChanged: true,

        requiresLogin: true,

        sessionsInvalidated: true,

        message:
            'Your password has been changed successfully. Please sign in again.',
    };
}

// ==================================================
// CUSTOMER ACCOUNT CAPABILITIES
// ==================================================

/**
 * Describes currently implemented account operations.
 *
 * These capabilities do not imply that unfinished
 * communication or newsletter integrations are live.
 */

export async function getCustomerAccountCapabilities(
    customerId,
) {
    const customer =
        await getActiveCustomerRecord(customerId);

    const credentials =
        await findCustomerPasswordCredentials(
            customer.id,
        );

    assertCustomerAvailable(credentials);

    const hasPassword =
        typeof credentials.password_hash === 'string'
        && credentials.password_hash.length > 0;

    return {
        profile: {
            read: true,

            update: true,

            emailChange: false,

            phoneChange: true,

            phoneRemoval: true,

            phoneVerification: false,
        },

        preferences: {
            read: true,

            update: true,

            reset: true,

            newsletterSynchronization: false,

            smsPreferenceEligible:
                Boolean(customer.phone),
        },

        security: {
            changePassword:
                hasPassword,

            emailVerificationEnabled:
                authConfig.emailVerification.enabled,

            passwordResetEnabled:
                authConfig.passwordReset.enabled,

            sessionManagement: true,
        },

        account: {
            legalConsentRead: true,

            deletion: false,

            deactivation: false,
        },
    };
}

// ==================================================
// CUSTOMER SERVICE INFORMATION
// ==================================================

export function getCustomerServiceInformation() {
    return {
        module: 'customers',

        storage: 'mysql',

        profileManagement: true,

        preferenceManagement: true,

        legalConsentManagement: {
            read: true,

            update: false,
        },

        passwordManagement: {
            change: true,

            currentPasswordRequired: true,

            optimisticCredentialChecks: true,

            authenticationVersionInvalidation: true,

            hashingOutsideTransaction: true,
        },

        sessionManagement: {
            delegatedToAuthenticationModule: true,

            currentSessionCleanupByController: true,
        },

        serialization: {
            explicitFields: true,

            excludesPasswordHashes: true,

            excludesAuthenticationVersions: true,

            excludesLoginFailureCounters: true,

            normalizesDates: true,

            normalizesBooleanPreferences: true,
        },

        integrations: {
            newsletterSynchronization: false,

            emailChangeWorkflow: false,

            phoneVerification: false,

            accountDeletion: false,
        },

        directSqlQueries: false,
    };
}

// ==================================================
// CENTRAL CUSTOMER SERVICE EXPORT
// ==================================================

export const customersService = Object.freeze({
    serializeCustomer,

    serializePreferences,

    serializeLegalConsent,

    getCustomerProfile,

    changeCustomerProfile,

    getCustomerPreferences,

    ensureCustomerPreferences,

    changeCustomerPreferences,

    restoreCustomerPreferences,

    getCustomerLegalConsent,

    getCustomerAccount,

    changeCustomerPassword,

    getCustomerAccountCapabilities,

    getCustomerServiceInformation,
});

export default customersService;
