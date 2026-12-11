import {
    queryOne,
    queryMany,
} from '../../config/database.js';

const PROFILE_FIELDS = `
    id,
    first_name AS firstName,
    last_name AS lastName,
    email,
    status,
    last_login_at AS lastLoginAt,
    password_changed_at AS passwordChangedAt,
    created_at AS createdAt,
    updated_at AS updatedAt
`;

export async function findProfile(id, tx = null) {
    const executor = tx ?? { queryOne };

    return executor.queryOne(
        `SELECT ${PROFILE_FIELDS}
         FROM admin_users
         WHERE id = ?`,
        [id],
    );
}

export async function lockAdministrator(tx, id) {
    return tx.queryOne(
        `SELECT id, status, password_hash
         FROM admin_users
         WHERE id = ?
         FOR UPDATE`,
        [id],
    );
}

export async function lockAccountManagement(tx) {
    return tx.queryOne(
        `SELECT id
         FROM admin_account_security_lock
         WHERE id = 1
         FOR UPDATE`,
    );
}

export async function lockCurrentSession(tx, admin) {
    return tx.queryOne(
        `SELECT id
         FROM admin_sessions
         WHERE id = ?
           AND admin_id = ?
           AND revoked_at IS NULL
           AND expires_at > UTC_TIMESTAMP()
         FOR UPDATE`,
        [admin.sessionId, admin.id],
    );
}

export async function updateProfile(tx, id, input) {
    return tx.execute(
        `UPDATE admin_users
         SET first_name = ?, last_name = ?
         WHERE id = ?`,
        [input.firstName, input.lastName, id],
    );
}

export async function listSessions(adminId, page, limit) {
    const offset = (page - 1) * limit;

    const items = await queryMany(
        `SELECT
            id,
            created_at AS createdAt,
            expires_at AS expiresAt
         FROM admin_sessions
         WHERE admin_id = ?
           AND revoked_at IS NULL
           AND expires_at > UTC_TIMESTAMP()
         ORDER BY created_at DESC, id DESC
         LIMIT ? OFFSET ?`,
        [adminId, limit, offset],
    );

    const count = await queryOne(
        `SELECT COUNT(*) AS total
         FROM admin_sessions
         WHERE admin_id = ?
           AND revoked_at IS NULL
           AND expires_at > UTC_TIMESTAMP()`,
        [adminId],
    );

    return {
        items,
        total: Number(count.total),
    };
}

export async function revokeSession(tx, adminId, sessionId) {
    return tx.execute(
        `UPDATE admin_sessions
         SET revoked_at = UTC_TIMESTAMP()
         WHERE id = ?
           AND admin_id = ?
           AND revoked_at IS NULL
           AND expires_at > UTC_TIMESTAMP()`,
        [sessionId, adminId],
    );
}

export async function revokeOtherSessions(tx, admin) {
    return tx.execute(
        `UPDATE admin_sessions
         SET revoked_at = UTC_TIMESTAMP()
         WHERE admin_id = ?
           AND id <> ?
           AND revoked_at IS NULL`,
        [admin.id, admin.sessionId],
    );
}

export async function revokeAllSessions(tx, adminId) {
    return tx.execute(
        `UPDATE admin_sessions
         SET revoked_at = UTC_TIMESTAMP()
         WHERE admin_id = ?
           AND revoked_at IS NULL`,
        [adminId],
    );
}

export async function listAdministrators(filters) {
    const conditions = [];
    const values = [];

    if (filters.status) {
        conditions.push('status = ?');
        values.push(filters.status);
    }

    if (filters.search) {
        conditions.push(`(
            LOCATE(?, first_name) > 0
            OR LOCATE(?, last_name) > 0
            OR LOCATE(?, email) > 0
        )`);

        values.push(
            filters.search,
            filters.search,
            filters.search,
        );
    }

    const where = conditions.length
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

    const offset = (filters.page - 1) * filters.limit;

    const items = await queryMany(
        `SELECT ${PROFILE_FIELDS}
         FROM admin_users
         ${where}
         ORDER BY id DESC
         LIMIT ? OFFSET ?`,
        [...values, filters.limit, offset],
    );

    const count = await queryOne(
        `SELECT COUNT(*) AS total
         FROM admin_users
         ${where}`,
        values,
    );

    return {
        items,
        total: Number(count.total),
    };
}

export async function insertAdministrator(tx, input) {
    const result = await tx.execute(
        `INSERT INTO admin_users (
            first_name,
            last_name,
            email,
            password_hash,
            status
         ) VALUES (?, ?, ?, ?, 'active')`,
        [
            input.firstName,
            input.lastName,
            input.email,
            input.passwordHash,
        ],
    );

    return String(result.insertId);
}

export async function countActiveAdministrators(tx) {
    const result = await tx.queryOne(
        `SELECT COUNT(*) AS total
         FROM admin_users
         WHERE status = 'active'`,
    );

    return Number(result.total);
}

export async function updateAdministratorStatus(tx, id, status) {
    return tx.execute(
        `UPDATE admin_users
         SET status = ?
         WHERE id = ?`,
        [status, id],
    );
}

export async function recordActivity(
    tx,
    actorId,
    targetId,
    eventType,
    details = null,
) {
    return tx.execute(
        `INSERT INTO admin_account_activity (
            actor_admin_id,
            target_admin_id,
            event_type,
            event_details
         ) VALUES (?, ?, ?, ?)`,
        [
            actorId,
            targetId,
            eventType,
            details === null ? null : JSON.stringify(details),
        ],
    );
}

export async function listActivity(adminId, page, limit) {
    const offset = (page - 1) * limit;

    const items = await queryMany(
        `SELECT
            id,
            actor_admin_id AS actorAdminId,
            target_admin_id AS targetAdminId,
            event_type AS eventType,
            event_details AS eventDetails,
            created_at AS createdAt
         FROM admin_account_activity
         WHERE actor_admin_id = ?
            OR target_admin_id = ?
         ORDER BY id DESC
         LIMIT ? OFFSET ?`,
        [adminId, adminId, limit, offset],
    );

    const count = await queryOne(
        `SELECT COUNT(*) AS total
         FROM admin_account_activity
         WHERE actor_admin_id = ?
            OR target_admin_id = ?`,
        [adminId, adminId],
    );

    return {
        items,
        total: Number(count.total),
    };
}
