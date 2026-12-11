import {
    ACCOUNT_STATUSES,
} from './account.constants.js'

export function assertAccountId(value) {
    const id = String(value ?? '')

    if (
        !/^[1-9][0-9]{0,19}$/.test(id) ||
        BigInt(id) > 18446744073709551615n
    ) {
        throw new Error('Invalid account identifier.')
    }

    return id
}

function requiredName(value, label) {
    const name = String(value ?? '').trim()

    if (!name || name.length > 100) {
        throw new Error(
            `${label} must contain between 1 and 100 characters.`,
        )
    }

    return name
}

export function validateCurrentPassword(value) {
    if (
        typeof value !== 'string' ||
        !value ||
        new TextEncoder().encode(value).length > 72
    ) {
        throw new Error('Enter your current password.')
    }

    return value
}

export function validateNewPassword(value, confirmation) {
    if (
        typeof value !== 'string' ||
        value.length < 12 ||
        new TextEncoder().encode(value).length > 72
    ) {
        throw new Error(
            'Use at least 12 characters and no more than 72 UTF-8 bytes.',
        )
    }

    if (value !== confirmation) {
        throw new Error('Passwords do not match.')
    }

    return value
}

export function buildProfilePayload(form) {
    return {
        firstName: requiredName(form.firstName, 'First name'),
        lastName: requiredName(form.lastName, 'Last name'),
    }
}

export function buildPasswordPayload(form) {
    const currentPassword =
        validateCurrentPassword(form.currentPassword)

    const newPassword = validateNewPassword(
        form.newPassword,
        form.confirmPassword,
    )

    if (currentPassword === newPassword) {
        throw new Error('Choose a different password.')
    }

    return {
        currentPassword,
        newPassword,
    }
}

export function buildAdministratorPayload(form) {
    const email = String(form.email ?? '')
        .trim()
        .toLowerCase()

    if (
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
        throw new Error('Enter a valid email address.')
    }

    return {
        ...buildProfilePayload(form),
        email,
        password: validateNewPassword(
            form.password,
            form.confirmPassword,
        ),
        currentPassword: validateCurrentPassword(
            form.currentPassword,
        ),
    }
}

export function buildStatusPayload(
    administrator,
    status,
    currentPassword,
) {
    if (
        !ACCOUNT_STATUSES.includes(status) ||
        !ACCOUNT_STATUSES.includes(administrator?.status) ||
        status === administrator.status
    ) {
        throw new Error('Invalid administrator status change.')
    }

    return {
        status,
        expectedStatus: administrator.status,
        currentPassword:
            validateCurrentPassword(currentPassword),
    }
}

export function normalizeAccountQuery(filters = {}) {
    const page = Number(filters.page ?? 1)
    const limit = Number(filters.limit ?? 25)

    if (
        !Number.isInteger(page) ||
        page < 1 ||
        page > 10000 ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 100
    ) {
        throw new Error('Invalid pagination.')
    }

    const query = { page, limit }

    if (filters.status) {
        if (!ACCOUNT_STATUSES.includes(filters.status)) {
            throw new Error('Invalid administrator status.')
        }

        query.status = filters.status
    }

    const search = String(filters.search ?? '').trim()

    if (search.length > 100) {
        throw new Error('Search is too long.')
    }

    if (search) {
        query.search = search
    }

    return query
}

export function formatAccountDate(value) {
    if (!value) {
        return 'Not recorded'
    }

    let input = String(value)

    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(input)) {
        input = input.replace(' ', 'T') + 'Z'
    }

    const date = new Date(input)

    if (Number.isNaN(date.getTime())) {
        return 'Unavailable'
    }

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

export function accountErrorMessage(error) {
    return typeof error?.message === 'string'
        ? error.message
        : 'The operation could not be completed.'
}
