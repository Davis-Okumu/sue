import adminRouter from './admin.routes.js';
import publicSettingsRouter from '../modules/settings/public/configuration.routes.js';
import authRouter from '../modules/auth/auth.routes.js';
import customersRouter from '../modules/customers/customers.routes.js';
import booksRouter from '../modules/books/books.routes.js';
import blogRouter from '../modules/blog/blog.routes.js';
import programsModuleRouters from '../modules/programs/programs.routes.js';
import cartRouter from '../modules/cart/cart.routes.js';
import checkoutRouter from '../modules/checkout/checkout.routes.js';
import deliveryRouter from '../modules/delivery/delivery.routes.js';
import ordersRouter from '../modules/orders/orders.routes.js';
import paymentsRouter from '../modules/payments/payments.routes.js';
import { contentModuleRouters } from '../modules/content/content.routes.js';
import { supportModuleRouters } from '../modules/support/support.routes.js';
import newsletterRouter from '../modules/newsletter/newsletter.routes.js';

import {
    configureCustomerAuthResolver,
} from '../middleware/authenticate.js';

import {
    findCustomerAuthRecordById,
} from '../modules/customers/customers.repository.js';
import { Router } from 'express';

import {
    appConfig,
    apiConfig,
    authConfig,
    booksConfig,
    programsConfig,
    blogConfig,
    cartConfig,
    checkoutConfig,
    ordersConfig,
    shippingConfig,
    paymentsConfig,
    couponsConfig,
    contentConfig,
    supportConfig,
    newsletterConfig,
} from '../config/env.js';

import {
    healthRouter,
} from './health.routes.js';

import {
    ApiError,
} from '../utils/api-error.js';

import {
    sendOk,
} from '../utils/api-response.js';

import {
    methodNotAllowed,
} from '../middleware/not-found.js';

// ==================================================
// API MODULE CONSTANTS
// ==================================================

export const API_MODULES = Object.freeze({
    AUTH: 'auth',

    CUSTOMERS: 'customers',

    BOOKS: 'books',

    PROGRAMS: 'programs',

    BLOG: 'blog',

    CART: 'cart',

    CHECKOUT: 'checkout',

    DELIVERY: 'delivery',

    ORDERS: 'orders',

    PAYMENTS: 'payments',

    COUPONS: 'coupons',

    CONTENT: 'content',

    SUPPORT: 'support',

    NEWSLETTER: 'newsletter',
});

// ==================================================
// API MODULE STATUSES
// ==================================================

export const API_MODULE_STATUSES = Object.freeze({
    REGISTERED: 'registered',

    DISABLED: 'disabled',

    PENDING: 'pending',
});

// ==================================================
// API MODULE DEFINITIONS
// ==================================================

const moduleDefinitions = Object.freeze({
    [API_MODULES.AUTH]: Object.freeze({
        name: 'Authentication',

        path: '/auth',

        enabled: authConfig.enabled,

        additionalPaths: Object.freeze([]),
    }),

    [API_MODULES.CUSTOMERS]: Object.freeze({
        name: 'Customer accounts',

        path: '/account',

        enabled: authConfig.enabled,

        additionalPaths: Object.freeze([]),
    }),

    [API_MODULES.BOOKS]: Object.freeze({
        name: 'Books catalogue',

        path: '/books',

        enabled: booksConfig.enabled,

        additionalPaths: Object.freeze([]),
    }),

    [API_MODULES.PROGRAMS]: Object.freeze({
        name: 'Wellness programs',

        path: '/programs',

        enabled: programsConfig.enabled,

        additionalPaths: Object.freeze([
            '/program-registrations',
            '/account/programs',
        ]),
    }),

    [API_MODULES.BLOG]: Object.freeze({
        name: 'Blog and articles',

        path: '/blog',

        enabled: blogConfig.enabled,

        additionalPaths: Object.freeze([]),
    }),

    [API_MODULES.CART]: Object.freeze({
        name: 'Shopping cart',

        path: '/cart',

        enabled:
            cartConfig.enabled
            && cartConfig.serverSyncEnabled,

        additionalPaths: Object.freeze([]),
    }),

    [API_MODULES.CHECKOUT]: Object.freeze({
        name: 'Checkout',

        path: '/checkout',

        enabled: checkoutConfig.enabled,

        additionalPaths: Object.freeze([]),
    }),

    [API_MODULES.DELIVERY]: Object.freeze({
        name: 'Delivery and shipping',

        path: '/delivery',

        enabled: shippingConfig.enabled,

        additionalPaths: Object.freeze([]),
    }),

    [API_MODULES.ORDERS]: Object.freeze({
        name: 'Orders',

        path: '/orders',

        enabled: ordersConfig.enabled,

        additionalPaths: Object.freeze([
            '/account/orders',
        ]),
    }),

    [API_MODULES.PAYMENTS]: Object.freeze({
        name: 'Payments',

        path: '/payments',

        enabled:
            paymentsConfig.enabled
            || paymentsConfig.sandboxEnabled,

        additionalPaths: Object.freeze([]),
    }),

    [API_MODULES.COUPONS]: Object.freeze({
        name: 'Coupons and discounts',

        path: null,

        enabled:
            couponsConfig.enabled,

        additionalPaths:
            Object.freeze([]),

        integrated: true,

        integratedInto:
            Object.freeze([
                API_MODULES.CART,
                API_MODULES.CHECKOUT,
            ]),

        integratedEndpoints:
            Object.freeze([
                'POST /cart/coupon',
                'DELETE /cart/coupon',
                'POST /checkout/coupons/validate',
            ]),
    }),

    [API_MODULES.CONTENT]: Object.freeze({
        name: 'Website content',

        path: '/content',

        enabled: contentConfig.enabled,

        additionalPaths: Object.freeze([
            '/home',
        ]),
    }),

    [API_MODULES.SUPPORT]: Object.freeze({
        name: 'Customer support',

        path: '/support',

        enabled: supportConfig.enabled,

        additionalPaths: Object.freeze([]),
    }),

    [API_MODULES.NEWSLETTER]: Object.freeze({
        name: 'Newsletter',

        path: '/newsletter',

        enabled: newsletterConfig.enabled,

        additionalPaths: Object.freeze([]),
    }),
});

// ==================================================
// API MODULE REGISTRATION ORDER
// ==================================================

const moduleRegistrationOrder = Object.freeze([
    API_MODULES.AUTH,

    API_MODULES.BOOKS,

    API_MODULES.PROGRAMS,

    API_MODULES.BLOG,

    API_MODULES.CART,

    API_MODULES.CHECKOUT,

    API_MODULES.DELIVERY,

    API_MODULES.ORDERS,

    API_MODULES.PAYMENTS,

    API_MODULES.COUPONS,

    API_MODULES.CONTENT,

    API_MODULES.SUPPORT,

    API_MODULES.NEWSLETTER,

    API_MODULES.CUSTOMERS,
]);

// ==================================================
// API ROUTER CONFIGURATION ERROR
// ==================================================

export class ApiRouterConfigurationError extends Error {
    constructor(message) {
        super(message);

        this.name =
            'ApiRouterConfigurationError';

        this.code =
            'INVALID_API_ROUTER_CONFIGURATION';
    }
}

// ==================================================
// CHECK SUPPORTED API MODULE
// ==================================================

export function isSupportedApiModule(moduleName) {
    return (
        typeof moduleName === 'string'
        && Object.hasOwn(
            moduleDefinitions,
            moduleName,
        )
    );
}

// ==================================================
// GET API MODULE DEFINITION
// ==================================================

export function getApiModuleDefinition(moduleName) {
    if (!isSupportedApiModule(moduleName)) {
        throw new ApiRouterConfigurationError(
            'An unsupported API module was requested.',
        );
    }

    const definition =
        moduleDefinitions[moduleName];

    return {
        key:
            moduleName,

        name:
            definition.name,

        path:
            definition.path,

        enabled:
            definition.enabled,

        additionalPaths: [
            ...definition.additionalPaths,
        ],

        integrated:
            definition.integrated === true,

        integratedInto: [
            ...(definition.integratedInto ?? []),
        ],

        integratedEndpoints: [
            ...(definition.integratedEndpoints ?? []),
        ],
    };
}

// ==================================================
// GET ALL API MODULE DEFINITIONS
// ==================================================

export function getApiModuleDefinitions() {
    return moduleRegistrationOrder.map(
        (moduleName) => (
            getApiModuleDefinition(moduleName)
        ),
    );
}

// ==================================================
// CHECK MODULE FEATURE AVAILABILITY
// ==================================================

export function isApiModuleEnabled(moduleName) {
    return getApiModuleDefinition(
        moduleName,
    ).enabled;
}

// ==================================================
// VALIDATE EXPRESS ROUTER
// ==================================================

export function isExpressRouter(router) {
    return (
        typeof router === 'function'
        && typeof router.use === 'function'
        && typeof router.route === 'function'
        && typeof router.handle === 'function'
    );
}

// ==================================================
// VALIDATE MODULE ROUTER
// ==================================================

function assertValidModuleRouter(
    moduleName,
    router,
) {
    if (!isExpressRouter(router)) {
        throw new ApiRouterConfigurationError(
            `Invalid router supplied for module "${moduleName}".`,
        );
    }

    return router;
}

// ==================================================
// GET ALLOWED MODULE MOUNTING PATHS
// ==================================================

export function getModuleMountingPaths(moduleName) {
    const definition =
        getApiModuleDefinition(moduleName);

    if (definition.integrated) {
        return [];
    }

    return [
        definition.path,

        ...definition.additionalPaths,
    ];
}

// ==================================================
// NORMALIZE MODULE REGISTRATION
// ==================================================

export function normalizeModuleRegistration(
    moduleName,
    registration,
) {
    const definition =
        getApiModuleDefinition(moduleName);

    if (definition.integrated) {
        throw new ApiRouterConfigurationError(
            `Module "${moduleName}" is integrated into existing routers and cannot be mounted independently.`,
        );
    }

    // A single Express router can be supplied
    // for the primary module path.

    if (isExpressRouter(registration)) {
        return {
            moduleName,

            mounts: [
                {
                    path: definition.path,

                    router: registration,
                },
            ],
        };
    }

    // Modules with multiple API namespaces
    // may supply separate routers.

    if (
        !registration
        || typeof registration !== 'object'
        || Array.isArray(registration)
    ) {
        throw new ApiRouterConfigurationError(
            `Invalid registration for module "${moduleName}".`,
        );
    }

    const allowedPaths =
        new Set(
            getModuleMountingPaths(
                moduleName,
            ),
        );

    const mounts = [];

    const entries =
        Object.entries(registration);

    if (entries.length === 0) {
        throw new ApiRouterConfigurationError(
            `No routers supplied for module "${moduleName}".`,
        );
    }

    for (const [path, router] of entries) {
        if (!allowedPaths.has(path)) {
            throw new ApiRouterConfigurationError(
                `Invalid mounting path for module "${moduleName}".`,
            );
        }

        mounts.push({
            path,

            router:
                assertValidModuleRouter(
                    moduleName,
                    router,
                ),
        });
    }

    return {
        moduleName,

        mounts,
    };
}

// ==================================================
// NORMALIZE ALL MODULE REGISTRATIONS
// ==================================================

export function normalizeModuleRegistrations(
    modules = {},
) {
    if (
        !modules
        || typeof modules !== 'object'
        || Array.isArray(modules)
    ) {
        throw new ApiRouterConfigurationError(
            'API modules must be supplied as an object.',
        );
    }

    const registrations = new Map();

    const registeredPaths = new Set();

    for (
        const [moduleName, registration]
        of Object.entries(modules)
    ) {
        const normalized =
            normalizeModuleRegistration(
                moduleName,
                registration,
            );

        for (const mount of normalized.mounts) {
            if (registeredPaths.has(mount.path)) {
                throw new ApiRouterConfigurationError(
                    'Duplicate API mounting path detected.',
                );
            }

            registeredPaths.add(mount.path);
        }

        registrations.set(
            moduleName,
            normalized,
        );
    }

    return registrations;
}

// ==================================================
// CREATE MODULE FEATURE GUARD
// ==================================================

export function requireApiModuleEnabled(
    moduleName,
) {
    const definition =
        getApiModuleDefinition(moduleName);

    return function apiModuleFeatureGuard(
        _req,
        _res,
        next,
    ) {
        if (!definition.enabled) {
            return next(
                ApiError.featureDisabled(
                    'This feature is currently unavailable.',

                    'FEATURE_DISABLED',
                ),
            );
        }

        return next();
    };
}

// ==================================================
// BUILD API ROOT INFORMATION
// ==================================================

export function getApiInformation() {
    return {
        name:
            appConfig.name,

        version:
            appConfig.version,

        apiPrefix:
            apiConfig.prefix,

        status:
            'available',
    };
}

// ==================================================
// API ROOT CONTROLLER
// ==================================================

export function getApiInformationController(
    _req,
    res,
) {
    return sendOk(
        res,
        getApiInformation(),
    );
}

// ==================================================
// RESOLVE MODULE REGISTRATION STATUS
// ==================================================

function resolveModuleStatus(
    definition,
    registration,
) {
    if (!definition.enabled) {
        return API_MODULE_STATUSES.DISABLED;
    }

    if (!registration) {
        return API_MODULE_STATUSES.PENDING;
    }

    return API_MODULE_STATUSES.REGISTERED;
}

// ==================================================
// BUILD MODULE REGISTRATION SUMMARY
// ==================================================

function buildModuleRegistrationSummary(
    registrations,
) {
    return moduleRegistrationOrder.map(
        (moduleName) => {
            const definition =
                getApiModuleDefinition(
                    moduleName,
                );

            const registration =
                registrations.get(
                    moduleName,
                );

            const integratedOwners =
                definition.integratedInto.map(
                    (ownerModule) => {
                        const ownerDefinition =
                            getApiModuleDefinition(
                                ownerModule,
                            );

                        const ownerRegistration =
                            registrations.get(
                                ownerModule,
                            );

                        return Object.freeze({
                            module:
                                ownerModule,

                            enabled:
                                ownerDefinition.enabled,

                            routerSupplied:
                                Boolean(ownerRegistration),

                            registered:
                                ownerDefinition.enabled
                                && Boolean(ownerRegistration),
                        });
                    },
                );

            const integrationOwnersRegistered =
                definition.integrated
                && integratedOwners.length > 0
                && integratedOwners.every(
                    (owner) => owner.registered,
                );

            const status =
                definition.integrated
                    ? (
                        !definition.enabled
                            ? API_MODULE_STATUSES.DISABLED
                            : integrationOwnersRegistered
                                ? API_MODULE_STATUSES.REGISTERED
                                : API_MODULE_STATUSES.PENDING
                    )
                    : resolveModuleStatus(
                        definition,
                        registration,
                    );

            return Object.freeze({
                key:
                    moduleName,

                name:
                    definition.name,

                enabled:
                    definition.enabled,

                status,

                routerSupplied:
                    Boolean(registration),

                integrated:
                    definition.integrated,

                integratedInto:
                    Object.freeze([
                        ...definition.integratedInto,
                    ]),

                integratedEndpoints:
                    Object.freeze([
                        ...definition.integratedEndpoints,
                    ]),

                integrationOwnersRegistered,

                integrationVerified:
                    false,

                integratedOwners:
                    Object.freeze(integratedOwners),

                registeredPaths:
                    Object.freeze(
                        definition.enabled
                            && registration
                            ? registration.mounts.map(
                                (mount) => mount.path,
                            )
                            : [],
                    ),

                expectedPaths:
                    Object.freeze(
                        getModuleMountingPaths(
                            moduleName,
                        ),
                    ),
            });
        },
    );
}

// ==================================================
// CREATE CENTRAL API ROUTER
// ==================================================

export function createApiRouter({
    modules = {},

    includeHealthRoutes = true,
} = {}) {
    if (typeof includeHealthRoutes !== 'boolean') {
        throw new ApiRouterConfigurationError(
            'includeHealthRoutes must be a boolean.',
        );
    }

    const registrations =
        normalizeModuleRegistrations(
            modules,
        );

    const router = Router();

    // Administrator API
    // Business routes enforce administrator authentication
    // inside the dedicated administration router.
    router.use('/admin', adminRouter);

    // Public website configuration.
    router.use('/settings', publicSettingsRouter);

    // --------------------------------------------------
    // API ROOT
    // --------------------------------------------------

    router.route('/')
        .get(
            getApiInformationController,
        )
        .all(
            methodNotAllowed([
                'GET',
            ]),
        );

    // --------------------------------------------------
    // HEALTH ROUTES
    // --------------------------------------------------

    if (includeHealthRoutes) {
        router.use(
            '/health',

            healthRouter,
        );
    }

    // --------------------------------------------------
    // COLLECT REGISTERED MODULE MOUNTS
    // --------------------------------------------------

    const mounts = [];

    for (const moduleName of moduleRegistrationOrder) {
        const definition =
            getApiModuleDefinition(
                moduleName,
            );

        const registration =
            registrations.get(
                moduleName,
            );

        if (!registration) {
            continue;
        }

        if (!definition.enabled) {
            continue;
        }

        for (const mount of registration.mounts) {
            mounts.push({
                moduleName,

                path:
                    mount.path,

                router:
                    mount.router,
            });
        }
    }

    // --------------------------------------------------
    // SORT SPECIFIC ROUTES FIRST
    // --------------------------------------------------

    // More specific paths such as /account/orders
    // must be mounted before the general /account
    // router.

    mounts.sort(
        (first, second) => (
            second.path.length
            - first.path.length
        ),
    );

    // --------------------------------------------------
    // REGISTER MODULE ROUTERS
    // --------------------------------------------------

    for (const mount of mounts) {
        router.use(
            mount.path,

            requireApiModuleEnabled(
                mount.moduleName,
            ),

            mount.router,
        );
    }

    // --------------------------------------------------
    // INTERNAL REGISTRATION INFORMATION
    // --------------------------------------------------

    const moduleSummary =
        Object.freeze(
            buildModuleRegistrationSummary(
                registrations,
            ),
        );

    Object.defineProperty(
        router,
        'moduleSummary',
        {
            value:
                moduleSummary,

            writable:
                false,

            enumerable:
                false,

            configurable:
                false,
        },
    );

    Object.defineProperty(
        router,
        'includesHealthRoutes',
        {
            value:
                includeHealthRoutes,

            writable:
                false,

            enumerable:
                false,

            configurable:
                false,
        },
    );

    return router;
}

// ==================================================
// GET ROUTER MODULE SUMMARY
// ==================================================

export function getRouterModuleSummary(
    router = apiRouter,
) {
    if (
        !isExpressRouter(router)
        || !Array.isArray(
            router.moduleSummary,
        )
    ) {
        throw new ApiRouterConfigurationError(
            'A configured SUE API router is required.',
        );
    }

    return router.moduleSummary.map(
        (module) => ({
            ...module,

            registeredPaths: [
                ...module.registeredPaths,
            ],

            expectedPaths: [
                ...module.expectedPaths,
            ],
        }),
    );
}

// ==================================================
// GET ROUTER MODULE STATISTICS
// ==================================================

export function getRouterModuleStatistics(
    router = apiRouter,
) {
    const modules =
        getRouterModuleSummary(router);

    return {
        total:
            modules.length,

        registered:
            modules.filter(
                (module) => (
                    module.status
                    === API_MODULE_STATUSES.REGISTERED
                ),
            ).length,

        disabled:
            modules.filter(
                (module) => (
                    module.status
                    === API_MODULE_STATUSES.DISABLED
                ),
            ).length,

        pending:
            modules.filter(
                (module) => (
                    module.status
                    === API_MODULE_STATUSES.PENDING
                ),
            ).length,

        routersSupplied:
            modules.filter(
                (module) => (
                    module.routerSupplied
                ),
            ).length,
    };
}

// ==================================================
// GET REGISTERED API MODULES
// ==================================================

export function getRegisteredApiModules(
    router = apiRouter,
) {
    return getRouterModuleSummary(
        router,
    ).filter(
        (module) => (
            module.status
            === API_MODULE_STATUSES.REGISTERED
        ),
    );
}

// ==================================================
// GET PENDING API MODULES
// ==================================================

export function getPendingApiModules(
    router = apiRouter,
) {
    return getRouterModuleSummary(
        router,
    ).filter(
        (module) => (
            module.status
            === API_MODULE_STATUSES.PENDING
        ),
    );
}

// ==================================================
// GET DISABLED API MODULES
// ==================================================

export function getDisabledApiModules(
    router = apiRouter,
) {
    return getRouterModuleSummary(
        router,
    ).filter(
        (module) => (
            module.status
            === API_MODULE_STATUSES.DISABLED
        ),
    );
}

// ==================================================
// CHECK REQUIRED MODULE REGISTRATION
// ==================================================

export function assertRequiredModulesRegistered(
    router,
    requiredModules = [],
) {
    if (!Array.isArray(requiredModules)) {
        throw new ApiRouterConfigurationError(
            'Required modules must be supplied as an array.',
        );
    }

    const modules =
        getRouterModuleSummary(router);

    const missing = [];

    for (const moduleName of requiredModules) {
        getApiModuleDefinition(
            moduleName,
        );

        const module =
            modules.find(
                (entry) => (
                    entry.key === moduleName
                ),
            );

        if (
            module.status
            !== API_MODULE_STATUSES.REGISTERED
        ) {
            missing.push(moduleName);
        }
    }

    if (missing.length > 0) {
        throw new ApiRouterConfigurationError(
            `Required API modules are unavailable: ${missing.join(', ')}.`,
        );
    }

    return true;
}

// ==================================================
// GET API ROUTER CONFIGURATION
// ==================================================

export function getApiRouterConfiguration(
    router = apiRouter,
) {
    return {
        prefix:
            apiConfig.prefix,

        version:
            appConfig.version,

        healthRoutesIncluded:
            router.includesHealthRoutes,

        statistics:
            getRouterModuleStatistics(
                router,
            ),

        explicitModuleRegistration:
            true,

        automaticModuleDiscovery:
            false,

        featureAvailabilityEnforced:
            true,

        specificRoutesRegisteredFirst:
            true,

        duplicateMountProtection:
            true,

        centralizedNotFoundHandling:
            true,

        exposesModuleRegistryPublicly:
            false,
    };
}

// ==================================================
// MODULE ROUTER REGISTRATION
// ==================================================

// Individual module routers will be imported
// and registered here as we implement them.
//
// Example:
//
// import booksRouter from
//     '../modules/books/books.routes.js';
//
// const registeredModules = {
//     [API_MODULES.BOOKS]: booksRouter,
// };

configureCustomerAuthResolver(
    findCustomerAuthRecordById,
);

const registeredModules = Object.freeze({
    [API_MODULES.AUTH]: authRouter,

    [API_MODULES.CUSTOMERS]: customersRouter,

    [API_MODULES.BOOKS]: booksRouter,

    [API_MODULES.BLOG]: blogRouter,

    [API_MODULES.PROGRAMS]: programsModuleRouters,

    [API_MODULES.CART]: cartRouter,

    [API_MODULES.CHECKOUT]: checkoutRouter,

    [API_MODULES.DELIVERY]: deliveryRouter,

    [API_MODULES.ORDERS]: ordersRouter,

    [API_MODULES.PAYMENTS]: paymentsRouter,

    [API_MODULES.CONTENT]: contentModuleRouters,

    [API_MODULES.SUPPORT]: supportModuleRouters,

    [API_MODULES.NEWSLETTER]: newsletterRouter,
});

// ==================================================
// DEFAULT API ROUTER
// ==================================================

export const apiRouter =
    createApiRouter({
        modules:
            registeredModules,

        includeHealthRoutes:
            true,
    });

// ==================================================
// API ROUTER MANAGER
// ==================================================

export const apiRouterManager = Object.freeze({
    router:
        apiRouter,

    createRouter:
        createApiRouter,

    getInformation:
        getApiInformation,

    getModuleDefinition:
        getApiModuleDefinition,

    getModuleDefinitions:
        getApiModuleDefinitions,

    getModuleMountingPaths,

    isModuleSupported:
        isSupportedApiModule,

    isModuleEnabled:
        isApiModuleEnabled,

    requireModuleEnabled:
        requireApiModuleEnabled,

    getModuleSummary:
        getRouterModuleSummary,

    getStatistics:
        getRouterModuleStatistics,

    getRegisteredModules:
        getRegisteredApiModules,

    getPendingModules:
        getPendingApiModules,

    getDisabledModules:
        getDisabledApiModules,

    assertRequiredModulesRegistered,

    getConfiguration:
        getApiRouterConfiguration,
});

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default apiRouter;
