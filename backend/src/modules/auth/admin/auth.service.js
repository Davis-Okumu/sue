import bcrypt from 'bcryptjs';

import {
    randomBytes,
} from 'node:crypto';

import {
    ApiError,
} from '../../../utils/api-error.js';

import {
    hashPassword,
    verifyPassword,
    validatePassword,
    hashToken,
} from '../../../utils/password.js';

import {
    findAdminByEmail,
    findAdminById,
    changeAdminPassword,
} from './auth.repository.js';

import {
    issueAdminSession,
    logoutAdminSession,
} from './session.service.js';

let dummyHashPromise;

function getDummyHash() {
    dummyHashPromise ??= bcrypt.hash(
        randomBytes(32).toString('hex'),
        12,
    );

    return dummyHashPromise;
}

function invalidCredentials() {
    return ApiError.unauthorized(
        'Invalid email address or password.',
        'ADMIN_INVALID_CREDENTIALS',
    );
}

export function serializeAdmin(admin) {
    return {
        id: String(admin.id),
        firstName: admin.first_name,
        lastName: admin.last_name,
        email: admin.email,
        status: admin.status,
        lastLoginAt: admin.last_login_at ?? null,
        createdAt: admin.created_at ?? null,
    };
}

export async function loginAdmin({
    email,
    password,
}) {
    const normalizedEmail =
        email.trim().toLowerCase();

    const admin = await findAdminByEmail(
        normalizedEmail,
    );

    const passwordHash =
        admin?.password_hash
        ?? await getDummyHash();

    const validPassword = await verifyPassword(
        password,
        passwordHash,
    );

    if (
        !admin
        || !validPassword
        || admin.status !== 'active'
    ) {
        throw invalidCredentials();
    }

    const session = await issueAdminSession(admin);

    const profile = await findAdminById(admin.id);

    return {
        admin: serializeAdmin(profile),
        ...session,
    };
}

export async function getAdminProfile(adminId) {
    const admin = await findAdminById(adminId);

    if (!admin || admin.status !== 'active') {
        throw ApiError.unauthorized(
            'Administrator account is unavailable.',
            'ADMIN_ACCOUNT_UNAVAILABLE',
        );
    }

    return serializeAdmin(admin);
}

export async function updateAdminPassword({
    admin,
    token,
    currentPassword,
    newPassword,
}) {
    const account = await findAdminByEmail(
        admin.email,
    );

    if (
        !account
        || String(account.id) !== String(admin.id)
        || account.status !== 'active'
        || !await verifyPassword(
            currentPassword,
            account.password_hash,
        )
    ) {
        throw ApiError.badRequest(
            'The current password is incorrect.',
            'ADMIN_CURRENT_PASSWORD_INVALID',
        );
    }

    const validation = validatePassword(newPassword);

    if (!validation.valid || newPassword.length < 12) {
        throw ApiError.badRequest(
            validation.valid
                ? 'Use at least 12 characters.'
                : validation.message,
            'ADMIN_PASSWORD_INVALID',
        );
    }

    if (currentPassword === newPassword) {
        throw ApiError.badRequest(
            'Choose a different password.',
            'ADMIN_PASSWORD_UNCHANGED',
        );
    }

    const passwordHash = await hashPassword(
        newPassword,
    );

    const changed = await changeAdminPassword({
        adminId: admin.id,
        expectedPasswordHash: account.password_hash,
        passwordHash,
        tokenHash: hashToken(token),
    });

    if (!changed) {
        throw ApiError.conflict(
            'Account information changed. Sign in again.',
            'ADMIN_PASSWORD_CHANGE_CONFLICT',
        );
    }

    return {
        passwordChanged: true,
        requiresLogin: true,
    };
}

export async function logoutAdmin(token) {
    return logoutAdminSession(token);
}
