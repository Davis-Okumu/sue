import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';

function inspectSql(sql, filename) {
    if (typeof sql !== 'string') {
        throw new Error(
            `Invalid SQL content: ${filename}`,
        );
    }

    const statements = [];

    let current = '';
    let index = 0;

    while (index < sql.length) {
        const character = sql[index];
        const next = sql[index + 1];

        // MySQL line comments.

        if (
            character === '#'
            || (
                character === '-'
                && next === '-'
                && (
                    index + 2 >= sql.length
                    || /\s/.test(sql[index + 2])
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

        // Ordinary block comments.
        // Executable MySQL comments are rejected.

        if (
            character === '/'
            && next === '*'
        ) {
            if (
                sql[index + 2] === '!'
                || sql.slice(index + 2, index + 4)
                    .toUpperCase() === 'M!'
            ) {
                throw new Error(
                    `Executable SQL comment detected in ${filename}.`,
                );
            }

            const end = sql.indexOf(
                '*/',
                index + 2,
            );

            if (end === -1) {
                throw new Error(
                    `Unterminated SQL comment in ${filename}.`,
                );
            }

            current += ' ';

            index = end + 2;

            continue;
        }

        // Mask quoted string literals while preserving
        // statement boundaries and SQL identifiers.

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
                            `Invalid SQL escape in ${filename}.`,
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
                    `Unterminated SQL quote in ${filename}.`,
                );
            }

            if (identifier) {
                if (!/^[a-zA-Z0-9_]+$/.test(value)) {
                    throw new Error(
                        `Unsupported SQL identifier in ${filename}.`,
                    );
                }

                current += ` ${value} `;
            } else {
                current += " '' ";
            }

            continue;
        }

        // Split only on semicolons outside strings
        // and comments.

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

function assertSafeSql(sql, filename) {
    const statements = inspectSql(
        sql,
        filename,
    );

    if (statements.length === 0) {
        throw new Error(
            `Migration contains no executable SQL: ${filename}`,
        );
    }

    for (const statement of statements) {
        // Only permit statement families currently
        // required by the SUE database migrations.

        const allowed =
            /^(?:CREATE\s+TABLE\b|CREATE\s+(?:UNIQUE\s+)?INDEX\b|ALTER\s+TABLE\b|INSERT\s+INTO\b)/i;

        if (!allowed.test(statement)) {
            throw new Error(
                `Unsupported SQL statement in ${filename}. Manual review required.`,
            );
        }

        // Remove legitimate foreign key actions from
        // the inspection copy only. The original SQL
        // remains completely unchanged.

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
                pattern: /\bCREATE\s+(?:DATABASE|SCHEMA)\b/i,
                operation: 'DATABASE CREATION',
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
                pattern: /\bRENAME\b/i,
                operation: 'RENAME',
            },
            {
                pattern: /\b(?:MODIFY|CHANGE)\s+(?:COLUMN\s+)?/i,
                operation: 'COLUMN MODIFICATION',
            },
            {
                pattern: /\bINTO\s+(?:OUTFILE|DUMPFILE)\b/i,
                operation: 'FILE OUTPUT',
            },
            {
                pattern: /\b(?:LOAD_FILE|LOAD\s+DATA)\b/i,
                operation: 'FILE ACCESS',
            },
            {
                pattern: /\bFOREIGN_KEY_CHECKS\b/i,
                operation: 'FOREIGN KEY CHECK MODIFICATION',
            },
        ];

        for (const rule of prohibitedPatterns) {
            if (rule.pattern.test(inspection)) {
                throw new Error(
                    `Potentially unsafe SQL detected in ${filename}: ${rule.operation}. Manual review required.`,
                );
            }
        }
    }

    return statements;
}

function assertSafeSeedSql(sql, filename) {
    const statements = inspectSql(
        sql,
        filename,
    );

    // A comment-only seed file is a valid placeholder.

    if (statements.length === 0) {
        return false;
    }

    assertSafeSql(
        sql,
        filename,
    );

    for (const statement of statements) {
        if (!/^INSERT\s+INTO\b/i.test(statement)) {
            throw new Error(
                `Seed file contains unsupported SQL: ${filename}. Only INSERT statements are permitted.`,
            );
        }

        const prohibited =
            /\b(?:CREATE|ALTER|DROP|RENAME|TRUNCATE|COMMIT|ROLLBACK|BEGIN|START\s+TRANSACTION|SET\s+AUTOCOMMIT|LOCK\s+TABLES|UNLOCK\s+TABLES)\b/i;

        if (prohibited.test(statement)) {
            throw new Error(
                `Seed file contains unsupported DDL or transaction control: ${filename}`,
            );
        }
    }

    return true;
}


const safeCases = [
    "CREATE TABLE customers (id INT PRIMARY KEY);",

    "CREATE TABLE preferences (id INT, FOREIGN KEY (id) REFERENCES customers(id) ON DELETE CASCADE);",

    "CREATE TABLE preferences (id INT, FOREIGN KEY (id) REFERENCES customers(id) ON DELETE SET NULL);",

    "CREATE TABLE preferences (id INT, FOREIGN KEY (id) REFERENCES customers(id) ON DELETE RESTRICT);",

    "ALTER TABLE customers ADD COLUMN phone VARCHAR(30);",

    "INSERT INTO books (title) VALUES ('Delete your worries');",

    "INSERT INTO books (title) VALUES ('A; B; C');",

    "-- DROP DATABASE example\nCREATE TABLE example (id INT);",

    "/* DELETE example */ CREATE TABLE example (id INT);",

    "INSERT INTO books (id) VALUES (1) ON DUPLICATE KEY UPDATE id = 1;",
];

const blockedCases = [
    "DROP DATABASE sue;",

    "DROP SCHEMA sue;",

    "DROP TABLE customers;",

    "TRUNCATE TABLE customers;",

    "DELETE FROM customers;",

    "DELETE c FROM customers c;",

    "ALTER TABLE customers DROP COLUMN email;",

    "ALTER TABLE customers RENAME TO old_customers;",

    "ALTER TABLE customers MODIFY COLUMN email INT;",

    "CREATE DATABASE another_database;",

    "USE another_database;",

    "GRANT ALL PRIVILEGES ON sue.* TO another_user;",

    "REPLACE INTO customers VALUES (1);",

    "CREATE TABLE example (id INT); DELETE FROM customers;",

    "/*!50000 DROP TABLE customers */",

    "PREPARE statement FROM 'DELETE FROM customers';",

    "SET FOREIGN_KEY_CHECKS = 0;",

    "INSERT INTO example SELECT 1 INTO OUTFILE 'example.txt';",
];

for (const sql of safeCases) {
    assert.doesNotThrow(
        () => assertSafeSql(sql, 'safe-test.sql'),
    );

    console.log(
        `[PASS] Allowed: ${sql.replace(/\s+/g, ' ')}`,
    );
}

for (const sql of blockedCases) {
    assert.throws(
        () => assertSafeSql(sql, 'blocked-test.sql'),
    );

    console.log(
        `[PASS] Blocked: ${sql.replace(/\s+/g, ' ')}`,
    );
}

assert.equal(
    assertSafeSeedSql(
        '-- Comment-only seed',
        'placeholder.sql',
    ),
    false,
);

assert.equal(
    assertSafeSeedSql('', 'empty.sql'),
    false,
);

assert.equal(
    assertSafeSeedSql(
        "INSERT INTO books (title) VALUES ('Example');",
        'valid-seed.sql',
    ),
    true,
);

assert.throws(
    () => assertSafeSeedSql(
        'CREATE TABLE example (id INT);',
        'invalid-seed.sql',
    ),
);

assert.throws(
    () => assertSafeSeedSql(
        'INSERT INTO books VALUES (1); COMMIT;',
        'invalid-seed.sql',
    ),
);

console.log('[PASS] Seed validation tests.');

const root = process.cwd();

const folders = [
    {
        path: resolve(root, 'database', 'migrations'),
        expected: 21,
        seed: false,
    },
    {
        path: resolve(root, 'database', 'seeds'),
        expected: 6,
        seed: true,
    },
];

let total = 0;
let placeholders = 0;

for (const folder of folders) {
    const entries = await readdir(
        folder.path,
        { withFileTypes: true },
    );

    const files = entries
        .filter(
            (entry) =>
                entry.isFile()
                && entry.name.endsWith('.sql'),
        )
        .map((entry) => entry.name)
        .sort();

    assert.equal(
        files.length,
        folder.expected,
        `Unexpected SQL file inventory: ${folder.path}`,
    );

    for (const filename of files) {
        const sql = await readFile(
            resolve(folder.path, filename),
            'utf8',
        );

        if (folder.seed) {
            const executable = assertSafeSeedSql(
                sql,
                filename,
            );

            if (!executable) {
                placeholders += 1;

                console.log(
                    `[PASS] Placeholder seed: ${filename}`,
                );
            } else {
                console.log(
                    `[PASS] Seed: ${filename}`,
                );
            }
        } else {
            assertSafeSql(sql, filename);

            console.log(
                `[PASS] Migration: ${filename}`,
            );
        }

        total += 1;
    }
}

assert.equal(total, 27);
assert.equal(placeholders, 1);

console.log('');
console.log('===== VALIDATION SUMMARY =====');
console.log(`Safe SQL tests: ${safeCases.length}`);
console.log(`Blocked SQL tests: ${blockedCases.length}`);
console.log(`SQL files validated: ${total}`);
console.log(`Placeholder seeds: ${placeholders}`);
console.log('ALL STATIC VALIDATION TESTS PASSED');