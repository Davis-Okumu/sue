import {
    STATUS_TRANSITIONS,
    PROTECTED_FIELDS,
    validateProgramForm,
} from './programs.validation.js'

export const DEFAULT_FILTERS = Object.freeze({
    search: '',
    category: '',
    status: '',
    deliveryFormat: '',
    featured: '',
    registrationOpen: '',
    sort: 'newest',
    page: 1,
    limit: 25,
})

export function label(value) {
    if (value === null || value === undefined || value === '') {
        return 'Not specified'
    }

    return String(value)
        .replaceAll('_', ' ')
        .replace(/\b\w/g, character => character.toUpperCase())
}

export function count(value) {
    return Number.isSafeInteger(value) && value >= 0
        ? value.toLocaleString('en-KE')
        : 'Unavailable'
}

export function money(value, currency = 'KES') {
    if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(String(value))) {
        return 'Unavailable'
    }

    const [whole, fraction = ''] = String(value).split('.')

    if (BigInt(whole) === 0n && Number(fraction) === 0) {
        return 'Free'
    }

    return `${currency} ${BigInt(whole).toLocaleString('en-KE')}.${fraction.padEnd(2, '0')}`
}

export function parseServerDate(value) {
    if (!value) return null

    const text = String(value).replace(' ', 'T')
    const normalized = /(?:Z|[+-]\d{2}:\d{2})$/i.test(text)
        ? text
        : `${text}Z`

    const date = new Date(normalized)

    return Number.isFinite(date.getTime()) ? date : null
}

export function formatDate(value) {
    if (!value) return 'Not scheduled'

    const date = parseServerDate(value)

    return date
        ? new Intl.DateTimeFormat('en-KE', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'Africa/Nairobi',
        }).format(date)
        : 'Unavailable'
}

export function toFormDate(value) {
    const date = parseServerDate(value)

    if (!date) return ''

    return new Date(date.getTime() + 10800000)
        .toISOString()
        .slice(0, 19)
}

export function activeRegistrations(program) {
    const pending = program?.registrations?.pending
    const confirmed = program?.registrations?.confirmed

    if (
        !Number.isSafeInteger(pending) ||
        !Number.isSafeInteger(confirmed)
    ) {
        return null
    }

    return pending + confirmed
}

export function isEditable(program) {
    return ['draft', 'coming_soon', 'published'].includes(program?.status)
}

export function allowedStatuses(program) {
    const active = activeRegistrations(program)

    return (STATUS_TRANSITIONS[program?.status] ?? []).filter(status => {
        if (
            ['draft', 'completed', 'cancelled', 'archived'].includes(status) &&
            active !== 0
        ) {
            return false
        }

        if (
            program.status === 'archived' &&
            status === 'draft' &&
            program.registrations?.total !== 0
        ) {
            return false
        }

        return true
    })
}

export function publicationIssue(program) {
    if (!program?.title || !program?.slug || !program?.description?.trim()) {
        return 'A title, slug and description are required.'
    }

    if (
        ['in_person', 'hybrid'].includes(program.deliveryFormat) &&
        !program.location?.trim()
    ) {
        return 'A location is required for this delivery format.'
    }

    return ''
}

export function registrationIssue(program) {
    if (program?.status !== 'published') {
        return 'Only published programs can accept registrations.'
    }

    const issue = publicationIssue(program)

    if (issue) return issue

    for (const value of [program.startAt, program.endAt]) {
        if (!value) continue

        const date = parseServerDate(value)

        if (!date || date.getTime() <= Date.now()) {
            return 'The program has started, ended or has an invalid schedule.'
        }
    }

    if (
        program.capacity !== null &&
        (
            !Number.isSafeInteger(program.occupiedSlots) ||
            program.occupiedSlots >= program.capacity
        )
    ) {
        return 'The program has reached capacity or capacity is unavailable.'
    }

    return ''
}

export function createForm(program = null) {
    return {
        title: program?.title ?? '',
        slug: program?.slug ?? '',
        category: program?.category ?? '',
        shortDescription: program?.shortDescription ?? '',
        description: program?.description ?? '',
        facilitator: program?.facilitator ?? '',
        imageUrl: program?.imageUrl ?? '',
        deliveryFormat: program?.deliveryFormat ?? 'online',
        location: program?.location ?? '',
        durationMinutes: program?.durationMinutes ?? '',
        startAt: toFormDate(program?.startAt),
        endAt: toFormDate(program?.endAt),
        price: program?.priceDecimal ?? '0.00',
        capacity: program?.capacity ?? '',
        benefits: JSON.stringify(program?.benefits ?? [], null, 2),
        curriculum: JSON.stringify(program?.curriculum ?? [], null, 2),
    }
}

export function buildUpdatePayload(program, form, normalized) {
    const original = createForm(program)
    const result = {}

    for (const [key, value] of Object.entries(normalized)) {
        if (key === 'currency') continue

        if (String(form[key]) !== String(original[key])) {
            result[key] = value
        }
    }

    if (activeRegistrations(program) !== 0) {
        for (const key of PROTECTED_FIELDS) {
            delete result[key]
        }
    }

    return result
}

export function errorMessage(error) {
    const message = error?.message || 'The request could not be completed.'
    const requestId = error?.requestId

    return requestId
        ? `${message} (Request: ${requestId})`
        : message
}

export function initialValidation(program) {
    return validateProgramForm(createForm(program))
}
