
/* =========================================================
   SUE — Books, Wellness & Growth
   Newsletter Subscription Service
   File: src/services/newsletter.service.js
   ========================================================= */

import {
    apiPost,
    ApiError,
    USE_MOCK_DATA,
} from './api.js'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const NEWSLETTER_ENDPOINTS = {
    subscribe: '/newsletter/subscribe',
}

const ALLOWED_SOURCES = [
    'homepage',
    'footer',
    'blog',
    'checkout',
    'newsletter_page',
]

/* =========================================================
   TEMPORARY MOCK SUBSCRIPTIONS

   Development only.
   No personal information is persisted to browser storage.
   No actual confirmation emails are sent.
   ========================================================= */

const mockSubscriptions = new Set()

/* =========================================================
   EMAIL NORMALIZATION
   ========================================================= */

export function normalizeNewsletterEmail(value) {
    return String(value || '')
        .trim()
        .toLowerCase()
}

/* =========================================================
   EMAIL VALIDATION
   ========================================================= */

export function isValidNewsletterEmail(value) {
    const email = normalizeNewsletterEmail(value)

    if (
        !email ||
        email.length > 254
    ) {
        return false
    }

    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

/* =========================================================
   SOURCE NORMALIZATION
   ========================================================= */

function normalizeSource(value) {
    const source = String(value || 'homepage')
        .trim()
        .toLowerCase()

    return ALLOWED_SOURCES.includes(source)
        ? source
        : 'homepage'
}

/* =========================================================
   REQUEST CANCELLATION
   ========================================================= */

function checkAborted(signal) {
    if (signal?.aborted) {
        throw new DOMException(
            'The request was cancelled.',
            'AbortError'
        )
    }
}

/* =========================================================
   VALIDATE SUBSCRIPTION
   ========================================================= */

function validateSubscription(payload) {
    const email = normalizeNewsletterEmail(
        payload?.email
    )

    if (!isValidNewsletterEmail(email)) {
        throw new ApiError(
            'Please enter a valid email address.',
            {
                status: 400,
                code: 'INVALID_EMAIL',
            }
        )
    }

    if (payload?.consent !== true) {
        throw new ApiError(
            'Please agree to receive newsletter emails.',
            {
                status: 400,
                code: 'CONSENT_REQUIRED',
            }
        )
    }

    return {
        email,

        consent: true,

        source: normalizeSource(
            payload.source
        ),
    }
}

/* =========================================================
   MOCK SUBSCRIPTION
   ========================================================= */

function subscribeWithMockData(payload) {
    if (mockSubscriptions.has(payload.email)) {
        return {
            status: 'already_subscribed',

            email: payload.email,

            confirmationRequired: false,

            mock: true,
        }
    }

    mockSubscriptions.add(payload.email)

    return {
        status: 'pending_confirmation',

        email: payload.email,

        confirmationRequired: true,

        mock: true,
    }
}

/* =========================================================
   NORMALIZE SUBSCRIPTION RESPONSE
   ========================================================= */

function normalizeSubscriptionResponse(
    payload,
    email
) {
    const subscription =
        payload?.subscription ?? payload

    if (
        !subscription ||
        typeof subscription !== 'object' ||
        Array.isArray(subscription)
    ) {
        throw new ApiError(
            'The server returned an invalid subscription response.',
            {
                code: 'INVALID_API_RESPONSE',
            }
        )
    }

    const allowedStatuses = [
        'subscribed',
        'pending_confirmation',
        'already_subscribed',
    ]

    if (!allowedStatuses.includes(subscription.status)) {
        throw new ApiError(
            'The subscription could not be confirmed.',
            {
                code: 'INVALID_SUBSCRIPTION_STATUS',
            }
        )
    }

    return {
        status: subscription.status,

        email: subscription.email || email,

        confirmationRequired:
            subscription.status === 'pending_confirmation',

        mock: false,
    }
}

/* =========================================================
   SUBSCRIBE TO NEWSLETTER
   ========================================================= */

export async function subscribeToNewsletter(
    payload,
    options = {}
) {
    const subscription = validateSubscription(
        payload
    )

    checkAborted(options.signal)

    if (USE_MOCK_DATA) {
        return subscribeWithMockData(
            subscription
        )
    }

    try {
        const response = await apiPost(
            NEWSLETTER_ENDPOINTS.subscribe,
            subscription,
            {
                signal: options.signal,
            }
        )

        return normalizeSubscriptionResponse(
            response,
            subscription.email
        )
    } catch (error) {
        if (
            error?.status === 409 &&
            [
                'ALREADY_SUBSCRIBED',
                'NEWSLETTER_ALREADY_SUBSCRIBED',
            ].includes(error.code)
        ) {
            return {
                status: 'already_subscribed',

                email: subscription.email,

                confirmationRequired: false,

                mock: false,
            }
        }

        throw error
    }
}

/* =========================================================
   DEFAULT SERVICE EXPORT
   ========================================================= */

const newsletterService = {
    subscribeToNewsletter,
    normalizeNewsletterEmail,
    isValidNewsletterEmail,
}

export default newsletterService
