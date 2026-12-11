import {
    EDITABLE_SECTIONS,
    SETTINGS_FIELDS,
} from './settings.constants.js'

export function assertSection(section) {
    if (!EDITABLE_SECTIONS.includes(section)) {
        throw new Error('Unsupported settings section.')
    }

    return section
}

export function assertRevision(revision) {
    if (
        !Number.isInteger(revision) ||
        revision < 0 ||
        revision >= 4294967295
    ) {
        throw new Error('Invalid or exhausted settings revision.')
    }

    return revision
}

function parseHttps(value) {
    let url

    try {
        url = new URL(value)
    } catch {
        throw new Error('Enter a valid HTTPS URL.')
    }

    if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password
    ) {
        throw new Error('Enter a valid HTTPS URL.')
    }

    return url
}

function validateAsset(value) {
    if (
        /[\u0000-\u0020\\]/.test(value)
    ) {
        throw new Error('Invalid asset URL.')
    }

    if (
        value.startsWith('/') &&
        !value.startsWith('//') &&
        !value.includes('..') &&
        !/%(?:2e|2f|5c)/i.test(value)
    ) {
        return
    }

    parseHttps(value)
}

const SOCIAL_HOSTS = {
    instagram: ['instagram.com'],
    facebook: ['facebook.com'],
    youtube: ['youtube.com'],
    x: ['x.com', 'twitter.com'],
    linkedin: ['linkedin.com'],
    tiktok: ['tiktok.com'],
}

export function normalizeValues(section, values) {
    assertSection(section)

    const result = {}

    for (const field of SETTINGS_FIELDS[section]) {
        const value = String(values?.[field.key] ?? '').trim()

        if (field.required && !value) {
            throw new Error(`${field.label} is required.`)
        }

        if (
            field.maxLength &&
            value.length > field.maxLength
        ) {
            throw new Error(`${field.label} is too long.`)
        }

        if (!value && field.nullable) {
            result[field.key] = null
            continue
        }

        if (
            field.type === 'color' &&
            !/^#[0-9a-f]{6}$/i.test(value)
        ) {
            throw new Error(`${field.label} is invalid.`)
        }

        if (
            field.type === 'select' &&
            !field.options.some(([key]) => key === value)
        ) {
            throw new Error(`${field.label} is invalid.`)
        }

        if (
            field.type === 'email' &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
        ) {
            throw new Error('Enter a valid email address.')
        }

        if (
            field.type === 'tel' &&
            !/^\+?[0-9][0-9 ()-]{5,24}$/.test(value)
        ) {
            throw new Error('Enter a valid telephone number.')
        }

        if (field.key === 'displayTimezone') {
            try {
                new Intl.DateTimeFormat('en', {
                    timeZone: value,
                })
            } catch {
                throw new Error('Enter a valid IANA timezone.')
            }
        }

        if (
            field.key === 'logoUrl' ||
            field.key === 'faviconUrl'
        ) {
            validateAsset(value)
        }

        if (section === 'social') {
            const url = parseHttps(value)

            if (
                !SOCIAL_HOSTS[field.key].some(
                    (host) =>
                        url.hostname === host ||
                        url.hostname === `www.${host}`,
                )
            ) {
                throw new Error(
                    `${field.label} URL has an invalid hostname.`,
                )
            }
        }

        result[field.key] = field.type === 'color'
            ? value.toLowerCase()
            : value
    }

    return result
}

export function buildSettingsPayload(
    section,
    values,
    revision,
    reason,
) {
    const normalizedReason = String(reason ?? '').trim()

    if (
        !normalizedReason ||
        normalizedReason.length > 500
    ) {
        throw new Error(
            'Provide a change reason of 1 to 500 characters.',
        )
    }

    return {
        expectedRevision: assertRevision(revision),
        values: normalizeValues(section, values),
        reason: normalizedReason,
    }
}

export function validateSectionRecord(record, expectedSection) {
    if (
        !record ||
        record.section !== expectedSection ||
        !Number.isInteger(record.revision) ||
        record.revision < 0 ||
        record.revision > 4294967295 ||
        typeof record.persisted !== 'boolean' ||
        !record.values ||
        typeof record.values !== 'object' ||
        Array.isArray(record.values)
    ) {
        throw new Error('Invalid configuration response.')
    }

    for (const field of SETTINGS_FIELDS[expectedSection]) {
        if (!Object.hasOwn(record.values, field.key)) {
            throw new Error('Incomplete configuration response.')
        }

        const value = record.values[field.key]

        if (
            typeof value !== 'string' &&
            !(value === null && field.nullable)
        ) {
            throw new Error('Invalid configuration field.')
        }
    }

    normalizeValues(expectedSection, record.values)

    return record
}

export function validateConfiguration(data) {
    if (
        data?.schemaVersion !== 1 ||
        data.fixedCurrency !== 'KES' ||
        !Array.isArray(data.sections) ||
        !Array.isArray(data.directory) ||
        !data.capabilities
    ) {
        throw new Error('Unsupported configuration response.')
    }

    if (data.sections.length !== EDITABLE_SECTIONS.length) {
        throw new Error('Unexpected configuration section count.')
    }

    for (const section of EDITABLE_SECTIONS) {
        const records = data.sections.filter(
            (record) => record.section === section,
        )

        if (records.length !== 1) {
            throw new Error('Missing or duplicate configuration section.')
        }

        validateSectionRecord(records[0], section)
    }

    return data
}

export function formatSettingsDate(value) {
    if (!value) return 'Not recorded'

    const normalized = String(value).replace(' ', 'T')

    const date = new Date(
        /(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized)
            ? normalized
            : `${normalized}Z`,
    )

    if (Number.isNaN(date.getTime())) {
        return 'Invalid date'
    }

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}
