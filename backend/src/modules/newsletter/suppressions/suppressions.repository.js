export async function insertSuppression(
    connection,
    suppression,
) {
    await connection.execute(`
        INSERT INTO newsletter_suppressions (
            subscriber_id,
            source_event_id,
            address_hash,
            hash_key_version,
            reason,
            source,
            status,
            reason_code,
            created_by_admin_id,
            suppressed_at
        ) VALUES (
            ?, ?, ?, ?, ?, ?, 'active', ?, ?,
            UTC_TIMESTAMP(6)
        )
        ON DUPLICATE KEY UPDATE id = id
    `, [
        suppression.subscriberId ?? null,
        suppression.sourceEventId ?? null,
        suppression.addressHash,
        suppression.hashKeyVersion,
        suppression.reason,
        suppression.source,
        suppression.reasonCode ?? null,
        suppression.adminId ?? null,
    ]);
}

export async function findActiveSuppressions(
    connection,
    subscriberId,
    hashes,
) {
    if (!Array.isArray(hashes) || hashes.length < 1) {
        throw new Error('SUPPRESSION_KEY_RING_REQUIRED');
    }

    const conditions = hashes.map(
        () => '(hash_key_version = ? AND address_hash = ?)',
    );

    const values = hashes.flatMap(item => [
        item.version,
        item.hash,
    ]);

    return connection.queryMany(`
        SELECT
            CAST(id AS CHAR) AS id,
            reason,
            source,
            suppressed_at AS suppressedAt
        FROM newsletter_suppressions
        WHERE status = 'active'
          AND (
              subscriber_id = ?
              OR ${conditions.join(' OR ')}
          )
    `, [subscriberId, ...values]);
}
