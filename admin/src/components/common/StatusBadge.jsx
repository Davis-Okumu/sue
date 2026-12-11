import './StatusBadge.css'

const STATUS_TONES = Object.freeze({
    active: 'success',
    published: 'success',
    confirmed: 'success',
    completed: 'success',
    delivered: 'success',
    paid: 'success',
    subscribed: 'success',
    resolved: 'success',
    in_stock: 'success',

    pending: 'warning',
    pending_payment: 'warning',
    unpaid: 'warning',
    low_stock: 'warning',
    scheduled: 'warning',
    reserved: 'warning',
    new: 'warning',

    processing: 'info',
    shipped: 'info',
    read: 'info',
    coming_soon: 'info',
    refunded: 'info',
    returned: 'info',

    failed: 'danger',
    cancelled: 'danger',
    suspended: 'danger',
    expired: 'danger',
    exhausted: 'danger',
    out_of_stock: 'danger',

    inactive: 'neutral',
    draft: 'neutral',
    archived: 'neutral',
    unsubscribed: 'neutral',
    released: 'neutral',
})

const VALID_TONES = new Set([
    'success',
    'warning',
    'info',
    'danger',
    'neutral',
])

function formatStatus(value) {
    return value
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export default function StatusBadge({
    status,
    label,
    tone,
}) {
    const normalized = String(status ?? '')
        .trim()
        .toLowerCase()

    const resolvedTone = VALID_TONES.has(tone)
        ? tone
        : Object.hasOwn(STATUS_TONES, normalized)
            ? STATUS_TONES[normalized]
            : 'neutral'

    return (
        <span
            className={`sue-status-badge sue-status-${resolvedTone}`}
        >
            <span
                className="sue-status-dot"
                aria-hidden="true"
            />

            {label ?? (
                normalized
                    ? formatStatus(normalized)
                    : 'Unknown'
            )}
        </span>
    )
}
