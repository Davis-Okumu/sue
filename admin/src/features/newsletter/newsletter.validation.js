import {
    assertNewsletterId,
    normalizeNewsletterListQuery,
    normalizeNewsletterExportQuery,
    NEWSLETTER_API_LIMITS,
    NEWSLETTER_STATUSES,
} from './newsletter.api.js'

import {
    getNewsletterUnsubscribeEligibility,
    getNewsletterExportContinuation,
} from './newsletter.utils.js'

/* =========================================================
   SUE ADMIN - NEWSLETTER VALIDATION
========================================================= */

export class NewsletterValidationError extends Error {
    constructor(message, errors = {}) {
        super(message)

        this.name = 'NewsletterValidationError'
        this.code = 'NEWSLETTER_VALIDATION_ERROR'
        this.errors = errors
    }
}

function validationResult(errors, payload = null) {
    const valid = Object.keys(errors).length === 0

    return {
        valid,
        errors,
        payload: valid ? payload : null,
    }
}

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function validateInteger(
    value,
    minimum,
    maximum,
    label,
) {
    if (
        typeof value !== 'number' &&
        (
            typeof value !== 'string' ||
            !/^\d+$/u.test(value)
        )
    ) {
        return `${label} must be a whole number.`
    }

    const number = Number(value)

    if (
        !Number.isSafeInteger(number) ||
        number < minimum ||
        number > maximum
    ) {
        return `${label} must be between ${minimum} and ${maximum}.`
    }

    return null
}

/* =========================================================
   1. SUBSCRIBER IDENTIFIER
========================================================= */

export function validateNewsletterId(value) {
    try {
        return validationResult(
            {},
            assertNewsletterId(value),
        )
    } catch {
        return validationResult({
            id: 'A valid subscriber identifier is required.',
        })
    }
}

/* =========================================================
   2. SUBSCRIBER FILTERS
========================================================= */

export function validateNewsletterFilters(filters) {
    const errors = {}

    if (!isObject(filters)) {
        return validationResult({
            form: 'Invalid newsletter filters.',
        })
    }

    const allowed = [
        'page',
        'pageSize',
        'status',
        'search',
    ]

    if (
        Object.keys(filters).some(
            (key) => !allowed.includes(key),
        )
    ) {
        errors.form = 'Unsupported newsletter filter.'
    }

    const page = filters.page ?? 1

    const pageSize =
        filters.pageSize ??
        NEWSLETTER_API_LIMITS.defaultPageSize

    const pageError = validateInteger(
        page,
        1,
        NEWSLETTER_API_LIMITS.maximumPage,
        'Page',
    )

    if (pageError) {
        errors.page = pageError
    }

    const sizeError = validateInteger(
        pageSize,
        1,
        NEWSLETTER_API_LIMITS.maximumPageSize,
        'Page size',
    )

    if (sizeError) {
        errors.pageSize = sizeError
    }

    const status = filters.status ?? ''

    if (
        status !== '' &&
        !NEWSLETTER_STATUSES.includes(status)
    ) {
        errors.status = 'Select a valid subscription status.'
    }

    const search = filters.search ?? ''

    if (typeof search !== 'string') {
        errors.search = 'Search must be text.'
    } else if (
        search.trim().length >
        NEWSLETTER_API_LIMITS.maximumSearchLength
    ) {
        errors.search =
            `Search cannot exceed ${NEWSLETTER_API_LIMITS.maximumSearchLength} characters.`
    } else if (
        /[\u0000-\u001f\u007f]/u.test(search.trim())
    ) {
        errors.search = 'Search contains unsupported characters.'
    }

    if (Object.keys(errors).length > 0) {
        return validationResult(errors)
    }

    try {
        return validationResult(
            {},
            normalizeNewsletterListQuery({
                page,
                pageSize,
                status,
                search,
            }),
        )
    } catch (error) {
        return validationResult({
            form: error.message,
        })
    }
}

export function buildNewsletterListQuery(filters) {
    const result = validateNewsletterFilters(filters)

    if (!result.valid) {
        throw new NewsletterValidationError(
            'Please correct the newsletter filters.',
            result.errors,
        )
    }

    return result.payload
}

/* =========================================================
   3. ADMINISTRATIVE UNSUBSCRIPTION
========================================================= */

export function validateNewsletterUnsubscribe(
    subscriber,
    confirmed = false,
) {
    const errors = {}

    const eligibility =
        getNewsletterUnsubscribeEligibility(subscriber)

    if (!eligibility.allowed) {
        errors.subscriber = eligibility.reason
    }

    const identifier = validateNewsletterId(
        subscriber?.id,
    )

    if (!identifier.valid) {
        errors.id = identifier.errors.id
    }

    if (confirmed !== true) {
        errors.confirmation =
            'Confirm that you want to unsubscribe this subscriber.'
    }

    return validationResult(
        errors,
        {
            id: identifier.payload,
        },
    )
}

export function buildNewsletterUnsubscribeRequest(
    subscriber,
    confirmed,
) {
    const result = validateNewsletterUnsubscribe(
        subscriber,
        confirmed,
    )

    if (!result.valid) {
        throw new NewsletterValidationError(
            'The unsubscription request is invalid.',
            result.errors,
        )
    }

    return result.payload
}

/* =========================================================
   4. CSV EXPORT OPTIONS
========================================================= */

export function validateNewsletterExportOptions(options) {
    const errors = {}

    if (!isObject(options)) {
        return validationResult({
            form: 'Invalid newsletter export options.',
        })
    }

    if (
        Object.keys(options).some(
            (key) => !['limit', 'afterId'].includes(key),
        )
    ) {
        errors.form = 'Unsupported export option.'
    }

    const limit =
        options.limit ??
        NEWSLETTER_API_LIMITS.defaultExportLimit

    const limitError = validateInteger(
        limit,
        1,
        NEWSLETTER_API_LIMITS.maximumExportLimit,
        'Export limit',
    )

    if (limitError) {
        errors.limit = limitError
    }

    const afterId = options.afterId ?? ''

    if (afterId !== '') {
        const identifier = validateNewsletterId(afterId)

        if (!identifier.valid) {
            errors.afterId = 'The export cursor is invalid.'
        }
    }

    if (Object.keys(errors).length > 0) {
        return validationResult(errors)
    }

    try {
        return validationResult(
            {},
            normalizeNewsletterExportQuery({
                limit,
                afterId,
            }),
        )
    } catch (error) {
        return validationResult({
            form: error.message,
        })
    }
}

export function buildNewsletterExportQuery(options) {
    const result =
        validateNewsletterExportOptions(options)

    if (!result.valid) {
        throw new NewsletterValidationError(
            'Please correct the export options.',
            result.errors,
        )
    }

    return result.payload
}

/* =========================================================
   5. EXPORT CONTINUATION
========================================================= */

export function buildNewsletterNextExportQuery(
    previousResult,
    limit,
) {
    const continuation =
        getNewsletterExportContinuation(previousResult)

    if (
        !continuation.known ||
        continuation.hasMore !== true ||
        !continuation.nextCursor
    ) {
        throw new NewsletterValidationError(
            'A verified continuation cursor is unavailable.',
            {
                afterId: 'The previous export cannot be continued.',
            },
        )
    }

    return buildNewsletterExportQuery({
        limit,
        afterId: continuation.nextCursor,
    })
}
