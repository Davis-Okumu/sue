/* =========================================================
   SUE — SHARED CONTENT URL UTILITIES
========================================================= */

export const CONTENT_URL_LIMITS = Object.freeze({
    MAX_URL_LENGTH: 2048,
    MAX_EMAIL_LENGTH: 254,
    MIN_PHONE_DIGITS: 3,
    MAX_PHONE_DIGITS: 15,
});

const INTERNAL_VALIDATION_ORIGIN =
    'https://sue-content.invalid';

const UNSAFE_URL_CHARACTERS =
    /[\u0000-\u0020\u007f-\u009f\\]/u;

const UNSAFE_ENCODED_CHARACTERS =
    /%(?:0[0-9a-f]|1[0-9a-f]|7f|5c)/iu;

const INVALID_PERCENT_ENCODING =
    /%(?![0-9a-f]{2})/iu;

function normalizeMaximumLength(value) {
    if (!Number.isSafeInteger(value) || value <= 0) {
        return CONTENT_URL_LIMITS.MAX_URL_LENGTH;
    }

    return Math.min(
        value,
        CONTENT_URL_LIMITS.MAX_URL_LENGTH,
    );
}

export function containsUnsafeContentUrlCharacters(value) {
    if (typeof value !== 'string') {
        return true;
    }

    return (
        UNSAFE_URL_CHARACTERS.test(value)
        || UNSAFE_ENCODED_CHARACTERS.test(value)
        || INVALID_PERCENT_ENCODING.test(value)
    );
}

export function normalizeContentUrlInput(
    value,
    {
        maxLength = CONTENT_URL_LIMITS.MAX_URL_LENGTH,
    } = {},
) {
    if (typeof value !== 'string') {
        return null;
    }

    if (/[\u0000-\u001f\u007f-\u009f\\]/u.test(value)) {
        return null;
    }

    const source = value.trim();

    if (
        !source
        || source.length > normalizeMaximumLength(maxLength)
        || containsUnsafeContentUrlCharacters(source)
    ) {
        return null;
    }

    return source;
}

export function hasUnsafeContentPathPrefix(value) {
    if (typeof value !== 'string') {
        return true;
    }

    return (
        value.startsWith('//')
        || /^\/(?:%2f|%5c)/iu.test(value)
    );
}

export function normalizeContentInternalUrl(
    value,
    {
        allowFragment = true,
        maxLength = CONTENT_URL_LIMITS.MAX_URL_LENGTH,
    } = {},
) {
    const source = normalizeContentUrlInput(
        value,
        { maxLength },
    );

    if (!source) {
        return null;
    }

    if (source.startsWith('#')) {
        return allowFragment && source.length > 1
            ? source
            : null;
    }

    if (
        !source.startsWith('/')
        || hasUnsafeContentPathPrefix(source)
    ) {
        return null;
    }

    try {
        const parsed = new URL(
            source,
            INTERNAL_VALIDATION_ORIGIN,
        );

        if (
            parsed.origin !== INTERNAL_VALIDATION_ORIGIN
            || parsed.username
            || parsed.password
        ) {
            return null;
        }

        const normalized =
            parsed.pathname
            + parsed.search
            + parsed.hash;

        if (
            normalized.length >
                normalizeMaximumLength(maxLength)
            || hasUnsafeContentPathPrefix(normalized)
            || containsUnsafeContentUrlCharacters(normalized)
        ) {
            return null;
        }

        return normalized;
    } catch {
        return null;
    }
}

export function normalizeContentExternalUrl(
    value,
    {
        httpsOnly = false,
        maxLength = CONTENT_URL_LIMITS.MAX_URL_LENGTH,
    } = {},
) {
    const source = normalizeContentUrlInput(
        value,
        { maxLength },
    );

    if (!source) {
        return null;
    }

    const pattern = httpsOnly
        ? /^https:\/\//iu
        : /^https?:\/\//iu;

    if (!pattern.test(source)) {
        return null;
    }

    try {
        const parsed = new URL(source);

        const protocols = httpsOnly
            ? ['https:']
            : ['http:', 'https:'];

        if (
            !protocols.includes(parsed.protocol)
            || !parsed.hostname
            || parsed.username
            || parsed.password
            || parsed.href.length >
                normalizeMaximumLength(maxLength)
            || containsUnsafeContentUrlCharacters(parsed.href)
        ) {
            return null;
        }

        return parsed.href;
    } catch {
        return null;
    }
}

export function normalizeContentEmail(value) {
    if (typeof value !== 'string') {
        return null;
    }

    if (/[\u0000-\u001f\u007f-\u009f]/u.test(value)) {
        return null;
    }

    const email = value.trim();

    if (
        !email
        || email.length > CONTENT_URL_LIMITS.MAX_EMAIL_LENGTH
    ) {
        return null;
    }

    const parts = email.split('@');

    if (parts.length !== 2) {
        return null;
    }

    const [localPart, domain] = parts;

    if (
        !localPart
        || localPart.length > 64
        || localPart.startsWith('.')
        || localPart.endsWith('.')
        || localPart.includes('..')
        || !/^[a-z0-9.!'*+_=-]+$/iu.test(localPart)
    ) {
        return null;
    }

    const labels = domain.split('.');

    if (labels.length < 2) {
        return null;
    }

    if (!labels.every((label) => (
        label.length >= 1
        && label.length <= 63
        && /^[a-z0-9-]+$/iu.test(label)
        && !label.startsWith('-')
        && !label.endsWith('-')
    ))) {
        return null;
    }

    return `${localPart}@${domain.toLowerCase()}`;
}

export function normalizeContentTelephone(value) {
    if (typeof value !== 'string') {
        return null;
    }

    if (/[\u0000-\u001f\u007f-\u009f]/u.test(value)) {
        return null;
    }

    const phone = value.trim();

    if (
        !phone
        || phone.length > 64
        || !/^\+?[0-9(). -]+$/u.test(phone)
    ) {
        return null;
    }

    const normalized = phone.replace(/[(). -]/gu, '');

    return /^\+?[0-9]{3,15}$/u.test(normalized)
        ? normalized
        : null;
}

export function normalizeContentContactUrl(value) {
    const source = normalizeContentUrlInput(value);

    if (!source) {
        return null;
    }

    if (/^mailto:/iu.test(source)) {
        const email = normalizeContentEmail(source.slice(7));

        return email ? `mailto:${email}` : null;
    }

    if (/^tel:/iu.test(source)) {
        const phone = normalizeContentTelephone(source.slice(4));

        return phone ? `tel:${phone}` : null;
    }

    return null;
}

export function normalizeContentUrl(
    value,
    {
        allowInternal = true,
        allowExternal = true,
        allowFragment = true,
        allowContact = false,
        httpsOnly = false,
        maxLength = CONTENT_URL_LIMITS.MAX_URL_LENGTH,
    } = {},
) {
    if (allowInternal) {
        const internal = normalizeContentInternalUrl(
            value,
            { allowFragment, maxLength },
        );

        if (internal) {
            return internal;
        }
    }

    if (allowExternal) {
        const external = normalizeContentExternalUrl(
            value,
            { httpsOnly, maxLength },
        );

        if (external) {
            return external;
        }
    }

    if (allowContact) {
        const source = normalizeContentUrlInput(
            value,
            { maxLength },
        );

        return source
            ? normalizeContentContactUrl(source)
            : null;
    }

    return null;
}

export function isExternalContentUrl(value) {
    return normalizeContentExternalUrl(value) !== null;
}

export default Object.freeze({
    CONTENT_URL_LIMITS,
    containsUnsafeContentUrlCharacters,
    normalizeContentUrlInput,
    hasUnsafeContentPathPrefix,
    normalizeContentInternalUrl,
    normalizeContentExternalUrl,
    normalizeContentEmail,
    normalizeContentTelephone,
    normalizeContentContactUrl,
    normalizeContentUrl,
    isExternalContentUrl,
});
