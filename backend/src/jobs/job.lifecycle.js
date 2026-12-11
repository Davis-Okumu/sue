/* =========================================================
   SUE - Background Job Lifecycle

   File:
   src/jobs/job.lifecycle.js
========================================================= */

import {
    loadBackgroundJobsConfiguration,
} from '../config/background-jobs.config.js';

import {
    createJobRegistry,
} from './job.registry.js';

import {
    createJobScheduler,
} from './job.scheduler.js';

import {
    initializeJobPersistence,
    shutdownJobPersistence,
    getJobPersistenceStatus,
} from './job.service.js';

import {
    buildBackgroundJobDefinitions,
    registerBackgroundJobDefinitions,
} from './job.registration.js';


let lifecycleState = 'idle';

let registry = null;
let scheduler = null;

let startupPromise = null;
let shutdownPromise = null;

let configuration = null;

let registeredNames = [];


function lifecycleError(code) {
    const error = new Error(
        'Background job lifecycle operation failed.',
    );

    error.name = 'BackgroundJobLifecycleError';
    error.code = code;

    return error;
}


function safeJobEvent(event) {
    const entry = {
        component: 'background-jobs',

        timestamp:
            new Date().toISOString(),

        event:
            event.event,

        jobName:
            event.jobName ?? null,

        runId:
            event.runId ?? null,

        status:
            event.status ?? null,

        durationMs:
            event.durationMs ?? null,

        errorCode:
            event.errorCode ?? null,
    };

    console.info(JSON.stringify(entry));
}


export function getBackgroundJobsLifecycleStatus() {
    return {
        state: lifecycleState,

        enabled:
            configuration?.enabled === true,

        registeredJobs:
            [...registeredNames],

        persistence:
            getJobPersistenceStatus(),

        scheduler:
            scheduler?.getStatus() ?? null,
    };
}


async function performInitialization(dependencies) {
    configuration =
        loadBackgroundJobsConfiguration();

    if (!configuration.enabled) {
        lifecycleState = 'disabled';

        return getBackgroundJobsLifecycleStatus();
    }

    const definitions =
        buildBackgroundJobDefinitions(
            configuration,
            dependencies,
        );

    registry = createJobRegistry();

    registeredNames =
        registerBackgroundJobDefinitions(
            registry,
            definitions,
        );

    scheduler = createJobScheduler({
        registry,

        onEvent: safeJobEvent,
    });

    const enabledJobs =
        definitions.filter(
            (definition) => definition.enabled,
        );

    if (enabledJobs.length === 0) {
        lifecycleState = 'inactive';

        return getBackgroundJobsLifecycleStatus();
    }

    await initializeJobPersistence({
        enabled: true,
    });

    await scheduler.start();

    lifecycleState = 'running';

    return getBackgroundJobsLifecycleStatus();
}


export function initializeBackgroundJobs(
    dependencies = {},
) {
    if (startupPromise) {
        return startupPromise;
    }

    if (
        lifecycleState === 'running'
        || lifecycleState === 'inactive'
        || lifecycleState === 'disabled'
    ) {
        return Promise.resolve(
            getBackgroundJobsLifecycleStatus(),
        );
    }

    if (lifecycleState === 'stopping') {
        return Promise.reject(
            lifecycleError('JOB_LIFECYCLE_STOPPING'),
        );
    }

    lifecycleState = 'starting';

    startupPromise = performInitialization(dependencies)
        .catch((error) => {
            lifecycleState = 'failed';

            // Server lifecycle tracks this component before
            // calling start(), so stop() will clean up any
            // partially initialized scheduler.

            throw error;
        })
        .finally(() => {
            startupPromise = null;
        });

    return startupPromise;
}


async function performShutdown() {
    if (startupPromise) {
        try {
            await startupPromise;
        } catch {
            // Continue cleaning up partial initialization.
        }
    }

    lifecycleState = 'stopping';

    if (scheduler) {
        const result = await scheduler.stop({
            timeoutMs:
                configuration?.shutdownTimeoutMs
                ?? 30000,
        });

        if (result.drained !== true) {
            throw lifecycleError(
                'JOB_SHUTDOWN_DRAIN_TIMEOUT',
            );
        }
    }

    shutdownJobPersistence();

    registry = null;
    scheduler = null;

    registeredNames = [];

    configuration = null;

    lifecycleState = 'stopped';

    return getBackgroundJobsLifecycleStatus();
}


export function shutdownBackgroundJobs() {
    if (shutdownPromise) {
        return shutdownPromise;
    }

    shutdownPromise = performShutdown()
        .finally(() => {
            shutdownPromise = null;
        });

    return shutdownPromise;
}


export function createBackgroundJobsServerComponent(
    dependencies = {},
) {
    return Object.freeze({
        name: 'central-background-jobs',

        enabled: true,

        start() {
            return initializeBackgroundJobs(
                dependencies,
            );
        },

        stop() {
            return shutdownBackgroundJobs();
        },
    });
}


export default Object.freeze({
    initializeBackgroundJobs,
    shutdownBackgroundJobs,
    getBackgroundJobsLifecycleStatus,
    createBackgroundJobsServerComponent,
});
