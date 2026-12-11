import {
    apiGet,
    USE_MOCK_DATA,
} from './api.js'

const SOCIAL_HOSTS = Object.freeze({
    instagram: ['instagram.com'],
    facebook: ['facebook.com'],
    youtube: ['youtube.com'],
    x: ['x.com', 'twitter.com'],
    linkedin: ['linkedin.com'],
    tiktok: ['tiktok.com'],
})

function assertObject(value) {
    if (
        !value ||
        typeof value !== 'object' ||
        Array.isArray(value)
    ) {
        throw new Error('Invalid public configuration.')
    }

    return value
}

function text(value, maximum, nullable = false) {
    if (value === null && nullable) {
        return null
    }

    if (
        typeof value !== 'string' ||
        value.length > maximum
    ) {
        throw new Error('Invalid public configuration value.')
    }

    return value
}

function httpsUrl(value) {
    if (value === null) return null

    text(value, 2048)

    const url = new URL(value)

    if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password
    ) {
        throw new Error('Unsafe public configuration URL.')
    }

    return url
}

function assetUrl(value) {
    if (value === null) return null

    text(value, 2048)

    if (/[\u0000-\u0020\\]/.test(value)) {
        throw new Error('Unsafe asset path.')
    }

    if (
        value.startsWith('/') &&
        !value.startsWith('//') &&
        !value.includes('..') &&
        !/%(?:2e|2f|5c)/i.test(value)
    ) {
        return value
    }

    httpsUrl(value)

    return value
}

function color(value) {
    if (
        typeof value !== 'string' ||
        !/^#[0-9a-f]{6}$/i.test(value)
    ) {
        throw new Error('Invalid brand colour.')
    }

    return value.toLowerCase()
}

function generalSection(value) {
    if (value === null) return null

    assertObject(value)

    const websiteName = text(value.websiteName, 150)

    if (!websiteName.trim()) {
        throw new Error('Invalid website name.')
    }

    const displayLanguage = value.displayLanguage

    if (!['en', 'sw'].includes(displayLanguage)) {
        throw new Error('Invalid display language.')
    }

    const displayTimezone = text(
        value.displayTimezone,
        64,
    )

    new Intl.DateTimeFormat('en', {
        timeZone: displayTimezone,
    })

    return {
        websiteName,
        websiteDescription: text(
            value.websiteDescription,
            1000,
        ),
        displayLanguage,
        displayTimezone,
    }
}

function brandingSection(value) {
    if (value === null) return null

    assertObject(value)

    return {
        logoUrl: assetUrl(value.logoUrl),
        faviconUrl: assetUrl(value.faviconUrl),
        primaryColor: color(value.primaryColor),
        accentColor: color(value.accentColor),
    }
}

function businessSection(value) {
    if (value === null) return null

    assertObject(value)

    const email = text(value.contactEmail, 254, true)
    const phone = text(value.contactPhone, 26, true)

    if (
        email !== null &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
        throw new Error('Invalid contact email.')
    }

    if (
        phone !== null &&
        !/^\+?[0-9][0-9 ()-]{5,24}$/.test(phone)
    ) {
        throw new Error('Invalid contact telephone.')
    }

    return {
        contactEmail: email,
        contactPhone: phone,
        businessAddress: text(
            value.businessAddress,
            1000,
        ),
        businessHours: text(
            value.businessHours,
            1000,
        ),
    }
}

function socialSection(value) {
    if (value === null) return null

    assertObject(value)

    return Object.fromEntries(
        Object.entries(SOCIAL_HOSTS).map(
            ([key, hosts]) => {
                const address = value[key]

                if (address === null) {
                    return [key, null]
                }

                const url = httpsUrl(address)

                if (
                    !hosts.some(
                        (host) =>
                            url.hostname === host ||
                            url.hostname === `www.${host}`,
                    )
                ) {
                    throw new Error('Invalid social profile URL.')
                }

                return [key, address]
            },
        ),
    )
}

export function normalizePublicSettings(payload) {
    assertObject(payload)

    if (
        payload.schemaVersion !== 1 ||
        payload.currency !== 'KES'
    ) {
        throw new Error('Unsupported website configuration.')
    }

    return {
        schemaVersion: 1,
        currency: 'KES',
        general: generalSection(payload.general),
        branding: brandingSection(payload.branding),
        business: businessSection(payload.business),
        social: socialSection(payload.social),
    }
}

export async function getWebsiteSettings(signal) {
    if (USE_MOCK_DATA) {
        return null
    }

    const payload = await apiGet(
        '/settings/configuration',
        {
            signal,
            withCredentials: false,
        },
    )

    return normalizePublicSettings(payload)
}
