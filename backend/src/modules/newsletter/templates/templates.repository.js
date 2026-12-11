import {
    queryOne,
    queryMany,
} from '../../../config/database.js';

import {
    parseStoredJson,
} from '../shared/newsletter.security.js';

const TEMPLATE_COLUMNS = `
    CAST(id AS CHAR) AS id,
    name,
    slug,
    description,
    category,
    status,
    revision,
    created_at,
    updated_at,
    archived_at
`;

const VERSION_COLUMNS = `
    CAST(id AS CHAR) AS id,
    CAST(template_id AS CHAR) AS template_id,
    version_number,
    status,
    revision,
    subject,
    preview_text,
    content_json,
    design_json,
    html_content,
    text_content,
    content_schema_version,
    renderer_version,
    content_hash,
    change_summary,
    published_at,
    superseded_at,
    created_at,
    updated_at
`;

export function serializeTemplate(row) {
    if (!row) return null;

    return {
        id: String(row.id),
        name: row.name,
        slug: row.slug,
        description: row.description,
        category: row.category,
        status: row.status,
        revision: Number(row.revision),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        archivedAt: row.archived_at,
    };
}

export function serializeVersion(row) {
    if (!row) return null;

    return {
        id: String(row.id),
        templateId: String(row.template_id),
        versionNumber: Number(row.version_number),
        status: row.status,
        revision: Number(row.revision),
        subject: row.subject,
        previewText: row.preview_text,
        content: parseStoredJson(row.content_json),
        design: parseStoredJson(row.design_json),
        html: row.html_content,
        text: row.text_content,
        contentSchemaVersion: row.content_schema_version,
        rendererVersion: row.renderer_version,
        contentHash: row.content_hash,
        changeSummary: row.change_summary,
        publishedAt: row.published_at,
        supersededAt: row.superseded_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

export async function listTemplates(filters) {
    const conditions = [];
    const values = [];

    if (filters.status) {
        conditions.push('status = ?');
        values.push(filters.status);
    }

    if (filters.category) {
        conditions.push('category = ?');
        values.push(filters.category);
    }

    if (filters.search) {
        conditions.push(
            '(LOCATE(?, name) > 0 OR LOCATE(?, slug) > 0)',
        );

        values.push(filters.search, filters.search);
    }

    const where = conditions.length
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

    const offset = (filters.page - 1) * filters.limit;

    const rows = await queryMany(`
        SELECT ${TEMPLATE_COLUMNS}
        FROM newsletter_templates
        ${where}
        ORDER BY updated_at DESC, id DESC
        LIMIT ? OFFSET ?
    `, [...values, filters.limit, offset]);

    const count = await queryOne(`
        SELECT COUNT(*) AS total
        FROM newsletter_templates
        ${where}
    `, values);

    const total = Number(count.total);

    return {
        items: rows.map(serializeTemplate),
        pagination: {
            page: filters.page,
            limit: filters.limit,
            total,
            totalPages: Math.ceil(total / filters.limit),
            hasPrevious: filters.page > 1,
            hasNext: offset + rows.length < total,
        },
    };
}

export async function findTemplate(id) {
    const row = await queryOne(`
        SELECT ${TEMPLATE_COLUMNS}
        FROM newsletter_templates
        WHERE id = ?
    `, [id]);

    return serializeTemplate(row);
}

export async function findVersions(id) {
    const rows = await queryMany(`
        SELECT ${VERSION_COLUMNS}
        FROM newsletter_template_versions
        WHERE template_id = ?
        ORDER BY version_number DESC
        LIMIT 100
    `, [id]);

    return rows.map(serializeVersion);
}

export async function lockTemplate(connection, id) {
    const rows = await connection.execute(`
        SELECT ${TEMPLATE_COLUMNS}
        FROM newsletter_templates
        WHERE id = ?
        FOR UPDATE
    `, [id]);

    return serializeTemplate(rows[0]);
}

export async function lockDraft(connection, id) {
    const rows = await connection.execute(`
        SELECT ${VERSION_COLUMNS}
        FROM newsletter_template_versions
        WHERE template_id = ?
          AND status = 'draft'
        FOR UPDATE
    `, [id]);

    return serializeVersion(rows[0]);
}

export async function findPublishedVersion(connection, id) {
    const rows = await connection.execute(`
        SELECT ${VERSION_COLUMNS}
        FROM newsletter_template_versions
        WHERE template_id = ?
          AND status = 'published'
        FOR UPDATE
    `, [id]);

    return serializeVersion(rows[0]);
}

export async function insertTemplate(connection, input, adminId) {
    await connection.execute(`
        INSERT INTO newsletter_templates (
            name,
            slug,
            description,
            category,
            created_by_admin_id,
            updated_by_admin_id
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `, [
        input.name,
        input.slug,
        input.description,
        input.category,
        adminId,
        adminId,
    ]);

    const rows = await connection.query(
        'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id',
    );

    return rows[0].id;
}

export async function insertDraft(
    connection,
    templateId,
    versionNumber,
    input,
    adminId,
) {
    await connection.execute(`
        INSERT INTO newsletter_template_versions (
            template_id,
            version_number,
            subject,
            preview_text,
            content_json,
            design_json,
            change_summary,
            created_by_admin_id,
            updated_by_admin_id
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
        templateId,
        versionNumber,
        input.subject,
        input.previewText,
        JSON.stringify(input.content),
        input.design === null
            ? null
            : JSON.stringify(input.design),
        input.changeSummary,
        adminId,
        adminId,
    ]);
}

export async function nextVersionNumber(connection, id) {
    const rows = await connection.execute(`
        SELECT COALESCE(MAX(version_number), 0) + 1 AS next
        FROM newsletter_template_versions
        WHERE template_id = ?
    `, [id]);

    return Number(rows[0].next);
}

export async function updateMetadata(connection, id, input, adminId) {
    await connection.execute(`
        UPDATE newsletter_templates
        SET name = ?,
            slug = ?,
            description = ?,
            category = ?,
            revision = revision + 1,
            updated_by_admin_id = ?
        WHERE id = ?
    `, [
        input.name,
        input.slug,
        input.description,
        input.category,
        adminId,
        id,
    ]);
}

export async function incrementTemplateRevision(
    connection,
    id,
    adminId,
) {
    await connection.execute(`
        UPDATE newsletter_templates
        SET revision = revision + 1,
            updated_by_admin_id = ?
        WHERE id = ?
    `, [adminId, id]);
}

export async function updateDraft(connection, draftId, input, adminId) {
    await connection.execute(`
        UPDATE newsletter_template_versions
        SET subject = ?,
            preview_text = ?,
            content_json = ?,
            design_json = ?,
            change_summary = ?,
            revision = revision + 1,
            updated_by_admin_id = ?,
            html_content = NULL,
            text_content = NULL,
            content_hash = NULL,
            renderer_version = NULL
        WHERE id = ?
          AND status = 'draft'
    `, [
        input.subject,
        input.previewText,
        JSON.stringify(input.content),
        input.design === null
            ? null
            : JSON.stringify(input.design),
        input.changeSummary,
        adminId,
        draftId,
    ]);
}

export async function publishDraft(
    connection,
    templateId,
    draftId,
    rendered,
    adminId,
) {
    await connection.execute(`
        UPDATE newsletter_template_versions
        SET status = 'superseded',
            superseded_at = UTC_TIMESTAMP(),
            revision = revision + 1
        WHERE template_id = ?
          AND status = 'published'
    `, [templateId]);

    await connection.execute(`
        UPDATE newsletter_template_versions
        SET status = 'published',
            html_content = ?,
            text_content = ?,
            content_hash = ?,
            renderer_version = ?,
            content_schema_version = ?,
            published_at = UTC_TIMESTAMP(),
            published_by_admin_id = ?,
            updated_by_admin_id = ?,
            revision = revision + 1
        WHERE id = ?
          AND template_id = ?
          AND status = 'draft'
    `, [
        rendered.html,
        rendered.text,
        rendered.contentHash,
        rendered.rendererVersion,
        rendered.contentSchemaVersion,
        adminId,
        adminId,
        draftId,
        templateId,
    ]);

    await connection.execute(`
        UPDATE newsletter_templates
        SET status = 'published',
            revision = revision + 1,
            updated_by_admin_id = ?
        WHERE id = ?
    `, [adminId, templateId]);
}

export async function archiveTemplate(connection, id, adminId) {
    await connection.execute(`
        UPDATE newsletter_templates
        SET status = 'archived',
            archived_at = UTC_TIMESTAMP(),
            archived_by_admin_id = ?,
            updated_by_admin_id = ?,
            revision = revision + 1
        WHERE id = ?
    `, [adminId, adminId, id]);
}

export async function deleteUnpublishedTemplate(connection, id) {
    const versions = await connection.execute(`
        SELECT COUNT(*) AS total
        FROM newsletter_template_versions
        WHERE template_id = ?
          AND status <> 'draft'
    `, [id]);

    const references = await connection.execute(`
        SELECT COUNT(*) AS total
        FROM newsletter_campaigns
        WHERE template_id = ?
    `, [id]);

    if (
        Number(versions[0].total) > 0
        || Number(references[0].total) > 0
    ) {
        return false;
    }

    await connection.execute(`
        DELETE FROM newsletter_template_versions
        WHERE template_id = ?
          AND status = 'draft'
    `, [id]);

    await connection.execute(`
        DELETE FROM newsletter_templates
        WHERE id = ?
          AND status = 'draft'
    `, [id]);

    return true;
}
