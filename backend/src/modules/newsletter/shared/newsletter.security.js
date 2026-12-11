import { createHash } from 'node:crypto';

export function escapeHtml(value) {
    return String(value ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

export function isUnsignedId(value) {
    const input = String(value ?? '');

    return /^[1-9]\d{0,19}$/.test(input)
        && BigInt(input) <= 18446744073709551615n;
}

export function isSafeHttpsUrl(value) {
    if (
        typeof value !== 'string'
        || value.length > 2048
        || /[\u0000-\u0020\u007f]/.test(value)
    ) {
        return false;
    }

    try {
        const url = new URL(value);

        return url.protocol === 'https:'
            && !url.username
            && !url.password
            && Boolean(url.hostname);
    } catch {
        return false;
    }
}

export function canonicalize(value) {
    if (Array.isArray(value)) {
        return value.map(canonicalize);
    }

    if (value !== null && typeof value === 'object') {
        return Object.fromEntries(
            Object.keys(value)
                .sort()
                .map((key) => [
                    key,
                    canonicalize(value[key]),
                ]),
        );
    }

    return value;
}

export function hashContent(value) {
    return createHash('sha256')
        .update(JSON.stringify(canonicalize(value)), 'utf8')
        .digest('hex');
}

export function parseStoredJson(value) {
    if (value === null || value === undefined) {
        return null;
    }

    return typeof value === 'string'
        ? JSON.parse(value)
        : value;
}

export function normalizeSlug(value) {
    return String(value)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 160);
}
