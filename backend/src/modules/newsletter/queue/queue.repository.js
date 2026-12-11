import { randomUUID } from 'node:crypto';

export async function listDueCampaigns(connection, limit = 20) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw new TypeError('Invalid campaign batch size.');
    }

    return connection.queryMany(`
        SELECT
            CAST(id AS CHAR) AS id,
            status,
            revision
        FROM newsletter_campaigns
        WHERE status = 'scheduled'
          AND scheduled_at <= UTC_TIMESTAMP(6)
        ORDER BY scheduled_at, id
        LIMIT ?
        FOR UPDATE SKIP LOCKED
    `, [limit]);
}

export async function queuePendingDeliveries(connection, campaignId) {
    const result = await connection.execute(`
        UPDATE newsletter_campaign_deliveries
        SET status = 'queued',
            queued_at = UTC_TIMESTAMP(6),
            next_attempt_at = UTC_TIMESTAMP(6)
        WHERE campaign_id = ?
          AND status = 'pending'
    `, [campaignId]);

    return result.affectedRows;
}

export async function claimNextDelivery(
    connection,
    campaignId,
    workerId,
    leaseSeconds = 120,
) {
    if (
        typeof workerId !== 'string'
        || !workerId.trim()
        || workerId.length > 64
        || !Number.isInteger(leaseSeconds)
        || leaseSeconds < 30
        || leaseSeconds > 600
    ) {
        throw new TypeError('Invalid worker lease configuration.');
    }

    const campaign = await connection.queryOne(`
        SELECT status
        FROM newsletter_campaigns
        WHERE id = ?
        FOR UPDATE
    `, [campaignId]);

    if (campaign?.status !== 'sending') return null;

    const delivery = await connection.queryOne(`
        SELECT
            CAST(id AS CHAR) AS id,
            claim_version AS claimVersion,
            attempt_count AS attemptCount,
            max_attempts AS maxAttempts
        FROM newsletter_campaign_deliveries
        WHERE campaign_id = ?
          AND status IN ('queued', 'retry_wait')
          AND attempt_count < max_attempts
          AND next_attempt_at <= UTC_TIMESTAMP(6)
        ORDER BY next_attempt_at, id
        LIMIT 1
        FOR UPDATE SKIP LOCKED
    `, [campaignId]);

    if (!delivery) return null;

    const leaseToken = randomUUID();

    const result = await connection.execute(`
        UPDATE newsletter_campaign_deliveries
        SET status = 'processing',
            claim_version = claim_version + 1,
            lease_owner = ?,
            lease_token = ?,
            claimed_at = UTC_TIMESTAMP(6),
            lease_expires_at = TIMESTAMPADD(
                SECOND, ?, UTC_TIMESTAMP(6)
            )
        WHERE id = ?
          AND claim_version = ?
          AND status IN ('queued', 'retry_wait')
    `, [
        workerId,
        leaseToken,
        leaseSeconds,
        delivery.id,
        delivery.claimVersion,
    ]);

    if (result.affectedRows !== 1) {
        throw new Error('DELIVERY_CLAIM_CONFLICT');
    }

    return {
        deliveryId: delivery.id,
        campaignId,
        leaseToken,
        claimVersion: Number(delivery.claimVersion) + 1,
    };
}
