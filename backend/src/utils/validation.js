import { z } from 'zod';

export const emailSchema = z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.email());

export const nameSchema = z
    .string()
    .trim()
    .min(1)
    .max(100);

export const idSchema = z
    .union([
        z.string(),
        z.number().int().positive().max(
            Number.MAX_SAFE_INTEGER,
        ),
    ])
    .transform((value) => String(value))
    .refine(
        (value) =>
            /^[1-9][0-9]{0,19}$/u.test(value) &&
            value === value.trim() &&
            BigInt(value) <= 18446744073709551615n,
        'Invalid identifier.',
    );

export const phoneSchema = z
    .string()
    .trim()
    .min(7)
    .max(30)
    .refine(
        (value) => /^\+?[0-9 ()-]+$/u.test(value),
        'Invalid phone number.',
    )
    .transform(
        (value) => value.replace(/[ ()-]/g, ''),
    )
    .refine(
        (value) => /^\+?[0-9]{7,15}$/u.test(value),
        'Invalid phone number.',
    );

export const slugSchema = z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);

export function normalizeEmail(value) {
    return typeof value === 'string'
        ? value.trim().toLowerCase()
        : '';
}

export function isValidEmail(value) {
    return emailSchema.safeParse(value).success;
}

export function normalizePhone(value) {
    if (typeof value !== 'string') {
        return null;
    }

    const result = phoneSchema.safeParse(value);

    if (!result.success) {
        return null;
    }

    const phone = result.data;

    if (/^0[17][0-9]{8}$/u.test(phone)) {
        return `+254${phone.slice(1)}`;
    }

    if (/^254[17][0-9]{8}$/u.test(phone)) {
        return `+${phone}`;
    }

    return phone;
}

export function isValidPhone(value) {
    return normalizePhone(value) !== null;
}

export function isValidId(value) {
    return idSchema.safeParse(value).success;
}

export function normalizeId(value) {
    const result = idSchema.safeParse(value);

    return result.success
        ? result.data
        : null;
}

export function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : '';
}

export function normalizeOptionalText(value) {
    const text = normalizeText(value);

    return text || null;
}

export function isValidQuantity(value) {
    if (
        typeof value !== 'number' &&
        typeof value !== 'string'
    ) {
        return false;
    }

    if (
        typeof value === 'string' &&
        !/^[1-9][0-9]*$/u.test(value)
    ) {
        return false;
    }

    const quantity = Number(value);

    return (
        Number.isSafeInteger(quantity) &&
        quantity > 0
    );
}
