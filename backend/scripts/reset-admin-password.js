import {
    createInterface,
} from 'node:readline/promises';

import {
    stdin,
    stdout,
} from 'node:process';

import {
    Writable,
} from 'node:stream';

import {
    z,
} from 'zod';

import {
    hashPassword,
    verifyPassword,
    validatePassword,
} from '../src/utils/password.js';

import {
    findAdminByEmail,
} from '../src/modules/auth/admin/auth.repository.js';

import {
    withTransaction,
    closeDatabaseConnection,
} from '../src/config/database.js';

// ==================================================
// 1. CONFIGURATION
// ==================================================

const MINIMUM_ADMIN_PASSWORD_LENGTH = 12;

const emailSchema = z
    .string()
    .trim()
    .email()
    .max(254);

// ==================================================
// 2. SECURE TERMINAL OUTPUT
// ==================================================

class SecureTerminalOutput extends Writable {
    constructor() {
        super();

        this.muted = false;
    }

    get isTTY() {
        return stdout.isTTY;
    }

    get columns() {
        return stdout.columns || 80;
    }

    _write(chunk, encoding, callback) {
        if (this.muted) {
            callback();

            return;
        }

        stdout.write(
            chunk,
            encoding,
            callback,
        );
    }
}

// ==================================================
// 3. HIDDEN PASSWORD PROMPT
// ==================================================

async function promptPassword(
    terminal,
    output,
    prompt,
) {
    stdout.write(prompt);

    output.muted = true;

    try {
        return await terminal.question('');
    } finally {
        output.muted = false;

        stdout.write('\n');
    }
}

// ==================================================
// 4. COLLECT ADMINISTRATOR EMAIL
// ==================================================

async function collectEmail(terminal) {
    while (true) {
        const input = await terminal.question(
            'Administrator email: ',
        );

        const result = emailSchema.safeParse(input);

        if (result.success) {
            return result.data.toLowerCase();
        }

        console.error(
            'Enter a valid email address.\n',
        );
    }
}

// ==================================================
// 5. COLLECT NEW PASSWORD
// ==================================================

async function collectNewPassword(
    terminal,
    output,
    currentPasswordHash,
) {
    while (true) {
        const password = await promptPassword(
            terminal,
            output,
            'New password: ',
        );

        if (!password) {
            console.error(
                'Password cannot be empty.\n',
            );

            continue;
        }

        const validation = validatePassword(
            password,
        );

        if (!validation.valid) {
            console.error(
                `${validation.message}\n`,
            );

            continue;
        }

        if (
            password.length
            < MINIMUM_ADMIN_PASSWORD_LENGTH
        ) {
            console.error(
                `Password must contain at least ${MINIMUM_ADMIN_PASSWORD_LENGTH} characters.\n`,
            );

            continue;
        }

        const passwordUnchanged =
            await verifyPassword(
                password,
                currentPasswordHash,
            );

        if (passwordUnchanged) {
            console.error(
                'Choose a password different from the existing password.\n',
            );

            continue;
        }

        const confirmation = await promptPassword(
            terminal,
            output,
            'Confirm new password: ',
        );

        if (password !== confirmation) {
            console.error(
                'Passwords do not match. Please try again.\n',
            );

            continue;
        }

        return password;
    }
}

// ==================================================
// 6. TRANSACTIONAL PASSWORD RESET
// ==================================================

async function resetAdministratorPassword({
    adminId,
    expectedEmail,
    expectedPasswordHash,
    passwordHash,
}) {
    return withTransaction(async (tx) => {
        // Lock the administrator record to prevent
        // concurrent password changes and session creation.

        const admin = await tx.queryOne(
            `SELECT
                id,
                email,
                status,
                password_hash
             FROM admin_users
             WHERE id = ?
             FOR UPDATE`,
            [adminId],
        );

        if (!admin) {
            throw new Error(
                'Administrator account no longer exists.',
            );
        }

        if (admin.status !== 'active') {
            throw new Error(
                'Cannot reset the password of an inactive administrator.',
            );
        }

        if (
            admin.email.toLowerCase()
            !== expectedEmail
        ) {
            throw new Error(
                'Administrator email changed. Restart the password reset.',
            );
        }

        if (
            admin.password_hash
            !== expectedPasswordHash
        ) {
            throw new Error(
                'Administrator password changed concurrently. Restart the password reset.',
            );
        }

        // Update the administrator password.

        const passwordResult = await tx.execute(
            `UPDATE admin_users
             SET
                password_hash = ?,
                password_changed_at = UTC_TIMESTAMP()
             WHERE id = ?`,
            [
                passwordHash,
                adminId,
            ],
        );

        if (passwordResult.affectedRows !== 1) {
            throw new Error(
                'Administrator password update failed.',
            );
        }

        // Revoke every previously issued,
        // unrevoked administrator session.

        const sessionResult = await tx.execute(
            `UPDATE admin_sessions
             SET revoked_at = UTC_TIMESTAMP()
             WHERE admin_id = ?
               AND revoked_at IS NULL`,
            [adminId],
        );

        return {
            passwordReset: true,

            revokedSessions:
                sessionResult.affectedRows,
        };
    });
}

// ==================================================
// 7. RESET CONFIRMATION
// ==================================================

async function confirmReset(
    terminal,
    admin,
) {
    console.log(
        '\nAdministrator account found.',
    );

    console.log(
        `Name: ${admin.first_name} ${admin.last_name}`,
    );

    console.log(
        `Email: ${admin.email}`,
    );

    console.log(
        `Status: ${admin.status}`,
    );

    console.log(
        '\nResetting this password will revoke all existing unrevoked sessions.',
    );

    const confirmation = await terminal.question(
        '\nType RESET to continue: ',
    );

    return confirmation.trim() === 'RESET';
}

// ==================================================
// 8. MAIN PASSWORD RESET WORKFLOW
// ==================================================

async function main() {
    if (!stdin.isTTY || !stdout.isTTY) {
        throw new Error(
            'Password reset requires an interactive terminal.',
        );
    }

    console.log(
        '\n==========================================',
    );

    console.log(
        'SUE ADMINISTRATOR PASSWORD RESET',
    );

    console.log(
        '==========================================\n',
    );

    const output = new SecureTerminalOutput();

    const terminal = createInterface({
        input: stdin,
        output,
        terminal: true,
        historySize: 0,
    });

    // Exit cleanly if the operator presses Ctrl+C.

    terminal.on('SIGINT', () => {
        output.muted = false;

        stdout.write('\nPassword reset cancelled.\n');

        terminal.close();

        process.exitCode = 130;
    });

    let admin;
    let password;

    try {
        const email = await collectEmail(
            terminal,
        );

        admin = await findAdminByEmail(
            email,
        );

        if (!admin) {
            throw new Error(
                'No administrator account exists with this email.',
            );
        }

        if (admin.status !== 'active') {
            throw new Error(
                'The administrator account is inactive.',
            );
        }

        const confirmed = await confirmReset(
            terminal,
            admin,
        );

        if (!confirmed) {
            console.log(
                '\nPassword reset cancelled. No changes were made.',
            );

            return;
        }

        console.log(
            '\nChoose a new administrator password.',
        );

        console.log(
            `Minimum length: ${MINIMUM_ADMIN_PASSWORD_LENGTH} characters.`,
        );

        console.log(
            'Password input will be hidden.\n',
        );

        password = await collectNewPassword(
            terminal,
            output,
            admin.password_hash,
        );
    } finally {
        output.muted = false;

        terminal.close();
    }

    // Hash the new password before database storage.

    const passwordHash = await hashPassword(
        password,
    );

    password = undefined;

    // Reset the password and revoke sessions
    // within a single database transaction.

    const result = await resetAdministratorPassword({
        adminId: admin.id,

        expectedEmail:
            admin.email.toLowerCase(),

        expectedPasswordHash:
            admin.password_hash,

        passwordHash,
    });

    console.log(
        '\n==========================================',
    );

    console.log(
        'ADMINISTRATOR PASSWORD RESET SUCCESSFUL',
    );

    console.log(
        '==========================================\n',
    );

    console.log(
        `Administrator: ${admin.first_name} ${admin.last_name}`,
    );

    console.log(
        `Email: ${admin.email}`,
    );

    console.log(
        `Sessions revoked: ${result.revokedSessions}`,
    );

    console.log(
        'Password: Updated successfully',
    );

    console.log(
        '\nSign in using your email and new password.',
    );
}

// ==================================================
// 9. APPLICATION ENTRY POINT
// ==================================================

try {
    await main();
} catch (error) {
    if (process.exitCode !== 130) {
        console.error(
            '\nAdministrator password reset failed.',
        );

        console.error(
            `Error: ${error.code ?? error.name ?? 'UNKNOWN_ERROR'}`,
        );

        console.error(
            `Message: ${error.message}`,
        );

        process.exitCode = 1;
    }
} finally {
    try {
        await closeDatabaseConnection();
    } catch (error) {
        console.error(
            'Database connection cleanup failed:',
            error.code ?? error.name,
        );

        process.exitCode = 1;
    }
}
