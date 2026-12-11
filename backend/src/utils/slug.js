export function generateSlug(value) {
    if (typeof value !== 'string') {
        return '';
    }

    return value
        .normalize('NFKD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .trim()
        .replace(/&/g, ' and ')
        .replace(/['’]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 180)
        .replace(/-+$/g, '');
}

export function isValidSlug(value) {
    return (
        typeof value === 'string' &&
        value.length > 0 &&
        value.length <= 180 &&
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(value) &&
        value === value.trim()
    );
}

export async function generateUniqueSlug(
    value,
    exists,
) {
    if (typeof exists !== 'function') {
        throw new TypeError(
            'A slug existence function is required.',
        );
    }

    const base = generateSlug(value);

    if (!base) {
        throw new TypeError(
            'Unable to generate a valid slug.',
        );
    }

    if (!(await exists(base))) {
        return base;
    }

    for (let counter = 2; counter <= 1000; counter += 1) {
        const suffix = `-${counter}`;

        const prefix = base
            .slice(0, 180 - suffix.length)
            .replace(/-+$/g, '');

        const slug = `${prefix}${suffix}`;

        if (!(await exists(slug))) {
            return slug;
        }
    }

    throw new Error(
        'Unable to generate a unique slug.',
    );
}
