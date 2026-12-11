import session from 'express-session';
import MySQLStoreFactory from 'express-mysql-session';

import {
    sessionConfig,
    authConfig,
    loggingConfig,
    IS_PRODUCTION,
} from './env.js';

import {
    getDatabasePool,
} from './database.js';

// ==================================================
// SESSION STORE FACTORY
// ==================================================

const MySQLStore = MySQLStoreFactory(session);

// ==================================================
// SESSION STATE
// ==================================================

let sessionStore = null;
let sessionMiddleware = null;
let initializationPromise = null;
let shutdownPromise = null;
let isShuttingDown = false;

// ==================================================
// SESSION CONSTANTS
// ==================================================

export const SESSION_KEYS = Object.freeze({
    CUSTOMER_ID: 'customerId',
    AUTHENTICATED_AT: 'authenticatedAt',
    LAST_ACTIVITY_AT: 'lastActivityAt',
    REMEMBER_ME: 'rememberMe',
    CSRF_TOKEN: 'csrfToken',
    GUEST_CART_TOKEN: 'guestCartToken',
    AUTH_VERSION: 'authVersion',
});

// ==================================================
// SESSION ERROR
// ==================================================

export class SessionError extends Error {
    constructor(
        message,
        {
            code = 'SESSION_ERROR',
            status = 500,
            cause,
        } = {},
    ) {
        super(message, { cause });

        this.name = 'SessionError';
        this.code = code;
        this.status = status;
        this.statusCode = status;
        this.isOperational = true;

        Error.captureStackTrace?.(
            this,
            SessionError,
        );
    }
}

// ==================================================
// SESSION LOGGING
// ==================================================

function logSessionEvent(
    level,
    message,
    details = {},
) {
    const priorities = {
        debug: 10,
        info: 20,
        warn: 30,
        error: 40,
        silent: 100,
    };

    if (
        priorities[level]
        < priorities[loggingConfig.level]
    ) {
        return;
    }

    const entry = JSON.stringify({
        timestamp: new Date().toISOString(),
        level,
        component: 'session',
        message,
        ...details,
    });

    switch (level) {
        case 'error':
            console.error(entry);
            break;

        case 'warn':
            console.warn(entry);
            break;

        case 'debug':
            console.debug(entry);
            break;

        default:
            console.info(entry);
    }
}

// ==================================================
// SESSION CONFIGURATION VALIDATION
// ==================================================

function validateSessionConfiguration() {
    if (
        !sessionConfig.secret
        || Buffer.byteLength(
            sessionConfig.secret,
            'utf8',
        ) < 32
    ) {
        throw new SessionError(
            'A valid session secret is required.',
            {
                code: 'SESSION_SECRET_REQUIRED',
            },
        );
    }

    if (!sessionConfig.httpOnly) {
        throw new SessionError(
            'Session cookies must be HTTP-only.',
            {
                code: 'INSECURE_SESSION_CONFIGURATION',
            },
        );
    }

    if (
        IS_PRODUCTION
        && !sessionConfig.secure
    ) {
        throw new SessionError(
            'Production session cookies must be secure.',
            {
                code: 'INSECURE_SESSION_CONFIGURATION',
            },
        );
    }

    if (
        sessionConfig.sameSite === 'none'
        && !sessionConfig.secure
    ) {
        throw new SessionError(
            'SameSite=None requires secure cookies.',
            {
                code: 'INVALID_SESSION_COOKIE_CONFIGURATION',
            },
        );
    }
}

// ==================================================
// MYSQL SESSION STORE OPTIONS
// ==================================================

function buildSessionStoreOptions() {
    return {
        clearExpired: true,

        checkExpirationInterval:
            sessionConfig.cleanupIntervalMs,

        expiration:
            sessionConfig.rememberMeMaxAgeMs,

        createDatabaseTable: false,

        endConnectionOnClose: false,

        disableTouch: false,

        schema: {
            tableName:
                sessionConfig.tableName,

            columnNames: {
                session_id: 'session_id',
                expires: 'expires',
                data: 'data',
            },
        },
    };
}

// ==================================================
// SESSION STORE INITIALIZATION
// ==================================================

export async function initializeSessionStore() {
    if (isShuttingDown) {
        throw new SessionError(
            'The session store is shutting down.',
            {
                code: 'SESSION_STORE_SHUTTING_DOWN',
                status: 503,
            },
        );
    }

    if (initializationPromise) {
        return initializationPromise;
    }

    validateSessionConfiguration();

    initializationPromise = (async () => {
        let store = null;

        try {
            const pool = getDatabasePool();

            store = new MySQLStore(
                buildSessionStoreOptions(),
                pool,
            );

            store.on('error', (error) => {
                logSessionEvent(
                    'error',
                    'Session store operation failed.',
                    {
                        code:
                            error?.code
                            ?? 'UNKNOWN_ERROR',
                    },
                );
            });

            await store.onReady();

            sessionStore = store;

            logSessionEvent(
                'info',
                'MySQL session store initialized.',
            );

            return sessionStore;
        } catch (error) {
            sessionStore = null;

            if (store) {
                try {
                    await store.close();
                } catch {
                    logSessionEvent(
                        'warn',
                        'Failed to close an unsuccessful session store.',
                    );
                }
            }

            throw new SessionError(
                'The session store could not be initialized.',
                {
                    code: 'SESSION_STORE_INITIALIZATION_FAILED',
                    cause: error,
                    status: 503,
                },
            );
        }
    })();

    try {
        return await initializationPromise;
    } catch (error) {
        initializationPromise = null;

        throw error;
    }
}

// ==================================================
// SESSION STORE ACCESS
// ==================================================

export function getSessionStore() {
    if (
        !sessionStore
        || isShuttingDown
    ) {
        throw new SessionError(
            'The session store is unavailable.',
            {
                code: 'SESSION_STORE_UNAVAILABLE',
                status: 503,
            },
        );
    }

    return sessionStore;
}

// ==================================================
// SESSION COOKIE OPTIONS
// ==================================================

export function getSessionCookieOptions(
    {
        rememberMe = false,
    } = {},
) {
    const options = {
        httpOnly:
            sessionConfig.httpOnly,

        secure:
            sessionConfig.secure,

        sameSite:
            sessionConfig.sameSite,

        path:
            sessionConfig.path,

        maxAge: rememberMe
            ? sessionConfig.rememberMeMaxAgeMs
            : sessionConfig.maxAgeMs,
    };

    if (sessionConfig.domain) {
        options.domain =
            sessionConfig.domain;
    }

    return options;
}

// ==================================================
// SESSION COOKIE CLEARING OPTIONS
// ==================================================

export function getSessionCookieClearOptions() {
    const options = {
        httpOnly:
            sessionConfig.httpOnly,

        secure:
            sessionConfig.secure,

        sameSite:
            sessionConfig.sameSite,

        path:
            sessionConfig.path,
    };

    if (sessionConfig.domain) {
        options.domain =
            sessionConfig.domain;
    }

    return options;
}

// ==================================================
// EXPRESS SESSION OPTIONS
// ==================================================

function buildSessionOptions(store) {
    return {
        name:
            sessionConfig.cookieName,

        secret:
            sessionConfig.secret,

        store,

        resave: false,

        saveUninitialized: false,

        rolling:
            sessionConfig.rolling,

        unset: 'destroy',

        cookie:
            getSessionCookieOptions(),
    };
}

// ==================================================
// SESSION MIDDLEWARE INITIALIZATION
// ==================================================

export async function initializeSessionMiddleware() {
    if (isShuttingDown) {
        throw new SessionError(
            'Session middleware is shutting down.',
            {
                code: 'SESSION_STORE_SHUTTING_DOWN',
                status: 503,
            },
        );
    }

    if (sessionMiddleware) {
        return sessionMiddleware;
    }

    const store =
        await initializeSessionStore();

    if (!sessionMiddleware) {
        sessionMiddleware = session(
            buildSessionOptions(store),
        );
    }

    return sessionMiddleware;
}

// ==================================================
// SESSION MIDDLEWARE
// ==================================================

export function handleSession(
    req,
    res,
    next,
) {
    if (
        !sessionMiddleware
        || isShuttingDown
    ) {
        return next(
            new SessionError(
                'Session management is unavailable.',
                {
                    code: 'SESSION_MIDDLEWARE_UNAVAILABLE',
                    status: 503,
                },
            ),
        );
    }

    return sessionMiddleware(
        req,
        res,
        next,
    );
}

// ==================================================
// SESSION VALIDATION
// ==================================================

export function hasSession(req) {
    return Boolean(
        req?.session
        && typeof req.session === 'object',
    );
}

export function requireSession(req) {
    if (!hasSession(req)) {
        throw new SessionError(
            'A valid session is required.',
            {
                code: 'SESSION_REQUIRED',
                status: 401,
            },
        );
    }

    return req.session;
}

// ==================================================
// CUSTOMER IDENTIFIER NORMALIZATION
// ==================================================

function normalizeCustomerId(customerId) {
    if (
        typeof customerId === 'number'
        && (
            !Number.isSafeInteger(customerId)
            || customerId < 1
        )
    ) {
        throw new SessionError(
            'Invalid customer identifier.',
            {
                code: 'INVALID_CUSTOMER_ID',
                status: 400,
            },
        );
    }

    if (
        typeof customerId !== 'string'
        && typeof customerId !== 'number'
        && typeof customerId !== 'bigint'
    ) {
        throw new SessionError(
            'Invalid customer identifier.',
            {
                code: 'INVALID_CUSTOMER_ID',
                status: 400,
            },
        );
    }

    const normalized = String(
        customerId,
    ).trim();

    if (
        !/^[A-Za-z0-9_-]{1,128}$/.test(
            normalized,
        )
        || normalized === '0'
    ) {
        throw new SessionError(
            'Invalid customer identifier.',
            {
                code: 'INVALID_CUSTOMER_ID',
                status: 400,
            },
        );
    }

    return normalized;
}

// ==================================================
// AUTHENTICATED SESSION IDENTIFICATION
// ==================================================

export function getSessionCustomerId(req) {
    if (!hasSession(req)) {
        return null;
    }

    const customerId =
        req.session[SESSION_KEYS.CUSTOMER_ID];

    if (
        customerId === undefined
        || customerId === null
    ) {
        return null;
    }

    try {
        return normalizeCustomerId(
            customerId,
        );
    } catch {
        return null;
    }
}

export function isAuthenticatedSession(req) {
    return Boolean(
        authConfig.enabled
        && getSessionCustomerId(req)
        && req.session[
            SESSION_KEYS.AUTHENTICATED_AT
        ],
    );
}

// ==================================================
// SESSION IDENTIFIER
// ==================================================

export function getSessionId(req) {
    if (
        typeof req?.sessionID !== 'string'
        || !req.sessionID
    ) {
        return null;
    }

    return req.sessionID;
}

// ==================================================
// SESSION REGENERATION
// ==================================================

export async function regenerateSession(req) {
    const currentSession =
        requireSession(req);

    await new Promise(
        (resolve, reject) => {
            currentSession.regenerate(
                (error) => {
                    if (error) {
                        reject(
                            new SessionError(
                                'The session could not be regenerated.',
                                {
                                    code: 'SESSION_REGENERATION_FAILED',
                                    cause: error,
                                },
                            ),
                        );

                        return;
                    }

                    resolve();
                },
            );
        },
    );

    return requireSession(req);
}

// ==================================================
// SESSION PERSISTENCE
// ==================================================

export async function saveSession(req) {
    const currentSession =
        requireSession(req);

    await new Promise(
        (resolve, reject) => {
            currentSession.save(
                (error) => {
                    if (error) {
                        reject(
                            new SessionError(
                                'The session could not be saved.',
                                {
                                    code: 'SESSION_SAVE_FAILED',
                                    cause: error,
                                    status: 503,
                                },
                            ),
                        );

                        return;
                    }

                    resolve();
                },
            );
        },
    );

    return currentSession;
}

// ==================================================
// SESSION RELOADING
// ==================================================

export async function reloadSession(req) {
    const currentSession =
        requireSession(req);

    await new Promise(
        (resolve, reject) => {
            currentSession.reload(
                (error) => {
                    if (error) {
                        reject(
                            new SessionError(
                                'The session could not be reloaded.',
                                {
                                    code: 'SESSION_RELOAD_FAILED',
                                    cause: error,
                                    status: 503,
                                },
                            ),
                        );

                        return;
                    }

                    resolve();
                },
            );
        },
    );

    return requireSession(req);
}

// ==================================================
// SESSION EXPIRATION
// ==================================================

export function setSessionExpiration(
    req,
    {
        rememberMe = false,
    } = {},
) {
    const currentSession =
        requireSession(req);

    if (typeof rememberMe !== 'boolean') {
        throw new SessionError(
            'Remember-me must be a boolean.',
            {
                code: 'INVALID_SESSION_DURATION',
                status: 400,
            },
        );
    }

    const maxAge = rememberMe
        ? sessionConfig.rememberMeMaxAgeMs
        : sessionConfig.maxAgeMs;

    currentSession.cookie.maxAge = maxAge;

    currentSession[
        SESSION_KEYS.REMEMBER_ME
    ] = rememberMe;

    return maxAge;
}

// ==================================================
// CREATE AUTHENTICATED CUSTOMER SESSION
// ==================================================

export async function createCustomerSession(
    req,
    {
        customerId,
        rememberMe = false,
        authVersion = 1,
    } = {},
) {
    if (!authConfig.enabled) {
        throw new SessionError(
            'Customer authentication is currently unavailable.',
            {
                code: 'AUTH_DISABLED',
                status: 503,
            },
        );
    }

    const normalizedCustomerId =
        normalizeCustomerId(
            customerId,
        );

    if (typeof rememberMe !== 'boolean') {
        throw new SessionError(
            'Remember-me must be a boolean.',
            {
                code: 'INVALID_SESSION_DURATION',
                status: 400,
            },
        );
    }

    if (
        !Number.isSafeInteger(authVersion)
        || authVersion < 1
    ) {
        throw new SessionError(
            'Invalid authentication version.',
            {
                code: 'INVALID_AUTH_VERSION',
                status: 400,
            },
        );
    }

    // Regenerate the session identifier after
    // successful credential verification.
    //
    // This prevents session fixation.

    const currentSession =
        await regenerateSession(req);

    const timestamp =
        new Date().toISOString();

    currentSession[
        SESSION_KEYS.CUSTOMER_ID
    ] = normalizedCustomerId;

    currentSession[
        SESSION_KEYS.AUTHENTICATED_AT
    ] = timestamp;

    currentSession[
        SESSION_KEYS.LAST_ACTIVITY_AT
    ] = timestamp;

    currentSession[
        SESSION_KEYS.AUTH_VERSION
    ] = authVersion;

    setSessionExpiration(
        req,
        {
            rememberMe,
        },
    );

    await saveSession(req);

    return getSessionMetadata(req);
}

// ==================================================
// SESSION ACTIVITY
// ==================================================

export function updateSessionActivity(
    req,
    {
        minimumIntervalMs = 60000,
    } = {},
) {
    if (!isAuthenticatedSession(req)) {
        return false;
    }

    const currentSession =
        requireSession(req);

    const previousActivity = Date.parse(
        currentSession[
            SESSION_KEYS.LAST_ACTIVITY_AT
        ] ?? '',
    );

    const now = Date.now();

    if (
        Number.isFinite(previousActivity)
        && now - previousActivity
        < minimumIntervalMs
    ) {
        return false;
    }

    currentSession[
        SESSION_KEYS.LAST_ACTIVITY_AT
    ] = new Date(now).toISOString();

    return true;
}

// ==================================================
// SESSION METADATA
// ==================================================

export function getSessionMetadata(req) {
    if (!hasSession(req)) {
        return {
            authenticated: false,
            customerId: null,
            authenticatedAt: null,
            lastActivityAt: null,
            expiresAt: null,
            rememberMe: false,
        };
    }

    const currentSession = req.session;

    const authenticated =
        isAuthenticatedSession(req);

    const expiration =
        currentSession.cookie?.expires;

    let expiresAt = null;

    if (expiration) {
        const expirationDate =
            new Date(expiration);

        if (
            Number.isFinite(
                expirationDate.getTime(),
            )
        ) {
            expiresAt =
                expirationDate.toISOString();
        }
    }

    return {
        authenticated,

        customerId: authenticated
            ? getSessionCustomerId(req)
            : null,

        authenticatedAt: authenticated
            ? currentSession[
                SESSION_KEYS.AUTHENTICATED_AT
            ] ?? null
            : null,

        lastActivityAt: authenticated
            ? currentSession[
                SESSION_KEYS.LAST_ACTIVITY_AT
            ] ?? null
            : null,

        expiresAt,

        rememberMe: authenticated
            && currentSession[
                SESSION_KEYS.REMEMBER_ME
            ] === true,
    };
}

// ==================================================
// SESSION COOKIE CLEARING
// ==================================================

export function clearSessionCookie(res) {
    if (
        !res
        || typeof res.clearCookie !== 'function'
    ) {
        throw new SessionError(
            'A valid HTTP response is required.',
            {
                code: 'INVALID_SESSION_RESPONSE',
            },
        );
    }

    res.clearCookie(
        sessionConfig.cookieName,
        getSessionCookieClearOptions(),
    );
}

// ==================================================
// DESTROY CURRENT SESSION
// ==================================================

export async function destroySession(
    req,
    res,
) {
    try {
        if (!hasSession(req)) {
            return;
        }

        const currentSession =
            req.session;

        await new Promise(
            (resolve, reject) => {
                currentSession.destroy(
                    (error) => {
                        if (error) {
                            reject(
                                new SessionError(
                                    'The session could not be destroyed.',
                                    {
                                        code: 'SESSION_DESTROY_FAILED',
                                        cause: error,
                                        status: 503,
                                    },
                                ),
                            );

                            return;
                        }

                        resolve();
                    },
                );
            },
        );
    } finally {
        if (res) {
            clearSessionCookie(res);
        }
    }
}

// ==================================================
// INTERNAL SESSION IDENTIFIER VALIDATION
// ==================================================

function validateSessionId(sessionId) {
    if (
        typeof sessionId !== 'string'
        || !/^[A-Za-z0-9_-]{1,128}$/.test(
            sessionId,
        )
    ) {
        throw new SessionError(
            'Invalid session identifier.',
            {
                code: 'INVALID_SESSION_ID',
                status: 400,
            },
        );
    }

    return sessionId;
}

// ==================================================
// RETRIEVE STORED SESSION
// INTERNAL USE ONLY
// ==================================================

export async function getStoredSession(
    sessionId,
) {
    const normalizedSessionId =
        validateSessionId(sessionId);

    const store = getSessionStore();

    return new Promise(
        (resolve, reject) => {
            store.get(
                normalizedSessionId,
                (error, data) => {
                    if (error) {
                        reject(
                            new SessionError(
                                'The stored session could not be retrieved.',
                                {
                                    code: 'SESSION_LOOKUP_FAILED',
                                    cause: error,
                                    status: 503,
                                },
                            ),
                        );

                        return;
                    }

                    resolve(data ?? null);
                },
            );
        },
    );
}

// ==================================================
// REVOKE STORED SESSION
// INTERNAL USE ONLY
// ==================================================

export async function revokeStoredSession(
    sessionId,
) {
    const normalizedSessionId =
        validateSessionId(sessionId);

    const store = getSessionStore();

    await new Promise(
        (resolve, reject) => {
            store.destroy(
                normalizedSessionId,
                (error) => {
                    if (error) {
                        reject(
                            new SessionError(
                                'The stored session could not be revoked.',
                                {
                                    code: 'SESSION_REVOCATION_FAILED',
                                    cause: error,
                                    status: 503,
                                },
                            ),
                        );

                        return;
                    }

                    resolve();
                },
            );
        },
    );
}

// ==================================================
// SESSION STORE HEALTH
// ==================================================

export async function getSessionStoreHealth() {
    const checkedAt =
        new Date().toISOString();

    if (
        !sessionStore
        || isShuttingDown
    ) {
        return {
            status: 'unavailable',
            initialized: false,
            checkedAt,
        };
    }

    const startedAt =
        performance.now();

    try {
        await sessionStore.onReady();

        const pool = getDatabasePool();

        await pool.query(
            'SELECT 1 FROM ?? LIMIT 1',
            [sessionConfig.tableName],
        );

        return {
            status: 'healthy',

            initialized: true,

            latencyMs: Math.round(
                performance.now() - startedAt,
            ),

            checkedAt,
        };
    } catch {
        return {
            status: 'unhealthy',

            initialized: true,

            latencyMs: Math.round(
                performance.now() - startedAt,
            ),

            checkedAt,
        };
    }
}

// ==================================================
// SESSION CONFIGURATION SUMMARY
// ==================================================

export function getSessionConfiguration() {
    return {
        initialized: Boolean(
            sessionMiddleware,
        ),

        storeInitialized: Boolean(
            sessionStore,
        ),

        storeType: 'mysql',

        authenticationEnabled:
            authConfig.enabled,

        cookieName:
            sessionConfig.cookieName,

        secretConfigured: Boolean(
            sessionConfig.secret,
        ),

        httpOnly:
            sessionConfig.httpOnly,

        secure:
            sessionConfig.secure,

        sameSite:
            sessionConfig.sameSite,

        maxAgeMs:
            sessionConfig.maxAgeMs,

        rememberMeMaxAgeMs:
            sessionConfig.rememberMeMaxAgeMs,

        rolling:
            sessionConfig.rolling,

        cleanupIntervalMs:
            sessionConfig.cleanupIntervalMs,

        automaticTableCreation: false,

        saveUninitialized: false,

        resave: false,

        shuttingDown:
            isShuttingDown,
    };
}

// ==================================================
// GRACEFUL SESSION STORE SHUTDOWN
// ==================================================

export async function closeSessionStore() {
    if (shutdownPromise) {
        return shutdownPromise;
    }

    isShuttingDown = true;

    shutdownPromise = (async () => {
        if (initializationPromise) {
            try {
                await initializationPromise;
            } catch {
                // Failed initialization has
                // already been handled.
            }
        }

        const activeStore = sessionStore;

        sessionStore = null;
        sessionMiddleware = null;
        initializationPromise = null;

        if (!activeStore) {
            return;
        }

        try {
            await activeStore.close();

            logSessionEvent(
                'info',
                'Session store closed successfully.',
            );
        } catch (error) {
            throw new SessionError(
                'The session store could not be closed.',
                {
                    code: 'SESSION_STORE_SHUTDOWN_FAILED',
                    cause: error,
                },
            );
        }
    })();

    return shutdownPromise;
}

// ==================================================
// CENTRAL SESSION MANAGER
// ==================================================

export const sessionManager = Object.freeze({
    initializeStore:
        initializeSessionStore,

    initializeMiddleware:
        initializeSessionMiddleware,

    middleware:
        handleSession,

    getStore:
        getSessionStore,

    hasSession,

    requireSession,

    getSessionId,

    getCustomerId:
        getSessionCustomerId,

    isAuthenticated:
        isAuthenticatedSession,

    regenerate:
        regenerateSession,

    save:
        saveSession,

    reload:
        reloadSession,

    createCustomerSession,

    setExpiration:
        setSessionExpiration,

    updateActivity:
        updateSessionActivity,

    getMetadata:
        getSessionMetadata,

    clearCookie:
        clearSessionCookie,

    destroy:
        destroySession,

    getStoredSession,

    revokeStoredSession,

    getHealth:
        getSessionStoreHealth,

    getConfiguration:
        getSessionConfiguration,

    close:
        closeSessionStore,
});

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default handleSession;
