import bcrypt from 'bcryptjs';

import {
    withTransaction,
} from '../../config/database.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    ACCOUNT_CAPABILITIES,
    ACCOUNT_EVENTS,
} from './account.constants.js';

import * as repository from './account.repository.js';

function fail(status, message, code) {
    throw new ApiError(status, message, { code });
}

function normalizeProfile(profile) {
    if (!profile) {
        fail(404, 'Administrator not found.', 'ADMIN_NOT_FOUND');
    }

    return {
        ...profile,
        id: String(profile.id),
    };
}

function paginate(result, filters) {
    const total = result.total;
    const totalPages = Math.ceil(total / filters.limit);

    return {
        items: result.items.map((item) => ({
            ...item,
            id: String(item.id),
        })),
        pagination: {
            page: filters.page,
            limit: filters.limit,
            total,
            totalPages,
            hasPrevious: filters.page > 1,
            hasNext: filters.page < totalPages,
        },
    };
}

async function requireCurrentAccount(
    tx,
    admin,
    currentPassword = null,
) {
    const account = await repository.lockAdministrator(
        tx,
        admin.id,
    );

    if (!account || account.status !== 'active') {
        fail(401, 'Administrator session is invalid.', 'ADMIN_SESSION_INVALID');
    }

    const session = await repository.lockCurrentSession(
        tx,
        admin,
    );

    if (!session) {
        fail(401, 'Administrator session is invalid.', 'ADMIN_SESSION_INVALID');
    }

    if (currentPassword !== null) {
        const verified = await bcrypt.compare(
            currentPassword,
            account.password_hash,
        );

        if (!verified) {
            fail(403, 'Current password is incorrect.', 'CURRENT_PASSWORD_INVALID');
        }
    }

    return account;
}

async function requireManagementLock(tx) {
    const lock = await repository.lockAccountManagement(tx);

    if (!lock) {
        fail(
            503,
            'Account management is unavailable.',
            'ACCOUNT_MANAGEMENT_UNAVAILABLE',
        );
    }
}

export async function getAccountOverview(admin) {
    const profile = normalizeProfile(
        await repository.findProfile(admin.id),
    );

    const sessions = await repository.listSessions(
        admin.id,
        1,
        1,
    );

    return {
        profile,
        activeSessionCount: sessions.total,
        currentSessionId: admin.sessionId,
        sessionDurationHours: 8,
        accessModel: 'full_administrator',
        capabilities: ACCOUNT_CAPABILITIES,
    };
}

export async function updateAccountProfile(admin, input) {
    return withTransaction(async (tx) => {
        await requireCurrentAccount(tx, admin);

        await repository.updateProfile(
            tx,
            admin.id,
            input,
        );

        await repository.recordActivity(
            tx,
            admin.id,
            admin.id,
            ACCOUNT_EVENTS.PROFILE_UPDATED,
        );

        return normalizeProfile(
            await repository.findProfile(admin.id, tx),
        );
    });
}

export async function getAccountSessions(admin, filters) {
    const result = paginate(
        await repository.listSessions(
            admin.id,
            filters.page,
            filters.limit,
        ),
        filters,
    );

    return {
        ...result,
        items: result.items.map((session) => ({
            ...session,
            isCurrent: session.id === admin.sessionId,
        })),
        deviceIdentificationAvailable: false,
    };
}

export async function revokeAccountSession(
    admin,
    sessionId,
    input,
) {
    if (sessionId === admin.sessionId) {
        fail(
            409,
            'Use logout to end the current session.',
            'CURRENT_SESSION_PROTECTED',
        );
    }

    return withTransaction(async (tx) => {
        await requireCurrentAccount(
            tx,
            admin,
            input.currentPassword,
        );

        const result = await repository.revokeSession(
            tx,
            admin.id,
            sessionId,
        );

        if (result.affectedRows !== 1) {
            fail(
                404,
                'Active session not found.',
                'SESSION_NOT_FOUND',
            );
        }

        await repository.recordActivity(
            tx,
            admin.id,
            admin.id,
            ACCOUNT_EVENTS.SESSION_REVOKED,
        );

        return {
            revoked: true,
            sessionId,
        };
    });
}

export async function revokeOtherAccountSessions(admin, input) {
    return withTransaction(async (tx) => {
        await requireCurrentAccount(
            tx,
            admin,
            input.currentPassword,
        );

        const result = await repository.revokeOtherSessions(
            tx,
            admin,
        );

        const revokedCount = Number(result.affectedRows);

        await repository.recordActivity(
            tx,
            admin.id,
            admin.id,
            ACCOUNT_EVENTS.OTHER_SESSIONS_REVOKED,
            { revokedCount },
        );

        return {
            revokedCount,
            currentSessionPreserved: true,
        };
    });
}

export async function getAccountActivity(admin, filters) {
    return {
        ...paginate(
            await repository.listActivity(
                admin.id,
                filters.page,
                filters.limit,
            ),
            filters,
        ),
        completeLoginHistory: false,
    };
}

export async function getAdministrators(filters) {
    return paginate(
        await repository.listAdministrators(filters),
        filters,
    );
}

export async function getAdministrator(id) {
    return normalizeProfile(
        await repository.findProfile(id),
    );
}

export async function createAdministrator(admin, input) {
    // Match the administrator password length contract.
    // Passwords are never stored in activity metadata.

    const passwordHash = await bcrypt.hash(
        input.password,
        12,
    );

    try {
        return await withTransaction(async (tx) => {
            await requireManagementLock(tx);

            await requireCurrentAccount(
                tx,
                admin,
                input.currentPassword,
            );

            const id = await repository.insertAdministrator(
                tx,
                {
                    firstName: input.firstName,
                    lastName: input.lastName,
                    email: input.email,
                    passwordHash,
                },
            );

            await repository.recordActivity(
                tx,
                admin.id,
                id,
                ACCOUNT_EVENTS.ADMINISTRATOR_CREATED,
            );

            return normalizeProfile(
                await repository.findProfile(id, tx),
            );
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            fail(
                409,
                'An administrator already uses this email.',
                'ADMIN_EMAIL_EXISTS',
            );
        }

        throw error;
    }
}

export async function changeAdministratorStatus(
    admin,
    targetId,
    input,
) {
    if (targetId === admin.id) {
        fail(
            409,
            'You cannot change your own administrator status.',
            'SELF_STATUS_CHANGE_PROHIBITED',
        );
    }

    return withTransaction(async (tx) => {
        await requireManagementLock(tx);

        await requireCurrentAccount(
            tx,
            admin,
            input.currentPassword,
        );

        const target = await repository.lockAdministrator(
            tx,
            targetId,
        );

        if (!target) {
            fail(404, 'Administrator not found.', 'ADMIN_NOT_FOUND');
        }

        if (target.status !== input.expectedStatus) {
            fail(
                409,
                'Administrator status has changed. Refresh and try again.',
                'ADMIN_STATUS_CONFLICT',
            );
        }

        if (target.status === input.status) {
            return {
                changed: false,
                administrator: normalizeProfile(
                    await repository.findProfile(targetId, tx),
                ),
            };
        }

        if (input.status === 'inactive') {
            const activeCount =
                await repository.countActiveAdministrators(tx);

            if (activeCount <= 1) {
                fail(
                    409,
                    'The last active administrator cannot be deactivated.',
                    'LAST_ACTIVE_ADMIN_PROTECTED',
                );
            }
        }

        await repository.updateAdministratorStatus(
            tx,
            targetId,
            input.status,
        );

        let revokedCount = 0;

        if (input.status === 'inactive') {
            const result = await repository.revokeAllSessions(
                tx,
                targetId,
            );

            revokedCount = Number(result.affectedRows);
        }

        await repository.recordActivity(
            tx,
            admin.id,
            targetId,
            input.status === 'active'
                ? ACCOUNT_EVENTS.ADMINISTRATOR_ACTIVATED
                : ACCOUNT_EVENTS.ADMINISTRATOR_DEACTIVATED,
            {
                previousStatus: target.status,
                status: input.status,
                revokedCount,
            },
        );

        return {
            changed: true,
            revokedCount,
            administrator: normalizeProfile(
                await repository.findProfile(targetId, tx),
            ),
        };
    });
}
