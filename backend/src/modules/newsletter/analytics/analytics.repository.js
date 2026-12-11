export async function getCampaignIdentity(
    connection,
    campaignId,
) {
    return connection.queryOne(`
        SELECT
            CAST(id AS CHAR) AS id,
            name,
            status,
            revision
        FROM newsletter_campaigns
        WHERE id = ?
    `, [campaignId]);
}

export async function getRecipientStatistics(
    connection,
    campaignId,
) {
    return connection.queryMany(`
        SELECT status, COUNT(*) AS total
        FROM newsletter_campaign_recipients
        WHERE campaign_id = ?
        GROUP BY status
    `, [campaignId]);
}

export async function getDeliveryStatistics(
    connection,
    campaignId,
) {
    return connection.queryMany(`
        SELECT status, COUNT(*) AS total
        FROM newsletter_campaign_deliveries
        WHERE campaign_id = ?
        GROUP BY status
    `, [campaignId]);
}

export async function getEventStatistics(
    connection,
    campaignId,
) {
    return connection.queryMany(`
        SELECT
            e.event_type AS eventType,
            COUNT(*) AS totalEvents,
            COUNT(DISTINCT e.delivery_id) AS uniqueDeliveries
        FROM newsletter_campaign_events e
        INNER JOIN newsletter_campaign_deliveries d
            ON d.id = e.delivery_id
        WHERE d.campaign_id = ?
        GROUP BY e.event_type
    `, [campaignId]);
}
