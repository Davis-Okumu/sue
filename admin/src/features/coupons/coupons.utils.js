export const DEFAULT_FILTERS = Object.freeze({
    search: '',
    status: 'all',
    discountType: '',
    sort: 'newest',
    page: 1,
    limit: 20,
})

export const COUPON_STATUSES = [
    'active',
    'inactive',
    'scheduled',
    'expired',
    'exhausted',
]

export function errorMessage(error) {
    return error?.message || 'The request could not be completed.'
}

export function formatMoney(value, currency = 'KES') {
    if (value === null || value === undefined) return '—'

    return new Intl.NumberFormat('en-KE', {
        style: 'currency',
        currency,
    }).format(Number(value))
}

export function formatDate(value) {
    if (!value) return '—'

    const normalized = typeof value === 'string'
        ? value.replace(' ', 'T')
        : value

    const date = new Date(
        typeof normalized === 'string' &&
        !/(Z|[+-]\d{2}:\d{2})$/.test(normalized)
            ? `${normalized}Z`
            : normalized,
    )

    if (Number.isNaN(date.getTime())) return '—'

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

export function discountLabel(coupon) {
    return coupon.discountType === 'percentage'
        ? `${Number(coupon.discountValue)}%`
        : formatMoney(coupon.discountValue)
}

export function titleCase(value) {
    return String(value ?? '')
        .replaceAll('_', ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function utcInput(value) {
    if (!value) return ''

    const normalized = String(value).replace(' ', 'T')
    const date = new Date(
        /(Z|[+-]\d{2}:\d{2})$/.test(normalized)
            ? normalized
            : `${normalized}Z`,
    )

    return Number.isNaN(date.getTime())
        ? ''
        : date.toISOString().slice(0, 19)
}

export function utcTimestamp(value) {
    if (!value) return null

    const timestamp = value.length === 16
        ? `${value}:00Z`
        : `${value}Z`

    return new Date(timestamp)
        .toISOString()
        .replace(/\.\d{3}Z$/, 'Z')
}