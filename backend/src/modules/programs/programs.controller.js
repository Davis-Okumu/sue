import {
    sendOk,
    sendCreated,
} from '../../utils/api-response.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    getCustomerProfile,
} from '../customers/customers.service.js';

import * as programsService from './programs.service.js';

import {
    validateListProgramsQuery,
    validateListCustomerRegistrationsQuery,
    validateProgramId,
    validateProgramSlug,
    validateProgramCustomerId,
    validateProgramRegistrationId,
    validateRelatedProgramsLimit,
    validateRegisterProgramBody,
    validateCancelProgramRegistrationBody,
    validateCreateRegistrationPaymentBody,
    formatProgramsValidationErrors,
} from './programs.validation.js';

/* =========================================================
   SUE — PROGRAMS CONTROLLER

   File:
   src/modules/programs/programs.controller.js

   Responsibilities:
   - HTTP request validation
   - Public program discovery
   - Program availability
   - Customer registration
   - Registration history
   - Registration cancellation
   - Sandbox payment initiation
   - Payment status retrieval
   - Authentication context
   - Policy version configuration
   - API response formatting
   - Centralized error forwarding
========================================================= */

/* =========================================================
   CONTROLLER CONFIGURATION
========================================================= */

export const PROGRAMS_CONTROLLER_CONFIG =
    Object.freeze({
        DEFAULT_RELATED_LIMIT:
            programsService.PROGRAMS_SERVICE_LIMITS
                .DEFAULT_RELATED_LIMIT,

        MAX_POLICY_VERSION_LENGTH: 50,

        TERMS_VERSION_ENV:
            'PROGRAMS_TERMS_VERSION',

        PRIVACY_POLICY_VERSION_ENV:
            'PROGRAMS_PRIVACY_POLICY_VERSION',
    });

/* =========================================================
   CONTROLLER ERROR
========================================================= */

export class ProgramsControllerError extends Error {
    constructor(
        message,
        statusCode = 500,
        code = 'PROGRAMS_CONTROLLER_ERROR',
        details = undefined,
    ) {
        super(message);

        this.name =
            'ProgramsControllerError';

        this.status = statusCode;

        this.statusCode = statusCode;

        this.code = code;

        this.details = details;

        this.isOperational =
            statusCode < 500;

        Error.captureStackTrace?.(
            this,
            ProgramsControllerError,
        );
    }
}

/* =========================================================
   GENERAL HELPERS
========================================================= */

function normalizeText(value) {
    if (
        value === undefined
        || value === null
    ) {
        return '';
    }

    return String(value).trim();
}

function isPlainObject(value) {
    if (
        !value
        || typeof value !== 'object'
        || Array.isArray(value)
    ) {
        return false;
    }

    const prototype =
        Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype
        || prototype === null
    );
}

function requireObject(
    value,
    field,
) {
    if (!isPlainObject(value)) {
        throw new ProgramsControllerError(
            `Invalid request ${field}.`,

            422,

            'VALIDATION_ERROR',

            [
                {
                    field,

                    message:
                        'An object is required.',
                },
            ],
        );
    }

    return value;
}

/* =========================================================
   REQUEST INPUT HELPERS

   Do not modify req.query.

   Express 5 exposes req.query through
   a getter rather than a writable
   request property.

   The controller validates input using
   the Programs validation functions.
========================================================= */

function getRequestParams(req) {
    return requireObject(
        req.params ?? {},

        'params',
    );
}

function getRequestQuery(req) {
    return requireObject(
        req.query ?? {},

        'query',
    );
}

function getRequestBody(req) {
    return requireObject(
        req.body ?? {},

        'body',
    );
}

/* =========================================================
   EMPTY REQUEST VALIDATION
========================================================= */

function assertEmptyObject(
    value,
    field,
) {
    const object =
        requireObject(value, field);

    const keys =
        Object.keys(object);

    if (keys.length > 0) {
        throw new ProgramsControllerError(
            `Unexpected request ${field} fields.`,

            422,

            'VALIDATION_ERROR',

            keys.map(
                (key) => ({
                    field: `${field}.${key}`,

                    message:
                        'This field is not supported.',
                }),
            ),
        );
    }
}

function assertEmptyQuery(req) {
    assertEmptyObject(
        getRequestQuery(req),

        'query',
    );
}

function assertEmptyBody(req) {
    assertEmptyObject(
        getRequestBody(req),

        'body',
    );
}

function assertAllowedParams(
    req,
    allowedFields,
) {
    const params =
        getRequestParams(req);

    const unexpectedFields =
        Object.keys(params).filter(
            (key) =>
                !allowedFields.includes(key),
        );

    if (unexpectedFields.length > 0) {
        throw new ProgramsControllerError(
            'Unexpected route parameters.',

            422,

            'VALIDATION_ERROR',

            unexpectedFields.map(
                (key) => ({
                    field: `params.${key}`,

                    message:
                        'This parameter is not supported.',
                }),
            ),
        );
    }

    return params;
}

/* =========================================================
   ERROR NORMALIZATION

   Preserve recognized API errors.

   Convert validation and Programs errors
   into the existing API error type where
   supported by its known factory methods.
========================================================= */

function createApiError(
    factory,
    message,
    code,
    details,
    originalError,
) {
    if (
        typeof ApiError[factory]
        !== 'function'
    ) {
        return originalError;
    }

    const error =
        ApiError[factory](
            message,
            code,
        );

    if (
        details !== undefined
        && error
        && typeof error === 'object'
        && Object.isExtensible(error)
    ) {
        error.details = details;
    }

    return error;
}

function normalizeControllerError(error) {
    if (error instanceof ApiError) {
        return error;
    }

    if (
        error?.name === 'ZodError'
        || Array.isArray(error?.issues)
    ) {
        const details =
            formatProgramsValidationErrors(
                error,
            );

        const validationError =
            new ProgramsControllerError(
                'Please review the submitted information.',

                422,

                'VALIDATION_ERROR',

                details,
            );

        return validationError;
    }

    const recognizedError =
        error instanceof ProgramsControllerError

        || error instanceof
        programsService.ProgramsServiceError;

    if (!recognizedError) {
        /*
         * Unexpected errors must be handled
         * by the global error middleware.
         *
         * Do not expose SQL errors, stack
         * traces or internal error messages.
         */

        return error;
    }

    const status =
        Number(
            error.statusCode
            ?? error.status
            ?? 500,
        );

    const message =
        error.message
        || 'The request could not be completed.';

    const code =
        error.code
        || 'PROGRAMS_ERROR';

    const details =
        error.details;

    switch (status) {
        case 400:
            return createApiError(
                'badRequest',
                message,
                code,
                details,
                error,
            );

        case 401:
            return createApiError(
                'unauthorized',
                message,
                code,
                details,
                error,
            );

        case 403:
            return createApiError(
                'forbidden',
                message,
                code,
                details,
                error,
            );

        case 404:
            return createApiError(
                'notFound',
                message,
                code,
                details,
                error,
            );

        case 409:
            return createApiError(
                'conflict',
                message,
                code,
                details,
                error,
            );

        default:
            /*
             * Preserve 422, 503 and other
             * statuses until the complete
             * ApiError constructor and
             * global error handler have
             * been verified.
             */

            return error;
    }
}

/* =========================================================
   CONTROLLER EXECUTION WRAPPER

   Every controller forwards errors
   to the centralized error handler.

   No duplicate error response envelopes
   are generated inside this module.
========================================================= */

function createController(handler) {
    return async function programsController(
        req,
        res,
        next,
    ) {
        try {
            return await handler(
                req,
                res,
            );
        } catch (error) {
            return next(
                normalizeControllerError(
                    error,
                ),
            );
        }
    };
}

/* =========================================================
   PRIVATE RESPONSE HEADERS

   Customer-specific registration and
   payment responses must not be cached
   by shared caches or browsers.
========================================================= */

function setPrivateResponseHeaders(res) {
    res.set(
        'Cache-Control',
        'private, no-store',
    );

    res.set(
        'Pragma',
        'no-cache',
    );

    res.vary('Cookie');
}

/* =========================================================
   AVAILABILITY RESPONSE HEADERS

   Program availability can change
   immediately after a registration.
========================================================= */

function setAvailabilityResponseHeaders(res) {
    res.set(
        'Cache-Control',
        'no-store',
    );
}

/* =========================================================
   AUTHENTICATED CUSTOMER ID

   req.customerId is established by
   the existing authentication middleware.

   Never obtain customer identity from:
   - req.body
   - req.query
   - req.params
   - Unverified request headers
========================================================= */

export function getAuthenticatedCustomerId(
    req,
) {
    const customerId =
        req.customerId;

    if (
        customerId === undefined
        || customerId === null
        || customerId === ''
    ) {
        throw new ProgramsControllerError(
            'Please sign in to continue.',

            401,

            'CUSTOMER_AUTHENTICATION_REQUIRED',
        );
    }

    return validateProgramCustomerId(
        customerId,
    );
}

/* =========================================================
   BASIC CUSTOMER CONTEXT

   Used by operations that only require
   authenticated customer ownership.
========================================================= */

function getAuthenticatedCustomerContext(
    req,
) {
    return {
        id:
            getAuthenticatedCustomerId(
                req,
            ),
    };
}

/* =========================================================
   REGISTRATION CUSTOMER CONTEXT

   Registration requires a complete
   trusted customer profile.

   Retrieve it using the existing
   Customers service.

   Age verification is not currently
   supported by the confirmed profile
   response. Do not infer verified age.
========================================================= */

export async function getRegistrationCustomerContext(
    req,
) {
    const customerId =
        getAuthenticatedCustomerId(
            req,
        );

    const result =
        await getCustomerProfile(
            customerId,
        );

    const customer =
        result?.customer ?? result;

    if (
        !customer
        || typeof customer !== 'object'
    ) {
        throw new ProgramsControllerError(
            'The customer profile could not be retrieved.',

            401,

            'CUSTOMER_PROFILE_UNAVAILABLE',
        );
    }

    const profileId =
        validateProgramCustomerId(
            customer.id,
        );

    if (
        profileId !== customerId
    ) {
        throw new ProgramsControllerError(
            'The customer profile could not be verified.',

            403,

            'CUSTOMER_IDENTITY_MISMATCH',
        );
    }

    const status =
        normalizeText(
            customer.status,
        ).toLowerCase();

    if (status !== 'active') {
        throw new ProgramsControllerError(
            'This customer account is currently unavailable.',

            403,

            'CUSTOMER_ACCOUNT_UNAVAILABLE',
        );
    }

    /*
     * Explicitly select only the profile
     * fields needed by the Programs service.
     *
     * Never forward password hashes,
     * authentication codes or sessions.
     */

    return {
        id: customerId,

        firstName:
            normalizeText(
                customer.firstName
                ?? customer.first_name,
            ),

        lastName:
            normalizeText(
                customer.lastName
                ?? customer.last_name,
            ),

        email:
            normalizeText(
                customer.email,
            ).toLowerCase(),

        phone:
            normalizeText(
                customer.phone
                ?? customer.phoneNumber
                ?? customer.phone_number,
            ),

        status,

        emailVerified:
            customer.emailVerified === true,

        phoneVerified:
            customer.phoneVerified === true,

        /*
         * No verified age or guardian
         * consent workflow is currently
         * connected.
         */

        ageVerified: false,

        dateOfBirth: null,
    };
}

/* =========================================================
   TRUSTED POLICY VERSION CONFIGURATION

   Temporary development integration.

   Expected policy versions originate
   from server-side configuration.

   Never use submitted policy versions
   as the expected policy versions.

   A future Legal module integration
   should replace this implementation
   with published legal document records.
========================================================= */

function normalizePolicyVersion(value) {
    const version =
        normalizeText(value);

    if (
        !version
        || version.length >
        PROGRAMS_CONTROLLER_CONFIG
            .MAX_POLICY_VERSION_LENGTH
    ) {
        return null;
    }

    return version;
}

export function getProgramPolicyContext() {
    const termsVersion =
        normalizePolicyVersion(
            process.env[
                PROGRAMS_CONTROLLER_CONFIG
                    .TERMS_VERSION_ENV
            ],
        );

    const privacyPolicyVersion =
        normalizePolicyVersion(
            process.env[
                PROGRAMS_CONTROLLER_CONFIG
                    .PRIVACY_POLICY_VERSION_ENV
            ],
        );

    if (
        !termsVersion
        || !privacyPolicyVersion
    ) {
        throw new ProgramsControllerError(
            'The current program registration policies are unavailable.',

            503,

            'PROGRAM_POLICIES_UNAVAILABLE',
        );
    }

    return {
        termsVersion,

        privacyPolicyVersion,
    };
}

/* =========================================================
   ROUTE PARAMETER VALIDATION
========================================================= */

function getProgramSlug(req) {
    const params =
        assertAllowedParams(
            req,

            ['slug'],
        );

    return validateProgramSlug(
        params.slug,
    );
}

function getProgramId(req) {
    const params =
        assertAllowedParams(
            req,

            ['id'],
        );

    return validateProgramId(
        params.id,
    );
}

function getRegistrationId(req) {
    const params =
        assertAllowedParams(
            req,

            ['id'],
        );

    return validateProgramRegistrationId(
        params.id,
    );
}

/* =========================================================
   RELATED PROGRAMS QUERY VALIDATION

   Supported:
   ?limit=4

   Compatibility alias:
   ?pageSize=4
========================================================= */

function getRelatedProgramsLimit(req) {
    const query =
        getRequestQuery(req);

    const allowedFields = [
        'limit',
        'pageSize',
    ];

    const unexpectedFields =
        Object.keys(query).filter(
            (key) =>
                !allowedFields.includes(key),
        );

    if (unexpectedFields.length > 0) {
        throw new ProgramsControllerError(
            'Unsupported related program filters.',

            422,

            'VALIDATION_ERROR',

            unexpectedFields.map(
                (key) => ({
                    field: `query.${key}`,

                    message:
                        'This filter is not supported.',
                }),
            ),
        );
    }

    const hasLimit =
        Object.hasOwn(
            query,
            'limit',
        );

    const hasPageSize =
        Object.hasOwn(
            query,
            'pageSize',
        );

    if (
        hasLimit
        && hasPageSize
    ) {
        const limit =
            validateRelatedProgramsLimit(
                query.limit,
            );

        const pageSize =
            validateRelatedProgramsLimit(
                query.pageSize,
            );

        if (limit !== pageSize) {
            throw new ProgramsControllerError(
                'Conflicting related program limits.',

                422,

                'VALIDATION_ERROR',

                [
                    {
                        field: 'query.limit',

                        message:
                            'limit and pageSize must match.',
                    },
                ],
            );
        }

        return limit;
    }

    return validateRelatedProgramsLimit(
        query.limit
        ?? query.pageSize
        ?? PROGRAMS_CONTROLLER_CONFIG
            .DEFAULT_RELATED_LIMIT,
    );
}

/* =========================================================
   RESPONSE INTEGRITY HELPERS
========================================================= */

function requireResponseEntity(
    entity,
    code,
) {
    if (
        !entity
        || typeof entity !== 'object'
        || Array.isArray(entity)
    ) {
        throw new ProgramsControllerError(
            'The requested operation returned an invalid response.',

            500,

            code,
        );
    }

    return entity;
}

function requireResponseCollection(
    items,
    code,
) {
    if (!Array.isArray(items)) {
        throw new ProgramsControllerError(
            'The requested operation returned an invalid collection.',

            500,

            code,
        );
    }

    return items;
}

function requirePaginatedResponse(
    result,
    code,
) {
    if (
        !result
        || !Array.isArray(result.items)
        || !result.pagination
        || typeof result.pagination
        !== 'object'
    ) {
        throw new ProgramsControllerError(
            'The requested operation returned invalid pagination information.',

            500,

            code,
        );
    }

    return {
        items: result.items,

        pagination:
            result.pagination,

        isMock: false,
    };
}

/* =========================================================
   1. LIST PUBLIC PROGRAMS

   GET /api/v1/programs

   Public endpoint.

   Supports validated catalogue filters,
   sorting and pagination.
========================================================= */

export const listProgramsController =
    createController(
        async (req, res) => {
            assertAllowedParams(
                req,
                [],
            );

            assertEmptyBody(req);

            const query =
                validateListProgramsQuery(
                    getRequestQuery(req),
                );

            const result =
                await programsService.getPrograms(
                    query,
                );

            const response =
                requirePaginatedResponse(
                    result,

                    'INVALID_PROGRAMS_RESPONSE',
                );

            return sendOk(
                res,
                response,
            );
        },
    );

/* =========================================================
   2. GET PROGRAM CATEGORIES

   GET /api/v1/programs/categories

   Public endpoint.
========================================================= */

export const getProgramCategoriesController =
    createController(
        async (req, res) => {
            assertAllowedParams(
                req,
                [],
            );

            assertEmptyQuery(req);

            assertEmptyBody(req);

            const result =
                await programsService
                    .getProgramCategories();

            const categories =
                requireResponseCollection(
                    result,

                    'INVALID_PROGRAM_CATEGORIES_RESPONSE',
                );

            return sendOk(
                res,
                {
                    categories,
                },
            );
        },
    );

/* =========================================================
   3. GET PROGRAM DELIVERY FORMATS

   GET /api/v1/programs/delivery-formats

   Public endpoint.
========================================================= */

export const getProgramDeliveryFormatsController =
    createController(
        async (req, res) => {
            assertAllowedParams(
                req,
                [],
            );

            assertEmptyQuery(req);

            assertEmptyBody(req);

            const result =
                await programsService
                    .getProgramDeliveryFormats();

            const deliveryFormats =
                requireResponseCollection(
                    result,

                    'INVALID_PROGRAM_DELIVERY_FORMATS_RESPONSE',
                );

            return sendOk(
                res,
                {
                    deliveryFormats,
                },
            );
        },
    );

/* =========================================================
   4. GET PROGRAM BY SLUG

   GET /api/v1/programs/:slug

   Public endpoint.
========================================================= */

export const getProgramBySlugController =
    createController(
        async (req, res) => {
            assertEmptyQuery(req);

            assertEmptyBody(req);

            const slug =
                getProgramSlug(req);

            const result =
                await programsService
                    .getProgramBySlug(
                        slug,
                    );

            const program =
                requireResponseEntity(
                    result,

                    'INVALID_PROGRAM_RESPONSE',
                );

            return sendOk(
                res,
                {
                    program,
                },
            );
        },
    );

/* =========================================================
   5. GET PROGRAM BY ID

   GET /api/v1/programs/id/:id

   Public endpoint.
========================================================= */

export const getProgramByIdController =
    createController(
        async (req, res) => {
            assertEmptyQuery(req);

            assertEmptyBody(req);

            const id =
                getProgramId(req);

            const result =
                await programsService
                    .getProgramById(
                        id,
                    );

            const program =
                requireResponseEntity(
                    result,

                    'INVALID_PROGRAM_RESPONSE',
                );

            return sendOk(
                res,
                {
                    program,
                },
            );
        },
    );

/* =========================================================
   6. GET RELATED PROGRAMS

   GET /api/v1/programs/:slug/related

   Public endpoint.
========================================================= */

export const getRelatedProgramsController =
    createController(
        async (req, res) => {
            assertEmptyBody(req);

            const slug =
                getProgramSlug(req);

            const limit =
                getRelatedProgramsLimit(
                    req,
                );

            const result =
                await programsService
                    .getRelatedPrograms(
                        slug,

                        limit,
                    );

            const programs =
                requireResponseCollection(
                    result,

                    'INVALID_RELATED_PROGRAMS_RESPONSE',
                );

            return sendOk(
                res,
                {
                    programs,
                },
            );
        },
    );

/* =========================================================
   7. GET PROGRAM AVAILABILITY

   GET /api/v1/programs/:slug/availability

   Public endpoint.

   Availability is informational.
   Final registration eligibility and
   capacity must be checked again inside
   the registration operation.
========================================================= */

export const getProgramAvailabilityController =
    createController(
        async (req, res) => {
            setAvailabilityResponseHeaders(
                res,
            );

            assertEmptyQuery(req);

            assertEmptyBody(req);

            const slug =
                getProgramSlug(req);

            const result =
                await programsService
                    .getProgramAvailability(
                        slug,
                    );

            const availability =
                requireResponseEntity(
                    result,

                    'INVALID_PROGRAM_AVAILABILITY_RESPONSE',
                );

            return sendOk(
                res,
                {
                    availability,
                },
            );
        },
    );

/* =========================================================
   8. REGISTER FOR PROGRAM

   POST /api/v1/programs/:slug/register

   Protected endpoint.

   Requires:
   - Customer authentication
   - CSRF protection
   - Valid registration payload
   - Trusted customer profile
   - Current policy versions

   The service enforces eligibility
   and production consent restrictions.
========================================================= */

export const registerProgramController =
    createController(
        async (req, res) => {
            setPrivateResponseHeaders(
                res,
            );

            getAuthenticatedCustomerId(
                req,
            );

            assertEmptyQuery(req);

            const slug =
                getProgramSlug(req);

            const payload =
                validateRegisterProgramBody(
                    getRequestBody(req),
                );

            const policyContext =
                getProgramPolicyContext();

            const customer =
                await getRegistrationCustomerContext(
                    req,
                );

            const result =
                await programsService
                    .registerProgram(
                        slug,

                        customer,

                        payload,

                        policyContext,
                    );

            const registration =
                requireResponseEntity(
                    result,

                    'INVALID_PROGRAM_REGISTRATION_RESPONSE',
                );

            return sendCreated(
                res,
                {
                    registration,
                },
            );
        },
    );

/* =========================================================
   9. GET CUSTOMER PROGRAM REGISTRATIONS

   GET /api/v1/account/programs

   Protected endpoint.

   Customer identity is obtained only
   from authentication middleware.
========================================================= */

export const getMyProgramsController =
    createController(
        async (req, res) => {
            setPrivateResponseHeaders(
                res,
            );

            const customer =
                getAuthenticatedCustomerContext(
                    req,
                );

            assertAllowedParams(
                req,
                [],
            );

            assertEmptyBody(req);

            const query =
                validateListCustomerRegistrationsQuery(
                    getRequestQuery(req),
                );

            const result =
                await programsService
                    .getMyPrograms(
                        customer,

                        query,
                    );

            const response =
                requirePaginatedResponse(
                    result,

                    'INVALID_CUSTOMER_PROGRAMS_RESPONSE',
                );

            return sendOk(
                res,

                response,
            );
        },
    );

/* =========================================================
   10. GET INDIVIDUAL REGISTRATION

   GET /api/v1/program-registrations/:id

   Protected endpoint.

   The service performs a customer-scoped
   registration lookup.
========================================================= */

export const getProgramRegistrationController =
    createController(
        async (req, res) => {
            setPrivateResponseHeaders(
                res,
            );

            const customer =
                getAuthenticatedCustomerContext(
                    req,
                );

            assertEmptyQuery(req);

            assertEmptyBody(req);

            const id =
                getRegistrationId(
                    req,
                );

            const result =
                await programsService
                    .getProgramRegistration(
                        id,

                        customer,
                    );

            const registration =
                requireResponseEntity(
                    result,

                    'INVALID_PROGRAM_REGISTRATION_RESPONSE',
                );

            return sendOk(
                res,
                {
                    registration,
                },
            );
        },
    );

/* =========================================================
   11. CANCEL PROGRAM REGISTRATION

   POST /api/v1/program-registrations/:id/cancel

   Protected endpoint.

   Requires:
   - Customer authentication
   - CSRF protection
   - Registration ownership
   - Valid cancellation state

   Unsupported cancellation reasons
   and refund requirements are handled
   by the Programs service.
========================================================= */

export const cancelProgramRegistrationController =
    createController(
        async (req, res) => {
            setPrivateResponseHeaders(
                res,
            );

            const customer =
                getAuthenticatedCustomerContext(
                    req,
                );

            assertEmptyQuery(req);

            const id =
                getRegistrationId(
                    req,
                );

            const payload =
                validateCancelProgramRegistrationBody(
                    getRequestBody(req),
                );

            const result =
                await programsService
                    .cancelProgramRegistration(
                        id,

                        customer,

                        payload,
                    );

            const registration =
                requireResponseEntity(
                    result,

                    'INVALID_PROGRAM_CANCELLATION_RESPONSE',
                );

            return sendOk(
                res,
                {
                    registration,
                },
            );
        },
    );

/* =========================================================
   12. INITIATE PROGRAM PAYMENT

   POST /api/v1/program-registrations/:id/payments

   Protected endpoint.

   Current implementation supports
   simulated sandbox payments only.

   The controller never determines
   the payable amount from req.body.

   The service obtains the amount
   from the registration record.
========================================================= */

export const initiateProgramPaymentController =
    createController(
        async (req, res) => {
            setPrivateResponseHeaders(
                res,
            );

            const customer =
                getAuthenticatedCustomerContext(
                    req,
                );

            assertEmptyQuery(req);

            const id =
                getRegistrationId(
                    req,
                );

            const payload =
                validateCreateRegistrationPaymentBody(
                    getRequestBody(req),
                );

            const result =
                await programsService
                    .initiateProgramPayment(
                        id,

                        customer,

                        payload,
                    );

            const payment =
                requireResponseEntity(
                    result,

                    'INVALID_PROGRAM_PAYMENT_RESPONSE',
                );

            return sendCreated(
                res,
                {
                    payment,
                },
            );
        },
    );

/* =========================================================
   13. GET PROGRAM PAYMENT STATUS

   GET /api/v1/program-registrations/:id/payment-status

   Protected endpoint.

   The service verifies registration
   ownership before retrieving payment
   information.
========================================================= */

export const getProgramPaymentStatusController =
    createController(
        async (req, res) => {
            setPrivateResponseHeaders(
                res,
            );

            const customer =
                getAuthenticatedCustomerContext(
                    req,
                );

            assertEmptyQuery(req);

            assertEmptyBody(req);

            const id =
                getRegistrationId(
                    req,
                );

            const result =
                await programsService
                    .getProgramPaymentStatus(
                        id,

                        customer,
                    );

            const payment =
                requireResponseEntity(
                    result,

                    'INVALID_PROGRAM_PAYMENT_STATUS_RESPONSE',
                );

            return sendOk(
                res,
                {
                    payment,
                },
            );
        },
    );

/* =========================================================
   COMPATIBILITY ALIASES
========================================================= */

export {
    listProgramsController
    as getProgramsController,

    listProgramsController
    as listPublicProgramsController,

    getProgramBySlugController
    as getProgramController,

    getProgramCategoriesController
    as listProgramCategoriesController,

    getProgramDeliveryFormatsController
    as listProgramDeliveryFormatsController,

    getRelatedProgramsController
    as listRelatedProgramsController,

    registerProgramController
    as registerForProgramController,

    registerProgramController
    as createProgramRegistrationController,

    getMyProgramsController
    as getMyProgramRegistrationsController,

    getMyProgramsController
    as listCustomerRegistrationsController,

    getProgramRegistrationController
    as getRegistrationController,

    cancelProgramRegistrationController
    as cancelRegistrationController,

    initiateProgramPaymentController
    as createProgramPaymentController,

    initiateProgramPaymentController
    as createRegistrationPaymentController,

    getProgramPaymentStatusController
    as getRegistrationPaymentStatusController,
};

/* =========================================================
   DEFAULT CONTROLLER EXPORT
========================================================= */

const programsController = Object.freeze({
    PROGRAMS_CONTROLLER_CONFIG,

    /* -------------------------------------------------
       PUBLIC PROGRAMS
    ------------------------------------------------- */

    listProgramsController,

    getProgramCategoriesController,

    getProgramDeliveryFormatsController,

    getProgramBySlugController,

    getProgramByIdController,

    getRelatedProgramsController,

    getProgramAvailabilityController,

    /* -------------------------------------------------
       CUSTOMER REGISTRATIONS
    ------------------------------------------------- */

    registerProgramController,

    getMyProgramsController,

    getProgramRegistrationController,

    cancelProgramRegistrationController,

    /* -------------------------------------------------
       PROGRAM PAYMENTS
    ------------------------------------------------- */

    initiateProgramPaymentController,

    getProgramPaymentStatusController,

    /* -------------------------------------------------
       CUSTOMER AND POLICY CONTEXT
    ------------------------------------------------- */

    getAuthenticatedCustomerId,

    getRegistrationCustomerContext,

    getProgramPolicyContext,

    /* -------------------------------------------------
       COMPATIBILITY ALIASES
    ------------------------------------------------- */

    getProgramsController:
        listProgramsController,

    listPublicProgramsController:
        listProgramsController,

    getProgramController:
        getProgramBySlugController,

    listProgramCategoriesController:
        getProgramCategoriesController,

    listProgramDeliveryFormatsController:
        getProgramDeliveryFormatsController,

    listRelatedProgramsController:
        getRelatedProgramsController,

    registerForProgramController:
        registerProgramController,

    createProgramRegistrationController:
        registerProgramController,

    getMyProgramRegistrationsController:
        getMyProgramsController,

    listCustomerRegistrationsController:
        getMyProgramsController,

    getRegistrationController:
        getProgramRegistrationController,

    cancelRegistrationController:
        cancelProgramRegistrationController,

    createProgramPaymentController:
        initiateProgramPaymentController,

    createRegistrationPaymentController:
        initiateProgramPaymentController,

    getRegistrationPaymentStatusController:
        getProgramPaymentStatusController,
});

export default programsController;
