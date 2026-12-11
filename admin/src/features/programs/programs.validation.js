export const PROGRAM_STATUSES = Object.freeze([
    'draft',
    'published',
    'coming_soon',
    'completed',
    'cancelled',
    'archived',
])

export const DELIVERY_FORMATS = Object.freeze([
    'online',
    'in_person',
    'hybrid',
])

export const PROGRAM_SORTS = Object.freeze([
    'newest',
    'oldest',
    'title_asc',
    'title_desc',
    'start_asc',
    'price_asc',
    'price_desc',
])

export const STATUS_TRANSITIONS = Object.freeze({
    draft: ['published', 'coming_soon', 'archived'],
    coming_soon: ['draft', 'published', 'cancelled', 'archived'],
    published: ['draft', 'completed', 'cancelled', 'archived'],
    completed: ['archived'],
    cancelled: ['archived'],
    archived: ['draft'],
})

export const TEXT_FIELDS = Object.freeze({
    title: 255,
    slug: 180,
    category: 150,
    shortDescription: 1000,
    description: 15000,
    facilitator: 255,
    imageUrl: 1000,
    location: 255,
})

export const PROTECTED_FIELDS = Object.freeze([
    'price',
    'currency',
    'startAt',
    'endAt',
    'deliveryFormat',
    'location',
])

export function validateProgramId(value) {
    const id = String(value ?? '')

    if (
        !/^[1-9]\d{0,19}$/.test(id) ||
        BigInt(id) > 18446744073709551615n
    ) {
        throw new Error('Invalid program identifier.')
    }

    return id
}

export function validateImageUrl(value) {
    if (value === null) return true

    if (
        typeof value !== 'string' ||
        value.length > 1000 ||
        /[\s\\\u0000-\u001f]/.test(value)
    ) {
        return false
    }

    if (value.startsWith('/')) {
        return !value.startsWith('//')
    }

    try {
        const url = new URL(value)

        return (
            ['http:', 'https:'].includes(url.protocol) &&
            !url.username &&
            !url.password
        )
    } catch {
        return false
    }
}

export function normalizeMoney(value) {
    const text = String(value).trim()

    if (!/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(text)) {
        throw new Error('Enter a valid non-negative price.')
    }

    const [whole, fraction = ''] = text.split('.')

    return `${whole}.${fraction.padEnd(2, '0')}`
}

export function parsePositiveInteger(value, label) {
    if (String(value).trim() === '') return null

    const number = Number(value)

    if (
        !/^\d+$/.test(String(value)) ||
        !Number.isInteger(number) ||
        number < 1 ||
        number > 4294967295
    ) {
        throw new Error(`${label} must be a positive whole number.`)
    }

    return number
}

export function parseContentArray(value, label) {
    let result

    try {
        result = JSON.parse(value)
    } catch {
        throw new Error(`${label} must contain valid JSON.`)
    }

    if (result === null) return null

    if (!Array.isArray(result) || result.length > 50) {
        throw new Error(`${label} must contain at most 50 entries.`)
    }

    return result.map((entry, index) => {
        if (typeof entry === 'string') {
            const text = entry.trim()

            if (!text || text.length > 2000) {
                throw new Error(`${label} entry ${index + 1} is invalid.`)
            }

            return text
        }

        if (
            !entry ||
            typeof entry !== 'object' ||
            Array.isArray(entry) ||
            Object.keys(entry).some(
                key => !['title', 'description', 'duration'].includes(key)
            )
        ) {
            throw new Error(`${label} entry ${index + 1} is invalid.`)
        }

        const item = {}

        for (const [key, max] of [
            ['title', 255],
            ['description', 2000],
            ['duration', 100],
        ]) {
            if (entry[key] === undefined && key !== 'title') continue

            if (
                typeof entry[key] !== 'string' ||
                entry[key].trim().length > max ||
                (key === 'title' && !entry[key].trim())
            ) {
                throw new Error(`${label} entry ${index + 1}: invalid ${key}.`)
            }

            item[key] = entry[key].trim()
        }

        return item
    })
}

export function parseSchedule(value) {
    if (!value) return null

    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) {
        throw new Error('Invalid program date and time.')
    }

    // Form times are explicitly interpreted in East Africa Time.
    const full = value.length === 16 ? `${value}:00` : value
    const date = new Date(`${full}+03:00`)

    if (!Number.isFinite(date.getTime())) {
        throw new Error('Invalid program date and time.')
    }

    const roundTrip = new Date(date.getTime() + 10800000)
        .toISOString().slice(0, 19)

    if (
        roundTrip !== full ||
        date.getUTCFullYear() < 1000 ||
        date.getUTCFullYear() > 9999
    ) {
        throw new Error('Invalid program date and time.')
    }

    return date.toISOString()
}

export function validateProgramForm(form) {
    const payload = {}
    const errors = {}

    for (const [field, max] of Object.entries(TEXT_FIELDS)) {
        const value = String(form[field] ?? '').trim()

        if (value.length > max) {
            errors[field] = `Maximum ${max} characters.`
        }

        if (field === 'title' && !value) {
            errors[field] = 'Program title is required.'
        }

        if (field === 'slug') {
            if (value && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
                errors[field] = 'Use lowercase letters, numbers and hyphens.'
            }

            if (value) payload.slug = value

            continue
        }

        payload[field] = value || null
    }

    if (!validateImageUrl(payload.imageUrl)) {
        errors.imageUrl = 'Enter a valid HTTP(S) or root-relative image URL.'
    }

    if (!DELIVERY_FORMATS.includes(form.deliveryFormat)) {
        errors.deliveryFormat = 'Select a delivery format.'
    }

    payload.deliveryFormat = form.deliveryFormat
    payload.currency = 'KES'

    const parsers = {
        price: () => normalizeMoney(form.price),
        capacity: () => parsePositiveInteger(form.capacity, 'Capacity'),
        durationMinutes: () => parsePositiveInteger(
            form.durationMinutes,
            'Duration'
        ),
        startAt: () => parseSchedule(form.startAt),
        endAt: () => parseSchedule(form.endAt),
        benefits: () => parseContentArray(form.benefits, 'Benefits'),
        curriculum: () => parseContentArray(form.curriculum, 'Curriculum'),
    }

    for (const [field, parser] of Object.entries(parsers)) {
        try {
            payload[field] = parser()
        } catch (error) {
            errors[field] = error.message
        }
    }

    if (
        payload.startAt &&
        payload.endAt &&
        payload.endAt < payload.startAt
    ) {
        errors.endAt = 'End time cannot precede start time.'
    }

    return {
        valid: Object.keys(errors).length === 0,
        errors,
        payload,
    }
}
