const TRANSITIONS = Object.freeze({
    draft: ['approved', 'cancelled'],
    approved: ['scheduled', 'queued', 'failed', 'cancelled'],
    scheduled: ['queued', 'failed', 'cancelled'],
    queued: ['sending', 'failed', 'cancelled'],
    sending: ['completed', 'failed', 'cancelled'],
    completed: [],
    failed: [],
    cancelled: [],
});

const TIMESTAMP_COLUMNS = Object.freeze({
    approved: 'approved_at',
    queued: 'queued_at',
    sending: 'sending_started_at',
    completed: 'completed_at',
    failed: 'failed_at',
    cancelled: 'cancelled_at',
});

export async function lockCampaign(connection, id) {
    return connection.queryOne(`
        SELECT
            CAST(id AS CHAR) AS id,
            status,
            revision,
            campaign_type AS campaignType,
            delivery_mode AS deliveryMode,
            scheduled_at AS scheduledAt
        FROM newsletter_campaigns
        WHERE id = ?
        FOR UPDATE
    `, [id]);
}

export async function transitionCampaign(
    connection,
    campaign,
    nextStatus,
    options = {},
) {
    if (!TRANSITIONS[campaign.status]?.includes(nextStatus)) {
        throw new Error('INVALID_CAMPAIGN_TRANSITION');
    }

    const revision = Number(campaign.revision);

    if (!Number.isSafeInteger(revision) || revision >= 4294967295) {
        throw new Error('INVALID_CAMPAIGN_REVISION');
    }

    const adminId = options.adminId ?? null;
    const assignments = [
        'status = ?',
        'revision = revision + 1',
    ];

    const values = [nextStatus];

    const timestamp = TIMESTAMP_COLUMNS[nextStatus];

    if (timestamp) {
        assignments.push(`${timestamp} = UTC_TIMESTAMP(6)`);
    }

    if (nextStatus === 'approved') {
        if (!adminId) throw new Error('ADMIN_REQUIRED');

        assignments.push('approved_by_admin_id = ?');
        values.push(adminId);
    }

    if (nextStatus === 'scheduled') {
        assignments.push(
            'delivery_mode = ?',
            'scheduled_at = ?',
            'schedule_timezone = ?',
        );

        values.push(
            'scheduled',
            options.scheduledAt,
            options.timezone,
        );
    }

    if (nextStatus === 'cancelled') {
        assignments.push(
            'cancelled_by_admin_id = ?',
            'cancellation_reason = ?',
        );

        values.push(adminId, options.reason ?? null);
    }

    if (nextStatus === 'failed') {
        assignments.push('failure_code = ?');
        values.push(options.reasonCode ?? 'CAMPAIGN_FAILED');
    }

    const result = await connection.execute(`
        UPDATE newsletter_campaigns
        SET ${assignments.join(', ')}
        WHERE id = ?
          AND revision = ?
          AND status = ?
    `, [
        ...values,
        campaign.id,
        revision,
        campaign.status,
    ]);

    if (result.affectedRows !== 1) {
        throw new Error('CAMPAIGN_REVISION_CONFLICT');
    }

    await connection.execute(`
        INSERT INTO newsletter_campaign_status_history (
            campaign_id,
            campaign_revision,
            previous_status,
            new_status,
            actor_type,
            actor_admin_id,
            reason_code,
            reason
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [
        campaign.id,
        revision + 1,
        campaign.status,
        nextStatus,
        adminId ? 'admin' : 'system',
        adminId,
        options.reasonCode ?? null,
        options.reason ?? null,
    ]);

    return {
        id: campaign.id,
        status: nextStatus,
        revision: revision + 1,
    };
}

export async function cancelOutstandingDeliveries(
    connection,
    campaignId,
) {
    const result = await connection.execute(`
        UPDATE newsletter_campaign_deliveries
        SET status = 'cancelled',
            cancelled_at = UTC_TIMESTAMP(6),
            next_attempt_at = NULL
        WHERE campaign_id = ?
          AND status IN ('pending', 'queued', 'retry_wait')
    `, [campaignId]);

    return result.affectedRows;
}

export async function getDeliveryCounts(connection, campaignId) {
    const rows = await connection.queryMany(`
        SELECT status, COUNT(*) AS total
        FROM newsletter_campaign_deliveries
        WHERE campaign_id = ?
        GROUP BY status
    `, [campaignId]);

    return Object.fromEntries(
        rows.map(row => [row.status, Number(row.total)]),
    );
}
