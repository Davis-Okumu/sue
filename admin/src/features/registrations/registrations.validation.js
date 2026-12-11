export const REGISTRATION_STATUSES = Object.freeze([
    'pending',
    'confirmed',
    'completed',
    'cancelled',
])

export const PAYMENT_STATUSES = Object.freeze([
    'unpaid',
    'pending',
    'paid',
    'failed',
    'refunded',
])

export const REGISTRATION_SORTS = Object.freeze([
    'newest',
    'oldest',
    'participant_asc',
    'participant_desc',
])

export const REGISTRATION_ACTIONS = Object.freeze([
    'confirm',
    'complete',
    'cancel',
])

export const DEFAULT_FILTERS = Object.freeze({
    search: '',
    programId: '',
    customerId: '',
    status: '',
    paymentStatus: '',
    sort: 'newest',
    page: 1,
    limit: 25,
})

export function validateId(value) {
    if (
        typeof value !== 'string' ||
        !/^[1-9]\d{0,19}$/.test(value) ||
        BigInt(value) > 18446744073709551615n
    ) {
        throw new Error('Invalid identifier.')
    }

    return value
}

function positiveInteger(value, maximum, label) {
    if (
        !Number.isSafeInteger(value) ||
        value < 1 ||
        value > maximum
    ) {
        throw new Error(`Invalid ${label}.`)
    }

    return value
}

export function validatePagination(page = 1, limit = 25) {
    return {
        page: positiveInteger(page, 100000, 'page'),
        limit: positiveInteger(limit, 100, 'page size'),
    }
}

export function buildRegistrationQuery(filters) {
    const query = validatePagination(
        filters.page,
        filters.limit,
    )

    const search = String(filters.search ?? '').trim()

    if (search.length > 150) {
        throw new Error('Search cannot exceed 150 characters.')
    }

    if (search) query.search = search

    for (const key of ['programId', 'customerId']) {
        const value = String(filters[key] ?? '').trim()

        if (value) query[key] = validateId(value)
    }

    if (filters.status) {
        if (!REGISTRATION_STATUSES.includes(filters.status)) {
            throw new Error('Invalid registration status.')
        }

        query.status = filters.status
    }

    if (filters.paymentStatus) {
        if (!PAYMENT_STATUSES.includes(filters.paymentStatus)) {
            throw new Error('Invalid payment status.')
        }

        query.paymentStatus = filters.paymentStatus
    }

    if (!REGISTRATION_SORTS.includes(filters.sort)) {
        throw new Error('Invalid registration sorting.')
    }

    query.sort = filters.sort

    return query
}

export function validateAction(action) {
    if (!REGISTRATION_ACTIONS.includes(action)) {
        throw new Error('Unsupported registration action.')
    }

    return action
}
