import {
    ApiError,
} from '../../utils/api-error.js';

import {
    COUPON_CONTROLLER_OPERATIONS,
    couponResponseHeaders,
    assertCouponControllerCompatibility,
    getValidatedCouponRequest,
    applyCartCouponController,
    removeCartCouponController,
    validateCheckoutCouponController,
} from './coupons.controller.js';

/* =========================================================
   SUE — COUPONS ROUTE COMPOSITION

   File:
   src/modules/coupons/coupons.routes.js

   Responsibilities:
   - Reusable coupon route middleware
   - Existing Cart endpoint integration
   - Existing Checkout endpoint integration
   - Validated request operation enforcement
   - Customer and guest access preservation
   - Private response cache protection
   - Duplicate route registration protection

   Supported endpoints:

   POST   /cart/coupon
   DELETE /cart/coupon
   POST   /checkout/coupons/validate

   Important:
   This module does not own a standalone public router.

   Existing Cart and Checkout routers remain
   responsible for their respective endpoints.

   Global middleware remains responsible for:
   - Request identification
   - Session handling
   - Rate limiting
   - CSRF protection
   - Request body parsing
   - Centralized error handling
========================================================= */

/* =========================================================
   1. ROUTE OPERATIONS
========================================================= */

export const COUPON_ROUTE_OPERATIONS =
    Object.freeze({
        APPLY:
            COUPON_CONTROLLER_OPERATIONS.APPLY,

        REMOVE:
            COUPON_CONTROLLER_OPERATIONS.REMOVE,

        VALIDATE:
            COUPON_CONTROLLER_OPERATIONS.VALIDATE,
    });

/* =========================================================
   2. ROUTE PATHS

   Relative to their respective owning routers.
========================================================= */

export const COUPON_ROUTE_PATHS =
    Object.freeze({
        CART_APPLY:
            '/coupon',

        CART_REMOVE:
            '/coupon',

        CHECKOUT_VALIDATE:
            '/coupons/validate',
    });

/* =========================================================
   3. PUBLIC ENDPOINT DEFINITIONS
========================================================= */

export const COUPON_PUBLIC_ENDPOINTS =
    Object.freeze([
        Object.freeze({
            method: 'POST',

            path: '/cart/coupon',

            owner: 'cart',

            operation:
                COUPON_ROUTE_OPERATIONS.APPLY,

            supportsCustomer: true,

            supportsGuest: true,

            requiresCsrf: true,

            consumesCouponUsage: false,
        }),

        Object.freeze({
            method: 'DELETE',

            path: '/cart/coupon',

            owner: 'cart',

            operation:
                COUPON_ROUTE_OPERATIONS.REMOVE,

            supportsCustomer: true,

            supportsGuest: true,

            requiresCsrf: true,

            consumesCouponUsage: false,
        }),

        Object.freeze({
            method: 'POST',

            path: '/checkout/coupons/validate',

            owner: 'checkout',

            operation:
                COUPON_ROUTE_OPERATIONS.VALIDATE,

            supportsCustomer: true,

            supportsGuest: true,

            requiresCsrf: true,

            consumesCouponUsage: false,
        }),
    ]);

/* =========================================================
   4. ROUTE ERROR CODES
========================================================= */

export const COUPON_ROUTE_ERROR_CODES =
    Object.freeze({
        INVALID_ROUTER:
            'INVALID_COUPON_ROUTER',

        INVALID_MIDDLEWARE:
            'INVALID_COUPON_ROUTE_MIDDLEWARE',

        INVALID_ROUTE_OPERATION:
            'INVALID_COUPON_ROUTE_OPERATION',

        INVALID_ROUTE_CONFIGURATION:
            'INVALID_COUPON_ROUTE_CONFIGURATION',

        DUPLICATE_ROUTE_REGISTRATION:
            'DUPLICATE_COUPON_ROUTE_REGISTRATION',

        DUPLICATE_MIDDLEWARE:
            'DUPLICATE_COUPON_ROUTE_MIDDLEWARE',

        VALIDATION_CONTRACT_UNAVAILABLE:
            'COUPON_VALIDATION_CONTRACT_UNAVAILABLE',
    });

/* =========================================================
   5. ROUTE CONFIGURATION ERROR

   These errors indicate backend integration
   problems rather than invalid customer input.
========================================================= */

export class CouponRouteError extends ApiError {
    constructor(
        message =
        'The coupon route integration is unavailable.',

        code =
        COUPON_ROUTE_ERROR_CODES
            .INVALID_ROUTE_CONFIGURATION,
    ) {
        super(
            500,

            message,

            {
                code,

                isOperational: false,

                expose: false,
            },
        );

        this.name =
            'CouponRouteError';
    }
}

/* =========================================================
   6. GENERAL CONFIGURATION HELPERS
========================================================= */

function isObject(value) {
    return (
        value !== null

        && typeof value === 'object'

        && !Array.isArray(value)
    );
}

function requireConfigurationObject(
    value,

    name,
) {
    if (!isObject(value)) {
        throw new CouponRouteError(
            `${name} must be a configuration object.`,

            COUPON_ROUTE_ERROR_CODES
                .INVALID_ROUTE_CONFIGURATION,
        );
    }

    return value;
}

function requireMiddleware(
    middleware,

    name,
) {
    if (typeof middleware !== 'function') {
        throw new CouponRouteError(
            `${name} must be an Express middleware function.`,

            COUPON_ROUTE_ERROR_CODES
                .INVALID_MIDDLEWARE,
        );
    }

    return middleware;
}

/* =========================================================
   7. OPTIONAL MIDDLEWARE NORMALIZATION

   Allows the owning router to supply an
   existing route-specific middleware chain.

   Do not pass global application middleware
   into these options.
========================================================= */

function normalizeMiddleware(
    middleware,

    name,
) {
    if (
        middleware === undefined

        || middleware === null
    ) {
        return [];
    }

    const handlers =
        Array.isArray(middleware)
            ? middleware
            : [middleware];

    return handlers.map(
        (handler, index) =>
            requireMiddleware(
                handler,

                `${name}[${index}]`,
            ),
    );
}

/* =========================================================
   8. MIDDLEWARE DUPLICATION PROTECTION

   Prevents the same middleware function
   from appearing more than once within
   a generated coupon route chain.

   Cannot detect equivalent middleware
   created as separate function instances.
========================================================= */

function assertUniqueMiddleware(
    handlers,
) {
    const seen =
        new Set();

    for (const handler of handlers) {
        if (seen.has(handler)) {
            throw new CouponRouteError(
                'A coupon route contains duplicate middleware.',

                COUPON_ROUTE_ERROR_CODES
                    .DUPLICATE_MIDDLEWARE,
            );
        }

        seen.add(handler);
    }

    return handlers;
}

/* =========================================================
   9. ROUTER VALIDATION
========================================================= */

function requireRouter(router) {
    if (
        !router

        || typeof router.use !== 'function'

        || typeof router.post !== 'function'

        || typeof router.delete !== 'function'
    ) {
        throw new CouponRouteError(
            'A valid Express router is required.',

            COUPON_ROUTE_ERROR_CODES
                .INVALID_ROUTER,
        );
    }

    return router;
}

/* =========================================================
   10. CONTROLLER OPERATION VALIDATION
========================================================= */

function requireRouteOperation(
    operation,
) {
    const operations =
        Object.values(
            COUPON_ROUTE_OPERATIONS,
        );

    if (!operations.includes(operation)) {
        throw new CouponRouteError(
            'The requested coupon route operation is unsupported.',

            COUPON_ROUTE_ERROR_CODES
                .INVALID_ROUTE_OPERATION,
        );
    }

    return operation;
}

/* =========================================================
   11. CONTROLLER RESOLUTION

   Explicit allowlist.

   Internal coupon operations cannot be
   resolved through this function.
========================================================= */

function resolveCouponController(
    operation,
) {
    requireRouteOperation(
        operation,
    );

    switch (operation) {
        case COUPON_ROUTE_OPERATIONS.APPLY:
            return applyCartCouponController;

        case COUPON_ROUTE_OPERATIONS.REMOVE:
            return removeCartCouponController;

        case COUPON_ROUTE_OPERATIONS.VALIDATE:
            return validateCheckoutCouponController;

        default:
            throw new CouponRouteError(
                'No public coupon controller exists for this operation.',

                COUPON_ROUTE_ERROR_CODES
                    .INVALID_ROUTE_OPERATION,
            );
    }
}

/* =========================================================
   12. VALIDATED REQUEST CONTRACT MIDDLEWARE

   Runs after the actual Coupons validation
   middleware and before the controller.

   Delegates operation resolution to the
   existing Step 32.4 controller contract.

   Never reads raw request input as a fallback.
========================================================= */

export function createCouponValidationContractMiddleware(
    operation,
) {
    requireRouteOperation(
        operation,
    );

    return function verifyCouponValidationContract(
        req,

        res,

        next,
    ) {
        try {
            getValidatedCouponRequest(
                req,

                operation,
            );

            return next();
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   13. FEATURE GUARD CONFIGURATION

   Feature enforcement remains primarily
   inside Cart, Checkout and Coupons services.

   Optional route-specific feature middleware
   can be supplied for application and
   Checkout validation.

   Coupon removal deliberately does not
   accept a coupon-enabled feature guard.
========================================================= */

function normalizeFeatureMiddleware(
    operation,

    featureMiddleware,
) {
    const handlers =
        normalizeMiddleware(
            featureMiddleware,

            'featureMiddleware',
        );

    if (
        operation === COUPON_ROUTE_OPERATIONS.REMOVE

        && handlers.length > 0
    ) {
        throw new CouponRouteError(
            'Coupon removal must not depend on the coupon-enabled feature guard.',

            COUPON_ROUTE_ERROR_CODES
                .INVALID_ROUTE_CONFIGURATION,
        );
    }

    return handlers;
}

/* =========================================================
   14. CREATE REUSABLE COUPON ROUTE HANDLERS

   Middleware order:

   1. Private response headers
   2. Existing optional customer authentication
   3. Existing owning-module access middleware
   4. Optional operation-specific feature guards
   5. Actual Coupons request validation
   6. Validated request contract verification
   7. Coupons controller

   Authentication is optional here because
   supported guest carts must remain accessible.

   Trusted ownership must still be resolved
   by the existing Cart and Checkout services.
========================================================= */

export function createCouponRouteHandlers(
    operation,

    options = {},
) {
    requireRouteOperation(
        operation,
    );

    requireConfigurationObject(
        options,

        'Coupon route options',
    );

    /*
     * Verify the Step 32.4 controller's
     * validation operation mapping.
     *
     * Missing enum keys or validation accessor
     * prevent route composition.
     */

    assertCouponControllerCompatibility();

    const {
        validationMiddleware,

        authenticationMiddleware = [],

        accessMiddleware = [],

        featureMiddleware = [],

        includeResponseHeaders = true,
    } = options;

    if (
        typeof includeResponseHeaders
        !== 'boolean'
    ) {
        throw new CouponRouteError(
            'includeResponseHeaders must be a boolean.',

            COUPON_ROUTE_ERROR_CODES
                .INVALID_ROUTE_CONFIGURATION,
        );
    }

    const validator =
        requireMiddleware(
            validationMiddleware,

            'validationMiddleware',
        );

    const authenticationHandlers =
        normalizeMiddleware(
            authenticationMiddleware,

            'authenticationMiddleware',
        );

    const accessHandlers =
        normalizeMiddleware(
            accessMiddleware,

            'accessMiddleware',
        );

    const featureHandlers =
        normalizeFeatureMiddleware(
            operation,

            featureMiddleware,
        );

    const controller =
        requireMiddleware(
            resolveCouponController(
                operation,
            ),

            'couponController',
        );

    const handlers = [
        ...(
            includeResponseHeaders
                ? [couponResponseHeaders]
                : []
        ),

        ...authenticationHandlers,

        ...accessHandlers,

        ...featureHandlers,

        validator,

        createCouponValidationContractMiddleware(
            operation,
        ),

        controller,
    ];

    assertUniqueMiddleware(
        handlers,
    );

    return Object.freeze(
        handlers,
    );
}

/* =========================================================
   15. CREATE CART COUPON APPLICATION HANDLERS

   POST /cart/coupon

   The existing service enforces:
   - Cart availability
   - Server-side cart synchronization
   - Coupon feature availability
   - Customer or guest cart ownership
   - Authoritative coupon evaluation

   Does not redeem the coupon.
========================================================= */

export function createApplyCartCouponHandlers(
    options,
) {
    return createCouponRouteHandlers(
        COUPON_ROUTE_OPERATIONS.APPLY,

        options,
    );
}

/* =========================================================
   16. CREATE CART COUPON REMOVAL HANDLERS

   DELETE /cart/coupon

   Removal remains available when coupons
   are disabled.

   Existing Cart availability and ownership
   requirements continue to apply.
========================================================= */

export function createRemoveCartCouponHandlers(
    options,
) {
    return createCouponRouteHandlers(
        COUPON_ROUTE_OPERATIONS.REMOVE,

        options,
    );
}

/* =========================================================
   17. CREATE CHECKOUT COUPON VALIDATION HANDLERS

   POST /checkout/coupons/validate

   Existing Checkout service enforces:
   - Checkout availability
   - Coupon availability
   - Trusted customer or guest context
   - Requested cart ownership
   - Authoritative cart pricing

   This operation is a non-mutating preview.
========================================================= */

export function createValidateCheckoutCouponHandlers(
    options,
) {
    return createCouponRouteHandlers(
        COUPON_ROUTE_OPERATIONS.VALIDATE,

        options,
    );
}

/* =========================================================
   18. SHARED CART ROUTE CONFIGURATION

   Accepts the exact validation middleware
   exported by coupons.validation.js.

   The middleware names are intentionally
   supplied by the owning router rather than
   guessed inside this module.
========================================================= */

export function createCartCouponRouteHandlers(
    options = {},
) {
    requireConfigurationObject(
        options,

        'Cart coupon route options',
    );

    const {
        applyValidationMiddleware,

        removeValidationMiddleware,

        authenticationMiddleware = [],

        accessMiddleware = [],

        applyFeatureMiddleware = [],

        includeResponseHeaders = true,
    } = options;

    const apply =
        createApplyCartCouponHandlers({
            validationMiddleware:
                applyValidationMiddleware,

            authenticationMiddleware,

            accessMiddleware,

            featureMiddleware:
                applyFeatureMiddleware,

            includeResponseHeaders,
        });

    const remove =
        createRemoveCartCouponHandlers({
            validationMiddleware:
                removeValidationMiddleware,

            authenticationMiddleware,

            accessMiddleware,

            includeResponseHeaders,
        });

    return Object.freeze({
        apply,

        remove,
    });
}

/* =========================================================
   19. SHARED CHECKOUT ROUTE CONFIGURATION
========================================================= */

export function createCheckoutCouponRouteHandlers(
    options = {},
) {
    requireConfigurationObject(
        options,

        'Checkout coupon route options',
    );

    const {
        validationMiddleware,

        authenticationMiddleware = [],

        accessMiddleware = [],

        featureMiddleware = [],

        includeResponseHeaders = true,
    } = options;

    return Object.freeze({
        validate:
            createValidateCheckoutCouponHandlers({
                validationMiddleware,

                authenticationMiddleware,

                accessMiddleware,

                featureMiddleware,

                includeResponseHeaders,
            }),
    });
}

/* =========================================================
   20. ROUTE REGISTRATION TRACKING

   Track registrations performed through
   this module.

   WeakMap avoids retaining discarded
   Express router instances.
========================================================= */

const registeredCouponRoutes =
    new WeakMap();

function createRegistrationKey(
    method,

    path,
) {
    return (
        `${method.toUpperCase()} ${path}`
    );
}

function getRegisteredCouponRoutes(
    router,
) {
    let registrations =
        registeredCouponRoutes.get(
            router,
        );

    if (!registrations) {
        registrations =
            new Set();

        registeredCouponRoutes.set(
            router,

            registrations,
        );
    }

    return registrations;
}

/* =========================================================
   21. EXISTING DIRECT ROUTE DETECTION

   Inspect existing direct Express routes
   before registering a coupon endpoint.

   This is a defensive check, not a complete
   analysis of nested routers, wildcard
   routes or terminal fallback middleware.
========================================================= */

function hasMatchingRoutePath(
    registeredPath,

    expectedPath,
) {
    if (typeof registeredPath === 'string') {
        return registeredPath === expectedPath;
    }

    if (Array.isArray(registeredPath)) {
        return registeredPath.some(
            (path) =>
                hasMatchingRoutePath(
                    path,

                    expectedPath,
                ),
        );
    }

    return false;
}

function hasExistingDirectRoute(
    router,

    method,

    path,
) {
    const stack =
        router.stack;

    if (!Array.isArray(stack)) {
        return false;
    }

    const normalizedMethod =
        method.toLowerCase();

    return stack.some(
        (layer) => {
            const route =
                layer?.route;

            if (!route) {
                return false;
            }

            if (
                !hasMatchingRoutePath(
                    route.path,

                    path,
                )
            ) {
                return false;
            }

            return (
                route.methods?.[normalizedMethod]
                === true

                || route.methods?._all
                === true
            );
        },
    );
}

/* =========================================================
   22. DUPLICATE REGISTRATION ASSERTION
========================================================= */

function assertRouteNotRegistered(
    router,

    method,

    path,
) {
    const registrations =
        getRegisteredCouponRoutes(
            router,
        );

    const key =
        createRegistrationKey(
            method,

            path,
        );

    if (
        registrations.has(key)

        || hasExistingDirectRoute(
            router,

            method,

            path,
        )
    ) {
        throw new CouponRouteError(
            `The coupon route ${key} is already registered.`,

            COUPON_ROUTE_ERROR_CODES
                .DUPLICATE_ROUTE_REGISTRATION,
        );
    }
}

function markRouteRegistered(
    router,

    method,

    path,
) {
    const registrations =
        getRegisteredCouponRoutes(
            router,
        );

    registrations.add(
        createRegistrationKey(
            method,

            path,
        ),
    );
}

/* =========================================================
   23. REGISTER EXISTING CART COUPON ENDPOINTS

   Intended for use inside cart.routes.js.

   IMPORTANT:

   Replace existing coupon route declarations
   when adopting this helper.

   Do not call this helper in addition to
   already registered coupon endpoints.

   Call before terminal method-not-allowed
   or not-found middleware.
========================================================= */

export function registerCartCouponRoutes(
    router,

    options = {},
) {
    requireRouter(
        router,
    );

    /*
     * Validate both route chains before
     * modifying the owning router.
     */

    const handlers =
        createCartCouponRouteHandlers(
            options,
        );

    assertRouteNotRegistered(
        router,

        'POST',

        COUPON_ROUTE_PATHS.CART_APPLY,
    );

    assertRouteNotRegistered(
        router,

        'DELETE',

        COUPON_ROUTE_PATHS.CART_REMOVE,
    );

    router.post(
        COUPON_ROUTE_PATHS.CART_APPLY,

        ...handlers.apply,
    );

    markRouteRegistered(
        router,

        'POST',

        COUPON_ROUTE_PATHS.CART_APPLY,
    );

    router.delete(
        COUPON_ROUTE_PATHS.CART_REMOVE,

        ...handlers.remove,
    );

    markRouteRegistered(
        router,

        'DELETE',

        COUPON_ROUTE_PATHS.CART_REMOVE,
    );

    return router;
}

/* =========================================================
   24. REGISTER EXISTING CHECKOUT COUPON ENDPOINT

   Intended for use inside checkout.routes.js.

   Replace the existing coupon validation
   route declaration when adopting this helper.

   Call before terminal fallback middleware.
========================================================= */

export function registerCheckoutCouponRoutes(
    router,

    options = {},
) {
    requireRouter(
        router,
    );

    const handlers =
        createCheckoutCouponRouteHandlers(
            options,
        );

    assertRouteNotRegistered(
        router,

        'POST',

        COUPON_ROUTE_PATHS.CHECKOUT_VALIDATE,
    );

    router.post(
        COUPON_ROUTE_PATHS.CHECKOUT_VALIDATE,

        ...handlers.validate,
    );

    markRouteRegistered(
        router,

        'POST',

        COUPON_ROUTE_PATHS.CHECKOUT_VALIDATE,
    );

    return router;
}

/* =========================================================
   25. ROUTE CAPABILITIES

   Describes intended route architecture.

   Does not assert that the owning routers
   have already registered these handlers.
========================================================= */

export const COUPON_ROUTE_CAPABILITIES =
    Object.freeze({
        standalonePublicRouter: false,

        standaloneCouponLookup: false,

        standaloneCouponListing: false,

        publicDiscountCalculation: false,

        cartCouponApplication: true,

        cartCouponRemoval: true,

        checkoutCouponValidation: true,

        customerCartSupport: true,

        guestCartSupport: true,

        guestAccessSubjectToConfiguration: true,

        trustedOwnershipRequired: true,

        validatedRequestRequired: true,

        privateResponseHeaders: true,

        globalCsrfProtectionRequired: true,

        globalRateLimitingRequired: true,

        independentCsrfMiddleware: false,

        independentRateLimiter: false,

        couponRemovalRequiresCouponsEnabled: false,

        publicCouponRedemption: false,

        publicCouponReversal: false,

        publicCouponReservation: false,

        publicTransactionPreparation: false,

        duplicateDirectRouteProtection: true,

        automaticCentralRouterRegistration: false,
    });

export function getCouponRouteCapabilities() {
    return {
        ...COUPON_ROUTE_CAPABILITIES,
    };
}

/* =========================================================
   26. DEFAULT EXPORT

   Reusable route composition utilities.

   This is not an Express router.

   Do not mount this object using app.use()
   or register it as a central API module.
========================================================= */

const couponsRoutes =
    Object.freeze({
        COUPON_ROUTE_OPERATIONS,

        COUPON_ROUTE_PATHS,

        COUPON_PUBLIC_ENDPOINTS,

        COUPON_ROUTE_ERROR_CODES,

        COUPON_ROUTE_CAPABILITIES,

        createCouponValidationContractMiddleware,

        createCouponRouteHandlers,

        createApplyCartCouponHandlers,

        createRemoveCartCouponHandlers,

        createValidateCheckoutCouponHandlers,

        createCartCouponRouteHandlers,

        createCheckoutCouponRouteHandlers,

        registerCartCouponRoutes,

        registerCheckoutCouponRoutes,

        getCouponRouteCapabilities,
    });

export default couponsRoutes;
