import { appConfig } from '../config/env.js';

export function toDate(value) {
    if (
        value === null ||
        value === undefined ||
        value === '' ||
        typeof value === 'boolean'
    ) {
        return null;
    }

    let input = value;

    if (typeof input === 'string') {
        input = input.trim();

        // MySQL DATETIME values are stored in UTC.
        if (
            /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d{1,3})?$/u
                .test(input)
        ) {
            input = input.replace(' ', 'T') + 'Z';
        }

        // Reject ambiguous ISO timestamps without a timezone.
        if (
            /^\d{4}-\d{2}-\d{2}T/u.test(input) &&
            !/(?:Z|[+-]\d{2}:\d{2})$/iu.test(input)
        ) {
            return null;
        }
    }

    if (
        !(input instanceof Date) &&
        typeof input !== 'string' &&
        typeof input !== 'number'
    ) {
        return null;
    }

    const date = new Date(input);

    return Number.isNaN(date.getTime())
        ? null
        : date;
}

export function now() {
    return new Date();
}

export function toISOString(value = new Date()) {
    const date = toDate(value);

    return date
        ? date.toISOString()
        : null;
}

export function toMySQLDateTime(
    value = new Date(),
) {
    const date = toDate(value);

    if (!date) {
        return null;
    }

    return date
        .toISOString()
        .slice(0, 19)
        .replace('T', ' ');
}

export function toMySQLDate(
    value = new Date(),
) {
    const date = toDate(value);

    return date
        ? date.toISOString().slice(0, 10)
        : null;
}

function addMilliseconds(value, milliseconds) {
    const date = toDate(value);

    if (
        !date ||
        !Number.isFinite(milliseconds)
    ) {
        throw new TypeError('Invalid date or duration.');
    }

    const result = new Date(
        date.getTime() + milliseconds,
    );

    if (Number.isNaN(result.getTime())) {
        throw new RangeError('Date is outside the supported range.');
    }

    return result;
}

export function addMinutes(value, minutes) {
    return addMilliseconds(
        value,
        minutes * 60 * 1000,
    );
}

export function addHours(value, hours) {
    return addMilliseconds(
        value,
        hours * 60 * 60 * 1000,
    );
}

export function addDays(value, days) {
    return addMilliseconds(
        value,
        days * 24 * 60 * 60 * 1000,
    );
}

export function isExpired(value) {
    const date = toDate(value);

    return !date || date.getTime() <= Date.now();
}

export function isFutureDate(value) {
    const date = toDate(value);

    return Boolean(
        date && date.getTime() > Date.now(),
    );
}

export function formatDate(value) {
    const date = toDate(value);

    if (!date) {
        return null;
    }

    return new Intl.DateTimeFormat(
        appConfig.locale,
        {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            timeZone: appConfig.timezone,
        },
    ).format(date);
}

export function formatDateTime(value) {
    const date = toDate(value);

    if (!date) {
        return null;
    }

    return new Intl.DateTimeFormat(
        appConfig.locale,
        {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            timeZone: appConfig.timezone,
        },
    ).format(date);
}
