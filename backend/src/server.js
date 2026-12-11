// SUE_CENTRAL_BACKGROUND_JOBS_V1

import {
    createBackgroundJobsServerComponent,
} from './jobs/job.lifecycle.js';

// SUE_COMMUNICATIONS_LIFECYCLE_V1

import {
    initializeCommunicationsDependencies,
    shutdownCommunicationsDependencies,
} from './services/communications.lifecycle.js';

import http from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import app, {
    getApplicationInformation,
} from './app.js';

import {
    appConfig,
    apiConfig,
    serverConfig,
    sessionConfig,
    jobsConfig,
    IS_PRODUCTION,
} from './config/env.js';

import {
    initializeDatabase,
    getDatabaseHealth,
    closeDatabaseConnection,
} from './config/database.js';

import {
    initializeSessionStore,
    initializeSessionMiddleware,
    getSessionStoreHealth,
    closeSessionStore,
} from './config/session.js';

import {
    getRouterModuleStatistics,
    getPendingApiModules,
} from './routes/index.js';

// ==================================================
// SERVER LIFECYCLE CONSTANTS
// ==================================================

export const SERVER_STATES = Object.freeze({
    IDLE: 'idle',

    STARTING: 'starting',

    RUNNING: 'running',

    STOPPING: 'stopping',

    STOPPED: 'stopped',

    FAILED: 'failed',
});

// ==================================================
// SERVER RUNTIME STATE
// ==================================================

let server = null;

let serverState =
    SERVER_STATES.IDLE;

let startupPromise = null;

let shutdownPromise = null;

let startedAt = null;

let stoppedAt = null;

let shutdownRequested = false;

let processHandlersRegistered = false;

let fatalErrorDetected = false;

let databaseInitializationAttempted = false;

let sessionInitializationAttempted = false;

const activeSockets = new Set();

const backgroundJobs = new Map();

const startedBackgroundJobs = [];

// ==================================================
// SERVER LIFECYCLE ERROR
// ==================================================

export class ServerLifecycleError extends Error {
    constructor(
        message,
        {
            code = 'SERVER_LIFECYCLE_ERROR',
            cause,
        } = {},
    ) {
        super(message, { cause });

        this.name =
            'ServerLifecycleError';

        this.code =
            code;
    }
}

// ==================================================
// STRUCTURED SERVER LOGGING
// ==================================================

function writeServerLog(
    level,
    event,
    details = {},
) {
    const entry = {
        timestamp:
            new Date().toISOString(),

        level,

        event,

        application:
            appConfig.name,

        environment:
            appConfig.environment,

        serverState,

        ...details,
    };

    const output =
        JSON.stringify(entry);

    if (level === 'error') {
        console.error(output);
    } else if (level === 'warn') {
        console.warn(output);
    } else {
        console.info(output);
    }
}

// ==================================================
// SAFE ERROR INFORMATION
// ==================================================

function getSafeErrorInformation(error) {
    const code =
        typeof error?.code === 'string'
            && /^[A-Z0-9_]{1,100}$/.test(
                error.code,
            )
            ? error.code
            : 'UNKNOWN_ERROR';

    return {
        code,
    };
}

// ==================================================
// UPDATE SERVER STATE
// ==================================================

function setServerState(state) {
    if (
        !Object.values(
            SERVER_STATES,
        ).includes(state)
    ) {
        throw new ServerLifecycleError(
            'Invalid server lifecycle state.',

            {
                code:
                    'INVALID_SERVER_STATE',
            },
        );
    }

    serverState = state;

    return serverState;
}

// ==================================================
// GET SERVER STATE
// ==================================================

export function getServerState() {
    return serverState;
}

// ==================================================
// GET HTTP SERVER
// ==================================================

export function getHttpServer() {
    return server;
}

// ==================================================
// CHECK WHETHER SERVER IS RUNNING
// ==================================================

export function isServerRunning() {
    return (
        serverState
        === SERVER_STATES.RUNNING

        && server !== null

        && server.listening

        && !shutdownRequested
    );
}

// ==================================================
// CHECK WHETHER SERVER IS STOPPING
// ==================================================

export function isServerStopping() {
    return (
        shutdownRequested

        || serverState
        === SERVER_STATES.STOPPING
    );
}

// ==================================================
// CHECK STARTUP CANCELLATION
// ==================================================

function assertStartupAllowed() {
    if (shutdownRequested) {
        throw new ServerLifecycleError(
            'Server startup was cancelled.',

            {
                code:
                    'SERVER_STARTUP_CANCELLED',
            },
        );
    }
}

// ==================================================
// SERVER UPTIME
// ==================================================

export function getServerUptimeSeconds() {
    if (!startedAt) {
        return 0;
    }

    const endTime =
        stoppedAt
            ? stoppedAt.getTime()
            : Date.now();

    return Math.max(
        0,

        Math.floor(
            (
                endTime
                - startedAt.getTime()
            ) / 1000,
        ),
    );
}

// ==================================================
// SERVER CONFIGURATION VALIDATION
// ==================================================

export function validateServerConfiguration() {
    const port =
        appConfig.port;

    if (
        !Number.isInteger(port)
        || port < 1
        || port > 65535
    ) {
        throw new ServerLifecycleError(
            'Invalid HTTP server port.',

            {
                code:
                    'INVALID_SERVER_PORT',
            },
        );
    }

    const timeoutSettings = {
        requestTimeoutMs:
            apiConfig.requestTimeoutMs,

        keepAliveTimeoutMs:
            serverConfig.keepAliveTimeoutMs,

        headersTimeoutMs:
            serverConfig.headersTimeoutMs,

        shutdownTimeoutMs:
            serverConfig.shutdownTimeoutMs,
    };

    for (
        const [name, value]
        of Object.entries(timeoutSettings)
    ) {
        if (
            !Number.isSafeInteger(value)
            || value < 1
            || value > 2147483647
        ) {
            throw new ServerLifecycleError(
                `Invalid server timeout: ${name}.`,

                {
                    code:
                        'INVALID_SERVER_TIMEOUT',
                },
            );
        }
    }

    if (
        serverConfig.headersTimeoutMs
        <= serverConfig.keepAliveTimeoutMs
    ) {
        throw new ServerLifecycleError(
            'Headers timeout must exceed keep-alive timeout.',

            {
                code:
                    'INVALID_SERVER_TIMEOUT',
            },
        );
    }

    return true;
}

// ==================================================
// INITIALIZE DATABASE
// ==================================================

async function initializeDatabaseDependency() {
    writeServerLog(
        'info',
        'database_initialization_started',
    );

    databaseInitializationAttempted =
        true;

    await initializeDatabase();

    const health =
        await getDatabaseHealth();

    writeServerLog(
        'info',
        'database_initialization_completed',
        {
            healthStatus:
                health?.status ?? null,
        },
    );

    return health;
}

// ==================================================
// INITIALIZE SESSION STORE
// ==================================================

async function initializeSessionDependency() {
    writeServerLog(
        'info',
        'session_store_initialization_started',
        {
            table:
                sessionConfig.tableName,
        },
    );

    sessionInitializationAttempted =
        true;

    await initializeSessionStore();

    const health =
        await getSessionStoreHealth();

    const healthy =
        health === true

        || health?.healthy === true

        || health?.connected === true

        || health?.ready === true

        || [
            'healthy',
            'connected',
            'ready',
            'up',
            'available',
            'ok',
        ].includes(health?.status);

    if (
        !healthy
        || health?.healthy === false
        || health?.connected === false
        || health?.ready === false
    ) {
        throw new ServerLifecycleError(
            'The persistent session store is not ready.',

            {
                code:
                    'SESSION_STORE_NOT_READY',
            },
        );
    }

    await initializeSessionMiddleware();

    writeServerLog(
        'info',
        'session_store_initialization_completed',
        {
            table:
                sessionConfig.tableName,
        },
    );

    return health;
}

// ==================================================
// VALIDATE BACKGROUND JOB
// ==================================================

function validateBackgroundJob(job) {
    if (
        !job
        || typeof job !== 'object'
    ) {
        throw new ServerLifecycleError(
            'Invalid background job definition.',

            {
                code:
                    'INVALID_BACKGROUND_JOB',
            },
        );
    }

    if (
        typeof job.name !== 'string'
        || !/^[a-zA-Z0-9_-]{1,100}$/.test(
            job.name,
        )
    ) {
        throw new ServerLifecycleError(
            'Invalid background job name.',

            {
                code:
                    'INVALID_BACKGROUND_JOB_NAME',
            },
        );
    }

    if (
        typeof job.start !== 'function'
        || typeof job.stop !== 'function'
    ) {
        throw new ServerLifecycleError(
            'Background jobs require start and stop functions.',

            {
                code:
                    'INVALID_BACKGROUND_JOB',
            },
        );
    }

    if (
        job.enabled !== undefined
        && typeof job.enabled !== 'boolean'
    ) {
        throw new ServerLifecycleError(
            'Background job enabled must be a boolean.',

            {
                code:
                    'INVALID_BACKGROUND_JOB',
            },
        );
    }

    return true;
}

// ==================================================
// REGISTER BACKGROUND JOB
// ==================================================

export function registerBackgroundJob(job) {
    if (
        serverState
        !== SERVER_STATES.IDLE
    ) {
        throw new ServerLifecycleError(
            'Background jobs must be registered before server startup.',

            {
                code:
                    'BACKGROUND_JOB_REGISTRATION_CLOSED',
            },
        );
    }

    validateBackgroundJob(job);

    if (backgroundJobs.has(job.name)) {
        throw new ServerLifecycleError(
            'A background job with this name is already registered.',

            {
                code:
                    'DUPLICATE_BACKGROUND_JOB',
            },
        );
    }

    backgroundJobs.set(
        job.name,

        Object.freeze({
            name:
                job.name,

            enabled:
                job.enabled ?? true,

            start:
                job.start,

            stop:
                job.stop,
        }),
    );

    return true;
}

// ==================================================
// START BACKGROUND JOBS
// ==================================================

async function startBackgroundJobs() {
    if (!jobsConfig.enabled) {
        writeServerLog(
            'info',
            'background_jobs_disabled',
        );

        return;
    }

    for (const job of backgroundJobs.values()) {
        assertStartupAllowed();

        if (!job.enabled) {
            continue;
        }

        // Track before starting so a partially
        // initialized job can still be cleaned up.

        startedBackgroundJobs.push(job);

        await job.start();

        writeServerLog(
            'info',
            'background_job_started',
            {
                job:
                    job.name,
            },
        );
    }
}

// ==================================================
// STOP BACKGROUND JOBS
// ==================================================

async function stopBackgroundJobs() {
    const failures = [];

    while (startedBackgroundJobs.length > 0) {
        const job =
            startedBackgroundJobs.pop();

        try {
            await job.stop();

            writeServerLog(
                'info',
                'background_job_stopped',
                {
                    job:
                        job.name,
                },
            );
        } catch (error) {
            failures.push(job.name);

            writeServerLog(
                'error',
                'background_job_shutdown_failed',
                {
                    job:
                        job.name,

                    error:
                        getSafeErrorInformation(
                            error,
                        ),
                },
            );
        }
    }

    return failures;
}

// ==================================================
// BACKGROUND JOB INFORMATION
// ==================================================

export function getBackgroundJobInformation() {
    const startedNames =
        new Set(
            startedBackgroundJobs.map(
                (job) => job.name,
            ),
        );

    return {
        enabled:
            jobsConfig.enabled,

        registered:
            backgroundJobs.size,

        started:
            startedBackgroundJobs.length,

        jobs:
            [...backgroundJobs.values()].map(
                (job) => ({
                    name:
                        job.name,

                    enabled:
                        job.enabled,

                    started:
                        startedNames.has(
                            job.name,
                        ),
                }),
            ),
    };
}

// ==================================================
// CREATE HTTP SERVER
// ==================================================

export function createHttpServer(
    application = app,
) {
    if (typeof application !== 'function') {
        throw new ServerLifecycleError(
            'A valid Express application is required.',

            {
                code:
                    'INVALID_EXPRESS_APPLICATION',
            },
        );
    }

    const httpServer =
        http.createServer(application);

    // Maximum time allowed to receive
    // the complete HTTP request.

    httpServer.requestTimeout =
        apiConfig.requestTimeoutMs;

    // Maximum time allowed to receive
    // complete HTTP request headers.

    httpServer.headersTimeout =
        serverConfig.headersTimeoutMs;

    // Idle time between requests on a
    // persistent HTTP connection.

    httpServer.keepAliveTimeout =
        serverConfig.keepAliveTimeoutMs;

    // Limit the number of incoming headers.

    httpServer.maxHeadersCount =
        100;

    // Prevent unlimited reuse of one socket.

    httpServer.maxRequestsPerSocket =
        1000;

    return httpServer;
}

// ==================================================
// TRACK HTTP CONNECTIONS
// ==================================================

function registerConnectionTracking(
    httpServer,
) {
    httpServer.on(
        'connection',

        (socket) => {
            activeSockets.add(socket);

            socket.once(
                'close',

                () => {
                    activeSockets.delete(
                        socket,
                    );
                },
            );
        },
    );
}

// ==================================================
// HANDLE HTTP SERVER ERRORS
// ==================================================

function registerHttpServerErrorHandler(
    httpServer,
) {
    httpServer.on(
        'error',

        (error) => {
            writeServerLog(
                'error',
                'http_server_error',
                {
                    error:
                        getSafeErrorInformation(
                            error,
                        ),
                },
            );

            if (
                serverState
                === SERVER_STATES.RUNNING
            ) {
                void handleFatalError(
                    error,
                    'http_server_error',
                );
            }
        },
    );
}

// ==================================================
// START HTTP LISTENER
// ==================================================

function listenHttpServer(
    httpServer,
    {
        host = appConfig.host,
        port = appConfig.port,
    } = {},
) {
    return new Promise(
        (resolvePromise, rejectPromise) => {
            function cleanup() {
                httpServer.removeListener(
                    'error',
                    handleError,
                );

                httpServer.removeListener(
                    'listening',
                    handleListening,
                );
            }

            function handleError(error) {
                cleanup();

                rejectPromise(error);
            }

            function handleListening() {
                cleanup();

                resolvePromise(
                    httpServer.address(),
                );
            }

            httpServer.once(
                'error',
                handleError,
            );

            httpServer.once(
                'listening',
                handleListening,
            );

            try {
                httpServer.listen({
                    host,
                    port,
                });
            } catch (error) {
                handleError(error);
            }
        },
    );
}

// ==================================================
// CLOSE HTTP SERVER
// ==================================================

async function closeHttpServer() {
    if (!server) {
        return;
    }

    const httpServer =
        server;

    if (!httpServer.listening) {
        return;
    }

    await new Promise(
        (resolvePromise, rejectPromise) => {
            httpServer.close((error) => {
                if (
                    error
                    && error.code
                    !== 'ERR_SERVER_NOT_RUNNING'
                ) {
                    rejectPromise(error);

                    return;
                }

                resolvePromise();
            });

            // Close inactive keep-alive connections.
            // Active requests are allowed to finish.

            httpServer.closeIdleConnections();
        },
    );
}

// ==================================================
// FORCE CLOSE HTTP CONNECTIONS
// ==================================================

function forceCloseHttpConnections() {
    if (server) {
        server.closeAllConnections();
    }

    for (const socket of activeSockets) {
        socket.destroy();
    }
}

// ==================================================
// CLEAN UP SERVER DEPENDENCIES
// ==================================================

async function cleanupDependencies() {
    const failures = [];

    try {
        await shutdownCommunicationsDependencies();

        writeServerLog(
            'info',
            'communications_dependencies_closed',
        );
    } catch (error) {
        failures.push('communications');

        writeServerLog(
            'error',
            'communications_shutdown_failed',
            {
                error:
                    getSafeErrorInformation(error),
            },
        );
    }

    if (sessionInitializationAttempted) {
        try {
            await closeSessionStore();

            sessionInitializationAttempted =
                false;

            writeServerLog(
                'info',
                'session_store_closed',
            );
        } catch (error) {
            failures.push(
                'session-store',
            );

            writeServerLog(
                'error',
                'session_store_shutdown_failed',
                {
                    error:
                        getSafeErrorInformation(
                            error,
                        ),
                },
            );
        }
    }

    if (databaseInitializationAttempted) {
        try {
            await closeDatabaseConnection();

            databaseInitializationAttempted =
                false;

            writeServerLog(
                'info',
                'database_connection_closed',
            );
        } catch (error) {
            failures.push(
                'database',
            );

            writeServerLog(
                'error',
                'database_shutdown_failed',
                {
                    error:
                        getSafeErrorInformation(
                            error,
                        ),
                },
            );
        }
    }

    return failures;
}

// ==================================================
// GET SERVER ADDRESS
// ==================================================

export function getServerAddress() {
    const address =
        server?.address();

    if (
        !address
        || typeof address === 'string'
    ) {
        return null;
    }

    return {
        host:
            address.address,

        port:
            address.port,

        family:
            address.family,
    };
}

// ==================================================
// SERVER STARTUP INFORMATION
// ==================================================

export function getServerInformation() {
    return {
        name:
            appConfig.name,

        version:
            appConfig.version,

        environment:
            appConfig.environment,

        state:
            serverState,

        running:
            isServerRunning(),

        stopping:
            isServerStopping(),

        address:
            getServerAddress(),

        apiPrefix:
            apiConfig.prefix,

        startedAt:
            startedAt?.toISOString()
            ?? null,

        stoppedAt:
            stoppedAt?.toISOString()
            ?? null,

        uptimeSeconds:
            getServerUptimeSeconds(),

        activeConnections:
            activeSockets.size,

        backgroundJobs:
            getBackgroundJobInformation(),
    };
}

// ==================================================
// SERVER CONFIGURATION SUMMARY
// ==================================================

export function getServerConfiguration() {
    return {
        host:
            appConfig.host,

        port:
            appConfig.port,

        url:
            appConfig.url,

        apiPrefix:
            apiConfig.prefix,

        production:
            IS_PRODUCTION,

        timeouts: {
            requestTimeoutMs:
                apiConfig.requestTimeoutMs,

            headersTimeoutMs:
                serverConfig.headersTimeoutMs,

            keepAliveTimeoutMs:
                serverConfig.keepAliveTimeoutMs,

            shutdownTimeoutMs:
                serverConfig.shutdownTimeoutMs,
        },

        sessionStore: {
            table:
                sessionConfig.tableName,

            persistent:
                true,
        },

        backgroundJobs:
            getBackgroundJobInformation(),

        application:
            getApplicationInformation(app),
    };
}

// ==================================================
// STARTUP SUMMARY
// ==================================================

function printStartupSummary() {
    const statistics =
        getRouterModuleStatistics(
            app.locals.apiRouter,
        );

    const pendingModules =
        getPendingApiModules(
            app.locals.apiRouter,
        );

    const baseUrl =
        appConfig.url.replace(
            /\/+$/,
            '',
        );

    writeServerLog(
        'info',
        'server_started',
        {
            address:
                getServerAddress(),

            api:
                `${baseUrl}${apiConfig.prefix}`,

            health:
                `${baseUrl}${apiConfig.prefix}/health`,

            liveness:
                `${baseUrl}${apiConfig.prefix}/health/live`,

            readiness:
                `${baseUrl}${apiConfig.prefix}/health/ready`,

            modules:
                statistics,

            backgroundJobs:
                getBackgroundJobInformation(),
        },
    );

    if (pendingModules.length > 0) {
        writeServerLog(
            'warn',
            'api_modules_pending',
            {
                modules:
                    pendingModules.map(
                        (module) => module.key,
                    ),
            },
        );
    }

    console.info(
        '\n==================================================',
    );

    console.info(
        'SUE BACKEND SERVER',
    );

    console.info(
        '==================================================',
    );

    console.info(
        `Application: ${appConfig.name}`,
    );

    console.info(
        `Version: ${appConfig.version}`,
    );

    console.info(
        `Environment: ${appConfig.environment}`,
    );

    console.info(
        `Host: ${appConfig.host}`,
    );

    console.info(
        `Port: ${appConfig.port}`,
    );

    console.info(
        `API: ${baseUrl}${apiConfig.prefix}`,
    );

    console.info(
        'Database: Initialized',
    );

    console.info(
        'Session store: Initialized',
    );

    console.info(
        `Registered modules: ${statistics.registered}`,
    );

    console.info(
        `Pending modules: ${statistics.pending}`,
    );

    console.info(
        `Disabled modules: ${statistics.disabled}`,
    );

    console.info(
        'Server status: RUNNING',
    );

    console.info(
        '==================================================\n',
    );
}

// ==================================================
// PERFORM SERVER STARTUP
// ==================================================

async function performStartup() {
    try {
        validateServerConfiguration();

        assertStartupAllowed();

        writeServerLog(
            'info',
            'server_startup_started',
        );

        // --------------------------------------------------
        // 1. DATABASE INITIALIZATION
        // --------------------------------------------------

        await initializeDatabaseDependency();

        assertStartupAllowed();

        await initializeCommunicationsDependencies();

        writeServerLog(
            'info',
            'communications_initialization_completed',
        );

        assertStartupAllowed();

        // --------------------------------------------------
        // 2. SESSION STORE INITIALIZATION
        // --------------------------------------------------

        await initializeSessionDependency();

        assertStartupAllowed();

        // --------------------------------------------------
        // 3. CREATE HTTP SERVER
        // --------------------------------------------------

        server =
            createHttpServer(app);

        registerConnectionTracking(
            server,
        );

        registerHttpServerErrorHandler(
            server,
        );

        // --------------------------------------------------
        // 4. BACKGROUND JOB INITIALIZATION
        // --------------------------------------------------

        await startBackgroundJobs();

        assertStartupAllowed();

        // --------------------------------------------------
        // 5. START HTTP LISTENER
        // --------------------------------------------------

        await listenHttpServer(server);

        assertStartupAllowed();

        // --------------------------------------------------
        // 6. ACTIVATE SERVER STATE
        // --------------------------------------------------

        startedAt =
            new Date();

        stoppedAt =
            null;

        setServerState(
            SERVER_STATES.RUNNING,
        );

        printStartupSummary();

        return server;
    } catch (error) {
        setServerState(
            SERVER_STATES.FAILED,
        );

        writeServerLog(
            'error',
            'server_startup_failed',
            {
                error:
                    getSafeErrorInformation(
                        error,
                    ),
            },
        );

        try {
            forceCloseHttpConnections();

            await closeHttpServer();
        } catch (cleanupError) {
            writeServerLog(
                'error',
                'http_startup_cleanup_failed',
                {
                    error:
                        getSafeErrorInformation(
                            cleanupError,
                        ),
                },
            );
        }

        await stopBackgroundJobs();

        await cleanupDependencies();

        throw new ServerLifecycleError(
            'The SUE backend could not be started.',

            {
                code:
                    'SERVER_STARTUP_FAILED',

                cause:
                    error,
            },
        );
    }
}

// ==================================================
// START SERVER
// ==================================================

export function startServer() {
    if (isServerRunning()) {
        return Promise.resolve(server);
    }

    if (
        startupPromise
        && serverState
        === SERVER_STATES.STARTING
    ) {
        return startupPromise;
    }

    if (
        serverState
        !== SERVER_STATES.IDLE

        || shutdownRequested
    ) {
        return Promise.reject(
            new ServerLifecycleError(
                'The server cannot be started in its current state.',

                {
                    code:
                        'INVALID_SERVER_STARTUP_STATE',
                },
            ),
        );
    }

    // Register the shared scheduler before changing
    // the server state from IDLE to STARTING.

    if (!backgroundJobs.has('central-background-jobs')) {
        registerBackgroundJob(
            createBackgroundJobsServerComponent(),
        );
    }

    setServerState(
        SERVER_STATES.STARTING,
    );

    startupPromise =
        performStartup();

    return startupPromise;
}

// ==================================================
// PERFORM GRACEFUL SHUTDOWN
// ==================================================

async function performShutdown(reason) {
    const failures = [];

    writeServerLog(
        'info',
        'server_shutdown_started',
        {
            reason,
        },
    );

    // If shutdown was requested during startup,
    // wait for startup to cancel and clean up.

    if (
        startupPromise
        && serverState
        === SERVER_STATES.STARTING
    ) {
        try {
            await startupPromise;
        } catch {
            // Startup already reports its failure
            // and attempts dependency cleanup.
        }
    }

    setServerState(
        SERVER_STATES.STOPPING,
    );

    // --------------------------------------------------
    // 1. STOP ACCEPTING HTTP REQUESTS
    // --------------------------------------------------

    const httpClosePromise =
        closeHttpServer().catch(
            (error) => {
                failures.push(
                    'http-server',
                );

                writeServerLog(
                    'error',
                    'http_server_shutdown_failed',
                    {
                        error:
                            getSafeErrorInformation(
                                error,
                            ),
                    },
                );
            },
        );

    // --------------------------------------------------
    // 2. STOP BACKGROUND JOBS
    // --------------------------------------------------

    const jobFailures =
        await stopBackgroundJobs();

    failures.push(
        ...jobFailures,
    );

    // --------------------------------------------------
    // 3. WAIT FOR ACTIVE HTTP REQUESTS
    // --------------------------------------------------

    await httpClosePromise;

    // --------------------------------------------------
    // 4. CLOSE SESSION STORE AND DATABASE
    // --------------------------------------------------

    const dependencyFailures =
        await cleanupDependencies();

    failures.push(
        ...dependencyFailures,
    );

    // --------------------------------------------------
    // 5. UPDATE SERVER STATE
    // --------------------------------------------------

    stoppedAt =
        new Date();

    server =
        null;

    activeSockets.clear();

    const successful =
        failures.length === 0
        && !fatalErrorDetected;

    setServerState(
        successful
            ? SERVER_STATES.STOPPED
            : SERVER_STATES.FAILED,
    );

    writeServerLog(
        successful
            ? 'info'
            : 'error',

        'server_shutdown_completed',

        {
            reason,

            successful,

            failures,

            uptimeSeconds:
                getServerUptimeSeconds(),
        },
    );

    return {
        successful,

        failures,

        state:
            serverState,
    };
}

// ==================================================
// SHUTDOWN SERVER
// ==================================================

export function shutdownServer(
    reason = 'manual',
) {
    if (shutdownPromise) {
        return shutdownPromise;
    }

    shutdownRequested =
        true;

    let shutdownTimer;

    const deadline =
        new Promise(
            (_resolvePromise, rejectPromise) => {
                shutdownTimer =
                    setTimeout(
                        () => {
                            forceCloseHttpConnections();

                            rejectPromise(
                                new ServerLifecycleError(
                                    'Graceful shutdown deadline exceeded.',

                                    {
                                        code:
                                            'SERVER_SHUTDOWN_TIMEOUT',
                                    },
                                ),
                            );
                        },

                        serverConfig.shutdownTimeoutMs,
                    );
            },
        );

    shutdownPromise =
        Promise.race([
            performShutdown(reason),

            deadline,
        ])
            .catch((error) => {
                setServerState(
                    SERVER_STATES.FAILED,
                );

                writeServerLog(
                    'error',
                    'server_shutdown_failed',
                    {
                        error:
                            getSafeErrorInformation(
                                error,
                            ),
                    },
                );

                throw error;
            })
            .finally(() => {
                clearTimeout(
                    shutdownTimer,
                );
            });

    return shutdownPromise;
}

// ==================================================
// HANDLE FATAL ERRORS
// ==================================================

async function handleFatalError(
    error,
    source,
) {
    if (fatalErrorDetected) {
        return;
    }

    fatalErrorDetected =
        true;

    process.exitCode =
        1;

    writeServerLog(
        'error',
        'fatal_runtime_error',
        {
            source,

            error:
                getSafeErrorInformation(
                    error,
                ),
        },
    );

    try {
        await shutdownServer(source);
    } catch {
        forceCloseHttpConnections();

        process.exit(1);
    }
}

// ==================================================
// HANDLE PROCESS SIGNALS
// ==================================================

async function handleProcessSignal(signal) {
    writeServerLog(
        'info',
        'process_signal_received',
        {
            signal,
        },
    );

    try {
        const result =
            await shutdownServer(signal);

        process.exitCode =
            result.successful
                ? 0
                : 1;
    } catch {
        forceCloseHttpConnections();

        process.exit(1);
    }
}

// ==================================================
// PROCESS EVENT HANDLERS
// ==================================================

const processEventHandlers = {
    SIGINT: () => {
        void handleProcessSignal(
            'SIGINT',
        );
    },

    SIGTERM: () => {
        void handleProcessSignal(
            'SIGTERM',
        );
    },

    uncaughtException: (error) => {
        void handleFatalError(
            error,

            'uncaughtException',
        );
    },

    unhandledRejection: (reason) => {
        const error =
            reason instanceof Error
                ? reason
                : new Error(
                    'Unhandled promise rejection.',
                );

        void handleFatalError(
            error,

            'unhandledRejection',
        );
    },
};

// ==================================================
// REGISTER PROCESS HANDLERS
// ==================================================

export function registerProcessHandlers() {
    if (processHandlersRegistered) {
        return false;
    }

    for (
        const [event, handler]
        of Object.entries(
            processEventHandlers,
        )
    ) {
        process.on(
            event,
            handler,
        );
    }

    processHandlersRegistered =
        true;

    return true;
}

// ==================================================
// REMOVE PROCESS HANDLERS
// ==================================================

export function removeProcessHandlers() {
    if (!processHandlersRegistered) {
        return false;
    }

    for (
        const [event, handler]
        of Object.entries(
            processEventHandlers,
        )
    ) {
        process.removeListener(
            event,
            handler,
        );
    }

    processHandlersRegistered =
        false;

    return true;
}

// ==================================================
// SERVER MANAGER
// ==================================================

export const serverManager = Object.freeze({
    start:
        startServer,

    shutdown:
        shutdownServer,

    getServer:
        getHttpServer,

    getState:
        getServerState,

    getInformation:
        getServerInformation,

    getConfiguration:
        getServerConfiguration,

    getAddress:
        getServerAddress,

    getUptime:
        getServerUptimeSeconds,

    isRunning:
        isServerRunning,

    isStopping:
        isServerStopping,

    registerJob:
        registerBackgroundJob,

    getJobs:
        getBackgroundJobInformation,

    registerProcessHandlers,

    removeProcessHandlers,
});

// ==================================================
// MAIN SERVER ENTRY POINT
// ==================================================

async function main() {
    registerProcessHandlers();

    try {
        await startServer();
    } catch (error) {
        if (shutdownRequested) {
            return;
        }

        writeServerLog(
            'error',
            'application_boot_failed',
            {
                error:
                    getSafeErrorInformation(
                        error,
                    ),

                cause:
                    getSafeErrorInformation(
                        error.cause,
                    ),
            },
        );

        process.exitCode =
            1;

        try {
            await shutdownServer(
                'startup_failure',
            );
        } catch {
            process.exit(1);
        }
    }
}

// ==================================================
// DIRECT EXECUTION DETECTION
// ==================================================

const entryPoint =
    process.argv[1]
        ? pathToFileURL(
            resolve(process.argv[1]),
        ).href
        : null;

if (entryPoint === import.meta.url) {
    await main();
}

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default serverManager;
