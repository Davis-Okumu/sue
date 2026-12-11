import {
    queryOne,
    queryMany,
} from '../../../config/database.js';

import {
    randomUUID,
} from 'node:crypto';

import {
    parseStoredJson,
} from '../shared/newsletter.security.js';

const CAMPAIGN_COLUMNS = `
    CAST(id AS CHAR) AS id,
    campaign_key,
    name,
    description,
    campaign_type,
    status,
    revision,
    CAST(template_id AS CHAR) AS template_id,
    CAST(template_version_id AS CHAR) AS template_version_id,
    subject,
    preview_text,
    content_json,
    design_json,
    content_schema_version,
    sender_name,
    sender_email,
    reply_to_email,
    audience_type,
    CAST(segment_id AS CHAR) AS segment_id,
    delivery_mode,
    scheduled_at,
    schedule_timezone,
    approved_at,
    queued_at,
    sending_started_at,
    completed_at,
    failed_at,
    cancelled_at,
    failure_code,
    cancellation_reason,
    created_at,
    updated_at
`;

function serializeCampaign(row) {
    if (!row) return null;

    return {
        id: String(row.id),
        campaignKey: row.campaign_key,
        name: row.name,
        description: row.description,
        campaignType: row.campaign_type,
        status: row.status,
        revision: Number(row.revision),

        templateId: row.template_id ?? null,
        templateVersionId: row.template_version_id ?? null,

        subject: row.subject,
        previewText: row.preview_text,
        content: parseStoredJson(row.content_json),
        design: parseStoredJson(row.design_json),

        contentSchemaVersion:
            Number(row.content_schema_version),

        senderName: row.sender_name,
        senderEmail: row.sender_email,
        replyToEmail: row.reply_to_email,

        audienceType: row.audience_type,
        segmentId: row.segment_id ?? null,

        deliveryMode: row.delivery_mode,
        scheduledAt: row.scheduled_at,
        scheduleTimezone: row.schedule_timezone,

        approvedAt: row.approved_at,
        queuedAt: row.queued_at,
        sendingStartedAt: row.sending_started_at,
        completedAt: row.completed_at,
        failedAt: row.failed_at,
        cancelledAt: row.cancelled_at,

        failureCode: row.failure_code,
        cancellationReason: row.cancellation_reason,

        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

function json(value) {
    return value === null
        ? null
        : JSON.stringify(value);
}

function sqlDate(value) {
    if (!value) return null;

    return new Date(value)
        .toISOString()
        .slice(0, 19)
        .replace('T', ' ');
}

function draftValues(input) {
    return [
        input.name,
        input.description,
        input.templateId,
        input.templateVersionId,
        input.subject,
        input.previewText,
        json(input.content),
        json(input.design),
        input.senderName,
        input.senderEmail,
        input.replyToEmail,
        input.audienceType,
        input.segmentId,
        input.deliveryMode,
        sqlDate(input.scheduledAt),
        input.scheduleTimezone,
    ];
}

export async function listCampaigns(filters) {
    const conditions = [];
    const values = [];

    if (filters.status) {
        conditions.push('status = ?');
        values.push(filters.status);
    }

    if (filters.campaignType) {
        conditions.push('campaign_type = ?');
        values.push(filters.campaignType);
    }

    if (filters.search) {
        conditions.push(`
            (
                LOCATE(?, name) > 0
                OR LOCATE(?, subject) > 0
            )
        `);

        values.push(filters.search, filters.search);
    }

    const where = conditions.length
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

    const offset = (filters.page - 1) * filters.limit;

    const rows = await queryMany(`
        SELECT
            CAST(id AS CHAR) AS id,
            campaign_key,
            name,
            subject,
            campaign_type,
            status,
            revision,
            audience_type,
            delivery_mode,
            scheduled_at,
            created_at,
            updated_at
        FROM newsletter_campaigns
        ${where}
        ORDER BY updated_at DESC, id DESC
        LIMIT ? OFFSET ?
    `, [...values, filters.limit, offset]);

    const count = await queryOne(`
        SELECT COUNT(*) AS total
        FROM newsletter_campaigns
        ${where}
    `, values);

    const total = Number(count.total);

    return {
        items: rows.map((row) => ({
            id: String(row.id),
            campaignKey: row.campaign_key,
            name: row.name,
            subject: row.subject,
            campaignType: row.campaign_type,
            status: row.status,
            revision: Number(row.revision),
            audienceType: row.audience_type,
            deliveryMode: row.delivery_mode,
            scheduledAt: row.scheduled_at,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
        })),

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

export async function findCampaign(id) {
    return serializeCampaign(
        await queryOne(`
            SELECT ${CAMPAIGN_COLUMNS}
            FROM newsletter_campaigns
            WHERE id = ?
        `, [id]),
    );
}

export async function lockCampaign(connection, id) {
    const rows = await connection.execute(`
        SELECT ${CAMPAIGN_COLUMNS}
        FROM newsletter_campaigns
        WHERE id = ?
        FOR UPDATE
    `, [id]);

    return serializeCampaign(rows[0]);
}

export async function findTemplateVersion(
    connection,
    templateId,
    versionId,
) {
    const rows = await connection.execute(`
        SELECT
            CAST(v.id AS CHAR) AS id,
            CAST(v.template_id AS CHAR) AS template_id,
            v.status,
            t.status AS template_status,
            v.subject,
            v.preview_text,
            v.content_json,
            v.design_json,
            v.content_hash,
            v.renderer_version
        FROM newsletter_template_versions v
        INNER JOIN newsletter_templates t
            ON t.id = v.template_id
        WHERE v.template_id = ?
          AND v.id = ?
        FOR UPDATE
    `, [templateId, versionId]);

    const row = rows[0];

    if (!row) return null;

    return {
        id: row.id,
        templateId: row.template_id,
        status: row.status,
        templateStatus: row.template_status,
        subject: row.subject,
        previewText: row.preview_text,
        content: parseStoredJson(row.content_json),
        design: parseStoredJson(row.design_json),
        contentHash: row.content_hash,
        rendererVersion: row.renderer_version,
    };
}

export async function findSegment(connection, id) {
    const rows = await connection.execute(`
        SELECT
            CAST(id AS CHAR) AS id,
            name,
            segment_type,
            status,
            revision,
            rules_json,
            rules_schema_version
        FROM newsletter_segments
        WHERE id = ?
        FOR UPDATE
    `, [id]);

    const row = rows[0];

    if (!row) return null;

    return {
        id: row.id,
        name: row.name,
        segmentType: row.segment_type,
        status: row.status,
        revision: Number(row.revision),
        rules: parseStoredJson(row.rules_json),
        rulesSchemaVersion:
            Number(row.rules_schema_version),
    };
}

export async function insertCampaign(
    connection,
    input,
    adminId,
) {
    await connection.execute(`
        INSERT INTO newsletter_campaigns (
            campaign_key,
            name,
            description,
            template_id,
            template_version_id,
            subject,
            preview_text,
            content_json,
            design_json,
            sender_name,
            sender_email,
            reply_to_email,
            audience_type,
            segment_id,
            delivery_mode,
            scheduled_at,
            schedule_timezone,
            created_by_admin_id,
            updated_by_admin_id
        )
        VALUES (
            ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?, ?, ?, ?
        )
    `, [
        randomUUID(),
        ...draftValues(input),
        adminId,
        adminId,
    ]);

    const rows = await connection.query(`
        SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id
    `);

    return rows[0].id;
}

export async function updateCampaign(
    connection,
    id,
    input,
    adminId,
) {
    const result = await connection.execute(`
        UPDATE newsletter_campaigns
        SET name = ?,
            description = ?,
            template_id = ?,
            template_version_id = ?,
            subject = ?,
            preview_text = ?,
            content_json = ?,
            design_json = ?,
            sender_name = ?,
            sender_email = ?,
            reply_to_email = ?,
            audience_type = ?,
            segment_id = ?,
            delivery_mode = ?,
            scheduled_at = ?,
            schedule_timezone = ?,
            updated_by_admin_id = ?,
            revision = revision + 1
        WHERE id = ?
          AND status = 'draft'
          AND revision = ?
    `, [
        ...draftValues(input),
        adminId,
        id,
        input.expectedRevision,
    ]);

    return result.affectedRows === 1;
}

export async function insertHistory(
    connection,
    {
        campaignId,
        revision,
        previousStatus,
        newStatus,
        adminId,
        reasonCode = null,
        reason = null,
        metadata = null,
    },
) {
    await connection.execute(`
        INSERT INTO newsletter_campaign_status_history (
            campaign_id,
            campaign_revision,
            previous_status,
            new_status,
            actor_type,
            actor_admin_id,
            reason_code,
            reason,
            metadata_json
        )
        VALUES (?, ?, ?, ?, 'admin', ?, ?, ?, ?)
    `, [
        campaignId,
        revision,
        previousStatus,
        newStatus,
        adminId,
        reasonCode,
        reason,
        json(metadata),
    ]);
}

export async function listHistory(id) {
    const rows = await queryMany(`
        SELECT
            CAST(id AS CHAR) AS id,
            campaign_revision,
            previous_status,
            new_status,
            actor_type,
            reason_code,
            reason,
            created_at
        FROM newsletter_campaign_status_history
        WHERE campaign_id = ?
        ORDER BY campaign_revision DESC
        LIMIT 100
    `, [id]);

    return rows.map((row) => ({
        id: row.id,
        revision: Number(row.campaign_revision),
        previousStatus: row.previous_status,
        newStatus: row.new_status,
        actorType: row.actor_type,
        reasonCode: row.reason_code,
        reason: row.reason,
        createdAt: row.created_at,
    }));
}

export async function findSnapshot(id) {
    const row = await queryOne(`
        SELECT
            CAST(id AS CHAR) AS id,
            snapshot_key,
            campaign_revision,
            subject,
            preview_text,
            content_hash,
            audience_hash,
            eligibility_policy_version,
            estimated_recipient_count,
            created_at
        FROM newsletter_campaign_snapshots
        WHERE campaign_id = ?
    `, [id]);

    if (!row) return null;

    return {
        id: row.id,
        snapshotKey: row.snapshot_key,
        campaignRevision: Number(row.campaign_revision),
        subject: row.subject,
        previewText: row.preview_text,
        contentHash: row.content_hash,
        audienceHash: row.audience_hash,
        eligibilityPolicyVersion:
            row.eligibility_policy_version,
        estimatedRecipientCount:
            row.estimated_recipient_count === null
                ? null
                : String(row.estimated_recipient_count),
        createdAt: row.created_at,
    };
}

export async function cancelDraft(
    connection,
    campaign,
    reason,
    adminId,
) {
    const result = await connection.execute(`
        UPDATE newsletter_campaigns
        SET status = 'cancelled',
            cancelled_at = UTC_TIMESTAMP(),
            cancellation_reason = ?,
            cancelled_by_admin_id = ?,
            updated_by_admin_id = ?,
            revision = revision + 1
        WHERE id = ?
          AND revision = ?
          AND status = 'draft'
    `, [
        reason,
        adminId,
        adminId,
        campaign.id,
        campaign.revision,
    ]);

    return result.affectedRows === 1;
}

export async function listRecipients(id, filters) {
    const offset = (filters.page - 1) * filters.limit;

    const rows = await queryMany(`
        SELECT
            CAST(id AS CHAR) AS id,
            CAST(subscriber_id AS CHAR) AS subscriber_id,
            status,
            selection_source,
            eligibility_checked_at,
            exclusion_code,
            prepared_at
        FROM newsletter_campaign_recipients
        WHERE campaign_id = ?
        ORDER BY id ASC
        LIMIT ? OFFSET ?
    `, [id, filters.limit, offset]);

    const count = await queryOne(`
        SELECT COUNT(*) AS total
        FROM newsletter_campaign_recipients
        WHERE campaign_id = ?
    `, [id]);

    const total = Number(count.total);

    return {
        items: rows.map((row) => ({
            id: row.id,
            subscriberId: row.subscriber_id,
            status: row.status,
            selectionSource: row.selection_source,
            eligibilityCheckedAt:
                row.eligibility_checked_at,
            exclusionCode: row.exclusion_code,
            preparedAt: row.prepared_at,
        })),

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

export async function getDeliverySummary(id) {
    const rows = await queryMany(`
        SELECT status, COUNT(*) AS total
        FROM newsletter_campaign_deliveries
        WHERE campaign_id = ?
        GROUP BY status
    `, [id]);

    return Object.fromEntries(
        rows.map((row) => [
            row.status,
            Number(row.total),
        ]),
    );
}
