import { isDeepStrictEqual } from 'node:util';

import {
    withTransaction,
} from '../../config/database.js';

import { ApiError } from '../../utils/api-error.js';

import {
    SETTINGS_SCHEMA_VERSION,
    SETTINGS_SECTIONS,
    SETTINGS_DEFAULTS,
    SETTINGS_DIRECTORY,
    SETTINGS_CAPABILITIES,
    SETTINGS_LIMITS,
} from './settings.constants.js';

import {
    sectionSchemas,
    validateStoredSettings,
} from './settings.schema.js';

import {
    listStoredSettings,
    findStoredSettings,
    lockStoredSettings,
    insertStoredSettings,
    updateStoredSettings,
    insertSettingsHistory,
    listSettingsHistory,
} from './settings.repository.js';

function assertSection(section) {
    if (!SETTINGS_SECTIONS.includes(section)) {
        throw new ApiError(
            404,
            'Settings section not found.',
            { code: 'SETTINGS_SECTION_NOT_FOUND' },
        );
    }
}

function assertAdminId(value) {
    const id = String(value ?? '');

    if (
        !/^[1-9]\d{0,19}$/.test(id)
        || BigInt(id) > 18446744073709551615n
    ) {
        throw new ApiError(
            401,
            'Administrator identity is required.',
            { code: 'SETTINGS_ADMIN_REQUIRED' },
        );
    }

    return id;
}

function conflict() {
    return new ApiError(
        409,
        'Settings changed. Reload before saving again.',
        { code: 'SETTINGS_REVISION_CONFLICT' },
    );
}

function defaultSection(section) {
    assertSection(section);

    return {
        section,
        values: structuredClone(
            SETTINGS_DEFAULTS[section],
        ),
        revision: 0,
        updatedByAdminId: null,
        createdAt: null,
        updatedAt: null,
        persisted: false,
    };
}

function normalizeSection(section, record) {
    if (!record) {
        return defaultSection(section);
    }

    return {
        ...record,
        values: validateStoredSettings(
            section,
            record.values,
        ),
    };
}

export async function getConfiguration() {
    const stored = await listStoredSettings();

    const records = new Map(
        stored.map((record) => [
            record.section,
            record,
        ]),
    );

    return {
        schemaVersion: SETTINGS_SCHEMA_VERSION,

        sections: SETTINGS_SECTIONS.map(
            (section) => normalizeSection(
                section,
                records.get(section),
            ),
        ),

        directory: SETTINGS_DIRECTORY,
        capabilities: SETTINGS_CAPABILITIES,

        fixedCurrency: 'KES',
    };
}

export async function getConfigurationSection(section) {
    assertSection(section);

    return normalizeSection(
        section,
        await findStoredSettings(section),
    );
}

export async function saveConfigurationSection({
    section,
    values,
    expectedRevision,
    reason,
    adminId,
}) {
    assertSection(section);

    const actor = assertAdminId(adminId);

    const validation = sectionSchemas[section]
        .safeParse(values);

    if (!validation.success) {
        throw ApiError.badRequest(
            'Invalid settings values.',
            'SETTINGS_VALIDATION_FAILED',
            validation.error.issues,
        );
    }

    if (
        !Number.isInteger(expectedRevision)
        || expectedRevision < 0
        || expectedRevision >=
            SETTINGS_LIMITS.maximumRevision
    ) {
        throw conflict();
    }

    if (
        typeof reason !== 'string'
        || !reason.trim()
        || reason.trim().length >
            SETTINGS_LIMITS.maximumReasonLength
    ) {
        throw ApiError.badRequest(
            'A change reason is required.',
            'SETTINGS_REASON_REQUIRED',
        );
    }

    const nextValues = validation.data;

    try {
        return await withTransaction(async (tx) => {
            const stored = await lockStoredSettings(
                tx,
                section,
            );

            const current = normalizeSection(
                section,
                stored,
            );

            if (current.revision !== expectedRevision) {
                throw conflict();
            }

            if (
                stored
                && isDeepStrictEqual(
                    current.values,
                    nextValues,
                )
            ) {
                return {
                    ...current,
                    changed: false,
                };
            }

            const revision = expectedRevision + 1;

            const result = stored
                ? await updateStoredSettings(
                    tx,
                    section,
                    nextValues,
                    expectedRevision,
                    actor,
                )
                : await insertStoredSettings(
                    tx,
                    section,
                    nextValues,
                    actor,
                );

            if (result.affectedRows !== 1) {
                throw conflict();
            }

            await insertSettingsHistory(tx, {
                section,
                previousRevision: expectedRevision,
                revision,
                previousValues: stored
                    ? current.values
                    : null,
                values: nextValues,
                adminId: actor,
                reason: reason.trim(),
            });

            const updated = await lockStoredSettings(
                tx,
                section,
            );

            return {
                ...normalizeSection(section, updated),
                changed: true,
            };
        });
    } catch (error) {
        if (
            error?.code === 'ER_DUP_ENTRY'
            || error?.code === 'ER_LOCK_DEADLOCK'
        ) {
            throw conflict();
        }

        throw error;
    }
}

export async function getConfigurationHistory(input) {
    return listSettingsHistory(input);
}

/**
 * Explicit public projection.
 *
 * Only explicitly saved public settings are returned.
 * Unsaved sections retain storefront defaults.
 */
export async function getPublicConfiguration() {
    const configuration = await getConfiguration();

    const values = Object.fromEntries(
        configuration.sections
            .filter((record) => record.persisted)
            .map((record) => [
                record.section,
                record.values,
            ]),
    );

    return {
        schemaVersion: SETTINGS_SCHEMA_VERSION,

        general: values.general
            ? {
                websiteName: values.general.websiteName,
                websiteDescription:
                    values.general.websiteDescription,
                displayLanguage:
                    values.general.displayLanguage,
                displayTimezone:
                    values.general.displayTimezone,
            }
            : null,

        branding: values.branding
            ? {
                logoUrl: values.branding.logoUrl,
                faviconUrl: values.branding.faviconUrl,
                primaryColor: values.branding.primaryColor,
                accentColor: values.branding.accentColor,
            }
            : null,

        business: values.business
            ? {
                contactEmail: values.business.contactEmail,
                contactPhone: values.business.contactPhone,
                businessAddress:
                    values.business.businessAddress,
                businessHours:
                    values.business.businessHours,
            }
            : null,

        social: values.social
            ? {
                instagram: values.social.instagram,
                facebook: values.social.facebook,
                youtube: values.social.youtube,
                x: values.social.x,
                linkedin: values.social.linkedin,
                tiktok: values.social.tiktok,
            }
            : null,

        currency: 'KES',
    };
}
