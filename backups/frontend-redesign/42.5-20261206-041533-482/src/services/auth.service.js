import { authConfig } from '../config/env.js'


import {
    apiGet,
    apiPost,
    apiPatch,
    ApiError,
    USE_MOCK_DATA,
} from './api.js'

/* =========================================================
   SUE — CUSTOMER AUTHENTICATION SERVICE
   ========================================================= */

const AUTH_ENABLED =
    authConfig.enabled

const EMAIL_VERIFICATION_ENABLED =
    authConfig.emailVerificationEnabled

const PASSWORD_RESET_ENABLED =
    authConfig.passwordResetEnabled

const MIN_PASSWORD_LENGTH = 12
const MAX_PASSWORD_LENGTH = 128

/* =========================================================
   API ENDPOINTS
   ========================================================= */

const ENDPOINTS = Object.freeze({
    register: '/auth/register',
    login: '/auth/login',
    logout: '/auth/logout',
    logoutAll: '/auth/logout-all',

    session: '/auth/session',
    refresh: '/auth/refresh',
    csrf: '/auth/csrf',

    verifyEmail: '/auth/verify-email',
    resendVerification: '/auth/resend-verification',

    forgotPassword: '/auth/forgot-password',
    resetPassword: '/auth/reset-password',
    validateResetToken: '/auth/validate-reset-token',

    profile: '/account/profile',
    preferences: '/account/preferences',
    changePassword: '/account/change-password',

    sessions: '/account/sessions',

    revokeSession: (id) =>
        `/account/sessions/${encodeURIComponent(id)}/revoke`,
})

/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : ''
}

function normalizeIdentifier(value) {
    return (
        typeof value === 'string' ||
        typeof value === 'number'
    )
        ? String(value).trim()
        : ''
}

function normalizeEmail(value) {
    return normalizeText(value)
        .toLowerCase()
}

function normalizeBoolean(value) {
    return (
        value === true ||
        value === 1 ||
        value === '1' ||
        value === 'true'
    )
}

function normalizeDate(value) {
    if (!value) {
        return null
    }

    const date = new Date(value)

    return Number.isNaN(date.getTime())
        ? null
        : date.toISOString()
}

function normalizeImage(value) {
    const image = normalizeText(
        typeof value === 'object' && value
            ? value.url ?? value.src
            : value
    )

    if (
        image.startsWith('/') &&
        !image.startsWith('//') &&
        !image.includes('\\')
    ) {
        return image
    }

    try {
        const url = new URL(image)

        return url.protocol === 'https:'
            ? url.href
            : ''
    } catch {
        return ''
    }
}

function hasOwn(object, key) {
    return Object.prototype.hasOwnProperty.call(
        object,
        key
    )
}

function createError(
    message,
    status = 400,
    code = 'AUTH_REQUEST_ERROR',
    details = null
) {
    return new ApiError(message, {
        status,
        code,
        details,
    })
}

function validationError(field, message) {
    return createError(
        message,
        422,
        'VALIDATION_ERROR',
        {
            fields: {
                [field]: message,
            },
        }
    )
}

function throwIfAborted(signal) {
    if (signal?.aborted) {
        throw new DOMException(
            'The request was cancelled.',
            'AbortError'
        )
    }
}

function getRequestOptions(options = {}) {
    return {
        signal: options.signal,
        headers: options.headers,
    }
}

/* =========================================================
   FEATURE AVAILABILITY
   ========================================================= */

function ensureAuthEnabled() {
    if (!AUTH_ENABLED) {
        throw createError(
            'Customer authentication is currently unavailable.',
            503,
            'AUTH_DISABLED'
        )
    }
}

function ensureLiveAuthentication() {
    ensureAuthEnabled()

    if (USE_MOCK_DATA) {
        throw createError(
            'This operation requires a connected authentication backend.',
            503,
            'MOCK_AUTH_UNAVAILABLE'
        )
    }
}

function ensureEmailVerificationEnabled() {
    ensureLiveAuthentication()

    if (!EMAIL_VERIFICATION_ENABLED) {
        throw createError(
            'Email verification is currently unavailable.',
            503,
            'EMAIL_VERIFICATION_DISABLED'
        )
    }
}

function ensurePasswordResetEnabled() {
    ensureLiveAuthentication()

    if (!PASSWORD_RESET_ENABLED) {
        throw createError(
            'Password reset is currently unavailable.',
            503,
            'PASSWORD_RESET_DISABLED'
        )
    }
}

/* =========================================================
   VALIDATION HELPERS
   ========================================================= */

function validateEmail(value) {
    const email = normalizeEmail(value)

    if (
        !email ||
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
        throw validationError(
            'email',
            'Enter a valid email address.'
        )
    }

    return email
}

function validateName(value, field) {
    const name = normalizeText(value)

    if (!name || name.length > 100) {
        throw validationError(
            field,
            'Enter a valid name of up to 100 characters.'
        )
    }

    return name
}

function validatePassword(value, field = 'password') {
    if (typeof value !== 'string') {
        throw validationError(
            field,
            'Enter a valid password.'
        )
    }

    if (value.length < MIN_PASSWORD_LENGTH) {
        throw validationError(
            field,
            `Use at least ${MIN_PASSWORD_LENGTH} characters.`
        )
    }

    if (value.length > MAX_PASSWORD_LENGTH) {
        throw validationError(
            field,
            `Use no more than ${MAX_PASSWORD_LENGTH} characters.`
        )
    }

    return value
}

function validateExistingPassword(
    value,
    field = 'password'
) {
    if (
        typeof value !== 'string' ||
        !value.length ||
        value.length > MAX_PASSWORD_LENGTH
    ) {
        throw validationError(
            field,
            'Enter your password.'
        )
    }

    return value
}

function validatePhone(value) {
    const phone = normalizeText(value)
        .replace(/[\s()-]/g, '')

    if (!phone) {
        return ''
    }

    if (!/^\+?[0-9]{7,15}$/.test(phone)) {
        throw validationError(
            'phone',
            'Enter a valid phone number.'
        )
    }

    if (/^0[17]\d{8}$/.test(phone)) {
        return `+254${phone.slice(1)}`
    }

    if (/^254[17]\d{8}$/.test(phone)) {
        return `+${phone}`
    }

    return phone
}

function validateVerificationCode(value) {
    const code = normalizeText(value)

    if (!/^\d{6}$/.test(code)) {
        throw validationError(
            'code',
            'Enter the six-digit verification code.'
        )
    }

    return code
}

function validateResetToken(value) {
    const token = normalizeText(value)

    if (
        !token ||
        token.length > 2048 ||
        /\s/.test(token)
    ) {
        throw validationError(
            'token',
            'The password reset token is invalid.'
        )
    }

    return token
}

/* =========================================================
   CUSTOMER NORMALIZATION
   ========================================================= */

function normalizeCustomer(raw) {
    if (!raw || typeof raw !== 'object') {
        return null
    }

    const id = normalizeIdentifier(
        raw.publicId ??
        raw.public_id ??
        raw.id ??
        raw.customerId ??
        raw.customer_id
    )

    if (!id) {
        return null
    }

    const firstName = normalizeText(
        raw.firstName ??
        raw.first_name
    )

    const lastName = normalizeText(
        raw.lastName ??
        raw.last_name
    )

    const email = normalizeEmail(
        raw.email
    )

    if (!email) {
        return null
    }

    const status = normalizeText(
        raw.status
    ).toLowerCase()

    const blockedStatuses = [
        'suspended',
        'disabled',
        'deactivated',
        'deleted',
        'locked',
        'blocked',
    ]

    if (blockedStatuses.includes(status)) {
        return null
    }

    const fullName =
        normalizeText(
            raw.fullName ??
            raw.full_name ??
            raw.name
        ) ||
        [firstName, lastName]
            .filter(Boolean)
            .join(' ')

    return {
        id,

        firstName,
        lastName,
        fullName,

        name: fullName,

        email,

        phone: normalizeText(
            raw.phone ??
            raw.phoneNumber ??
            raw.phone_number
        ),

        avatar: normalizeImage(
            raw.avatar ??
            raw.profileImage ??
            raw.profile_image
        ),

        emailVerified: normalizeBoolean(
            raw.emailVerified ??
            raw.email_verified ??
            Boolean(
                raw.emailVerifiedAt ??
                raw.email_verified_at
            )
        ),

        phoneVerified: normalizeBoolean(
            raw.phoneVerified ??
            raw.phone_verified ??
            Boolean(
                raw.phoneVerifiedAt ??
                raw.phone_verified_at
            )
        ),

        status: status || 'active',

        createdAt: normalizeDate(
            raw.createdAt ??
            raw.created_at
        ),

        updatedAt: normalizeDate(
            raw.updatedAt ??
            raw.updated_at
        ),

        lastLoginAt: normalizeDate(
            raw.lastLoginAt ??
            raw.last_login_at
        ),
    }
}

/* =========================================================
   PREFERENCES NORMALIZATION
   ========================================================= */

function normalizePreferences(raw) {
    const source =
        raw && typeof raw === 'object'
            ? raw
            : {}

    return {
        newsletterSubscribed:
            normalizeBoolean(
                source.newsletterSubscribed ??
                source.newsletter_subscribed
            ),

        marketingEmails:
            normalizeBoolean(
                source.marketingEmails ??
                source.marketing_emails
            ),

        marketingSms:
            normalizeBoolean(
                source.marketingSms ??
                source.marketing_sms
            ),

        orderNotifications:
            normalizeBoolean(
                source.orderNotifications ??
                source.order_notifications ??
                true
            ),

        programNotifications:
            normalizeBoolean(
                source.programNotifications ??
                source.program_notifications ??
                true
            ),

        language:
            normalizeText(source.language) ||
            'en',

        timezone:
            normalizeText(source.timezone) ||
            'Africa/Nairobi',

        currency:
            normalizeText(source.currency) ||
            'KES',
    }
}

/* =========================================================
   SESSION NORMALIZATION
   ========================================================= */

function normalizeSession(raw) {
    if (!raw || typeof raw !== 'object') {
        return null
    }

    const id = normalizeIdentifier(
        raw.id ??
        raw.sessionId ??
        raw.session_id
    )

    if (!id) {
        return null
    }

    return {
        id,

        device: normalizeText(
            raw.device ??
            raw.deviceName
        ),

        browser: normalizeText(
            raw.browser
        ),

        operatingSystem: normalizeText(
            raw.operatingSystem ??
            raw.operating_system
        ),

        current: normalizeBoolean(
            raw.current ??
            raw.isCurrent ??
            raw.is_current
        ),

        createdAt: normalizeDate(
            raw.createdAt ??
            raw.created_at
        ),

        lastActiveAt: normalizeDate(
            raw.lastActiveAt ??
            raw.last_active_at
        ),

        expiresAt: normalizeDate(
            raw.expiresAt ??
            raw.expires_at
        ),
    }
}

function normalizeAuthResponse(response) {
    const source =
        response && typeof response === 'object'
            ? response
            : {}

    const customer = normalizeCustomer(
        source.customer ??
        source.user ??
        source.account
    )

    const authenticated =
        source.authenticated === true &&
        Boolean(customer)

    return {
        authenticated,

        customer:
            authenticated
                ? customer
                : null,

        requiresEmailVerification:
            normalizeBoolean(
                source.requiresEmailVerification ??
                source.requires_email_verification
            ),

        verificationEmail: normalizeEmail(
            source.verificationEmail ??
            source.email ??
            customer?.email
        ),

        session:
            authenticated
                ? normalizeSession(source.session)
                : null,

        preferences:
            authenticated
                ? normalizePreferences(
                    source.preferences ??
                    source.customer?.preferences
                )
                : null,

        message: normalizeText(
            source.message
        ),
    }
}

function createGuestSession() {
    return {
        authenticated: false,
        customer: null,
        session: null,
        preferences: null,
        requiresEmailVerification: false,
        verificationEmail: '',
        message: '',
        isMock: USE_MOCK_DATA,
    }
}

/* =========================================================
   CSRF PROTECTION
   ========================================================= */

export async function getCsrfToken(options = {}) {
    ensureLiveAuthentication()

    throwIfAborted(options.signal)

    const response = await apiGet(
        ENDPOINTS.csrf,
        getRequestOptions(options)
    )

    const token = normalizeText(
        response?.csrfToken ??
        response?.token
    )

    if (!token) {
        throw createError(
            'Unable to establish a secure request.',
            502,
            'CSRF_TOKEN_UNAVAILABLE'
        )
    }

    return token
}

async function getMutationOptions(options = {}) {
    throwIfAborted(options.signal)

    const csrfToken = await getCsrfToken(
        options
    )

    throwIfAborted(options.signal)

    return {
        ...getRequestOptions(options),

        headers: {
            ...options.headers,
            'X-CSRF-Token': csrfToken,
        },
    }
}

async function authPost(
    endpoint,
    payload,
    options = {}
) {
    ensureLiveAuthentication()

    const requestOptions =
        await getMutationOptions(options)

    return apiPost(
        endpoint,
        payload,
        requestOptions
    )
}

async function authPatch(
    endpoint,
    payload,
    options = {}
) {
    ensureLiveAuthentication()

    const requestOptions =
        await getMutationOptions(options)

    return apiPatch(
        endpoint,
        payload,
        requestOptions
    )
}

/* =========================================================
   REGISTRATION
   ========================================================= */

export async function registerCustomer(
    payload = {},
    options = {}
) {
    ensureLiveAuthentication()

    const firstName = validateName(
        payload.firstName,
        'firstName'
    )

    const lastName = validateName(
        payload.lastName,
        'lastName'
    )

    const email = validateEmail(
        payload.email
    )

    const phone = validatePhone(
        payload.phone
    )

    const password = validatePassword(
        payload.password
    )

    if (
        hasOwn(payload, 'confirmPassword') &&
        password !== payload.confirmPassword
    ) {
        throw validationError(
            'confirmPassword',
            'The passwords do not match.'
        )
    }

    if (payload.acceptedTerms !== true) {
        throw validationError(
            'acceptedTerms',
            'Accept the terms and conditions to continue.'
        )
    }

    if (payload.acceptedPrivacyPolicy !== true) {
        throw validationError(
            'acceptedPrivacyPolicy',
            'Acknowledge the privacy policy to continue.'
        )
    }

    const data = {
        firstName,
        lastName,
        email,
        password,

        acceptedTerms: true,
        acceptedPrivacyPolicy: true,

        newsletterSubscribed:
            payload.newsletterSubscribed === true,
    }

    if (phone) {
        data.phone = phone
    }

    const termsVersion = normalizeText(
        payload.termsVersion
    )

    const privacyPolicyVersion = normalizeText(
        payload.privacyPolicyVersion
    )

    if (termsVersion) {
        data.termsVersion = termsVersion
    }

    if (privacyPolicyVersion) {
        data.privacyPolicyVersion =
            privacyPolicyVersion
    }

    const response = await authPost(
        ENDPOINTS.register,
        data,
        options
    )

    return normalizeAuthResponse(response)
}

/* =========================================================
   LOGIN
   ========================================================= */

export async function loginCustomer(
    payload = {},
    options = {}
) {
    ensureLiveAuthentication()

    const email = validateEmail(
        payload.email
    )

    const password = validateExistingPassword(
        payload.password
    )

    const response = await authPost(
        ENDPOINTS.login,
        {
            email,
            password,

            rememberMe:
                payload.rememberMe === true,
        },
        options
    )

    const result = normalizeAuthResponse(
        response
    )

    if (
        !result.authenticated &&
        !result.requiresEmailVerification
    ) {
        throw createError(
            'Unable to establish an authenticated session.',
            502,
            'INVALID_AUTH_RESPONSE'
        )
    }

    return result
}

/* =========================================================
   CURRENT AUTHENTICATION SESSION
   ========================================================= */

export async function getCurrentSession(
    options = {}
) {
    throwIfAborted(options.signal)

    if (!AUTH_ENABLED || USE_MOCK_DATA) {
        return createGuestSession()
    }

    try {
        const response = await apiGet(
            ENDPOINTS.session,
            getRequestOptions(options)
        )

        return normalizeAuthResponse(response)
    } catch (error) {
        if (error?.status === 401) {
            return createGuestSession()
        }

        throw error
    }
}

export async function getCurrentCustomer(
    options = {}
) {
    const result = await getCurrentSession(
        options
    )

    return result.customer
}

/* =========================================================
   SESSION REFRESH
   ========================================================= */

export async function refreshSession(
    options = {}
) {
    ensureLiveAuthentication()

    try {
        const response = await authPost(
            ENDPOINTS.refresh,
            {},
            options
        )

        return normalizeAuthResponse(response)
    } catch (error) {
        if (error?.status === 401) {
            return createGuestSession()
        }

        throw error
    }
}

/* =========================================================
   LOGOUT
   ========================================================= */

export async function logoutCustomer(
    options = {}
) {
    if (!AUTH_ENABLED || USE_MOCK_DATA) {
        return createGuestSession()
    }

    try {
        await authPost(
            ENDPOINTS.logout,
            {},
            options
        )
    } catch (error) {
        if (error?.status !== 401) {
            throw error
        }
    }

    return createGuestSession()
}

export async function logoutAllSessions(
    options = {}
) {
    ensureLiveAuthentication()

    await authPost(
        ENDPOINTS.logoutAll,
        {},
        options
    )

    return createGuestSession()
}

/* =========================================================
   EMAIL VERIFICATION
   ========================================================= */

export async function verifyEmail(
    payload = {},
    options = {}
) {
    ensureEmailVerificationEnabled()

    const email = validateEmail(
        payload.email
    )

    const code = validateVerificationCode(
        payload.code
    )

    const response = await authPost(
        ENDPOINTS.verifyEmail,
        {
            email,
            code,
        },
        options
    )

    return normalizeAuthResponse(response)
}

export async function resendVerificationCode(
    email,
    options = {}
) {
    ensureEmailVerificationEnabled()

    const response = await authPost(
        ENDPOINTS.resendVerification,
        {
            email: validateEmail(email),
        },
        options
    )

    return {
        success: true,

        message:
            'If verification is required, a new code will be sent.',

        retryAfterSeconds:
            Number.isFinite(
                response?.retryAfterSeconds
            ) &&
                response.retryAfterSeconds >= 0
                ? response.retryAfterSeconds
                : null,
    }
}

/* =========================================================
   FORGOT PASSWORD
   ========================================================= */

export async function forgotPassword(
    email,
    options = {}
) {
    ensurePasswordResetEnabled()

    const address = validateEmail(
        typeof email === 'object'
            ? email?.email
            : email
    )

    await authPost(
        ENDPOINTS.forgotPassword,
        {
            email: address,
        },
        options
    )

    return {
        success: true,

        message:
            'If an account exists for this email address, password reset instructions will be sent.',
    }
}

/* =========================================================
   PASSWORD RESET TOKEN VALIDATION
   ========================================================= */

export async function validatePasswordResetToken(
    token,
    options = {}
) {
    ensurePasswordResetEnabled()

    const resetToken = validateResetToken(
        token
    )

    const response = await authPost(
        ENDPOINTS.validateResetToken,
        {
            token: resetToken,
        },
        options
    )

    return {
        valid: response?.valid === true,

        expiresAt: normalizeDate(
            response?.expiresAt ??
            response?.expires_at
        ),
    }
}

/* =========================================================
   RESET PASSWORD
   ========================================================= */

export async function resetPassword(
    payload = {},
    options = {}
) {
    ensurePasswordResetEnabled()

    const token = validateResetToken(
        payload.token
    )

    const password = validatePassword(
        payload.password
    )

    if (
        hasOwn(payload, 'confirmPassword') &&
        password !== payload.confirmPassword
    ) {
        throw validationError(
            'confirmPassword',
            'The passwords do not match.'
        )
    }

    await authPost(
        ENDPOINTS.resetPassword,
        {
            token,
            password,
        },
        options
    )

    return {
        success: true,

        message:
            'Your password has been reset. You can now sign in.',
    }
}

/* =========================================================
   CUSTOMER PROFILE
   ========================================================= */

export async function getCustomerProfile(
    options = {}
) {
    ensureLiveAuthentication()

    const response = await apiGet(
        ENDPOINTS.profile,
        getRequestOptions(options)
    )

    const customer = normalizeCustomer(
        response?.customer ??
        response?.profile ??
        response
    )

    if (!customer) {
        throw createError(
            'Unable to load your customer profile.',
            502,
            'INVALID_CUSTOMER_RESPONSE'
        )
    }

    return customer
}

/* =========================================================
   UPDATE CUSTOMER PROFILE
   ========================================================= */

export async function updateCustomerProfile(
    payload = {},
    options = {}
) {
    ensureLiveAuthentication()

    const data = {}

    if (hasOwn(payload, 'firstName')) {
        data.firstName = validateName(
            payload.firstName,
            'firstName'
        )
    }

    if (hasOwn(payload, 'lastName')) {
        data.lastName = validateName(
            payload.lastName,
            'lastName'
        )
    }

    if (hasOwn(payload, 'phone')) {
        data.phone = validatePhone(
            payload.phone
        )
    }

    if (!Object.keys(data).length) {
        throw createError(
            'No profile changes were provided.',
            400,
            'NO_PROFILE_CHANGES'
        )
    }

    const response = await authPatch(
        ENDPOINTS.profile,
        data,
        options
    )

    const customer = normalizeCustomer(
        response?.customer ??
        response?.profile ??
        response
    )

    if (!customer) {
        throw createError(
            'Unable to confirm the updated profile.',
            502,
            'INVALID_CUSTOMER_RESPONSE'
        )
    }

    return customer
}

/* =========================================================
   CHANGE PASSWORD
   ========================================================= */

export async function changePassword(
    payload = {},
    options = {}
) {
    ensureLiveAuthentication()

    const currentPassword =
        validateExistingPassword(
            payload.currentPassword,
            'currentPassword'
        )

    const newPassword = validatePassword(
        payload.newPassword,
        'newPassword'
    )

    if (currentPassword === newPassword) {
        throw validationError(
            'newPassword',
            'Choose a password different from your current password.'
        )
    }

    if (
        hasOwn(payload, 'confirmPassword') &&
        newPassword !== payload.confirmPassword
    ) {
        throw validationError(
            'confirmPassword',
            'The passwords do not match.'
        )
    }

    const response = await authPost(
        ENDPOINTS.changePassword,
        {
            currentPassword,
            newPassword,
        },
        options
    )

    return {
        success: true,

        requiresLogin:
            response?.requiresLogin !== false,

        message:
            'Your password has been updated.',
    }
}

/* =========================================================
   CUSTOMER PREFERENCES
   ========================================================= */

export async function getCustomerPreferences(
    options = {}
) {
    ensureLiveAuthentication()

    const response = await apiGet(
        ENDPOINTS.preferences,
        getRequestOptions(options)
    )

    return normalizePreferences(
        response?.preferences ??
        response
    )
}

export async function updateCustomerPreferences(
    payload = {},
    options = {}
) {
    ensureLiveAuthentication()

    const data = {}

    const booleanFields = [
        'newsletterSubscribed',
        'marketingEmails',
        'marketingSms',
        'orderNotifications',
        'programNotifications',
    ]

    booleanFields.forEach((field) => {
        if (hasOwn(payload, field)) {
            if (typeof payload[field] !== 'boolean') {
                throw validationError(
                    field,
                    'Provide a valid preference.'
                )
            }

            data[field] = payload[field]
        }
    })

    if (hasOwn(payload, 'language')) {
        const language = normalizeText(
            payload.language
        )

        if (!/^[a-z]{2}(?:-[A-Z]{2})?$/.test(language)) {
            throw validationError(
                'language',
                'Select a valid language.'
            )
        }

        data.language = language
    }

    if (hasOwn(payload, 'timezone')) {
        const timezone = normalizeText(
            payload.timezone
        )

        try {
            new Intl.DateTimeFormat(
                'en',
                {
                    timeZone: timezone,
                }
            )
        } catch {
            throw validationError(
                'timezone',
                'Select a valid timezone.'
            )
        }

        data.timezone = timezone
    }

    if (hasOwn(payload, 'currency')) {
        const currency = normalizeText(
            payload.currency
        ).toUpperCase()

        if (currency !== 'KES') {
            throw validationError(
                'currency',
                'Only Kenyan shillings are currently supported.'
            )
        }

        data.currency = currency
    }

    if (!Object.keys(data).length) {
        throw createError(
            'No preference changes were provided.',
            400,
            'NO_PREFERENCE_CHANGES'
        )
    }

    const response = await authPatch(
        ENDPOINTS.preferences,
        data,
        options
    )

    return normalizePreferences(
        response?.preferences ??
        response
    )
}

/* =========================================================
   ACTIVE CUSTOMER SESSIONS
   ========================================================= */

export async function getCustomerSessions(
    options = {}
) {
    ensureLiveAuthentication()

    const response = await apiGet(
        ENDPOINTS.sessions,
        getRequestOptions(options)
    )

    const items = Array.isArray(response)
        ? response
        : response?.sessions ??
        response?.items

    if (!Array.isArray(items)) {
        throw createError(
            'Unable to load your active sessions.',
            502,
            'INVALID_SESSIONS_RESPONSE'
        )
    }

    const seen = new Set()

    return items
        .map(normalizeSession)
        .filter((session) => {
            if (
                !session ||
                seen.has(session.id)
            ) {
                return false
            }

            seen.add(session.id)

            return true
        })
}

/* =========================================================
   REVOKE CUSTOMER SESSION
   ========================================================= */

export async function revokeCustomerSession(
    sessionId,
    options = {}
) {
    ensureLiveAuthentication()

    const id = normalizeIdentifier(
        sessionId
    )

    if (
        !id ||
        id === '.' ||
        id === '..' ||
        id.length > 200
    ) {
        throw validationError(
            'sessionId',
            'A valid session ID is required.'
        )
    }

    const response = await authPost(
        ENDPOINTS.revokeSession(id),
        {},
        options
    )

    return {
        success: true,

        currentSessionRevoked:
            response?.currentSessionRevoked === true,

        message:
            'The session has been revoked.',
    }
}

/* =========================================================
   AUTHENTICATION ERROR HELPERS
   ========================================================= */

export function isAuthenticationError(error) {
    return (
        error?.status === 401 ||
        error?.code === 'SESSION_EXPIRED' ||
        error?.code === 'UNAUTHENTICATED'
    )
}

export function isAuthorizationError(error) {
    return error?.status === 403
}

export function isRateLimitError(error) {
    return error?.status === 429
}

export function getAuthErrorMessage(
    error,
    fallback = 'Something went wrong. Please try again.'
) {
    switch (error?.code) {
        case 'INVALID_CREDENTIALS':
            return 'The email address or password is incorrect.'

        case 'EMAIL_NOT_VERIFIED':
            return 'Verify your email address to continue.'

        case 'INVALID_VERIFICATION_CODE':
            return 'The verification code is invalid or expired.'

        case 'INVALID_RESET_TOKEN':
        case 'RESET_TOKEN_EXPIRED':
            return 'This password reset link is invalid or expired.'

        case 'SESSION_EXPIRED':
        case 'UNAUTHENTICATED':
            return 'Your session has expired. Please sign in again.'

        case 'ACCOUNT_UNAVAILABLE':
            return 'This account is currently unavailable.'

        case 'CSRF_TOKEN_UNAVAILABLE':
        case 'INVALID_CSRF_TOKEN':
            return 'Unable to verify the request. Please try again.'

        case 'AUTH_DISABLED':
            return 'Customer authentication is currently unavailable.'

        case 'MOCK_AUTH_UNAVAILABLE':
            return 'Authentication requires a connected backend.'

        case 'VALIDATION_ERROR':
            return normalizeText(error.message) || fallback

        default:
            if (error?.status === 429) {
                return 'Too many requests. Please try again later.'
            }

            if (error?.status === 401) {
                return 'Please sign in to continue.'
            }

            if (error?.status === 403) {
                return 'You do not have permission to perform this action.'
            }

            return fallback
    }
}

/* =========================================================
   PASSWORD POLICY
   ========================================================= */

export function getPasswordPolicy() {
    return {
        minLength: MIN_PASSWORD_LENGTH,
        maxLength: MAX_PASSWORD_LENGTH,

        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialCharacter: false,

        allowSpaces: true,
    }
}

/* =========================================================
   AUTHENTICATION SERVICE STATUS
   ========================================================= */

export function getAuthServiceStatus() {
    const available =
        AUTH_ENABLED &&
        !USE_MOCK_DATA

    return {
        enabled: AUTH_ENABLED,

        available,

        mode:
            USE_MOCK_DATA
                ? 'mock'
                : 'api',

        isMock: USE_MOCK_DATA,

        authenticationMethod:
            'http-only-cookie',

        csrfProtection: true,

        registrationEnabled: available,
        loginEnabled: available,

        emailVerificationEnabled:
            available &&
            EMAIL_VERIFICATION_ENABLED,

        passwordResetEnabled:
            available &&
            PASSWORD_RESET_ENABLED,

        phoneVerificationEnabled: false,
        googleAuthenticationEnabled: false,
        multiFactorAuthenticationEnabled: false,
    }
}

/* =========================================================
   COMPATIBILITY EXPORTS
   ========================================================= */

export const register = registerCustomer

export const login = loginCustomer

export const logout = logoutCustomer

export const getSession = getCurrentSession

export const getMe = getCurrentCustomer

export const getProfile = getCustomerProfile

export const updateProfile = updateCustomerProfile

export const resendEmailVerification =
    resendVerificationCode

export const requestPasswordReset =
    forgotPassword

/* =========================================================
   DEFAULT SERVICE EXPORT
   ========================================================= */

const authService = {
    registerCustomer,
    loginCustomer,
    logoutCustomer,
    logoutAllSessions,

    register,
    login,
    logout,

    getCurrentSession,
    getCurrentCustomer,
    getSession,
    getMe,

    refreshSession,
    getCsrfToken,

    verifyEmail,
    resendVerificationCode,
    resendEmailVerification,

    forgotPassword,
    requestPasswordReset,
    resetPassword,
    validatePasswordResetToken,

    getCustomerProfile,
    updateCustomerProfile,

    getProfile,
    updateProfile,

    changePassword,

    getCustomerPreferences,
    updateCustomerPreferences,

    getCustomerSessions,
    revokeCustomerSession,

    isAuthenticationError,
    isAuthorizationError,
    isRateLimitError,
    getAuthErrorMessage,

    getPasswordPolicy,
    getAuthServiceStatus,
}

export default authService
