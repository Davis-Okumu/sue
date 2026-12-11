// SUE_PERSISTENT_JOB_EXECUTION_V1

import {
    executePersistentBackgroundJob,
} from './job.service.js';

/* =========================================================
   SUE - Background Job Scheduler

   File:
   src/jobs/job.scheduler.js
========================================================= */

import {
    randomUUID,
} from 'node:crypto';

import {
    JOB_STATUSES,
    JOB_DEFAULTS,
    JOB_LIMITS,
    JOB_TRIGGER_TYPES,
    JOB_SCHEDULER_STATES,
    JOB_ERROR_CODES,
} from './job.constants.js';

import {
    jobRegistry,
} from './job.registry.js';


/* =========================================================
   1. SCHEDULER ERROR
========================================================= */

export class JobSchedulerError extends Error {
    constructor(message, code) {
        super(message);

        this.name = 'JobSchedulerError';

        this.code = code;
    }
}


/* =========================================================
   2. EXECUTION STATE
========================================================= */

function createExecutionState(job) {
    return {
        name: job.name,

        status:
            job.enabled
                ? JOB_STATUSES.REGISTERED
                : JOB_STATUSES.DISABLED,

        timer: null,

        controller: null,

        activePromise: null,

        activeRunId: null,

        nextRunAt: null,

        lastStartedAt: null,

        lastFinishedAt: null,

        lastDurationMs: null,

        lastErrorCode: null,

        lastTrigger: null,

        consecutiveFailures: 0,

        totalRuns: 0,

        successfulRuns: 0,

        failedRuns: 0,

        timedOutRuns: 0,

        cancelledRuns: 0,

        skippedRuns: 0,
    };
}


/* =========================================================
   3. SAFE EXECUTION METADATA
========================================================= */

function summarizeExecution(state) {
    return {
        name: state.name,

        status: state.status,

        running: Boolean(state.activePromise),

        nextRunAt: state.nextRunAt,

        lastStartedAt: state.lastStartedAt,

        lastFinishedAt: state.lastFinishedAt,

        lastDurationMs: state.lastDurationMs,

        lastErrorCode: state.lastErrorCode,

        lastTrigger: state.lastTrigger,

        consecutiveFailures:
            state.consecutiveFailures,

        totalRuns: state.totalRuns,

        successfulRuns: state.successfulRuns,

        failedRuns: state.failedRuns,

        timedOutRuns: state.timedOutRuns,

        cancelledRuns: state.cancelledRuns,

        skippedRuns: state.skippedRuns,
    };
}


function normalizeTrigger(value) {
    if (
        !Object.values(JOB_TRIGGER_TYPES)
            .includes(value)
    ) {
        throw new JobSchedulerError(
            'Invalid background job trigger.',
            JOB_ERROR_CODES.INVALID_DEFINITION,
        );
    }

    return value;
}


/* =========================================================
   4. FAILURE BACKOFF
========================================================= */

function calculateNextDelay(job, state) {
    if (state.consecutiveFailures === 0) {
        return job.intervalMs;
    }

    const exponent = Math.min(
        state.consecutiveFailures - 1,
        10,
    );

    const backoff = Math.min(
        JOB_DEFAULTS.FAILURE_BACKOFF_MS
            * (2 ** exponent),

        JOB_DEFAULTS.MAX_FAILURE_BACKOFF_MS,
    );

    return Math.max(
        job.intervalMs,
        backoff,
    );
}


/* =========================================================
   5. SCHEDULER FACTORY
========================================================= */

export function createJobScheduler({
    registry = jobRegistry,

    onEvent = null,
} = {}) {
    const states = new Map();

    let schedulerState =
        JOB_SCHEDULER_STATES.IDLE;

    let shutdownPromise = null;


    /* -----------------------------------------------
       Safe event emission

       Never emit raw handler results, credentials,
       database rows, email addresses or tokens.
    ------------------------------------------------ */

    function emit(event, details = {}) {
        if (typeof onEvent !== 'function') {
            return;
        }

        try {
            const result = onEvent({
                event,

                timestamp:
                    new Date().toISOString(),

                ...details,
            });

            Promise.resolve(result).catch(
                () => {},
            );
        } catch {
            // Observability must not interrupt jobs.
        }
    }


    function getOrCreateState(job) {
        if (!states.has(job.name)) {
            states.set(
                job.name,
                createExecutionState(job),
            );
        }

        return states.get(job.name);
    }


    function clearScheduledRun(state) {
        if (state.timer !== null) {
            clearTimeout(state.timer);

            state.timer = null;
        }

        state.nextRunAt = null;
    }


    /* -----------------------------------------------
       Schedule the next execution

       Recursive setTimeout prevents interval overlap.
    ------------------------------------------------ */

    function schedule(
        job,
        delay,
        trigger = JOB_TRIGGER_TYPES.SCHEDULED,
    ) {
        if (
            schedulerState !==
                JOB_SCHEDULER_STATES.RUNNING
            || !job.enabled
        ) {
            return false;
        }

        const state =
            getOrCreateState(job);

        clearScheduledRun(state);

        state.status =
            JOB_STATUSES.SCHEDULED;

        state.nextRunAt =
            new Date(
                Date.now() + delay,
            ).toISOString();

        state.timer = setTimeout(
            () => {
                state.timer = null;

                state.nextRunAt = null;

                void execute(
                    job,
                    trigger,
                ).catch(() => {
                    emit(
                        'job_scheduler_execution_failed',
                        {
                            jobName: job.name,
                        },
                    );
                });
            },

            delay,
        );

        state.timer.unref?.();

        return true;
    }


    /* -----------------------------------------------
       Execute one job

       A timeout signals cancellation. The execution
       remains locked until its handler actually settles.
    ------------------------------------------------ */

    function execute(job, trigger) {
        const state =
            getOrCreateState(job);

        if (
            schedulerState !==
            JOB_SCHEDULER_STATES.RUNNING
        ) {
            return Promise.resolve({
                executed: false,

                code:
                    JOB_ERROR_CODES.SCHEDULER_NOT_RUNNING,
            });
        }

        if (!job.enabled) {
            return Promise.resolve({
                executed: false,

                code: JOB_ERROR_CODES.DISABLED,
            });
        }

        if (state.activePromise) {
            return Promise.resolve({
                executed: false,

                code:
                    JOB_ERROR_CODES.ALREADY_RUNNING,
            });
        }

        clearScheduledRun(state);

        const runId = randomUUID();

        const controller =
            new AbortController();

        const startedAt = Date.now();

        let timeoutReached = false;

        state.activeRunId = runId;

        state.controller = controller;

        state.status = JOB_STATUSES.RUNNING;

        state.lastStartedAt =
            new Date(startedAt).toISOString();

        state.lastTrigger = trigger;

        state.lastErrorCode = null;

        state.totalRuns += 1;

        const timeout = setTimeout(
            () => {
                timeoutReached = true;

                controller.abort(
                    new JobSchedulerError(
                        'Background job timed out.',
                        JOB_ERROR_CODES.EXECUTION_TIMEOUT,
                    ),
                );

                emit('job_timeout_signalled', {
                    jobName: job.name,
                    runId,
                });
            },

            job.timeoutMs,
        );

        timeout.unref?.();

        const context = Object.freeze({
            runId,

            jobName: job.name,

            category: job.category,

            trigger,

            batchSize: job.batchSize,

            startedAt: state.lastStartedAt,

            deadlineAt: new Date(
                startedAt + job.timeoutMs,
            ).toISOString(),

            signal: controller.signal,

            throwIfCancelled() {
                controller.signal.throwIfAborted();
            },
        });

        /*
         * Defer execution until activePromise has been
         * assigned, including synchronous handlers.
         */

        const execution = Promise.resolve()
            .then(async () => {
                emit('job_started', {
                    jobName: job.name,
                    runId,
                    trigger,
                });

                let handlerFailed = false;

                let handlerSkipped = false;

                try {
                    context.throwIfCancelled();

                    const executionResult =
                        await executePersistentBackgroundJob(
                            job,
                            context,
                        );

                    handlerSkipped =
                        executionResult?.skipped === true;
                } catch {
                    handlerFailed = true;
                }

                if (timeoutReached) {
                    state.status =
                        JOB_STATUSES.TIMED_OUT;

                    state.lastErrorCode =
                        JOB_ERROR_CODES.EXECUTION_TIMEOUT;

                    state.timedOutRuns += 1;

                    state.failedRuns += 1;
                } else if (
                    controller.signal.aborted
                ) {
                    state.status =
                        JOB_STATUSES.CANCELLED;

                    state.lastErrorCode =
                        JOB_ERROR_CODES.EXECUTION_CANCELLED;

                    state.cancelledRuns += 1;
                } else if (handlerSkipped) {
                    state.status =
                        JOB_STATUSES.SKIPPED;

                    state.skippedRuns += 1;
                } else if (handlerFailed) {
                    state.status =
                        JOB_STATUSES.FAILED;

                    state.lastErrorCode =
                        JOB_ERROR_CODES.EXECUTION_FAILED;

                    state.failedRuns += 1;
                } else {
                    state.status =
                        JOB_STATUSES.SUCCEEDED;

                    state.successfulRuns += 1;
                }

                if (
                    state.status ===
                    JOB_STATUSES.SUCCEEDED
                ) {
                    state.consecutiveFailures = 0;
                } else if (
                    state.status !== JOB_STATUSES.CANCELLED
                    && state.status !== JOB_STATUSES.SKIPPED
                ) {
                    state.consecutiveFailures =
                        Math.min(
                            state.consecutiveFailures + 1,

                            JOB_LIMITS
                                .MAX_CONSECUTIVE_FAILURES,
                        );
                }

                state.lastFinishedAt =
                    new Date().toISOString();

                state.lastDurationMs =
                    Date.now() - startedAt;

                const result = {
                    executed: true,

                    runId,

                    jobName: job.name,

                    status: state.status,

                    durationMs:
                        state.lastDurationMs,

                    errorCode:
                        state.lastErrorCode,
                };

                emit('job_finished', result);

                return result;
            })
            .finally(() => {
                clearTimeout(timeout);

                state.controller = null;

                state.activeRunId = null;

                state.activePromise = null;

                if (
                    schedulerState ===
                    JOB_SCHEDULER_STATES.RUNNING
                ) {
                    schedule(
                        job,

                        calculateNextDelay(
                            job,
                            state,
                        ),
                    );
                }
            });

        state.activePromise = execution;

        return execution;
    }


    /* -----------------------------------------------
       Start scheduler
    ------------------------------------------------ */

    function start() {
        if (
            schedulerState ===
            JOB_SCHEDULER_STATES.RUNNING
        ) {
            return getStatus();
        }

        if (
            schedulerState ===
            JOB_SCHEDULER_STATES.STOPPING
        ) {
            throw new JobSchedulerError(
                'Background job scheduler is stopping.',
                JOB_ERROR_CODES.SCHEDULER_STOPPING,
            );
        }

        registry.lock();

        schedulerState =
            JOB_SCHEDULER_STATES.RUNNING;

        try {
            for (
                const definition
                of registry.list()
            ) {
                const job =
                    registry.requireJob(
                        definition.name,
                    );

                const state =
                    getOrCreateState(job);

                if (!job.enabled) {
                    state.status =
                        JOB_STATUSES.DISABLED;

                    continue;
                }

                const delay =
                    job.runOnStartup
                        ? job.startupDelayMs
                        : job.intervalMs;

                const trigger =
                    job.runOnStartup
                        ? JOB_TRIGGER_TYPES.STARTUP
                        : JOB_TRIGGER_TYPES.SCHEDULED;

                schedule(
                    job,
                    delay,
                    trigger,
                );
            }
        } catch (error) {
            for (const state of states.values()) {
                clearScheduledRun(state);
            }

            schedulerState =
                JOB_SCHEDULER_STATES.STOPPED;

            registry.unlock();

            throw error;
        }

        emit('job_scheduler_started');

        return getStatus();
    }


    /* -----------------------------------------------
       Manual execution

       Internal application use only.
    ------------------------------------------------ */

    async function runNow(name) {
        const job =
            registry.requireJob(name);

        return execute(
            job,

            normalizeTrigger(
                JOB_TRIGGER_TYPES.MANUAL,
            ),
        );
    }


    /* -----------------------------------------------
       Cooperative cancellation
    ------------------------------------------------ */

    function cancel(name) {
        const job =
            registry.requireJob(name);

        const state =
            getOrCreateState(job);

        if (!state.controller) {
            return {
                cancelled: false,
            };
        }

        state.controller.abort(
            new JobSchedulerError(
                'Background job cancelled.',
                JOB_ERROR_CODES.EXECUTION_CANCELLED,
            ),
        );

        return {
            cancellationRequested: true,
        };
    }


    /* -----------------------------------------------
       Graceful shutdown
    ------------------------------------------------ */

    async function performShutdown(timeoutMs) {
        schedulerState =
            JOB_SCHEDULER_STATES.STOPPING;

        const pending = [];

        for (const state of states.values()) {
            clearScheduledRun(state);

            if (state.controller) {
                state.controller.abort(
                    new JobSchedulerError(
                        'Application is shutting down.',
                        JOB_ERROR_CODES.EXECUTION_CANCELLED,
                    ),
                );
            }

            if (state.activePromise) {
                pending.push(
                    state.activePromise,
                );
            }
        }

        let timeoutHandle;

        const drained = await Promise.race([
            Promise.allSettled(pending)
                .then(() => true),

            new Promise((resolve) => {
                timeoutHandle = setTimeout(
                    () => resolve(false),
                    timeoutMs,
                );
            }),
        ]);

        clearTimeout(timeoutHandle);

        if (!drained) {
            emit('job_scheduler_shutdown_timeout');

            /*
             * Keep the scheduler in STOPPING state.
             * Do not permit restart while handlers
             * are still executing.
             */

            void Promise.allSettled(pending)
                .then(() => {
                    finalizeShutdown();
                });

            return {
                stopped: false,

                drained: false,

                activeJobs:
                    getStatus().activeJobs,
            };
        }

        finalizeShutdown();

        return {
            stopped: true,

            drained: true,

            activeJobs: 0,
        };
    }


    function finalizeShutdown() {
        for (const state of states.values()) {
            clearScheduledRun(state);

            if (
                state.status !==
                JOB_STATUSES.DISABLED
            ) {
                state.status =
                    JOB_STATUSES.STOPPED;
            }
        }

        schedulerState =
            JOB_SCHEDULER_STATES.STOPPED;

        registry.unlock();

        emit('job_scheduler_stopped');
    }


    async function stop({
        timeoutMs =
        JOB_DEFAULTS.SHUTDOWN_TIMEOUT_MS,
    } = {}) {
        if (
            !Number.isSafeInteger(timeoutMs)
            || timeoutMs < 1
            || timeoutMs >
                JOB_LIMITS.MAX_SHUTDOWN_TIMEOUT_MS
        ) {
            throw new JobSchedulerError(
                'Invalid scheduler shutdown timeout.',
                JOB_ERROR_CODES.INVALID_DEFINITION,
            );
        }

        if (shutdownPromise) {
            return shutdownPromise;
        }

        if (
            schedulerState ===
            JOB_SCHEDULER_STATES.STOPPED
            || schedulerState ===
                JOB_SCHEDULER_STATES.IDLE
        ) {
            return {
                stopped: true,

                drained: true,

                activeJobs: 0,
            };
        }

        if (
            schedulerState ===
            JOB_SCHEDULER_STATES.STOPPING
        ) {
            return {
                stopped: false,

                drained: false,

                activeJobs:
                    getStatus().activeJobs,
            };
        }

        shutdownPromise =
            performShutdown(timeoutMs);

        try {
            return await shutdownPromise;
        } finally {
            shutdownPromise = null;
        }
    }


    /* -----------------------------------------------
       Scheduler status
    ------------------------------------------------ */

    function getJobStatus(name) {
        const job =
            registry.requireJob(name);

        return summarizeExecution(
            getOrCreateState(job),
        );
    }


    function listJobStatuses() {
        return registry.list().map(
            (job) => getJobStatus(job.name),
        );
    }


    function getStatus() {
        const jobs = listJobStatuses();

        return {
            state: schedulerState,

            running:
                schedulerState ===
                JOB_SCHEDULER_STATES.RUNNING,

            registeredJobs:
                jobs.length,

            activeJobs:
                jobs.filter(
                    (job) => job.running,
                ).length,

            scheduledJobs:
                jobs.filter(
                    (job) =>
                        job.nextRunAt !== null,
                ).length,

            registry:
                registry.getStatus(),

            jobs,
        };
    }


    return Object.freeze({
        start,
        stop,
        runNow,
        cancel,
        getStatus,
        getJobStatus,
        listJobStatuses,
    });
}


/* =========================================================
   6. SHARED APPLICATION SCHEDULER
========================================================= */

export const jobScheduler =
    createJobScheduler();


export default jobScheduler;
