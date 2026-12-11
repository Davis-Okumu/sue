export async function findWebhookEvent(
    connection,
    providerEventId,
) {
    return connection.queryOne(`
        SELECT
            CAST(id AS CHAR) AS id,
            payload_hash AS payloadHash,
            status
        FROM newsletter_webhook_events
        WHERE provider = 'resend'
          AND provider_event_id = ?
        FOR UPDATE
    `, [providerEventId]);
}

export async function persistWebhookEvent(
    connection,
    event,
) {
    await connection.execute(`
        INSERT INTO newsletter_webhook_events (
            provider,
            provider_event_id,
            provider_message_id,
            event_type,
            payload_hash,
            status,
            signature_verified_at,
            provider_occurred_at,
            received_at,
            processed_at,
            normalized_data
        ) VALUES (
            'resend', ?, ?, ?, ?, ?,
            UTC_TIMESTAMP(6), ?, UTC_TIMESTAMP(6),
            CASE
                WHEN ? = 'ignored'
                THEN UTC_TIMESTAMP(6)
                ELSE NULL
            END, ?
        )
        ON DUPLICATE KEY UPDATE id = id
    `, [
        event.providerEventId,
        event.providerMessageId ?? null,
        event.providerEventType,
        event.payloadHash,
        event.supported ? 'pending' : 'ignored',
        event.occurredAt ?? null,
        event.supported ? 'pending' : 'ignored',
        JSON.stringify({
            eventType: event.eventType ?? null,
            bounceType: event.bounceType ?? null,
        }),
    ]);

    const stored = await findWebhookEvent(
        connection,
        event.providerEventId,
    );

    if (!stored || stored.payloadHash !== event.payloadHash) {
        throw new Error('WEBHOOK_EVENT_PAYLOAD_CONFLICT');
    }

    return stored;
}

export async function findDeliveryByProviderMessage(
    connection,
    providerMessageId,
) {
    const rows = await connection.queryMany(`
        SELECT
            CAST(d.id AS CHAR) AS id,
            CAST(d.campaign_id AS CHAR) AS campaignId,
            CAST(r.subscriber_id AS CHAR) AS subscriberId,
            s.email
        FROM newsletter_campaign_deliveries d
        INNER JOIN newsletter_campaign_recipients r
            ON r.id = d.recipient_id
           AND r.campaign_id = d.campaign_id
        INNER JOIN newsletter_subscribers s
            ON s.id = r.subscriber_id
        WHERE d.provider = 'resend'
          AND d.provider_message_id = ?
        LIMIT 2
    `, [providerMessageId]);

    if (rows.length > 1) {
        throw new Error('AMBIGUOUS_PROVIDER_MESSAGE');
    }

    return rows[0] ?? null;
}

export async function insertCampaignEvent(
    connection,
    event,
) {
    return connection.execute(`
        INSERT INTO newsletter_campaign_events (
            delivery_id,
            webhook_event_id,
            event_key,
            event_type,
            event_source,
            bounce_type,
            occurred_at,
            recorded_at
        ) VALUES (
            ?, ?, ?, ?, 'provider', ?, ?,
            UTC_TIMESTAMP(6)
        )
        ON DUPLICATE KEY UPDATE id = id
    `, [
        event.deliveryId,
        event.webhookEventId,
        event.eventKey,
        event.eventType,
        event.bounceType ?? null,
        event.occurredAt,
    ]);
}
