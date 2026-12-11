import {
    queryOne,
    queryMany,
} from '../../../config/database.js';

import {
    parseStoredJson,
} from '../shared/newsletter.security.js';

import {
    audienceRulesSchema,
} from './audiences.validation.js';

const SEGMENT_COLUMNS = `
    CAST(id AS CHAR) AS id,
    name,
    slug,
    description,
    segment_type,
    status,
    rules_json,
    rules_schema_version,
    revision,
    archived_at,
    created_at,
    updated_at
`;

const RULE_FIELDS = Object.freeze({
    subscribedAt: 's.subscribed_at',
    createdAt: 's.created_at',
    consentAcceptedAt: 's.consent_accepted_at',
    consentVersion: 's.consent_version',
    privacyPolicyVersion: 's.privacy_policy_version',
});

function serializeSegment(row) {
    if (!row) return null;

    return {
        id: String(row.id),
        name: row.name,
        slug: row.slug,
        description: row.description,
        segmentType: row.segment_type,
        status: row.status,
        rules: parseStoredJson(row.rules_json),
        rulesSchemaVersion:
            Number(row.rules_schema_version),
        revision: Number(row.revision),
        archivedAt: row.archived_at,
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
    return new Date(value)
        .toISOString()
        .slice(0, 23)
        .replace('T', ' ');
}

function pagination(filters, total, count) {
    return {
        page: filters.page,
        limit: filters.limit,
        total,
        totalPages: Math.ceil(total / filters.limit),
        hasPrevious: filters.page > 1,
        hasNext:
            (filters.page - 1) * filters.limit + count < total,
    };
}

export function compileDynamicRules(input) {
    const rules = audienceRulesSchema.parse(input);

    if (rules.conditions.length === 0) {
        return {
            sql: '1 = 0',
            values: [],
        };
    }

    const conditions = [];
    const values = [];

    for (const condition of rules.conditions) {
        const column = RULE_FIELDS[condition.field];

        switch (condition.operator) {
            case 'onOrAfter':
                conditions.push(`${column} >= ?`);
                values.push(sqlDate(condition.value));
                break;

            case 'before':
                conditions.push(`${column} < ?`);
                values.push(sqlDate(condition.value));
                break;

            case 'equals':
                conditions.push(`${column} = ?`);
                values.push(condition.value);
                break;

            case 'in': {
                const placeholders = condition.value
                    .map(() => '?')
                    .join(', ');

                conditions.push(
                    `${column} IN (${placeholders})`,
                );

                values.push(...condition.value);
                break;
            }

            default:
                throw new Error('Unsupported audience operator.');
        }
    }

    const separator =
        rules.match === 'all' ? ' AND ' : ' OR ';

    return {
        sql: `(${conditions.join(separator)})`,
        values,
    };
}

export async function listSegments(filters) {
    const conditions = [];
    const values = [];

    if (filters.status) {
        conditions.push('status = ?');
        values.push(filters.status);
    }

    if (filters.segmentType) {
        conditions.push('segment_type = ?');
        values.push(filters.segmentType);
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
        SELECT ${SEGMENT_COLUMNS}
        FROM newsletter_segments
        ${where}
        ORDER BY updated_at DESC, id DESC
        LIMIT ? OFFSET ?
    `, [...values, filters.limit, offset]);

    const count = await queryOne(`
        SELECT COUNT(*) AS total
        FROM newsletter_segments
        ${where}
    `, values);

    return {
        items: rows.map(serializeSegment),

        pagination: pagination(
            filters,
            Number(count.total),
            rows.length,
        ),
    };
}

export async function findSegment(id) {
    return serializeSegment(
        await queryOne(`
            SELECT ${SEGMENT_COLUMNS}
            FROM newsletter_segments
            WHERE id = ?
        `, [id]),
    );
}

export async function lockSegment(connection, id) {
    const rows = await connection.execute(`
        SELECT ${SEGMENT_COLUMNS}
        FROM newsletter_segments
        WHERE id = ?
        FOR UPDATE
    `, [id]);

    return serializeSegment(rows[0]);
}

export async function insertSegment(
    connection,
    input,
    adminId,
) {
    await connection.execute(`
        INSERT INTO newsletter_segments (
            name,
            slug,
            description,
            segment_type,
            rules_json,
            created_by_admin_id,
            updated_by_admin_id
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [
        input.name,
        input.slug,
        input.description,
        input.segmentType,
        json(input.rules),
        adminId,
        adminId,
    ]);

    const rows = await connection.query(`
        SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id
    `);

    return rows[0].id;
}

export async function updateSegment(
    connection,
    segment,
    input,
    adminId,
) {
    const result = await connection.execute(`
        UPDATE newsletter_segments
        SET name = ?,
            slug = ?,
            description = ?,
            rules_json = ?,
            updated_by_admin_id = ?,
            revision = revision + 1
        WHERE id = ?
          AND revision = ?
          AND status <> 'archived'
    `, [
        input.name,
        input.slug,
        input.description,
        json(input.rules),
        adminId,
        segment.id,
        segment.revision,
    ]);

    return result.affectedRows === 1;
}

export async function activateSegment(
    connection,
    segment,
    adminId,
) {
    const result = await connection.execute(`
        UPDATE newsletter_segments
        SET status = 'active',
            updated_by_admin_id = ?,
            revision = revision + 1
        WHERE id = ?
          AND revision = ?
          AND status = 'draft'
    `, [
        adminId,
        segment.id,
        segment.revision,
    ]);

    return result.affectedRows === 1;
}

export async function archiveSegment(
    connection,
    segment,
    adminId,
) {
    const result = await connection.execute(`
        UPDATE newsletter_segments
        SET status = 'archived',
            archived_at = UTC_TIMESTAMP(),
            archived_by_admin_id = ?,
            updated_by_admin_id = ?,
            revision = revision + 1
        WHERE id = ?
          AND revision = ?
          AND status <> 'archived'
    `, [
        adminId,
        adminId,
        segment.id,
        segment.revision,
    ]);

    return result.affectedRows === 1;
}

export async function deleteDraftSegment(
    connection,
    segment,
) {
    const campaigns = await connection.execute(`
        SELECT COUNT(*) AS total
        FROM newsletter_campaigns
        WHERE segment_id = ?
    `, [segment.id]);

    const snapshots = await connection.execute(`
        SELECT COUNT(*) AS total
        FROM newsletter_campaign_snapshots
        WHERE segment_id = ?
    `, [segment.id]);

    if (
        Number(campaigns[0].total) > 0
        || Number(snapshots[0].total) > 0
    ) {
        return false;
    }

    const result = await connection.execute(`
        DELETE FROM newsletter_segments
        WHERE id = ?
          AND revision = ?
          AND status = 'draft'
    `, [
        segment.id,
        segment.revision,
    ]);

    return result.affectedRows === 1;
}

export async function listMembers(id, filters) {
    const offset = (filters.page - 1) * filters.limit;

    const rows = await queryMany(`
        SELECT
            CAST(s.id AS CHAR) AS subscriber_id,
            s.email,
            s.name,
            s.status,
            s.subscribed_at,
            m.added_at
        FROM newsletter_segment_members m
        INNER JOIN newsletter_subscribers s
            ON s.id = m.subscriber_id
        WHERE m.segment_id = ?
        ORDER BY m.added_at DESC, m.subscriber_id DESC
        LIMIT ? OFFSET ?
    `, [
        id,
        filters.limit,
        offset,
    ]);

    const count = await queryOne(`
        SELECT COUNT(*) AS total
        FROM newsletter_segment_members
        WHERE segment_id = ?
    `, [id]);

    return {
        items: rows.map((row) => ({
            subscriberId: row.subscriber_id,
            email: row.email,
            name: row.name,
            status: row.status,
            subscribedAt: row.subscribed_at,
            addedAt: row.added_at,
        })),

        pagination: pagination(
            filters,
            Number(count.total),
            rows.length,
        ),
    };
}

export async function lockSubscribers(
    connection,
    subscriberIds,
) {
    const placeholders = subscriberIds
        .map(() => '?')
        .join(', ');

    const rows = await connection.execute(`
        SELECT CAST(id AS CHAR) AS id
        FROM newsletter_subscribers
        WHERE id IN (${placeholders})
        ORDER BY id ASC
        FOR UPDATE
    `, subscriberIds);

    return rows.map((row) => row.id);
}

export async function addMembers(
    connection,
    segmentId,
    subscriberIds,
    adminId,
) {
    let changed = 0;

    for (const subscriberId of subscriberIds) {
        const existing = await connection.execute(`
            SELECT subscriber_id
            FROM newsletter_segment_members
            WHERE segment_id = ?
              AND subscriber_id = ?
        `, [segmentId, subscriberId]);

        if (existing.length > 0) {
            continue;
        }

        await connection.execute(`
            INSERT INTO newsletter_segment_members (
                segment_id,
                subscriber_id,
                added_by_admin_id
            )
            VALUES (?, ?, ?)
        `, [
            segmentId,
            subscriberId,
            adminId,
        ]);

        changed++;
    }

    return changed;
}

export async function removeMembers(
    connection,
    segmentId,
    subscriberIds,
) {
    const placeholders = subscriberIds
        .map(() => '?')
        .join(', ');

    const result = await connection.execute(`
        DELETE FROM newsletter_segment_members
        WHERE segment_id = ?
          AND subscriber_id IN (${placeholders})
    `, [
        segmentId,
        ...subscriberIds,
    ]);

    return result.affectedRows;
}

export async function incrementRevision(
    connection,
    segment,
    adminId,
) {
    const result = await connection.execute(`
        UPDATE newsletter_segments
        SET revision = revision + 1,
            updated_by_admin_id = ?
        WHERE id = ?
          AND revision = ?
          AND status <> 'archived'
    `, [
        adminId,
        segment.id,
        segment.revision,
    ]);

    return result.affectedRows === 1;
}

export function compileAudience(segment = null) {
    if (!segment) {
        return {
            sql: '1 = 1',
            values: [],
        };
    }

    if (segment.segmentType === 'static') {
        return {
            sql: `
                EXISTS (
                    SELECT 1
                    FROM newsletter_segment_members m
                    WHERE m.segment_id = ?
                      AND m.subscriber_id = s.id
                )
            `,
            values: [segment.id],
        };
    }

    if (
        segment.segmentType === 'dynamic'
        && segment.rulesSchemaVersion === 1
    ) {
        return compileDynamicRules(segment.rules);
    }

    throw new Error('Unsupported audience definition.');
}

export async function previewAudience(
    connection,
    segment,
    consentVersion,
) {
    const audience = compileAudience(segment);

    const consentPredicate = `
        s.status = 'subscribed'
        AND s.subscribed_at IS NOT NULL
        AND s.consent_accepted_at IS NOT NULL
        AND s.privacy_policy_version IS NOT NULL
        AND CHAR_LENGTH(TRIM(s.privacy_policy_version)) > 0
        AND s.consent_version IS NOT NULL
        AND BINARY s.consent_version = BINARY ?
        AND s.unsubscribe_token_hash IS NOT NULL
        AND CHAR_LENGTH(s.unsubscribe_token_hash) > 0
    `;

    const rows = await connection.execute(`
        SELECT
            COUNT(*) AS selected_count,

            COALESCE(SUM(
                CASE WHEN (${consentPredicate})
                THEN 1 ELSE 0 END
            ), 0) AS consent_candidate_count,

            COALESCE(SUM(
                CASE WHEN (${consentPredicate})
                AND NOT EXISTS (
                    SELECT 1
                    FROM newsletter_suppressions x
                    WHERE x.subscriber_id = s.id
                      AND x.status = 'active'
                )
                THEN 1 ELSE 0 END
            ), 0) AS preliminary_candidate_count

        FROM newsletter_subscribers s
        WHERE ${audience.sql}
    `, [
        consentVersion,
        consentVersion,
        ...audience.values,
    ]);

    const row = rows[0];

    const selected = Number(row.selected_count);

    const consentCandidates =
        Number(row.consent_candidate_count);

    const preliminaryCandidates =
        Number(row.preliminary_candidate_count);

    return {
        selectedCount: selected,

        consentCandidateCount: consentCandidates,

        consentExcludedCount:
            selected - consentCandidates,

        subscriberSuppressionExcludedCount:
            consentCandidates - preliminaryCandidates,

        preliminaryCandidateCount:
            preliminaryCandidates,

        addressSuppressionChecked: false,

        deliveryEligibleCount: null,

        deliveryReady: false,
    };
}
