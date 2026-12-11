import { api } from '../../services/api.js'

/* =========================================================
   SUE ADMIN - NEWSLETTER API CLIENT
========================================================= */

const BASE_PATH = '/newsletter'

const MAX_IDENTIFIER = 18446744073709551615n

export const NEWSLETTER_STATUSES = Object.freeze([
    'pending',
    'subscribed',
    'unsubscribed',
])

export const NEWSLETTER_API_LIMITS = Object.freeze({
    maximumPage: 10000,
    maximumPageSize: 100,
    defaultPageSize: 25,
    maximumSearchLength: 100,
    maximumExportLimit: 5000,
    defaultExportLimit: 1000,
})

export class NewsletterContractError extends Error {
    constructor(message, code = 'INVALID_NEWSLETTER_RESPONSE') {
        super(message)

        this.name = 'NewsletterContractError'
        this.code = code
    }
}

function invalidResponse(message) {
    return new NewsletterContractError(message)
}

function invalidRequest(message) {
    return new NewsletterContractError(
        message,
        'INVALID_NEWSLETTER_REQUEST',
    )
}

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function assertObject(value, label) {
    if (!isObject(value)) {
        throw invalidResponse(
            `Invalid ${label} response.`,
        )
    }

    return value
}

function assertOptions(value, allowedKeys) {
    if (!isObject(value)) {
        throw invalidRequest(
            'Newsletter options must be an object.',
        )
    }

    for (const key of Object.keys(value)) {
        if (!allowedKeys.includes(key)) {
            throw invalidRequest(
                `Unsupported newsletter option: ${key}.`,
            )
        }
    }

    return value
}

/* =========================================================
   1. SUBSCRIBER IDENTIFIERS
========================================================= */

export function assertNewsletterId(value) {
    if (
        typeof value !== 'string' &&
        typeof value !== 'number' &&
        typeof value !== 'bigint'
    ) {
        throw invalidRequest(
            'Invalid newsletter subscriber identifier.',
        )
    }

    if (
        typeof value === 'number' &&
        !Number.isSafeInteger(value)
    ) {
        throw invalidRequest(
            'Unsafe newsletter subscriber identifier.',
        )
    }

    const id = String(value)

    if (
        !/^[1-9]\d{0,19}$/u.test(id) ||
        BigInt(id) > MAX_IDENTIFIER
    ) {
        throw invalidRequest(
            'Invalid newsletter subscriber identifier.',
        )
    }

    return id
}

function assertResponseId(value) {
    if (typeof value !== 'string') {
        throw invalidResponse(
            'Subscriber identifiers must be strings.',
        )
    }

    try {
        return assertNewsletterId(value)
    } catch {
        throw invalidResponse(
            'Invalid subscriber identifier in response.',
        )
    }
}

function assertMatchingId(actual, expected) {
    const id = assertResponseId(actual)

    if (id !== expected) {
        throw invalidResponse(
            'The returned subscriber identifier does not match the request.',
        )
    }

    return id
}

/* =========================================================
   2. QUERY NORMALIZATION
========================================================= */

function normalizeInteger(
    value,
    minimum,
    maximum,
    fallback,
    label,
) {
    if (
        value === undefined ||
        value === null ||
        value === ''
    ) {
        return fallback
    }

    if (
        typeof value !== 'number' &&
        (
            typeof value !== 'string' ||
            !/^\d+$/u.test(value)
        )
    ) {
        throw invalidRequest(
            `Invalid ${label}.`,
        )
    }

    const number = Number(value)

    if (
        !Number.isSafeInteger(number) ||
        number < minimum ||
        number > maximum
    ) {
        throw invalidRequest(
            `${label} must be between ${minimum} and ${maximum}.`,
        )
    }

    return number
}

export function normalizeNewsletterListQuery(
    filters = {},
) {
    assertOptions(filters, [
        'page',
        'pageSize',
        'status',
        'search',
    ])

    const query = {
        page: normalizeInteger(
            filters.page,
            1,
            NEWSLETTER_API_LIMITS.maximumPage,
            1,
            'Page',
        ),

        pageSize: normalizeInteger(
            filters.pageSize,
            1,
            NEWSLETTER_API_LIMITS.maximumPageSize,
            NEWSLETTER_API_LIMITS.defaultPageSize,
            'Page size',
        ),
    }

    if (
        filters.status !== undefined &&
        filters.status !== null &&
        filters.status !== ''
    ) {
        if (!NEWSLETTER_STATUSES.includes(filters.status)) {
            throw invalidRequest(
                'Invalid newsletter subscription status.',
            )
        }

        query.status = filters.status
    }

    if (
        filters.search !== undefined &&
        filters.search !== null
    ) {
        if (typeof filters.search !== 'string') {
            throw invalidRequest(
                'Search must be text.',
            )
        }

        const search = filters.search.trim()

        if (
            search.length >
                NEWSLETTER_API_LIMITS.maximumSearchLength ||
            /[\u0000-\u001f\u007f]/u.test(search)
        ) {
            throw invalidRequest(
                'Invalid newsletter search value.',
            )
        }

        if (search) {
            query.search = search
        }
    }

    return query
}

export function normalizeNewsletterExportQuery(
    options = {},
) {
    assertOptions(options, [
        'limit',
        'afterId',
    ])

    const query = {
        limit: normalizeInteger(
            options.limit,
            1,
            NEWSLETTER_API_LIMITS.maximumExportLimit,
            NEWSLETTER_API_LIMITS.defaultExportLimit,
            'Export limit',
        ),
    }

    if (
        options.afterId !== undefined &&
        options.afterId !== null &&
        options.afterId !== ''
    ) {
        query.afterId = assertNewsletterId(
            options.afterId,
        )
    }

    return query
}

/* =========================================================
   3. RESPONSE VALIDATION
========================================================= */

function assertCount(value, label) {
    if (
        !Number.isSafeInteger(value) ||
        value < 0
    ) {
        throw invalidResponse(
            `Invalid ${label}.`,
        )
    }

    return value
}

function assertBoolean(value, label) {
    if (typeof value !== 'boolean') {
        throw invalidResponse(
            `Invalid ${label}.`,
        )
    }

    return value
}

function assertStatus(value) {
    if (!NEWSLETTER_STATUSES.includes(value)) {
        throw invalidResponse(
            'Invalid subscription status in response.',
        )
    }

    return value
}

function assertText(
    value,
    label,
    maximumLength,
    nullable = false,
) {
    if (nullable && value === null) {
        return null
    }

    if (
        typeof value !== 'string' ||
        value.length > maximumLength ||
        (!nullable && !value.trim())
    ) {
        throw invalidResponse(
            `Invalid ${label}.`,
        )
    }

    return value
}

function assertDate(value, label) {
    if (value === null) {
        return null
    }

    if (
        typeof value !== 'string' ||
        !value.trim() ||
        Number.isNaN(Date.parse(value))
    ) {
        throw invalidResponse(
            `Invalid ${label}.`,
        )
    }

    return value
}

/* =========================================================
   4. OVERVIEW RESPONSE
========================================================= */

export function validateNewsletterOverview(value) {
    const data = assertObject(value, 'newsletter overview')

    return {
        total: assertCount(
            data.total,
            'total subscribers',
        ),

        pending: assertCount(
            data.pending,
            'pending subscribers',
        ),

        subscribed: assertCount(
            data.subscribed,
            'subscribed count',
        ),

        unsubscribed: assertCount(
            data.unsubscribed,
            'unsubscribed count',
        ),

        expiredConfirmations: assertCount(
            data.expiredConfirmations,
            'expired confirmations',
        ),

        eligibleSubscribers: assertCount(
            data.eligibleSubscribers,
            'eligible subscribers',
        ),

        consentVersion: assertText(
            data.consentVersion,
            'consent version',
            50,
        ),
    }
}

/* =========================================================
   5. SUBSCRIBER RESPONSE
========================================================= */

export function validateNewsletterSubscriber(value) {
    const data = assertObject(
        value,
        'newsletter subscriber',
    )

    return {
        id: assertResponseId(data.id),

        email: assertText(
            data.email,
            'subscriber email',
            254,
        ),

        name: assertText(
            data.name,
            'subscriber name',
            255,
            true,
        ),

        status: assertStatus(data.status),

        subscribedAt: assertDate(
            data.subscribedAt,
            'subscription date',
        ),

        unsubscribedAt: assertDate(
            data.unsubscribedAt,
            'unsubscription date',
        ),

        createdAt: assertDate(
            data.createdAt,
            'creation date',
        ),

        updatedAt: assertDate(
            data.updatedAt,
            'update date',
        ),

        consentAcceptedAt: assertDate(
            data.consentAcceptedAt,
            'consent acceptance date',
        ),

        privacyPolicyVersion: assertText(
            data.privacyPolicyVersion,
            'privacy policy version',
            50,
            true,
        ),

        consentVersion: assertText(
            data.consentVersion,
            'consent version',
            50,
            true,
        ),

        consentRecorded: assertBoolean(
            data.consentRecorded,
            'consent recorded flag',
        ),

        eligibleForMarketing: assertBoolean(
            data.eligibleForMarketing,
            'marketing eligibility flag',
        ),
    }
}

/* =========================================================
   6. PAGINATION RESPONSE
========================================================= */

export function validateNewsletterPagination(value) {
    const data = assertObject(
        value,
        'newsletter pagination',
    )

    const page = assertCount(
        data.page,
        'current page',
    )

    const limit = assertCount(
        data.limit,
        'page size',
    )

    const total = assertCount(
        data.total,
        'total items',
    )

    const totalPages = assertCount(
        data.totalPages,
        'total pages',
    )

    const hasPrevious = assertBoolean(
        data.hasPrevious,
        'previous page flag',
    )

    const hasNext = assertBoolean(
        data.hasNext,
        'next page flag',
    )

    if (
        page < 1 ||
        page > NEWSLETTER_API_LIMITS.maximumPage ||
        limit < 1 ||
        limit > NEWSLETTER_API_LIMITS.maximumPageSize ||
        totalPages !== Math.ceil(total / limit) ||
        hasPrevious !== (page > 1) ||
        hasNext !== (page < totalPages)
    ) {
        throw invalidResponse(
            'Inconsistent newsletter pagination.',
        )
    }

    return {
        page,
        limit,
        total,
        totalPages,
        hasPrevious,
        hasNext,
    }
}

export function validateNewsletterSubscriberList(value) {
    const data = assertObject(
        value,
        'newsletter subscriber list',
    )

    if (!Array.isArray(data.items)) {
        throw invalidResponse(
            'Invalid newsletter subscriber collection.',
        )
    }

    const pagination = validateNewsletterPagination(
        data.pagination,
    )

    if (data.items.length > pagination.limit) {
        throw invalidResponse(
            'Subscriber collection exceeds the page size.',
        )
    }

    const items = data.items.map(
        validateNewsletterSubscriber,
    )

    const identifiers = new Set(
        items.map((item) => item.id),
    )

    if (identifiers.size !== items.length) {
        throw invalidResponse(
            'Duplicate subscriber identifiers returned.',
        )
    }

    return {
        items,
        pagination,
    }
}

/* =========================================================
   7. WELCOME EMAIL DELIVERY RESPONSE

   Provider acceptance does not prove inbox delivery.
========================================================= */

export function validateNewsletterDelivery(
    value,
    expectedId,
) {
    const data = assertObject(
        value,
        'newsletter delivery',
    )

    const subscriberId = assertMatchingId(
        data.subscriberId,
        expectedId,
    )

    const deliveryRecordAvailable = assertBoolean(
        data.deliveryRecordAvailable,
        'delivery record availability',
    )

    if (data.inboxDeliveryVerified !== false) {
        throw invalidResponse(
            'Unsupported inbox delivery verification state.',
        )
    }

    let welcomeDelivery = null

    if (data.welcomeDelivery !== null) {
        const delivery = assertObject(
            data.welcomeDelivery,
            'welcome delivery',
        )

        welcomeDelivery = {
            status: assertText(
                delivery.status,
                'welcome delivery status',
                100,
            ),

            attemptCount: assertCount(
                delivery.attemptCount,
                'delivery attempt count',
            ),

            lastAttemptAt: assertDate(
                delivery.lastAttemptAt,
                'last delivery attempt',
            ),

            acceptedAt: assertDate(
                delivery.acceptedAt,
                'provider acceptance date',
            ),
        }
    }

    if (
        deliveryRecordAvailable !==
        Boolean(welcomeDelivery)
    ) {
        throw invalidResponse(
            'Inconsistent welcome delivery response.',
        )
    }

    return {
        subscriberId,

        subscriptionStatus: assertStatus(
            data.subscriptionStatus,
        ),

        welcomeDelivery,

        deliveryRecordAvailable,

        inboxDeliveryVerified: false,
    }
}

/* =========================================================
   8. UNSUBSCRIPTION RESPONSE
========================================================= */

export function validateNewsletterUnsubscribe(
    value,
    expectedId,
) {
    const data = assertObject(
        value,
        'newsletter unsubscription',
    )

    if (
        data.accepted !== true ||
        data.status !== 'unsubscribed'
    ) {
        throw invalidResponse(
            'Invalid unsubscription result.',
        )
    }

    return {
        id: assertMatchingId(
            data.id,
            expectedId,
        ),

        accepted: true,

        changed: assertBoolean(
            data.changed,
            'unsubscription change flag',
        ),

        status: 'unsubscribed',
    }
}

/* =========================================================
   9. CSV EXPORT RESPONSE

   Export metadata is read from the shared download
   response when response headers are available.

   Missing metadata must never be interpreted as
   proof that every eligible subscriber was exported.
========================================================= */

function readHeader(headers, name) {
    if (!headers) {
        return null
    }

    if (typeof headers.get === 'function') {
        return headers.get(name)
    }

    const key = Object.keys(headers).find(
        (entry) =>
            entry.toLowerCase() === name.toLowerCase(),
    )

    return key ? headers[key] : null
}

export function validateNewsletterExport(
    value,
    query,
) {
    const result = value instanceof Blob
        ? { blob: value }
        : assertObject(value, 'newsletter export')

    if (!(result.blob instanceof Blob)) {
        throw invalidResponse(
            'Newsletter export did not return a file.',
        )
    }

    const blob = result.blob

    if (blob.size === 0) {
        throw invalidResponse(
            'Newsletter export returned an empty file.',
        )
    }

    const contentType = (
        blob.type ||
        readHeader(result.headers, 'Content-Type') ||
        ''
    ).toLowerCase()

    if (
        contentType &&
        !contentType.startsWith('text/csv') &&
        !contentType.startsWith('application/octet-stream')
    ) {
        throw invalidResponse(
            'Unexpected newsletter export content type.',
        )
    }

    const rawCount = readHeader(
        result.headers,
        'X-Export-Count',
    )

    const rawHasMore = readHeader(
        result.headers,
        'X-Export-Has-More',
    )

    const rawCursor = readHeader(
        result.headers,
        'X-Export-Next-Cursor',
    )

    let count = null
    let hasMore = null
    let nextCursor = null

    if (rawCount !== null) {
        if (!/^\d+$/u.test(String(rawCount))) {
            throw invalidResponse(
                'Invalid newsletter export count.',
            )
        }

        count = assertCount(
            Number(rawCount),
            'export count',
        )

        if (count > query.limit) {
            throw invalidResponse(
                'Export count exceeds the requested limit.',
            )
        }
    }

    if (rawHasMore !== null) {
        if (
            rawHasMore !== 'true' &&
            rawHasMore !== 'false'
        ) {
            throw invalidResponse(
                'Invalid export continuation flag.',
            )
        }

        hasMore = rawHasMore === 'true'
    }

    if (rawCursor !== null) {
        nextCursor = assertResponseId(
            String(rawCursor),
        )

        if (
            query.afterId &&
            BigInt(nextCursor) <= BigInt(query.afterId)
        ) {
            throw invalidResponse(
                'Export cursor did not advance.',
            )
        }
    }

    if (hasMore === false && nextCursor !== null) {
        throw invalidResponse(
            'Unexpected export continuation cursor.',
        )
    }

    const metadataAvailable = (
        count !== null &&
        hasMore !== null &&
        (hasMore === false || nextCursor !== null)
    )

    const date = new Date()
        .toISOString()
        .slice(0, 10)

    return {
        blob,

        filename: `sue-newsletter-${date}.csv`,

        count,

        hasMore,

        nextCursor,

        metadataAvailable,
    }
}

/* =========================================================
   10. OVERVIEW API
========================================================= */

async function getOverview(signal) {
    const result = await api.get(
        `${BASE_PATH}/overview`,
        { signal },
    )

    return validateNewsletterOverview(result)
}

/* =========================================================
   11. SUBSCRIBER API
========================================================= */

async function listSubscribers(
    filters = {},
    signal,
) {
    const query = normalizeNewsletterListQuery(
        filters,
    )

    const result = await api.get(
        `${BASE_PATH}/subscribers`,
        {
            query,
            signal,
        },
    )

    return validateNewsletterSubscriberList(result)
}

async function getSubscriber(id, signal) {
    const subscriberId = assertNewsletterId(id)

    const result = await api.get(
        `${BASE_PATH}/subscribers/${subscriberId}`,
        { signal },
    )

    const subscriber = validateNewsletterSubscriber(
        result,
    )

    assertMatchingId(
        subscriber.id,
        subscriberId,
    )

    return subscriber
}

/* =========================================================
   12. DELIVERY API
========================================================= */

async function getSubscriberDelivery(id, signal) {
    const subscriberId = assertNewsletterId(id)

    const result = await api.get(
        `${BASE_PATH}/subscribers/${subscriberId}/delivery`,
        { signal },
    )

    return validateNewsletterDelivery(
        result,
        subscriberId,
    )
}

/* =========================================================
   13. ADMINISTRATIVE UNSUBSCRIPTION

   The backend accepts an empty request body.
========================================================= */

async function unsubscribeSubscriber(id, signal) {
    const subscriberId = assertNewsletterId(id)

    const result = await api.patch(
        `${BASE_PATH}/subscribers/${subscriberId}/unsubscribe`,
        {},
        { signal },
    )

    return validateNewsletterUnsubscribe(
        result,
        subscriberId,
    )
}

/* =========================================================
   14. CSV EXPORT API

   Eligibility is determined by the backend.
   Never construct a marketing export from the list API.
========================================================= */

async function exportSubscribers(
    options = {},
    signal,
) {
    const query = normalizeNewsletterExportQuery(
        options,
    )

    const result = await api.download(
        `${BASE_PATH}/subscribers/export`,
        {
            query,
            signal,
        },
    )

    return validateNewsletterExport(
        result,
        query,
    )
}

/* =========================================================
   15. PUBLIC API EXPORTS
========================================================= */

export const newsletterSubscribersApi = Object.freeze({
    list: listSubscribers,

    get: getSubscriber,

    delivery: getSubscriberDelivery,

    unsubscribe: unsubscribeSubscriber,

    export: exportSubscribers,
})

export const newsletterApi = Object.freeze({
    overview: getOverview,

    subscribers: newsletterSubscribersApi,
})

export default newsletterApi
