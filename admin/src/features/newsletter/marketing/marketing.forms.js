import {
    assertMarketingRevision,
} from './marketing.utils.js';

export function requiredText(value, maximum, label) {
    const text = String(value ?? '').trim();

    if (!text || text.length > maximum) {
        throw new Error(
            `${label} must contain 1-${maximum} characters.`,
        );
    }

    return text;
}

export function optionalText(value, maximum, label) {
    const text = String(value ?? '').trim();

    if (text.length > maximum) {
        throw new Error(`${label} is too long.`);
    }

    return text || null;
}

export function normalizeSlug(value) {
    const slug = requiredText(value, 160, 'Slug');

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug)) {
        throw new Error(
            'Use lowercase letters, numbers and single hyphens.',
        );
    }

    return slug;
}

export function createSlug(value) {
    return String(value ?? '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/gu, '')
        .replace(/[^a-z0-9]+/gu, '-')
        .replace(/^-+|-+$/gu, '')
        .slice(0, 160)
        .replace(/-+$/u, '');
}

export function revisionPayload(revision) {
    if (revision > 4294967295) {
        throw new Error('Invalid record revision.');
    }

    return {
        expectedRevision: assertMarketingRevision(revision),
    };
}

export function metadataPayload(form) {
    return {
        name: requiredText(form.name, 150, 'Name'),
        slug: normalizeSlug(form.slug),
        description: optionalText(
            form.description,
            1000,
            'Description',
        ),
    };
}