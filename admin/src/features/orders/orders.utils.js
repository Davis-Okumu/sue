export const ORDER_STATUSES = Object.freeze([
    'pending_payment',
    'confirmed',
    'processing',
    'shipped',
    'delivered',
    'cancelled',
    'refunded',
])

export const ORDER_PAYMENT_STATUSES = Object.freeze([
    'unpaid',
    'pending',
    'paid',
    'failed',
    'refunded',
])

export const ORDER_SORT_OPTIONS = Object.freeze([
    { value: 'newest', label: 'Newest first' },
    { value: 'oldest', label: 'Oldest first' },
    { value: 'total_desc', label: 'Highest order total' },
    { value: 'total_asc', label: 'Lowest order total' },
])

export const DEFAULT_ORDER_FILTERS = Object.freeze({
    search: '',
    status: '',
    paymentStatus: '',
    customerId: '',
    createdFrom: '',
    createdTo: '',
    sort: 'newest',
    page: 1,
    limit: 25,
})

const BLOCKER_LABELS = Object.freeze({
    PAYMENT_SETTLEMENT_VERIFICATION_REQUIRED:
        'Verified payment settlement is required.',
    VERIFIED_PAYMENT_SETTLEMENT_REQUIRED:
        'Verified payment settlement is required.',
    ORDER_LIFECYCLE_INTEGRATION_REQUIRED:
        'Order lifecycle integration is required.',
    ORDER_STATUS_AUDIT_REQUIRED:
        'Order status auditing is required.',
    INVENTORY_COMMIT_VERIFICATION_REQUIRED:
        'Inventory commitment verification is required.',
    SHIPMENT_LIFECYCLE_REQUIRED:
        'Shipment lifecycle integration is required.',
})

export function formatLabel(value) {
    if (typeof value !== 'string' || !value) {
        return 'Not available'
    }

    return value
        .replaceAll('_', ' ')
        .toLowerCase()
        .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function formatCount(value) {
    if (
        typeof value === 'string' &&
        /^\d+$/.test(value)
    ) {
        return BigInt(value).toLocaleString('en-KE')
    }

    return Number.isSafeInteger(value) && value >= 0
        ? value.toLocaleString('en-KE')
        : '—'
}

export function formatMoney(value, currency) {
    if (
        value === null ||
        value === undefined ||
        typeof currency !== 'string' ||
        !/^[A-Z]{3}$/.test(currency)
    ) {
        return '—'
    }

    const text = String(value)

    if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
        return '—'
    }

    const [whole, fraction = ''] = text.split('.')

    return `${currency} ${
        BigInt(whole).toLocaleString('en-KE')
    }.${fraction.padEnd(2, '0')}`
}

export function formatDate(value) {
    if (!value || typeof value !== 'string') {
        return '—'
    }

    const normalized =
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(value)
            ? `${value.replace(' ', 'T')}Z`
            : value

    const date = new Date(normalized)

    if (Number.isNaN(date.getTime())) {
        return '—'
    }

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

export function safeTrackingUrl(value) {
    if (typeof value !== 'string' || !value.trim()) {
        return null
    }

    try {
        const url = new URL(value)

        return url.protocol === 'https:' &&
            !url.username &&
            !url.password
            ? url.href
            : null
    } catch {
        return null
    }
}

export function getOrdersError(error) {
    if (error?.status === 503) {
        return 'The orders service is currently unavailable.'
    }

    if (error?.status === 404) {
        return 'The requested order could not be found.'
    }

    if (error?.status === 403) {
        return 'Access to this resource was denied.'
    }

    if (error?.status === 400 || error?.status === 422) {
        return error.message || 'The request is invalid.'
    }

    return 'Unable to retrieve order information. Please try again.'
}

export function formatBlocker(value) {
    return BLOCKER_LABELS[value] || formatLabel(value)
}

export function validateOrderFilters(filters) {
    const errors = {}

    if (filters.search.trim().length > 200) {
        errors.search = 'Search must not exceed 200 characters.'
    }

    if (/[\u0000-\u001f\u007f]/.test(filters.search)) {
        errors.search = 'Search contains unsupported characters.'
    }

    if (filters.customerId) {
        const id = filters.customerId.trim()

        if (
            !/^[1-9]\d{0,19}$/.test(id) ||
            BigInt(id) > 18446744073709551615n
        ) {
            errors.customerId = 'Enter a valid customer ID.'
        }
    }

    for (const field of ['createdFrom', 'createdTo']) {
        const value = filters[field]

        if (value) {
            const date = new Date(`${value}T00:00:00.000Z`)

            if (
                !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
                Number.isNaN(date.getTime()) ||
                date.toISOString().slice(0, 10) !== value
            ) {
                errors[field] = 'Enter a valid date.'
            }
        }
    }

    if (
        filters.createdFrom &&
        filters.createdTo &&
        filters.createdFrom > filters.createdTo
    ) {
        errors.createdTo = 'End date must not precede the start date.'
    }

    if (
        filters.status &&
        !ORDER_STATUSES.includes(filters.status)
    ) {
        errors.status = 'Invalid order status.'
    }

    if (
        filters.paymentStatus &&
        !ORDER_PAYMENT_STATUSES.includes(filters.paymentStatus)
    ) {
        errors.paymentStatus = 'Invalid payment status.'
    }

    if (!ORDER_SORT_OPTIONS.some(
        (option) => option.value === filters.sort
    )) {
        errors.sort = 'Invalid sorting option.'
    }

    return errors
}

export function buildOrderQuery(filters) {
    const errors = validateOrderFilters(filters)

    if (Object.keys(errors).length) {
        throw new Error('Invalid order filters.')
    }

    const query = {
        page: filters.page,
        limit: filters.limit,
        sort: filters.sort,
    }

    for (const field of [
        'search',
        'status',
        'paymentStatus',
        'customerId',
        'createdFrom',
        'createdTo',
    ]) {
        const value = filters[field]?.trim()

        if (value) {
            query[field] = value
        }
    }

    return query
}

export function requireObject(value) {
    if (
        !value ||
        typeof value !== 'object' ||
        Array.isArray(value)
    ) {
        throw new Error('Invalid orders response.')
    }

    return value
}

export function requireList(value) {
    if (!Array.isArray(value)) {
        throw new Error('Invalid orders collection.')
    }

    return value
}

export function validateOrderListResponse(value) {
    const data = requireObject(value)

    requireList(data.items)
    requireObject(data.pagination)

    if (
        !Number.isSafeInteger(data.pagination.total) ||
        data.pagination.total < 0 ||
        !Number.isSafeInteger(data.pagination.page) ||
        data.pagination.page < 1 ||
        !Number.isSafeInteger(data.pagination.limit) ||
        data.pagination.limit < 1
    ) {
        throw new Error('Invalid order pagination.')
    }

    return data
}

export function validateOrderDetails(value, id) {
    const data = requireObject(value)

    if (String(data.id) !== String(id)) {
        throw new Error('Order identifier mismatch.')
    }

    requireList(data.items)
    requireObject(data.administrativeActions)

    return data
}

export function validateOrderRelatedResponse(value, id, field) {
    const data = requireObject(value)

    if (String(data.orderId) !== String(id)) {
        throw new Error('Order identifier mismatch.')
    }

    requireList(data[field])

    return data
}
