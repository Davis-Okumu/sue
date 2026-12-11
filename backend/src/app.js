import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';

import {
    appConfig,
    apiConfig,
    securityConfig,
    maintenanceConfig,
    loggingConfig,
    IS_PRODUCTION,
} from './config/env.js';

import {
    corsMiddleware,
} from './config/cors.js';

import {
    handleSession,
} from './config/session.js';

import {
    requestIdMiddleware,
    getRequestLogContext,
} from './middleware/request-id.js';

import {
    generalRateLimiter,
} from './middleware/rate-limit.js';

import {
    csrfProtection,
    getCsrfTokenController,
} from './middleware/csrf-protection.js';

import {
    notFound,
    methodNotAllowed,
} from './middleware/not-found.js';

import {
    errorHandler,
} from './middleware/error-handler.js';

import {
    healthRouter,
} from './routes/health.routes.js';

import {
    createApiRouter,
    apiRouter,
    getRouterModuleStatistics,
} from './routes/index.js';

import {
    ApiError,
} from './utils/api-error.js';

import {
    sendOk,
} from './utils/api-response.js';

// ==================================================
// APPLICATION CONSTANTS
// ==================================================

export const APPLICATION_NAME =
    appConfig.name;

export const APPLICATION_VERSION =
    appConfig.version;

export const API_PREFIX =
    apiConfig.prefix;

export const APPLICATION_PATHS = Object.freeze({
    ROOT: '/',

    API: API_PREFIX,

    HEALTH:
        `${API_PREFIX}/health`,

    LIVENESS:
        `${API_PREFIX}/health/live`,

    READINESS:
        `${API_PREFIX}/health/ready`,

    CSRF:
        `${API_PREFIX}/auth/csrf`,
});

// ==================================================
// APPLICATION CONFIGURATION ERROR
// ==================================================

export class ApplicationConfigurationError extends Error {
    constructor(message) {
        super(message);

        this.name =
            'ApplicationConfigurationError';

        this.code =
            'INVALID_APPLICATION_CONFIGURATION';
    }
}

// ==================================================
// VALIDATE APPLICATION OPTIONS
// ==================================================

function validateApplicationOptions({
    modules,

    enableRequestLogging,

    enableSessions,

    enableRateLimiting,

    enableCsrfProtection,

    enableMaintenanceMode,
}) {
    if (
        modules !== undefined
        && (
            !modules
            || typeof modules !== 'object'
            || Array.isArray(modules)
        )
    ) {
        throw new ApplicationConfigurationError(
            'Application modules must be supplied as an object.',
        );
    }

    const booleanOptions = {
        enableRequestLogging,

        enableSessions,

        enableRateLimiting,

        enableCsrfProtection,

        enableMaintenanceMode,
    };

    for (
        const [name, value]
        of Object.entries(booleanOptions)
    ) {
        if (typeof value !== 'boolean') {
            throw new ApplicationConfigurationError(
                `${name} must be a boolean.`,
            );
        }
    }

    if (
        enableCsrfProtection
        && !enableSessions
    ) {
        throw new ApplicationConfigurationError(
            'CSRF protection requires session middleware.',
        );
    }

    if (
        IS_PRODUCTION
        && (
            !enableSessions
            || !enableRateLimiting
            || !enableCsrfProtection
            || !enableMaintenanceMode
        )
    ) {
        throw new ApplicationConfigurationError(
            'Required production protections cannot be disabled.',
        );
    }
}

// ==================================================
// APPLICATION SETTINGS
// ==================================================

export function configureApplicationSettings(app) {
    app.disable('x-powered-by');

    app.disable('etag');

    app.set(
        'trust proxy',
        securityConfig.trustProxy,
    );

    app.set(
        'query parser',
        'simple',
    );

    app.set(
        'case sensitive routing',
        true,
    );

    app.set(
        'strict routing',
        false,
    );

    app.set(
        'json escape',
        true,
    );

    app.set(
        'json spaces',
        0,
    );

    return app;
}

// ==================================================
// HELMET SECURITY OPTIONS
// ==================================================

export function getHelmetOptions() {
    return {
        contentSecurityPolicy: {
            directives: {
                defaultSrc: [
                    "'none'",
                ],

                baseUri: [
                    "'none'",
                ],

                frameAncestors: [
                    "'none'",
                ],

                formAction: [
                    "'none'",
                ],
            },
        },

        crossOriginEmbedderPolicy:
            false,

        crossOriginOpenerPolicy: {
            policy:
                'same-origin',
        },

        crossOriginResourcePolicy: {
            policy:
                'same-site',
        },

        originAgentCluster:
            true,

        referrerPolicy: {
            policy:
                'no-referrer',
        },

        strictTransportSecurity:
            IS_PRODUCTION
                ? {
                    maxAge:
                        31536000,

                    includeSubDomains:
                        false,

                    preload:
                        false,
                }
                : false,

        xContentTypeOptions:
            true,

        xDnsPrefetchControl: {
            allow:
                false,
        },

        xDownloadOptions:
            true,

        xFrameOptions: {
            action:
                'deny',
        },

        xPermittedCrossDomainPolicies: {
            permittedPolicies:
                'none',
        },

        xPoweredBy:
            true,

        xXssProtection:
            true,
    };
}

// ==================================================
// DEFAULT RESPONSE HEADERS
// ==================================================

export function defaultResponseHeaders(
    _req,
    res,
    next,
) {
    res.setHeader(
        'Cache-Control',
        'no-store',
    );

    res.setHeader(
        'X-Content-Type-Options',
        'nosniff',
    );

    res.setHeader(
        'Permissions-Policy',
        'camera=(), microphone=(), geolocation=()',
    );

    res.vary('Origin');

    return next();
}

// ==================================================
// REQUEST LOGGING
// ==================================================

export function requestLoggingMiddleware(
    req,
    res,
    next,
) {
    const startedAt =
        performance.now();

    const requestContext =
        getRequestLogContext();

    let logged = false;

    function writeRequestLog(event) {
        if (logged) {
            return;
        }

        logged = true;

        const durationMs =
            Math.max(
                0,
                Math.round(
                    performance.now()
                    - startedAt,
                ),
            );

        const completed =
            res.writableFinished;

        const statusCode =
            completed
                ? res.statusCode
                : null;

        const level =
            !completed
                ? 'warn'
                : statusCode >= 500
                    ? 'error'
                    : statusCode >= 400
                        ? 'warn'
                        : 'info';

        const routePath =
            typeof req.route?.path === 'string'
                ? req.route.path
                : null;

        const logEntry = {
            timestamp:
                new Date().toISOString(),

            level,

            event:
                'http_request',

            requestId:
                req.requestId
                ?? requestContext?.requestId
                ?? null,

            method:
                req.method,

            route:
                routePath,

            statusCode,

            durationMs,

            completed,

            terminationEvent:
                event,
        };

        const output =
            JSON.stringify(logEntry);

        if (level === 'error') {
            console.error(output);
        } else if (level === 'warn') {
            console.warn(output);
        } else {
            console.info(output);
        }
    }

    res.once('finish', () => {
        writeRequestLog('finish');
    });

    res.once('close', () => {
        writeRequestLog('close');
    });

    return next();
}

// ==================================================
// REQUEST TIMEOUT MIDDLEWARE
// ==================================================

export function createRequestTimeoutMiddleware(
    timeoutMs = apiConfig.requestTimeoutMs,
) {
    if (
        !Number.isSafeInteger(timeoutMs)
        || timeoutMs < 1
        || timeoutMs > 2147483647
    ) {
        throw new ApplicationConfigurationError(
            'Invalid application request timeout.',
        );
    }

    return function requestTimeoutMiddleware(
        req,
        res,
        next,
    ) {
        const controller =
            new AbortController();

        req.requestSignal =
            controller.signal;

        req.requestDeadlineAt =
            Date.now() + timeoutMs;

        const timer = setTimeout(() => {
            controller.abort(
                new Error(
                    'Request processing deadline exceeded.',
                ),
            );
        }, timeoutMs);

        timer.unref();

        function cleanup() {
            clearTimeout(timer);

            res.removeListener(
                'finish',
                cleanup,
            );

            res.removeListener(
                'close',
                handleClose,
            );
        }

        function handleClose() {
            if (!res.writableFinished) {
                controller.abort(
                    new Error(
                        'Client connection closed.',
                    ),
                );
            }

            cleanup();
        }

        res.once(
            'finish',
            cleanup,
        );

        res.once(
            'close',
            handleClose,
        );

        return next();
    };
}

// ==================================================
// CHECK REQUEST DEADLINE
// ==================================================

export function assertRequestActive(req) {
    if (
        req.requestSignal?.aborted
        || (
            Number.isFinite(
                req.requestDeadlineAt,
            )
            && Date.now()
            >= req.requestDeadlineAt
        )
    ) {
        throw ApiError.requestTimeout(
            'The request processing deadline has expired.',
        );
    }

    return true;
}

// ==================================================
// MAINTENANCE MIDDLEWARE
// ==================================================

export function maintenanceMiddleware(
    _req,
    _res,
    next,
) {
    if (!maintenanceConfig.enabled) {
        return next();
    }

    return next(
        ApiError.maintenance(
            maintenanceConfig.message
            || 'The service is temporarily unavailable for maintenance.',

            300,
        ),
    );
}

// ==================================================
// REQUEST CONTENT TYPE VALIDATION
// ==================================================

export function requireSupportedContentType(
    req,
    _res,
    next,
) {
    const method =
        req.method.toUpperCase();

    const bodyMethods =
        new Set([
            'POST',
            'PUT',
            'PATCH',
            'DELETE',
        ]);

    if (!bodyMethods.has(method)) {
        return next();
    }

    const contentLength =
        req.get('content-length');

    const transferEncoding =
        req.get('transfer-encoding');

    const hasBody =
        Boolean(transferEncoding)
        || (
            contentLength !== undefined
            && Number(contentLength) > 0
        );

    if (!hasBody) {
        return next();
    }

    const supported =
        req.is([
            'application/json',
            'application/*+json',
            'application/x-www-form-urlencoded',
        ]);

    if (!supported) {
        return next(
            ApiError.unsupportedMediaType(
                'The request content type is not supported.',
            ),
        );
    }

    return next();
}

// ==================================================
// REQUEST BODY PARSERS
// ==================================================

export function configureBodyParsers(app) {
    app.use(
        express.json({
            limit:
                apiConfig.bodyLimit,

            strict:
                true,

            inflate:
                false,

            type: [
                'application/json',
                'application/*+json',
            ],
        }),
    );

    app.use(
        express.urlencoded({
            extended:
                false,

            limit:
                apiConfig.bodyLimit,

            parameterLimit:
                100,

            inflate:
                false,
        }),
    );

    return app;
}

// ==================================================
// APPLICATION ROOT CONTROLLER
// ==================================================

export function getApplicationRootController(
    _req,
    res,
) {
    return sendOk(
        res,
        {
            name:
                APPLICATION_NAME,

            version:
                APPLICATION_VERSION,

            api:
                API_PREFIX,

            health:
                APPLICATION_PATHS.HEALTH,

            status:
                'available',
        },
    );
}

// ==================================================
// REGISTER ROOT ROUTES
// ==================================================

export function registerRootRoutes(app) {
    app.route(APPLICATION_PATHS.ROOT)
        .get(
            getApplicationRootController,
        )
        .all(
            methodNotAllowed([
                'GET',
            ]),
        );

    return app;
}

// ==================================================
// REGISTER HEALTH ROUTES
// ==================================================

export function registerHealthRoutes(app) {
    app.use(
        APPLICATION_PATHS.HEALTH,

        healthRouter,
    );

    return app;
}

// ==================================================
// REGISTER CSRF BOOTSTRAP ROUTE
// ==================================================

export function registerCsrfRoutes(app) {
    app.route(APPLICATION_PATHS.CSRF)
        .get(
            getCsrfTokenController,
        )
        .all(
            methodNotAllowed([
                'GET',
            ]),
        );

    return app;
}

// ==================================================
// REGISTER BUSINESS API ROUTES
// ==================================================

export function registerApiRoutes(
    app,
    {
        modules,
    } = {},
) {
    // Use the central registry when no custom
    // module registration object is supplied.

    const router =
        modules === undefined
            ? apiRouter
            : createApiRouter({
                modules,

                includeHealthRoutes:
                    false,
            });

    app.use(
        API_PREFIX,

        router,
    );

    app.locals.apiRouter =
        router;

    return router;
}

// ==================================================
// CREATE EXPRESS APPLICATION
// ==================================================

export function createApp({
    modules = undefined,

    enableRequestLogging =
    loggingConfig.requestsEnabled,

    enableSessions =
    true,

    enableRateLimiting =
    true,

    enableCsrfProtection =
    securityConfig.csrfEnabled,

    enableMaintenanceMode =
    true,
} = {}) {
    validateApplicationOptions({
        modules,

        enableRequestLogging,

        enableSessions,

        enableRateLimiting,

        enableCsrfProtection,

        enableMaintenanceMode,
    });

    const app =
        express();

    // --------------------------------------------------
    // 1. EXPRESS APPLICATION SETTINGS
    // --------------------------------------------------

    configureApplicationSettings(
        app,
    );

    // --------------------------------------------------
    // 2. REQUEST IDENTIFICATION
    // --------------------------------------------------

    app.use(
        requestIdMiddleware,
    );

    // --------------------------------------------------
    // 3. DEFAULT RESPONSE HEADERS
    // --------------------------------------------------

    app.use(
        defaultResponseHeaders,
    );

    // --------------------------------------------------
    // 4. STRUCTURED REQUEST LOGGING
    // --------------------------------------------------

    if (enableRequestLogging) {
        app.use(
            requestLoggingMiddleware,
        );
    }

    // --------------------------------------------------
    // 5. SECURITY HEADERS
    // --------------------------------------------------

    if (securityConfig.helmetEnabled) {
        app.use(
            helmet(
                getHelmetOptions(),
            ),
        );
    }

    // --------------------------------------------------
    // 6. CROSS-ORIGIN RESOURCE SHARING
    // --------------------------------------------------

    app.use(
        corsMiddleware,
    );

    // --------------------------------------------------
    // 7. HEALTH AND INFRASTRUCTURE ROUTES
    // --------------------------------------------------

    // Health checks must not depend on customer
    // sessions or general application rate limits.

    registerHealthRoutes(
        app,
    );

    // Prevent unknown health endpoints from
    // falling through into session middleware.

    app.use(
        APPLICATION_PATHS.HEALTH,

        notFound,
    );

    // --------------------------------------------------
    // 8. APPLICATION ROOT
    // --------------------------------------------------

    registerRootRoutes(
        app,
    );

    // --------------------------------------------------
    // 9. BUSINESS API RATE LIMITING
    // --------------------------------------------------

    if (enableRateLimiting) {
        app.use(
            API_PREFIX,

            generalRateLimiter,
        );
    }

    // --------------------------------------------------
    // 10. MAINTENANCE MODE
    // --------------------------------------------------

    if (enableMaintenanceMode) {
        app.use(
            API_PREFIX,

            maintenanceMiddleware,
        );
    }

    // --------------------------------------------------
    // 11. REQUEST PROCESSING DEADLINE
    // --------------------------------------------------

    app.use(
        API_PREFIX,

        createRequestTimeoutMiddleware(),
    );

    // --------------------------------------------------
    // 12. CONTENT TYPE VALIDATION
    // --------------------------------------------------

    app.use(
        API_PREFIX,

        requireSupportedContentType,
    );

    // --------------------------------------------------
    // 13. REQUEST BODY PARSING
    // --------------------------------------------------

    configureBodyParsers(
        app,
    );

    // --------------------------------------------------
    // 14. COOKIE PARSING
    // --------------------------------------------------

    app.use(
        API_PREFIX,

        cookieParser(),
    );

    // --------------------------------------------------
    // 15. PERSISTENT CUSTOMER SESSIONS
    // --------------------------------------------------

    if (enableSessions) {
        app.use(
            API_PREFIX,

            handleSession,
        );

        // The CSRF token endpoint must remain
        // accessible to unauthenticated guests.

        registerCsrfRoutes(
            app,
        );
    }

    // --------------------------------------------------
    // 16. CSRF PROTECTION
    // --------------------------------------------------

    if (enableCsrfProtection) {
        app.use(
            API_PREFIX,

            csrfProtection,
        );
    }

    // --------------------------------------------------
    // 17. REQUEST DEADLINE VALIDATION
    // --------------------------------------------------

    app.use(
        API_PREFIX,

        (req, _res, next) => {
            try {
                assertRequestActive(req);

                return next();
            } catch (error) {
                return next(error);
            }
        },
    );

    // --------------------------------------------------
    // 18. CENTRAL BUSINESS API ROUTER
    // --------------------------------------------------

    const router =
        registerApiRoutes(
            app,
            {
                modules,
            },
        );

    // --------------------------------------------------
    // 19. UNKNOWN ROUTES
    // --------------------------------------------------

    app.use(
        notFound,
    );

    // --------------------------------------------------
    // 20. CENTRALIZED ERROR HANDLING
    // --------------------------------------------------

    app.use(
        errorHandler,
    );

    // --------------------------------------------------
    // 21. INTERNAL APPLICATION INFORMATION
    // --------------------------------------------------

    app.locals.application =
        Object.freeze({
            name:
                APPLICATION_NAME,

            version:
                APPLICATION_VERSION,

            apiPrefix:
                API_PREFIX,

            environment:
                appConfig.environment,

            createdAt:
                new Date().toISOString(),

            modules:
                Object.freeze(
                    getRouterModuleStatistics(
                        router,
                    ),
                ),
        });

    app.locals.middlewareConfiguration =
        Object.freeze({
            requestIdentification:
                true,

            defaultResponseHeaders:
                true,

            requestLogging:
                enableRequestLogging,

            helmet:
                securityConfig.helmetEnabled,

            cors:
                true,

            healthRoutes:
                true,

            rateLimiting:
                enableRateLimiting,

            maintenanceMode:
                enableMaintenanceMode,

            requestDeadline:
                true,

            contentTypeValidation:
                true,

            bodyParsing:
                true,

            cookieParsing:
                true,

            sessions:
                enableSessions,

            csrfProtection:
                enableCsrfProtection,

            centralizedErrorHandling:
                true,
        });

    return app;
}

// ==================================================
// APPLICATION INFORMATION
// ==================================================

export function getApplicationInformation(
    application = app,
) {
    if (!application?.locals?.application) {
        throw new ApplicationConfigurationError(
            'A configured SUE application is required.',
        );
    }

    return {
        ...application.locals.application,

        modules: {
            ...application.locals.application.modules,
        },
    };
}

// ==================================================
// APPLICATION CONFIGURATION SUMMARY
// ==================================================

export function getApplicationConfiguration(
    application = app,
) {
    const information =
        getApplicationInformation(
            application,
        );

    return {
        application:
            information,

        settings: {
            trustProxy:
                application.get(
                    'trust proxy',
                ),

            queryParser:
                application.get(
                    'query parser',
                ),

            poweredBy:
                application.enabled(
                    'x-powered-by',
                ),

            etag:
                application.get('etag'),

            caseSensitiveRouting:
                application.enabled(
                    'case sensitive routing',
                ),

            strictRouting:
                application.enabled(
                    'strict routing',
                ),
        },

        api: {
            prefix:
                API_PREFIX,

            bodyLimit:
                apiConfig.bodyLimit,

            requestTimeoutMs:
                apiConfig.requestTimeoutMs,
        },

        middleware: {
            ...application.locals.middlewareConfiguration,
        },

        maintenance: {
            enabled:
                maintenanceConfig.enabled,
        },

        paths: {
            ...APPLICATION_PATHS,
        },
    };
}

// ==================================================
// DEFAULT EXPRESS APPLICATION
// ==================================================

export const app =
    createApp();

// ==================================================
// APPLICATION MANAGER
// ==================================================

export const applicationManager = Object.freeze({
    app,

    createApp,

    getInformation:
        getApplicationInformation,

    getConfiguration:
        getApplicationConfiguration,

    getHelmetOptions,

    assertRequestActive,

    paths:
        APPLICATION_PATHS,
});

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default app;
