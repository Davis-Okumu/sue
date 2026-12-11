import {
    isUnsignedId,
} from '../shared/newsletter.security.js';

function requireId(value) {
    if (!isUnsignedId(value)) {
        throw new TypeError('Invalid snapshot identifier.');
    }

    return value;
}

export async function findCampaignSnapshot(
    connection,
    campaignId,
) {
    const rows = await connection.execute(
        `
        SELECT
            CAST(id AS CHAR) AS id,
            CAST(campaign_id AS CHAR) AS campaignId,
            campaign_revision AS campaignRevision,
            snapshot_key AS snapshotKey,
            subject,
            preview_text AS previewText,
            content_json AS content,
            design_json AS design,
            html_content AS html,
            text_content AS text,
            content_schema_version AS contentSchemaVersion,
            renderer_version AS rendererVersion,
            content_hash AS contentHash,
            sender_name AS senderName,
            sender_email AS senderEmail,
            reply_to_email AS replyToEmail,
            CAST(template_id AS CHAR) AS templateId,
            CAST(template_version_id AS CHAR) AS templateVersionId,
            audience_type AS audienceType,
            CAST(segment_id AS CHAR) AS segmentId,
            segment_revision AS segmentRevision,
            audience_definition_json AS audienceDefinition,
            audience_schema_version AS audienceSchemaVersion,
            audience_hash AS audienceHash,
            eligibility_policy_version AS eligibilityPolicyVersion,
            estimated_recipient_count AS estimatedRecipientCount,
            created_at AS createdAt
        FROM newsletter_campaign_snapshots
        WHERE campaign_id = ?
        LIMIT 1
        `,
        [requireId(campaignId)],
    );

    return rows[0] ?? null;
}

export async function lockCampaignForPreparation(
    connection,
    campaignId,
) {
    const rows = await connection.execute(
        `
        SELECT
            CAST(id AS CHAR) AS id,
            campaign_type AS campaignType,
            status,
            revision,
            subject,
            preview_text AS previewText,
            content_json AS content,
            design_json AS design,
            content_schema_version AS contentSchemaVersion,
            sender_name AS senderName,
            sender_email AS senderEmail,
            reply_to_email AS replyToEmail,
            CAST(template_id AS CHAR) AS templateId,
            CAST(template_version_id AS CHAR) AS templateVersionId,
            audience_type AS audienceType,
            CAST(segment_id AS CHAR) AS segmentId
        FROM newsletter_campaigns
        WHERE id = ?
        LIMIT 1
        FOR UPDATE
        `,
        [requireId(campaignId)],
    );

    return rows[0] ?? null;
}

export async function findPublishedTemplateVersion(
    connection,
    templateId,
    versionId,
) {
    const rows = await connection.execute(
        `
        SELECT
            CAST(v.id AS CHAR) AS id,
            CAST(v.template_id AS CHAR) AS templateId,
            v.subject,
            v.preview_text AS previewText,
            v.content_json AS content,
            v.design_json AS design,
            v.content_schema_version AS contentSchemaVersion
        FROM newsletter_template_versions v
        INNER JOIN newsletter_templates t
            ON t.id = v.template_id
        WHERE v.template_id = ?
          AND v.id = ?
          AND v.status = 'published'
          AND t.status = 'published'
        LIMIT 1
        FOR UPDATE
        `,
        [
            requireId(templateId),
            requireId(versionId),
        ],
    );

    return rows[0] ?? null;
}

export async function insertCampaignSnapshot(
    connection,
    snapshot,
) {
    const result = await connection.execute(
        `
        INSERT INTO newsletter_campaign_snapshots (
            campaign_id,
            campaign_revision,
            snapshot_key,
            subject,
            preview_text,
            content_json,
            design_json,
            html_content,
            text_content,
            content_schema_version,
            renderer_version,
            content_hash,
            sender_name,
            sender_email,
            reply_to_email,
            template_id,
            template_version_id,
            audience_type,
            segment_id,
            segment_revision,
            audience_definition_json,
            audience_schema_version,
            audience_hash,
            eligibility_policy_version,
            estimated_recipient_count,
            created_by_admin_id
        ) VALUES (
            ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?,
            ?, ?
        )
        `,
        [
            requireId(snapshot.campaignId),
            snapshot.campaignRevision,
            snapshot.snapshotKey,
            snapshot.subject,
            snapshot.previewText,
            JSON.stringify(snapshot.content),
            snapshot.design === null
                ? null
                : JSON.stringify(snapshot.design),
            snapshot.html,
            snapshot.text,
            snapshot.contentSchemaVersion,
            snapshot.rendererVersion,
            snapshot.contentHash,
            snapshot.senderName,
            snapshot.senderEmail,
            snapshot.replyToEmail,
            snapshot.templateId,
            snapshot.templateVersionId,
            snapshot.audienceType,
            snapshot.segmentId,
            snapshot.segmentRevision,
            JSON.stringify(snapshot.audienceDefinition),
            snapshot.audienceSchemaVersion,
            snapshot.audienceHash,
            snapshot.eligibilityPolicyVersion,
            snapshot.estimatedRecipientCount,
            snapshot.adminId,
        ],
    );

    if (result.affectedRows !== 1) {
        throw new Error('Snapshot insertion failed.');
    }

    // Resolve the identifier as a string to preserve BIGINT precision.
    const stored = await findCampaignSnapshot(
        connection,
        snapshot.campaignId,
    );

    if (
        !stored
        || stored.snapshotKey !== snapshot.snapshotKey
    ) {
        throw new Error('Snapshot persistence verification failed.');
    }

    return stored;
}

// Approved snapshots are immutable.
// No update or delete operation is provided.
