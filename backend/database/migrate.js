import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

import {
    readFile,
    readdir,
} from 'node:fs/promises';

import {
    resolve,
    dirname,
} from 'node:path';

import {
    fileURLToPath,
} from 'node:url';

import {
    createHash,
} from 'node:crypto';

// ==================================================
// 1. ENVIRONMENT CONFIGURATION
// ==================================================

const directory = dirname(
    fileURLToPath(import.meta.url),
);

const projectDirectory = resolve(
    directory,
    '..',
);

dotenv.config({
    path: resolve(projectDirectory, '.env'),
    quiet: true,
});

const migrationsDirectory = resolve(
    directory,
    'migrations',
);

const seedsDirectory = resolve(
    directory,
    'seeds',
);

const databaseName = process.env.DB_NAME || 'sue';

const command = String(
    process.argv[2] || 'migrate',
).toLowerCase();

const supportedCommands = new Set([
    'create',
    'migrate',
    'seed',
    'setup',
    'status',
    'verify',
]);

const protectedDatabases = new Set([
    'mysql',
    'information_schema',
    'performance_schema',
    'sys',
]);

const databaseCharset = 'utf8mb4';

const databaseCollation = 'utf8mb4_0900_ai_ci';

const migrationLockName = `sue:${createHash('sha256')
    .update(databaseName.toLowerCase())
    .digest('hex')
    .slice(0, 48)}`;

let connection = null;
let provisioningConnection = null;
let migrationLockAcquired = false;

// ==================================================
// 2. LOGGING
// ==================================================

function printSection(title) {
    console.log(`\n===== ${title} =====\n`);
}

function printHeader() {
    console.log(
        '\n==========================================',
    );

    console.log('SUE DATABASE MANAGEMENT');

    console.log(
        '==========================================',
    );

    console.log(`Command: ${command}`);
    console.log(`Database: ${databaseName}`);
}

// ==================================================
// 3. CONFIGURATION VALIDATION
// ==================================================

function validateConfiguration() {
    if (!supportedCommands.has(command)) {
        throw new Error(
            `Unsupported database command: ${command}`,
        );
    }

    if (
        String(process.env.NODE_ENV || '')
            .trim()
            .toLowerCase() === 'production'
    ) {
        throw new Error(
            'This development database runner cannot execute in production.',
        );
    }

    if (!/^[a-zA-Z0-9_]{1,64}$/.test(databaseName)) {
        throw new Error(
            'Invalid database name.',
        );
    }

    if (
        protectedDatabases.has(
            databaseName.toLowerCase(),
        )
    ) {
        throw new Error(
            'Operations on protected system databases are prohibited.',
        );
    }

    if (!process.env.DB_USER) {
        throw new Error(
            'DB_USER must be configured in .env.',
        );
    }

    const port = Number(
        process.env.DB_PORT || 3306,
    );

    if (
        !Number.isInteger(port)
        || port < 1
        || port > 65535
    ) {
        throw new Error(
            'Invalid DB_PORT configuration.',
        );
    }

    if (
        process.env.DB_PROVISION_USER
        && process.env.DB_PROVISION_PASSWORD === undefined
    ) {
        throw new Error(
            'DB_PROVISION_PASSWORD is required when DB_PROVISION_USER is configured.',
        );
    }
}

// ==================================================
// 4. SAFE DATABASE IDENTIFIERS
// ==================================================

function quoteIdentifier(value) {
    if (
        typeof value !== 'string'
        || !/^[a-zA-Z0-9_]{1,64}$/.test(value)
    ) {
        throw new Error(
            `Invalid SQL identifier: ${value}`,
        );
    }

    return `\`${value}\``;
}

// ==================================================
// 5. MYSQL CONNECTION OPTIONS
// ==================================================

function getConnectionOptions({
    provisioning = false,
    includeDatabase = false,
} = {}) {
    const useProvisioningAccount =
        provisioning
        && Boolean(process.env.DB_PROVISION_USER);

    const options = {
        host:
            process.env.DB_HOST || '127.0.0.1',

        port:
            Number(process.env.DB_PORT || 3306),

        user: useProvisioningAccount
            ? process.env.DB_PROVISION_USER
            : process.env.DB_USER,

        password: useProvisioningAccount
            ? process.env.DB_PROVISION_PASSWORD
            : process.env.DB_PASSWORD || '',

        charset: databaseCharset,

        timezone: 'Z',

        multipleStatements: true,

        connectTimeout: 10000,
    };

    if (includeDatabase) {
        options.database = databaseName;
    }

    return options;
}

// ==================================================
// 6. CONNECT TO DATABASE
// ==================================================

async function connectDatabase() {
    connection = await mysql.createConnection(
        getConnectionOptions({
            includeDatabase: true,
        }),
    );

    await connection.query(
        "SET time_zone = '+00:00'",
    );

    console.log(
        `Connected to database: ${databaseName}`,
    );
}

// ==================================================
// 7. AUTOMATIC DATABASE PROVISIONING
// ==================================================

async function ensureDatabaseExists() {
    printSection('DATABASE PROVISIONING');

    try {
        await connectDatabase();

        console.log(
            `Database already exists: ${databaseName}`,
        );

        console.log(
            'Existing database and data preserved.',
        );

        return;
    } catch (error) {
        if (connection) {
            await connection.end().catch(() => { });

            connection = null;
        }

        const databaseMissing =
            error.code === 'ER_BAD_DB_ERROR'
            || error.errno === 1049;

        if (!databaseMissing) {
            throw error;
        }
    }

    console.log(
        `Database does not exist: ${databaseName}`,
    );

    try {
        provisioningConnection =
            await mysql.createConnection(
                getConnectionOptions({
                    provisioning: true,
                    includeDatabase: false,
                }),
            );

        console.log(
            'Database provisioning connection established.',
        );

        await provisioningConnection.query(`
            CREATE DATABASE IF NOT EXISTS
                ${quoteIdentifier(databaseName)}
            CHARACTER SET ${databaseCharset}
            COLLATE ${databaseCollation}
        `);

        console.log(
            `Database ensured: ${databaseName}`,
        );
    } finally {
        if (provisioningConnection) {
            await provisioningConnection.end();

            provisioningConnection = null;
        }
    }

    await connectDatabase();
}

// ==================================================
// 8. MIGRATION ADVISORY LOCK
// ==================================================

async function acquireMigrationLock() {
    const [rows] = await connection.execute(
        'SELECT GET_LOCK(?, 30) AS acquired',
        [migrationLockName],
    );

    if (Number(rows[0]?.acquired) !== 1) {
        throw new Error(
            'Unable to acquire database migration lock.',
        );
    }

    migrationLockAcquired = true;

    console.log(
        'Migration lock acquired.',
    );
}

async function releaseMigrationLock() {
    if (
        !connection
        || !migrationLockAcquired
    ) {
        return;
    }

    await connection.execute(
        'SELECT RELEASE_LOCK(?)',
        [migrationLockName],
    );

    migrationLockAcquired = false;

    console.log(
        'Migration lock released.',
    );
}

// ==================================================
// 9. TABLE EXISTENCE
// ==================================================

async function tableExists(tableName) {
    const [rows] = await connection.execute(
        `
            SELECT COUNT(*) AS total
            FROM information_schema.tables
            WHERE table_schema = ?
              AND table_name = ?
        `,
        [
            databaseName,
            tableName,
        ],
    );

    return Number(rows[0]?.total) > 0;
}

// ==================================================
// 10. MIGRATION TRACKING TABLE
// ==================================================

async function createMigrationTable() {
    await connection.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
            id BIGINT UNSIGNED
                AUTO_INCREMENT PRIMARY KEY,

            filename VARCHAR(255)
                NOT NULL UNIQUE,

            checksum CHAR(64) NULL,

            status VARCHAR(20)
                NOT NULL DEFAULT 'applied',

            execution_time_ms
                BIGINT UNSIGNED NULL,

            executed_at DATETIME
                NOT NULL DEFAULT CURRENT_TIMESTAMP

        ) ENGINE=InnoDB
          DEFAULT CHARSET=utf8mb4
          COLLATE=utf8mb4_0900_ai_ci
    `);

    const [columns] = await connection.query(`
        SHOW COLUMNS FROM schema_migrations
    `);

    const existingColumns = new Set(
        columns.map((column) => column.Field),
    );

    const requiredColumns = [
        {
            name: 'checksum',
            definition: 'CHAR(64) NULL',
        },
        {
            name: 'status',
            definition:
                "VARCHAR(20) NOT NULL DEFAULT 'applied'",
        },
        {
            name: 'execution_time_ms',
            definition:
                'BIGINT UNSIGNED NULL',
        },
    ];

    for (const column of requiredColumns) {
        if (existingColumns.has(column.name)) {
            continue;
        }

        await connection.query(`
            ALTER TABLE schema_migrations
            ADD COLUMN
                ${quoteIdentifier(column.name)}
                ${column.definition}
        `);

        console.log(
            `Tracking table upgraded: ${column.name}`,
        );
    }
}

// ==================================================
// 11. SEED TRACKING TABLE
// ==================================================

async function createSeedTable() {
    await connection.query(`
        CREATE TABLE IF NOT EXISTS schema_seeds (
            id BIGINT UNSIGNED
                AUTO_INCREMENT PRIMARY KEY,

            filename VARCHAR(255)
                NOT NULL UNIQUE,

            checksum CHAR(64)
                NOT NULL,

            executed_at DATETIME
                NOT NULL DEFAULT CURRENT_TIMESTAMP

        ) ENGINE=InnoDB
          DEFAULT CHARSET=utf8mb4
          COLLATE=utf8mb4_0900_ai_ci
    `);
}

// ==================================================
// 12. SQL FILE DISCOVERY
// ==================================================

async function getSqlFiles(folder) {
    const entries = await readdir(
        folder,
        {
            withFileTypes: true,
        },
    );

    return entries
        .filter(
            (entry) =>
                entry.isFile()
                && entry.name
                    .toLowerCase()
                    .endsWith('.sql'),
        )
        .map((entry) => entry.name)
        .sort();
}

// ==================================================
// 13. CHECKSUM GENERATION
// ==================================================

function calculateChecksum(sql) {
    return createHash('sha256')
        .update(sql, 'utf8')
        .digest('hex');
}

// ==================================================
// 14. LOAD SQL FILE
// ==================================================

async function loadSqlFile(folder, filename) {
    const sql = await readFile(
        resolve(folder, filename),
        'utf8',
    );

    return {
        filename,
        sql,
        checksum: calculateChecksum(sql),
    };
}

// ==================================================
// 15. SQL LEXICAL INSPECTION
// ==================================================

function inspectSql(sql, filename) {
    if (typeof sql !== 'string') {
        throw new Error(
            `Invalid SQL content: ${filename}`,
        );
    }

    const statements = [];

    let current = '';
    let index = 0;

    // Ignore a UTF-8 BOM in the inspection copy.

    if (sql.charCodeAt(0) === 0xFEFF) {
        index = 1;
    }

    while (index < sql.length) {
        const character = sql[index];

        const next = sql[index + 1];

        // ------------------------------------------
        // Single-line SQL comments
        // ------------------------------------------

        if (
            character === '#'
            || (
                character === '-'
                && next === '-'
                && (
                    index + 2 >= sql.length
                    || /[\x00-\x20]/.test(
                        sql[index + 2],
                    )
                )
            )
        ) {
            while (
                index < sql.length
                && sql[index] !== '\n'
                && sql[index] !== '\r'
            ) {
                index += 1;
            }

            current += ' ';

            continue;
        }

        // ------------------------------------------
        // Block comments
        // ------------------------------------------

        if (
            character === '/'
            && next === '*'
        ) {
            const marker = sql
                .slice(index + 2, index + 4)
                .toUpperCase();

            if (
                sql[index + 2] === '!'
                || marker === 'M!'
            ) {
                throw new Error(
                    `Executable SQL comments are not permitted: ${filename}`,
                );
            }

            const end = sql.indexOf(
                '*/',
                index + 2,
            );

            if (end === -1) {
                throw new Error(
                    `Unterminated SQL comment: ${filename}`,
                );
            }

            current += ' ';

            index = end + 2;

            continue;
        }

        // ------------------------------------------
        // Quoted strings and identifiers
        // ------------------------------------------

        if (
            character === "'"
            || character === '"'
            || character === '`'
        ) {
            const quote = character;

            const identifier = quote === '`';

            let closed = false;

            let value = '';

            index += 1;

            while (index < sql.length) {
                const item = sql[index];

                if (
                    item === '\\'
                    && !identifier
                ) {
                    if (index + 1 >= sql.length) {
                        throw new Error(
                            `Invalid SQL escape: ${filename}`,
                        );
                    }

                    index += 2;

                    continue;
                }

                if (item === quote) {
                    if (sql[index + 1] === quote) {
                        if (identifier) {
                            value += quote;
                        }

                        index += 2;

                        continue;
                    }

                    closed = true;

                    index += 1;

                    break;
                }

                if (identifier) {
                    value += item;
                }

                index += 1;
            }

            if (!closed) {
                throw new Error(
                    `Unterminated SQL quote: ${filename}`,
                );
            }

            if (identifier) {
                if (!/^[a-zA-Z0-9_]+$/.test(value)) {
                    throw new Error(
                        `Unsupported quoted SQL identifier: ${filename}`,
                    );
                }

                current += ` ${value} `;
            } else {
                current += " '' ";
            }

            continue;
        }

        // ------------------------------------------
        // Statement boundaries
        // ------------------------------------------

        if (character === ';') {
            if (current.trim()) {
                statements.push(
                    current.trim(),
                );
            }

            current = '';

            index += 1;

            continue;
        }

        current += character;

        index += 1;
    }

    if (current.trim()) {
        statements.push(
            current.trim(),
        );
    }

    return statements;
}

// ==================================================
// 16. SQL SESSION MODE VERIFICATION
// ==================================================

async function verifySqlInspectionMode() {
    const [rows] = await connection.query(`
        SELECT @@SESSION.sql_mode AS sqlMode
    `);

    const modes = new Set(
        String(rows[0]?.sqlMode || '')
            .toUpperCase()
            .split(',')
            .map((mode) => mode.trim()),
    );

    if (
        modes.has('NO_BACKSLASH_ESCAPES')
        || modes.has('ANSI_QUOTES')
    ) {
        throw new Error(
            'The current MySQL SQL mode is incompatible with the migration lexical inspector.',
        );
    }
}

// ==================================================
// 17. NON-DESTRUCTIVE SQL VALIDATION
// ==================================================

function assertSafeSql(
    sql,
    filename,
    {
        seed = false,
    } = {},
) {
    const statements = inspectSql(
        sql,
        filename,
    );

    if (statements.length === 0) {
        if (seed) {
            return false;
        }

        throw new Error(
            `Migration contains no executable SQL: ${filename}`,
        );
    }

    for (const statement of statements) {
        // Allow only supported SQL statement families.

        const allowedMigration =
            /^(?:CREATE\s+TABLE\b|CREATE\s+(?:UNIQUE\s+)?INDEX\b|ALTER\s+TABLE\b|INSERT\s+INTO\b|UPDATE\b)/i;

        const allowedSeed =
            /^INSERT\s+INTO\b/i;

        const allowed = seed
            ? allowedSeed
            : allowedMigration;

        if (!allowed.test(statement)) {
            throw new Error(
                `Unsupported SQL statement in ${filename}. Manual review required.`,
            );
        }

        // Legitimate foreign key actions are not
        // standalone DELETE operations.

        const inspection = statement.replace(
            /\bON\s+DELETE\s+(?:CASCADE|SET\s+NULL|SET\s+DEFAULT|RESTRICT|NO\s+ACTION)\b/gi,
            ' FOREIGN_KEY_DELETE_ACTION ',
        );

        const prohibitedPatterns = [
            {
                pattern: /\bDROP\b/i,
                operation: 'DROP',
            },
            {
                pattern: /\bTRUNCATE\b/i,
                operation: 'TRUNCATE',
            },
            {
                pattern: /\bDELETE\b/i,
                operation: 'DIRECT DELETE',
            },
            {
                pattern: /\bREPLACE\s+INTO\b/i,
                operation: 'REPLACE INTO',
            },
            {
                pattern: /\bRENAME\b/i,
                operation: 'RENAME',
            },
            {
                pattern: /\b(?:GRANT|REVOKE)\b/i,
                operation: 'PRIVILEGE MODIFICATION',
            },
            {
                pattern: /\b(?:CREATE|ALTER|DROP)\s+USER\b/i,
                operation: 'USER MODIFICATION',
            },
            {
                pattern: /\b(?:PREPARE|EXECUTE|CALL)\b/i,
                operation: 'INDIRECT SQL EXECUTION',
            },
            {
                pattern: /\bINTO\s+(?:OUTFILE|DUMPFILE)\b/i,
                operation: 'FILE OUTPUT',
            },
            {
                pattern: /\bLOAD_FILE\s*\(/i,
                operation: 'FILE ACCESS',
            },
            {
                pattern: /\bFOREIGN_KEY_CHECKS\b/i,
                operation: 'FOREIGN KEY CHECK MODIFICATION',
            },
            {
                pattern: /\b(?:CREATE|ALTER)\s+(?:DATABASE|SCHEMA)\b/i,
                operation: 'DATABASE MODIFICATION',
            },
            {
                pattern: /\b(?:MODIFY|CHANGE)\s+(?:COLUMN\s+)?/i,
                operation: 'COLUMN MODIFICATION',
            },
        ];

        for (const rule of prohibitedPatterns) {
            if (rule.pattern.test(inspection)) {
                throw new Error(
                    `Potentially unsafe SQL in ${filename}: ${rule.operation}. Manual review required.`,
                );
            }
        }

        // Prevent unrestricted standalone updates.

        if (
            /^UPDATE\b/i.test(inspection)
            && !/\bWHERE\b/i.test(inspection)
        ) {
            throw new Error(
                `Unrestricted UPDATE detected in ${filename}.`,
            );
        }

        if (seed) {
            const prohibitedSeed =
                /\b(?:CREATE|ALTER|DROP|TRUNCATE|RENAME|COMMIT|ROLLBACK|BEGIN|START\s+TRANSACTION|SET\s+AUTOCOMMIT|LOCK\s+TABLES|UNLOCK\s+TABLES)\b/i;

            if (prohibitedSeed.test(inspection)) {
                throw new Error(
                    `Unsupported seed operation: ${filename}`,
                );
            }
        }
    }

    return true;
}

// ==================================================
// 18. MIGRATION HISTORY
// ==================================================

async function getExecutedMigrations() {
    if (
        !await tableExists('schema_migrations')
    ) {
        return new Map();
    }

    const [rows] = await connection.query(`
        SELECT *
        FROM schema_migrations
        ORDER BY filename
    `);

    return new Map(
        rows.map((row) => [
            row.filename,
            {
                ...row,
                status: row.status || 'applied',
            },
        ]),
    );
}

function assertMigrationHistory(
    files,
    executed,
) {
    const available = new Set(files);

    for (const [filename, migration] of executed) {
        if (!available.has(filename)) {
            throw new Error(
                `Previously recorded migration is missing: ${filename}`,
            );
        }

        if (migration.status !== 'applied') {
            throw new Error(
                `Unresolved migration state: ${filename} (${migration.status}). Inspect the database before retrying.`,
            );
        }
    }
}

// ==================================================
// 19. PREPARE MIGRATION EXECUTION PLAN
// ==================================================

async function prepareMigrations() {
    const files = await getSqlFiles(
        migrationsDirectory,
    );

    if (files.length === 0) {
        throw new Error(
            'No SQL migration files found.',
        );
    }

    const executed =
        await getExecutedMigrations();

    assertMigrationHistory(
        files,
        executed,
    );

    const pending = [];

    let skipped = 0;
    let legacy = 0;

    for (const filename of files) {
        const migration = await loadSqlFile(
            migrationsDirectory,
            filename,
        );

        const previous = executed.get(
            filename,
        );

        if (previous) {
            if (
                previous.checksum
                && previous.checksum
                !== migration.checksum
            ) {
                throw new Error(
                    `Previously applied migration was modified: ${filename}`,
                );
            }

            if (!previous.checksum) {
                legacy += 1;

                console.warn(
                    `WARNING: Legacy migration without checksum: ${filename}`,
                );
            }

            console.log(
                `SKIPPED: ${filename}`,
            );

            skipped += 1;

            continue;
        }

        assertSafeSql(
            migration.sql,
            filename,
        );

        console.log(
            `VALIDATED: ${filename}`,
        );

        pending.push(migration);
    }

    return {
        total: files.length,
        pending,
        skipped,
        legacy,
    };
}

// ==================================================
// 20. RECORD MIGRATION START
// ==================================================

async function recordMigrationStart(migration) {
    await connection.execute(
        `
            INSERT INTO schema_migrations (
                filename,
                checksum,
                status
            )
            VALUES (?, ?, 'running')
        `,
        [
            migration.filename,
            migration.checksum,
        ],
    );
}

// ==================================================
// 21. RECORD MIGRATION SUCCESS
// ==================================================

async function recordMigrationSuccess(
    migration,
    executionTime,
) {
    await connection.execute(
        `
            UPDATE schema_migrations
            SET
                status = 'applied',
                execution_time_ms = ?,
                executed_at = CURRENT_TIMESTAMP
            WHERE filename = ?
        `,
        [
            executionTime,
            migration.filename,
        ],
    );
}

// ==================================================
// 22. RECORD MIGRATION FAILURE
// ==================================================

async function recordMigrationFailure(
    migration,
    executionTime,
) {
    await connection.execute(
        `
            UPDATE schema_migrations
            SET
                status = 'failed',
                execution_time_ms = ?
            WHERE filename = ?
        `,
        [
            executionTime,
            migration.filename,
        ],
    );
}

// ==================================================
// 23. EXECUTE MIGRATIONS
// ==================================================

async function runMigrations() {
    printSection('DATABASE MIGRATIONS');

    await verifySqlInspectionMode();

    // Validate pending SQL before creating or
    // upgrading migration tracking tables.

    const plan = await prepareMigrations();

    await createMigrationTable();

    let applied = 0;

    printSection('MIGRATION EXECUTION');

    for (const migration of plan.pending) {
        const startedAt = Date.now();

        console.log(
            `RUNNING: ${migration.filename}`,
        );

        await recordMigrationStart(
            migration,
        );

        try {
            await connection.query(
                migration.sql,
            );

            const executionTime =
                Date.now() - startedAt;

            await recordMigrationSuccess(
                migration,
                executionTime,
            );

            applied += 1;

            console.log(
                `SUCCESS: ${migration.filename} (${executionTime}ms)`,
            );
        } catch (error) {
            try {
                await recordMigrationFailure(
                    migration,
                    Date.now() - startedAt,
                );
            } catch (trackingError) {
                console.error(
                    'Unable to record migration failure:',
                    trackingError.message,
                );
            }

            console.error(
                `FAILED: ${migration.filename}`,
            );

            console.error(
                'MySQL DDL may have been partially applied.',
            );

            console.error(
                'Automatic retry has been blocked.',
            );

            throw error;
        }
    }

    printSection('MIGRATION SUMMARY');

    console.log(
        `Total migrations: ${plan.total}`,
    );

    console.log(
        `Applied: ${applied}`,
    );

    console.log(
        `Skipped: ${plan.skipped}`,
    );

    console.log(
        `Legacy without checksum: ${plan.legacy}`,
    );

    console.log(
        '\nMigrations completed successfully.',
    );
}

// ==================================================
// 24. VERIFY MIGRATIONS BEFORE SEEDING
// ==================================================

async function assertMigrationsCompleted() {
    const files = await getSqlFiles(
        migrationsDirectory,
    );

    if (files.length === 0) {
        throw new Error(
            'No migration files found.',
        );
    }

    const executed =
        await getExecutedMigrations();

    assertMigrationHistory(
        files,
        executed,
    );

    for (const filename of files) {
        const previous = executed.get(
            filename,
        );

        if (!previous) {
            throw new Error(
                `Pending migration: ${filename}. Run db:migrate first.`,
            );
        }

        if (previous.checksum) {
            const current = await loadSqlFile(
                migrationsDirectory,
                filename,
            );

            if (
                current.checksum
                !== previous.checksum
            ) {
                throw new Error(
                    `Modified migration: ${filename}`,
                );
            }
        }
    }
}

// ==================================================
// 25. GET SEED HISTORY
// ==================================================

async function getExecutedSeeds() {
    if (
        !await tableExists('schema_seeds')
    ) {
        return new Map();
    }

    const [rows] = await connection.query(`
        SELECT
            filename,
            checksum
        FROM schema_seeds
        ORDER BY filename
    `);

    return new Map(
        rows.map((row) => [
            row.filename,
            row.checksum,
        ]),
    );
}

// ==================================================
// 26. PREPARE SEED EXECUTION PLAN
// ==================================================

async function prepareSeeds() {
    const files = await getSqlFiles(
        seedsDirectory,
    );

    const executed =
        await getExecutedSeeds();

    const available = new Set(files);

    for (const filename of executed.keys()) {
        if (!available.has(filename)) {
            throw new Error(
                `Previously executed seed is missing: ${filename}`,
            );
        }
    }

    const pending = [];

    let skipped = 0;
    let placeholders = 0;

    for (const filename of files) {
        const seed = await loadSqlFile(
            seedsDirectory,
            filename,
        );

        if (executed.has(filename)) {
            if (
                executed.get(filename)
                !== seed.checksum
            ) {
                throw new Error(
                    `Previously executed seed was modified: ${filename}`,
                );
            }

            console.log(
                `SKIPPED: ${filename}`,
            );

            skipped += 1;

            continue;
        }

        const executable = assertSafeSql(
            seed.sql,
            filename,
            {
                seed: true,
            },
        );

        if (!executable) {
            console.log(
                `SKIPPED: ${filename} (empty or comment-only seed)`,
            );

            placeholders += 1;

            continue;
        }

        console.log(
            `VALIDATED: ${filename}`,
        );

        pending.push(seed);
    }

    return {
        total: files.length,
        pending,
        skipped,
        placeholders,
    };
}

// ==================================================
// 27. EXECUTE DATABASE SEEDS
// ==================================================

async function runSeeds() {
    printSection('DATABASE SEEDS');

    await verifySqlInspectionMode();

    await assertMigrationsCompleted();

    const plan = await prepareSeeds();

    await createSeedTable();

    let applied = 0;

    printSection('SEED EXECUTION');

    for (const seed of plan.pending) {
        console.log(
            `RUNNING: ${seed.filename}`,
        );

        await connection.beginTransaction();

        try {
            await connection.query(
                seed.sql,
            );

            await connection.execute(
                `
                    INSERT INTO schema_seeds (
                        filename,
                        checksum
                    )
                    VALUES (?, ?)
                `,
                [
                    seed.filename,
                    seed.checksum,
                ],
            );

            await connection.commit();

            applied += 1;

            console.log(
                `SUCCESS: ${seed.filename}`,
            );
        } catch (error) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error(
                    'Seed rollback failed:',
                    rollbackError.message,
                );
            }

            console.error(
                `FAILED: ${seed.filename}`,
            );

            throw error;
        }
    }

    printSection('SEED SUMMARY');

    console.log(
        `Total seed files: ${plan.total}`,
    );

    console.log(
        `Applied: ${applied}`,
    );

    console.log(
        `Previously applied: ${plan.skipped}`,
    );

    console.log(
        `Empty placeholders: ${plan.placeholders}`,
    );

    console.log(
        '\nSeeds completed successfully.',
    );
}

// ==================================================
// 28. READ-ONLY MIGRATION STATUS
// ==================================================

async function showMigrationStatus() {
    const files = await getSqlFiles(
        migrationsDirectory,
    );

    const executed =
        await getExecutedMigrations();

    const results = [];

    for (const filename of files) {
        const migration = executed.get(
            filename,
        );

        let status = 'PENDING';

        if (migration) {
            status = String(
                migration.status || 'applied',
            ).toUpperCase();

            if (
                status === 'APPLIED'
                && migration.checksum
            ) {
                const current = await loadSqlFile(
                    migrationsDirectory,
                    filename,
                );

                if (
                    current.checksum
                    !== migration.checksum
                ) {
                    status = 'MODIFIED';
                }
            }
        }

        results.push({
            migration: filename,

            status,

            checksum: migration?.checksum
                ? 'RECORDED'
                : 'NOT RECORDED',
        });
    }

    for (const filename of executed.keys()) {
        if (!files.includes(filename)) {
            results.push({
                migration: filename,
                status: 'MISSING FILE',
                checksum: 'UNKNOWN',
            });
        }
    }

    printSection('MIGRATION STATUS');

    console.table(results);

    const applied = results.filter(
        (item) => item.status === 'APPLIED',
    ).length;

    const pending = results.filter(
        (item) => item.status === 'PENDING',
    ).length;

    const problems = results.filter(
        (item) =>
            ![
                'APPLIED',
                'PENDING',
            ].includes(item.status),
    ).length;

    console.log(
        `Total migration files: ${files.length}`,
    );

    console.log(`Applied: ${applied}`);

    console.log(`Pending: ${pending}`);

    console.log(`Problems: ${problems}`);

    return {
        total: files.length,
        applied,
        pending,
        problems,
    };
}

// ==================================================
// 29. READ-ONLY SEED STATUS
// ==================================================

async function showSeedStatus() {
    const files = await getSqlFiles(
        seedsDirectory,
    );

    const executed =
        await getExecutedSeeds();

    const results = [];

    for (const filename of files) {
        const seed = await loadSqlFile(
            seedsDirectory,
            filename,
        );

        let status = 'PENDING';

        if (executed.has(filename)) {
            status =
                executed.get(filename)
                    === seed.checksum
                    ? 'APPLIED'
                    : 'MODIFIED';
        } else if (
            inspectSql(
                seed.sql,
                filename,
            ).length === 0
        ) {
            status = 'PLACEHOLDER';
        }

        results.push({
            seed: filename,
            status,
        });
    }

    for (const filename of executed.keys()) {
        if (!files.includes(filename)) {
            results.push({
                seed: filename,
                status: 'MISSING FILE',
            });
        }
    }

    printSection('SEED STATUS');

    console.table(results);

    const problems = results.filter(
        (item) =>
            ![
                'APPLIED',
                'PENDING',
                'PLACEHOLDER',
            ].includes(item.status),
    ).length;

    return {
        total: files.length,
        problems,
    };
}

// ==================================================
// 30. DATABASE TABLE INVENTORY
// ==================================================

async function showDatabaseTables() {
    const [tables] = await connection.query(
        'SHOW TABLES',
    );

    printSection('DATABASE TABLES');

    console.table(tables);

    console.log(
        `Total tables: ${tables.length}`,
    );
}

// ==================================================
// 31. COMPLETE DATABASE STATUS
// ==================================================

async function showDatabaseStatus() {
    const migrations =
        await showMigrationStatus();

    const seeds =
        await showSeedStatus();

    await showDatabaseTables();

    return {
        migrations,
        seeds,
    };
}

// ==================================================
// 32. DATABASE VERIFICATION
// ==================================================

async function verifyDatabase() {
    printSection('DATABASE VERIFICATION');

    const [rows] = await connection.query(`
        SELECT
            DATABASE() AS databaseName,
            CURRENT_USER() AS authenticatedUser,
            VERSION() AS mysqlVersion,
            @@character_set_database AS charset,
            @@collation_database AS collation
    `);

    console.table(rows);

    const status =
        await showDatabaseStatus();

    if (
        status.migrations.problems > 0
        || status.seeds.problems > 0
    ) {
        throw new Error(
            'Database verification detected migration or seed history problems.',
        );
    }

    if (
        status.migrations.pending > 0
        || status.migrations.total === 0
    ) {
        throw new Error(
            'Database verification detected incomplete migrations.',
        );
    }

    console.log(
        '\nDatabase connectivity and migration history verified.',
    );
}

// ==================================================
// 33. DATABASE CONNECTION CLEANUP
// ==================================================

async function cleanup() {
    if (connection) {
        try {
            await releaseMigrationLock();
        } catch (error) {
            console.error(
                'Migration lock cleanup failed:',
                error.message,
            );

            process.exitCode = 1;
        }

        try {
            await connection.end();

            console.log(
                'Database connection closed.',
            );
        } catch (error) {
            console.error(
                'Database connection cleanup failed:',
                error.message,
            );

            process.exitCode = 1;
        } finally {
            connection = null;
        }
    }

    if (provisioningConnection) {
        try {
            await provisioningConnection.end();
        } catch (error) {
            console.error(
                'Provisioning connection cleanup failed:',
                error.message,
            );

            process.exitCode = 1;
        } finally {
            provisioningConnection = null;
        }
    }
}

// ==================================================
// 34. DATABASE ERROR REPORTING
// ==================================================

function reportError(error) {
    console.error(
        '\nDATABASE OPERATION FAILED',
    );

    console.error(
        error.code || error.name || 'ERROR',
    );

    console.error(
        error.message,
    );

    switch (error.code) {
        case 'ER_ACCESS_DENIED_ERROR':
            console.error(
                '\nCheck your MySQL username, password and account host configuration.',
            );

            break;

        case 'ER_DBACCESS_DENIED_ERROR':
            console.error(
                '\nThe MySQL account does not have the required database privileges.',
            );

            break;

        case 'ER_BAD_DB_ERROR':
            console.error(
                '\nDatabase does not exist. Run npm run db:migrate.',
            );

            break;

        case 'ECONNREFUSED':
            console.error(
                '\nMySQL is not accepting connections. Verify that the MySQL service is running.',
            );

            break;

        case 'ER_TABLEACCESS_DENIED_ERROR':
            console.error(
                '\nThe configured account lacks the required table permissions.',
            );

            break;

        case 'ER_PARSE_ERROR':
            console.error(
                '\nMySQL rejected an SQL statement. Review the failed migration or seed file.',
            );

            break;

        default:
            break;
    }
}

// ==================================================
// 35. MAIN COMMAND EXECUTION
// ==================================================

async function main() {
    try {
        validateConfiguration();

        printHeader();

        // Status and verification are read-only.

        if (
            command === 'status'
            || command === 'verify'
        ) {
            await connectDatabase();

            if (command === 'status') {
                await showDatabaseStatus();
            } else {
                await verifyDatabase();
            }

            return;
        }

        // Seeding requires an existing, migrated DB.

        if (command === 'seed') {
            await connectDatabase();
        } else {
            await ensureDatabaseExists();
        }

        if (command === 'create') {
            console.log(
                '\nDatabase provisioning completed.',
            );

            return;
        }

        await acquireMigrationLock();

        switch (command) {
            case 'migrate':
                await runMigrations();

                break;

            case 'seed':
                await runSeeds();

                break;

            case 'setup':
                await runMigrations();

                await runSeeds();

                break;

            default:
                throw new Error(
                    `Unsupported command: ${command}`,
                );
        }

        console.log(
            '\nDATABASE OPERATION SUCCESSFUL',
        );
    } catch (error) {
        reportError(error);

        process.exitCode = 1;
    } finally {
        await cleanup();
    }
}

// ==================================================
// 36. APPLICATION ENTRY POINT
// ==================================================

await main();