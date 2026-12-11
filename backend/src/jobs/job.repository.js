/* =========================================================
   SUE - Background Job Repository

   File:
   src/jobs/job.repository.js
========================================================= */

import {
    createHash,
} from 'node:crypto';

import {
    getDatabaseConnection,
    queryOne,
    queryMany,
    executeMutation,
} from '../config/database.js';

import {
    normalizeJobName,
} from './job.registry.js';

import {
    JOB_CATEGORIES,
    JOB_TRIGGER_TYPES,
} from './job.constants.js';


/* =========================================================
   1. REPOSITORY CONSTANTS
========================================================= */

export const JOB_REPOSITORY_LIMITS = Object.freeze({
    MAX_HISTORY_LIMIT: 1000,

    DEFAULT_HISTORY_LIMIT: 100,

    DEFAULT_RETENTION_DAYS: 90,

    MAX_RETENTION_DAYS: 3650,

    MAX_CLEANUP_BATCH: 10000,
});


export const PERSISTED_JOB_STATUSES = Object.freeze({
    RUNNING: 'running',

    SUCCEEDED: 'succeeded',

    FAILED: 'failed',

    SKIPPED: 'skipped',

    TIMED_OUT: 'timed_out',

    CANCELLED: 'cancelled',

    INTERRUPTED: 'interrupted',
});


const FINAL_STATUSES = new Set([
    PERSISTED_JOB_STATUSES.SUCCEEDED,

    PERSISTED_JOB_STATUSES.FAILED,

    PERSISTED_JOB_STATUSES.SKIPPED,

    PERSISTED_JOB_STATUSES.TIMED_OUT,

    PERSISTED_JOB_STATUSES.CANCELLED,

    PERSISTED_JOB_STATUSES.INTERRUPTED,
]);


/* =========================================================
   2. INPUT NORMALIZATION
========================================================= */

function normalizeUuid(value) {
    if (
        typeof value !== 'string'
        || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/iu
            .test(value)
    ) {
        throw new TypeError(
            'Invalid background job identifier.',
        );
    }

    return value.toLowerCase();
}


function normalizeErrorCode(value) {
    if (value === null || value === undefined) {
        return null;
    }

    if (
        typeof value !== 'string'
        || !/^[A-Z0-9_]{1,100}$/u.test(value)
    ) {
        return 'JOB_EXECUTION_FAILED';
    }

    return value;
}


function normalizeDuration(value) {
    if (
        !Number.isSafeInteger(value)
        || value < 0
    ) {
        throw new TypeError(
            'Invalid background job duration.',
        );
    }

    return value;
}


function normalizeInteger(
    value,
    minimum,
    maximum,
) {
    if (
        !Number.isSafeInteger(value)
        || value < minimum
        || value > maximum
    ) {
        throw new TypeError(
            'Invalid background job numeric input.',
        );
    }

    return value;
}


/* =========================================================
   3. DISTRIBUTED LOCK NAME

   MySQL advisory lock names have a maximum length
   of 64 characters.

   Include the current database name to isolate
   different SUE deployments on the same MySQL server.
========================================================= */

function createAdvisoryLockName(
    databaseName,
    jobName,
) {
    const normalized =
        normalizeJobName(jobName);

    const fingerprint =
        createHash('sha256')
            .update(
                JSON.stringify([
                    databaseName,
                    normalized,
                ]),
            )
            .digest('hex');

    return `sue-job:${fingerprint.slice(0, 56)}`;
}


/* =========================================================
   4. DISTRIBUTED LOCK ACQUISITION

   A dedicated pooled connection owns the advisory
   lock for the complete execution.

   The lock table is operational metadata, not the
   authoritative concurrency mechanism.
========================================================= */

export async function acquireBackgroundJobLock({
    jobName,

    ownerId,

    runId,
}) {
    const name =
        normalizeJobName(jobName);

    const owner =
        normalizeUuid(ownerId);

    const run =
        normalizeUuid(runId);

    const connection =
        await getDatabaseConnection();

    let acquired = false;

    let lockName = null;

    try {
        const [databaseRows] =
            await connection.query(
                'SELECT DATABASE() AS database_name',
            );

        const databaseName =
            databaseRows[0]?.database_name;

        if (
            typeof databaseName !== 'string'
            || !databaseName
        ) {
            throw new Error(
                'Background job database is unavailable.',
            );
        }

        lockName = createAdvisoryLockName(
            databaseName,
            name,
        );

        const [rows] =
            await connection.execute(
                'SELECT GET_LOCK(?, 0) AS acquired',
                [lockName],
            );

        if (Number(rows[0]?.acquired) === 0
            && rows[0]?.acquired !== null
        ) {
            connection.release();

            return null;
        }

        if (Number(rows[0]?.acquired) !== 1) {
            throw new Error(
                'Background job lock acquisition failed.',
            );
        }

        acquired = true;

        /*
         * An old running record is interrupted only
         * after acquiring the authoritative lock.
         */

        await connection.execute(
            `
                UPDATE background_job_runs

                SET
                    status = 'interrupted',

                    finished_at =
                        CURRENT_TIMESTAMP(3),

                    duration_ms = GREATEST(
                        0,
                        TIMESTAMPDIFF(
                            MICROSECOND,
                            started_at,
                            CURRENT_TIMESTAMP(3)
                        ) DIV 1000
                    ),

                    error_code =
                        'JOB_PREVIOUS_EXECUTION_INTERRUPTED'

                WHERE job_name = ?
                  AND status = 'running'
            `,
            [name],
        );

        await connection.execute(
            `
                INSERT INTO background_job_locks (
                    job_name,
                    owner_id,
                    run_id,
                    acquired_at,
                    heartbeat_at
                )

                VALUES (
                    ?, ?, ?,
                    CURRENT_TIMESTAMP(3),
                    CURRENT_TIMESTAMP(3)
                )

                ON DUPLICATE KEY UPDATE
                    owner_id = ?,

                    run_id = ?,

                    acquired_at =
                        CURRENT_TIMESTAMP(3),

                    heartbeat_at =
                        CURRENT_TIMESTAMP(3)
            `,
            [
                name,
                owner,
                run,
                owner,
                run,
            ],
        );

        let released = false;

        let connectionLost = false;

        function onConnectionError() {
            connectionLost = true;
        }

        connection.on(
            'error',
            onConnectionError,
        );

        async function heartbeat() {
            if (released || connectionLost) {
                return false;
            }

            try {
                const [ownership] =
                    await connection.execute(
                        `
                            SELECT
                                IS_USED_LOCK(?) =
                                CONNECTION_ID()
                                AS owned
                        `,
                        [lockName],
                    );

                if (
                    Number(ownership[0]?.owned) !== 1
                ) {
                    connectionLost = true;

                    return false;
                }

                await connection.execute(
                    `
                        UPDATE background_job_locks

                        SET heartbeat_at =
                            CURRENT_TIMESTAMP(3)

                        WHERE job_name = ?
                          AND owner_id = ?
                          AND run_id = ?
                    `,
                    [
                        name,
                        owner,
                        run,
                    ],
                );

                return true;
            } catch {
                connectionLost = true;

                return false;
            }
        }

        async function release() {
            if (released) {
                return false;
            }

            released = true;

            try {
                if (connectionLost) {
                    connection.destroy();

                    return false;
                }

                await connection.execute(
                    `
                        DELETE
                        FROM background_job_locks

                        WHERE job_name = ?
                          AND owner_id = ?
                          AND run_id = ?
                    `,
                    [
                        name,
                        owner,
                        run,
                    ],
                );

                const [result] =
                    await connection.execute(
                        `
                            SELECT RELEASE_LOCK(?)
                            AS released
                        `,
                        [lockName],
                    );

                if (
                    Number(result[0]?.released) !== 1
                ) {
                    connection.destroy();

                    return false;
                }

                connection.removeListener(
                    'error',
                    onConnectionError,
                );

                connection.release();

                return true;
            } catch {
                /*
                 * Never return a connection with
                 * uncertain lock ownership to the pool.
                 */

                connection.destroy();

                return false;
            }
        }

        return Object.freeze({
            jobName: name,

            ownerId: owner,

            runId: run,

            heartbeat,

            release,

            isConnectionLost() {
                return connectionLost;
            },
        });
    } catch (error) {
        /*
         * Destroy the connection when lock ownership
         * is uncertain. MySQL releases session locks
         * when that session terminates.
         */

        connection.destroy();

        throw error;
    }
}


/* =========================================================
   5. EXECUTION HISTORY
========================================================= */

export async function createBackgroundJobRun({
    runId,

    jobName,

    ownerId,

    category,

    trigger,

    batchSize,
}) {
    if (
        !Object.values(JOB_CATEGORIES)
            .includes(category)
    ) {
        throw new TypeError(
            'Invalid background job category.',
        );
    }

    if (
        !Object.values(JOB_TRIGGER_TYPES)
            .includes(trigger)
    ) {
        throw new TypeError(
            'Invalid background job trigger.',
        );
    }

    await executeMutation(
        `
            INSERT INTO background_job_runs (
                run_id,

                job_name,

                owner_id,

                category,

                trigger_type,

                status,

                batch_size,

                started_at
            )

            VALUES (
                ?, ?, ?, ?, ?,
                'running',
                ?,
                CURRENT_TIMESTAMP(3)
            )
        `,
        [
            normalizeUuid(runId),

            normalizeJobName(jobName),

            normalizeUuid(ownerId),

            category,

            trigger,

            normalizeInteger(
                batchSize,
                1,
                10000,
            ),
        ],
    );

    return {
        created: true,
    };
}


export async function finishBackgroundJobRun({
    runId,

    ownerId,

    status,

    durationMs,

    errorCode = null,
}) {
    if (!FINAL_STATUSES.has(status)) {
        throw new TypeError(
            'Invalid final background job status.',
        );
    }

    const result =
        await executeMutation(
            `
                UPDATE background_job_runs

                SET
                    status = ?,

                    finished_at =
                        CURRENT_TIMESTAMP(3),

                    duration_ms = ?,

                    error_code = ?

                WHERE run_id = ?
                  AND owner_id = ?
                  AND status = 'running'
            `,
            [
                status,

                normalizeDuration(durationMs),

                normalizeErrorCode(errorCode),

                normalizeUuid(runId),

                normalizeUuid(ownerId),
            ],
        );

    return {
        updated:
            Number(result?.affectedRows) === 1,
    };
}


/* =========================================================
   6. READ-ONLY JOB HISTORY
========================================================= */

function mapRun(row) {
    return {
        id: String(row.id),

        runId: row.run_id,

        jobName: row.job_name,

        category: row.category,

        trigger: row.trigger_type,

        status: row.status,

        batchSize: Number(row.batch_size),

        startedAt: row.started_at,

        finishedAt: row.finished_at,

        durationMs:
            row.duration_ms === null
                ? null
                : Number(row.duration_ms),

        errorCode: row.error_code,
    };
}


export async function listBackgroundJobRuns({
    jobName = null,

    limit =
    JOB_REPOSITORY_LIMITS.DEFAULT_HISTORY_LIMIT,
} = {}) {
    const normalizedLimit =
        normalizeInteger(
            limit,
            1,
            JOB_REPOSITORY_LIMITS.MAX_HISTORY_LIMIT,
        );

    const parameters = [];

    let where = '';

    if (jobName !== null) {
        where = 'WHERE job_name = ?';

        parameters.push(
            normalizeJobName(jobName),
        );
    }

    parameters.push(normalizedLimit);

    const rows = await queryMany(
        `
            SELECT
                id,
                run_id,
                job_name,
                category,
                trigger_type,
                status,
                batch_size,
                started_at,
                finished_at,
                duration_ms,
                error_code

            FROM background_job_runs

            ${where}

            ORDER BY id DESC

            LIMIT ?
        `,
        parameters,
    );

    return rows.map(mapRun);
}


export async function getBackgroundJobRun(
    runId,
) {
    const row = await queryOne(
        `
            SELECT
                id,
                run_id,
                job_name,
                category,
                trigger_type,
                status,
                batch_size,
                started_at,
                finished_at,
                duration_ms,
                error_code

            FROM background_job_runs

            WHERE run_id = ?

            LIMIT 1
        `,
        [normalizeUuid(runId)],
    );

    return row ? mapRun(row) : null;
}


/* =========================================================
   7. EXECUTION HISTORY RETENTION
========================================================= */

export async function cleanupBackgroundJobHistory({
    retentionDays =
    JOB_REPOSITORY_LIMITS.DEFAULT_RETENTION_DAYS,

    limit = 1000,
} = {}) {
    const days = normalizeInteger(
        retentionDays,
        1,
        JOB_REPOSITORY_LIMITS.MAX_RETENTION_DAYS,
    );

    const batch = normalizeInteger(
        limit,
        1,
        JOB_REPOSITORY_LIMITS.MAX_CLEANUP_BATCH,
    );

    const result = await executeMutation(
        `
            DELETE
            FROM background_job_runs

            WHERE status <> 'running'
              AND finished_at <
                  DATE_SUB(
                      CURRENT_TIMESTAMP(3),
                      INTERVAL ? DAY
                  )

            ORDER BY id ASC

            LIMIT ?
        `,
        [
            days,
            batch,
        ],
    );

    return {
        deleted:
            Number(result?.affectedRows ?? 0),
    };
}


/* =========================================================
   8. SCHEMA READINESS
========================================================= */

export async function checkBackgroundJobSchemaReadiness() {
    const row = await queryOne(
        `
            SELECT COUNT(*) AS table_count

            FROM information_schema.tables

            WHERE table_schema = DATABASE()
              AND table_name IN (
                  'background_job_locks',
                  'background_job_runs'
              )
        `,
    );

    return Number(row?.table_count) === 2;
}


export default Object.freeze({
    acquireBackgroundJobLock,

    createBackgroundJobRun,

    finishBackgroundJobRun,

    listBackgroundJobRuns,

    getBackgroundJobRun,

    cleanupBackgroundJobHistory,

    checkBackgroundJobSchemaReadiness,
});
