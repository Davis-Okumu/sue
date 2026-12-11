import {
    queryOne,
    execute,
    withTransaction,
} from '../../../config/database.js';

export async function findAdminByEmail(email) {
    return queryOne(
        `SELECT
            id,
            first_name,
            last_name,
            email,
            password_hash,
            status
         FROM admin_users
         WHERE email = ?
         LIMIT 1`,
        [email],
    );
}

export async function findAdminById(id) {
    return queryOne(
        `SELECT
            id,
            first_name,
            last_name,
            email,
            status,
            last_login_at,
            created_at
         FROM admin_users
         WHERE id = ?
         LIMIT 1`,
        [id],
    );
}

export async function createAdmin({
    firstName,
    lastName,
    email,
    passwordHash,
}) {
    return execute(
        `INSERT INTO admin_users (
            first_name,
            last_name,
            email,
            password_hash,
            status
         ) VALUES (?, ?, ?, ?, 'active')`,
        [
            firstName,
            lastName,
            email,
            passwordHash,
        ],
    );
}

export async function createAdminSession({
    adminId,
    expectedPasswordHash,
    tokenHash,
    expiresAt,
}) {
    return withTransaction(async (tx) => {
        const admin = await tx.queryOne(
            `SELECT id, status, password_hash
             FROM admin_users
             WHERE id = ?
             FOR UPDATE`,
            [adminId],
        );

        if (
            !admin
            || admin.status !== 'active'
            || admin.password_hash !== expectedPasswordHash
        ) {
            return false;
        }

        await tx.execute(
            `INSERT INTO admin_sessions (
                admin_id,
                token_hash,
                expires_at
             ) VALUES (?, ?, ?)`,
            [adminId, tokenHash, expiresAt],
        );

        await tx.execute(
            `UPDATE admin_users
             SET last_login_at = UTC_TIMESTAMP()
             WHERE id = ?`,
            [adminId],
        );

        return true;
    });
}

export async function findActiveAdminSession(tokenHash) {
    return queryOne(
        `SELECT
            s.id AS session_id,
            s.admin_id,
            s.expires_at,
            a.first_name,
            a.last_name,
            a.email,
            a.status
         FROM admin_sessions s
         INNER JOIN admin_users a
            ON a.id = s.admin_id
         WHERE s.token_hash = ?
           AND s.revoked_at IS NULL
           AND s.expires_at > UTC_TIMESTAMP()
           AND a.status = 'active'
         LIMIT 1`,
        [tokenHash],
    );
}

export async function revokeAdminSession(tokenHash) {
    return execute(
        `UPDATE admin_sessions
         SET revoked_at = UTC_TIMESTAMP()
         WHERE token_hash = ?
           AND revoked_at IS NULL`,
        [tokenHash],
    );
}

export async function changeAdminPassword({
    adminId,
    expectedPasswordHash,
    passwordHash,
    tokenHash,
}) {
    return withTransaction(async (tx) => {
        const admin = await tx.queryOne(
            `SELECT id, password_hash, status
             FROM admin_users
             WHERE id = ?
             FOR UPDATE`,
            [adminId],
        );

        if (
            !admin
            || admin.status !== 'active'
            || admin.password_hash !== expectedPasswordHash
        ) {
            return false;
        }

        const session = await tx.queryOne(
            `SELECT id
             FROM admin_sessions
             WHERE admin_id = ?
               AND token_hash = ?
               AND revoked_at IS NULL
               AND expires_at > UTC_TIMESTAMP()
             FOR UPDATE`,
            [adminId, tokenHash],
        );

        if (!session) {
            return false;
        }

        await tx.execute(
            `UPDATE admin_users
             SET password_hash = ?,
                 password_changed_at = UTC_TIMESTAMP()
             WHERE id = ?`,
            [passwordHash, adminId],
        );

        await tx.execute(
            `UPDATE admin_sessions
             SET revoked_at = UTC_TIMESTAMP()
             WHERE admin_id = ?
               AND revoked_at IS NULL`,
            [adminId],
        );

        return true;
    });
}

export async function deleteExpiredAdminSessions() {
    return execute(
        `DELETE FROM admin_sessions
         WHERE expires_at <= UTC_TIMESTAMP()
            OR revoked_at IS NOT NULL
         LIMIT 1000`,
    );
}
