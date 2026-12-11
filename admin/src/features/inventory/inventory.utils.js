export const MAX_QUANTITY = 4294967295

export const MOVEMENT_TYPES = Object.freeze([
    'reservation',
    'reservation_commit',
    'reservation_release',
    'restock',
    'sale_return',
    'adjustment_increase',
    'adjustment_decrease',
    'damage',
    'loss',
])

export const RESERVATION_STATUSES = Object.freeze([
    'reserved',
    'committed',
    'released',
])

export const INITIAL_FILTERS = Object.freeze({
    search: '',
    availability: 'all',
    status: '',
    sort: 'stock_asc',
    lowStockThreshold: 5,
    page: 1,
    limit: 25,
})

export function formatQuantity(value) {
    if (value === null || value === undefined) {
        return '—'
    }

    try {
        return new Intl.NumberFormat('en-KE').format(
            BigInt(String(value)),
        )
    } catch {
        return '—'
    }
}

export function formatLabel(value) {
    if (!value) return '—'

    return String(value)
        .replaceAll('_', ' ')
        .replace(/\b\w/g, (character) =>
            character.toUpperCase(),
        )
}

export function formatDate(value) {
    if (!value) return '—'

    const source = String(value)

    const normalized =
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(source)
            ? source.replace(' ', 'T') + 'Z'
            : source

    const date = new Date(normalized)

    if (Number.isNaN(date.getTime())) return '—'

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

export function getErrorMessage(error) {
    return error?.message || 'The inventory request failed.'
}

export function getAvailability(quantity, threshold = 5) {
    if (quantity === null || quantity === undefined) {
        return null
    }

    const count = Number(quantity)

    if (!Number.isSafeInteger(count) || count < 0) {
        return null
    }

    if (count === 0) return 'out_of_stock'
    if (count <= threshold) return 'low_stock'

    return 'in_stock'
}

export function createOperationKey() {
    if (!globalThis.crypto?.getRandomValues) {
        throw new Error('Secure operation identifiers are unavailable.')
    }

    const bytes = new Uint8Array(24)

    globalThis.crypto.getRandomValues(bytes)

    return Array.from(bytes, (byte) =>
        byte.toString(16).padStart(2, '0'),
    ).join('')
}

export function validateStockOperation({
    operation,
    quantity,
    reason,
    book,
}) {
    const allowed = [
        'restock',
        'increase',
        'decrease',
        'damage',
        'loss',
    ]

    if (!allowed.includes(operation)) {
        throw new Error('Select a valid stock operation.')
    }

    if (!/^\d+$/.test(String(quantity))) {
        throw new Error('Enter a positive whole-number quantity.')
    }

    const amount = Number(quantity)

    if (
        !Number.isSafeInteger(amount) ||
        amount < 1 ||
        amount > MAX_QUANTITY
    ) {
        throw new Error('The quantity is outside the supported range.')
    }

    const explanation = String(reason).trim()

    if (!explanation || explanation.length > 500) {
        throw new Error('Enter a reason of between 1 and 500 characters.')
    }

    const available = Number(book.availableQuantity)

    if (!Number.isSafeInteger(available) || available < 0) {
        throw new Error('Current stock could not be verified.')
    }

    const positive =
        operation === 'restock' || operation === 'increase'

    const delta = positive ? amount : -amount
    const resulting = available + delta

    if (resulting < 0) {
        throw new Error('The adjustment exceeds available stock.')
    }

    if (positive) {
        const tracked =
            BigInt(resulting) + BigInt(book.reservedQuantity)

        if (tracked > BigInt(MAX_QUANTITY)) {
            throw new Error(
                'The resulting stock exceeds the supported capacity.',
            )
        }
    }

    return {
        endpoint: operation === 'restock' ? 'restock' : 'adjust',
        body:
            operation === 'restock'
                ? {
                    quantity: amount,
                    reason: explanation,
                }
                : {
                    adjustment: delta,
                    type:
                        operation === 'damage' || operation === 'loss'
                            ? operation
                            : 'adjustment',
                    reason: explanation,
                },
        resulting,
        delta,
    }
}
