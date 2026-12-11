import {
    generateSecureToken,
    hashToken,
} from '../../../utils/password.js';

import {
    ApiError,
} from '../../../utils/api-error.js';

import {
    createAdminSession,
    findActiveAdminSession,
    revokeAdminSession,
} from './auth.repository.js';

export const ADMIN_SESSION_DURATION_MS =
    8 * 60 * 60 * 1000;

export function getAdminToken(req) {
    const authorization =
        req.get('authorization');

    if (typeof authorization !== 'string') {
        return null;
    }

    const match = authorization.match(
        /^Bearer ([a-f0-9]{64})$/i,
    );

    return match ? match[1] : null;
}

export async function issueAdminSession(admin) {
    const token = generateSecureToken(32);

    const expiresAt = new Date(
        Date.now() + ADMIN_SESSION_DURATION_MS,
    );

    const databaseExpiry = expiresAt
        .toISOString()
        .slice(0, 19)
        .replace('T', ' ');

    const created = await createAdminSession({
        adminId: String(admin.id),
        expectedPasswordHash: admin.password_hash,
        tokenHash: hashToken(token),
        expiresAt: databaseExpiry,
    });

    if (!created) {
        throw ApiError.unauthorized(
            'Unable to establish administrator session.',
            'ADMIN_AUTHENTICATION_FAILED',
        );
    }

    return {
        token,
        tokenType: 'Bearer',
        expiresAt: expiresAt.toISOString(),
        expiresIn: ADMIN_SESSION_DURATION_MS / 1000,
    };
}

export async function authenticateAdminToken(token) {
    if (
        typeof token !== 'string'
        || !/^[a-f0-9]{64}$/i.test(token)
    ) {
        throw ApiError.unauthorized(
            'Administrator authentication is required.',
            'ADMIN_AUTHENTICATION_REQUIRED',
        );
    }

    const session = await findActiveAdminSession(
        hashToken(token),
    );

    if (!session) {
        throw ApiError.unauthorized(
            'Administrator session is invalid or expired.',
            'ADMIN_SESSION_INVALID',
        );
    }

    return Object.freeze({
        id: String(session.admin_id),
        sessionId: String(session.session_id),
        firstName: session.first_name,
        lastName: session.last_name,
        email: session.email,
        status: session.status,
    });
}

export async function logoutAdminSession(token) {
    if (token) {
        await revokeAdminSession(hashToken(token));
    }

    return {
        loggedOut: true,
    };
}
