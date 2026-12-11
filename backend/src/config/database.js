import mysql from 'mysql2/promise';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
    databaseConfig,
    loggingConfig,
} from './env.js';

// ==================================================
// DATABASE STATE
// ==================================================

let pool = null;
let shutdownPromise = null;
let isShuttingDown = false;

// ==================================================
// DATABASE ERROR CLASS
// ==================================================

export class DatabaseError extends Error {
    constructor(
        message,
        {
            code = 'DATABASE_ERROR',
            cause,
            retryable = false,
        } = {},
    ) {
        super(message, { cause });

        this.name = 'DatabaseError';
        this.code = code;
        this.retryable = retryable;

        Error.captureStackTrace?.(
            this,
            DatabaseError,
        );
    }
}

// ==================================================
// DATABASE ERROR CLASSIFICATION
// ==================================================

const CONNECTION_ERROR_CODES = new Set([
    'ECONNREFUSED',
    'ECONNRESET',
    'ETIMEDOUT',
    'ENOTFOUND',
    'EHOSTUNREACH',
    'PROTOCOL_CONNECTION_LOST',
    'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR',
    'ER_CON_COUNT_ERROR',
    'ER_SERVER_SHUTDOWN',
]);

const RETRYABLE_TRANSACTION_CODES = new Set([
    'ER_LOCK_DEADLOCK',
    'ER_LOCK_WAIT_TIMEOUT',
]);

export function normalizeDatabaseError(error) {
    if (error instanceof DatabaseError) {
        return error;
    }

    const code = error?.code;

    if (CONNECTION_ERROR_CODES.has(code)) {
        return new DatabaseError(
            'The database connection is unavailable.',
            {
                code: 'DATABASE_UNAVAILABLE',
                cause: error,
                retryable: true,
            },
        );
    }

    if (RETRYABLE_TRANSACTION_CODES.has(code)) {
        return new DatabaseError(
            'The database transaction encountered a temporary conflict.',
            {
                code: 'DATABASE_TRANSACTION_CONFLICT',
                cause: error,
                retryable: true,
            },
        );
    }

    switch (code) {
        case 'ER_DUP_ENTRY':
            return new DatabaseError(
                'A record with the supplied unique value already exists.',
                {
                    code: 'DATABASE_DUPLICATE_ENTRY',
                    cause: error,
                },
            );

        case 'ER_NO_REFERENCED_ROW_2':
            return new DatabaseError(
                'A referenced record does not exist.',
                {
                    code: 'DATABASE_REFERENCE_NOT_FOUND',
                    cause: error,
                },
            );

        case 'ER_ROW_IS_REFERENCED_2':
            return new DatabaseError(
                'The record is referenced by another record.',
                {
                    code: 'DATABASE_REFERENCE_CONFLICT',
                    cause: error,
                },
            );

        case 'ER_DATA_TOO_LONG':
        case 'ER_WARN_DATA_OUT_OF_RANGE':
        case 'ER_BAD_NULL_ERROR':
        case 'ER_TRUNCATED_WRONG_VALUE':
        case 'ER_CHECK_CONSTRAINT_VIOLATED':
            return new DatabaseError(
                'The supplied data violates a database constraint.',
                {
                    code: 'DATABASE_CONSTRAINT_ERROR',
                    cause: error,
                },
            );

        case 'ER_ACCESS_DENIED_ERROR':
        case 'ER_DBACCESS_DENIED_ERROR':
            return new DatabaseError(
                'Database authentication or authorization failed.',
                {
                    code: 'DATABASE_ACCESS_DENIED',
                    cause: error,
                },
            );

        case 'ER_BAD_DB_ERROR':
            return new DatabaseError(
                'The configured database does not exist.',
                {
                    code: 'DATABASE_NOT_FOUND',
                    cause: error,
                },
            );

        default:
            return new DatabaseError(
                'An unexpected database operation failed.',
                {
                    code: 'DATABASE_ERROR',
                    cause: error,
                },
            );
    }
}

// ==================================================
// DATABASE LOGGING
// ==================================================

function canLog(level) {
    const priorities = {
        debug: 10,
        info: 20,
        warn: 30,
        error: 40,
        silent: 100,
    };

    return priorities[level]
        >= priorities[loggingConfig.level];
}

function logDatabaseEvent(
    level,
    message,
    details = {},
) {
    if (!canLog(level)) {
        return;
    }

    const entry = {
        timestamp: new Date().toISOString(),
        level,
        component: 'database',
        message,
        ...details,
    };

    const output = JSON.stringify(entry);

    switch (level) {
        case 'error':
            console.error(output);
            break;

        case 'warn':
            console.warn(output);
            break;

        case 'debug':
            console.debug(output);
            break;

        default:
            console.info(output);
    }
}

function logQueryDuration(
    operation,
    startedAt,
    success,
) {
    if (!loggingConfig.databaseQueriesEnabled) {
        return;
    }

    const durationMs = Math.round(
        performance.now() - startedAt,
    );

    logDatabaseEvent(
        'debug',
        'Database operation completed.',
        {
            operation,
            durationMs,
            success,
        },
    );
}

// ==================================================
// DATABASE TLS CONFIGURATION
// ==================================================

function buildSslConfiguration() {
    if (!databaseConfig.ssl.enabled) {
        return undefined;
    }

    const ssl = {
        rejectUnauthorized:
            databaseConfig.ssl.rejectUnauthorized,

        minVersion: 'TLSv1.2',
    };

    if (databaseConfig.ssl.caPath) {
        try {
            const certificatePath = resolve(
                databaseConfig.ssl.caPath,
            );

            ssl.ca = readFileSync(
                certificatePath,
                'utf8',
            );
        } catch (error) {
            throw new DatabaseError(
                'The database TLS certificate could not be loaded.',
                {
                    code: 'DATABASE_TLS_CONFIGURATION_ERROR',
                    cause: error,
                },
            );
        }
    }

    return ssl;
}

// ==================================================
// MYSQL CONNECTION OPTIONS
// ==================================================

function buildPoolOptions() {
    return {
        host: databaseConfig.host,
        port: databaseConfig.port,

        database: databaseConfig.name,
        user: databaseConfig.user,
        password: databaseConfig.password,

        charset: databaseConfig.charset,
        timezone: databaseConfig.timezone,

        waitForConnections:
            databaseConfig.waitForConnections,

        connectionLimit:
            databaseConfig.connectionLimit,

        maxIdle: databaseConfig.maxIdle,

        idleTimeout:
            databaseConfig.idleTimeoutMs,

        connectTimeout:
            databaseConfig.connectTimeoutMs,

        queueLimit:
            databaseConfig.queueLimit,

        enableKeepAlive: true,
        keepAliveInitialDelay: 0,

        multipleStatements: false,

        namedPlaceholders: false,

        supportBigNumbers: true,
        bigNumberStrings: true,

        decimalNumbers: false,

        dateStrings: true,

        ssl: buildSslConfiguration(),
    };
}

// ==================================================
// CONNECTION POOL
// ==================================================

export function getDatabasePool() {
    if (isShuttingDown) {
        throw new DatabaseError(
            'The database connection pool is shutting down.',
            {
                code: 'DATABASE_SHUTTING_DOWN',
            },
        );
    }

    if (pool) {
        return pool;
    }

    try {
        pool = mysql.createPool(
            buildPoolOptions(),
        );

        logDatabaseEvent(
            'info',
            'Database connection pool initialized.',
            {
                connectionLimit:
                    databaseConfig.connectionLimit,

                sslEnabled:
                    databaseConfig.ssl.enabled,
            },
        );

        return pool;
    } catch (error) {
        pool = null;

        throw normalizeDatabaseError(error);
    }
}

// ==================================================
// SQL INPUT VALIDATION
// ==================================================

function validateSql(sql) {
    if (
        typeof sql !== 'string'
        || !sql.trim()
    ) {
        throw new DatabaseError(
            'A valid SQL statement is required.',
            {
                code: 'INVALID_DATABASE_QUERY',
            },
        );
    }
}

function validateParameters(parameters) {
    if (!Array.isArray(parameters)) {
        throw new DatabaseError(
            'SQL parameters must be supplied as an array.',
            {
                code: 'INVALID_DATABASE_PARAMETERS',
            },
        );
    }

    if (
        parameters.some(
            (parameter) => parameter === undefined,
        )
    ) {
        throw new DatabaseError(
            'SQL parameters cannot contain undefined values.',
            {
                code: 'INVALID_DATABASE_PARAMETERS',
            },
        );
    }
}

function validateQueryInput(sql, parameters) {
    validateSql(sql);
    validateParameters(parameters);
}

// ==================================================
// INTERNAL DATABASE OPERATION
// ==================================================

async function runDatabaseOperation(
    executor,
    method,
    sql,
    parameters = [],
) {
    validateQueryInput(sql, parameters);

    const startedAt = performance.now();

    try {
        const [result] = await executor[method](
            sql,
            parameters,
        );

        logQueryDuration(
            method,
            startedAt,
            true,
        );

        return result;
    } catch (error) {
        logQueryDuration(
            method,
            startedAt,
            false,
        );

        throw normalizeDatabaseError(error);
    }
}

// ==================================================
// PARAMETERIZED QUERIES
// ==================================================

export async function query(
    sql,
    parameters = [],
) {
    return runDatabaseOperation(
        getDatabasePool(),
        'query',
        sql,
        parameters,
    );
}

// ==================================================
// PREPARED STATEMENTS
// ==================================================

export async function execute(
    sql,
    parameters = [],
) {
    return runDatabaseOperation(
        getDatabasePool(),
        'execute',
        sql,
        parameters,
    );
}

// ==================================================
// SELECT MULTIPLE RECORDS
// ==================================================

export async function queryMany(
    sql,
    parameters = [],
) {
    const rows = await execute(
        sql,
        parameters,
    );

    if (!Array.isArray(rows)) {
        throw new DatabaseError(
            'The database operation did not return a result set.',
            {
                code: 'INVALID_DATABASE_RESULT',
            },
        );
    }

    return rows;
}

// ==================================================
// SELECT SINGLE RECORD
// ==================================================

export async function queryOne(
    sql,
    parameters = [],
) {
    const rows = await queryMany(
        sql,
        parameters,
    );

    return rows[0] ?? null;
}

// ==================================================
// SELECT SCALAR VALUE
// ==================================================

export async function queryScalar(
    sql,
    parameters = [],
) {
    const row = await queryOne(
        sql,
        parameters,
    );

    if (!row) {
        return null;
    }

    return Object.values(row)[0] ?? null;
}

// ==================================================
// INSERT, UPDATE AND DELETE
// ==================================================

export async function executeMutation(
    sql,
    parameters = [],
) {
    const result = await execute(
        sql,
        parameters,
    );

    if (
        !result
        || Array.isArray(result)
        || typeof result.affectedRows !== 'number'
    ) {
        throw new DatabaseError(
            'The database operation did not return a mutation result.',
            {
                code: 'INVALID_DATABASE_MUTATION_RESULT',
            },
        );
    }

    return {
        affectedRows: result.affectedRows,

        insertId: result.insertId ?? null,

        changedRows:
            result.changedRows ?? null,

        warningStatus:
            result.warningStatus ?? 0,
    };
}

// ==================================================
// ACQUIRE DATABASE CONNECTION
// ==================================================

export async function getDatabaseConnection() {
    try {
        return await getDatabasePool()
            .getConnection();
    } catch (error) {
        throw normalizeDatabaseError(error);
    }
}

// ==================================================
// TRANSACTION ISOLATION LEVELS
// ==================================================

const TRANSACTION_ISOLATION_LEVELS = new Set([
    'READ UNCOMMITTED',
    'READ COMMITTED',
    'REPEATABLE READ',
    'SERIALIZABLE',
]);

function normalizeIsolationLevel(
    isolationLevel,
) {
    if (
        isolationLevel === null
        || isolationLevel === undefined
    ) {
        return null;
    }

    if (typeof isolationLevel !== 'string') {
        throw new DatabaseError(
            'Invalid transaction isolation level.',
            {
                code: 'INVALID_TRANSACTION_ISOLATION_LEVEL',
            },
        );
    }

    const normalized = isolationLevel
        .trim()
        .toUpperCase();

    if (
        !TRANSACTION_ISOLATION_LEVELS.has(
            normalized,
        )
    ) {
        throw new DatabaseError(
            'Unsupported transaction isolation level.',
            {
                code: 'INVALID_TRANSACTION_ISOLATION_LEVEL',
            },
        );
    }

    return normalized;
}

// ==================================================
// TRANSACTION QUERY INTERFACE
// ==================================================

function createTransactionContext(connection) {
    return Object.freeze({
        query(sql, parameters = []) {
            return runDatabaseOperation(
                connection,
                'query',
                sql,
                parameters,
            );
        },

        execute(sql, parameters = []) {
            return runDatabaseOperation(
                connection,
                'execute',
                sql,
                parameters,
            );
        },

        async queryMany(sql, parameters = []) {
            const rows = await runDatabaseOperation(
                connection,
                'execute',
                sql,
                parameters,
            );

            if (!Array.isArray(rows)) {
                throw new DatabaseError(
                    'Expected a database result set.',
                    {
                        code: 'INVALID_DATABASE_RESULT',
                    },
                );
            }

            return rows;
        },

        async queryOne(sql, parameters = []) {
            const rows = await runDatabaseOperation(
                connection,
                'execute',
                sql,
                parameters,
            );

            if (!Array.isArray(rows)) {
                throw new DatabaseError(
                    'Expected a database result set.',
                    {
                        code: 'INVALID_DATABASE_RESULT',
                    },
                );
            }

            return rows[0] ?? null;
        },

        async queryScalar(sql, parameters = []) {
            const rows = await runDatabaseOperation(
                connection,
                'execute',
                sql,
                parameters,
            );

            if (!Array.isArray(rows)) {
                throw new DatabaseError(
                    'Expected a database result set.',
                    {
                        code: 'INVALID_DATABASE_RESULT',
                    },
                );
            }

            if (!rows[0]) {
                return null;
            }

            return Object.values(rows[0])[0] ?? null;
        },
    });
}

// ==================================================
// DATABASE TRANSACTIONS
// ==================================================

export async function withTransaction(
    callback,
    {
        isolationLevel = null,
    } = {},
) {
    if (typeof callback !== 'function') {
        throw new DatabaseError(
            'A transaction callback is required.',
            {
                code: 'INVALID_TRANSACTION_CALLBACK',
            },
        );
    }

    const normalizedIsolationLevel =
        normalizeIsolationLevel(
            isolationLevel,
        );

    const connection =
        await getDatabaseConnection();

    let transactionStarted = false;
    let commitAttempted = false;
    let discardConnection = false;

    try {
        if (normalizedIsolationLevel) {
            await connection.query(
                `SET TRANSACTION ISOLATION LEVEL ${normalizedIsolationLevel}`,
            );
        }

        await connection.beginTransaction();

        transactionStarted = true;

        const transaction =
            createTransactionContext(
                connection,
            );

        const result = await callback(
            transaction,
        );

        commitAttempted = true;

        await connection.commit();

        transactionStarted = false;

        return result;
    } catch (error) {
        if (transactionStarted) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                discardConnection = true;

                logDatabaseEvent(
                    'error',
                    'Database transaction rollback failed.',
                    {
                        code:
                            rollbackError?.code
                            ?? 'UNKNOWN_ERROR',
                    },
                );
            }
        } else {
            discardConnection = true;
        }

        if (commitAttempted) {
            discardConnection = true;

            throw new DatabaseError(
                'The database transaction outcome could not be confirmed.',
                {
                    code: 'DATABASE_COMMIT_UNCONFIRMED',
                    cause: error,
                    retryable: false,
                },
            );
        }

        // Preserve application errors raised by the callback.

        if (transactionStarted) {
            throw error;
        }

        throw normalizeDatabaseError(error);
    } finally {
        if (discardConnection) {
            connection.destroy();
        } else {
            connection.release();
        }
    }
}

// ==================================================
// DATABASE CONNECTIVITY CHECK
// ==================================================

export async function checkDatabaseConnection() {
    const startedAt = performance.now();

    try {
        const result = await queryOne(
            'SELECT 1 AS connected',
        );

        if (Number(result?.connected) !== 1) {
            throw new DatabaseError(
                'The database connectivity check returned an unexpected result.',
                {
                    code: 'DATABASE_HEALTH_CHECK_FAILED',
                },
            );
        }

        const latencyMs = Math.round(
            performance.now() - startedAt,
        );

        return {
            connected: true,
            latencyMs,
        };
    } catch (error) {
        throw normalizeDatabaseError(error);
    }
}

// ==================================================
// DATABASE HEALTH STATUS
// ==================================================

export async function getDatabaseHealth() {
    const startedAt = performance.now();

    try {
        const result =
            await checkDatabaseConnection();

        return {
            status: 'healthy',

            connected: true,

            latencyMs: result.latencyMs,

            checkedAt: new Date().toISOString(),
        };
    } catch (error) {
        const normalizedError =
            normalizeDatabaseError(error);

        return {
            status: 'unhealthy',

            connected: false,

            latencyMs: Math.round(
                performance.now() - startedAt,
            ),

            checkedAt: new Date().toISOString(),

            code: normalizedError.code,
        };
    }
}

// ==================================================
// DATABASE SERVER INFORMATION
// ==================================================

export async function getDatabaseInformation() {
    const information = await queryOne(`
        SELECT
            VERSION() AS serverVersion,
            DATABASE() AS databaseName,
            @@character_set_database AS characterSet,
            @@collation_database AS collation,
            @@session.time_zone AS sessionTimezone
    `);

    return {
        serverVersion:
            information?.serverVersion ?? null,

        databaseName:
            information?.databaseName ?? null,

        characterSet:
            information?.characterSet ?? null,

        collation:
            information?.collation ?? null,

        sessionTimezone:
            information?.sessionTimezone ?? null,
    };
}

// ==================================================
// DATABASE INITIALIZATION
// ==================================================

export async function initializeDatabase() {
    getDatabasePool();

    const connection =
        await checkDatabaseConnection();

    logDatabaseEvent(
        'info',
        'Database connection established.',
        {
            latencyMs: connection.latencyMs,
        },
    );

    return connection;
}

// ==================================================
// GRACEFUL DATABASE SHUTDOWN
// ==================================================

export async function closeDatabaseConnection() {
    if (shutdownPromise) {
        return shutdownPromise;
    }

    isShuttingDown = true;

    if (!pool) {
        return;
    }

    const activePool = pool;

    pool = null;

    shutdownPromise = (async () => {
        try {
            await activePool.end();

            logDatabaseEvent(
                'info',
                'Database connection pool closed.',
            );
        } catch (error) {
            logDatabaseEvent(
                'error',
                'Database connection pool shutdown failed.',
                {
                    code:
                        error?.code
                        ?? 'UNKNOWN_ERROR',
                },
            );

            throw normalizeDatabaseError(error);
        }
    })();

    return shutdownPromise;
}

// ==================================================
// DATABASE CONFIGURATION SUMMARY
// ==================================================

export function getDatabaseConfiguration() {
    return {
        databaseConfigured: Boolean(
            databaseConfig.name
            && databaseConfig.user,
        ),

        connectionLimit:
            databaseConfig.connectionLimit,

        maxIdle:
            databaseConfig.maxIdle,

        queueLimit:
            databaseConfig.queueLimit,

        connectTimeoutMs:
            databaseConfig.connectTimeoutMs,

        idleTimeoutMs:
            databaseConfig.idleTimeoutMs,

        waitForConnections:
            databaseConfig.waitForConnections,

        charset:
            databaseConfig.charset,

        timezone:
            databaseConfig.timezone,

        sslEnabled:
            databaseConfig.ssl.enabled,

        poolInitialized: Boolean(pool),

        shuttingDown: isShuttingDown,
    };
}

// ==================================================
// CENTRAL DATABASE EXPORT
// ==================================================

export const database = Object.freeze({
    getPool: getDatabasePool,

    getConnection: getDatabaseConnection,

    query,
    execute,

    queryMany,
    queryOne,
    queryScalar,

    executeMutation,

    transaction: withTransaction,

    initialize: initializeDatabase,

    checkConnection: checkDatabaseConnection,

    getHealth: getDatabaseHealth,

    getInformation: getDatabaseInformation,

    getConfiguration: getDatabaseConfiguration,

    close: closeDatabaseConnection,
});

export default database;
