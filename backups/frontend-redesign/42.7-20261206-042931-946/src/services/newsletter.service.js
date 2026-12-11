/* =========================================================
   SUE - Books, Wellness & Growth
   Newsletter API Service
   File: src/services/newsletter.service.js
========================================================= */

import {
    newsletterConfig,
} from '../config/env.js'

import {
    apiGet,
    apiPost,
    ApiError,
    USE_MOCK_DATA,
    API_WITH_CREDENTIALS,
    isRequestCancelled,
} from './api.js'

import {
    getCsrfHeaders,
    getCsrfServiceAvailability,
    isCsrfSecurityError,
    normalizeCsrfError,
} from './csrf.service.js'


/* =========================================================
   1. API ENDPOINTS
========================================================= */

export const NEWSLETTER_ENDPOINTS = Object.freeze({
    configuration:
        '/newsletter/config',

    subscribe:
        '/newsletter/subscribe',

    resendConfirmation:
        '/newsletter/resend-confirmation',

    confirm:
        '/newsletter/confirm',

    unsubscribe:
        '/newsletter/unsubscribe',
})


/* =========================================================
   2. VALIDATION LIMITS
========================================================= */

export const NEWSLETTER_VALIDATION_LIMITS =
    Object.freeze({
        email: 254,

        name: 255,

        privacyPolicyVersion: 50,

        token: 64,

        maximumConfirmationExpirySeconds:
            604800,
    })


const LIMITS =
    NEWSLETTER_VALIDATION_LIMITS


const CONTROL_CHARACTER_PATTERN =
    /[\u0000-\u001F\u007F]/u


const EMAIL_PATTERN =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/u


const TOKEN_PATTERN =
    /^[a-f0-9]{64}$/u


const PRIVACY_VERSION_PATTERN =
    /^[a-zA-Z0-9._-]{1,50}$/u


/* =========================================================
   3. ERROR CODES
========================================================= */

export const NEWSLETTER_ERROR_CODES =
    Object.freeze({
        DISABLED:
            'NEWSLETTER_DISABLED',

        UNAVAILABLE:
            'NEWSLETTER_UNAVAILABLE',

        MOCK_MODE:
            'NEWSLETTER_MOCK_MODE',

        CREDENTIALS_REQUIRED:
            'NEWSLETTER_CREDENTIALS_REQUIRED',

        VALIDATION_FAILED:
            'NEWSLETTER_VALIDATION_FAILED',

        INVALID_EMAIL:
            'INVALID_EMAIL',

        CONSENT_REQUIRED:
            'CONSENT_REQUIRED',

        PRIVACY_POLICY_UNAVAILABLE:
            'NEWSLETTER_PRIVACY_POLICY_UNAVAILABLE',

        PRIVACY_POLICY_CHANGED:
            'NEWSLETTER_PRIVACY_POLICY_CHANGED',

        INVALID_TOKEN:
            'NEWSLETTER_INVALID_TOKEN',

        INVALID_RESPONSE:
            'INVALID_NEWSLETTER_RESPONSE',

        DELIVERY_FAILED:
            'NEWSLETTER_DELIVERY_FAILED',

        RATE_LIMIT_EXCEEDED:
            'RATE_LIMIT_EXCEEDED',

        REQUEST_FAILED:
            'NEWSLETTER_REQUEST_FAILED',
    })


const ERRORS =
    NEWSLETTER_ERROR_CODES


/* =========================================================
   4. GENERIC UTILITIES
========================================================= */

function isPlainObject(value) {
    if (
        value === null ||
        typeof value !== 'object' ||
        Array.isArray(value)
    ) {
        return false
    }

    const prototype =
        Object.getPrototypeOf(value)

    return (
        prototype === Object.prototype ||
        prototype === null
    )
}


function createNewsletterError(
    message,
    code,
    status = 400,
    details = undefined
) {
    return new ApiError(message, {
        code,

        status,

        details,
    })
}


function createInvalidResponseError() {
    return createNewsletterError(
        'The newsletter service returned an invalid response.',

        ERRORS.INVALID_RESPONSE,

        502
    )
}


function checkAborted(signal) {
    if (signal?.aborted) {
        throw new DOMException(
            'The request was cancelled.',

            'AbortError'
        )
    }
}


function normalizeOptions(options) {
    if (
        options === undefined ||
        options === null
    ) {
        return {}
    }

    if (!isPlainObject(options)) {
        throw createNewsletterError(
            'Invalid newsletter request options.',

            ERRORS.VALIDATION_FAILED
        )
    }

    return options
}


/* =========================================================
   5. EMAIL NORMALIZATION

   Preserve the existing public utility names.
========================================================= */

export function normalizeNewsletterEmail(value) {
    if (typeof value !== 'string') {
        return ''
    }

    return value
        .trim()
        .toLowerCase()
}


export function isValidNewsletterEmail(value) {
    const email =
        normalizeNewsletterEmail(value)

    return (
        email.length > 0 &&
        email.length <= LIMITS.email &&
        !CONTROL_CHARACTER_PATTERN.test(email) &&
        EMAIL_PATTERN.test(email)
    )
}


/* =========================================================
   6. NAME NORMALIZATION
========================================================= */

export function normalizeNewsletterName(value) {
    if (
        value === null ||
        value === undefined
    ) {
        return ''
    }

    if (typeof value !== 'string') {
        return ''
    }

    return value.trim()
}


export function isValidNewsletterName(value) {
    if (
        value === null ||
        value === undefined
    ) {
        return true
    }

    if (typeof value !== 'string') {
        return false
    }

    const name =
        normalizeNewsletterName(value)

    return (
        name.length <= LIMITS.name &&
        !CONTROL_CHARACTER_PATTERN.test(name)
    )
}


/* =========================================================
   7. PRIVACY POLICY VALIDATION
========================================================= */

export function isValidNewsletterPrivacyVersion(
    value
) {
    return (
        typeof value === 'string' &&
        value.length <= LIMITS.privacyPolicyVersion &&
        PRIVACY_VERSION_PATTERN.test(value)
    )
}


/* =========================================================
   8. TOKEN VALIDATION

   Tokens must not be written to browser storage,
   application logs or error messages.
========================================================= */

export function isValidNewsletterToken(value) {
    return (
        typeof value === 'string' &&
        value.length === LIMITS.token &&
        TOKEN_PATTERN.test(value)
    )
}


export function validateNewsletterToken(value) {
    if (!isValidNewsletterToken(value)) {
        throw createNewsletterError(
            'This newsletter link is invalid or has expired.',

            ERRORS.INVALID_TOKEN
        )
    }

    return value
}


/* =========================================================
   9. SERVICE AVAILABILITY
========================================================= */

export function getNewsletterServiceAvailability(
    operation = 'subscribe'
) {
    const allowedOperations = [
        'configuration',

        'subscribe',

        'resendConfirmation',

        'confirm',

        'unsubscribe',
    ]

    if (!allowedOperations.includes(operation)) {
        return {
            available: false,

            code: ERRORS.VALIDATION_FAILED,

            message:
                'Invalid newsletter operation.',
        }
    }

    /*
     * Existing subscribers should retain access
     * to unsubscribe even when new subscriptions
     * are disabled in the frontend.
     */

    const requiresFrontendFeature =
        operation === 'subscribe' ||
        operation === 'resendConfirmation'

    if (
        requiresFrontendFeature &&
        newsletterConfig.enabled !== true
    ) {
        return {
            available: false,

            code: ERRORS.DISABLED,

            message:
                'Newsletter subscriptions are currently unavailable.',
        }
    }

    if (USE_MOCK_DATA === true) {
        return {
            available: false,

            code: ERRORS.MOCK_MODE,

            message:
                'Newsletter operations are unavailable in preview mode.',
        }
    }

    if (API_WITH_CREDENTIALS !== true) {
        return {
            available: false,

            code: ERRORS.CREDENTIALS_REQUIRED,

            message:
                'Newsletter security configuration is unavailable.',
        }
    }

    if (operation !== 'configuration') {
        const csrfAvailability =
            getCsrfServiceAvailability()

        if (csrfAvailability.available !== true) {
            return {
                available: false,

                code:
                    csrfAvailability.code ||
                    ERRORS.UNAVAILABLE,

                message:
                    'Newsletter security verification is unavailable.',
            }
        }
    }

    return {
        available: true,

        code: null,

        message: null,
    }
}


export function assertNewsletterServiceAvailable(
    operation = 'subscribe'
) {
    const availability =
        getNewsletterServiceAvailability(
            operation
        )

    if (availability.available !== true) {
        throw createNewsletterError(
            availability.message,

            availability.code,

            503
        )
    }

    return availability
}


/* =========================================================
   10. CONFIGURATION RESPONSE NORMALIZATION
========================================================= */

export function normalizeNewsletterConfiguration(
    response
) {
    if (!isPlainObject(response)) {
        throw createInvalidResponseError()
    }

    const booleanFields = [
        'enabled',

        'subscriptionEnabled',

        'confirmationEnabled',

        'unsubscribeEnabled',

        'privacyPolicyAvailable',

        'doubleOptIn',

        'requireConsent',
    ]

    for (const field of booleanFields) {
        if (typeof response[field] !== 'boolean') {
            throw createInvalidResponseError()
        }
    }

    if (
        response.doubleOptIn !== true ||
        response.requireConsent !== true
    ) {
        throw createInvalidResponseError()
    }

    const version =
        response.privacyPolicyVersion

    const privacyPolicyAvailable =
        response.privacyPolicyAvailable === true &&
        isValidNewsletterPrivacyVersion(version)

    const expiry =
        response.confirmationExpiresInSeconds

    if (
        !Number.isSafeInteger(expiry) ||
        expiry < 1 ||
        expiry > LIMITS.maximumConfirmationExpirySeconds
    ) {
        throw createInvalidResponseError()
    }

    return {
        enabled:
            response.enabled === true,

        subscriptionEnabled:
            response.enabled === true &&
            response.subscriptionEnabled === true &&
            privacyPolicyAvailable,

        confirmationEnabled:
            response.enabled === true &&
            response.confirmationEnabled === true,

        unsubscribeEnabled:
            response.unsubscribeEnabled === true,

        doubleOptIn: true,

        requireConsent: true,

        privacyPolicyAvailable,

        privacyPolicyVersion:
            privacyPolicyAvailable
                ? version
                : null,

        privacyPolicyPath:
            '/privacy-policy',

        confirmationExpiresInSeconds:
            expiry,

        fields: {
            email: {
                required: true,

                maxLength: LIMITS.email,
            },

            name: {
                required: false,

                maxLength: LIMITS.name,
            },

            consent: {
                required: true,
            },
        },

        isMock: false,

        isPreview: false,
    }
}


/* =========================================================
   11. GET SERVER CONFIGURATION
========================================================= */

export async function getNewsletterConfiguration(
    options = {}
) {
    const { signal } =
        normalizeOptions(options)

    checkAborted(signal)

    assertNewsletterServiceAvailable(
        'configuration'
    )

    try {
        const response = await apiGet(
            NEWSLETTER_ENDPOINTS.configuration,

            {
                signal,

                withCredentials: true,

                headers: {
                    Accept: 'application/json',
                },
            }
        )

        checkAborted(signal)

        return normalizeNewsletterConfiguration(
            response
        )
    } catch (error) {
        throw normalizeNewsletterError(error)
    }
}


/* =========================================================
   12. CONFIGURATION READINESS
========================================================= */

export function isNewsletterConfigurationReady(
    configuration
) {
    return (
        isPlainObject(configuration) &&
        configuration.enabled === true &&
        configuration.subscriptionEnabled === true &&
        configuration.doubleOptIn === true &&
        configuration.requireConsent === true &&
        configuration.privacyPolicyAvailable === true &&
        configuration.isMock !== true &&
        configuration.isPreview !== true &&
        isValidNewsletterPrivacyVersion(
            configuration.privacyPolicyVersion
        )
    )
}


function assertNewsletterConfigurationReady(
    configuration
) {
    if (
        !isNewsletterConfigurationReady(
            configuration
        )
    ) {
        throw createNewsletterError(
            'Newsletter subscriptions or the privacy policy are currently unavailable.',

            ERRORS.PRIVACY_POLICY_UNAVAILABLE,

            503
        )
    }

    return configuration
}


/* =========================================================
   13. SUBSCRIPTION FORM VALIDATION
========================================================= */

export function validateNewsletterSubscription(
    input,
    configuration = null
) {
    const errors = {}

    if (!isPlainObject(input)) {
        return {
            valid: false,

            errors: {
                form:
                    'Invalid newsletter subscription information.',
            },

            data: null,
        }
    }

    const email =
        normalizeNewsletterEmail(
            input.email
        )

    const name =
        normalizeNewsletterName(
            input.name
        )

    const privacyPolicyVersion =
        input.privacyPolicyVersion

    if (!isValidNewsletterEmail(email)) {
        errors.email =
            'Please enter a valid email address.'
    }

    if (!isValidNewsletterName(input.name)) {
        errors.name =
            'Please enter a valid name of up to 255 characters.'
    }

    if (input.consent !== true) {
        errors.consent =
            'Please agree to receive newsletter emails.'
    }

    if (
        !isValidNewsletterPrivacyVersion(
            privacyPolicyVersion
        )
    ) {
        errors.privacyPolicyVersion =
            'Please review the current privacy policy.'
    }

    if (configuration !== null) {
        if (
            !isNewsletterConfigurationReady(
                configuration
            )
        ) {
            errors.form =
                'Newsletter subscriptions are currently unavailable.'
        } else if (
            privacyPolicyVersion !==
            configuration.privacyPolicyVersion
        ) {
            errors.consent =
                'The privacy policy has changed. Please review it and consent again.'
        }
    }

    const website =
        input.website === undefined
            ? ''
            : input.website

    if (website !== '') {
        errors.form =
            'The subscription request could not be accepted.'
    }

    if (Object.keys(errors).length > 0) {
        return {
            valid: false,

            errors,

            data: null,
        }
    }

    const data = {
        email,

        consent: true,

        privacyPolicyVersion,

        website: '',
    }

    if (name) {
        data.name = name
    }

    return {
        valid: true,

        errors: {},

        data,
    }
}


/* =========================================================
   14. SUBSCRIPTION PAYLOAD

   Explicitly exclude unsupported properties:
   - source
   - customerId
   - subscriberId
   - status
   - subscribedAt
   - token hashes
========================================================= */

export function createNewsletterSubscriptionPayload(
    input,
    configuration
) {
    assertNewsletterConfigurationReady(
        configuration
    )

    const validation =
        validateNewsletterSubscription(
            input,

            configuration
        )

    if (!validation.valid) {
        throw createNewsletterError(
            'Please correct the newsletter information.',

            ERRORS.VALIDATION_FAILED,

            400,

            {
                fields:
                    validation.errors,
            }
        )
    }

    return validation.data
}


/* =========================================================
   15. RESEND CONFIRMATION PAYLOAD
========================================================= */

export function createNewsletterResendPayload(
    input,
    configuration
) {
    const payload =
        createNewsletterSubscriptionPayload(
            input,

            configuration
        )

    return {
        email:
            payload.email,

        consent: true,

        privacyPolicyVersion:
            payload.privacyPolicyVersion,

        website: '',
    }
}


/* =========================================================
   16. GENERIC SUBSCRIPTION RESPONSE

   The server intentionally does not reveal whether
   an email address is already subscribed.

   Never infer a subscriber's database status.
========================================================= */

export function normalizeNewsletterSubscriptionResponse(
    response
) {
    if (
        !isPlainObject(response) ||
        response.accepted !== true ||
        response.doubleOptIn !== true
    ) {
        throw createInvalidResponseError()
    }

    return {
        accepted: true,

        status: 'request_accepted',

        doubleOptIn: true,

        message:
            'If confirmation is required, an email will be sent to the address provided.',

        mock: false,

        isMock: false,

        isPreview: false,
    }
}


/* =========================================================
   17. CONFIRMATION RESPONSE
========================================================= */

export function normalizeNewsletterConfirmationResponse(
    response
) {
    if (
        !isPlainObject(response) ||
        response.confirmed !== true
    ) {
        throw createInvalidResponseError()
    }

    return {
        confirmed: true,

        message:
            'Your newsletter subscription has been confirmed.',

        isMock: false,
    }
}


/* =========================================================
   18. UNSUBSCRIBE RESPONSE
========================================================= */

export function normalizeNewsletterUnsubscribeResponse(
    response
) {
    if (
        !isPlainObject(response) ||
        response.accepted !== true
    ) {
        throw createInvalidResponseError()
    }

    return {
        accepted: true,

        message:
            'If this link belongs to an active subscription, it has been unsubscribed.',

        isMock: false,
    }
}


/* =========================================================
   19. SAFE ERROR NORMALIZATION
========================================================= */

const SAFE_ERROR_MESSAGES =
    Object.freeze({
        [ERRORS.DISABLED]:
            'Newsletter subscriptions are currently unavailable.',

        [ERRORS.UNAVAILABLE]:
            'The newsletter service is currently unavailable.',

        [ERRORS.MOCK_MODE]:
            'Newsletter operations are unavailable in preview mode.',

        [ERRORS.CREDENTIALS_REQUIRED]:
            'Newsletter security configuration is unavailable.',

        [ERRORS.INVALID_EMAIL]:
            'Please enter a valid email address.',

        [ERRORS.CONSENT_REQUIRED]:
            'Please agree to receive newsletter emails.',

        [ERRORS.PRIVACY_POLICY_UNAVAILABLE]:
            'The newsletter privacy policy is currently unavailable.',

        [ERRORS.PRIVACY_POLICY_CHANGED]:
            'The privacy policy has changed. Please review it and consent again.',

        [ERRORS.INVALID_TOKEN]:
            'This newsletter link is invalid or has expired.',

        [ERRORS.INVALID_RESPONSE]:
            'The newsletter service returned an invalid response.',

        [ERRORS.DELIVERY_FAILED]:
            'Newsletter email delivery is currently unavailable.',

        [ERRORS.RATE_LIMIT_EXCEEDED]:
            'Too many requests. Please try again later.',

        [ERRORS.VALIDATION_FAILED]:
            'Please correct the newsletter information.',
    })


export function normalizeNewsletterError(error) {
    if (
        isRequestCancelled(error) ||
        error?.name === 'AbortError'
    ) {
        return error
    }

    if (isCsrfSecurityError(error)) {
        return normalizeCsrfError(error)
    }

    const status =
        Number.isInteger(error?.status) &&
        error.status >= 400 &&
        error.status <= 599
            ? error.status
            : 500

    if (status === 429) {
        return createNewsletterError(
            SAFE_ERROR_MESSAGES[
                ERRORS.RATE_LIMIT_EXCEEDED
            ],

            ERRORS.RATE_LIMIT_EXCEEDED,

            429
        )
    }

    const code =
        typeof error?.code === 'string'
            ? error.code
            : null

    if (
        code &&
        Object.hasOwn(
            SAFE_ERROR_MESSAGES,

            code
        )
    ) {
        return createNewsletterError(
            SAFE_ERROR_MESSAGES[code],

            code,

            status
        )
    }

    if (
        status === 404 ||
        status === 503
    ) {
        return createNewsletterError(
            SAFE_ERROR_MESSAGES[
                ERRORS.UNAVAILABLE
            ],

            ERRORS.UNAVAILABLE,

            503
        )
    }

    return createNewsletterError(
        'The newsletter request could not be completed. Please try again later.',

        ERRORS.REQUEST_FAILED,

        status
    )
}


/* =========================================================
   20. SECURE POST REQUEST

   CSRF headers are obtained from the trusted
   CSRF service, never from caller-provided headers.

   No automatic retry is performed.
========================================================= */

async function postNewsletterRequest({
    operation,

    endpoint,

    payload,

    signal,

    normalizeResponse,
}) {
    checkAborted(signal)

    assertNewsletterServiceAvailable(
        operation
    )

    try {
        const csrfHeaders =
            await getCsrfHeaders({
                signal,
            })

        checkAborted(signal)

        assertNewsletterServiceAvailable(
            operation
        )

        const response = await apiPost(
            endpoint,

            payload,

            {
                signal,

                withCredentials: true,

                headers: {
                    Accept:
                        'application/json',

                    'Content-Type':
                        'application/json',

                    ...csrfHeaders,
                },
            }
        )

        checkAborted(signal)

        return normalizeResponse(response)
    } catch (error) {
        throw normalizeNewsletterError(error)
    }
}


/* =========================================================
   21. REFRESH AND VERIFY CONSENT CONFIGURATION

   Never silently replace a user's consent version
   with a newer privacy policy version.
========================================================= */

async function resolveSubscriptionConfiguration(
    input,
    options
) {
    const {
        configuration,

        signal,
    } = options

    if (configuration !== undefined) {
        assertNewsletterConfigurationReady(
            configuration
        )

        if (
            input?.privacyPolicyVersion !==
            configuration.privacyPolicyVersion
        ) {
            throw createNewsletterError(
                SAFE_ERROR_MESSAGES[
                    ERRORS.PRIVACY_POLICY_CHANGED
                ],

                ERRORS.PRIVACY_POLICY_CHANGED,

                409
            )
        }
    }

    const latestConfiguration =
        await getNewsletterConfiguration({
            signal,
        })

    checkAborted(signal)

    assertNewsletterConfigurationReady(
        latestConfiguration
    )

    if (
        input?.privacyPolicyVersion !==
        latestConfiguration.privacyPolicyVersion
    ) {
        throw createNewsletterError(
            SAFE_ERROR_MESSAGES[
                ERRORS.PRIVACY_POLICY_CHANGED
            ],

            ERRORS.PRIVACY_POLICY_CHANGED,

            409
        )
    }

    return latestConfiguration
}


/* =========================================================
   22. SUBSCRIBE TO NEWSLETTER
========================================================= */

export async function subscribeToNewsletter(
    input,
    options = {}
) {
    const requestOptions =
        normalizeOptions(options)

    const { signal } =
        requestOptions

    checkAborted(signal)

    assertNewsletterServiceAvailable(
        'subscribe'
    )

    const validation =
        validateNewsletterSubscription(input)

    if (!validation.valid) {
        throw createNewsletterError(
            'Please correct the newsletter information.',

            ERRORS.VALIDATION_FAILED,

            400,

            {
                fields:
                    validation.errors,
            }
        )
    }

    const configuration =
        await resolveSubscriptionConfiguration(
            input,

            requestOptions
        )

    const payload =
        createNewsletterSubscriptionPayload(
            input,

            configuration
        )

    return postNewsletterRequest({
        operation:
            'subscribe',

        endpoint:
            NEWSLETTER_ENDPOINTS.subscribe,

        payload,

        signal,

        normalizeResponse:
            normalizeNewsletterSubscriptionResponse,
    })
}


/* =========================================================
   23. RESEND CONFIRMATION EMAIL
========================================================= */

export async function resendNewsletterConfirmation(
    input,
    options = {}
) {
    const requestOptions =
        normalizeOptions(options)

    const { signal } =
        requestOptions

    checkAborted(signal)

    assertNewsletterServiceAvailable(
        'resendConfirmation'
    )

    const validation =
        validateNewsletterSubscription(input)

    if (!validation.valid) {
        throw createNewsletterError(
            'Please correct the newsletter information.',

            ERRORS.VALIDATION_FAILED,

            400,

            {
                fields:
                    validation.errors,
            }
        )
    }

    const configuration =
        await resolveSubscriptionConfiguration(
            input,

            requestOptions
        )

    const payload =
        createNewsletterResendPayload(
            input,

            configuration
        )

    return postNewsletterRequest({
        operation:
            'resendConfirmation',

        endpoint:
            NEWSLETTER_ENDPOINTS.resendConfirmation,

        payload,

        signal,

        normalizeResponse:
            normalizeNewsletterSubscriptionResponse,
    })
}


/* =========================================================
   24. CONFIRM SUBSCRIPTION

   Called only after explicit user interaction.
   Do not call automatically on page mount.
========================================================= */

export async function confirmNewsletterSubscription(
    token,
    options = {}
) {
    const { signal } =
        normalizeOptions(options)

    checkAborted(signal)

    const validatedToken =
        validateNewsletterToken(token)

    return postNewsletterRequest({
        operation:
            'confirm',

        endpoint:
            NEWSLETTER_ENDPOINTS.confirm,

        payload: {
            token:
                validatedToken,
        },

        signal,

        normalizeResponse:
            normalizeNewsletterConfirmationResponse,
    })
}


/* =========================================================
   25. UNSUBSCRIBE FROM NEWSLETTER

   No customer login is required.

   The token identifies and authorizes the
   newsletter unsubscribe operation.
========================================================= */

export async function unsubscribeFromNewsletter(
    token,
    options = {}
) {
    const { signal } =
        normalizeOptions(options)

    checkAborted(signal)

    const validatedToken =
        validateNewsletterToken(token)

    return postNewsletterRequest({
        operation:
            'unsubscribe',

        endpoint:
            NEWSLETTER_ENDPOINTS.unsubscribe,

        payload: {
            token:
                validatedToken,
        },

        signal,

        normalizeResponse:
            normalizeNewsletterUnsubscribeResponse,
    })
}


/* =========================================================
   26. ERROR CLASSIFICATION
========================================================= */

export function isNewsletterPrivacyPolicyError(
    error
) {
    return [
        ERRORS.PRIVACY_POLICY_UNAVAILABLE,

        ERRORS.PRIVACY_POLICY_CHANGED,
    ].includes(error?.code)
}


export function isNewsletterRateLimitError(
    error
) {
    return (
        error?.status === 429 ||
        error?.code === ERRORS.RATE_LIMIT_EXCEEDED
    )
}


export function isNewsletterTokenError(error) {
    return (
        error?.code === ERRORS.INVALID_TOKEN
    )
}


/* =========================================================
   27. SAFE FIELD ERROR EXTRACTION
========================================================= */

export function getNewsletterFieldErrors(error) {
    const fields =
        error?.details?.fields

    if (!isPlainObject(fields)) {
        return {}
    }

    const result = {}

    const safeMessages = {
        email:
            'Please enter a valid email address.',

        name:
            'Please enter a valid name.',

        consent:
            'Please review the privacy policy and provide consent.',

        privacyPolicyVersion:
            'Please review the current privacy policy.',

        form:
            'Please review your subscription information.',
    }

    for (const field of Object.keys(safeMessages)) {
        if (Object.hasOwn(fields, field)) {
            result[field] =
                safeMessages[field]
        }
    }

    return result
}


/* =========================================================
   28. SERVICE INTEGRATION STATUS
========================================================= */

export function getNewsletterServiceIntegrationStatus() {
    return {
        endpoints: {
            ...NEWSLETTER_ENDPOINTS,
        },

        availability: {
            configuration:
                getNewsletterServiceAvailability(
                    'configuration'
                ),

            subscribe:
                getNewsletterServiceAvailability(
                    'subscribe'
                ),

            resendConfirmation:
                getNewsletterServiceAvailability(
                    'resendConfirmation'
                ),

            confirm:
                getNewsletterServiceAvailability(
                    'confirm'
                ),

            unsubscribe:
                getNewsletterServiceAvailability(
                    'unsubscribe'
                ),
        },

        security: {
            automaticCsrfAcquisition: true,

            callerSuppliedCsrfTokens: false,

            credentialsRequired: true,

            explicitPrivacyConsent: true,

            privacyVersionRefresh: true,

            doubleOptIn: true,

            honeypotValidation: true,

            strictTokenValidation: true,

            automaticRetries: false,

            browserStorage: false,

            mockSubscriptions: false,

            subscriberEnumeration: false,
        },

        runtimeVerified: false,
    }
}


/* =========================================================
   29. DEFAULT SERVICE EXPORT
========================================================= */

export const newsletterService =
    Object.freeze({
        getNewsletterConfiguration,

        normalizeNewsletterConfiguration,

        isNewsletterConfigurationReady,

        getNewsletterServiceAvailability,

        assertNewsletterServiceAvailable,

        normalizeNewsletterEmail,

        isValidNewsletterEmail,

        normalizeNewsletterName,

        isValidNewsletterName,

        isValidNewsletterPrivacyVersion,

        isValidNewsletterToken,

        validateNewsletterToken,

        validateNewsletterSubscription,

        createNewsletterSubscriptionPayload,

        createNewsletterResendPayload,

        subscribeToNewsletter,

        resendNewsletterConfirmation,

        confirmNewsletterSubscription,

        unsubscribeFromNewsletter,

        normalizeNewsletterSubscriptionResponse,

        normalizeNewsletterConfirmationResponse,

        normalizeNewsletterUnsubscribeResponse,

        normalizeNewsletterError,

        isNewsletterPrivacyPolicyError,

        isNewsletterRateLimitError,

        isNewsletterTokenError,

        getNewsletterFieldErrors,

        getNewsletterServiceIntegrationStatus,
    })


export default newsletterService
