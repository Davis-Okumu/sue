export function formatCount(value) {
    if (!Number.isSafeInteger(value) || value < 0) {
        return 'Unavailable'
    }

    return new Intl.NumberFormat('en-KE').format(value)
}

export function formatDate(value) {
    if (!value || typeof value !== 'string') {
        return 'Not recorded'
    }

    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(value)
        ? `${value.replace(' ', 'T')}Z`
        : value

    const date = new Date(normalized)

    if (Number.isNaN(date.getTime())) {
        return 'Unavailable'
    }

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

export function formatMoney(value, currency) {
    if (
        typeof value !== 'string'
        || !/^\d+(?:\.\d{1,2})?$/.test(value)
        || !/^[A-Z]{3}$/.test(currency ?? '')
    ) {
        return 'Unavailable'
    }

    const [whole, fraction = ''] = value.split('.')

    return `${currency} ${
        new Intl.NumberFormat('en-KE').format(BigInt(whole))
    }.${fraction.padEnd(2, '0')}`
}

export function formatStatus(value) {
    if (typeof value !== 'string' || !value) {
        return 'Unavailable'
    }

    return value
        .replaceAll('_', ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function customerError(error) {
    if (error?.code === 'CUSTOMER_STATUS_CONFLICT') {
        return 'The account status has changed. Refresh the profile before trying again.'
    }

    if (error?.code === 'CUSTOMER_AUTH_VERSION_EXHAUSTED') {
        return 'The account authentication version cannot be updated.'
    }

    if (error?.status === 404) {
        return 'The customer record could not be found.'
    }

    if (error?.status === 403) {
        return 'You are not authorized to perform this operation.'
    }

    return error?.message || 'Unable to complete the customer operation.'
}

export function assertObject(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error('Invalid customer API response.')
    }

    return value
}

export function assertCollection(value) {
    assertObject(value)

    if (
        !Array.isArray(value.items)
        || !value.pagination
        || !Number.isSafeInteger(value.pagination.total)
        || value.pagination.total < 0
        || !Number.isInteger(value.pagination.page)
        || !Number.isInteger(value.pagination.limit)
    ) {
        throw new Error('Invalid customer collection response.')
    }

    return value
}

export function assertProfile(value, expectedId) {
    assertObject(value)

    if (
        value.id !== expectedId
        || !['active', 'inactive', 'suspended'].includes(value.status)
        || typeof value.email !== 'string'
    ) {
        throw new Error('Invalid customer profile response.')
    }

    return value
}