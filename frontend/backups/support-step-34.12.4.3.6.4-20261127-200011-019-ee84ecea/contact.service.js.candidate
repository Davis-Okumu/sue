/* =========================================================
   SUE - Books, Wellness & Growth

   Customer Contact Submission Service

   File: src/services/contact.service.js
   ========================================================= */

import {
    supportConfig,
    IS_DEVELOPMENT,
} from '../config/env.js'

import {
    apiPost,
    ApiError,
    USE_MOCK_DATA,
    isRequestCancelled,
} from './api.js'

import {
    getCsrfHeaders,
    getCsrfServiceAvailability,
    isCsrfSecurityError,
    normalizeCsrfError,
} from './csrf.service.js'


/* =========================================================
   1. SERVICE CONFIGURATION
   ========================================================= */

const MOCK_MODE =
    IS_DEVELOPMENT && USE_MOCK_DATA

const CONTACT_ENDPOINTS = Object.freeze({
    submitMessage: '/support/contact/messages',
})


/* =========================================================
   2. VALIDATION LIMITS
   ========================================================= */

export const CONTACT_VALIDATION_LIMITS = Object.freeze({
    firstName: 80,
    lastName: 80,
    email: 254,
    phone: 30,
    minimumPhoneDigits: 3,
    maximumPhoneDigits: 15,
    category: 128,
    minimumSubject: 3,
    maximumSubject: 150,
    minimumMessage: 10,
    maximumMessage: 3000,
    privacyPolicyVersion: 50,
})


/* =========================================================
   3. VALIDATION PATTERNS
   ========================================================= */

const SINGLE_LINE_CONTROL_PATTERN =
    /[\u0000-\u001f\u007f]/u

const MULTILINE_CONTROL_PATTERN =
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u

const CATEGORY_PATTERN =
    /^[a-zA-Z0-9_-]{1,128}$/u

const PHONE_PATTERN =
    /^\+?[0-9 ().-]+$/u

const EMAIL_PATTERN =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/u


/* =========================================================
   4. ERROR CODES
   ========================================================= */

export const CONTACT_ERROR_CODES = Object.freeze({
    SUPPORT_DISABLED:
        'SUPPORT_DISABLED',

    CONTACT_DISABLED:
        'CONTACT_DISABLED',

    SUBMISSION_DISABLED:
        'CONTACT_SUBMISSION_DISABLED',

    PREVIEW_ONLY:
        'CONTACT_PREVIEW_ONLY',

    VALIDATION_FAILED:
        'CONTACT_VALIDATION_FAILED',

    PRIVACY_REQUIRED:
        'CONTACT_PRIVACY_REQUIRED',

    PRIVACY_POLICY_UNAVAILABLE:
        'CONTACT_PRIVACY_POLICY_UNAVAILABLE',

    PRIVACY_POLICY_CHANGED:
        'CONTACT_PRIVACY_POLICY_CHANGED',

    INVALID_RESPONSE:
        'INVALID_CONTACT_RESPONSE',

    SUBMISSION_FAILED:
        'CONTACT_SUBMISSION_FAILED',
})


/* =========================================================
   5. GENERAL UTILITIES
   ========================================================= */

function isPlainObject(value) {
    if (
        value === null ||
        typeof value !== 'object'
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


function hasOwn(object, property) {
    return Object.prototype.hasOwnProperty.call(
        object,
        property
    )
}


function createContactError(
    message,
    code,
    options = {}
) {
    return new ApiError(message, {
        code,

        status:
            options.status ?? null,

        details:
            options.details ?? null,

        requestId:
            options.requestId ?? null,
    })
}


/* =========================================================
   6. VALIDATION ISSUE MANAGEMENT
   ========================================================= */

function addValidationIssue(
    issues,
    field,
    message
) {
    if (!hasOwn(issues, field)) {
        issues[field] = message
    }
}


function createValidationError(issues) {
    return createContactError(
        'Please review the contact form and correct the highlighted fields.',

        CONTACT_ERROR_CODES.VALIDATION_FAILED,

        {
            status: 400,

            details: {
                fields: {
                    ...issues,
                },
            },
        }
    )
}


/* =========================================================
   7. FEATURE AVAILABILITY
   ========================================================= */

export function getContactSubmissionAvailability() {
    const supportEnabled =
        supportConfig.enabled === true

    const contactEnabled =
        supportEnabled &&
        supportConfig.contactEnabled === true

    const submissionEnabled =
        contactEnabled &&
        supportConfig.contactSubmissionEnabled === true &&
        !MOCK_MODE

    return Object.freeze({
        supportEnabled,

        contactEnabled,

        submissionEnabled,

        isMock: MOCK_MODE,

        isPreview: MOCK_MODE,

        requiresBackendConfiguration: true,

        requiresPrivacyConsent: true,

        supportsAttachments: false,

        supportsTickets: false,

        supportsLiveChat: false,
    })
}


/* =========================================================
   8. FEATURE GUARDS
   ========================================================= */

export function assertContactSubmissionAvailable() {
    const availability =
        getContactSubmissionAvailability()

    if (!availability.supportEnabled) {
        throw createContactError(
            'Customer support is currently unavailable.',
            CONTACT_ERROR_CODES.SUPPORT_DISABLED,
            { status: 503 }
        )
    }

    if (!availability.contactEnabled) {
        throw createContactError(
            'Contact services are currently unavailable.',
            CONTACT_ERROR_CODES.CONTACT_DISABLED,
            { status: 503 }
        )
    }

    if (availability.isMock) {
        throw createContactError(
            'Contact submission is unavailable in preview mode. Your message has not been sent.',
            CONTACT_ERROR_CODES.PREVIEW_ONLY
        )
    }

    if (!availability.submissionEnabled) {
        throw createContactError(
            'Online contact submissions are currently unavailable.',
            CONTACT_ERROR_CODES.SUBMISSION_DISABLED,
            { status: 503 }
        )
    }

    return availability
}


/* =========================================================
   9. SINGLE-LINE FIELD NORMALIZATION
   ========================================================= */

function normalizeSingleLineField(
    value,
    {
        field,
        label,
        minimum = 1,
        maximum,
        required = true,
    },
    issues
) {
    if (
        value === undefined ||
        value === null ||
        value === ''
    ) {
        if (required) {
            addValidationIssue(
                issues,
                field,
                `${label} is required.`
            )
        }

        return ''
    }

    if (typeof value !== 'string') {
        addValidationIssue(
            issues,
            field,
            `${label} must be valid text.`
        )

        return ''
    }

    if (SINGLE_LINE_CONTROL_PATTERN.test(value)) {
        addValidationIssue(
            issues,
            field,
            `${label} contains invalid characters.`
        )

        return ''
    }

    const normalized =
        value.trim()

    if (!required && normalized.length === 0) {
        return ''
    }

    if (normalized.length < minimum) {
        addValidationIssue(
            issues,
            field,

            minimum === 1
                ? `${label} is required.`
                : `${label} must contain at least ${minimum} characters.`
        )
    }

    if (normalized.length > maximum) {
        addValidationIssue(
            issues,
            field,
            `${label} must not exceed ${maximum} characters.`
        )
    }

    return normalized
}


/* =========================================================
   10. FIRST NAME
   ========================================================= */

function normalizeFirstName(value, issues) {
    return normalizeSingleLineField(
        value,
        {
            field: 'firstName',
            label: 'First name',
            maximum: CONTACT_VALIDATION_LIMITS.firstName,
        },
        issues
    )
}


/* =========================================================
   11. LAST NAME
   ========================================================= */

function normalizeLastName(value, issues) {
    return normalizeSingleLineField(
        value,
        {
            field: 'lastName',
            label: 'Last name',
            maximum: CONTACT_VALIDATION_LIMITS.lastName,
        },
        issues
    )
}


/* =========================================================
   12. EMAIL
   ========================================================= */

function normalizeEmail(value, issues) {
    const email =
        normalizeSingleLineField(
            value,
            {
                field: 'email',
                label: 'Email address',
                maximum: CONTACT_VALIDATION_LIMITS.email,
            },
            issues
        ).toLowerCase()

    if (email && !EMAIL_PATTERN.test(email)) {
        addValidationIssue(
            issues,
            'email',
            'Enter a valid email address.'
        )
    }

    return email
}


/* =========================================================
   13. OPTIONAL PHONE
   ========================================================= */

function normalizePhone(value, issues) {
    const phone =
        normalizeSingleLineField(
            value,
            {
                field: 'phone',
                label: 'Phone number',
                maximum: CONTACT_VALIDATION_LIMITS.phone,
                required: false,
            },
            issues
        )

    if (!phone) {
        return ''
    }

    if (!PHONE_PATTERN.test(phone)) {
        addValidationIssue(
            issues,
            'phone',
            'Enter a valid phone number.'
        )

        return phone
    }

    const digits =
        phone.replace(/\D/gu, '')

    if (
        digits.length <
            CONTACT_VALIDATION_LIMITS.minimumPhoneDigits ||

        digits.length >
            CONTACT_VALIDATION_LIMITS.maximumPhoneDigits
    ) {
        addValidationIssue(
            issues,
            'phone',
            'Enter a valid phone number.'
        )
    }

    return phone
}


/* =========================================================
   14. CONTACT CATEGORY
   ========================================================= */

function normalizeCategory(value, issues) {
    const category =
        normalizeSingleLineField(
            value,
            {
                field: 'category',
                label: 'Contact category',
                maximum: CONTACT_VALIDATION_LIMITS.category,
            },
            issues
        )

    if (
        category &&
        !CATEGORY_PATTERN.test(category)
    ) {
        addValidationIssue(
            issues,
            'category',
            'Select a valid contact category.'
        )
    }

    return category
}


/* =========================================================
   15. SUBJECT
   ========================================================= */

function normalizeSubject(value, issues) {
    return normalizeSingleLineField(
        value,
        {
            field: 'subject',
            label: 'Subject',

            minimum:
                CONTACT_VALIDATION_LIMITS.minimumSubject,

            maximum:
                CONTACT_VALIDATION_LIMITS.maximumSubject,
        },
        issues
    )
}


/* =========================================================
   16. MULTILINE MESSAGE
   ========================================================= */

function normalizeMessage(value, issues) {
    if (typeof value !== 'string') {
        addValidationIssue(
            issues,
            'message',
            'Enter your message.'
        )

        return ''
    }

    if (MULTILINE_CONTROL_PATTERN.test(value)) {
        addValidationIssue(
            issues,
            'message',
            'The message contains invalid characters.'
        )

        return ''
    }

    const message =
        value
            .replace(/\r\n?/gu, '\n')
            .trim()

    if (
        message.length <
        CONTACT_VALIDATION_LIMITS.minimumMessage
    ) {
        addValidationIssue(
            issues,
            'message',
            `Your message must contain at least ${CONTACT_VALIDATION_LIMITS.minimumMessage} characters.`
        )
    }

    if (
        message.length >
        CONTACT_VALIDATION_LIMITS.maximumMessage
    ) {
        addValidationIssue(
            issues,
            'message',
            `Your message must not exceed ${CONTACT_VALIDATION_LIMITS.maximumMessage} characters.`
        )
    }

    return message
}


/* =========================================================
   17. PRIVACY CONSENT
   ========================================================= */

function normalizePrivacyConsent(value, issues) {
    if (value !== true) {
        addValidationIssue(
            issues,
            'acceptedPrivacy',
            'You must accept the privacy policy before submitting your message.'
        )

        return false
    }

    return true
}


/* =========================================================
   18. PRIVACY POLICY VERSION
   ========================================================= */

function normalizePrivacyPolicyVersion(
    value,
    issues
) {
    return normalizeSingleLineField(
        value,
        {
            field: 'privacyPolicyVersion',
            label: 'Privacy policy version',

            maximum:
                CONTACT_VALIDATION_LIMITS.privacyPolicyVersion,
        },
        issues
    )
}


/* =========================================================
   19. HONEYPOT
   ========================================================= */

function normalizeWebsite(value, issues) {
    if (value === undefined) {
        return ''
    }

    if (value !== '') {
        addValidationIssue(
            issues,
            'website',
            'The contact submission is invalid.'
        )
    }

    return ''
}


/* =========================================================
   20. BACKEND CONFIGURATION GUARD
   ========================================================= */

export function assertContactConfiguration(
    configuration
) {
    if (!isPlainObject(configuration)) {
        throw createContactError(
            'Contact configuration is unavailable. Please refresh the page.',
            CONTACT_ERROR_CODES.SUBMISSION_DISABLED
        )
    }

    if (
        configuration.isMock === true ||
        configuration.isPreview === true ||
        configuration.settings?.previewOnly === true
    ) {
        throw createContactError(
            'Messages cannot be submitted using preview configuration.',
            CONTACT_ERROR_CODES.PREVIEW_ONLY
        )
    }

    if (
        configuration.submissionEnabled !== true ||
        configuration.settings?.submissionEnabled === false
    ) {
        throw createContactError(
            'Online contact submissions are currently unavailable.',
            CONTACT_ERROR_CODES.SUBMISSION_DISABLED,
            { status: 503 }
        )
    }

    if (
        configuration.privacyPolicyAvailable !== true
    ) {
        throw createContactError(
            'The current privacy policy is unavailable.',
            CONTACT_ERROR_CODES.PRIVACY_POLICY_UNAVAILABLE
        )
    }

    const version =
        configuration.privacyPolicyVersion

    if (
        typeof version !== 'string' ||
        !version.trim() ||
        version.trim() !== version ||
        version.length >
            CONTACT_VALIDATION_LIMITS.privacyPolicyVersion ||
        SINGLE_LINE_CONTROL_PATTERN.test(version)
    ) {
        throw createContactError(
            'A valid privacy policy version could not be established.',
            CONTACT_ERROR_CODES.PRIVACY_POLICY_UNAVAILABLE
        )
    }

    return configuration
}


/* =========================================================
   21. CONFIGURED FIELD REQUIREMENTS
   ========================================================= */

function validateConfiguredFields(
    payload,
    configuration,
    issues
) {
    const fields =
        configuration?.fields

    if (!isPlainObject(fields)) {
        return
    }

    const supportedFields = [
        'firstName',
        'lastName',
        'email',
        'phone',
        'subject',
        'message',
    ]

    for (const field of supportedFields) {
        const definition =
            fields[field]

        if (!isPlainObject(definition)) {
            continue
        }

        const value =
            payload[field]

        if (
            definition.enabled === false &&
            value
        ) {
            addValidationIssue(
                issues,
                field,
                'This field is currently unavailable.'
            )

            continue
        }

        if (
            definition.required === true &&
            !value
        ) {
            addValidationIssue(
                issues,
                field,
                'This field is required.'
            )
        }

        const maximum =
            definition.maxLength

        if (
            Number.isInteger(maximum) &&
            maximum > 0 &&
            typeof value === 'string' &&
            value.length > maximum
        ) {
            addValidationIssue(
                issues,
                field,
                `This field must not exceed ${maximum} characters.`
            )
        }

        const minimum =
            definition.minLength

        if (
            Number.isInteger(minimum) &&
            minimum > 0 &&
            typeof value === 'string' &&
            value.length > 0 &&
            value.length < minimum
        ) {
            addValidationIssue(
                issues,
                field,
                `This field must contain at least ${minimum} characters.`
            )
        }
    }
}


/* =========================================================
   22. CONFIGURED CATEGORY VALIDATION
   ========================================================= */

function validateConfiguredCategory(
    category,
    configuration,
    issues
) {
    if (!configuration) {
        return
    }

    if (!Array.isArray(configuration.categories)) {
        addValidationIssue(
            issues,
            'category',
            'Contact categories are unavailable. Please refresh the page.'
        )

        return
    }

    const matchingCategory =
        configuration.categories.find(
            (item) =>
                isPlainObject(item) &&
                item.value === category &&
                item.enabled !== false &&
                item.isActive !== false
        )

    if (!matchingCategory) {
        addValidationIssue(
            issues,
            'category',
            'Select an available contact category.'
        )
    }
}


/* =========================================================
   23. PRIVACY VERSION CONSISTENCY
   ========================================================= */

function validatePrivacyPolicyConsistency(
    payload,
    configuration,
    issues
) {
    if (!configuration) {
        return
    }

    if (
        configuration.privacyPolicyAvailable !== true
    ) {
        addValidationIssue(
            issues,
            'privacyPolicyVersion',
            'The current privacy policy is unavailable.'
        )

        return
    }

    const currentVersion =
        configuration.privacyPolicyVersion

    if (
        typeof currentVersion !== 'string' ||
        payload.privacyPolicyVersion !== currentVersion
    ) {
        addValidationIssue(
            issues,
            'privacyPolicyVersion',
            'The privacy policy has changed. Please review and accept the current policy.'
        )
    }
}


/* =========================================================
   24. COMPLETE SUBMISSION VALIDATION
   ========================================================= */

export function validateContactSubmission(
    input,
    configuration = null
) {
    const issues =
        Object.create(null)

    if (!isPlainObject(input)) {
        addValidationIssue(
            issues,
            'form',
            'The contact form is invalid.'
        )

        return {
            valid: false,
            errors: { ...issues },
            data: null,
        }
    }

    const payload = {
        firstName:
            normalizeFirstName(input.firstName, issues),

        lastName:
            normalizeLastName(input.lastName, issues),

        email:
            normalizeEmail(input.email, issues),

        phone:
            normalizePhone(input.phone, issues),

        category:
            normalizeCategory(input.category, issues),

        subject:
            normalizeSubject(input.subject, issues),

        message:
            normalizeMessage(input.message, issues),

        acceptedPrivacy:
            normalizePrivacyConsent(
                input.acceptedPrivacy,
                issues
            ),

        privacyPolicyVersion:
            normalizePrivacyPolicyVersion(
                input.privacyPolicyVersion,
                issues
            ),

        website:
            normalizeWebsite(input.website, issues),
    }

    validateConfiguredFields(
        payload,
        configuration,
        issues
    )

    validateConfiguredCategory(
        payload.category,
        configuration,
        issues
    )

    validatePrivacyPolicyConsistency(
        payload,
        configuration,
        issues
    )

    const valid =
        Object.keys(issues).length === 0

    return {
        valid,

        errors: {
            ...issues,
        },

        data:
            valid
                ? Object.freeze(payload)
                : null,
    }
}


/* =========================================================
   25. STRICT REQUEST PAYLOAD
   ========================================================= */

export function createContactSubmissionPayload(
    input,
    configuration = null
) {
    const validation =
        validateContactSubmission(
            input,
            configuration
        )

    if (!validation.valid) {
        throw createValidationError(
            validation.errors
        )
    }

    const data =
        validation.data

    const payload = {
        firstName: data.firstName,

        lastName: data.lastName,

        email: data.email,

        category: data.category,

        subject: data.subject,

        message: data.message,

        acceptedPrivacy: data.acceptedPrivacy,

        privacyPolicyVersion:
            data.privacyPolicyVersion,

        website: data.website,
    }

    if (data.phone) {
        payload.phone =
            data.phone
    }

    return Object.freeze(payload)
}


/* =========================================================
   26. ACKNOWLEDGEMENT NORMALIZATION
   ========================================================= */

export function normalizeContactSubmissionResponse(
    response
) {
    if (
        !isPlainObject(response) ||
        response.accepted !== true ||
        response.isMock !== false ||
        response.isPreview !== false
    ) {
        throw createContactError(
            'The server did not return a valid contact acknowledgement. Your submission status could not be confirmed.',
            CONTACT_ERROR_CODES.INVALID_RESPONSE
        )
    }

    return Object.freeze({
        accepted: true,

        message:
            'Your enquiry has been received.',

        isMock: false,

        isPreview: false,
    })
}


/* =========================================================
   27. ERROR NORMALIZATION
   ========================================================= */

export function normalizeContactSubmissionError(
    error
) {
    if (isRequestCancelled(error)) {
        return error
    }

    if (isCsrfSecurityError(error)) {
        return normalizeCsrfError(error)
    }

    if (error instanceof ApiError) {
        return error
    }

    return createContactError(
        'Your submission could not be confirmed. Please check your connection before trying again.',
        CONTACT_ERROR_CODES.SUBMISSION_FAILED
    )
}


/* =========================================================
   28. SUBMIT CONTACT MESSAGE

   Backend remains authoritative.

   No automatic retries.
   No local persistence.
   No fabricated acknowledgements.
   ========================================================= */

export async function submitContactMessage(
    input,
    options = {}
) {
    assertContactSubmissionAvailable()

    if (!isPlainObject(options)) {
        throw createContactError(
            'Invalid contact submission options.',
            CONTACT_ERROR_CODES.VALIDATION_FAILED
        )
    }

    const {
        configuration,
        signal,
    } = options

    const verifiedConfiguration =
        assertContactConfiguration(
            configuration
        )

    const payload =
        createContactSubmissionPayload(
            input,
            verifiedConfiguration
        )

    if (
        payload.privacyPolicyVersion !==
        verifiedConfiguration.privacyPolicyVersion
    ) {
        throw createContactError(
            'Please review and accept the current privacy policy.',
            CONTACT_ERROR_CODES.PRIVACY_POLICY_CHANGED
        )
    }

    function assertRequestNotAborted() {
        if (signal?.aborted === true) {
            const error = new Error(
                'The contact request was cancelled.'
            )

            error.name = 'AbortError'

            throw error
        }
    }

    try {
        assertRequestNotAborted()

        /*
         * Acquire the current session-bound security
         * headers only after local validation succeeds.
         *
         * Caller-supplied security tokens are not used.
         */

        const headers =
            await getCsrfHeaders({
                signal,
            })

        assertRequestNotAborted()

        /*
         * Recheck local availability and configuration
         * before sending the protected request.
         */

        assertContactSubmissionAvailable()

        const currentConfiguration =
            assertContactConfiguration(
                configuration
            )

        if (
            payload.privacyPolicyVersion !==
            currentConfiguration.privacyPolicyVersion
        ) {
            throw createContactError(
                'Please review and accept the current privacy policy.',
                CONTACT_ERROR_CODES.PRIVACY_POLICY_CHANGED
            )
        }

        const response =
            await apiPost(
                CONTACT_ENDPOINTS.submitMessage,
                payload,
                {
                    signal,

                    withCredentials: true,

                    headers,
                }
            )

        return normalizeContactSubmissionResponse(
            response
        )
    } catch (error) {
        throw normalizeContactSubmissionError(
            error
        )
    }
}


/* =========================================================
   29. SERVICE INTEGRATION STATUS
   ========================================================= */

export function getContactServiceIntegrationStatus() {
    const availability =
        getContactSubmissionAvailability()

    return Object.freeze({
        service: 'contact',

        endpoint:
            CONTACT_ENDPOINTS.submitMessage,

        method: 'POST',

        expectedHttpStatus: 202,

        supportEnabled:
            availability.supportEnabled,

        contactEnabled:
            availability.contactEnabled,

        submissionEnabled:
            availability.submissionEnabled,

        isMock:
            availability.isMock,

        supportsValidation: true,

        supportsPrivacyConsent: true,

        supportsPrivacyPolicyVersion: true,

        supportsCancellation: true,

        supportsCsrfToken: true,

        requiresCsrfToken: true,

        automaticCsrfAcquisition: true,

        acceptsCallerCsrfToken: false,

        csrfServiceAvailable:
            getCsrfServiceAvailability().available,

        csrfTokenCaching: false,

        csrfAutomaticRetries: false,

        requiresBackendConfiguration: true,

        supportsAutomaticRetries: false,

        supportsLocalPersistence: false,

        supportsAttachments: false,

        supportsTickets: false,

        supportsLiveChat: false,
    })
}


/* =========================================================
   30. PUBLIC SERVICE INTERFACE
   ========================================================= */

export const contactService = Object.freeze({
    getContactSubmissionAvailability,

    assertContactSubmissionAvailable,

    assertContactConfiguration,

    validateContactSubmission,

    createContactSubmissionPayload,

    normalizeContactSubmissionResponse,

    normalizeContactSubmissionError,

    submitContactMessage,

    getContactServiceIntegrationStatus,
})


export default contactService
