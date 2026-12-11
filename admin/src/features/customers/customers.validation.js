export const CUSTOMER_STATUSES = Object.freeze([
    'active',
    'suspended',
    'inactive',
])

export const CUSTOMER_SORTS = Object.freeze([
    ['newest', 'Newest customers'],
    ['oldest', 'Oldest customers'],
    ['name_asc', 'Name: A to Z'],
    ['name_desc', 'Name: Z to A'],
    ['recent_login', 'Recent login'],
    ['most_orders', 'Most orders'],
])

export const DEFAULT_CUSTOMER_FILTERS = Object.freeze({
    search: '',
    status: '',
    emailVerified: '',
    sort: 'newest',
})

export function isCustomerId(value) {
    return typeof value === 'string'
        && /^[1-9][0-9]{0,19}$/.test(value)
        && BigInt(value) <= 18446744073709551615n
}

export function assertCustomerId(value) {
    if (!isCustomerId(value)) {
        throw new Error('Invalid customer identifier.')
    }

    return value
}

export function buildPagination(page = 1, limit = 25) {
    if (
        !Number.isInteger(page)
        || page < 1
        || page > 100000
        || !Number.isInteger(limit)
        || limit < 1
        || limit > 100
    ) {
        throw new Error('Invalid pagination options.')
    }

    return { page, limit }
}

export function buildCustomerQuery(filters, page, limit) {
    const query = buildPagination(page, limit)
    const search = String(filters.search ?? '').trim()

    if (search.length > 200) {
        throw new Error('Search cannot exceed 200 characters.')
    }

    if (search) {
        query.search = search
    }

    if (filters.status) {
        if (!CUSTOMER_STATUSES.includes(filters.status)) {
            throw new Error('Invalid customer status.')
        }

        query.status = filters.status
    }

    if (filters.emailVerified) {
        if (!['true', 'false'].includes(filters.emailVerified)) {
            throw new Error('Invalid email verification filter.')
        }

        query.emailVerified = filters.emailVerified
    }

    const sort = filters.sort || 'newest'

    if (!CUSTOMER_SORTS.some(([value]) => value === sort)) {
        throw new Error('Invalid customer sorting.')
    }

    query.sort = sort

    return query
}

export function buildStatusPayload(status, expectedStatus) {
    if (
        !CUSTOMER_STATUSES.includes(status)
        || !CUSTOMER_STATUSES.includes(expectedStatus)
    ) {
        throw new Error('Invalid account status.')
    }

    return { status, expectedStatus }
}