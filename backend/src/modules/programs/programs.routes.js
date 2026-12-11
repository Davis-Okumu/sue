import { Router } from 'express';

import {
    authConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    authenticate,
} from '../../middleware/authenticate.js';

import {
    getRateLimiter,
} from '../../middleware/rate-limit.js';

import {
    methodNotAllowed,
} from '../../middleware/not-found.js';

import {
    listProgramsController,
    getProgramCategoriesController,
    getProgramDeliveryFormatsController,
    getProgramBySlugController,
    getProgramByIdController,
    getRelatedProgramsController,
    getProgramAvailabilityController,
    registerProgramController,
    getMyProgramsController,
    getProgramRegistrationController,
    cancelProgramRegistrationController,
    initiateProgramPaymentController,
    getProgramPaymentStatusController,
} from './programs.controller.js';

/* =========================================================
   SUE — PROGRAMS ROUTES

   File:
   src/modules/programs/programs.routes.js

   Supported API namespaces:

   /api/v1/programs
   /api/v1/account/programs
   /api/v1/program-registrations

   Responsibilities:

   - Public program catalogue routes
   - Program categories
   - Program delivery formats
   - Program details
   - Related programs
   - Program availability
   - Customer program registration
   - Customer registration history
   - Registration cancellation
   - Program payment initiation
   - Program payment status
   - Customer authentication
   - Mutation rate limiting
   - HTTP method enforcement
   - Multiple router registration
========================================================= */

/* =========================================================
   ROUTER MOUNTING PATHS

   These paths must match the existing
   central API module definitions.

   Do not include /api/v1 here.

   The application supplies the API
   prefix automatically.
========================================================= */

export const PROGRAMS_MOUNT_PATHS =
    Object.freeze({
        PROGRAMS:
            '/programs',

        ACCOUNT_PROGRAMS:
            '/account/programs',

        PROGRAM_REGISTRATIONS:
            '/program-registrations',
    });

/* =========================================================
   RELATIVE ROUTE PATHS

   Each router is mounted separately.

   Route paths are relative to their
   corresponding mounting namespace.
========================================================= */

export const PROGRAMS_ROUTE_PATHS =
    Object.freeze({
        ROOT:
            '/',

        CATEGORIES:
            '/categories',

        DELIVERY_FORMATS:
            '/delivery-formats',

        PROGRAM_BY_ID:
            '/id/:id',

        PROGRAM_BY_SLUG:
            '/:slug',

        RELATED_PROGRAMS:
            '/:slug/related',

        PROGRAM_AVAILABILITY:
            '/:slug/availability',

        REGISTER_PROGRAM:
            '/:slug/register',

        MY_PROGRAMS:
            '/',

        REGISTRATION:
            '/:id',

        CANCEL_REGISTRATION:
            '/:id/cancel',

        REGISTRATION_PAYMENTS:
            '/:id/payments',

        REGISTRATION_PAYMENT_STATUS:
            '/:id/payment-status',
    });

/* =========================================================
   ROUTER INITIALIZATION

   Three independent Express routers
   prevent namespace collisions.
========================================================= */

export const programsRouter =
    Router();

export const accountProgramsRouter =
    Router();

export const programRegistrationsRouter =
    Router();

/* =========================================================
   RATE LIMITING

   General API rate limiting is already
   applied by app.js.

   Reuse the existing auth rate limiter
   for sensitive customer mutations.

   Dedicated program registration and
   payment limiters can be introduced
   later through rate-limit.js.

   Do not instantiate independent
   rate limiters for every request.
========================================================= */

const programsMutationRateLimiter =
    getRateLimiter('auth');

/* =========================================================
   CUSTOMER AUTHENTICATION FEATURE GUARD

   Public program browsing remains
   available independently of customer
   authentication.

   Protected operations require the
   authentication feature to be enabled.
========================================================= */

export function requireProgramsCustomerAuthEnabled(
    _req,
    _res,
    next,
) {
    if (!authConfig.enabled) {
        return next(
            ApiError.featureDisabled(
                'Customer program registration and account services are currently unavailable.',

                'PROGRAM_CUSTOMER_AUTH_DISABLED',
            ),
        );
    }

    return next();
}

/* =========================================================
   PRIVATE RESPONSE HEADERS

   Apply these headers before customer
   authentication so that protected
   error responses are also non-cacheable.
========================================================= */

export function preventPrivateProgramsCaching(
    _req,
    res,
    next,
) {
    res.set(
        'Cache-Control',
        'private, no-store',
    );

    res.set(
        'Pragma',
        'no-cache',
    );

    res.vary('Cookie');

    return next();
}

/* =========================================================
   PUBLIC AVAILABILITY CACHE CONTROL

   Program capacity and availability
   may change following registration
   or cancellation.
========================================================= */

export function preventAvailabilityCaching(
    _req,
    res,
    next,
) {
    res.set(
        'Cache-Control',
        'no-store',
    );

    return next();
}

/* =========================================================
   PROTECTED ROUTE MIDDLEWARE

   Authentication middleware resolves
   and verifies the customer session.

   It supplies req.customerId to the
   controller.

   Never trust a customer ID supplied
   through a URL, request body or query.
========================================================= */

const protectedProgramsMiddleware =
    Object.freeze([
        preventPrivateProgramsCaching,

        requireProgramsCustomerAuthEnabled,

        authenticate,
    ]);

/* =========================================================
   PROTECTED MUTATION MIDDLEWARE

   CSRF protection is applied globally
   by app.js before the API router.

   Do not disable or bypass that
   protection for these endpoints.

   Additional rate limiting protects
   registration, cancellation and
   payment initiation operations.
========================================================= */

const protectedProgramsMutationMiddleware =
    Object.freeze([
        preventPrivateProgramsCaching,

        requireProgramsCustomerAuthEnabled,

        programsMutationRateLimiter,

        authenticate,
    ]);

/* =========================================================
   NAMESPACE 1

   /api/v1/programs

   Public catalogue and customer
   program registration routes.
========================================================= */

/* =========================================================
   1. LIST PROGRAMS

   GET /api/v1/programs

   Public endpoint.

   Supports:
   - Search
   - Category filtering
   - Delivery format filtering
   - Price filtering
   - Featured programs
   - Sorting
   - Pagination

   Detailed input validation occurs
   inside the Programs controller.
========================================================= */

programsRouter
    .route(
        PROGRAMS_ROUTE_PATHS.ROOT,
    )
    .get(
        listProgramsController,
    )
    .all(
        methodNotAllowed([
            'GET',
            'HEAD',
        ]),
    );

/* =========================================================
   2. GET PROGRAM CATEGORIES

   GET /api/v1/programs/categories

   Public endpoint.

   Register static routes before
   dynamic /:slug routes.
========================================================= */

programsRouter
    .route(
        PROGRAMS_ROUTE_PATHS.CATEGORIES,
    )
    .get(
        getProgramCategoriesController,
    )
    .all(
        methodNotAllowed([
            'GET',
            'HEAD',
        ]),
    );

/* =========================================================
   3. GET PROGRAM DELIVERY FORMATS

   GET /api/v1/programs/delivery-formats

   Public endpoint.
========================================================= */

programsRouter
    .route(
        PROGRAMS_ROUTE_PATHS.DELIVERY_FORMATS,
    )
    .get(
        getProgramDeliveryFormatsController,
    )
    .all(
        methodNotAllowed([
            'GET',
            'HEAD',
        ]),
    );

/* =========================================================
   4. GET PROGRAM BY ID

   GET /api/v1/programs/id/:id

   Public endpoint.

   The controller validates the
   program identifier before invoking
   the Programs service.
========================================================= */

programsRouter
    .route(
        PROGRAMS_ROUTE_PATHS.PROGRAM_BY_ID,
    )
    .get(
        getProgramByIdController,
    )
    .all(
        methodNotAllowed([
            'GET',
            'HEAD',
        ]),
    );

/* =========================================================
   5. GET RELATED PROGRAMS

   GET /api/v1/programs/:slug/related

   Public endpoint.

   Supported query parameters are
   validated by the controller.
========================================================= */

programsRouter
    .route(
        PROGRAMS_ROUTE_PATHS.RELATED_PROGRAMS,
    )
    .get(
        getRelatedProgramsController,
    )
    .all(
        methodNotAllowed([
            'GET',
            'HEAD',
        ]),
    );

/* =========================================================
   6. GET PROGRAM AVAILABILITY

   GET /api/v1/programs/:slug/availability

   Public endpoint.

   Availability responses are not
   cached.

   Registration capacity must still
   be checked transactionally when
   creating a registration.
========================================================= */

programsRouter
    .route(
        PROGRAMS_ROUTE_PATHS.PROGRAM_AVAILABILITY,
    )
    .get(
        preventAvailabilityCaching,

        getProgramAvailabilityController,
    )
    .all(
        methodNotAllowed([
            'GET',
            'HEAD',
        ]),
    );

/* =========================================================
   7. REGISTER FOR A PROGRAM

   POST /api/v1/programs/:slug/register

   Protected endpoint.

   Requires:
   - Enabled customer authentication
   - Valid authenticated session
   - Global CSRF protection
   - Mutation rate limiting
   - Valid registration payload
   - Current policy versions
   - Registration eligibility
   - Available capacity

   Business rules remain in the
   Programs service.
========================================================= */

programsRouter
    .route(
        PROGRAMS_ROUTE_PATHS.REGISTER_PROGRAM,
    )
    .post(
        ...protectedProgramsMutationMiddleware,

        registerProgramController,
    )
    .all(
        methodNotAllowed([
            'POST',
        ]),
    );

/* =========================================================
   8. GET PROGRAM BY SLUG

   GET /api/v1/programs/:slug

   Public endpoint.

   Register this general dynamic
   route after static and more
   specific program routes.
========================================================= */

programsRouter
    .route(
        PROGRAMS_ROUTE_PATHS.PROGRAM_BY_SLUG,
    )
    .get(
        getProgramBySlugController,
    )
    .all(
        methodNotAllowed([
            'GET',
            'HEAD',
        ]),
    );

/* =========================================================
   NAMESPACE 2

   /api/v1/account/programs

   Customer-specific program history.
========================================================= */

/* =========================================================
   9. GET MY PROGRAM REGISTRATIONS

   GET /api/v1/account/programs

   Protected endpoint.

   The customer ID originates from
   the authenticated session.

   The Programs service must scope
   all returned registrations to
   the authenticated customer.
========================================================= */

accountProgramsRouter
    .route(
        PROGRAMS_ROUTE_PATHS.MY_PROGRAMS,
    )
    .get(
        ...protectedProgramsMiddleware,

        getMyProgramsController,
    )
    .all(
        methodNotAllowed([
            'GET',
            'HEAD',
        ]),
    );

/* =========================================================
   NAMESPACE 3

   /api/v1/program-registrations

   Individual customer registrations,
   cancellation and payment operations.
========================================================= */

/* =========================================================
   10. CANCEL PROGRAM REGISTRATION

   POST /api/v1/program-registrations/:id/cancel

   Protected endpoint.

   The service verifies:
   - Registration ownership
   - Registration status
   - Cancellation eligibility
   - Payment restrictions
   - Refund requirements
========================================================= */

programRegistrationsRouter
    .route(
        PROGRAMS_ROUTE_PATHS.CANCEL_REGISTRATION,
    )
    .post(
        ...protectedProgramsMutationMiddleware,

        cancelProgramRegistrationController,
    )
    .all(
        methodNotAllowed([
            'POST',
        ]),
    );

/* =========================================================
   11. INITIATE REGISTRATION PAYMENT

   POST /api/v1/program-registrations/:id/payments

   Protected endpoint.

   The route does not determine
   payment amounts or payment status.

   The Programs service remains
   responsible for:
   - Registration ownership
   - Payable amount
   - Currency
   - Payment eligibility
   - Sandbox restrictions
   - Duplicate payment prevention

   Live payment providers must not
   be enabled through this router.
========================================================= */

programRegistrationsRouter
    .route(
        PROGRAMS_ROUTE_PATHS.REGISTRATION_PAYMENTS,
    )
    .post(
        ...protectedProgramsMutationMiddleware,

        initiateProgramPaymentController,
    )
    .all(
        methodNotAllowed([
            'POST',
        ]),
    );

/* =========================================================
   12. GET REGISTRATION PAYMENT STATUS

   GET /api/v1/program-registrations/:id/payment-status

   Protected endpoint.

   Payment status is retrieved from
   the service after verifying
   registration ownership.

   The client cannot directly modify
   payment status.
========================================================= */

programRegistrationsRouter
    .route(
        PROGRAMS_ROUTE_PATHS.REGISTRATION_PAYMENT_STATUS,
    )
    .get(
        ...protectedProgramsMiddleware,

        getProgramPaymentStatusController,
    )
    .all(
        methodNotAllowed([
            'GET',
            'HEAD',
        ]),
    );

/* =========================================================
   13. GET INDIVIDUAL REGISTRATION

   GET /api/v1/program-registrations/:id

   Protected endpoint.

   Register this general identifier
   route after more specific routes.
========================================================= */

programRegistrationsRouter
    .route(
        PROGRAMS_ROUTE_PATHS.REGISTRATION,
    )
    .get(
        ...protectedProgramsMiddleware,

        getProgramRegistrationController,
    )
    .all(
        methodNotAllowed([
            'GET',
            'HEAD',
        ]),
    );

/* =========================================================
   PROGRAMS MODULE ROUTER REGISTRATION

   The existing central API router
   accepts either:

   1. A single Express router for
      the primary module path.

   2. An object containing separate
      routers for allowed mount paths.

   Programs requires the second
   registration format.

   The keys below must match the
   allowed mounting paths declared
   in src/routes/index.js.
========================================================= */

export const programsModuleRouters =
    Object.freeze({
        [PROGRAMS_MOUNT_PATHS.PROGRAMS]:
            programsRouter,

        [PROGRAMS_MOUNT_PATHS.ACCOUNT_PROGRAMS]:
            accountProgramsRouter,

        [PROGRAMS_MOUNT_PATHS.PROGRAM_REGISTRATIONS]:
            programRegistrationsRouter,
    });

/* =========================================================
   ROUTE INFORMATION

   Internal route inventory.

   This information is not exposed
   through a public API endpoint.
========================================================= */

export const PROGRAMS_ROUTE_DEFINITIONS =
    Object.freeze([
        Object.freeze({
            method: 'GET',

            path: '/programs',

            authenticationRequired: false,

            mutation: false,
        }),

        Object.freeze({
            method: 'GET',

            path: '/programs/categories',

            authenticationRequired: false,

            mutation: false,
        }),

        Object.freeze({
            method: 'GET',

            path: '/programs/delivery-formats',

            authenticationRequired: false,

            mutation: false,
        }),

        Object.freeze({
            method: 'GET',

            path: '/programs/id/:id',

            authenticationRequired: false,

            mutation: false,
        }),

        Object.freeze({
            method: 'GET',

            path: '/programs/:slug',

            authenticationRequired: false,

            mutation: false,
        }),

        Object.freeze({
            method: 'GET',

            path: '/programs/:slug/related',

            authenticationRequired: false,

            mutation: false,
        }),

        Object.freeze({
            method: 'GET',

            path: '/programs/:slug/availability',

            authenticationRequired: false,

            mutation: false,
        }),

        Object.freeze({
            method: 'POST',

            path: '/programs/:slug/register',

            authenticationRequired: true,

            mutation: true,
        }),

        Object.freeze({
            method: 'GET',

            path: '/account/programs',

            authenticationRequired: true,

            mutation: false,
        }),

        Object.freeze({
            method: 'GET',

            path: '/program-registrations/:id',

            authenticationRequired: true,

            mutation: false,
        }),

        Object.freeze({
            method: 'POST',

            path: '/program-registrations/:id/cancel',

            authenticationRequired: true,

            mutation: true,
        }),

        Object.freeze({
            method: 'POST',

            path: '/program-registrations/:id/payments',

            authenticationRequired: true,

            mutation: true,
        }),

        Object.freeze({
            method: 'GET',

            path: '/program-registrations/:id/payment-status',

            authenticationRequired: true,

            mutation: false,
        }),
    ]);

/* =========================================================
   ROUTER INFORMATION HELPERS
========================================================= */

export function getProgramsRouteDefinitions() {
    return PROGRAMS_ROUTE_DEFINITIONS.map(
        (definition) => ({
            ...definition,
        }),
    );
}

export function getProgramsRouteStatistics() {
    const definitions =
        PROGRAMS_ROUTE_DEFINITIONS;

    return {
        totalRoutes:
            definitions.length,

        publicRoutes:
            definitions.filter(
                (definition) =>
                    !definition.authenticationRequired,
            ).length,

        protectedRoutes:
            definitions.filter(
                (definition) =>
                    definition.authenticationRequired,
            ).length,

        readRoutes:
            definitions.filter(
                (definition) =>
                    !definition.mutation,
            ).length,

        mutationRoutes:
            definitions.filter(
                (definition) =>
                    definition.mutation,
            ).length,

        mountingPaths:
            Object.values(
                PROGRAMS_MOUNT_PATHS,
            ),
    };
}

/* =========================================================
   COMPATIBILITY EXPORTS
========================================================= */

export {
    programsRouter
    as publicProgramsRouter,

    accountProgramsRouter
    as customerProgramsRouter,

    programRegistrationsRouter
    as registrationsRouter,

    programsModuleRouters
    as programsRoutes,
};

/* =========================================================
   DEFAULT EXPORT

   IMPORTANT:

   Export the complete mounting map,
   not just programsRouter.

   This allows the central API router
   to register all three namespaces.
========================================================= */

export default programsModuleRouters;
