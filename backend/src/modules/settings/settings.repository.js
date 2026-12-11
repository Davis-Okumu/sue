import {
    queryOne,
    queryMany,
} from '../../config/database.js';

function decodeJson(value) {
    if (value == null) {
        return null;
    }

    return typeof value === 'string'
        ? JSON.parse(value)
        : value;
}

function mapSection(row) {
    if (!row) {
        return null;
    }

    return {
        section: row.section_key,
        values: decodeJson(row.settings_json),
        revision: Number(row.revision),
        updatedByAdminId:
            row.updated_by_admin_id == null
                ? null
                : String(row.updated_by_admin_id),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        persisted: true,
    };
}

const sectionColumns = `
    section_key,
    settings_json,
    revision,
    updated_by_admin_id,
    created_at,
    updated_at
`;

export async function listStoredSettings() {
    const rows = await queryMany(`
        SELECT ${sectionColumns}
        FROM website_settings
        ORDER BY section_key
    `);

    return rows.map(mapSection);
}

export async function findStoredSettings(section) {
    const row = await queryOne(`
        SELECT ${sectionColumns}
        FROM website_settings
        WHERE section_key = ?
    `, [section]);

    return mapSection(row);
}

export async function lockStoredSettings(tx, section) {
    const row = await tx.queryOne(`
        SELECT ${sectionColumns}
        FROM website_settings
        WHERE section_key = ?
        FOR UPDATE
    `, [section]);

    return mapSection(row);
}

export async function insertStoredSettings(
    tx,
    section,
    values,
    adminId,
) {
    return tx.execute(`
        INSERT INTO website_settings (
            section_key,
            settings_json,
            revision,
            updated_by_admin_id
        )
        VALUES (?, ?, 1, ?)
    `, [
        section,
        JSON.stringify(values),
        adminId,
    ]);
}

export async function updateStoredSettings(
    tx,
    section,
    values,
    expectedRevision,
    adminId,
) {
    return tx.execute(`
        UPDATE website_settings
        SET
            settings_json = ?,
            revision = revision + 1,
            updated_by_admin_id = ?
        WHERE section_key = ?
          AND revision = ?
    `, [
        JSON.stringify(values),
        adminId,
        section,
        expectedRevision,
    ]);
}

export async function insertSettingsHistory(
    tx,
    {
        section,
        previousRevision,
        revision,
        previousValues,
        values,
        adminId,
        reason,
    },
) {
    return tx.execute(`
        INSERT INTO website_settings_history (
            section_key,
            previous_revision,
            revision,
            previous_settings_json,
            settings_json,
            changed_by_admin_id,
            change_reason
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [
        section,
        previousRevision,
        revision,
        previousValues == null
            ? null
            : JSON.stringify(previousValues),
        JSON.stringify(values),
        adminId,
        reason,
    ]);
}

export async function listSettingsHistory({
    section,
    page,
    limit,
}) {
    const where = section
        ? 'WHERE section_key = ?'
        : '';

    const values = section
        ? [section]
        : [];

    const offset = (page - 1) * limit;

    const [rows, count] = await Promise.all([
        queryMany(`
            SELECT
                id,
                section_key,
                previous_revision,
                revision,
                previous_settings_json,
                settings_json,
                changed_by_admin_id,
                change_reason,
                created_at
            FROM website_settings_history
            ${where}
            ORDER BY id DESC
            LIMIT ? OFFSET ?
        `, [...values, limit, offset]),

        queryOne(`
            SELECT COUNT(*) AS total
            FROM website_settings_history
            ${where}
        `, values),
    ]);

    const total = Number(count?.total ?? 0);

    return {
        items: rows.map((row) => ({
            id: String(row.id),
            section: row.section_key,
            previousRevision: Number(
                row.previous_revision,
            ),
            revision: Number(row.revision),
            previousValues: decodeJson(
                row.previous_settings_json,
            ),
            values: decodeJson(row.settings_json),
            changedByAdminId:
                row.changed_by_admin_id == null
                    ? null
                    : String(row.changed_by_admin_id),
            reason: row.change_reason,
            createdAt: row.created_at,
        })),

        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
            hasPrevious: page > 1,
            hasNext: page * limit < total,
        },
    };
}
