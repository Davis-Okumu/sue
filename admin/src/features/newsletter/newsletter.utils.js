import {
    NEWSLETTER_API_LIMITS,
    NEWSLETTER_STATUSES,
} from './newsletter.api.js'

/* =========================================================
   SUE ADMIN - NEWSLETTER UTILITIES
========================================================= */

/* =========================================================
   1. STATUS DEFINITIONS

   These definitions must be initialized before the
   exported status options are constructed.
========================================================= */

const STATUS_LABELS = Object.freeze({
    pending: 'Pending confirmation',
    subscribed: 'Subscribed',
    unsubscribed: 'Unsubscribed',
})

const STATUS_TONES = Object.freeze({
    pending: 'warning',
    subscribed: 'success',
    unsubscribed: 'neutral',
})

const DELIVERY_LABELS = Object.freeze({
    pending: 'Pending',
    queued: 'Queued',
    processing: 'Processing',
    sending: 'Sending',
    accepted: 'Accepted by provider',
    sent: 'Sent',
    delivered: 'Reported as delivered',
    failed: 'Failed',
    retrying: 'Retrying',
    cancelled: 'Cancelled',
    skipped: 'Skipped',
})

export function getNewsletterStatusLabel(status) {
    return Object.hasOwn(STATUS_LABELS, status)
        ? STATUS_LABELS[status]
        : 'Unknown status'
}

export function getNewsletterStatusTone(status) {
    return Object.hasOwn(STATUS_TONES, status)
        ? STATUS_TONES[status]
        : 'neutral'
}

export function isNewsletterStatus(status) {
    return NEWSLETTER_STATUSES.includes(status)
}

/* =========================================================
   2. PUBLIC CONFIGURATION
========================================================= */

export const NEWSLETTER_TABS = Object.freeze([
    Object.freeze({
        id: 'overview',
        label: 'Overview',
    }),
    Object.freeze({
        id: 'subscribers',
        label: 'Subscribers',
    }),
    Object.freeze({
        id: 'export',
        label: 'Export',
    }),
])

export const NEWSLETTER_PAGE_SIZES = Object.freeze([
    10,
    25,
    50,
    100,
])

export const NEWSLETTER_EXPORT_SIZES = Object.freeze([
    100,
    500,
    1000,
    2500,
    5000,
])

export const NEWSLETTER_STATUS_OPTIONS = Object.freeze([
    Object.freeze({
        value: '',
        label: 'All statuses',
    }),

    ...NEWSLETTER_STATUSES.map((status) =>
        Object.freeze({
            value: status,
            label: getNewsletterStatusLabel(status),
        }),
    ),
])

const countFormatter = new Intl.NumberFormat('en-KE')

const percentageFormatter = new Intl.NumberFormat(
    'en-KE',
    {
        style: 'percent',
        maximumFractionDigits: 1,
    },
)

const dateFormatter = new Intl.DateTimeFormat(
    'en-KE',
    {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Nairobi',
    },
)

/* =========================================================
   3. FILTER AND PAGINATION DEFAULTS
========================================================= */

export function createNewsletterFilters() {
    return {
        page: 1,
        pageSize: NEWSLETTER_API_LIMITS.defaultPageSize,
        status: '',
        search: '',
    }
}

export function createNewsletterExportOptions() {
    return {
        limit: NEWSLETTER_API_LIMITS.defaultExportLimit,
        afterId: '',
    }
}

export function createNewsletterPagination(
    page = 1,
    limit = NEWSLETTER_API_LIMITS.defaultPageSize,
) {
    return {
        page,
        limit,
        total: 0,
        totalPages: 0,
        hasPrevious: false,
        hasNext: false,
    }
}

/* =========================================================
   4. SUBSCRIPTION ELIGIBILITY
========================================================= */

export function getNewsletterUnsubscribeEligibility(
    subscriber,
) {
    if (!subscriber || !subscriber.id) {
        return {
            allowed: false,
            reason: 'Subscriber information is unavailable.',
        }
    }

    if (subscriber.status === 'unsubscribed') {
        return {
            allowed: false,
            reason: 'This subscriber is already unsubscribed.',
        }
    }

    if (!isNewsletterStatus(subscriber.status)) {
        return {
            allowed: false,
            reason: 'The subscription status is unknown.',
        }
    }

    return {
        allowed: true,
        reason: '',
    }
}

/* =========================================================
   5. FORMATTING
========================================================= */

export function formatNewsletterCount(value) {
    if (
        typeof value === 'number' &&
        Number.isSafeInteger(value) &&
        value >= 0
    ) {
        return countFormatter.format(value)
    }

    if (
        typeof value === 'string' &&
        /^\d+$/u.test(value)
    ) {
        return countFormatter.format(BigInt(value))
    }

    return 'Unavailable'
}

export function formatNewsletterPercentage(value) {
    if (
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        value < 0 ||
        value > 1
    ) {
        return 'Unavailable'
    }

    return percentageFormatter.format(value)
}

export function formatNewsletterDate(value) {
    if (
        typeof value !== 'string' ||
        !value.trim()
    ) {
        return 'Not recorded'
    }

    let normalized = value.trim()

    // Interpret timezone-less database timestamps as UTC.
    if (
        /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/u
            .test(normalized)
    ) {
        normalized = normalized.replace(' ', 'T') + 'Z'
    }

    const date = new Date(normalized)

    if (Number.isNaN(date.getTime())) {
        return 'Invalid date'
    }

    return dateFormatter.format(date)
}

export function getNewsletterSubscriberName(subscriber) {
    const name = subscriber?.name

    if (
        typeof name === 'string' &&
        name.trim()
    ) {
        return name.trim()
    }

    return 'Unnamed subscriber'
}

export function truncateNewsletterText(
    value,
    maximumLength = 100,
) {
    if (typeof value !== 'string') {
        return ''
    }

    if (
        !Number.isSafeInteger(maximumLength) ||
        maximumLength < 1
    ) {
        return ''
    }

    const characters = Array.from(value)

    if (characters.length <= maximumLength) {
        return value
    }

    return characters
        .slice(0, maximumLength - 1)
        .join('') + '…'
}

/* =========================================================
   6. CONSENT AND MARKETING ELIGIBILITY

   Backend flags remain authoritative.
========================================================= */

export function getNewsletterConsentState(
    subscriber,
    currentConsentVersion = null,
) {
    if (!subscriber) {
        return {
            recorded: false,
            label: 'Unavailable',
            tone: 'neutral',
            versionMatches: null,
        }
    }

    const recorded = subscriber.consentRecorded === true

    let versionMatches = null

    if (
        recorded &&
        typeof currentConsentVersion === 'string' &&
        currentConsentVersion &&
        typeof subscriber.consentVersion === 'string' &&
        subscriber.consentVersion
    ) {
        versionMatches =
            subscriber.consentVersion === currentConsentVersion
    }

    if (!recorded) {
        return {
            recorded: false,
            label: 'Consent not recorded',
            tone: 'warning',
            versionMatches,
        }
    }

    if (versionMatches === false) {
        return {
            recorded: true,
            label: 'Different consent version',
            tone: 'warning',
            versionMatches,
        }
    }

    return {
        recorded: true,
        label: 'Consent recorded',
        tone: 'success',
        versionMatches,
    }
}

export function getNewsletterMarketingState(subscriber) {
    if (subscriber?.eligibleForMarketing === true) {
        return {
            eligible: true,
            label: 'Eligible for marketing',
            tone: 'success',
        }
    }

    if (subscriber?.eligibleForMarketing === false) {
        return {
            eligible: false,
            label: 'Not eligible for marketing',
            tone: 'neutral',
        }
    }

    return {
        eligible: null,
        label: 'Eligibility unavailable',
        tone: 'warning',
    }
}

/* =========================================================
   7. DELIVERY PRESENTATION
========================================================= */

export function getNewsletterDeliveryState(delivery) {
    if (!delivery) {
        return {
            label: 'Delivery information unavailable',
            tone: 'neutral',
            inboxVerified: false,
        }
    }

    if (
        delivery.deliveryRecordAvailable !== true ||
        !delivery.welcomeDelivery
    ) {
        return {
            label: 'No welcome email delivery record',
            tone: 'neutral',
            inboxVerified: false,
        }
    }

    const status = String(
        delivery.welcomeDelivery.status ?? '',
    ).toLowerCase()

    let tone = 'neutral'

    if (
        ['pending', 'queued', 'processing', 'sending', 'retrying']
            .includes(status)
    ) {
        tone = 'warning'
    }

    if (status === 'failed') {
        tone = 'danger'
    }

    if (
        ['accepted', 'sent', 'delivered']
            .includes(status)
    ) {
        tone = 'info'
    }

    return {
        label: Object.hasOwn(DELIVERY_LABELS, status)
            ? DELIVERY_LABELS[status]
            : `Recorded status: ${status || 'unknown'}`,

        tone,

        inboxVerified: false,
    }
}

/* =========================================================
   8. OVERVIEW STATISTICS
========================================================= */

function safeCount(value) {
    return (
        Number.isSafeInteger(value) &&
        value >= 0
    )
        ? value
        : null
}

function ratio(numerator, denominator) {
    if (
        numerator === null ||
        denominator === null ||
        denominator === 0 ||
        numerator > denominator
    ) {
        return null
    }

    return numerator / denominator
}

export function getNewsletterOverviewMetrics(overview) {
    const total = safeCount(overview?.total)
    const pending = safeCount(overview?.pending)
    const subscribed = safeCount(overview?.subscribed)
    const unsubscribed = safeCount(overview?.unsubscribed)

    const eligibleSubscribers = safeCount(
        overview?.eligibleSubscribers,
    )

    const expiredConfirmations = safeCount(
        overview?.expiredConfirmations,
    )

    return {
        total,
        pending,
        subscribed,
        unsubscribed,
        eligibleSubscribers,
        expiredConfirmations,

        subscribedRate: ratio(subscribed, total),

        pendingRate: ratio(pending, total),

        unsubscribedShare: ratio(unsubscribed, total),

        eligibleShare: ratio(eligibleSubscribers, total),

        expiredConfirmationShare: ratio(
            expiredConfirmations,
            pending,
        ),
    }
}

/* =========================================================
   9. ERROR HANDLING
========================================================= */

export function isNewsletterAbortError(error) {
    return (
        error?.name === 'AbortError' ||
        error?.code === 'REQUEST_ABORTED' ||
        error?.code === 'ABORT_ERR'
    )
}

export function getNewsletterErrorMessage(
    error,
    fallback = 'The newsletter operation could not be completed.',
) {
    const status = error?.status ?? error?.statusCode

    if (isNewsletterAbortError(error)) {
        return 'The newsletter operation was cancelled.'
    }

    if (status === 401) {
        return 'Your session has expired. Please sign in again.'
    }

    if (status === 403) {
        return 'You do not have permission to perform this operation.'
    }

    if (status === 404) {
        return 'The requested newsletter record was not found.'
    }

    if (status === 429) {
        return 'Too many requests. Please try again shortly.'
    }

    if (error?.code === 'INVALID_NEWSLETTER_RESPONSE') {
        return 'The server returned an unexpected newsletter response.'
    }

    if (
        typeof error?.message === 'string' &&
        error.message.trim()
    ) {
        return truncateNewsletterText(error.message, 500)
    }

    return fallback
}

/* =========================================================
   10. CSV DOWNLOAD

   Export data is retained temporarily in component memory.
========================================================= */

export function downloadNewsletterCsv(result) {
    if (
        !result ||
        !(result.blob instanceof Blob) ||
        result.blob.size === 0
    ) {
        throw new Error(
            'No valid newsletter export is available.',
        )
    }

    const filename = (
        typeof result.filename === 'string' &&
        /^[a-zA-Z0-9._-]+\.csv$/u.test(result.filename)
    )
        ? result.filename
        : 'sue-newsletter.csv'

    const url = URL.createObjectURL(result.blob)

    const anchor = document.createElement('a')

    try {
        anchor.href = url
        anchor.download = filename
        anchor.style.display = 'none'

        document.body.appendChild(anchor)

        anchor.click()
    } finally {
        anchor.remove()

        window.setTimeout(() => {
            URL.revokeObjectURL(url)
        }, 1000)
    }

    return filename
}

export function getNewsletterExportContinuation(result) {
    if (result?.metadataAvailable !== true) {
        return {
            known: false,
            hasMore: null,
            nextCursor: null,
            complete: false,
        }
    }

    if (result.hasMore === false) {
        return {
            known: true,
            hasMore: false,
            nextCursor: null,
            complete: true,
        }
    }

    if (
        result.hasMore === true &&
        typeof result.nextCursor === 'string' &&
        /^[1-9]\d{0,19}$/u.test(result.nextCursor)
    ) {
        return {
            known: true,
            hasMore: true,
            nextCursor: result.nextCursor,
            complete: false,
        }
    }

    return {
        known: false,
        hasMore: null,
        nextCursor: null,
        complete: false,
    }
}
