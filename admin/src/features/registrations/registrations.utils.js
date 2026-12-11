export function formatLabel(value) {
    if (!value) return 'Unavailable'

    return String(value)
        .replaceAll('_', ' ')
        .replace(/\b\w/g, (character) => character.toUpperCase())
}

export function formatCount(value) {
    if (!Number.isSafeInteger(value) || value < 0) {
        return 'Unavailable'
    }

    return new Intl.NumberFormat('en-KE').format(value)
}

export function formatMoney(amount, currency) {
    const value = String(amount ?? '')

    if (!/^\d+(?:\.\d{1,2})?$/.test(value)) {
        return 'Unavailable'
    }

    if (!/^[A-Z]{3}$/.test(currency ?? '')) {
        return 'Unavailable'
    }

    const [whole, decimal = ''] = value.split('.')

    return `${currency} ${BigInt(whole).toLocaleString('en-KE')}.${decimal.padEnd(2, '0')}`
}

export function parseUtcDate(value) {
    if (!value) return null

    const raw = String(value)

    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(raw)
        ? raw.replace(' ', 'T') + 'Z'
        : raw

    const date = new Date(normalized)

    return Number.isNaN(date.getTime()) ? null : date
}

export function formatDate(value) {
    if (!value) return 'Not specified'

    const date = parseUtcDate(value)

    if (!date) return 'Unavailable'

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

export function errorMessage(error) {
    const messages = {
        REGISTRATION_PAYMENT_REVIEW_REQUIRED:
            'Payment records require lifecycle review before this action.',
        REGISTRATION_SETTLEMENT_UNAVAILABLE:
            'Verified live settlement is not available.',
        REGISTRATION_TRANSITION_INVALID:
            'This registration no longer supports the requested transition.',
        REGISTRATION_CONCURRENT_CHANGE:
            'The registration changed. Refresh its details.',
        PROGRAM_CONFIRMATION_UNAVAILABLE:
            'The program is not eligible for confirmation.',
        PROGRAM_NOT_COMPLETED:
            'The program must be completed first.',
        REGISTRATION_CUSTOMER_INACTIVE:
            'The participant account is not active.',
        PROGRAM_CAPACITY_EXCEEDED:
            'The program capacity has been exceeded.',
    }

    return messages[error?.code]
        ?? error?.message
        ?? 'The registration request failed.'
}

export function getActionEligibility(registration, paymentHistory) {
    const unavailable = {
        confirm: false,
        complete: false,
        cancel: false,
        reason: 'Current registration and complete payment history are required.',
    }

    if (
        !registration ||
        paymentHistory?.registrationId !== registration.id ||
        !Array.isArray(paymentHistory.items) ||
        paymentHistory.pagination?.total !== paymentHistory.items.length
    ) {
        return unavailable
    }

    const safePaymentStatus = ['unpaid', 'failed'].includes(
        registration.paymentStatus,
    )

    const safePayments = paymentHistory.items.every(
        (payment) => ['failed', 'cancelled'].includes(payment.status),
    )

    if (!safePaymentStatus || !safePayments) {
        return {
            ...unavailable,
            reason: 'Unresolved payment records prevent registration changes.',
        }
    }

    const free = /^0(?:\.0{1,2})?$/.test(registration.amount)

    const end = parseUtcDate(registration.program?.endAt)

    const notEnded = !registration.program?.endAt
        || Boolean(end && end.getTime() > Date.now())

    const confirm =
        registration.status === 'pending' &&
        registration.program?.status === 'published' &&
        notEnded &&
        registration.customer?.status === 'active' &&
        registration.capacity?.isOverCapacity === false &&
        free

    const complete =
        registration.status === 'confirmed' &&
        registration.program?.status === 'completed' &&
        free

    const cancel = ['pending', 'confirmed'].includes(
        registration.status,
    )

    let reason = ''

    if (!free) {
        reason = 'Paid confirmation and completion require verified live settlement.'
    } else if (
        registration.status === 'confirmed' &&
        registration.program?.status !== 'completed'
    ) {
        reason = 'Completion requires a completed program. The current backend lifecycle has a circular dependency.'
    } else if (!confirm && !complete && !cancel) {
        reason = 'No supported registration action is currently available.'
    }

    return { confirm, complete, cancel, reason }
}
