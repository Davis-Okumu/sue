export const DASHBOARD_PERIODS = Object.freeze([
    { value: '7d', label: 'Last 7 days' },
    { value: '30d', label: 'Last 30 days' },
    { value: '90d', label: 'Last 90 days' },
    { value: '12m', label: 'Last 12 months' },
])

export const STOCK_THRESHOLDS = Object.freeze([
    1,
    3,
    5,
    10,
    20,
])

export const ORDER_STATUSES = Object.freeze([
    { key: 'pendingPayment', label: 'Pending payment' },
    { key: 'confirmed', label: 'Confirmed' },
    { key: 'processing', label: 'Processing' },
    { key: 'shipped', label: 'Shipped' },
    { key: 'delivered', label: 'Delivered' },
    { key: 'cancelled', label: 'Cancelled' },
    { key: 'refunded', label: 'Refunded' },
])

const countFormatter = new Intl.NumberFormat('en-KE')

export function formatCount(value) {
    if (
        !Number.isSafeInteger(value)
        || value < 0
    ) {
        return '\u2014'
    }

    return countFormatter.format(value)
}

export function formatMoney(value, currency = 'KES') {
    if (
        value == null
        || value === ''
        || !/^\d+(?:\.\d{1,2})?$/.test(String(value))
    ) {
        return '\u2014'
    }

    try {
        const formatter = new Intl.NumberFormat('en-KE', {
            style: 'currency',
            currency,
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        })

        const [whole, fraction = ''] = String(value).split('.')

        return formatter.formatToParts(BigInt(whole))
            .map((part) => (
                part.type === 'fraction'
                    ? fraction.padEnd(2, '0')
                    : part.value
            ))
            .join('')
    } catch {
        return '\u2014'
    }
}

export function formatDate(value, includeTime = false) {
    if (!value) {
        return '\u2014'
    }

    let normalized = String(value)

    if (
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/
            .test(normalized)
    ) {
        normalized = normalized.replace(' ', 'T') + 'Z'
    }

    const date = new Date(normalized)

    if (Number.isNaN(date.getTime())) {
        return '\u2014'
    }

    return new Intl.DateTimeFormat('en-KE', {
        timeZone: 'Africa/Nairobi',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        ...(includeTime
            ? {
                hour: '2-digit',
                minute: '2-digit',
            }
            : {}),
    }).format(date)
}

export function formatPeriod(value) {
    if (typeof value !== 'string') {
        return ''
    }

    const monthly = /^\d{4}-\d{2}$/.test(value)

    const normalized = monthly
        ? `${value}-01T00:00:00Z`
        : `${value}T00:00:00Z`

    const date = new Date(normalized)

    if (Number.isNaN(date.getTime())) {
        return value
    }

    return new Intl.DateTimeFormat('en-KE', {
        timeZone: 'UTC',
        month: 'short',
        ...(monthly
            ? { year: '2-digit' }
            : { day: 'numeric' }),
    }).format(date)
}

export function formatStatus(value) {
    if (typeof value !== 'string' || !value) {
        return 'Unknown'
    }

    return value
        .replaceAll('_', ' ')
        .replace(/\b\w/g, (character) => (
            character.toUpperCase()
        ))
}

export function getDashboardError(error) {
    if (error?.status === 401) {
        return 'Your administrator session has expired.'
    }

    if (error?.status === 403) {
        return 'Access to this dashboard information was denied.'
    }

    if (error?.status === 429) {
        return 'Too many requests. Please try again shortly.'
    }

    if (error?.status === 404) {
        return 'The dashboard endpoint is unavailable.'
    }

    return 'Unable to retrieve this dashboard information. Please try again.'
}

export function getOrderBreakdown(orders) {
    if (!orders || typeof orders !== 'object') {
        return []
    }

    return ORDER_STATUSES.map(({ key, label }) => ({
        key,
        label,
        count: orders[key],
        percentage:
            Number.isSafeInteger(orders.total)
            && orders.total > 0
            && Number.isSafeInteger(orders[key])
            && orders[key] >= 0
                ? Math.min(
                    100,
                    orders[key] / orders.total * 100,
                )
                : 0,
    }))
}

export function isVerifiedRevenueAvailable(data) {
    return (
        data?.available === true
        && data?.excludesSandbox === true
    )
}