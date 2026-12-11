import {
    DEFAULT_MARKETING_TIMEZONE,
    MARKETING_RESTRICTIONS,
    MARKETING_RESTRICTION_MESSAGE,
} from './marketing.constants.js';

const MAX_UNSIGNED_ID = 18446744073709551615n;

export function assertMarketingId(value) {
    const id = String(value ?? '');

    if (
        !/^[1-9]\d{0,19}$/u.test(id)
        || BigInt(id) > MAX_UNSIGNED_ID
    ) {
        throw new TypeError('Invalid marketing identifier.');
    }

    return id;
}

export function assertMarketingPayload(value) {
    if (
        !value
        || typeof value !== 'object'
        || Array.isArray(value)
    ) {
        throw new TypeError(
            'A marketing request object is required.',
        );
    }

    return value;
}

export function assertMarketingRevision(value) {
    if (
        !Number.isSafeInteger(value)
        || value < 1
    ) {
        throw new TypeError(
            'A valid record revision is required.',
        );
    }

    return value;
}

export function normalizeMarketingQuery(query = {}) {
    assertMarketingPayload(query);

    return Object.fromEntries(
        Object.entries(query).filter(
            ([, value]) =>
                value !== undefined
                && value !== null
                && value !== '',
        ),
    );
}

export function formatMarketingStatus(value) {
    if (!value) return 'Unknown';

    return String(value)
        .replaceAll('_', ' ')
        .replace(/\b\w/gu, letter =>
            letter.toUpperCase(),
        );
}

export function formatMarketingDate(
    value,
    timezone = DEFAULT_MARKETING_TIMEZONE,
) {
    if (!value) return 'Not available';

    const normalized =
        typeof value === 'string'
        && /^\d{4}-\d{2}-\d{2} /u.test(value)
            ? `${value.replace(' ', 'T')}Z`
            : value;

    const date = new Date(normalized);

    if (!Number.isFinite(date.getTime())) {
        return 'Invalid date';
    }

    try {
        return new Intl.DateTimeFormat('en-KE', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: timezone,
        }).format(date);
    } catch {
        return date.toISOString();
    }
}

export function formatMarketingCount(value) {
    if (
        value === null
        || value === undefined
        || value === ''
    ) {
        return 'Not available';
    }

    const count = Number(value);

    if (
        !Number.isSafeInteger(count)
        || count < 0
    ) {
        return 'Not available';
    }

    return new Intl.NumberFormat('en-KE')
        .format(count);
}

export function formatMarketingPercentage(value) {
    if (
        value === null
        || value === undefined
        || value === ''
    ) {
        return 'Not available';
    }

    const percentage = Number(value);

    if (
        !Number.isFinite(percentage)
        || percentage < 0
        || percentage > 100
    ) {
        return 'Not available';
    }

    return `${percentage.toFixed(1)}%`;
}

export function getMarketingErrorMessage(error) {
    if (error?.name === 'AbortError') {
        return 'The request was cancelled.';
    }

    if (
        error?.code === 'MARKETING_OPERATION_DISABLED'
    ) {
        return MARKETING_RESTRICTION_MESSAGE;
    }

    if (error?.status === 409) {
        return 'This record may have changed. '
            + 'Refresh before continuing.';
    }

    if (error?.status === 503) {
        return 'This marketing service is '
            + 'currently unavailable.';
    }

    return typeof error?.message === 'string'
        && error.message.trim()
        ? error.message
        : 'The marketing request could not be completed.';
}

export function assertMarketingOperation(operation) {
    if (
        !Object.hasOwn(
            MARKETING_RESTRICTIONS,
            operation,
        )
        || MARKETING_RESTRICTIONS[operation] !== true
    ) {
        const error = new Error(
            MARKETING_RESTRICTION_MESSAGE,
        );

        error.code = 'MARKETING_OPERATION_DISABLED';

        throw error;
    }
}

export function getMarketingRestrictions() {
    return {
        source: 'local-development-configuration',
        serverVerified: false,
        ...MARKETING_RESTRICTIONS,
    };
}