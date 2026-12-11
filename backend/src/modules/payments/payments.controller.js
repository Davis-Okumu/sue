import {
    sendOk,
} from '../../utils/api-response.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    isCustomerAuthenticated,
} from '../../middleware/authenticate.js';

import * as paymentsService
    from './payments.service.js';

import * as paymentsValidation
    from './payments.validation.js';

/* =========================================================
   SUE — PAYMENTS CONTROLLER

   File:
   src/modules/payments/payments.controller.js

   Responsibilities:
   - HTTP request orchestration
   - Validated request retrieval
   - Authentication enforcement
   - Idempotency key forwarding
   - Public response serialization
   - Private response cache protection
   - Centralized error forwarding

   Public operations:
   - Payment configuration
   - Payment methods
   - Payment initiation
   - Payment details
   - Payment status
   - Order payment history
   - Payment retry
   - Payment cancellation

   Restrictions:
   - No direct database queries.
   - No direct provider calls.
   - No sandbox mutation endpoints.
   - No public reconciliation endpoints.
   - No program payment endpoints.
   - No fabricated payment confirmations.
   - No client-controlled customer identity.
========================================================= */

/* =========================================================
   CONTROLLER ERROR CODES
========================================================= */

export const PAYMENT_CONTROLLER_ERROR_CODES =
    Object.freeze({
        AUTH_REQUIRED:
            'AUTH_REQUIRED',

        VALIDATED_REQUEST_REQUIRED:
            'VALIDATED_PAYMENT_REQUEST_REQUIRED',

        INVALID_VALIDATED_REQUEST:
            'INVALID_VALIDATED_PAYMENT_REQUEST',

        INVALID_VALIDATION_OPERATION:
            'INVALID_PAYMENT_VALIDATION_OPERATION',

        VALIDATION_CONTRACT_MISMATCH:
            'PAYMENT_VALIDATION_CONTRACT_MISMATCH',

        INVALID_SERVICE_RESPONSE:
            'INVALID_PAYMENT_SERVICE_RESPONSE',

        INVALID_PAYMENT_IDENTIFIER:
            'INVALID_PAYMENT_IDENTIFIER',

        INVALID_ORDER_IDENTIFIER:
            'INVALID_ORDER_IDENTIFIER',

        IDEMPOTENCY_KEY_REQUIRED:
            'PAYMENT_IDEMPOTENCY_KEY_REQUIRED',

        IDEMPOTENCY_KEY_MISMATCH:
            'PAYMENT_IDEMPOTENCY_KEY_MISMATCH',

        UNSUPPORTED_PAYMENT_RESPONSE:
            'UNSUPPORTED_PAYMENT_RESPONSE',

        SANDBOX_RESPONSE_REJECTED:
            'SANDBOX_PAYMENT_RESPONSE_REJECTED',

        SETTLEMENT_RESPONSE_REJECTED:
            'UNVERIFIED_PAYMENT_SETTLEMENT_REJECTED',

        LIVE_PAYMENTS_UNAVAILABLE:
            'LIVE_PAYMENTS_UNAVAILABLE',

        PAYMENT_RETRY_UNAVAILABLE:
            'PAYMENT_RETRY_UNAVAILABLE',

        PAYMENT_CANCELLATION_UNAVAILABLE:
            'PAYMENT_CANCELLATION_UNAVAILABLE',
    });

/* =========================================================
   CONTROLLER OPERATIONS

   These are controller-level identifiers.

   Validation operation values are resolved
   from payments.validation.js separately.
========================================================= */

export const PAYMENT_CONTROLLER_OPERATIONS =
    Object.freeze({
        CONFIG:
            'config',

        METHODS:
            'methods',

        INITIATE:
            'initiate',

        DETAILS:
            'details',

        STATUS:
            'status',

        ORDER_PAYMENTS:
            'orderPayments',

        RETRY:
            'retry',

        CANCEL:
            'cancel',
    });

/* =========================================================
   CONTROLLER CONFIGURATION
========================================================= */

export const PAYMENT_CONTROLLER_CONFIG =
    Object.freeze({
        VALIDATED_REQUEST_PROPERTY:
            'validatedPaymentRequest',

        IDEMPOTENCY_HEADER:
            'Idempotency-Key',

        DEFAULT_CURRENCY:
            'KES',

        MAX_REFERENCE_LENGTH:
            100,

        MAX_UNSIGNED_BIGINT:
            '18446744073709551615',

        PUBLIC_SANDBOX_OPERATIONS:
            false,

        PUBLIC_RECONCILIATION_OPERATIONS:
            false,

        PUBLIC_PROGRAM_PAYMENT_OPERATIONS:
            false,

        PUBLIC_PROVIDER_CALLBACK_OPERATIONS:
            false,

        LIVE_PAYMENT_MUTATIONS:
            false,

        PRIVATE_NO_STORE:
            true,
    });

/* =========================================================
   VALIDATION OPERATION MAPPING

   Provisional mapping to the Step 31.2
   validation operation export.

   Exact enum keys must be confirmed against
   the locally saved validation file.

   Missing mappings fail closed.
========================================================= */

const VALIDATION_OPERATION_KEYS =
    Object.freeze({
        [PAYMENT_CONTROLLER_OPERATIONS.CONFIG]:
            'CONFIG',

        [PAYMENT_CONTROLLER_OPERATIONS.METHODS]:
            'METHODS',

        [PAYMENT_CONTROLLER_OPERATIONS.INITIATE]:
            'INITIATE',

        [PAYMENT_CONTROLLER_OPERATIONS.DETAILS]:
            'DETAILS',

        [PAYMENT_CONTROLLER_OPERATIONS.STATUS]:
            'STATUS',

        [PAYMENT_CONTROLLER_OPERATIONS.ORDER_PAYMENTS]:
            'ORDER_PAYMENTS',

        [PAYMENT_CONTROLLER_OPERATIONS.RETRY]:
            'RETRY',

        [PAYMENT_CONTROLLER_OPERATIONS.CANCEL]:
            'CANCEL',
    });

/* =========================================================
   PUBLIC PAYMENT METHODS
========================================================= */

const PUBLIC_PAYMENT_METHODS =
    Object.freeze([
        'mpesa',

        'card',

        'cash_on_delivery',
    ]);

/* =========================================================
   PUBLIC PAYMENT STATUSES
========================================================= */

const PUBLIC_PAYMENT_STATUSES =
    Object.freeze([
        'unpaid',

        'initiated',

        'pending',

        'processing',

        'authorized',

        'paid',

        'failed',

        'cancelled',

        'expired',

        'partially_refunded',

        'refunded',
    ]);

/* =========================================================
   DATABASE PAYMENT RECORD STATUSES
========================================================= */

const PAYMENT_RECORD_STATUSES =
    Object.freeze([
        'pending',

        'completed',

        'failed',

        'cancelled',

        'refunded',
    ]);

/* =========================================================
   CONTROLLER ERROR
========================================================= */

export class PaymentControllerError extends ApiError {
    constructor(
        message,

        code =
        PAYMENT_CONTROLLER_ERROR_CODES
            .INVALID_SERVICE_RESPONSE,

        statusCode = 500,

        details = null,
    ) {
        super(
            statusCode,

            message,

            {
                code,

                details,

                isOperational:
                    statusCode < 500
                    || statusCode === 503,

                expose:
                    statusCode < 500
                    || statusCode === 503,
            },
        );

        this.name =
            'PaymentControllerError';
    }
}

/* =========================================================
   CONTROLLER ERROR HELPER
========================================================= */

function controllerError(
    message,

    code,

    statusCode = 500,

    details = null,
) {
    return new PaymentControllerError(
        message,

        code,

        statusCode,

        details,
    );
}

/* =========================================================
   GENERIC OBJECT CHECK
========================================================= */

function isObject(value) {
    return (
        value !== null

        && typeof value === 'object'

        && !Array.isArray(value)
    );
}

/* =========================================================
   REQUIRE SERVICE RESPONSE OBJECT
========================================================= */

function requireServiceObject(
    value,
) {
    if (
        !isObject(value)
    ) {
        throw controllerError(
            'The payment service returned an invalid response.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    return value;
}

/* =========================================================
   PRIVATE PAYMENT RESPONSE HEADERS

   Apply before authentication and validation
   in the routes file so that error responses
   also receive these cache restrictions.
========================================================= */

export function applyPaymentResponseHeaders(
    res,
) {
    res.setHeader(
        'Cache-Control',

        'private, no-store, no-cache, must-revalidate, max-age=0',
    );

    res.setHeader(
        'Pragma',

        'no-cache',
    );

    res.setHeader(
        'Expires',

        '0',
    );

    res.vary(
        'Cookie',
    );

    res.vary(
        'Authorization',
    );

    return res;
}

/* =========================================================
   RESPONSE HEADER MIDDLEWARE
========================================================= */

export function paymentResponseHeaders(
    _req,

    res,

    next,
) {
    try {
        applyPaymentResponseHeaders(
            res,
        );

        return next();
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   REQUIRE AUTHENTICATED PAYMENT CUSTOMER

   The authentication middleware must have
   resolved and verified the customer.

   A body or query customerId is never
   accepted as proof of identity.
========================================================= */

export function requireAuthenticatedPaymentCustomer(
    req,
) {
    if (
        !isCustomerAuthenticated(req)
    ) {
        throw controllerError(
            'Please sign in to continue.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .AUTH_REQUIRED,

            401,
        );
    }

    return true;
}

/* =========================================================
   RESOLVE VALIDATION OPERATION
========================================================= */

export function resolvePaymentValidationOperation(
    operation,
) {
    const key =
        VALIDATION_OPERATION_KEYS[
            operation
        ];

    if (!key) {
        throw controllerError(
            'The payment controller operation is invalid.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_VALIDATION_OPERATION,

            500,
        );
    }

    const operations =
        paymentsValidation
            .PAYMENT_VALIDATION_OPERATIONS;

    if (
        !isObject(operations)

        || typeof operations[key]
        !== 'string'

        || !operations[key].trim()
    ) {
        throw controllerError(
            'The payment validation integration is unavailable.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .VALIDATION_CONTRACT_MISMATCH,

            503,
        );
    }

    return operations[key];
}

/* =========================================================
   GET VALIDATED PAYMENT REQUEST

   Never fall back to:
   - req.body
   - req.params
   - req.query

   Only data produced by the validation
   middleware is accepted.
========================================================= */

export function getValidatedPaymentRequest(
    req,

    operation,
) {
    const validationOperation =
        resolvePaymentValidationOperation(
            operation,
        );

    const accessor =
        paymentsValidation
            .requireValidatedPaymentRequest;

    if (
        typeof accessor !== 'function'
    ) {
        throw controllerError(
            'The payment request validation integration is unavailable.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .VALIDATION_CONTRACT_MISMATCH,

            503,
        );
    }

    const validated =
        accessor(
            req,

            validationOperation,
        );

    if (
        !isObject(validated)
    ) {
        throw controllerError(
            'A validated payment request is required.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .VALIDATED_REQUEST_REQUIRED,

            500,
        );
    }

    if (
        validated.operation !== undefined

        && validated.operation
        !== validationOperation
    ) {
        throw controllerError(
            'The validated payment operation does not match the controller.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_VALIDATION_OPERATION,

            500,
        );
    }

    return validated;
}

/* =========================================================
   GET VALIDATED REQUEST SECTION
========================================================= */

function requireValidatedSection(
    validated,

    section,
) {
    const value =
        validated[section];

    if (
        !isObject(value)
    ) {
        throw controllerError(
            'The validated payment request is incomplete.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_VALIDATED_REQUEST,

            500,
        );
    }

    return value;
}

/* =========================================================
   VALIDATED QUERY
========================================================= */

function getValidatedQuery(
    validated,
) {
    return requireValidatedSection(
        validated,

        'query',
    );
}

/* =========================================================
   VALIDATED BODY
========================================================= */

function getValidatedBody(
    validated,
) {
    return requireValidatedSection(
        validated,

        'body',
    );
}

/* =========================================================
   VALIDATED PARAMETERS
========================================================= */

function getValidatedParams(
    validated,
) {
    return requireValidatedSection(
        validated,

        'params',
    );
}

/* =========================================================
   NORMALIZE POSITIVE DATABASE IDENTIFIER

   BIGINT identifiers are preserved as
   strings to prevent precision loss.
========================================================= */

function normalizeIdentifier(
    value,
) {
    if (
        typeof value === 'number'

        && !Number.isSafeInteger(value)
    ) {
        throw controllerError(
            'The payment identifier is invalid.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_PAYMENT_IDENTIFIER,

            500,
        );
    }

    if (
        ![
            'string',

            'number',

            'bigint',
        ].includes(typeof value)
    ) {
        throw controllerError(
            'The payment identifier is invalid.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_PAYMENT_IDENTIFIER,

            500,
        );
    }

    const normalized =
        String(value);

    if (
        !/^[1-9]\d{0,19}$/.test(
            normalized,
        )

        || BigInt(normalized)
        > BigInt(
            PAYMENT_CONTROLLER_CONFIG
                .MAX_UNSIGNED_BIGINT,
        )
    ) {
        throw controllerError(
            'The payment identifier is invalid.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_PAYMENT_IDENTIFIER,

            500,
        );
    }

    return normalized;
}

/* =========================================================
   NORMALIZE REFERENCE

   Used for payment references and
   order numbers already validated
   by the validation layer.
========================================================= */

function normalizeReference(
    value,

    maximumLength =
    PAYMENT_CONTROLLER_CONFIG
        .MAX_REFERENCE_LENGTH,
) {
    if (
        typeof value !== 'string'

        || !value.trim()

        || value.length > maximumLength

        || /[\u0000-\u001f\u007f]/.test(value)
    ) {
        throw controllerError(
            'The payment reference is invalid.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    return value.trim();
}

/* =========================================================
   EXTRACT TRANSFORMED PAYMENT SELECTION

   Expected validation output:

   { paymentId: '123' }

   OR

   { paymentReference: 'SUEPAY-...' }

   Raw route parameter "id" is not accepted.
========================================================= */

export function getValidatedPaymentSelection(
    validated,
) {
    const params =
        getValidatedParams(
            validated,
        );

    const hasPaymentId =
        params.paymentId !== undefined

        && params.paymentId !== null;

    const hasPaymentReference =
        params.paymentReference !== undefined

        && params.paymentReference !== null;

    if (
        hasPaymentId
        === hasPaymentReference
    ) {
        throw controllerError(
            'Exactly one validated payment identifier is required.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_PAYMENT_IDENTIFIER,

            500,
        );
    }

    if (hasPaymentId) {
        return {
            paymentId:
                normalizeIdentifier(
                    params.paymentId,
                ),
        };
    }

    return {
        paymentReference:
            normalizeReference(
                params.paymentReference,
            ),
    };
}

/* =========================================================
   EXTRACT TRANSFORMED ORDER SELECTION

   Expected validation output:

   { orderId: '123' }

   OR

   { orderNumber: 'SUE-...' }
========================================================= */

export function getValidatedOrderSelection(
    validated,
) {
    const params =
        getValidatedParams(
            validated,
        );

    const hasOrderId =
        params.orderId !== undefined

        && params.orderId !== null;

    const hasOrderNumber =
        params.orderNumber !== undefined

        && params.orderNumber !== null;

    if (
        hasOrderId
        === hasOrderNumber
    ) {
        throw controllerError(
            'Exactly one validated order identifier is required.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_ORDER_IDENTIFIER,

            500,
        );
    }

    if (hasOrderId) {
        return {
            orderId:
                normalizeIdentifier(
                    params.orderId,
                ),
        };
    }

    return {
        orderNumber:
            normalizeReference(
                params.orderNumber,

                50,
            ),
    };
}

/* =========================================================
   GET VALIDATED IDEMPOTENCY KEY

   The validated key is authoritative.

   The original HTTP header is inspected
   only for consistency and duplicate
   header detection.

   No key is generated by the controller.
========================================================= */

export function getValidatedPaymentIdempotencyKey(
    req,

    validated,
) {
    const key =
        validated.idempotencyKey;

    if (
        typeof key !== 'string'

        || !key.trim()
    ) {
        throw controllerError(
            'A validated idempotency key is required.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .IDEMPOTENCY_KEY_REQUIRED,

            400,
        );
    }

    const headerName =
        PAYMENT_CONTROLLER_CONFIG
            .IDEMPOTENCY_HEADER
            .toLowerCase();

    const rawHeaders =
        Array.isArray(req.rawHeaders)
            ? req.rawHeaders
            : [];

    const headerValues = [];

    for (
        let index = 0;

        index < rawHeaders.length;

        index += 2
    ) {
        if (
            String(rawHeaders[index])
                .toLowerCase()
            === headerName
        ) {
            headerValues.push(
                rawHeaders[index + 1],
            );
        }
    }

    if (
        headerValues.length > 1
    ) {
        throw controllerError(
            'Multiple idempotency headers are not permitted.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .IDEMPOTENCY_KEY_MISMATCH,

            400,
        );
    }

    const header =
        req.get(
            PAYMENT_CONTROLLER_CONFIG
                .IDEMPOTENCY_HEADER,
        );

    if (
        typeof header !== 'string'

        || !header.trim()
    ) {
        throw controllerError(
            'The Idempotency-Key header is required.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .IDEMPOTENCY_KEY_REQUIRED,

            400,
        );
    }

    if (
        header.includes(',')

        || header.trim() !== key
    ) {
        throw controllerError(
            'The payment idempotency key does not match the validated request.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .IDEMPOTENCY_KEY_MISMATCH,

            400,
        );
    }

    return key;
}

/* =========================================================
   NORMALIZE OPTIONAL RESPONSE TEXT
========================================================= */

function optionalResponseText(
    value,

    maximumLength = 500,
) {
    if (
        value === undefined

        || value === null
    ) {
        return null;
    }

    if (
        typeof value !== 'string'

        || value.length > maximumLength
    ) {
        throw controllerError(
            'The payment service returned invalid text data.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    return value.trim() || null;
}

/* =========================================================
   NORMALIZE REQUIRED RESPONSE TEXT
========================================================= */

function requireResponseText(
    value,

    maximumLength = 500,
) {
    const normalized =
        optionalResponseText(
            value,

            maximumLength,
        );

    if (!normalized) {
        throw controllerError(
            'The payment service returned incomplete text data.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    return normalized;
}

/* =========================================================
   NORMALIZE RESPONSE CURRENCY
========================================================= */

function normalizeResponseCurrency(
    value,
) {
    if (
        typeof value !== 'string'

        || !/^[A-Z]{3}$/.test(value)
    ) {
        throw controllerError(
            'The payment service returned an invalid currency.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    return value;
}

/* =========================================================
   NORMALIZE RESPONSE MONEY

   Preserve decimal strings.

   Do not round or recalculate authoritative
   payment amounts in the controller.
========================================================= */

function normalizeResponseMoney(
    value,
) {
    if (
        typeof value !== 'string'

        || !/^\d{1,10}\.\d{2}$/.test(value)
    ) {
        throw controllerError(
            'The payment service returned an invalid monetary amount.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    return value;
}

/* =========================================================
   OPTIONAL RESPONSE MONEY
========================================================= */

function optionalResponseMoney(
    value,
) {
    if (
        value === undefined

        || value === null
    ) {
        return null;
    }

    return normalizeResponseMoney(
        value,
    );
}

/* =========================================================
   NORMALIZE RESPONSE DATE
========================================================= */

function normalizeResponseDate(
    value,
) {
    if (
        value === undefined

        || value === null
    ) {
        return null;
    }

    if (
        !(value instanceof Date)

        && typeof value !== 'string'
    ) {
        throw controllerError(
            'The payment service returned an invalid date.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    const date =
        value instanceof Date
            ? value
            : new Date(value);

    if (
        !Number.isFinite(
            date.getTime(),
        )
    ) {
        throw controllerError(
            'The payment service returned an invalid date.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    return date.toISOString();
}

/* =========================================================
   NORMALIZE PUBLIC PAYMENT METHOD
========================================================= */

function normalizePublicPaymentMethod(
    value,
) {
    if (
        !PUBLIC_PAYMENT_METHODS
            .includes(value)
    ) {
        throw controllerError(
            'The payment service returned an unsupported payment method.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .UNSUPPORTED_PAYMENT_RESPONSE,

            500,
        );
    }

    return value;
}

/* =========================================================
   NORMALIZE PUBLIC PAYMENT STATUS
========================================================= */

function normalizePublicPaymentStatus(
    value,
) {
    if (
        !PUBLIC_PAYMENT_STATUSES
            .includes(value)
    ) {
        throw controllerError(
            'The payment service returned an unsupported payment status.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    return value;
}

/* =========================================================
   NORMALIZE DATABASE PAYMENT RECORD STATUS
========================================================= */

function normalizeRecordStatus(
    value,
) {
    if (
        !PAYMENT_RECORD_STATUSES
            .includes(value)
    ) {
        throw controllerError(
            'The payment service returned an invalid record status.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    return value;
}

/* =========================================================
   REJECT SANDBOX PAYMENT RESPONSES

   Public endpoints must never expose
   sandbox records as live transactions.
========================================================= */

function assertPublicPaymentResponse(
    payment,
) {
    requireServiceObject(
        payment,
    );

    if (
        payment.isTest !== false

        || payment.isSandbox !== false

        || payment.method === 'sandbox'

        || payment.simulated === true

        || payment.sandboxCompleted === true
    ) {
        throw controllerError(
            'An unsupported payment record was returned.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .SANDBOX_RESPONSE_REJECTED,

            500,
        );
    }

    if (
        payment.programRegistrationId !== undefined

        && payment.programRegistrationId !== null
    ) {
        throw controllerError(
            'Program registration payment responses are not supported by this endpoint.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .UNSUPPORTED_PAYMENT_RESPONSE,

            500,
        );
    }

    if (
        payment.targetType !== undefined

        && payment.targetType !== 'order'
    ) {
        throw controllerError(
            'The payment target is unsupported.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .UNSUPPORTED_PAYMENT_RESPONSE,

            500,
        );
    }

    return true;
}

/* =========================================================
   REJECT UNVERIFIED SETTLEMENT CLAIMS

   The current service cannot establish
   real provider settlement.

   Do not silently turn an invalid success
   response into a pending response.

   Reject it and forward the integration
   error to centralized error handling.
========================================================= */

function assertNoUnverifiedSettlement(
    payment,
) {
    const settlementStatuses =
        new Set([
            'authorized',

            'paid',

            'partially_refunded',

            'refunded',
        ]);

    if (
        settlementStatuses.has(
            payment.status,
        )

        || settlementStatuses.has(
            payment.paymentStatus,
        )

        || payment.verified === true

        || payment.providerVerified === true

        || payment.settlementVerified === true

        || payment.realFundsTransferred === true

        || payment.orderConfirmed === true

        || payment.registrationConfirmed === true

        || payment.inventoryMutationApplied === true
    ) {
        throw controllerError(
            'Verified payment settlement is not supported by the current integration.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .SETTLEMENT_RESPONSE_REJECTED,

            500,
        );
    }

    return true;
}

/* =========================================================
   ASSERT PAYMENT SELECTION MATCH

   Additional response consistency check.

   Ownership verification remains the
   responsibility of the service/repository.
========================================================= */

function assertPaymentSelectionMatch(
    payment,

    selection,
) {
    if (
        selection.paymentId !== undefined

        && payment.id !== selection.paymentId
    ) {
        throw controllerError(
            'The payment response does not match the requested identifier.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    if (
        selection.paymentReference !== undefined

        && payment.paymentReference
        !== selection.paymentReference
    ) {
        throw controllerError(
            'The payment response does not match the requested reference.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    return true;
}

/* =========================================================
   SERIALIZE PAYMENT METHOD

   Explicit public field allowlist.

   Provider credentials and internal
   configuration are never serialized.
========================================================= */

export function serializePaymentMethod(
    method,
) {
    requireServiceObject(
        method,
    );

    const code =
        normalizePublicPaymentMethod(
            method.code
            ?? method.method
            ?? method.id,
        );

    if (
        method.enabled === true

        || method.available === true
    ) {
        throw controllerError(
            'A payment method was activated before its integration was completed.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .LIVE_PAYMENTS_UNAVAILABLE,

            503,
        );
    }

    const sortOrder =
        Number.isSafeInteger(
            method.sortOrder,
        )
            ? method.sortOrder
            : null;

    return {
        id:
            code,

        code,

        method:
            code,

        name:
            requireResponseText(
                method.name,

                150,
            ),

        description:
            optionalResponseText(
                method.description,

                1000,
            ),

        provider:
            optionalResponseText(
                method.provider,

                50,
            ),

        enabled:
            false,

        available:
            false,

        requiresPhone:
            method.requiresPhone === true,

        requiresRedirect:
            method.requiresRedirect === true,

        currency:
            normalizeResponseCurrency(
                method.currency,
            ),

        minimumAmount:
            optionalResponseMoney(
                method.minimumAmount,
            ),

        maximumAmount:
            optionalResponseMoney(
                method.maximumAmount,
            ),

        instructions:
            null,

        unavailableReason:
            optionalResponseText(
                method.unavailableReason,

                500,
            ),

        sortOrder,
    };
}

/* =========================================================
   SERIALIZE PAYMENT CONFIGURATION
========================================================= */

export function serializePaymentConfig(
    result,
) {
    requireServiceObject(
        result,
    );

    if (
        result.enabled === true

        || result.paymentInitiationAvailable === true

        || result.mpesaEnabled === true

        || result.cardPaymentsEnabled === true

        || result.cashOnDeliveryEnabled === true
    ) {
        throw controllerError(
            'Live payment configuration is not ready.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .LIVE_PAYMENTS_UNAVAILABLE,

            503,
        );
    }

    if (
        !Array.isArray(result.methods)
    ) {
        throw controllerError(
            'The payment configuration is incomplete.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    return {
        enabled:
            false,

        isMock:
            false,

        currency:
            normalizeResponseCurrency(
                result.currency,
            ),

        methods:
            result.methods.map(
                serializePaymentMethod,
            ),

        mpesaEnabled:
            false,

        cardPaymentsEnabled:
            false,

        cashOnDeliveryEnabled:
            false,

        checkoutEnabled:
            result.checkoutEnabled === true,

        paymentInitiationAvailable:
            false,

        message:
            optionalResponseText(
                result.message,

                500,
            ),
    };
}

/* =========================================================
   SERIALIZE PAYMENT METHODS COLLECTION
========================================================= */

export function serializePaymentMethods(
    result,
) {
    requireServiceObject(
        result,
    );

    const records =
        result.items
        ?? result.methods;

    if (
        !Array.isArray(records)
    ) {
        throw controllerError(
            'The payment methods response is invalid.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    if (
        result.enabled === true

        || result.contextualEligibilityVerified
        === true
    ) {
        throw controllerError(
            'Payment method eligibility has not been integrated.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .LIVE_PAYMENTS_UNAVAILABLE,

            503,
        );
    }

    const methods =
        records.map(
            serializePaymentMethod,
        );

    return {
        items:
            methods,

        methods,

        currency:
            normalizeResponseCurrency(
                result.currency,
            ),

        enabled:
            false,

        contextualEligibilityVerified:
            false,

        message:
            optionalResponseText(
                result.message,

                500,
            ),
    };
}

/* =========================================================
   SERIALIZE PAYMENT EXPIRY ASSESSMENT

   An estimated expiry is not a persisted
   expiry timestamp or a payment mutation.
========================================================= */

function serializePaymentExpiryAssessment(
    assessment,
) {
    if (
        assessment === undefined

        || assessment === null
    ) {
        return null;
    }

    requireServiceObject(
        assessment,
    );

    if (
        assessment.persisted === true

        || assessment.canAutomaticallyCancel
        === true
    ) {
        throw controllerError(
            'Automatic payment expiry is not supported.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    return {
        expiryKnown:
            assessment.expiryKnown === true,

        estimatedExpiresAt:
            normalizeResponseDate(
                assessment.estimatedExpiresAt,
            ),

        expired:
            assessment.expired === true,

        requiresReconciliation:
            assessment.requiresReconciliation
            === true,

        canAutomaticallyCancel:
            false,

        persisted:
            false,

        assessedAt:
            normalizeResponseDate(
                assessment.assessedAt,
            ),
    };
}

/* =========================================================
   SERIALIZE PUBLIC CUSTOMER PAYMENT

   The response contains only explicitly
   supported public fields.

   No provider payloads, internal blockers,
   idempotency keys or raw database records
   are returned.
========================================================= */

export function serializeCustomerPayment(
    result,
) {
    requireServiceObject(
        result,
    );

    assertPublicPaymentResponse(
        result,
    );

    assertNoUnverifiedSettlement(
        result,
    );

    const id =
        normalizeIdentifier(
            result.id
            ?? result.paymentId,
        );

    const orderId =
        normalizeIdentifier(
            result.orderId,
        );

    const reference =
        normalizeReference(
            result.paymentReference
            ?? result.reference,
        );

    const method =
        normalizePublicPaymentMethod(
            result.method,
        );

    const status =
        normalizePublicPaymentStatus(
            result.status,
        );

    const recordStatus =
        normalizeRecordStatus(
            result.recordStatus,
        );

    const paymentStatus =
        normalizePublicPaymentStatus(
            result.paymentStatus
            ?? status,
        );

    if (
        paymentStatus !== status
    ) {
        throw controllerError(
            'The payment response contains inconsistent statuses.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    /*
     * Validate the mapping established
     * in the Step 31.3 service.
     *
     * Completed database records are
     * not treated as verified payment.
     */

    const expectedStatus =
        recordStatus === 'completed'
            ? 'pending'
            : recordStatus;

    if (
        status !== expectedStatus
    ) {
        throw controllerError(
            'The payment record status does not match the public status.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    if (
        result.canRetry === true

        || result.canCancel === true
    ) {
        throw controllerError(
            'Unsupported payment lifecycle capabilities were returned.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    if (
        result.amountPaid !== undefined
        && result.amountPaid !== null

        || result.amountRefunded !== undefined
        && result.amountRefunded !== null

        || result.receiptNumber !== undefined
        && result.receiptNumber !== null

        || result.transactionReference !== undefined
        && result.transactionReference !== null
    ) {
        throw controllerError(
            'Unverified payment settlement information was returned.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .SETTLEMENT_RESPONSE_REJECTED,

            500,
        );
    }

    return {
        id,

        paymentId:
            id,

        orderId,

        targetType:
            'order',

        reference,

        paymentReference:
            reference,

        method,

        paymentMethod:
            method,

        provider:
            null,

        status,

        paymentStatus,

        recordStatus,

        amount:
            normalizeResponseMoney(
                result.amount,
            ),

        currency:
            normalizeResponseCurrency(
                result.currency,
            ),

        verified:
            false,

        providerVerified:
            false,

        settlementVerified:
            false,

        isTest:
            false,

        isSandbox:
            false,

        amountPaid:
            null,

        amountRefunded:
            null,

        transactionReference:
            null,

        receiptNumber:
            null,

        failureCode:
            null,

        failureMessage:
            null,

        canRetry:
            false,

        canCancel:
            false,

        createdAt:
            normalizeResponseDate(
                result.createdAt,
            ),

        updatedAt:
            normalizeResponseDate(
                result.updatedAt,
            ),

        completedAt:
            normalizeResponseDate(
                result.completedAt,
            ),

        paidAt:
            null,

        cancelledAt:
            null,

        refundedAt:
            null,

        expiresAt:
            null,

        estimatedExpiresAt:
            normalizeResponseDate(
                result.estimatedExpiresAt,
            ),

        expiryAssessment:
            serializePaymentExpiryAssessment(
                result.expiryAssessment,
            ),

        cancellationReason:
            null,

        cancellationReasonPersisted:
            false,
    };
}

/* =========================================================
   SERIALIZE CUSTOMER PAYMENT STATUS

   Retain the complete public payment DTO
   because the frontend status normalizer
   may consume payment details.
========================================================= */

export function serializeCustomerPaymentStatus(
    result,
) {
    return serializeCustomerPayment(
        result,
    );
}

/* =========================================================
   SERIALIZE CUSTOMER ORDER PAYMENT HISTORY
========================================================= */

export function serializeOrderPaymentHistory(
    result,

    selection,
) {
    requireServiceObject(
        result,
    );

    const records =
        result.items
        ?? result.payments;

    if (
        !Array.isArray(records)
    ) {
        throw controllerError(
            'The order payment history response is invalid.',

            PAYMENT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            500,
        );
    }

    const payments =
        records.map(
            serializeCustomerPayment,
        );

    const seenPaymentIds =
        new Set();

    for (
        const payment of payments
    ) {
        if (
            selection.orderId !== undefined

            && payment.orderId
            !== selection.orderId
        ) {
            throw controllerError(
                'The payment history does not match the requested order.',

                PAYMENT_CONTROLLER_ERROR_CODES
                    .INVALID_SERVICE_RESPONSE,

                500,
            );
        }

        if (
            seenPaymentIds.has(
                payment.id,
            )
        ) {
            throw controllerError(
                'The payment history contains duplicate records.',

                PAYMENT_CONTROLLER_ERROR_CODES
                    .INVALID_SERVICE_RESPONSE,

                500,
            );
        }

        seenPaymentIds.add(
            payment.id,
        );
    }

    /*
     * When the request uses orderNumber,
     * ownership and order-number matching
     * remain repository responsibilities.
     *
     * Do not fabricate a resolved orderId.
     */

    return {
        items:
            payments,

        payments,

        count:
            payments.length,
    };
}

/* =========================================================
   CONTROLLER EXECUTION WRAPPER

   Ensures:
   - Consistent response headers
   - Centralized error forwarding
   - No duplicate error responses
   - No raw internal error serialization
========================================================= */

function createPaymentController(
    handler,

    {
        authenticated = false,
    } = {},
) {
    if (
        typeof handler !== 'function'
    ) {
        throw new TypeError(
            'A payment controller handler is required.',
        );
    }

    return async function paymentController(
        req,

        res,

        next,
    ) {
        try {
            applyPaymentResponseHeaders(
                res,
            );

            if (authenticated) {
                requireAuthenticatedPaymentCustomer(
                    req,
                );
            }

            return await handler(
                req,

                res,
            );
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   GET PAYMENT CONFIGURATION

   GET /api/v1/payments/config

   Authentication:
   Public

   Successful response:
   HTTP 200
========================================================= */

export const getPaymentConfigController =
    createPaymentController(
        async (req, res) => {
            const validated =
                getValidatedPaymentRequest(
                    req,

                    PAYMENT_CONTROLLER_OPERATIONS
                        .CONFIG,
                );

            const query =
                getValidatedQuery(
                    validated,
                );

            const result =
                await paymentsService
                    .getPaymentConfig(
                        query,
                    );

            const response =
                serializePaymentConfig(
                    result,
                );

            return sendOk(
                res,

                response,
            );
        },
    );

/* =========================================================
   GET PAYMENT METHODS

   GET /api/v1/payments/methods

   Authentication:
   Public

   Successful response:
   HTTP 200
========================================================= */

export const getPaymentMethodsController =
    createPaymentController(
        async (req, res) => {
            const validated =
                getValidatedPaymentRequest(
                    req,

                    PAYMENT_CONTROLLER_OPERATIONS
                        .METHODS,
                );

            const query =
                getValidatedQuery(
                    validated,
                );

            const result =
                await paymentsService
                    .getPaymentMethods(
                        query,
                    );

            const response =
                serializePaymentMethods(
                    result,
                );

            return sendOk(
                res,

                response,
            );
        },
    );

/* =========================================================
   INITIATE PAYMENT

   POST /api/v1/payments/initiate

   Authentication:
   Required

   Idempotency:
   Required

   Current behavior:
   Guarded service rejection.

   No successful payment creation response
   is permitted until the live payment
   integration is implemented.
========================================================= */

export const initiatePaymentController =
    createPaymentController(
        async (req) => {
            const validated =
                getValidatedPaymentRequest(
                    req,

                    PAYMENT_CONTROLLER_OPERATIONS
                        .INITIATE,
                );

            const body =
                getValidatedBody(
                    validated,
                );

            const idempotencyKey =
                getValidatedPaymentIdempotencyKey(
                    req,

                    validated,
                );

            /*
             * Step 31.3 service is fail-closed.
             *
             * Expected behavior:
             * Service throws an integration
             * or feature availability error.
             */

            await paymentsService
                .initiatePayment(
                    req,

                    body,

                    idempotencyKey,
                );

            /*
             * Defensive controller restriction.
             *
             * Even if the service unexpectedly
             * returns a value, no successful
             * payment response is emitted.
             */

            throw controllerError(
                'Live payment initiation is not currently available.',

                PAYMENT_CONTROLLER_ERROR_CODES
                    .LIVE_PAYMENTS_UNAVAILABLE,

                503,
            );
        },

        {
            authenticated:
                true,
        },
    );

/* =========================================================
   GET CUSTOMER PAYMENT DETAILS

   GET /api/v1/payments/:id

   Authentication:
   Required

   Successful response:
   HTTP 200
========================================================= */

export const getCustomerPaymentDetailsController =
    createPaymentController(
        async (req, res) => {
            const validated =
                getValidatedPaymentRequest(
                    req,

                    PAYMENT_CONTROLLER_OPERATIONS
                        .DETAILS,
                );

            const selection =
                getValidatedPaymentSelection(
                    validated,
                );

            const result =
                await paymentsService
                    .getCustomerPaymentDetails(
                        req,

                        selection,
                    );

            const response =
                serializeCustomerPayment(
                    result,
                );

            assertPaymentSelectionMatch(
                response,

                selection,
            );

            return sendOk(
                res,

                response,
            );
        },

        {
            authenticated:
                true,
        },
    );

/* =========================================================
   GET CUSTOMER PAYMENT STATUS

   GET /api/v1/payments/:id/status

   Authentication:
   Required

   Successful response:
   HTTP 200

   This endpoint reads stored status.
   It does not initiate provider polling
   or perform external reconciliation.
========================================================= */

export const getCustomerPaymentStatusController =
    createPaymentController(
        async (req, res) => {
            const validated =
                getValidatedPaymentRequest(
                    req,

                    PAYMENT_CONTROLLER_OPERATIONS
                        .STATUS,
                );

            const selection =
                getValidatedPaymentSelection(
                    validated,
                );

            const result =
                await paymentsService
                    .getCustomerPaymentStatus(
                        req,

                        selection,
                    );

            const response =
                serializeCustomerPaymentStatus(
                    result,
                );

            assertPaymentSelectionMatch(
                response,

                selection,
            );

            return sendOk(
                res,

                response,
            );
        },

        {
            authenticated:
                true,
        },
    );

/* =========================================================
   GET CUSTOMER ORDER PAYMENT HISTORY

   GET /api/v1/account/orders/:id/payments

   Authentication:
   Required

   Successful response:
   HTTP 200

   This controller will be mounted under
   the account order payment path.

   Do not register a duplicate alternative
   public payment history endpoint.
========================================================= */

export const getCustomerOrderPaymentsController =
    createPaymentController(
        async (req, res) => {
            const validated =
                getValidatedPaymentRequest(
                    req,

                    PAYMENT_CONTROLLER_OPERATIONS
                        .ORDER_PAYMENTS,
                );

            const selection =
                getValidatedOrderSelection(
                    validated,
                );

            const result =
                await paymentsService
                    .listCustomerOrderPayments(
                        req,

                        selection,
                    );

            const response =
                serializeOrderPaymentHistory(
                    result,

                    selection,
                );

            return sendOk(
                res,

                response,
            );
        },

        {
            authenticated:
                true,
        },
    );

/* =========================================================
   RETRY CUSTOMER PAYMENT

   POST /api/v1/payments/:id/retry

   Authentication:
   Required

   Idempotency:
   Required

   Current behavior:
   Guarded service rejection.

   The controller does not create a new
   payment attempt or reset an existing
   payment record.
========================================================= */

export const retryPaymentController =
    createPaymentController(
        async (req) => {
            const validated =
                getValidatedPaymentRequest(
                    req,

                    PAYMENT_CONTROLLER_OPERATIONS
                        .RETRY,
                );

            const selection =
                getValidatedPaymentSelection(
                    validated,
                );

            const body =
                getValidatedBody(
                    validated,
                );

            const idempotencyKey =
                getValidatedPaymentIdempotencyKey(
                    req,

                    validated,
                );

            await paymentsService
                .retryPayment(
                    req,

                    selection,

                    body,

                    idempotencyKey,
                );

            throw controllerError(
                'Payment retry is not currently available.',

                PAYMENT_CONTROLLER_ERROR_CODES
                    .PAYMENT_RETRY_UNAVAILABLE,

                503,
            );
        },

        {
            authenticated:
                true,
        },
    );

/* =========================================================
   CANCEL CUSTOMER PAYMENT

   POST /api/v1/payments/:id/cancel

   Authentication:
   Required

   Idempotency:
   Required

   Current behavior:
   Guarded service rejection.

   Payment cancellation must not silently
   cancel the associated order, release
   inventory or reverse coupons.
========================================================= */

export const cancelPaymentController =
    createPaymentController(
        async (req) => {
            const validated =
                getValidatedPaymentRequest(
                    req,

                    PAYMENT_CONTROLLER_OPERATIONS
                        .CANCEL,
                );

            const selection =
                getValidatedPaymentSelection(
                    validated,
                );

            const body =
                getValidatedBody(
                    validated,
                );

            const idempotencyKey =
                getValidatedPaymentIdempotencyKey(
                    req,

                    validated,
                );

            await paymentsService
                .cancelPayment(
                    req,

                    selection,

                    body,

                    idempotencyKey,
                );

            throw controllerError(
                'Payment cancellation is not currently available.',

                PAYMENT_CONTROLLER_ERROR_CODES
                    .PAYMENT_CANCELLATION_UNAVAILABLE,

                503,
            );
        },

        {
            authenticated:
                true,
        },
    );

/* =========================================================
   PUBLIC CONTROLLER COMPATIBILITY ALIASES

   Aliases do not register additional
   endpoints or bypass existing guards.
========================================================= */

export const getPaymentDetailsController =
    getCustomerPaymentDetailsController;

export const getPaymentController =
    getCustomerPaymentDetailsController;

export const getPaymentStatusController =
    getCustomerPaymentStatusController;

export const getOrderPaymentsController =
    getCustomerOrderPaymentsController;

export const listCustomerOrderPaymentsController =
    getCustomerOrderPaymentsController;

export const createPaymentControllerHandler =
    initiatePaymentController;

export const createCustomerPaymentController =
    initiatePaymentController;

export const retryCustomerPaymentController =
    retryPaymentController;

export const cancelCustomerPaymentController =
    cancelPaymentController;

/* =========================================================
   DEFAULT CONTROLLER EXPORT

   Only public-facing controller operations
   are included.

   Intentionally excluded:
   - Internal sandbox operations
   - Sandbox simulation
   - Internal reconciliation
   - Provider callbacks
   - Settlement execution
   - Refund execution
   - Program registration payments
   - Customer-wide payment history
========================================================= */

const paymentsController =
    Object.freeze({
        PAYMENT_CONTROLLER_ERROR_CODES,

        PAYMENT_CONTROLLER_OPERATIONS,

        PAYMENT_CONTROLLER_CONFIG,

        PaymentControllerError,

        paymentResponseHeaders,

        getPaymentConfigController,

        getPaymentMethodsController,

        initiatePaymentController,

        getCustomerPaymentDetailsController,

        getCustomerPaymentStatusController,

        getCustomerOrderPaymentsController,

        retryPaymentController,

        cancelPaymentController,

        getPaymentDetailsController,

        getPaymentController,

        getPaymentStatusController,

        getOrderPaymentsController,

        listCustomerOrderPaymentsController,

        createPaymentControllerHandler,

        createCustomerPaymentController,

        retryCustomerPaymentController,

        cancelCustomerPaymentController,
    });

export default paymentsController;
