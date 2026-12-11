/* =========================================================
   SUE - Background Job Registry

   File:
   src/jobs/job.registry.js
========================================================= */

import {
    JOB_CATEGORIES,
    JOB_DEFAULTS,
    JOB_ERROR_CODES,
    JOB_LIMITS,
} from './job.constants.js';


/* =========================================================
   1. JOB ERROR
========================================================= */

export class JobRegistryError extends Error {
    constructor(message, code) {
        super(message);

        this.name = 'JobRegistryError';

        this.code = code;
    }
}


function invalidDefinition(message) {
    return new JobRegistryError(
        message,
        JOB_ERROR_CODES.INVALID_DEFINITION,
    );
}


/* =========================================================
   2. VALIDATION
========================================================= */

export function normalizeJobName(value) {
    if (
        typeof value !== 'string'
        || value.length > JOB_LIMITS.MAX_NAME_LENGTH
        || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(value)
    ) {
        throw invalidDefinition(
            'Invalid background job name.',
        );
    }

    return value;
}


function normalizeInteger(
    value,
    fallback,
    minimum,
    maximum,
    field,
) {
    const normalized =
        value === undefined
            ? fallback
            : value;

    if (
        !Number.isSafeInteger(normalized)
        || normalized < minimum
        || normalized > maximum
    ) {
        throw invalidDefinition(
            `Invalid job configuration: ${field}.`,
        );
    }

    return normalized;
}


function normalizeBoolean(
    value,
    fallback,
    field,
) {
    if (value === undefined) {
        return fallback;
    }

    if (typeof value !== 'boolean') {
        throw invalidDefinition(
            `Invalid job configuration: ${field}.`,
        );
    }

    return value;
}


/* =========================================================
   3. JOB DEFINITION
========================================================= */

export function defineBackgroundJob(input) {
    if (
        !input
        || typeof input !== 'object'
        || Array.isArray(input)
    ) {
        throw invalidDefinition(
            'A background job definition is required.',
        );
    }

    const name =
        normalizeJobName(input.name);

    const category =
        input.category ?? JOB_CATEGORIES.SYSTEM;

    if (
        !Object.values(JOB_CATEGORIES)
            .includes(category)
    ) {
        throw invalidDefinition(
            'Invalid background job category.',
        );
    }

    if (typeof input.handler !== 'function') {
        throw invalidDefinition(
            'A background job handler is required.',
        );
    }

    const description =
        input.description ?? '';

    if (
        typeof description !== 'string'
        || description.length >
            JOB_LIMITS.MAX_DESCRIPTION_LENGTH
    ) {
        throw invalidDefinition(
            'Invalid background job description.',
        );
    }

    return Object.freeze({
        name,

        category,

        description: description.trim(),

        enabled: normalizeBoolean(
            input.enabled,
            JOB_DEFAULTS.ENABLED,
            'enabled',
        ),

        runOnStartup: normalizeBoolean(
            input.runOnStartup,
            JOB_DEFAULTS.RUN_ON_STARTUP,
            'runOnStartup',
        ),

        intervalMs: normalizeInteger(
            input.intervalMs,
            JOB_DEFAULTS.INTERVAL_MS,
            JOB_LIMITS.MIN_INTERVAL_MS,
            JOB_LIMITS.MAX_INTERVAL_MS,
            'intervalMs',
        ),

        timeoutMs: normalizeInteger(
            input.timeoutMs,
            JOB_DEFAULTS.TIMEOUT_MS,
            JOB_LIMITS.MIN_TIMEOUT_MS,
            JOB_LIMITS.MAX_TIMEOUT_MS,
            'timeoutMs',
        ),

        startupDelayMs: normalizeInteger(
            input.startupDelayMs,
            JOB_DEFAULTS.STARTUP_DELAY_MS,
            0,
            JOB_LIMITS.MAX_STARTUP_DELAY_MS,
            'startupDelayMs',
        ),

        batchSize: normalizeInteger(
            input.batchSize,
            JOB_DEFAULTS.BATCH_SIZE,
            JOB_LIMITS.MIN_BATCH_SIZE,
            JOB_LIMITS.MAX_BATCH_SIZE,
            'batchSize',
        ),

        handler: input.handler,
    });
}


/* =========================================================
   4. SAFE JOB METADATA
========================================================= */

export function summarizeJobDefinition(job) {
    return {
        name: job.name,

        category: job.category,

        description: job.description,

        enabled: job.enabled,

        runOnStartup: job.runOnStartup,

        intervalMs: job.intervalMs,

        timeoutMs: job.timeoutMs,

        startupDelayMs: job.startupDelayMs,

        batchSize: job.batchSize,
    };
}


/* =========================================================
   5. REGISTRY FACTORY
========================================================= */

export function createJobRegistry() {
    const jobs = new Map();

    let locked = false;

    function assertUnlocked() {
        if (locked) {
            throw new JobRegistryError(
                'Background job registry is locked.',
                JOB_ERROR_CODES.REGISTRY_LOCKED,
            );
        }
    }

    function register(input) {
        assertUnlocked();

        const job =
            defineBackgroundJob(input);

        if (jobs.has(job.name)) {
            throw new JobRegistryError(
                `Background job already registered: ${job.name}.`,
                JOB_ERROR_CODES.DUPLICATE_JOB,
            );
        }

        if (
            jobs.size >=
            JOB_LIMITS.MAX_REGISTERED_JOBS
        ) {
            throw invalidDefinition(
                'Background job registry capacity exceeded.',
            );
        }

        jobs.set(job.name, job);

        return summarizeJobDefinition(job);
    }

    function get(name) {
        const normalized =
            normalizeJobName(name);

        return jobs.get(normalized) ?? null;
    }

    function requireJob(name) {
        const job = get(name);

        if (!job) {
            throw new JobRegistryError(
                'Background job is not registered.',
                JOB_ERROR_CODES.NOT_FOUND,
            );
        }

        return job;
    }

    function remove(name) {
        assertUnlocked();

        return jobs.delete(
            normalizeJobName(name),
        );
    }

    function list() {
        return Array.from(
            jobs.values(),
            summarizeJobDefinition,
        );
    }

    function listEnabled() {
        return Array.from(
            jobs.values(),
        ).filter(
            (job) => job.enabled,
        );
    }

    function lock() {
        locked = true;
    }

    function unlock() {
        locked = false;
    }

    function clear() {
        assertUnlocked();

        jobs.clear();
    }

    function getStatus() {
        const definitions = list();

        const enabled =
            definitions.filter(
                (job) => job.enabled,
            ).length;

        return {
            locked,

            total: jobs.size,

            enabled,

            disabled: jobs.size - enabled,
        };
    }

    return Object.freeze({
        register,
        get,
        requireJob,
        remove,
        list,
        listEnabled,
        lock,
        unlock,
        clear,
        getStatus,
    });
}


/* =========================================================
   6. SHARED APPLICATION REGISTRY
========================================================= */

export const jobRegistry =
    createJobRegistry();


export default jobRegistry;
