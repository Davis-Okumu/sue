import { Router } from 'express';

import {
    contentConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    CONTENT_CONTROLLER_OPERATIONS,

    assertContentControllerCompatibility,

    contentResponseHeaders,

    getContentPageController,

    getContentSectionController,

    getContentSeoController,

    getHomepageController,

    getNavigationController,

    getFooterController,
} from './content.controller.js';

import {
    CONTENT_VALIDATION_OPERATIONS,

    requireValidatedContentRequest,

    validateContentPage,

    validateContentSection,

    validateContentSeo,

    validateHomepageContent,

    validateNavigationContent,

    validateFooterContent,
} from './content.validation.js';

/* =========================================================
   SUE — CONTENT AND HOMEPAGE ROUTES

   Mount paths:
   /api/v1/content
   /api/v1/home

   Responsibilities:
   - Public Content endpoint registration
   - Homepage endpoint registration
   - Feature enforcement
   - Actual validation middleware integration
   - Trusted validation contract enforcement
   - HTTP method restrictions
   - Content response headers

   No public mutation, preview, cache management
   or diagnostic endpoints.
========================================================= */

/* =========================================================
   1. MODULE MOUNT PATHS
========================================================= */

export const CONTENT_MOUNT_PATHS =
    Object.freeze({
        CONTENT: '/content',

        HOMEPAGE: '/home',
    });

/* =========================================================
   2. RELATIVE ROUTE PATHS
========================================================= */

export const CONTENT_ROUTE_PATHS =
    Object.freeze({
        PAGE: '/pages/:page',

        SECTION: '/pages/:page/sections/:section',

        SEO: '/pages/:page/seo',

        NAVIGATION: '/navigation',

        FOOTER: '/footer',

        HOMEPAGE: '/',
    });

/* =========================================================
   3. ROUTE OPERATIONS
========================================================= */

export const CONTENT_ROUTE_OPERATIONS =
    CONTENT_CONTROLLER_OPERATIONS;

const OPERATIONS =
    CONTENT_ROUTE_OPERATIONS;

const VALIDATION_OPERATIONS =
    CONTENT_VALIDATION_OPERATIONS;

/* =========================================================
   4. ROUTE ERROR CODES
========================================================= */

export const CONTENT_ROUTE_ERROR_CODES =
    Object.freeze({
        CONTENT_DISABLED:
            'CONTENT_DISABLED',

        HOMEPAGE_DISABLED:
            'HOMEPAGE_CONTENT_DISABLED',

        NAVIGATION_DISABLED:
            'NAVIGATION_CONTENT_DISABLED',

        FOOTER_DISABLED:
            'FOOTER_CONTENT_DISABLED',

        VALIDATION_UNAVAILABLE:
            'CONTENT_VALIDATION_UNAVAILABLE',

        INVALID_VALIDATION_CONFIGURATION:
            'INVALID_CONTENT_VALIDATION_CONFIGURATION',

        VALIDATED_REQUEST_REQUIRED:
            'VALIDATED_CONTENT_REQUEST_REQUIRED',

        METHOD_NOT_ALLOWED:
            'METHOD_NOT_ALLOWED',
    });

/* =========================================================
   5. ERROR CREATION
========================================================= */

function createRouteError(
    statusCode,

    message,

    code,
) {
    return new ApiError(
        statusCode,

        message,

        {
            code,

            isOperational:
                statusCode < 500
                || statusCode === 503,

            expose:
                statusCode < 500
                || statusCode === 503,
        },
    );
}

/* =========================================================
   6. GLOBAL CONTENT FEATURE GUARD
========================================================= */

export function requireContentEnabled(
    _req,

    _res,

    next,
) {
    if (contentConfig.enabled !== true) {
        return next(
            createRouteError(
                503,

                'Dynamic website content is unavailable.',

                CONTENT_ROUTE_ERROR_CODES.CONTENT_DISABLED,
            ),
        );
    }

    return next();
}

/* =========================================================
   7. HOMEPAGE FEATURE GUARD
========================================================= */

export function requireHomepageEnabled(
    _req,

    _res,

    next,
) {
    if (contentConfig.homepageEnabled !== true) {
        return next(
            createRouteError(
                503,

                'Homepage content is unavailable.',

                CONTENT_ROUTE_ERROR_CODES.HOMEPAGE_DISABLED,
            ),
        );
    }

    return next();
}

/* =========================================================
   8. NAVIGATION FEATURE GUARD
========================================================= */

export function requireNavigationEnabled(
    _req,

    _res,

    next,
) {
    if (contentConfig.navigationEnabled !== true) {
        return next(
            createRouteError(
                503,

                'Dynamic navigation is unavailable.',

                CONTENT_ROUTE_ERROR_CODES.NAVIGATION_DISABLED,
            ),
        );
    }

    return next();
}

/* =========================================================
   9. FOOTER FEATURE GUARD
========================================================= */

export function requireFooterEnabled(
    _req,

    _res,

    next,
) {
    if (contentConfig.footerEnabled !== true) {
        return next(
            createRouteError(
                503,

                'Dynamic footer content is unavailable.',

                CONTENT_ROUTE_ERROR_CODES.FOOTER_DISABLED,
            ),
        );
    }

    return next();
}

/* =========================================================
   10. AUTHORITATIVE ROUTE DEFINITIONS

   Actual validation middleware is imported
   directly from content.validation.js.

   No externally supplied validation registry.
   No unavailable-validation placeholder router.
========================================================= */

export const CONTENT_ROUTE_DEFINITIONS =
    Object.freeze([
        Object.freeze({
            operation:
                OPERATIONS.SECTION,

            validationOperation:
                VALIDATION_OPERATIONS.SECTION,

            method: 'GET',

            mountPath:
                CONTENT_MOUNT_PATHS.CONTENT,

            path:
                CONTENT_ROUTE_PATHS.SECTION,

            featureGuard:
                null,

            validation:
                validateContentSection,

            controller:
                getContentSectionController,
        }),

        Object.freeze({
            operation:
                OPERATIONS.SEO,

            validationOperation:
                VALIDATION_OPERATIONS.SEO,

            method: 'GET',

            mountPath:
                CONTENT_MOUNT_PATHS.CONTENT,

            path:
                CONTENT_ROUTE_PATHS.SEO,

            featureGuard:
                null,

            validation:
                validateContentSeo,

            controller:
                getContentSeoController,
        }),

        Object.freeze({
            operation:
                OPERATIONS.PAGE,

            validationOperation:
                VALIDATION_OPERATIONS.PAGE,

            method: 'GET',

            mountPath:
                CONTENT_MOUNT_PATHS.CONTENT,

            path:
                CONTENT_ROUTE_PATHS.PAGE,

            featureGuard:
                null,

            validation:
                validateContentPage,

            controller:
                getContentPageController,
        }),

        Object.freeze({
            operation:
                OPERATIONS.NAVIGATION,

            validationOperation:
                VALIDATION_OPERATIONS.NAVIGATION,

            method: 'GET',

            mountPath:
                CONTENT_MOUNT_PATHS.CONTENT,

            path:
                CONTENT_ROUTE_PATHS.NAVIGATION,

            featureGuard:
                requireNavigationEnabled,

            validation:
                validateNavigationContent,

            controller:
                getNavigationController,
        }),

        Object.freeze({
            operation:
                OPERATIONS.FOOTER,

            validationOperation:
                VALIDATION_OPERATIONS.FOOTER,

            method: 'GET',

            mountPath:
                CONTENT_MOUNT_PATHS.CONTENT,

            path:
                CONTENT_ROUTE_PATHS.FOOTER,

            featureGuard:
                requireFooterEnabled,

            validation:
                validateFooterContent,

            controller:
                getFooterController,
        }),

        Object.freeze({
            operation:
                OPERATIONS.HOMEPAGE,

            validationOperation:
                VALIDATION_OPERATIONS.HOMEPAGE,

            method: 'GET',

            mountPath:
                CONTENT_MOUNT_PATHS.HOMEPAGE,

            path:
                CONTENT_ROUTE_PATHS.HOMEPAGE,

            featureGuard:
                requireHomepageEnabled,

            validation:
                validateHomepageContent,

            controller:
                getHomepageController,
        }),
    ]);

/* =========================================================
   11. TRUSTED VALIDATION CONTRACT MIDDLEWARE

   Verify that the preceding validation middleware
   created the actual trusted validation envelope.
========================================================= */

export function createContentValidationContractMiddleware(
    expectedOperation,
) {
    const supportedOperations =
        CONTENT_ROUTE_DEFINITIONS.map(
            (definition) =>
                definition.validationOperation,
        );

    if (
        !supportedOperations.includes(
            expectedOperation,
        )
    ) {
        throw createRouteError(
            500,

            'The content route validation operation is invalid.',

            CONTENT_ROUTE_ERROR_CODES.INVALID_VALIDATION_CONFIGURATION,
        );
    }

    return function contentValidationContract(
        req,

        _res,

        next,
    ) {
        try {
            requireValidatedContentRequest(
                req,

                expectedOperation,
            );

            return next();

        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   12. UNSUPPORTED HTTP METHODS

   GET:
       Public content retrieval.

   HEAD:
       Express automatically delegates to GET
       and suppresses the response body.

   OPTIONS:
       Handled by Express or global CORS middleware.

   All other methods are prohibited on the
   recognized public Content endpoints.
========================================================= */

export function rejectUnsupportedContentMethod(
    req,

    res,

    next,
) {
    const method =
        String(req.method || '')
            .toUpperCase();

    if (
        method === 'GET'

        || method === 'HEAD'

        || method === 'OPTIONS'
    ) {
        return next();
    }

    res.setHeader(
        'Allow',

        'GET, HEAD, OPTIONS',
    );

    return next(
        createRouteError(
            405,

            'This content endpoint is read-only.',

            CONTENT_ROUTE_ERROR_CODES.METHOD_NOT_ALLOWED,
        ),
    );
}

/* =========================================================
   13. ROUTE DEFINITION ASSERTION
========================================================= */

function assertRouteDefinitions() {
    const seenOperations =
        new Set();

    const seenValidationOperations =
        new Set();

    const seenPaths =
        new Set();

    for (const definition of CONTENT_ROUTE_DEFINITIONS) {
        if (
            typeof definition.operation !== 'string'

            || typeof definition.validationOperation !== 'string'

            || typeof definition.validation !== 'function'

            || typeof definition.controller !== 'function'

            || definition.method !== 'GET'
        ) {
            throw createRouteError(
                500,

                'The content route configuration is invalid.',

                CONTENT_ROUTE_ERROR_CODES.INVALID_VALIDATION_CONFIGURATION,
            );
        }

        if (
            definition.featureGuard !== null

            && typeof definition.featureGuard !== 'function'
        ) {
            throw createRouteError(
                500,

                'A content feature guard is invalid.',

                CONTENT_ROUTE_ERROR_CODES.INVALID_VALIDATION_CONFIGURATION,
            );
        }

        const pathIdentity =
            definition.mountPath
            + definition.path;

        if (
            seenOperations.has(
                definition.operation,
            )

            || seenValidationOperations.has(
                definition.validationOperation,
            )

            || seenPaths.has(pathIdentity)
        ) {
            throw createRouteError(
                500,

                'Duplicate content route configuration detected.',

                CONTENT_ROUTE_ERROR_CODES.INVALID_VALIDATION_CONFIGURATION,
            );
        }

        seenOperations.add(
            definition.operation,
        );

        seenValidationOperations.add(
            definition.validationOperation,
        );

        seenPaths.add(pathIdentity);
    }

    const requiredOperations =
        Object.values(OPERATIONS);

    if (
        seenOperations.size !== requiredOperations.length

        || requiredOperations.some(
            (operation) =>
                !seenOperations.has(operation),
        )
    ) {
        throw createRouteError(
            500,

            'The content route configuration is incomplete.',

            CONTENT_ROUTE_ERROR_CODES.INVALID_VALIDATION_CONFIGURATION,
        );
    }

    return true;
}

/* =========================================================
   14. BASE ROUTER CREATION
========================================================= */

function createBaseContentRouter() {
    const router = Router({
        caseSensitive: true,

        strict: false,

        mergeParams: false,
    });

    /*
     * Apply headers before feature checks and
     * validation so unsuccessful Content requests
     * also receive no-store headers.
     */

    router.use(
        contentResponseHeaders,
    );

    return router;
}

/* =========================================================
   15. BUILD ROUTE MIDDLEWARE
========================================================= */

function buildContentRouteHandlers(definition) {
    const handlers = [
        requireContentEnabled,
    ];

    if (definition.featureGuard) {
        handlers.push(
            definition.featureGuard,
        );
    }

    handlers.push(
        definition.validation,

        createContentValidationContractMiddleware(
            definition.validationOperation,
        ),

        definition.controller,
    );

    return handlers;
}

/* =========================================================
   16. REGISTER ONE CONTENT ROUTE
========================================================= */

function registerContentRoute(
    router,

    definition,
) {
    router.get(
        definition.path,

        ...buildContentRouteHandlers(
            definition,
        ),
    );

    /*
     * Explicit method restrictions.
     *
     * GET and implicit HEAD are handled above.
     * OPTIONS continues to Express or CORS.
     */

    router.all(
        definition.path,

        rejectUnsupportedContentMethod,
    );

    return router;
}

/* =========================================================
   17. CREATE CONTENT ROUTER

   Mounted at:
   /api/v1/content
========================================================= */

export function createContentRouter() {
    assertRouteDefinitions();

    assertContentControllerCompatibility();

    const router =
        createBaseContentRouter();

    for (const definition of CONTENT_ROUTE_DEFINITIONS) {
        if (
            definition.mountPath !==
            CONTENT_MOUNT_PATHS.CONTENT
        ) {
            continue;
        }

        registerContentRoute(
            router,

            definition,
        );
    }

    return router;
}

/* =========================================================
   18. CREATE HOMEPAGE ROUTER

   Mounted at:
   /api/v1/home
========================================================= */

export function createHomepageRouter() {
    assertRouteDefinitions();

    assertContentControllerCompatibility();

    const router =
        createBaseContentRouter();

    for (const definition of CONTENT_ROUTE_DEFINITIONS) {
        if (
            definition.mountPath !==
            CONTENT_MOUNT_PATHS.HOMEPAGE
        ) {
            continue;
        }

        registerContentRoute(
            router,

            definition,
        );
    }

    return router;
}

/* =========================================================
   19. CREATE CONTENT MODULE ROUTER MAP

   Compatible with the central API router's
   multiple-mount-path module registration.
========================================================= */

export function createContentModuleRouters() {
    return Object.freeze({
        [CONTENT_MOUNT_PATHS.CONTENT]:
            createContentRouter(),

        [CONTENT_MOUNT_PATHS.HOMEPAGE]:
            createHomepageRouter(),
    });
}

/* =========================================================
   20. CONFIGURED DEFAULT ROUTERS

   These are real configured routers.

   All six operations use the actual validation
   middleware imported above.
========================================================= */

export const contentModuleRouters =
    createContentModuleRouters();

export const contentRouter =
    contentModuleRouters[
        CONTENT_MOUNT_PATHS.CONTENT
    ];

export const homepageRouter =
    contentModuleRouters[
        CONTENT_MOUNT_PATHS.HOMEPAGE
    ];

export const homeRouter =
    homepageRouter;

/* =========================================================
   21. INTERNAL ROUTE MANIFEST

   Diagnostic utility only.
   Not registered as a public endpoint.
========================================================= */

export function getContentRouteManifest() {
    return CONTENT_ROUTE_DEFINITIONS.map(
        (definition) => ({
            operation:
                definition.operation,

            validationOperation:
                definition.validationOperation,

            method:
                definition.method,

            mountPath:
                definition.mountPath,

            relativePath:
                definition.path,

            path:
                definition.path === '/'

                    ? definition.mountPath

                    : definition.mountPath
                    + definition.path,

            public:
                true,

            readOnly:
                true,

            validationRequired:
                true,

            validationConfigured:
                typeof definition.validation === 'function',

            publicationRequired:
                true,

            draftPreviewSupported:
                false,

            httpCacheEnabled:
                false,

            runtimeVerified:
                false,
        }),
    );
}

/* =========================================================
   22. INTERNAL ROUTE CONFIGURATION
========================================================= */

export function getContentRouteConfiguration() {
    const enabled =
        contentConfig.enabled === true;

    return {
        enabled,

        homepageEnabled:
            enabled
            && contentConfig.homepageEnabled === true,

        navigationEnabled:
            enabled
            && contentConfig.navigationEnabled === true,

        footerEnabled:
            enabled
            && contentConfig.footerEnabled === true,

        publicPreviewEnabled:
            false,

        publicMutationsEnabled:
            false,

        publicCacheAdministrationEnabled:
            false,

        caseSensitiveRoutes:
            true,

        httpCacheEnabled:
            false,

        validationRegistryRequired:
            false,

        defaultRouterValidationConfigured:
            true,

        runtimeVerified:
            false,

        mountPaths:
            Object.values(
                CONTENT_MOUNT_PATHS,
            ),

        routes:
            getContentRouteManifest(),
    };
}

/* =========================================================
   23. DEFAULT EXPORT
========================================================= */

export default contentRouter;
