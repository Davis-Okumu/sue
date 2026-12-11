import { Router } from 'express';

import {
    appConfig,
    healthConfig,
    maintenanceConfig,
    sessionConfig,
    authConfig,
} from '../config/env.js';

import {
    getDatabaseHealth,
} from '../config/database.js';

import {
    getSessionStoreHealth,
} from '../config/session.js';

import {
    sendOk,
    sendSuccess,
} from '../utils/api-response.js';

import {
    ApiError,
} from '../utils/api-error.js';

import {
    asyncHandler,
} from '../utils/async-handler.js';

import {
    methodNotAllowed,
} from '../middleware/not-found.js';

// ==================================================
// HEALTH STATUS CONSTANTS
// ==================================================

export const HEALTH_STATUSES = Object.freeze({
    HEALTHY: 'healthy',

    UNHEALTHY: 'unhealthy',

    DEGRADED: 'degraded',

    DISABLED: 'disabled',

    READY: 'ready',

    NOT_READY: 'not_ready',

    ALIVE: 'alive',

    MAINTENANCE: 'maintenance',
});

export const HEALTH_CHECK_TYPES = Object.freeze({
    APPLICATION: 'application',

    DATABASE: 'database',

    SESSION_STORE: 'session_store',
});

// ==================================================
// HEALTH CHECK CONFIGURATION
// ==================================================

const HEALTH_CHECK_TIMEOUT_MS = 5000;

const HEALTH_CACHE_TTL_MS = 2000;

const applicationStartedAt =
    new Date(
        Date.now() - process.uptime() * 1000,
    ).toISOString();

let applicationReady = false;

let applicationShuttingDown = false;

let cachedDependencyHealth = null;

let cachedDependencyHealthAt = 0;

let pendingDependencyHealth = null;

// ==================================================
// APPLICATION READINESS STATE
// ==================================================

export function setApplicationReady(
    ready = true,
) {
    if (typeof ready !== 'boolean') {
        throw new TypeError(
            'Application readiness must be a boolean.',
        );
    }

    if (
        applicationShuttingDown
        && ready
    ) {
        throw new Error(
            'The application is shutting down.',
        );
    }

    applicationReady = ready;

    return applicationReady;
}

// ==================================================
// APPLICATION SHUTDOWN STATE
// ==================================================

export function markApplicationShuttingDown() {
    applicationShuttingDown = true;

    applicationReady = false;
}

// ==================================================
// CHECK APPLICATION READINESS
// ==================================================

export function isApplicationReady() {
    return (
        applicationReady
        && !applicationShuttingDown
        && !maintenanceConfig.enabled
    );
}

// ==================================================
// CHECK APPLICATION SHUTDOWN
// ==================================================

export function isApplicationShuttingDown() {
    return applicationShuttingDown;
}

// ==================================================
// APPLICATION UPTIME
// ==================================================

export function getApplicationUptime() {
    return Math.max(
        0,
        Math.floor(process.uptime()),
    );
}

// ==================================================
// APPLICATION HEALTH INFORMATION
// ==================================================

export function getApplicationHealth() {
    let status =
        HEALTH_STATUSES.HEALTHY;

    if (applicationShuttingDown) {
        status =
            HEALTH_STATUSES.UNHEALTHY;
    } else if (maintenanceConfig.enabled) {
        status =
            HEALTH_STATUSES.MAINTENANCE;
    } else if (!applicationReady) {
        status =
            HEALTH_STATUSES.DEGRADED;
    }

    return {
        status,

        ready:
            isApplicationReady(),

        shuttingDown:
            applicationShuttingDown,

        maintenance:
            maintenanceConfig.enabled,

        uptimeSeconds:
            getApplicationUptime(),

        startedAt:
            applicationStartedAt,

        checkedAt:
            new Date().toISOString(),
    };
}

// ==================================================
// HEALTH CHECK TIMEOUT
// ==================================================

export class HealthCheckTimeoutError extends Error {
    constructor() {
        super(
            'The health check exceeded its time limit.',
        );

        this.name =
            'HealthCheckTimeoutError';

        this.code =
            'HEALTH_CHECK_TIMEOUT';
    }
}

// ==================================================
// EXECUTE HEALTH CHECK WITH TIMEOUT
// ==================================================

export async function withHealthCheckTimeout(
    callback,
    timeoutMs = HEALTH_CHECK_TIMEOUT_MS,
) {
    if (typeof callback !== 'function') {
        throw new TypeError(
            'A health check callback is required.',
        );
    }

    if (
        !Number.isSafeInteger(timeoutMs)
        || timeoutMs < 1
        || timeoutMs > 60000
    ) {
        throw new TypeError(
            'Invalid health check timeout.',
        );
    }

    let timer;

    try {
        return await Promise.race([
            Promise.resolve().then(callback),

            new Promise((_resolve, reject) => {
                timer = setTimeout(
                    () => {
                        reject(
                            new HealthCheckTimeoutError(),
                        );
                    },
                    timeoutMs,
                );
            }),
        ]);
    } finally {
        clearTimeout(timer);
    }
}

// ==================================================
// NORMALIZE DEPENDENCY HEALTH
// ==================================================

export function normalizeDependencyHealth(
    result,
) {
    const healthy =
        result?.status === 'healthy'
        || result?.status === 'connected'
        || result?.status === 'ready'
        || result?.status === 'up'
        || result?.healthy === true
        || result?.connected === true
        || result?.ready === true;

    return {
        status:
            healthy
                ? HEALTH_STATUSES.HEALTHY
                : HEALTH_STATUSES.UNHEALTHY,

        available:
            healthy,
    };
}

// ==================================================
// BUILD DISABLED HEALTH CHECK
// ==================================================

export function buildDisabledHealthCheck() {
    return {
        status:
            HEALTH_STATUSES.DISABLED,

        available:
            null,

        latencyMs:
            null,

        checkedAt:
            new Date().toISOString(),
    };
}

// ==================================================
// BUILD FAILED HEALTH CHECK
// ==================================================

export function buildFailedHealthCheck(
    startedAt,
) {
    return {
        status:
            HEALTH_STATUSES.UNHEALTHY,

        available:
            false,

        latencyMs:
            Math.max(
                0,
                Math.round(
                    performance.now() - startedAt,
                ),
            ),

        checkedAt:
            new Date().toISOString(),
    };
}

// ==================================================
// CREATE DEPENDENCY HEALTH CHECK
// ==================================================

export function createDependencyHealthCheck(
    callback,
    {
        enabled = true,

        timeoutMs =
        HEALTH_CHECK_TIMEOUT_MS,
    } = {},
) {
    if (typeof callback !== 'function') {
        throw new TypeError(
            'A dependency health callback is required.',
        );
    }

    let pendingOperation = null;

    return async function checkDependency() {
        if (!enabled) {
            return buildDisabledHealthCheck();
        }

        const startedAt =
            performance.now();

        try {
            // Reuse an existing dependency operation.
            //
            // A timeout does not necessarily cancel
            // an underlying database operation.

            if (!pendingOperation) {
                pendingOperation =
                    Promise.resolve()
                        .then(callback)
                        .finally(() => {
                            pendingOperation = null;
                        });
            }

            const operation =
                pendingOperation;

            const result =
                await withHealthCheckTimeout(
                    () => operation,
                    timeoutMs,
                );

            const normalized =
                normalizeDependencyHealth(
                    result,
                );

            return {
                ...normalized,

                latencyMs:
                    Math.max(
                        0,
                        Math.round(
                            performance.now()
                            - startedAt,
                        ),
                    ),

                checkedAt:
                    new Date().toISOString(),
            };
        } catch {
            // Do not expose connection credentials,
            // database errors or internal exceptions.

            return buildFailedHealthCheck(
                startedAt,
            );
        }
    };
}

// ==================================================
// DATABASE HEALTH CHECK
// ==================================================

export const checkDatabaseHealth =
    createDependencyHealthCheck(
        getDatabaseHealth,
        {
            enabled:
                healthConfig.databaseEnabled,
        },
    );

// ==================================================
// SESSION STORE HEALTH CHECK
// ==================================================

export const checkSessionStoreHealth =
    createDependencyHealthCheck(
        getSessionStoreHealth,
    );

// ==================================================
// COLLECT DEPENDENCY HEALTH
// ==================================================

async function collectDependencyHealth() {
    const [
        database,
        sessionStore,
    ] = await Promise.all([
        checkDatabaseHealth(),

        checkSessionStoreHealth(),
    ]);

    return {
        database,

        sessionStore,
    };
}

// ==================================================
// CLEAR DEPENDENCY HEALTH CACHE
// ==================================================

export function clearHealthCheckCache() {
    cachedDependencyHealth = null;

    cachedDependencyHealthAt = 0;
}

// ==================================================
// GET DEPENDENCY HEALTH
// ==================================================

export async function getDependencyHealth({
    forceRefresh = false,
} = {}) {
    const now =
        Date.now();

    const cacheValid =
        cachedDependencyHealth !== null
        && now - cachedDependencyHealthAt
        < HEALTH_CACHE_TTL_MS;

    if (
        !forceRefresh
        && cacheValid
    ) {
        return cachedDependencyHealth;
    }

    // Prevent concurrent health requests from
    // repeatedly querying the same dependencies.

    if (pendingDependencyHealth) {
        return pendingDependencyHealth;
    }

    pendingDependencyHealth =
        collectDependencyHealth()
            .then((result) => {
                cachedDependencyHealth =
                    Object.freeze({
                        database:
                            Object.freeze(
                                result.database,
                            ),

                        sessionStore:
                            Object.freeze(
                                result.sessionStore,
                            ),
                    });

                cachedDependencyHealthAt =
                    Date.now();

                return cachedDependencyHealth;
            })
            .finally(() => {
                pendingDependencyHealth = null;
            });

    return pendingDependencyHealth;
}

// ==================================================
// CHECK DEPENDENCY AVAILABILITY
// ==================================================

export function isDependencyAvailable(
    dependency,
    {
        required = true,
    } = {},
) {
    if (
        dependency?.status
        === HEALTH_STATUSES.DISABLED
    ) {
        return !required;
    }

    return (
        dependency?.status
        === HEALTH_STATUSES.HEALTHY
        && dependency?.available === true
    );
}

// ==================================================
// RESOLVE OVERALL HEALTH STATUS
// ==================================================

export function resolveOverallHealthStatus(
    application,
    dependencies,
) {
    if (
        application.shuttingDown
    ) {
        return HEALTH_STATUSES.UNHEALTHY;
    }

    if (
        application.maintenance
    ) {
        return HEALTH_STATUSES.MAINTENANCE;
    }

    const databaseAvailable =
        isDependencyAvailable(
            dependencies.database,
            {
                required:
                    healthConfig.databaseEnabled,
            },
        );

    const sessionStoreAvailable =
        isDependencyAvailable(
            dependencies.sessionStore,
        );

    if (
        !databaseAvailable
        || !sessionStoreAvailable
    ) {
        return HEALTH_STATUSES.UNHEALTHY;
    }

    if (!application.ready) {
        return HEALTH_STATUSES.DEGRADED;
    }

    return HEALTH_STATUSES.HEALTHY;
}

// ==================================================
// BUILD OVERALL HEALTH RESPONSE
// ==================================================

export async function getOverallHealth() {
    const dependencies =
        await getDependencyHealth();

    const application =
        getApplicationHealth();

    const status =
        resolveOverallHealthStatus(
            application,
            dependencies,
        );

    return {
        status,

        service:
            appConfig.name,

        version:
            appConfig.version,

        uptimeSeconds:
            application.uptimeSeconds,

        checks: {
            application: {
                status:
                    application.status,

                ready:
                    application.ready,
            },

            database:
                dependencies.database,

            sessionStore:
                dependencies.sessionStore,
        },

        checkedAt:
            new Date().toISOString(),
    };
}

// ==================================================
// BUILD LIVENESS RESPONSE
// ==================================================

export function getLivenessHealth() {
    return {
        status:
            HEALTH_STATUSES.ALIVE,

        uptimeSeconds:
            getApplicationUptime(),

        checkedAt:
            new Date().toISOString(),
    };
}

// ==================================================
// BUILD READINESS RESPONSE
// ==================================================

export async function getReadinessHealth() {
    const dependencies =
        await getDependencyHealth();

    const databaseReady =
        isDependencyAvailable(
            dependencies.database,
            {
                required:
                    healthConfig.databaseEnabled,
            },
        );

    const sessionStoreReady =
        isDependencyAvailable(
            dependencies.sessionStore,
        );

    const ready =
        isApplicationReady()
        && databaseReady
        && sessionStoreReady;

    return {
        status:
            ready
                ? HEALTH_STATUSES.READY
                : HEALTH_STATUSES.NOT_READY,

        ready,

        checks: {
            application:
                isApplicationReady(),

            database:
                databaseReady,

            sessionStore:
                sessionStoreReady,
        },

        checkedAt:
            new Date().toISOString(),
    };
}

// ==================================================
// APPLICATION VERSION INFORMATION
// ==================================================

export function getApplicationVersion() {
    return {
        name:
            appConfig.name,

        version:
            appConfig.version,
    };
}

// ==================================================
// REQUIRE HEALTH ENDPOINTS ENABLED
// ==================================================

export function requireHealthEnabled(
    _req,
    _res,
    next,
) {
    if (!healthConfig.enabled) {
        return next(
            ApiError.notFound(
                'The requested API endpoint was not found.',

                'ROUTE_NOT_FOUND',
            ),
        );
    }

    return next();
}

// ==================================================
// SEND HEALTH RESPONSE
// ==================================================

export function sendHealthResponse(
    res,
    data,
    {
        healthy = true,
    } = {},
) {
    if (healthy) {
        return sendOk(
            res,
            data,
        );
    }

    // Health probes require an HTTP 503 response
    // when the application cannot accept traffic.
    //
    // Preserve the standard error envelope.

    const requestId =
        res.req?.requestId
        ?? res.locals?.requestId
        ?? null;

    res.setHeader(
        'Cache-Control',
        'no-store',
    );

    return res.status(503).json({
        success: false,

        error: {
            code:
                'SERVICE_UNAVAILABLE',

            message:
                'The service is currently unavailable.',

            details:
                null,
        },

        data,

        requestId,
    });
}

// ==================================================
// OVERALL HEALTH CONTROLLER
// ==================================================

export const getHealthController =
    asyncHandler(
        async (_req, res) => {
            const health =
                await getOverallHealth();

            return sendHealthResponse(
                res,
                health,
                {
                    healthy:
                        health.status
                        === HEALTH_STATUSES.HEALTHY,
                },
            );
        },
    );

// ==================================================
// LIVENESS CONTROLLER
// ==================================================

export const getLivenessController =
    asyncHandler(
        async (_req, res) => {
            return sendOk(
                res,
                getLivenessHealth(),
            );
        },
    );

// ==================================================
// READINESS CONTROLLER
// ==================================================

export const getReadinessController =
    asyncHandler(
        async (_req, res) => {
            const readiness =
                await getReadinessHealth();

            return sendHealthResponse(
                res,
                readiness,
                {
                    healthy:
                        readiness.ready,
                },
            );
        },
    );

// ==================================================
// DATABASE HEALTH CONTROLLER
// ==================================================

export const getDatabaseHealthController =
    asyncHandler(
        async (_req, res) => {
            const dependencies =
                await getDependencyHealth();

            const database =
                dependencies.database;

            return sendHealthResponse(
                res,
                database,
                {
                    healthy:
                        isDependencyAvailable(
                            database,
                            {
                                required:
                                    healthConfig.databaseEnabled,
                            },
                        ),
                },
            );
        },
    );

// ==================================================
// APPLICATION VERSION CONTROLLER
// ==================================================

export const getVersionController =
    asyncHandler(
        async (_req, res) => {
            return sendSuccess(
                res,
                getApplicationVersion(),
                {
                    cacheControl:
                        'no-store',
                },
            );
        },
    );

// ==================================================
// HEALTH CONFIGURATION SUMMARY
// ==================================================

export function getHealthConfiguration() {
    return {
        enabled:
            healthConfig.enabled,

        databaseCheckEnabled:
            healthConfig.databaseEnabled,

        sessionStoreCheckEnabled:
            true,

        sessionStoreRequired:
            true,

        sessionStoreTable:
            sessionConfig.tableName,

        authenticationEnabled:
            authConfig.enabled,

        maintenanceEnabled:
            maintenanceConfig.enabled,

        timeoutMs:
            HEALTH_CHECK_TIMEOUT_MS,

        cacheTtlMs:
            HEALTH_CACHE_TTL_MS,

        applicationReady:
            isApplicationReady(),

        shuttingDown:
            applicationShuttingDown,

        concurrentChecksDeduplicated:
            true,

        exposesDatabaseCredentials:
            false,

        exposesEnvironmentVariables:
            false,

        exposesRawDependencyErrors:
            false,
    };
}

// ==================================================
// HEALTH ROUTER FACTORY
// ==================================================

export function createHealthRouter() {
    const router = Router();

    router.use(
        requireHealthEnabled,
    );

    router.route('/')
        .get(
            getHealthController,
        )
        .all(
            methodNotAllowed([
                'GET',
            ]),
        );

    router.route('/live')
        .get(
            getLivenessController,
        )
        .all(
            methodNotAllowed([
                'GET',
            ]),
        );

    router.route('/ready')
        .get(
            getReadinessController,
        )
        .all(
            methodNotAllowed([
                'GET',
            ]),
        );

    router.route('/database')
        .get(
            getDatabaseHealthController,
        )
        .all(
            methodNotAllowed([
                'GET',
            ]),
        );

    router.route('/version')
        .get(
            getVersionController,
        )
        .all(
            methodNotAllowed([
                'GET',
            ]),
        );

    return router;
}

// ==================================================
// HEALTH ROUTER
// ==================================================

export const healthRouter =
    createHealthRouter();

// ==================================================
// HEALTH MANAGER
// ==================================================

export const healthManager = Object.freeze({
    router:
        healthRouter,

    createRouter:
        createHealthRouter,

    setReady:
        setApplicationReady,

    isReady:
        isApplicationReady,

    markShuttingDown:
        markApplicationShuttingDown,

    isShuttingDown:
        isApplicationShuttingDown,

    getUptime:
        getApplicationUptime,

    getApplicationHealth,

    getOverallHealth,

    getLiveness:
        getLivenessHealth,

    getReadiness:
        getReadinessHealth,

    getDependencyHealth,

    checkDatabase:
        checkDatabaseHealth,

    checkSessionStore:
        checkSessionStoreHealth,

    clearCache:
        clearHealthCheckCache,

    getVersion:
        getApplicationVersion,

    getConfiguration:
        getHealthConfiguration,
});

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default healthRouter;
