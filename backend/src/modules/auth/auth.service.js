import {
    randomBytes,
} from 'node:crypto';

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
    AUTH_CUSTOMER_STATUSES,
    AUTH_OPERATION_RESULTS,
    findCustomerById,
    findCustomerByEmail,
    createCustomer,
    recordFailedLogin,
    recordSuccessfulLogin,
} from './auth.repository.js';

import {
    registerSchema,
    loginSchema,
} from './auth.validation.js';

import {
    assertRegistrationVerificationReady,
    requiresEmailVerification,
    sendRegistrationVerification,
    verifyEmail as completeEmailVerification,
    resendVerificationCode as resendEmailCode,
} from './verification.service.js';

import {
    forgotPassword,
    resetPassword as completePasswordReset,
    validateResetToken,
} from './password-reset.service.js';

import {
    establishCustomerSession,
    getCurrentCustomerSession,
    refreshCustomerSession,
    logoutCustomerSession,
    logoutAllCustomerSessions,
    createGuestSessionResponse,
} from './session.service.js';

import {
    getCustomerPreferences,
} from '../customers/customers.service.js';

// ==================================================
// AUTHENTICATION CONSTANTS
// ==================================================

export const AUTH_STATUSES = Object.freeze({
    AUTHENTICATED: 'authenticated',
    ANONYMOUS: 'anonymous',
    REGISTERED: 'registered',
    VERIFICATION_REQUIRED: 'verification_required',
    ACCOUNT_LOCKED: 'account_locked',
    LOGGED_OUT: 'logged_out',
});

export const AUTH_ERROR_CODES = Object.freeze({
    DISABLED: 'AUTH_DISABLED',

    REGISTRATION_DISABLED:
        'CUSTOMER_REGISTRATION_DISABLED',

    INVALID_CREDENTIALS:
        'INVALID_CREDENTIALS',

    ACCOUNT_LOCKED:
        'ACCOUNT_LOCKED',

    ACCOUNT_UNAVAILABLE:
        'ACCOUNT_UNAVAILABLE',

    EMAIL_ALREADY_REGISTERED:
        'EMAIL_ALREADY_REGISTERED',

    EMAIL_NOT_VERIFIED:
        'EMAIL_NOT_VERIFIED',

    REGISTRATION_FAILED:
        'REGISTRATION_FAILED',

    LOGIN_FAILED:
        'LOGIN_FAILED',

    CREDENTIALS_CHANGED:
        'CREDENTIALS_CHANGED',

    LEGAL_DOCUMENTS_UNAVAILABLE:
        'LEGAL_DOCUMENTS_UNAVAILABLE',

    LEGAL_VERSION_MISMATCH:
        'LEGAL_VERSION_MISMATCH',
});

// ==================================================
// INTERNAL AUTHENTICATION STATE
// ==================================================

let dummyPasswordHashPromise = null;

// ==================================================
// FEATURE AVAILABILITY
// ==================================================

export function isAuthenticationEnabled() {
    return authConfig.enabled === true;
}

export function isRegistrationEnabled() {
    return (
        isAuthenticationEnabled()
        && authConfig.registrationEnabled === true
    );
}

export function assertAuthenticationEnabled() {
    if (!isAuthenticationEnabled()) {
        throw ApiError.featureDisabled(
            'Customer authentication is currently unavailable.',
            AUTH_ERROR_CODES.DISABLED,
        );
    }
}

export function assertRegistrationEnabled() {
    assertAuthenticationEnabled();

    if (!isRegistrationEnabled()) {
        throw ApiError.featureDisabled(
            'Customer registration is currently unavailable.',
            AUTH_ERROR_CODES.REGISTRATION_DISABLED,
        );
    }
}

// ==================================================
// INPUT VALIDATION
// ==================================================

function validateAuthenticationPayload(
    schema,
    payload,
) {
    const result = schema.safeParse(payload);

    if (!result.success) {
        const details = result.error.issues.map(
            (issue) => ({
                field: issue.path.join('.'),
                message: issue.message,
                code: issue.code,
            }),
        );

        throw ApiError.validation(details);
    }

    return result.data;
}

// ==================================================
// DATE NORMALIZATION
// ==================================================

function normalizeAuthenticationDate(value) {
    if (
        value === null
        || value === undefined
        || value === ''
    ) {
        return null;
    }

    let normalizedValue = value;

    if (
        typeof value === 'string'
        && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/u.test(value)
    ) {
        normalizedValue =
            `${value.replace(' ', 'T')}Z`;
    }

    const date = new Date(normalizedValue);

    if (!Number.isFinite(date.getTime())) {
        return null;
    }

    return date.toISOString();
}

// ==================================================
// CUSTOMER SERIALIZATION
// ==================================================

export function serializeAuthenticationCustomer(
    customer,
) {
    if (!customer) {
        return null;
    }

    const firstName = String(
        customer.first_name
        ?? customer.firstName
        ?? '',
    );

    const lastName = String(
        customer.last_name
        ?? customer.lastName
        ?? '',
    );

    return {
        id: String(customer.id),

        firstName,

        lastName,

        fullName:
            `${firstName} ${lastName}`.trim(),

        email:
            customer.email,

        phone:
            customer.phone ?? '',

        status:
            customer.status,

        emailVerified:
            Boolean(
                customer.email_verified_at
                || customer.emailVerified === true,
            ),

        phoneVerified:
            Boolean(
                customer.phone_verified_at
                || customer.phoneVerified === true,
            ),

        createdAt:
            normalizeAuthenticationDate(
                customer.created_at
                ?? customer.createdAt,
            ),

        updatedAt:
            normalizeAuthenticationDate(
                customer.updated_at
                ?? customer.updatedAt,
            ),

        lastLoginAt:
            normalizeAuthenticationDate(
                customer.last_login_at
                ?? customer.lastLoginAt,
            ),
    };
}

// ==================================================
// CUSTOMER ACCOUNT STATE
// ==================================================

export function isCustomerAccountActive(
    customer,
) {
    return (
        customer?.status
        === AUTH_CUSTOMER_STATUSES.ACTIVE
    );
}

export function isCustomerAccountLocked(
    customer,
) {
    const lockedUntil =
        normalizeAuthenticationDate(
            customer?.locked_until,
        );

    if (!lockedUntil) {
        return false;
    }

    return (
        new Date(lockedUntil).getTime()
        > Date.now()
    );
}

export function getRemainingLockoutSeconds(
    customer,
) {
    const lockedUntil =
        normalizeAuthenticationDate(
            customer?.locked_until,
        );

    if (!lockedUntil) {
        return 0;
    }

    return Math.max(
        0,
        Math.ceil(
            (
                new Date(lockedUntil).getTime()
                - Date.now()
            ) / 1000,
        ),
    );
}

// ==================================================
// AUTHENTICATION ERROR HELPERS
// ==================================================

function createInvalidCredentialsError() {
    return ApiError.unauthorized(
        'The email address or password is incorrect.',
        AUTH_ERROR_CODES.INVALID_CREDENTIALS,
    );
}

function createAccountUnavailableError() {
    return ApiError.forbidden(
        'Your account is currently unavailable. Please contact support.',
        AUTH_ERROR_CODES.ACCOUNT_UNAVAILABLE,
    );
}

function createEmailVerificationRequiredError() {
    return ApiError.forbidden(
        'Please verify your email address before signing in.',
        AUTH_ERROR_CODES.EMAIL_NOT_VERIFIED,
    );
}

function createAccountLockedError(
    retryAfterSeconds,
) {
    const retryAfter = Math.max(
        1,
        Number(retryAfterSeconds) || 1,
    );

    return ApiError.tooManyRequests(
        'Too many unsuccessful sign-in attempts. Please try again later.',
        {
            code: AUTH_ERROR_CODES.ACCOUNT_LOCKED,

            retryAfter,
        },
    );
}

function createCredentialsChangedError() {
    return ApiError.unauthorized(
        'Your account credentials have changed. Please sign in again.',
        AUTH_ERROR_CODES.CREDENTIALS_CHANGED,
    );
}

// ==================================================
// DUMMY PASSWORD HASH
// ==================================================

async function getDummyPasswordHash() {
    if (!dummyPasswordHashPromise) {
        const randomPassword =
            randomBytes(24).toString('base64url');

        dummyPasswordHashPromise =
            hashPassword(randomPassword)
                .catch((error) => {
                    dummyPasswordHashPromise = null;

                    throw error;
                });
    }

    return dummyPasswordHashPromise;
}

// ==================================================
// PASSWORD COMPARISON
// ==================================================

async function compareCustomerPassword(
    customer,
    password,
) {
    const hasCredentials = (
        typeof customer?.password_hash === 'string'
        && customer.password_hash.length > 0
    );

    const passwordHash = hasCredentials
        ? customer.password_hash
        : await getDummyPasswordHash();

    const matches = await verifyPassword(
        password,
        passwordHash,
    );

    return hasCredentials && matches;
}

// ==================================================
// AUTHENTICATION RESPONSE BUILDERS
// ==================================================

export function buildAnonymousAuthResponse(
    additionalData = {},
) {
    return {
        ...createGuestSessionResponse(),

        preferences: null,

        requiresEmailVerification: false,

        ...additionalData,
    };
}

async function buildAuthenticatedAuthResponse(
    sessionResponse,
    customer,
    preferences = undefined,
) {
    const customerPreferences =
        preferences
        ?? await getCustomerPreferences(
            String(customer.id),
        );

    return {
        ...sessionResponse,

        authenticated: true,

        status:
            AUTH_STATUSES.AUTHENTICATED,

        customer:
            serializeAuthenticationCustomer(
                customer,
            ),

        preferences:
            customerPreferences,

        requiresEmailVerification: false,

        requiresLogin: false,
    };
}

function buildVerificationRequiredResponse(
    customer,
    verification,
) {
    return {
        authenticated: false,

        registered: true,

        status:
            AUTH_STATUSES.VERIFICATION_REQUIRED,

        customer:
            serializeAuthenticationCustomer(
                customer,
            ),

        session: null,

        preferences: null,

        requiresEmailVerification: true,

        requiresLogin: true,

        verification: {
            sent:
                verification?.sent === true,

            codeLength:
                verification?.codeLength
                ?? authConfig.emailVerification.codeLength,

            expiresInSeconds:
                verification?.expiresInSeconds
                ?? (
                    authConfig.emailVerification
                        .expiryMinutes * 60
                ),

            resendAfterSeconds:
                verification?.resendAfterSeconds
                ?? authConfig.emailVerification
                    .resendSeconds,
        },

        message:
            verification?.sent === true
                ? 'Your account has been created. Please verify your email address.'
                : 'Your account has been created. Please request a verification code to continue.',
    };
}

// ==================================================
// REGISTRATION ERROR HANDLING
// ==================================================

function handleRegistrationFailure(result) {
    switch (result?.status) {
        case AUTH_OPERATION_RESULTS.LEGAL_DOCUMENTS_UNAVAILABLE:
            throw ApiError.serviceUnavailable(
                'The required legal documents are currently unavailable.',
                {
                    code:
                        AUTH_ERROR_CODES
                            .LEGAL_DOCUMENTS_UNAVAILABLE,
                },
            );

        case AUTH_OPERATION_RESULTS.LEGAL_VERSION_MISMATCH:
            throw ApiError.conflict(
                'Our legal documents have been updated. Please review and accept the latest versions.',
                AUTH_ERROR_CODES.LEGAL_VERSION_MISMATCH,
            );

        default:
            throw ApiError.internal(
                'Unable to create your account.',
                {
                    code:
                        AUTH_ERROR_CODES
                            .REGISTRATION_FAILED,
                },
            );
    }
}

function isDuplicateCustomerError(error) {
    return [
        'DUPLICATE_ENTRY',
        'ER_DUP_ENTRY',
        'EMAIL_ALREADY_REGISTERED',
    ].includes(error?.code);
}

// ==================================================
// REGISTRATION EMAIL DELIVERY
// ==================================================

async function deliverRegistrationVerification(
    customer,
) {
    try {
        return await sendRegistrationVerification(
            customer,
        );
    } catch (error) {
        if (
            [
                'VERIFICATION_DELIVERY_FAILED',
                'VERIFICATION_DELIVERY_UNAVAILABLE',
                'VERIFICATION_COOLDOWN_ACTIVE',
            ].includes(error?.code)
        ) {
            // Registration has already committed.
            // Do not report the account as uncreated
            // merely because email delivery failed.

            return {
                sent: false,

                requiresEmailVerification: true,
            };
        }

        throw error;
    }
}

// ==================================================
// CUSTOMER REGISTRATION
// ==================================================

export async function register(req, payload) {
    assertRegistrationEnabled();

    const data =
        validateAuthenticationPayload(
            registerSchema,
            payload,
        );

    // Validate verification infrastructure before
    // creating an account that requires verification.

    assertRegistrationVerificationReady();

    const existingCustomer =
        await findCustomerByEmail(
            data.email,
            {
                includeCredentials: false,
            },
        );

    if (existingCustomer) {
        throw ApiError.conflict(
            'An account with this email address already exists.',
            AUTH_ERROR_CODES.EMAIL_ALREADY_REGISTERED,
        );
    }

    const passwordHash =
        await hashPassword(data.password);

    let result;

    try {
        result = await createCustomer(
            {
                firstName:
                    data.firstName,

                lastName:
                    data.lastName,

                email:
                    data.email,

                phone:
                    data.phone ?? null,

                passwordHash,

                acceptedTerms:
                    data.acceptedTerms,

                acceptedPrivacyPolicy:
                    data.acceptedPrivacyPolicy,

                termsVersion:
                    data.termsVersion,

                privacyPolicyVersion:
                    data.privacyPolicyVersion,

                newsletterSubscribed:
                    data.newsletterSubscribed === true,
            },
            {
                requirePublishedLegalDocuments: true,
            },
        );
    } catch (error) {
        // The unique database constraint also
        // protects concurrent registration requests.

        if (isDuplicateCustomerError(error)) {
            throw ApiError.conflict(
                'An account with this email address already exists.',
                AUTH_ERROR_CODES.EMAIL_ALREADY_REGISTERED,
            );
        }

        throw error;
    }

    if (result?.success === false) {
        return handleRegistrationFailure(result);
    }

    const customer =
        result?.customer ?? result;

    if (!customer?.id) {
        throw ApiError.internal(
            'The customer registration result is invalid.',
            {
                code:
                    AUTH_ERROR_CODES.REGISTRATION_FAILED,
            },
        );
    }

    if (requiresEmailVerification(customer)) {
        const verification =
            await deliverRegistrationVerification(
                customer,
            );

        return buildVerificationRequiredResponse(
            customer,
            verification,
        );
    }

    // Load preferences before establishing the
    // authenticated session.

    const preferences =
        await getCustomerPreferences(
            String(customer.id),
        );

    const sessionResponse =
        await establishCustomerSession(
            req,
            customer,
            {
                rememberMe: false,
            },
        );

    const response =
        await buildAuthenticatedAuthResponse(
            sessionResponse,
            customer,
            preferences,
        );

    return {
        ...response,

        registered: true,

        message:
            'Your account has been successfully created.',
    };
}

// ==================================================
// FAILED LOGIN PROCESSING
// ==================================================

async function processFailedLogin(customer) {
    if (!customer?.id) {
        throw createInvalidCredentialsError();
    }

    if (!isCustomerAccountActive(customer)) {
        throw createInvalidCredentialsError();
    }

    const result = await recordFailedLogin(
        String(customer.id),
        {
            expectedAuthVersion:
                Number(customer.auth_version),

            maxAttempts:
                authConfig.maxLoginAttempts,

            lockoutMinutes:
                authConfig.lockoutMinutes,
        },
    );

    // Always return a generic error for incorrect
    // credentials, regardless of account existence
    // or internal account state.

    if (result?.success === false) {
        throw createInvalidCredentialsError();
    }

    throw createInvalidCredentialsError();
}

// ==================================================
// SUCCESSFUL LOGIN RESULT HANDLING
// ==================================================

function handleSuccessfulLoginFailure(result) {
    const status = result?.status;

    if (
        status === AUTH_OPERATION_RESULTS.NOT_FOUND
        || status === AUTH_OPERATION_RESULTS.ACCOUNT_UNAVAILABLE
    ) {
        throw createAccountUnavailableError();
    }

    if (
        status === 'account_locked'
        || status === 'locked'
        || status === 'lockout_active'
    ) {
        throw createAccountLockedError(
            result.retryAfterSeconds
            ?? authConfig.lockoutMinutes * 60,
        );
    }

    if (
        status === 'email_not_verified'
        || status === 'verification_required'
    ) {
        throw createEmailVerificationRequiredError();
    }

    if (
        status === 'auth_version_mismatch'
        || status === 'credentials_changed'
        || status === 'version_mismatch'
    ) {
        throw createCredentialsChangedError();
    }

    throw ApiError.internal(
        'Unable to complete the sign-in operation.',
        {
            code: AUTH_ERROR_CODES.LOGIN_FAILED,
        },
    );
}

// ==================================================
// CUSTOMER LOGIN
// ==================================================

export async function login(req, payload) {
    assertAuthenticationEnabled();

    const data =
        validateAuthenticationPayload(
            loginSchema,
            payload,
        );

    const customer =
        await findCustomerByEmail(
            data.email,
            {
                includeCredentials: true,
            },
        );

    // Perform password comparison even when the
    // account does not exist.

    const passwordMatches =
        await compareCustomerPassword(
            customer,
            data.password,
        );

    if (!customer) {
        throw createInvalidCredentialsError();
    }

    if (!passwordMatches) {
        return processFailedLogin(customer);
    }

    // Account-specific information is disclosed
    // only after valid credentials are presented.

    if (!isCustomerAccountActive(customer)) {
        throw createAccountUnavailableError();
    }

    if (isCustomerAccountLocked(customer)) {
        throw createAccountLockedError(
            getRemainingLockoutSeconds(customer),
        );
    }

    if (requiresEmailVerification(customer)) {
        throw createEmailVerificationRequiredError();
    }

    const result =
        await recordSuccessfulLogin(
            String(customer.id),
            {
                expectedAuthVersion:
                    Number(customer.auth_version),

                requireVerifiedEmail:
                    authConfig.emailVerification.enabled,
            },
        );

    if (result?.success === false) {
        return handleSuccessfulLoginFailure(result);
    }

    const authenticatedCustomer =
        result?.customer
        ?? await findCustomerById(
            String(customer.id),
        );

    if (!authenticatedCustomer) {
        throw createAccountUnavailableError();
    }

    // Never establish a session using credentials
    // that changed during the authentication flow.

    if (
        Number(authenticatedCustomer.auth_version)
        !== Number(customer.auth_version)
    ) {
        throw createCredentialsChangedError();
    }

    const preferences =
        await getCustomerPreferences(
            String(authenticatedCustomer.id),
        );

    const sessionResponse =
        await establishCustomerSession(
            req,
            authenticatedCustomer,
            {
                rememberMe:
                    data.rememberMe === true,
            },
        );

    const response =
        await buildAuthenticatedAuthResponse(
            sessionResponse,
            authenticatedCustomer,
            preferences,
        );

    return {
        ...response,

        message:
            'You have been successfully signed in.',
    };
}

// ==================================================
// CURRENT AUTHENTICATED SESSION
// ==================================================

export async function getCurrentSession(
    req,
    res,
) {
    if (!isAuthenticationEnabled()) {
        return buildAnonymousAuthResponse();
    }

    const sessionResponse =
        await getCurrentCustomerSession(
            req,
            res,
        );

    if (!sessionResponse.authenticated) {
        return buildAnonymousAuthResponse();
    }

    const customer =
        await findCustomerById(
            sessionResponse.customer.id,
        );

    if (
        !customer
        || !isCustomerAccountActive(customer)
        || requiresEmailVerification(customer)
    ) {
        await logoutCustomerSession(req, res);

        return buildAnonymousAuthResponse();
    }

    return buildAuthenticatedAuthResponse(
        sessionResponse,
        customer,
    );
}

// ==================================================
// REFRESH AUTHENTICATED SESSION
// ==================================================

export async function refreshSession(
    req,
    res,
) {
    assertAuthenticationEnabled();

    const sessionResponse =
        await refreshCustomerSession(
            req,
            res,
        );

    const customer =
        await findCustomerById(
            sessionResponse.customer.id,
        );

    if (
        !customer
        || !isCustomerAccountActive(customer)
        || requiresEmailVerification(customer)
    ) {
        await logoutCustomerSession(req, res);

        throw createAccountUnavailableError();
    }

    return buildAuthenticatedAuthResponse(
        sessionResponse,
        customer,
    );
}

// ==================================================
// LOGOUT CURRENT SESSION
// ==================================================

export async function logout(req, res) {
    const result =
        await logoutCustomerSession(
            req,
            res,
        );

    return buildAnonymousAuthResponse({
        ...result,

        loggedOut: true,

        status:
            AUTH_STATUSES.LOGGED_OUT,
    });
}

// ==================================================
// LOGOUT ALL SESSIONS
// ==================================================

export async function logoutAll(req, res) {
    assertAuthenticationEnabled();

    const result =
        await logoutAllCustomerSessions(
            req,
            res,
        );

    return buildAnonymousAuthResponse({
        ...result,

        loggedOut: true,

        allSessionsRevoked: true,

        status:
            AUTH_STATUSES.LOGGED_OUT,
    });
}

// ==================================================
// EMAIL VERIFICATION
// ==================================================

export async function verifyEmail(payload) {
    assertAuthenticationEnabled();

    return completeEmailVerification(
        payload,
    );
}

export async function resendVerificationCode(
    payload,
) {
    assertAuthenticationEnabled();

    return resendEmailCode(payload);
}

// ==================================================
// PASSWORD RECOVERY
// ==================================================

export async function requestPasswordReset(
    payload,
) {
    assertAuthenticationEnabled();

    return forgotPassword(payload);
}

export async function validatePasswordResetToken(
    payload,
) {
    assertAuthenticationEnabled();

    return validateResetToken(payload);
}

export async function resetPassword(payload) {
    assertAuthenticationEnabled();

    return completePasswordReset(payload);
}

// ==================================================
// AUTHENTICATION INITIALIZATION
// ==================================================

export async function initializeAuthentication() {
    if (!isAuthenticationEnabled()) {
        return {
            enabled: false,

            initialized: false,
        };
    }

    // Precompute the dummy password hash to reduce
    // first-request timing differences.

    await getDummyPasswordHash();

    return {
        enabled: true,

        initialized: true,
    };
}

// ==================================================
// SAFE AUTHENTICATION CONFIGURATION
// ==================================================

export function getAuthenticationConfiguration() {
    return {
        enabled:
            isAuthenticationEnabled(),

        registrationEnabled:
            isRegistrationEnabled(),

        emailVerificationEnabled:
            authConfig.emailVerification.enabled,

        phoneVerificationEnabled:
            authConfig.phoneVerificationEnabled,

        passwordResetEnabled:
            authConfig.passwordReset.enabled,

        googleAuthenticationEnabled:
            false,

        passwordPolicy: {
            minimumLength:
                authConfig.password.minLength,

            maximumBytes:
                Math.min(
                    authConfig.password.maxBytes,
                    72,
                ),
        },

        loginProtection: {
            maximumAttempts:
                authConfig.maxLoginAttempts,

            lockoutMinutes:
                authConfig.lockoutMinutes,
        },

        rememberMeSupported: true,

        persistentSessions: true,

        logoutAllDevicesSupported: true,

        requiresTermsAcceptance: true,

        requiresPrivacyPolicyAcceptance: true,

        requiresPublishedLegalDocuments: true,
    };
}

// ==================================================
// CENTRAL AUTHENTICATION SERVICE EXPORT
// ==================================================

export const authService = Object.freeze({
    isAuthenticationEnabled,

    isRegistrationEnabled,

    assertAuthenticationEnabled,

    assertRegistrationEnabled,

    serializeAuthenticationCustomer,

    isCustomerAccountActive,

    isCustomerAccountLocked,

    getRemainingLockoutSeconds,

    buildAnonymousAuthResponse,

    register,

    login,

    getCurrentSession,

    refreshSession,

    logout,

    logoutAll,

    verifyEmail,

    resendVerificationCode,

    requestPasswordReset,

    validatePasswordResetToken,

    resetPassword,

    initializeAuthentication,

    getAuthenticationConfiguration,
});

export default authService;
