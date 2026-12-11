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
    validatePassword,
} from '../src/utils/password.js';

import {
    createAdmin,
    findAdminByEmail,
} from '../src/modules/auth/admin/auth.repository.js';

import {
    closeDatabaseConnection,
} from '../src/config/database.js';

// ==================================================
// 1. ADMINISTRATOR INPUT SCHEMA
// ==================================================

const schema = z.object({
    firstName: z
        .string()
        .trim()
        .min(1)
        .max(100),

    lastName: z
        .string()
        .trim()
        .min(1)
        .max(100),

    email: z
        .string()
        .trim()
        .email()
        .max(254),
});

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
// 3. HIDDEN PASSWORD INPUT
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
// 4. COLLECT ADMINISTRATOR DETAILS
// ==================================================

async function collectAdminDetails(terminal) {
    while (true) {
        const result = schema.safeParse({
            firstName: await terminal.question(
                'First name: ',
            ),

            lastName: await terminal.question(
                'Last name: ',
            ),

            email: await terminal.question(
                'Email: ',
            ),
        });

        if (result.success) {
            return {
                ...result.data,

                email: result.data.email.toLowerCase(),
            };
        }

        console.error(
            '\nInvalid administrator details.',
        );

        for (const issue of result.error.issues) {
            console.error(
                `- ${issue.path.join('.')}: ${issue.message}`,
            );
        }

        console.log(
            '\nPlease enter your details again.\n',
        );
    }
}

// ==================================================
// 5. COLLECT AND VALIDATE PASSWORD
// ==================================================

async function collectPassword(
    terminal,
    output,
) {
    while (true) {
        const password = await promptPassword(
            terminal,
            output,
            'Password: ',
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
                '\nPassword does not meet the configured security policy.',
            );

            if (Array.isArray(validation.errors)) {
                for (const error of validation.errors) {
                    console.error(`- ${error}`);
                }
            } else if (
                typeof validation.message === 'string'
            ) {
                console.error(
                    validation.message,
                );
            }

            console.log(
                'Please choose another password.\n',
            );

            continue;
        }

        const confirmation = await promptPassword(
            terminal,
            output,
            'Confirm password: ',
        );

        if (password !== confirmation) {
            console.error(
                '\nPasswords do not match. Please try again.\n',
            );

            continue;
        }

        return password;
    }
}

// ==================================================
// 6. ADMINISTRATOR CREATION
// ==================================================

async function main() {
    if (!stdin.isTTY || !stdout.isTTY) {
        throw new Error(
            'Administrator creation requires an interactive terminal.',
        );
    }

    console.log(
        '\n==========================================',
    );

    console.log(
        'SUE ADMINISTRATOR ACCOUNT CREATION',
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

    let input;
    let password;

    try {
        // Collect administrator information.

        input = await collectAdminDetails(
            terminal,
        );

        // Prevent duplicate administrator accounts.

        const existing = await findAdminByEmail(
            input.email,
        );

        if (existing) {
            throw new Error(
                'An administrator with this email already exists.',
            );
        }

        // Allow the administrator to choose
        // their own secure password.

        console.log(
            '\nChoose your administrator password.',
        );

        console.log(
            'Password input will be hidden for security.\n',
        );

        password = await collectPassword(
            terminal,
            output,
        );
    } finally {
        output.muted = false;

        terminal.close();
    }

    // Hash the password before database storage.

    const passwordHash = await hashPassword(
        password,
    );

    // Remove the plaintext password reference.

    password = undefined;

    // Create the administrator account.

    await createAdmin({
        firstName: input.firstName,

        lastName: input.lastName,

        email: input.email,

        passwordHash,
    });

    // Display account details without exposing
    // the administrator's password.

    console.log(
        '\n==========================================',
    );

    console.log(
        'ADMINISTRATOR CREATED SUCCESSFULLY',
    );

    console.log(
        '==========================================\n',
    );

    console.log(
        `First name: ${input.firstName}`,
    );

    console.log(
        `Last name: ${input.lastName}`,
    );

    console.log(
        `Email: ${input.email}`,
    );

    console.log(
        'Password: Configured successfully',
    );

    console.log(
        '\nYou can now sign in using your email and chosen password.',
    );
}

// ==================================================
// 7. APPLICATION ENTRY POINT
// ==================================================

try {
    await main();
} catch (error) {
    console.error(
        '\nAdministrator creation failed.',
    );

    console.error(
        `Error: ${error.code ?? error.name ?? 'UNKNOWN_ERROR'}`,
    );

    console.error(
        `Message: ${error.message}`,
    );

    process.exitCode = 1;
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
