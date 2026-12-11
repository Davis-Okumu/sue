import { z } from 'zod';

import { ApiError } from '../../utils/api-error.js';

import {
    SETTINGS_SECTIONS,
    SETTINGS_LIMITS,
} from './settings.constants.js';

const text = (maximum) =>
    z.string().trim().max(maximum);

const requiredText = (maximum) =>
    text(maximum).min(1);

const color = z.string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .transform((value) => value.toLowerCase());

const httpsUrl = z.string()
    .trim()
    .max(2048)
    .url()
    .refine((value) => {
        try {
            const url = new URL(value);

            return url.protocol === 'https:'
                && !url.username
                && !url.password;
        } catch {
            return false;
        }
    }, 'A valid HTTPS URL is required.');

const assetUrl = z.string()
    .trim()
    .max(2048)
    .refine((value) => {
        if (/[\u0000-\u0020\\]/.test(value)) {
            return false;
        }

        if (
            value.startsWith('/')
            && !value.startsWith('//')
        ) {
            return !value.includes('..')
                && !/%(?:2e|2f|5c)/i.test(value);
        }

        return httpsUrl.safeParse(value).success;
    }, 'Use an HTTPS URL or a safe local asset path.');

function socialUrl(hostnames) {
    return httpsUrl.refine((value) => {
        const hostname = new URL(value)
            .hostname.toLowerCase();

        return hostnames.some((host) =>
            hostname === host
            || hostname === `www.${host}`,
        );
    }, 'URL does not match the selected social platform.')
        .nullable();
}

const timezone = requiredText(64)
    .refine((value) => {
        try {
            new Intl.DateTimeFormat('en', {
                timeZone: value,
            });

            return true;
        } catch {
            return false;
        }
    }, 'Invalid timezone.');

export const sectionSchemas = Object.freeze({
    general: z.object({
        websiteName: requiredText(150),
        websiteDescription: text(1000),

        displayLanguage: z.enum([
            'en',
            'sw',
        ]),

        displayTimezone: timezone,
    }).strict(),

    branding: z.object({
        logoUrl: assetUrl.nullable(),
        faviconUrl: assetUrl.nullable(),
        primaryColor: color,
        accentColor: color,
    }).strict(),

    business: z.object({
        contactEmail: z.string()
            .trim()
            .email()
            .max(254)
            .nullable(),

        contactPhone: z.string()
            .trim()
            .regex(/^\+?[0-9][0-9 ()-]{5,24}$/)
            .nullable(),

        businessAddress: text(1000),
        businessHours: text(1000),
    }).strict(),

    social: z.object({
        instagram: socialUrl(['instagram.com']),
        facebook: socialUrl(['facebook.com']),
        youtube: socialUrl(['youtube.com']),
        x: socialUrl(['x.com', 'twitter.com']),
        linkedin: socialUrl(['linkedin.com']),
        tiktok: socialUrl(['tiktok.com']),
    }).strict(),
});

const sectionSchema = z.enum(SETTINGS_SECTIONS);

const updateSchema = z.object({
    expectedRevision: z.number()
        .int()
        .min(0)
        .max(SETTINGS_LIMITS.maximumRevision - 1),

    values: z.unknown(),

    reason: requiredText(
        SETTINGS_LIMITS.maximumReasonLength,
    ),
}).strict();

const emptySchema = z.object({}).strict();

const historySchema = z.object({
    section: sectionSchema.optional(),

    page: z.coerce.number()
        .int()
        .min(1)
        .max(SETTINGS_LIMITS.maximumHistoryPage)
        .default(1),

    limit: z.coerce.number()
        .int()
        .min(1)
        .max(SETTINGS_LIMITS.maximumHistoryLimit)
        .default(25),
}).strict();

export function validateStoredSettings(section, values) {
    if (!Object.hasOwn(sectionSchemas, section)) {
        throw new ApiError(
            404,
            'Settings section not found.',
            { code: 'SETTINGS_SECTION_NOT_FOUND' },
        );
    }

    const result = sectionSchemas[section].safeParse(values);

    if (!result.success) {
        throw new ApiError(
            500,
            'Stored website configuration is invalid.',
            { code: 'SETTINGS_STORED_DATA_INVALID' },
        );
    }

    return result.data;
}

function middleware(parser) {
    return (req, res, next) => {
        try {
            res.locals.settingsInput = parser(req);

            next();
        } catch (error) {
            next(
                error instanceof z.ZodError
                    ? ApiError.badRequest(
                        'Invalid website settings request.',
                        'SETTINGS_VALIDATION_FAILED',
                        error.issues,
                    )
                    : error,
            );
        }
    };
}

export const validateConfigurationList = middleware(
    (req) => {
        emptySchema.parse(req.params ?? {});
        emptySchema.parse(req.query ?? {});
        emptySchema.parse(req.body ?? {});

        return {};
    },
);

export const validateConfigurationSection = middleware(
    (req) => {
        emptySchema.parse(req.query ?? {});
        emptySchema.parse(req.body ?? {});

        return z.object({
            section: sectionSchema,
        }).strict().parse(req.params);
    },
);

export const validateConfigurationUpdate = middleware(
    (req) => {
        emptySchema.parse(req.query ?? {});

        const { section } = z.object({
            section: sectionSchema,
        }).strict().parse(req.params);

        const input = updateSchema.parse(req.body);

        return {
            section,
            expectedRevision: input.expectedRevision,
            reason: input.reason,
            values: sectionSchemas[section].parse(
                input.values,
            ),
        };
    },
);

export const validateConfigurationHistory = middleware(
    (req) => {
        emptySchema.parse(req.params ?? {});
        emptySchema.parse(req.body ?? {});

        return historySchema.parse(req.query ?? {});
    },
);
