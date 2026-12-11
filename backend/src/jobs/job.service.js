/* =========================================================
   SUE - Persistent Background Job Execution Service

   File:
   src/jobs/job.service.js
========================================================= */

import {
    randomUUID,
} from 'node:crypto';

import {
    acquireBackgroundJobLock,

    createBackgroundJobRun,

    finishBackgroundJobRun,

    checkBackgroundJobSchemaReadiness,
} from './job.repository.js';


/* =========================================================
   1. SERVICE STATE
========================================================= */

const ownerId = randomUUID();

const HEARTBEAT_INTERVAL_MS = 10000;

let persistenceReady = false;

let enabled = false;


export const JOB_SERVICE_ERROR_CODES = Object.freeze({
    UNAVAILABLE:
        'JOB_PERSISTENCE_UNAVAILABLE',

    LOCK_LOST:
        'JOB_DISTRIBUTED_LOCK_LOST',

    HISTORY_FAILED:
        'JOB_HISTORY_PERSISTENCE_FAILED',

    EXECUTION_FAILED:
        'JOB_EXECUTION_FAILED',

    LOCK_RELEASE_FAILED:
        'JOB_LOCK_RELEASE_FAILED',
});


function createJobError(code) {
    const error = new Error(
        'Background job execution could not complete.',
    );

    error.name = 'BackgroundJobServiceError';

    error.code = code;

    return error;
}


/* =========================================================
   2. INITIALIZATION
========================================================= */

export async function initializeJobPersistence({
    enabled: requested = false,
} = {}) {
    enabled = false;

    persistenceReady = false;

    if (requested !== true) {
        return getJobPersistenceStatus();
    }

    persistenceReady =
        await checkBackgroundJobSchemaReadiness();

    if (!persistenceReady) {
        throw createJobError(
            JOB_SERVICE_ERROR_CODES.UNAVAILABLE,
        );
    }

    enabled = true;

    return getJobPersistenceStatus();
}


export function getJobPersistenceStatus() {
    return {
        enabled,

        persistenceReady,

        distributedLocking:
            enabled && persistenceReady,
    };
}


export function shutdownJobPersistence() {
    enabled = false;

    persistenceReady = false;

    return getJobPersistenceStatus();
}


/* =========================================================
   3. SAFE EXECUTION CLASSIFICATION
========================================================= */

function classifyExecution(
    signal,
    lockLost,
    handlerFailed,
) {
    if (lockLost) {
        return {
            status: 'interrupted',

            errorCode:
                JOB_SERVICE_ERROR_CODES.LOCK_LOST,
        };
    }

    if (signal.aborted) {
        if (
            signal.reason?.code ===
            'JOB_EXECUTION_TIMEOUT'
        ) {
            return {
                status: 'timed_out',

                errorCode:
                    'JOB_EXECUTION_TIMEOUT',
            };
        }

        return {
            status: 'cancelled',

            errorCode:
                'JOB_EXECUTION_CANCELLED',
        };
    }

    if (handlerFailed) {
        return {
            status: 'failed',

            errorCode:
                JOB_SERVICE_ERROR_CODES.EXECUTION_FAILED,
        };
    }

    return {
        status: 'succeeded',

        errorCode: null,
    };
}


/* =========================================================
   4. DISTRIBUTED EXECUTION

   All persistent jobs fail closed when database
   persistence has not been initialized.
========================================================= */

export async function executePersistentBackgroundJob(
    job,
    context,
) {
    if (!enabled || !persistenceReady) {
        throw createJobError(
            JOB_SERVICE_ERROR_CODES.UNAVAILABLE,
        );
    }

    context.signal.throwIfAborted();

    const startedAt = Date.now();

    const lock =
        await acquireBackgroundJobLock({
            jobName: job.name,

            ownerId,

            runId: context.runId,
        });

    if (!lock) {
        return {
            skipped: true,

            reason: 'distributed_lock_held',
        };
    }

    const controller =
        new AbortController();

    let heartbeatTimer = null;

    let heartbeatPromise = null;

    let lockLost = false;

    let finishing = false;

    let handlerFailed = false;

    let releaseFailed = false;

    let outcome = null;

    function forwardCancellation() {
        controller.abort(
            context.signal.reason,
        );
    }

    function markLockLost() {
        lockLost = true;

        controller.abort(
            createJobError(
                JOB_SERVICE_ERROR_CODES.LOCK_LOST,
            ),
        );
    }

    context.signal.addEventListener(
        'abort',

        forwardCancellation,

        {
            once: true,
        },
    );

    if (context.signal.aborted) {
        forwardCancellation();
    }

    function scheduleHeartbeat() {
        if (finishing || lockLost) {
            return;
        }

        heartbeatTimer = setTimeout(
            () => {
                heartbeatPromise = (async () => {
                    const owned =
                        await lock.heartbeat();

                    if (!owned) {
                        markLockLost();
                    }
                })()
                    .catch(() => {
                        markLockLost();
                    })
                    .finally(() => {
                        heartbeatPromise = null;

                        scheduleHeartbeat();
                    });
            },

            HEARTBEAT_INTERVAL_MS,
        );

        heartbeatTimer.unref?.();
    }

    try {
        await createBackgroundJobRun({
            runId: context.runId,

            jobName: job.name,

            ownerId,

            category: job.category,

            trigger: context.trigger,

            batchSize: context.batchSize,
        });

        scheduleHeartbeat();

        const executionContext =
            Object.freeze({
                ...context,

                signal: controller.signal,

                throwIfCancelled() {
                    controller.signal.throwIfAborted();
                },

                async assertLockOwnership() {
                    controller.signal.throwIfAborted();

                    if (!await lock.heartbeat()) {
                        markLockLost();

                        controller.signal.throwIfAborted();
                    }

                    return true;
                },
            });

        try {
            executionContext.throwIfCancelled();

            await job.handler(executionContext);
        } catch {
            handlerFailed = true;
        }

        finishing = true;

        clearTimeout(heartbeatTimer);

        if (heartbeatPromise) {
            await heartbeatPromise;
        }

        if (
            lock.isConnectionLost()
            || !await lock.heartbeat()
        ) {
            markLockLost();
        }

        outcome = classifyExecution(
            controller.signal,

            lockLost,

            handlerFailed,
        );

        const result =
            await finishBackgroundJobRun({
                runId: context.runId,

                ownerId,

                status: outcome.status,

                durationMs:
                    Date.now() - startedAt,

                errorCode:
                    outcome.errorCode,
            });

        if (!result.updated) {
            throw createJobError(
                JOB_SERVICE_ERROR_CODES.HISTORY_FAILED,
            );
        }
    } finally {
        finishing = true;

        clearTimeout(heartbeatTimer);

        if (heartbeatPromise) {
            await heartbeatPromise;
        }

        context.signal.removeEventListener(
            'abort',
            forwardCancellation,
        );

        releaseFailed =
            !await lock.release();
    }

    if (releaseFailed) {
        throw createJobError(
            JOB_SERVICE_ERROR_CODES.LOCK_RELEASE_FAILED,
        );
    }

    if (outcome?.status !== 'succeeded') {
        throw createJobError(
            outcome?.errorCode
            ?? JOB_SERVICE_ERROR_CODES.EXECUTION_FAILED,
        );
    }

    return {
        skipped: false,

        completed: true,
    };
}


export default Object.freeze({
    initializeJobPersistence,

    shutdownJobPersistence,

    getJobPersistenceStatus,

    executePersistentBackgroundJob,
});
