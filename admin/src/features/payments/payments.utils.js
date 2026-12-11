export const PAYMENT_STATUSES = Object.freeze([
    'pending',
    'completed',
    'failed',
    'cancelled',
    'refunded',
])

export const PAYMENT_METHODS = Object.freeze([
    'sandbox',
])

export const PAYMENT_TARGET_TYPES = Object.freeze([
    'order',
    'program_registration',
])

export const PAYMENT_SORT_OPTIONS = Object.freeze([
    { value: 'newest', label: 'Newest first' },
    { value: 'oldest', label: 'Oldest first' },
    { value: 'amount_high', label: 'Highest amount' },
    { value: 'amount_low', label: 'Lowest amount' },
    {
        value: 'recently_updated',
        label: 'Recently updated',
    },
])

export const DEFAULT_PAYMENT_FILTERS = Object.freeze({
    search: '',
    status: '',
    method: '',
    currency: '',
    targetType: '',
    environment: 'all',
    customerId: '',
    createdFrom: '',
    createdTo: '',
    sort: 'newest',
})

export function isPaymentId(value) {
    return (
        typeof value === 'string' &&
        /^[1-9]\d{0,19}$/.test(value) &&
        BigInt(value) <= 18446744073709551615n
    )
}

export function formatPaymentLabel(value) {
    if (typeof value !== 'string' || !value) {
        return 'Unavailable'
    }

    if (value === 'sandbox') return 'Sandbox'
    if (value === 'test') return 'Sandbox'
    if (value === 'live') return 'Live'

    return value
        .replaceAll('_', ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function formatPaymentCount(value) {
    if (!Number.isSafeInteger(value) || value < 0) {
        return 'Unavailable'
    }

    return new Intl.NumberFormat('en-KE').format(value)
}

export function formatPaymentMoney(amount, currency) {
    if (
        typeof amount !== 'string' ||
        !/^\d+(?:\.\d{1,2})?$/.test(amount) ||
        typeof currency !== 'string' ||
        !/^[A-Z]{3}$/.test(currency)
    ) {
        return 'Unavailable'
    }

    const [whole, fraction = ''] = amount.split('.')

    const formatted = new Intl.NumberFormat(
        'en-KE',
    ).format(BigInt(whole))

    return `${currency} ${formatted}.${fraction.padEnd(2, '0')}`
}

export function formatPaymentDate(value) {
    if (typeof value !== 'string' || !value) {
        return 'Not recorded'
    }

    let normalized = value

    if (
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/
            .test(value)
    ) {
        normalized = `${value.replace(' ', 'T')}Z`
    }

    const date = new Date(normalized)

    if (!Number.isFinite(date.getTime())) {
        return 'Unavailable'
    }

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

function validDate(value) {
    if (!value) return true

    if (
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        value < '1000-01-01' ||
        value > '9999-12-30'
    ) {
        return false
    }

    const date = new Date(`${value}T00:00:00.000Z`)

    return (
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
    )
}

export function validatePaymentFilters(filters) {
    const errors = {}

    if (
        filters.search.trim().length > 200 ||
        /[\u0000-\u001f\u007f]/.test(filters.search)
    ) {
        errors.search = 'Enter a valid search of up to 200 characters.'
    }

    if (
        filters.customerId &&
        !isPaymentId(filters.customerId.trim())
    ) {
        errors.customerId = 'Enter a valid customer ID.'
    }

    if (
        filters.currency &&
        !/^[A-Z]{3}$/.test(filters.currency)
    ) {
        errors.currency = 'Enter a three-letter currency code.'
    }

    if (
        filters.status &&
        !PAYMENT_STATUSES.includes(filters.status)
    ) {
        errors.status = 'Invalid payment status.'
    }

    if (
        filters.method &&
        !PAYMENT_METHODS.includes(filters.method)
    ) {
        errors.method = 'Invalid payment method.'
    }

    if (
        filters.targetType &&
        !PAYMENT_TARGET_TYPES.includes(filters.targetType)
    ) {
        errors.targetType = 'Invalid payment target.'
    }

    if (
        !['all', 'test', 'live'].includes(filters.environment)
    ) {
        errors.environment = 'Invalid environment.'
    }

    if (
        !PAYMENT_SORT_OPTIONS.some(
            (option) => option.value === filters.sort,
        )
    ) {
        errors.sort = 'Invalid sorting option.'
    }

    if (!validDate(filters.createdFrom)) {
        errors.createdFrom = 'Invalid starting date.'
    }

    if (!validDate(filters.createdTo)) {
        errors.createdTo = 'Invalid ending date.'
    }

    if (
        filters.createdFrom &&
        filters.createdTo &&
        filters.createdFrom > filters.createdTo
    ) {
        errors.createdTo = 'End date must not precede start date.'
    }

    return errors
}

export function buildPaymentQuery(
    filters,
    page,
    limit,
    refundsOnly = false,
) {
    const query = {
        page,
        limit,
        sort: filters.sort,
        environment: filters.environment,
    }

    const fields = [
        'search',
        'method',
        'currency',
        'targetType',
        'customerId',
        'createdFrom',
        'createdTo',
    ]

    for (const field of fields) {
        const value = filters[field]?.trim()

        if (value) {
            query[field] = value
        }
    }

    if (refundsOnly) {
        query.status = 'refunded'
    } else if (filters.status) {
        query.status = filters.status
    }

    return query
}

export function buildOverviewQuery(filters) {
    const query = {}

    for (const field of [
        'createdFrom',
        'createdTo',
        'currency',
    ]) {
        if (filters[field]) {
            query[field] = filters[field]
        }
    }

    return query
}

export function getPaymentError(error) {
    if (error?.status === 404) {
        return 'The requested payment was not found.'
    }

    if (error?.status === 403) {
        return 'Access to this payment operation was denied.'
    }

    if (error?.status === 401) {
        return 'Your administration session has expired.'
    }

    if (error?.status >= 500) {
        return 'The payment service is currently unavailable.'
    }

    return error?.message || 'Unable to retrieve payment records.'
}

export function assertPaymentRecord(record) {
    if (
        !record ||
        typeof record !== 'object' ||
        !isPaymentId(record.id) ||
        typeof record.paymentReference !== 'string' ||
        !PAYMENT_STATUSES.includes(record.status) ||
        typeof record.isTest !== 'boolean'
    ) {
        throw new Error('Invalid payment record received.')
    }

    return record
}

export function assertPaymentList(data) {
    if (
        !data ||
        !Array.isArray(data.items) ||
        !data.pagination ||
        !Number.isSafeInteger(data.pagination.total) ||
        data.pagination.total < 0 ||
        !Number.isSafeInteger(data.pagination.page) ||
        data.pagination.page < 1 ||
        !Number.isSafeInteger(data.pagination.limit) ||
        data.pagination.limit < 1
    ) {
        throw new Error('Invalid payment list response.')
    }

    data.items.forEach(assertPaymentRecord)

    return data
}

export function assertPaymentOverview(data) {
    if (
        !data ||
        !Number.isSafeInteger(data.totalPayments) ||
        data.totalPayments < 0 ||
        !data.statusCounts ||
        !Array.isArray(data.amountsByCurrencyAndStatus)
    ) {
        throw new Error('Invalid payment overview response.')
    }

    return data
}