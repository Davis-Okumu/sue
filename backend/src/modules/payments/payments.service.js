import {
    paymentsConfig,
    ordersConfig,
    checkoutConfig,
    programsConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    isCustomerAuthenticated,
    getAuthenticatedCustomerId,
} from '../../middleware/authenticate.js';

import * as paymentsRepository
    from './payments.repository.js';

import * as paymentsValidation
    from './payments.validation.js';

/* =========================================================
   SUE — PAYMENTS SERVICE

   File:
   src/modules/payments/payments.service.js

   Responsibilities:
   - Payment configuration
   - Payment method availability
   - Authenticated customer context
   - Customer-scoped payment retrieval
   - Authoritative payment target resolution
   - Payment initiation preparation
   - Payment status retrieval
   - Payment history
   - Payment retry preparation
   - Payment cancellation preparation
   - Internal sandbox operations
   - Payment reconciliation
   - Payment expiry assessment
   - Settlement integration guards

   Architecture:
   - No direct SQL queries.
   - No duplicate transaction management.
   - No direct provider settlement.
   - No client-controlled authoritative amounts.
   - No automatic order confirmation.
   - No automatic program registration confirmation.
   - No automatic inventory mutation.
========================================================= */

/* =========================================================
   SERVICE ERROR CODES
========================================================= */

export const PAYMENT_SERVICE_ERROR_CODES =
    Object.freeze({
        AUTH_REQUIRED:
            'AUTH_REQUIRED',

        PAYMENTS_DISABLED:
            'PAYMENTS_DISABLED',

        PAYMENT_METHOD_UNAVAILABLE:
            'PAYMENT_METHOD_UNAVAILABLE',

        PAYMENT_NOT_FOUND:
            'PAYMENT_NOT_FOUND',

        PAYMENT_TARGET_NOT_FOUND:
            'PAYMENT_TARGET_NOT_FOUND',

        INVALID_PAYMENT_TARGET:
            'INVALID_PAYMENT_TARGET',

        INVALID_PAYMENT_AMOUNT:
            'INVALID_PAYMENT_AMOUNT',

        INVALID_PAYMENT_CURRENCY:
            'INVALID_PAYMENT_CURRENCY',

        INVALID_PAYMENT_STATUS:
            'INVALID_PAYMENT_STATUS',

        PAYMENT_OWNERSHIP_MISMATCH:
            'PAYMENT_OWNERSHIP_MISMATCH',

        PAYMENT_RESPONSE_MISMATCH:
            'PAYMENT_RESPONSE_MISMATCH',

        PAYMENT_ALREADY_COMPLETED:
            'PAYMENT_ALREADY_COMPLETED',

        PAYMENT_RETRY_NOT_ALLOWED:
            'PAYMENT_RETRY_NOT_ALLOWED',

        PAYMENT_CANCELLATION_NOT_ALLOWED:
            'PAYMENT_CANCELLATION_NOT_ALLOWED',

        PAYMENT_EXPIRED:
            'PAYMENT_EXPIRED',

        SANDBOX_DISABLED:
            'SANDBOX_PAYMENTS_DISABLED',

        SIMULATION_DISABLED:
            'PAYMENT_SIMULATION_DISABLED',

        INVALID_SANDBOX_PAYMENT:
            'INVALID_SANDBOX_PAYMENT',

        LIVE_PAYMENTS_UNAVAILABLE:
            'LIVE_PAYMENTS_UNAVAILABLE',

        IDEMPOTENCY_UNAVAILABLE:
            'PERSISTENT_IDEMPOTENCY_UNAVAILABLE',

        SETTLEMENT_UNAVAILABLE:
            'PAYMENT_SETTLEMENT_UNAVAILABLE',

        REFUNDS_UNAVAILABLE:
            'PAYMENT_REFUNDS_UNAVAILABLE',

        INTEGRATION_INCOMPLETE:
            'PAYMENT_INTEGRATION_INCOMPLETE',

        REPOSITORY_CONTRACT_MISMATCH:
            'PAYMENT_REPOSITORY_CONTRACT_MISMATCH',

        INVALID_REPOSITORY_RESPONSE:
            'INVALID_PAYMENT_REPOSITORY_RESPONSE',

        INTERNAL_OPERATION_REQUIRED:
            'INTERNAL_PAYMENT_OPERATION_REQUIRED',
    });

/* =========================================================
   SERVICE CONSTANTS
========================================================= */

export const PAYMENT_SERVICE_LIMITS =
    Object.freeze({
        DEFAULT_CURRENCY:
            'KES',

        MAX_MONEY_MINOR_UNITS:
            999999999999,

        MAX_REFERENCE_LENGTH:
            100,

        MAX_CANCELLATION_REASON_LENGTH:
            500,
    });

export const PAYMENT_SERVICE_METHODS =
    Object.freeze({
        MPESA:
            'mpesa',

        CARD:
            'card',

        CASH_ON_DELIVERY:
            'cash_on_delivery',

        SANDBOX:
            'sandbox',
    });

export const PAYMENT_SERVICE_RECORD_STATUSES =
    Object.freeze([
        'pending',

        'completed',

        'failed',

        'cancelled',

        'refunded',
    ]);

export const PAYMENT_SERVICE_TARGET_TYPES =
    Object.freeze({
        ORDER:
            'order',

        PROGRAM_REGISTRATION:
            'program_registration',
    });

/* =========================================================
   PAYMENT METHOD METADATA
========================================================= */

const PAYMENT_METHOD_METADATA =
    Object.freeze({
        mpesa:
            Object.freeze({
                name:
                    'M-Pesa',

                description:
                    'Mobile money payment.',

                provider:
                    'mpesa',

                requiresPhone:
                    true,

                requiresRedirect:
                    false,

                sortOrder:
                    10,
            }),

        card:
            Object.freeze({
                name:
                    'Debit or Credit Card',

                description:
                    'Card payment through an approved payment gateway.',

                provider:
                    'card_gateway',

                requiresPhone:
                    false,

                requiresRedirect:
                    true,

                sortOrder:
                    20,
            }),

        cash_on_delivery:
            Object.freeze({
                name:
                    'Cash on Delivery',

                description:
                    'Payment upon eligible order delivery.',

                provider:
                    'offline',

                requiresPhone:
                    false,

                requiresRedirect:
                    false,

                sortOrder:
                    30,
            }),
    });

/* =========================================================
   SERVICE INTEGRATION CAPABILITIES
========================================================= */

export const PAYMENT_SERVICE_CAPABILITIES =
    Object.freeze({
        customerScopedPaymentRetrieval:
            true,

        orderPaymentHistory:
            true,

        programRegistrationPaymentHistory:
            true,

        databaseAuthoritativePricing:
            true,

        internalSandboxOperations:
            true,

        publicSandboxOperations:
            false,

        persistentIdempotency:
            false,

        livePaymentPersistence:
            false,

        livePaymentInitiation:
            false,

        providerSettlementVerification:
            false,

        providerCallbackVerification:
            false,

        providerPaymentCancellation:
            false,

        providerPaymentRetry:
            false,

        paymentRefundExecution:
            false,

        paymentEventPersistence:
            false,

        cancellationReasonPersistence:
            false,

        paymentExpiryPersistence:
            false,

        automaticOrderConfirmation:
            false,

        automaticProgramConfirmation:
            false,

        inventorySettlementIntegration:
            false,

        inventoryReleaseIntegration:
            false,

        couponReversalIntegration:
            false,

        guestPaymentAccess:
            false,
    });

/* =========================================================
   SERVICE ERROR
========================================================= */

export class PaymentServiceError extends ApiError {
    constructor(
        message,

        code =
        PAYMENT_SERVICE_ERROR_CODES
            .INTEGRATION_INCOMPLETE,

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
            'PaymentServiceError';
    }
}

/* =========================================================
   ERROR HELPER
========================================================= */

function serviceError(
    message,

    code,

    statusCode = 500,

    details = null,
) {
    return new PaymentServiceError(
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
   REQUIRE REPOSITORY FUNCTION

   Missing integrations fail closed.

   No alternative database implementation
   is silently substituted.
========================================================= */

function requireRepositoryFunction(name) {
    const operation =
        paymentsRepository[name];

    if (
        typeof operation !== 'function'
    ) {
        throw serviceError(
            'The requested payment repository operation is unavailable.',

            PAYMENT_SERVICE_ERROR_CODES
                .REPOSITORY_CONTRACT_MISMATCH,

            503,
        );
    }

    return operation;
}

/* =========================================================
   EXECUTE REPOSITORY OPERATION
========================================================= */

async function executeRepository(
    name,

    input,
) {
    const operation =
        requireRepositoryFunction(name);

    return operation(input);
}

/* =========================================================
   REQUIRE AUTHENTICATED CUSTOMER CONTEXT

   Customer identity is obtained exclusively
   from the authentication middleware.
========================================================= */

export function requirePaymentCustomerContext(
    req,
) {
    if (
        !isCustomerAuthenticated(req)
    ) {
        throw serviceError(
            'Please sign in to continue.',

            PAYMENT_SERVICE_ERROR_CODES
                .AUTH_REQUIRED,

            401,
        );
    }

    const customerId =
        getAuthenticatedCustomerId(req);

    return paymentsValidation
        .requirePaymentCustomerContext({
            authenticated:
                true,

            customerId,

            isGuest:
                false,
        });
}

/* =========================================================
   GUEST PAYMENT ACCESS
========================================================= */

export function assertGuestPaymentAccessSupported() {
    return paymentsValidation
        .assertGuestPaymentValidationSupported();
}

/* =========================================================
   LIVE PAYMENTS GUARD
========================================================= */

export function assertLivePaymentsEnabled() {
    paymentsValidation
        .assertPublicPaymentsEnabled();

    const guard =
        requireRepositoryFunction(
            'assertLivePaymentsSupported',
        );

    guard();

    /*
     * Independent service-level restriction.
     *
     * Enabling an environment variable must
     * not activate incomplete live payments.
     */

    throw serviceError(
        'Live payment integration is not currently available.',

        PAYMENT_SERVICE_ERROR_CODES
            .LIVE_PAYMENTS_UNAVAILABLE,

        503,
    );
}

/* =========================================================
   PERSISTENT IDEMPOTENCY GUARD
========================================================= */

export function assertPersistentPaymentIdempotency() {
    const guard =
        requireRepositoryFunction(
            'assertPersistentPaymentIdempotencySupported',
        );

    guard();

    if (
        !PAYMENT_SERVICE_CAPABILITIES
            .persistentIdempotency
    ) {
        throw serviceError(
            'Persistent payment request protection is not currently available.',

            PAYMENT_SERVICE_ERROR_CODES
                .IDEMPOTENCY_UNAVAILABLE,

            503,
        );
    }

    return true;
}

/* =========================================================
   INTERNAL SANDBOX GUARD
========================================================= */

export function assertInternalSandboxEnabled() {
    if (
        paymentsConfig.sandboxEnabled
        !== true
    ) {
        throw serviceError(
            'Sandbox payments are disabled.',

            PAYMENT_SERVICE_ERROR_CODES
                .SANDBOX_DISABLED,

            503,
        );
    }

    const guard =
        requireRepositoryFunction(
            'assertSandboxPaymentsEnabled',
        );

    guard();

    return true;
}

/* =========================================================
   INTERNAL SIMULATION GUARD
========================================================= */

export function assertInternalSimulationEnabled() {
    assertInternalSandboxEnabled();

    if (
        paymentsConfig.simulationEnabled
        !== true
    ) {
        throw serviceError(
            'Payment simulation is disabled.',

            PAYMENT_SERVICE_ERROR_CODES
                .SIMULATION_DISABLED,

            503,
        );
    }

    const guard =
        requireRepositoryFunction(
            'assertPaymentSimulationEnabled',
        );

    guard();

    return true;
}

/* =========================================================
   AUTHORITATIVE MONEY NORMALIZATION

   Monetary comparisons use integer minor
   units rather than floating-point arithmetic.
========================================================= */

export function normalizeServicePaymentAmount(
    value,
) {
    return paymentsValidation
        .parsePaymentSchema(
            paymentsValidation
                .paymentMoneySchema,

            value,

            {
                code:
                    PAYMENT_SERVICE_ERROR_CODES
                        .INVALID_PAYMENT_AMOUNT,
            },
        );
}

export function paymentAmountToMinorUnits(
    value,
) {
    const normalized =
        normalizeServicePaymentAmount(
            value,
        );

    const [
        whole,

        fraction,
    ] = normalized.split('.');

    const minorUnits =
        BigInt(whole) * 100n
        + BigInt(fraction);

    if (
        minorUnits < 0n

        || minorUnits > BigInt(
            PAYMENT_SERVICE_LIMITS
                .MAX_MONEY_MINOR_UNITS,
        )
    ) {
        throw serviceError(
            'The payment amount exceeds the supported range.',

            PAYMENT_SERVICE_ERROR_CODES
                .INVALID_PAYMENT_AMOUNT,

            422,
        );
    }

    return Number(minorUnits);
}

/* =========================================================
   CURRENCY NORMALIZATION
========================================================= */

export function normalizeServicePaymentCurrency(
    value,
) {
    return paymentsValidation
        .parsePaymentSchema(
            paymentsValidation
                .paymentCurrencySchema,

            value,

            {
                code:
                    PAYMENT_SERVICE_ERROR_CODES
                        .INVALID_PAYMENT_CURRENCY,
            },
        );
}

/* =========================================================
   COMPARE AUTHORITATIVE PAYMENT PRICING

   Expected values are comparisons only.

   They must never replace database values.
========================================================= */

export function assertAuthoritativePaymentPricing({
    authoritativeAmount,

    authoritativeCurrency,

    expectedAmount,

    expectedCurrency,
} = {}) {
    const amount =
        normalizeServicePaymentAmount(
            authoritativeAmount,
        );

    const currency =
        normalizeServicePaymentCurrency(
            authoritativeCurrency,
        );

    const amountMinorUnits =
        paymentAmountToMinorUnits(
            amount,
        );

    if (
        amountMinorUnits <= 0
    ) {
        throw serviceError(
            'The associated record does not require a positive payment.',

            PAYMENT_SERVICE_ERROR_CODES
                .INVALID_PAYMENT_AMOUNT,

            409,
        );
    }

    const hasExpectedAmount =
        expectedAmount !== undefined
        && expectedAmount !== null;

    const hasExpectedCurrency =
        expectedCurrency !== undefined
        && expectedCurrency !== null;

    if (
        hasExpectedAmount
        !== hasExpectedCurrency
    ) {
        throw serviceError(
            'Expected amount and currency must be supplied together.',

            PAYMENT_SERVICE_ERROR_CODES
                .INVALID_PAYMENT_AMOUNT,

            422,
        );
    }

    if (
        hasExpectedAmount
    ) {
        const expectedMinorUnits =
            paymentAmountToMinorUnits(
                expectedAmount,
            );

        if (
            expectedMinorUnits
            !== amountMinorUnits
        ) {
            throw serviceError(
                'The payment amount has changed. Refresh the associated record.',

                'PAYMENT_AMOUNT_MISMATCH',

                409,
            );
        }

        const normalizedExpectedCurrency =
            normalizeServicePaymentCurrency(
                expectedCurrency,
            );

        if (
            normalizedExpectedCurrency
            !== currency
        ) {
            throw serviceError(
                'The payment currency does not match the associated record.',

                'PAYMENT_CURRENCY_MISMATCH',

                409,
            );
        }
    }

    return {
        amount,

        amountMinorUnits,

        currency,

        expectedPricingCompared:
            hasExpectedAmount,

        databasePricingRequired:
            true,

        finalTransactionVerificationRequired:
            true,
    };
}

/* =========================================================
   PAYMENT METHOD FEATURE CONFIGURATION
========================================================= */

function isPaymentMethodConfigured(
    method,
) {
    const methods =
        Array.isArray(
            paymentsConfig.methods,
        )
            ? paymentsConfig.methods
            : [];

    if (
        !methods.includes(method)
    ) {
        return false;
    }

    switch (method) {
        case PAYMENT_SERVICE_METHODS.MPESA:
            return (
                paymentsConfig.mpesaEnabled
                === true
            );

        case PAYMENT_SERVICE_METHODS.CARD:
            return (
                paymentsConfig.cardEnabled
                === true
            );

        case PAYMENT_SERVICE_METHODS
            .CASH_ON_DELIVERY:
            return (
                paymentsConfig.cashOnDeliveryEnabled
                === true
            );

        default:
            return false;
    }
}

/* =========================================================
   PAYMENT METHOD AVAILABILITY
========================================================= */

export function evaluatePaymentMethodAvailability(
    method,
) {
    const validated =
        paymentsValidation
            .evaluatePublicPaymentMethodAvailability(
                method,
            );

    const configured =
        isPaymentMethodConfigured(
            validated.method,
        );

    const blockers =
        new Set(
            validated.blockers ?? [],
        );

    if (!configured) {
        blockers.add(
            'PAYMENT_METHOD_NOT_CONFIGURED',
        );
    }

    if (
        paymentsConfig.enabled !== true
    ) {
        blockers.add(
            'PAYMENTS_DISABLED',
        );
    }

    if (
        !PAYMENT_SERVICE_CAPABILITIES
            .livePaymentPersistence
    ) {
        blockers.add(
            'LIVE_PAYMENT_PERSISTENCE_REQUIRED',
        );
    }

    if (
        !PAYMENT_SERVICE_CAPABILITIES
            .persistentIdempotency
    ) {
        blockers.add(
            'PERSISTENT_IDEMPOTENCY_REQUIRED',
        );
    }

    if (
        !PAYMENT_SERVICE_CAPABILITIES
            .providerSettlementVerification
    ) {
        blockers.add(
            'PROVIDER_SETTLEMENT_VERIFICATION_REQUIRED',
        );
    }

    return {
        method:
            validated.method,

        recognized:
            true,

        configured,

        enabled:
            false,

        available:
            false,

        providerReady:
            false,

        isSandbox:
            false,

        blockers:
            [...blockers],
    };
}

/* =========================================================
   REQUIRE PAYMENT METHOD AVAILABILITY
========================================================= */

export function assertPaymentMethodAvailable(
    method,
) {
    const availability =
        evaluatePaymentMethodAvailability(
            method,
        );

    if (
        !availability.available
    ) {
        throw serviceError(
            'The selected payment method is currently unavailable.',

            PAYMENT_SERVICE_ERROR_CODES
                .PAYMENT_METHOD_UNAVAILABLE,

            503,

            availability.blockers.map(
                (code) => ({
                    code,
                }),
            ),
        );
    }

    return availability;
}

/* =========================================================
   SERIALIZE PAYMENT METHOD

   Matches the frontend payment method
   response structure.
========================================================= */

function mapPaymentMethod(
    method,
) {
    const metadata =
        PAYMENT_METHOD_METADATA[
            method
        ];

    if (!metadata) {
        throw serviceError(
            'The payment method is unsupported.',

            'INVALID_PAYMENT_METHOD',

            422,
        );
    }

    const availability =
        evaluatePaymentMethodAvailability(
            method,
        );

    return {
        id:
            method,

        code:
            method,

        method,

        name:
            metadata.name,

        description:
            metadata.description,

        provider:
            metadata.provider,

        enabled:
            availability.enabled,

        available:
            availability.available,

        requiresPhone:
            metadata.requiresPhone,

        requiresRedirect:
            metadata.requiresRedirect,

        currency:
            PAYMENT_SERVICE_LIMITS
                .DEFAULT_CURRENCY,

        minimumAmount:
            null,

        maximumAmount:
            null,

        instructions:
            null,

        unavailableReason:
            'Payment integration is currently unavailable.',

        sortOrder:
            metadata.sortOrder,
    };
}

/* =========================================================
   GET PAYMENT CONFIGURATION

   Public configuration contains no secrets,
   credentials or internal provider settings.
========================================================= */

export function getPaymentConfig(
    query = {},
) {
    paymentsValidation
        .toPaymentConfigServiceInput(
            query,
        );

    const methods =
        paymentsValidation
            .FRONTEND_PAYMENT_METHOD_VALUES
            .map(mapPaymentMethod);

    return {
        enabled:
            false,

        isMock:
            false,

        currency:
            PAYMENT_SERVICE_LIMITS
                .DEFAULT_CURRENCY,

        methods,

        mpesaEnabled:
            false,

        cardPaymentsEnabled:
            false,

        cashOnDeliveryEnabled:
            false,

        checkoutEnabled:
            checkoutConfig.enabled === true,

        paymentInitiationAvailable:
            false,

        message:
            'Online payment services are not currently available.',
    };
}

/* =========================================================
   GET INTERNAL PAYMENT CONFIGURATION

   Do not expose this function through
   public payment configuration routes.
========================================================= */

export function getInternalPaymentConfiguration() {
    return {
        enabled:
            paymentsConfig.enabled === true,

        sandboxEnabled:
            paymentsConfig.sandboxEnabled === true,

        simulationEnabled:
            paymentsConfig.simulationEnabled === true,

        mpesaEnabled:
            paymentsConfig.mpesaEnabled === true,

        cardEnabled:
            paymentsConfig.cardEnabled === true,

        cashOnDeliveryEnabled:
            paymentsConfig.cashOnDeliveryEnabled
            === true,

        methods:
            Array.isArray(paymentsConfig.methods)
                ? [...paymentsConfig.methods]
                : [],

        referencePrefix:
            paymentsConfig.referencePrefix,

        expiryMinutes:
            paymentsConfig.expiryMinutes,

        capabilities: {
            ...PAYMENT_SERVICE_CAPABILITIES,
        },
    };
}

/* =========================================================
   GET PAYMENT METHODS

   Contextual references are validated.

   They do not establish:
   - Order ownership
   - Quote validity
   - Delivery eligibility
   - Final pricing

   Since all payment methods are unavailable,
   no contextual eligibility claim is made.
========================================================= */

export function getPaymentMethods(
    query = {},
) {
    paymentsValidation
        .toPaymentMethodsServiceInput(
            query,
        );

    const methods =
        paymentsValidation
            .FRONTEND_PAYMENT_METHOD_VALUES
            .map(mapPaymentMethod)
            .filter(
                (method) =>
                    method.enabled === true
                    && method.available === true,
            );

    return {
        items:
            methods,

        methods,

        currency:
            PAYMENT_SERVICE_LIMITS
                .DEFAULT_CURRENCY,

        enabled:
            false,

        contextualEligibilityVerified:
            false,

        message:
            'No payment methods are currently available.',
    };
}

/* =========================================================
   EXTRACT TARGET SELECTION
========================================================= */

function extractPaymentTargetSelection(
    input,
) {
    const selection = {};

    for (
        const field of [
            'orderId',

            'orderNumber',

            'programRegistrationId',

            'registrationNumber',
        ]
    ) {
        if (
            input?.[field] !== undefined
            && input[field] !== null
        ) {
            selection[field] =
                input[field];
        }
    }

    return paymentsValidation
        .parsePaymentSchema(
            paymentsValidation
                .paymentTargetSelectionSchema,

            selection,
        );
}

/* =========================================================
   EXTRACT PAYMENT SELECTION
========================================================= */

function extractPaymentSelection(
    input,
) {
    const selection = {};

    for (
        const field of [
            'paymentId',

            'paymentReference',
        ]
    ) {
        if (
            input?.[field] !== undefined
            && input[field] !== null
        ) {
            selection[field] =
                input[field];
        }
    }

    return paymentsValidation
        .parsePaymentSchema(
            paymentsValidation
                .paymentSelectionSchema,

            selection,
        );
}

/* =========================================================
   PAYMENT TARGET TYPE
========================================================= */

function getPaymentTargetType(
    selection,
) {
    if (
        selection.orderId !== undefined
        || selection.orderNumber !== undefined
    ) {
        return PAYMENT_SERVICE_TARGET_TYPES
            .ORDER;
    }

    return PAYMENT_SERVICE_TARGET_TYPES
        .PROGRAM_REGISTRATION;
}

/* =========================================================
   PAYMENT TARGET FEATURE GUARD

   Historical retrieval is not made dependent
   on Checkout or Shipping being enabled.
========================================================= */

export function assertPaymentTargetAvailable(
    targetType,
) {
    if (
        targetType
        === PAYMENT_SERVICE_TARGET_TYPES.ORDER
    ) {
        if (
            ordersConfig.enabled !== true
        ) {
            throw serviceError(
                'Order services are currently unavailable.',

                'ORDERS_DISABLED',

                503,
            );
        }

        return true;
    }

    if (
        targetType
        === PAYMENT_SERVICE_TARGET_TYPES
            .PROGRAM_REGISTRATION
    ) {
        if (
            programsConfig.enabled !== true
        ) {
            throw serviceError(
                'Program services are currently unavailable.',

                'PROGRAMS_DISABLED',

                503,
            );
        }

        return true;
    }

    throw serviceError(
        'The payment target is invalid.',

        PAYMENT_SERVICE_ERROR_CODES
            .INVALID_PAYMENT_TARGET,

        422,
    );
}

/* =========================================================
   REQUIRE PAYMENT TARGET FOR CREATION

   Additional creation-specific guards.

   These do not apply to historical reads.
========================================================= */

export function assertPaymentTargetCreationAvailable(
    targetType,
) {
    assertPaymentTargetAvailable(
        targetType,
    );

    if (
        targetType
        === PAYMENT_SERVICE_TARGET_TYPES.ORDER

        && (
            checkoutConfig.enabled !== true

            || ordersConfig.creationEnabled
            !== true
        )
    ) {
        throw serviceError(
            'Order payment creation is currently unavailable.',

            'ORDER_PAYMENT_CREATION_DISABLED',

            503,
        );
    }

    return true;
}

/* =========================================================
   REPOSITORY PAYMENT RESPONSE EXTRACTION
========================================================= */

function extractRepositoryPayment(
    result,
) {
    if (
        result === null
        || result === undefined
    ) {
        throw serviceError(
            'The requested payment was not found.',

            PAYMENT_SERVICE_ERROR_CODES
                .PAYMENT_NOT_FOUND,

            404,
        );
    }

    const payment =
        result.payment ?? result;

    if (
        !isObject(payment)
    ) {
        throw serviceError(
            'The payment repository returned an invalid response.',

            PAYMENT_SERVICE_ERROR_CODES
                .INVALID_REPOSITORY_RESPONSE,

            500,
        );
    }

    return payment;
}

/* =========================================================
   NORMALIZE OPTIONAL IDENTIFIER
========================================================= */

function normalizeOptionalIdentifier(
    value,
) {
    if (
        value === undefined
        || value === null
    ) {
        return null;
    }

    return paymentsValidation
        .normalizeValidatedPaymentIdentifier(
            value,
        );
}

/* =========================================================
   VALIDATE PAYMENT OWNERSHIP RESPONSE

   The repository remains responsible for
   SQL ownership predicates.

   This is an additional consistency check.
========================================================= */

function assertPaymentResponseOwnership(
    payment,

    customerContext,
) {
    if (
        payment.customerId !== undefined
        && payment.customerId !== null
    ) {
        const returnedCustomerId =
            normalizeOptionalIdentifier(
                payment.customerId,
            );

        if (
            returnedCustomerId
            !== customerContext.customerId
        ) {
            throw serviceError(
                'The requested payment was not found.',

                PAYMENT_SERVICE_ERROR_CODES
                    .PAYMENT_NOT_FOUND,

                404,
            );
        }
    }

    return true;
}

/* =========================================================
   VALIDATE PAYMENT SELECTION RESPONSE
========================================================= */

function assertPaymentResponseSelection(
    payment,

    selection,
) {
    const expected =
        extractPaymentSelection(
            selection,
        );

    if (
        expected.paymentId !== undefined
    ) {
        const actualId =
            normalizeOptionalIdentifier(
                payment.id
                ?? payment.paymentId,
            );

        if (
            actualId !== expected.paymentId
        ) {
            throw serviceError(
                'The payment response does not match the request.',

                PAYMENT_SERVICE_ERROR_CODES
                    .PAYMENT_RESPONSE_MISMATCH,

                500,
            );
        }
    }

    if (
        expected.paymentReference !== undefined
    ) {
        const reference =
            payment.paymentReference
            ?? payment.reference;

        if (
            reference
            !== expected.paymentReference
        ) {
            throw serviceError(
                'The payment response does not match the request.',

                PAYMENT_SERVICE_ERROR_CODES
                    .PAYMENT_RESPONSE_MISMATCH,

                500,
            );
        }
    }

    return true;
}

/* =========================================================
   NORMALIZE STORED PAYMENT STATUS

   No frontend-only status is accepted as
   a database payment record status.
========================================================= */

export function normalizeStoredPaymentStatus(
    status,
) {
    return paymentsValidation
        .parsePaymentSchema(
            paymentsValidation
                .paymentRecordStatusSchema,

            status,

            {
                code:
                    PAYMENT_SERVICE_ERROR_CODES
                        .INVALID_PAYMENT_STATUS,
            },
        );
}

/* =========================================================
   SANDBOX PAYMENT DETECTION
========================================================= */

export function isSandboxPayment(
    payment,
) {
    return (
        payment?.method === 'sandbox'

        && (
            payment?.isTest === true
            || payment?.isTest === 1
        )
    );
}

/* =========================================================
   REQUIRE SANDBOX PAYMENT RECORD
========================================================= */

export function assertSandboxPaymentRecord(
    payment,
) {
    if (
        !isSandboxPayment(payment)
    ) {
        throw serviceError(
            'The requested record is not a sandbox payment.',

            PAYMENT_SERVICE_ERROR_CODES
                .INVALID_SANDBOX_PAYMENT,

            409,
        );
    }

    return true;
}

/* =========================================================
   PUBLIC PAYMENT STATUS MAPPING

   Completed sandbox payments must not
   become verified paid responses.

   For public compatibility:
   - Pending remains pending.
   - Failed remains failed.
   - Cancelled remains cancelled.
   - Refunded remains refunded.
   - Completed remains unverified pending.

   The exact database status is retained
   separately as recordStatus.
========================================================= */

export function mapPublicPaymentStatus(
    recordStatus,
) {
    const status =
        normalizeStoredPaymentStatus(
            recordStatus,
        );

    if (
        status === 'completed'
    ) {
        return 'pending';
    }

    return status;
}

/* =========================================================
   NORMALIZE STORED DATE
========================================================= */

function normalizeStoredDate(
    value,
) {
    if (
        value === undefined
        || value === null
    ) {
        return null;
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
        return null;
    }

    return date.toISOString();
}

/* =========================================================
   ASSESS PAYMENT EXPIRY

   The current payments table does not
   contain an expires_at column.

   Expiry is calculated as an assessment,
   not represented as a persisted status.
========================================================= */

export function evaluatePaymentExpiry(
    payment,

    {
        now = new Date(),
    } = {},
) {
    if (
        !isObject(payment)
    ) {
        throw serviceError(
            'A payment record is required.',

            'INVALID_PAYMENT_RECORD',

            422,
        );
    }

    const assessedAt =
        now instanceof Date
            ? now
            : new Date(now);

    if (
        !Number.isFinite(
            assessedAt.getTime(),
        )
    ) {
        throw serviceError(
            'The payment assessment date is invalid.',

            'INVALID_PAYMENT_ASSESSMENT_DATE',

            422,
        );
    }

    const createdAt =
        normalizeStoredDate(
            payment.createdAt,
        );

    const expiryMinutes =
        paymentsConfig.expiryMinutes;

    const validExpiryConfiguration =
        Number.isSafeInteger(expiryMinutes)
        && expiryMinutes > 0;

    const status =
        normalizeStoredPaymentStatus(
            payment.recordStatus
            ?? payment.status,
        );

    if (
        !createdAt
        || !validExpiryConfiguration
    ) {
        return {
            expiryKnown:
                false,

            estimatedExpiresAt:
                null,

            expired:
                false,

            requiresReconciliation:
                status === 'pending',

            canAutomaticallyCancel:
                false,

            persisted:
                false,

            assessedAt:
                assessedAt.toISOString(),
        };
    }

    const expiryTimestamp =
        new Date(createdAt).getTime()

        + expiryMinutes * 60_000;

    const expired =
        status === 'pending'

        && assessedAt.getTime()
        >= expiryTimestamp;

    return {
        expiryKnown:
            true,

        estimatedExpiresAt:
            new Date(
                expiryTimestamp,
            ).toISOString(),

        expired,

        requiresReconciliation:
            expired,

        canAutomaticallyCancel:
            false,

        persisted:
            false,

        assessedAt:
            assessedAt.toISOString(),
    };
}

/* =========================================================
   PAYMENT RETRY ELIGIBILITY

   A retry creates a separate payment attempt.

   Existing payment records must not be reset
   from failed or cancelled back to pending.
========================================================= */

export function evaluatePaymentRetryEligibility(
    payment,
) {
    const status =
        normalizeStoredPaymentStatus(
            payment.recordStatus
            ?? payment.status,
        );

    const statusEligible =
        status === 'failed'
        || status === 'cancelled';

    const blockers = [];

    if (!statusEligible) {
        blockers.push(
            'PAYMENT_STATUS_NOT_RETRYABLE',
        );
    }

    if (
        !PAYMENT_SERVICE_CAPABILITIES
            .persistentIdempotency
    ) {
        blockers.push(
            'PERSISTENT_IDEMPOTENCY_REQUIRED',
        );
    }

    if (
        !PAYMENT_SERVICE_CAPABILITIES
            .providerPaymentRetry
    ) {
        blockers.push(
            'PAYMENT_PROVIDER_RETRY_REQUIRED',
        );
    }

    return {
        status,

        statusEligible,

        canRetry:
            false,

        requiresNewPaymentAttempt:
            true,

        parentEligibilityVerified:
            false,

        duplicatePaymentProtectionRequired:
            true,

        blockers,
    };
}

/* =========================================================
   PAYMENT CANCELLATION ELIGIBILITY
========================================================= */

export function evaluatePaymentCancellationEligibility(
    payment,
) {
    const status =
        normalizeStoredPaymentStatus(
            payment.recordStatus
            ?? payment.status,
        );

    const statusEligible =
        status === 'pending';

    const blockers = [];

    if (!statusEligible) {
        blockers.push(
            'PAYMENT_STATUS_NOT_CANCELLABLE',
        );
    }

    if (
        !PAYMENT_SERVICE_CAPABILITIES
            .persistentIdempotency
    ) {
        blockers.push(
            'PERSISTENT_IDEMPOTENCY_REQUIRED',
        );
    }

    if (
        !PAYMENT_SERVICE_CAPABILITIES
            .providerPaymentCancellation
    ) {
        blockers.push(
            'PROVIDER_CANCELLATION_REQUIRED',
        );
    }

    return {
        status,

        statusEligible,

        canCancel:
            false,

        providerCancellationVerified:
            false,

        cancellationReasonPersisted:
            false,

        requiresRefund:
            status === 'completed',

        blockers,
    };
}

/* =========================================================
   PUBLIC PAYMENT SERIALIZATION

   Internal sandbox records are not exposed
   as real customer payment attempts.

   The current frontend requires an orderId.
   Program registration responses remain
   backend extensions.
========================================================= */

export function mapCustomerPayment(
    payment,
) {
    if (
        !isObject(payment)
    ) {
        throw serviceError(
            'The stored payment record is invalid.',

            PAYMENT_SERVICE_ERROR_CODES
                .INVALID_REPOSITORY_RESPONSE,

            500,
        );
    }

    const id =
        normalizeOptionalIdentifier(
            payment.id
            ?? payment.paymentId,
        );

    if (!id) {
        throw serviceError(
            'The stored payment identifier is invalid.',

            PAYMENT_SERVICE_ERROR_CODES
                .INVALID_REPOSITORY_RESPONSE,

            500,
        );
    }

    const orderId =
        normalizeOptionalIdentifier(
            payment.orderId,
        );

    const programRegistrationId =
        normalizeOptionalIdentifier(
            payment.programRegistrationId,
        );

    if (
        Number(orderId !== null)

        + Number(
            programRegistrationId !== null,
        )

        !== 1
    ) {
        throw serviceError(
            'The stored payment target is inconsistent.',

            PAYMENT_SERVICE_ERROR_CODES
                .INVALID_REPOSITORY_RESPONSE,

            500,
        );
    }

    const method =
        payment.method;

    const recordStatus =
        normalizeStoredPaymentStatus(
            payment.recordStatus
            ?? payment.status,
        );

    const reference =
        paymentsValidation
            .normalizeValidatedPaymentReference(
                payment.paymentReference
                ?? payment.reference,
            );

    const amount =
        normalizeServicePaymentAmount(
            payment.amount,
        );

    const currency =
        normalizeServicePaymentCurrency(
            payment.currency,
        );

    const expiry =
        evaluatePaymentExpiry({
            ...payment,

            recordStatus,
        });

    const sandbox =
        isSandboxPayment(
            payment,
        );

    const targetType =
        orderId !== null
            ? PAYMENT_SERVICE_TARGET_TYPES.ORDER
            : PAYMENT_SERVICE_TARGET_TYPES
                .PROGRAM_REGISTRATION;

    return {
        id,

        paymentId:
            id,

        orderId,

        programRegistrationId,

        targetType,

        reference,

        paymentReference:
            reference,

        method,

        paymentMethod:
            method,

        provider:
            null,

        status:
            mapPublicPaymentStatus(
                recordStatus,
            ),

        recordStatus,

        paymentStatus:
            mapPublicPaymentStatus(
                recordStatus,
            ),

        amount,

        currency,

        verified:
            false,

        providerVerified:
            false,

        settlementVerified:
            false,

        isTest:
            sandbox,

        isSandbox:
            sandbox,

        sandboxCompleted:
            sandbox
            && recordStatus === 'completed',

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
            normalizeStoredDate(
                payment.createdAt,
            ),

        updatedAt:
            normalizeStoredDate(
                payment.updatedAt,
            ),

        completedAt:
            normalizeStoredDate(
                payment.completedAt,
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
            expiry.estimatedExpiresAt,

        expiryAssessment:
            expiry,

        cancellationReason:
            null,

        cancellationReasonPersisted:
            false,

        frontendCompatible:
            orderId !== null
            && !sandbox
            && paymentsValidation
                .FRONTEND_PAYMENT_METHOD_VALUES
                .includes(method),
    };
}

/* =========================================================
   REQUIRE PUBLIC PAYMENT RECORD

   Current database records are test-only.

   Public live endpoints must not return
   sandbox attempts as real transactions.
========================================================= */

function assertPublicPaymentRecord(
    payment,
) {
    const method =
        payment?.method;

    if (
        payment?.isTest !== false

        || method === 'sandbox'

        || !paymentsValidation
            .FRONTEND_PAYMENT_METHOD_VALUES
            .includes(method)
    ) {
        throw serviceError(
            'The requested payment was not found.',

            PAYMENT_SERVICE_ERROR_CODES
                .PAYMENT_NOT_FOUND,

            404,
        );
    }

    return true;
}

/* =========================================================
   LOAD CUSTOMER PAYMENT

   Shared customer-scoped retrieval.

   The repository performs the ownership
   query against the associated parent.
========================================================= */

async function loadCustomerPayment(
    req,

    selection,

    {
        repositoryOperation =
        'getCustomerPaymentDetails',

        internalSandbox = false,
    } = {},
) {
    const customer =
        requirePaymentCustomerContext(
            req,
        );

    const normalizedSelection =
        extractPaymentSelection(
            selection,
        );

    const input =
        paymentsValidation
            .toCustomerPaymentRepositoryInput(
                normalizedSelection,

                customer,
            );

    const result =
        await executeRepository(
            repositoryOperation,

            input,
        );

    const payment =
        extractRepositoryPayment(
            result,
        );

    assertPaymentResponseOwnership(
        payment,

        customer,
    );

    assertPaymentResponseSelection(
        payment,

        normalizedSelection,
    );

    if (
        internalSandbox
    ) {
        assertSandboxPaymentRecord(
            payment,
        );
    } else {
        assertPublicPaymentRecord(
            payment,
        );
    }

    return payment;
}

/* =========================================================
   GET CUSTOMER PAYMENT DETAILS
========================================================= */

export async function getCustomerPaymentDetails(
    req,

    selection,
) {
    const payment =
        await loadCustomerPayment(
            req,

            selection,
        );

    return mapCustomerPayment(
        payment,
    );
}

/* =========================================================
   GET CUSTOMER PAYMENT STATUS

   This reads stored state.

   It does not query a provider or claim
   that external settlement was verified.
========================================================= */

export async function getCustomerPaymentStatus(
    req,

    selection,
) {
    const payment =
        await loadCustomerPayment(
            req,

            selection,

            {
                repositoryOperation:
                    'getCustomerPaymentStatus',
            },
        );

    return mapCustomerPayment(
        payment,
    );
}

/* =========================================================
   GET PAYMENT BY ID

   Convenience service interface.
========================================================= */

export async function getPaymentById(
    req,

    paymentId,
) {
    return getCustomerPaymentDetails(
        req,

        {
            paymentId,
        },
    );
}

/* =========================================================
   GET PAYMENT BY REFERENCE
========================================================= */

export async function getPaymentByReference(
    req,

    paymentReference,
) {
    return getCustomerPaymentDetails(
        req,

        {
            paymentReference,
        },
    );
}

/* =========================================================
   EXTRACT REPOSITORY PAYMENT COLLECTION
========================================================= */

function extractPaymentCollection(
    result,
) {
    const items =
        Array.isArray(result)
            ? result
            : result?.items
            ?? result?.payments;

    if (
        !Array.isArray(items)
    ) {
        throw serviceError(
            'The payment repository returned an invalid collection.',

            PAYMENT_SERVICE_ERROR_CODES
                .INVALID_REPOSITORY_RESPONSE,

            500,
        );
    }

    return items;
}

/* =========================================================
   FILTER PUBLIC PAYMENT COLLECTION

   Sandbox and unsupported records are
   excluded from public live history.
========================================================= */

function filterPublicPaymentCollection(
    items,
) {
    return items.filter(
        (payment) =>
            payment?.isTest === false

            && payment.method !== 'sandbox'

            && paymentsValidation
                .FRONTEND_PAYMENT_METHOD_VALUES
                .includes(
                    payment.method,
                ),
    );
}

/* =========================================================
   VERIFY COLLECTION OWNERSHIP
========================================================= */

function assertCollectionOwnership(
    items,

    customer,
) {
    for (
        const payment of items
    ) {
        assertPaymentResponseOwnership(
            payment,

            customer,
        );
    }
}

/* =========================================================
   LIST CUSTOMER PAYMENTS

   Backend extension.

   Pagination is delegated to the repository.

   Repository totals are not exposed after
   filtering test records, because those
   totals would no longer describe the
   public collection accurately.
========================================================= */

export async function listCustomerPayments(
    req,

    query = {},
) {
    const customer =
        requirePaymentCustomerContext(
            req,
        );

    const input =
        paymentsValidation
            .toCustomerPaymentsRepositoryInput(
                query,

                customer,
            );

    /*
     * The current database supports test
     * payment records only.
     *
     * A live-only repository pagination
     * query must be implemented before
     * public live history is activated.
     */

    if (
        !PAYMENT_SERVICE_CAPABILITIES
            .livePaymentPersistence
    ) {
        return {
            items:
                [],

            payments:
                [],

            pagination: {
                page:
                    input.page,

                limit:
                    input.limit,

                pageSize:
                    input.limit,

                total:
                    0,

                totalItems:
                    0,

                totalPages:
                    0,

                hasNextPage:
                    false,

                hasPreviousPage:
                    false,
            },

            available:
                false,

            liveHistoryAvailable:
                false,
        };
    }

    throw serviceError(
        'Live payment history pagination requires repository integration.',

        PAYMENT_SERVICE_ERROR_CODES
            .INTEGRATION_INCOMPLETE,

        503,
    );
}

/* =========================================================
   LIST CUSTOMER ORDER PAYMENTS

   The repository verifies order ownership.

   Checkout and Shipping availability do
   not determine historical access.
========================================================= */

export async function listCustomerOrderPayments(
    req,

    selection,
) {
    const customer =
        requirePaymentCustomerContext(
            req,
        );

    assertPaymentTargetAvailable(
        PAYMENT_SERVICE_TARGET_TYPES.ORDER,
    );

    if (
        ordersConfig.historyEnabled
        !== true
    ) {
        throw serviceError(
            'Order history is currently unavailable.',

            'ORDER_HISTORY_DISABLED',

            503,
        );
    }

    const input =
        paymentsValidation
            .toOrderPaymentsRepositoryInput(
                selection,

                customer,
            );

    const result =
        await executeRepository(
            'listCustomerOrderPayments',

            input,
        );

    const records =
        extractPaymentCollection(
            result,
        );

    assertCollectionOwnership(
        records,

        customer,
    );

    if (
        input.orderId !== undefined
    ) {
        for (
            const record of records
        ) {
            if (
                normalizeOptionalIdentifier(
                    record.orderId,
                )

                !== input.orderId
            ) {
                throw serviceError(
                    'The payment history does not match the order.',

                    PAYMENT_SERVICE_ERROR_CODES
                        .PAYMENT_RESPONSE_MISMATCH,

                    500,
                );
            }
        }
    }

    const items =
        filterPublicPaymentCollection(
            records,
        ).map(
            mapCustomerPayment,
        );

    return {
        items,

        payments:
            items,
    };
}

/* =========================================================
   LIST PROGRAM REGISTRATION PAYMENTS

   Backend extension.

   Do not expose through the existing
   order-only frontend payment normalizer.
========================================================= */

export async function listCustomerProgramRegistrationPayments(
    req,

    selection,
) {
    const customer =
        requirePaymentCustomerContext(
            req,
        );

    assertPaymentTargetAvailable(
        PAYMENT_SERVICE_TARGET_TYPES
            .PROGRAM_REGISTRATION,
    );

    const input =
        paymentsValidation
            .toProgramRegistrationPaymentsRepositoryInput(
                selection,

                customer,
            );

    const result =
        await executeRepository(
            'listCustomerProgramRegistrationPayments',

            input,
        );

    const records =
        extractPaymentCollection(
            result,
        );

    assertCollectionOwnership(
        records,

        customer,
    );

    if (
        input.programRegistrationId
        !== undefined
    ) {
        for (
            const record of records
        ) {
            if (
                normalizeOptionalIdentifier(
                    record.programRegistrationId,
                )

                !== input.programRegistrationId
            ) {
                throw serviceError(
                    'The payment history does not match the registration.',

                    PAYMENT_SERVICE_ERROR_CODES
                        .PAYMENT_RESPONSE_MISMATCH,

                    500,
                );
            }
        }
    }

    const items =
        filterPublicPaymentCollection(
            records,
        ).map(
            mapCustomerPayment,
        );

    return {
        items,

        payments:
            items,

        frontendCompatible:
            false,
    };
}

/* =========================================================
   RESOLVE AUTHORITATIVE PAYMENT TARGET

   The existing repository reconciliation
   operation is used for customer-scoped
   target resolution.

   No client-provided amount is accepted.

   No guessed repository response fields
   are treated as authoritative.
========================================================= */

export async function resolveAuthoritativePaymentTarget(
    req,

    selection,
) {
    const customer =
        requirePaymentCustomerContext(
            req,
        );

    const normalizedSelection =
        extractPaymentTargetSelection(
            selection,
        );

    const targetType =
        getPaymentTargetType(
            normalizedSelection,
        );

    assertPaymentTargetAvailable(
        targetType,
    );

    const input =
        paymentsValidation
            .toPaymentReconciliationRepositoryInput(
                normalizedSelection,

                customer,
            );

    const reconciliation =
        await executeRepository(
            'getCustomerPaymentReconciliation',

            input,
        );

    if (
        !isObject(reconciliation)
    ) {
        throw serviceError(
            'The associated payment target was not found.',

            PAYMENT_SERVICE_ERROR_CODES
                .PAYMENT_TARGET_NOT_FOUND,

            404,
        );
    }

    /*
     * The complete repository target DTO
     * has not yet been verified.
     *
     * Retain the reconciliation result for
     * trusted internal processing.
     *
     * Do not infer the payable amount from
     * arbitrary properties or historical
     * payment attempts.
     */

    return {
        targetType,

        selection:
            normalizedSelection,

        reconciliation,

        authoritativePricingVerified:
            false,

        finalTransactionVerificationRequired:
            true,

        canInitiatePayment:
            false,
    };
}

/* =========================================================
   PAYMENT CREATION BLOCKERS
========================================================= */

export function getPaymentCreationBlockers() {
    const blockers = [];

    if (
        paymentsConfig.enabled !== true
    ) {
        blockers.push(
            'PAYMENTS_DISABLED',
        );
    }

    if (
        !PAYMENT_SERVICE_CAPABILITIES
            .livePaymentPersistence
    ) {
        blockers.push(
            'LIVE_PAYMENT_PERSISTENCE_REQUIRED',
        );
    }

    if (
        !PAYMENT_SERVICE_CAPABILITIES
            .persistentIdempotency
    ) {
        blockers.push(
            'PERSISTENT_IDEMPOTENCY_REQUIRED',
        );
    }

    if (
        !PAYMENT_SERVICE_CAPABILITIES
            .providerSettlementVerification
    ) {
        blockers.push(
            'PROVIDER_SETTLEMENT_VERIFICATION_REQUIRED',
        );
    }

    blockers.push(
        'AUTHORITATIVE_TARGET_CONTRACT_VERIFICATION_REQUIRED',
    );

    blockers.push(
        'FINAL_TRANSACTION_PRICING_VERIFICATION_REQUIRED',
    );

    return blockers;
}

/* =========================================================
   PREPARE PAYMENT INITIATION

   Validates the public request and trusted
   customer context.

   This function performs no mutation.
========================================================= */

export async function preparePaymentInitiation(
    req,

    body,

    idempotencyKey,
) {
    const customer =
        requirePaymentCustomerContext(
            req,
        );

    const input =
        paymentsValidation
            .toInitiatePaymentRepositoryInput(
                body,

                idempotencyKey,

                customer,
            );

    const selection =
        extractPaymentTargetSelection(
            input,
        );

    const targetType =
        getPaymentTargetType(
            selection,
        );

    assertPaymentTargetCreationAvailable(
        targetType,
    );

    const methodAvailability =
        evaluatePaymentMethodAvailability(
            input.method,
        );

    const blockers =
        new Set([
            ...getPaymentCreationBlockers(),

            ...methodAvailability.blockers,
        ]);

    return {
        repositoryInput:
            input,

        targetType,

        method:
            input.method,

        methodAvailability,

        customerAuthenticated:
            true,

        targetOwnershipVerified:
            false,

        authoritativePricingVerified:
            false,

        persistentIdempotencyVerified:
            false,

        providerReady:
            false,

        canInitiatePayment:
            false,

        blockers:
            [...blockers],
    };
}

/* =========================================================
   ASSERT PAYMENT INITIATION INTEGRATIONS
========================================================= */

export function assertPaymentInitiationIntegrationsReady(
    body,
) {
    paymentsValidation
        .assertPublicPaymentInitiationReady(
            body,
        );

    assertPersistentPaymentIdempotency();

    assertLivePaymentsEnabled();
}

/* =========================================================
   INITIATE CUSTOMER PAYMENT

   POST /payments/initiate

   Live payment creation remains blocked.

   No fake payment intent, redirect URL,
   receipt or provider transaction reference
   is generated.
========================================================= */

export async function initiatePayment(
    req,

    body,

    idempotencyKey,
) {
    const prepared =
        await preparePaymentInitiation(
            req,

            body,

            idempotencyKey,
        );

    assertPaymentInitiationIntegrationsReady(
        body,
    );

    if (
        !prepared.canInitiatePayment
    ) {
        throw serviceError(
            'Payment initiation integration is incomplete.',

            PAYMENT_SERVICE_ERROR_CODES
                .INTEGRATION_INCOMPLETE,

            503,

            prepared.blockers.map(
                (code) => ({
                    code,
                }),
            ),
        );
    }

    /*
     * Future repository delegation belongs
     * here once every guard is satisfied.
     *
     * createCustomerPayment must own the
     * transaction and persistent idempotency.
     */

    throw serviceError(
        'Live payment creation is unavailable.',

        PAYMENT_SERVICE_ERROR_CODES
            .LIVE_PAYMENTS_UNAVAILABLE,

        503,
    );
}

/* =========================================================
   PREPARE PAYMENT RETRY
========================================================= */

export async function preparePaymentRetry(
    req,

    selection,

    body = {},

    idempotencyKey,
) {
    const customer =
        requirePaymentCustomerContext(
            req,
        );

    const normalizedSelection =
        extractPaymentSelection(
            selection,
        );

    const prepared =
        paymentsValidation
            .toRetryPaymentRepositoryInput(
                normalizedSelection,

                body,

                idempotencyKey,

                customer,
            );

    const payment =
        await loadCustomerPayment(
            req,

            normalizedSelection,
        );

    const eligibility =
        evaluatePaymentRetryEligibility(
            payment,
        );

    if (
        !eligibility.statusEligible
    ) {
        throw serviceError(
            'This payment cannot be retried in its current state.',

            PAYMENT_SERVICE_ERROR_CODES
                .PAYMENT_RETRY_NOT_ALLOWED,

            409,
        );
    }

    const method =
        prepared.requestedMethod
        ?? payment.method;

    const methodAvailability =
        evaluatePaymentMethodAvailability(
            method,
        );

    return {
        repositoryInput:
            prepared.repositoryInput,

        payment:
            mapCustomerPayment(
                payment,
            ),

        requestedMethod:
            method,

        methodAvailability,

        eligibility,

        canRetry:
            false,

        parentPricingRevalidationRequired:
            true,

        providerSwitchVerified:
            false,

        persistentIdempotencyVerified:
            false,
    };
}

/* =========================================================
   RETRY CUSTOMER PAYMENT

   POST /payments/:id/retry
========================================================= */

export async function retryPayment(
    req,

    selection,

    body = {},

    idempotencyKey,
) {
    requirePaymentCustomerContext(
        req,
    );

    paymentsValidation
        .parsePaymentSchema(
            paymentsValidation
                .retryPaymentBodySchema,

            body,
        );

    paymentsValidation
        .parsePaymentSchema(
            paymentsValidation
                .paymentIdempotencyKeySchema,

            idempotencyKey,
        );

    extractPaymentSelection(
        selection,
    );

    paymentsValidation
        .assertPublicPaymentRetryReady(
            body,
        );

    assertPersistentPaymentIdempotency();

    assertLivePaymentsEnabled();

    throw serviceError(
        'Payment retry integration is incomplete.',

        PAYMENT_SERVICE_ERROR_CODES
            .INTEGRATION_INCOMPLETE,

        503,
    );
}

/* =========================================================
   PREPARE PAYMENT CANCELLATION
========================================================= */

export async function preparePaymentCancellation(
    req,

    selection,

    body = {},

    idempotencyKey,
) {
    const customer =
        requirePaymentCustomerContext(
            req,
        );

    const normalizedSelection =
        extractPaymentSelection(
            selection,
        );

    const prepared =
        paymentsValidation
            .toCancelPaymentRepositoryInput(
                normalizedSelection,

                body,

                idempotencyKey,

                customer,
            );

    const payment =
        await loadCustomerPayment(
            req,

            normalizedSelection,
        );

    const eligibility =
        evaluatePaymentCancellationEligibility(
            payment,
        );

    if (
        !eligibility.statusEligible
    ) {
        throw serviceError(
            'This payment cannot be cancelled in its current state.',

            PAYMENT_SERVICE_ERROR_CODES
                .PAYMENT_CANCELLATION_NOT_ALLOWED,

            409,
        );
    }

    return {
        repositoryInput:
            prepared.repositoryInput,

        payment:
            mapCustomerPayment(
                payment,
            ),

        cancellationReason:
            prepared.cancellationReason,

        cancellationReasonPersisted:
            false,

        eligibility,

        canCancel:
            false,

        providerCancellationVerified:
            false,

        persistentIdempotencyVerified:
            false,

        parentLifecycleMutationApplied:
            false,
    };
}

/* =========================================================
   CANCEL CUSTOMER PAYMENT

   POST /payments/:id/cancel

   Payment cancellation must not silently
   cancel the associated order or registration.
========================================================= */

export async function cancelPayment(
    req,

    selection,

    body = {},

    idempotencyKey,
) {
    requirePaymentCustomerContext(
        req,
    );

    extractPaymentSelection(
        selection,
    );

    paymentsValidation
        .parsePaymentSchema(
            paymentsValidation
                .cancelPaymentBodySchema,

            body,
        );

    paymentsValidation
        .parsePaymentSchema(
            paymentsValidation
                .paymentIdempotencyKeySchema,

            idempotencyKey,
        );

    paymentsValidation
        .assertPublicPaymentCancellationReady();

    assertPersistentPaymentIdempotency();

    throw serviceError(
        'Payment cancellation integration is incomplete.',

        PAYMENT_SERVICE_ERROR_CODES
            .INTEGRATION_INCOMPLETE,

        503,
    );
}

/* =========================================================
   INTERNAL SANDBOX AUTHORIZATION

   Sandbox mutation functions require a
   module-private authorization token.

   An HTTP request cannot provide this token.

   The token is intentionally not exported.

   No external sandbox mutation runner has
   been connected at this development stage.
========================================================= */

const INTERNAL_SANDBOX_AUTHORITY =
    Symbol(
        'SUE_INTERNAL_SANDBOX_AUTHORITY',
    );

function assertInternalSandboxAuthority(
    authority,
) {
    if (
        authority
        !== INTERNAL_SANDBOX_AUTHORITY
    ) {
        throw serviceError(
            'A trusted internal payment operation is required.',

            PAYMENT_SERVICE_ERROR_CODES
                .INTERNAL_OPERATION_REQUIRED,

            403,
        );
    }

    return true;
}

/* =========================================================
   INTERNAL SANDBOX PAYMENT SERIALIZATION

   The stored sandbox status is preserved.

   A completed simulation never becomes
   verified external settlement.
========================================================= */

export function mapInternalSandboxPayment(
    payment,
) {
    assertSandboxPaymentRecord(
        payment,
    );

    const mapped =
        mapCustomerPayment(
            payment,
        );

    return {
        ...mapped,

        status:
            mapped.recordStatus,

        paymentStatus:
            mapped.recordStatus,

        isTest:
            true,

        isSandbox:
            true,

        simulated:
            true,

        verified:
            false,

        providerVerified:
            false,

        settlementVerified:
            false,

        realFundsTransferred:
            false,

        orderConfirmed:
            false,

        registrationConfirmed:
            false,

        inventoryMutationApplied:
            false,

        frontendCompatible:
            false,
    };
}

/* =========================================================
   INTERNAL SANDBOX PAYMENT DETAILS
========================================================= */

export async function getInternalSandboxPaymentDetails(
    req,

    selection,

    authority,
) {
    assertInternalSandboxAuthority(
        authority,
    );

    assertInternalSandboxEnabled();

    const payment =
        await loadCustomerPayment(
            req,

            selection,

            {
                internalSandbox:
                    true,
            },
        );

    return mapInternalSandboxPayment(
        payment,
    );
}

/* =========================================================
   INTERNAL SANDBOX CREATION PREPARATION

   Repository remains responsible for:
   - Target ownership
   - Target locking
   - Stored amount and currency
   - Duplicate attempt prevention
   - Test-only persistence
========================================================= */

export function prepareInternalSandboxPayment(
    req,

    input,

    authority,
) {
    assertInternalSandboxAuthority(
        authority,
    );

    assertInternalSandboxEnabled();

    const customer =
        requirePaymentCustomerContext(
            req,
        );

    const repositoryInput =
        paymentsValidation
            .toCreateSandboxPaymentRepositoryInput(
                input,

                customer,
            );

    const targetType =
        getPaymentTargetType(
            extractPaymentTargetSelection(
                repositoryInput,
            ),
        );

    assertPaymentTargetAvailable(
        targetType,
    );

    return {
        repositoryInput,

        targetType,

        sandbox:
            true,

        realFundsTransferred:
            false,

        authoritativePricingVerified:
            false,

        transactionVerificationRequired:
            true,

        persistentIdempotencyVerified:
            false,
    };
}

/* =========================================================
   CREATE INTERNAL SANDBOX PAYMENT

   No public route may call this function.

   Persistent idempotency restrictions
   remain in effect.
========================================================= */

export async function createInternalSandboxPayment(
    req,

    input,

    authority,
) {
    prepareInternalSandboxPayment(
        req,

        input,

        authority,
    );

    /*
     * Sandbox creation is deliberately
     * blocked at service level until the
     * trusted runner and exact repository
     * mutation contract are verified.
     */

    assertPersistentPaymentIdempotency();

    throw serviceError(
        'Internal sandbox creation integration is incomplete.',

        PAYMENT_SERVICE_ERROR_CODES
            .INTEGRATION_INCOMPLETE,

        503,
    );
}

/* =========================================================
   PREPARE INTERNAL SANDBOX SIMULATION
========================================================= */

export async function prepareInternalSandboxSimulation(
    req,

    input,

    authority,
) {
    assertInternalSandboxAuthority(
        authority,
    );

    assertInternalSimulationEnabled();

    const customer =
        requirePaymentCustomerContext(
            req,
        );

    const repositoryInput =
        paymentsValidation
            .toSimulateSandboxPaymentRepositoryInput(
                input,

                customer,
            );

    const selection =
        extractPaymentSelection(
            repositoryInput,
        );

    const payment =
        await loadCustomerPayment(
            req,

            selection,

            {
                internalSandbox:
                    true,
            },
        );

    const status =
        normalizeStoredPaymentStatus(
            payment.status,
        );

    if (
        status !== 'pending'
    ) {
        throw serviceError(
            'Only pending sandbox payments can be simulated.',

            'INVALID_SANDBOX_PAYMENT_TRANSITION',

            409,
        );
    }

    paymentsValidation
        .validateSandboxPaymentStatusTransition({
            ...selection,

            expectedStatus:
                status,

            nextStatus:
                repositoryInput.outcome,
        });

    return {
        repositoryInput,

        payment:
            mapInternalSandboxPayment(
                payment,
            ),

        expectedStatus:
            status,

        nextStatus:
            repositoryInput.outcome,

        requiresTransactionLock:
            true,

        providerSettlementVerified:
            false,

        parentLifecycleMutationAllowed:
            false,
    };
}

/* =========================================================
   SIMULATE INTERNAL SANDBOX PAYMENT

   Simulation must not update:
   - orders.payment_status
   - orders.status
   - program registration confirmation
   - inventory
   - coupons

   Repository mutation contract verification
   is required before execution.
========================================================= */

export async function simulateInternalSandboxPayment(
    req,

    input,

    authority,
) {
    await prepareInternalSandboxSimulation(
        req,

        input,

        authority,
    );

    throw serviceError(
        'Sandbox simulation execution has not been integrated.',

        PAYMENT_SERVICE_ERROR_CODES
            .INTEGRATION_INCOMPLETE,

        503,
    );
}

/* =========================================================
   RETRY INTERNAL SANDBOX PAYMENT
========================================================= */

export async function retryInternalSandboxPayment(
    req,

    input,

    authority,
) {
    assertInternalSandboxAuthority(
        authority,
    );

    assertInternalSandboxEnabled();

    const customer =
        requirePaymentCustomerContext(
            req,
        );

    const repositoryInput =
        paymentsValidation
            .toRetrySandboxPaymentRepositoryInput(
                input,

                customer,
            );

    const payment =
        await loadCustomerPayment(
            req,

            extractPaymentSelection(
                repositoryInput,
            ),

            {
                internalSandbox:
                    true,
            },
        );

    const eligibility =
        evaluatePaymentRetryEligibility(
            payment,
        );

    if (
        !eligibility.statusEligible
    ) {
        throw serviceError(
            'The sandbox payment is not eligible for retry.',

            PAYMENT_SERVICE_ERROR_CODES
                .PAYMENT_RETRY_NOT_ALLOWED,

            409,
        );
    }

    assertPersistentPaymentIdempotency();

    throw serviceError(
        'Sandbox payment retry integration is incomplete.',

        PAYMENT_SERVICE_ERROR_CODES
            .INTEGRATION_INCOMPLETE,

        503,
    );
}

/* =========================================================
   CANCEL INTERNAL SANDBOX PAYMENT
========================================================= */

export async function cancelInternalSandboxPayment(
    req,

    input,

    authority,
) {
    assertInternalSandboxAuthority(
        authority,
    );

    assertInternalSandboxEnabled();

    const customer =
        requirePaymentCustomerContext(
            req,
        );

    const repositoryInput =
        paymentsValidation
            .toCancelSandboxPaymentRepositoryInput(
                input,

                customer,
            );

    const payment =
        await loadCustomerPayment(
            req,

            extractPaymentSelection(
                repositoryInput,
            ),

            {
                internalSandbox:
                    true,
            },
        );

    if (
        normalizeStoredPaymentStatus(
            payment.status,
        ) !== 'pending'
    ) {
        throw serviceError(
            'Only pending sandbox payments can be cancelled.',

            PAYMENT_SERVICE_ERROR_CODES
                .PAYMENT_CANCELLATION_NOT_ALLOWED,

            409,
        );
    }

    throw serviceError(
        'Sandbox cancellation execution has not been integrated.',

        PAYMENT_SERVICE_ERROR_CODES
            .INTEGRATION_INCOMPLETE,

        503,
    );
}

/* =========================================================
   PAYMENT RECONCILIATION

   Reconciliation is currently read-only.

   Stored payment completion is not
   sufficient evidence of provider settlement.
========================================================= */

export async function getCustomerPaymentReconciliation(
    req,

    selection,
) {
    const target =
        await resolveAuthoritativePaymentTarget(
            req,

            selection,
        );

    /*
     * Raw reconciliation data remains
     * internal until the repository DTO
     * has been fully verified.
     */

    return {
        targetType:
            target.targetType,

        selection:
            target.selection,

        reconciliation:
            target.reconciliation,

        readOnly:
            true,

        authoritativePricingVerified:
            false,

        providerReconciliationPerformed:
            false,

        providerSettlementVerified:
            false,

        settlementApplied:
            false,

        parentPaymentStatusUpdated:
            false,

        orderStatusUpdated:
            false,

        registrationStatusUpdated:
            false,

        inventoryUpdated:
            false,

        requiresProviderIntegration:
            true,
    };
}

/* =========================================================
   GET INTERNAL PAYMENT HISTORY

   Trusted internal development use only.

   This retains repository pagination
   without filtering out sandbox records.
========================================================= */

export async function listInternalSandboxPayments(
    req,

    query = {},

    authority,
) {
    assertInternalSandboxAuthority(
        authority,
    );

    assertInternalSandboxEnabled();

    const customer =
        requirePaymentCustomerContext(
            req,
        );

    const input =
        paymentsValidation
            .toCustomerPaymentsRepositoryInput(
                query,

                customer,
            );

    const result =
        await executeRepository(
            'listCustomerPayments',

            input,
        );

    const records =
        extractPaymentCollection(
            result,
        );

    assertCollectionOwnership(
        records,

        customer,
    );

    const items =
        records.map(
            mapInternalSandboxPayment,
        );

    return {
        items,

        payments:
            items,

        pagination:
            result?.pagination
            ?? null,

        isSandbox:
            true,

        publicHistory:
            false,
    };
}

/* =========================================================
   ASSESS PAYMENT STATUS TRANSITION

   Assessment only.

   No repository mutation is performed.
========================================================= */

export async function assessPaymentStatusTransition(
    req,

    input,

    authority,
) {
    assertInternalSandboxAuthority(
        authority,
    );

    assertInternalSandboxEnabled();

    const customer =
        requirePaymentCustomerContext(
            req,
        );

    const repositoryInput =
        paymentsValidation
            .toPaymentTransitionAssessmentInput(
                input,

                customer,
            );

    const payment =
        await loadCustomerPayment(
            req,

            extractPaymentSelection(
                repositoryInput,
            ),

            {
                internalSandbox:
                    true,
            },
        );

    const currentStatus =
        normalizeStoredPaymentStatus(
            payment.status,
        );

    if (
        currentStatus
        !== repositoryInput.expectedStatus
    ) {
        throw serviceError(
            'The payment status has changed.',

            'PAYMENT_STATUS_CONFLICT',

            409,
        );
    }

    const canTransition =
        requireRepositoryFunction(
            'canTransitionPaymentStatus',
        );

    const transitionAllowed =
        canTransition(
            currentStatus,

            repositoryInput.nextStatus,
        ) === true;

    return {
        paymentId:
            normalizeOptionalIdentifier(
                payment.id
                ?? payment.paymentId,
            ),

        currentStatus,

        nextStatus:
            repositoryInput.nextStatus,

        transitionAllowed,

        expectedStatusVerified:
            true,

        transactionLockRequired:
            true,

        canApply:
            false,

        mutationApplied:
            false,

        providerSettlementVerified:
            false,
    };
}

/* =========================================================
   GET PAYMENT EXPIRY ASSESSMENT

   Does not persist expired status or
   cancel an associated record.
========================================================= */

export async function getCustomerPaymentExpiryAssessment(
    req,

    selection,
) {
    const payment =
        await loadCustomerPayment(
            req,

            selection,
        );

    return {
        paymentId:
            normalizeOptionalIdentifier(
                payment.id
                ?? payment.paymentId,
            ),

        ...evaluatePaymentExpiry(
            payment,
        ),
    };
}

/* =========================================================
   GET INTERNAL SANDBOX EXPIRY ASSESSMENT
========================================================= */

export async function getInternalSandboxExpiryAssessment(
    req,

    selection,

    authority,
) {
    assertInternalSandboxAuthority(
        authority,
    );

    assertInternalSandboxEnabled();

    const payment =
        await loadCustomerPayment(
            req,

            selection,

            {
                internalSandbox:
                    true,
            },
        );

    return {
        paymentId:
            normalizeOptionalIdentifier(
                payment.id
                ?? payment.paymentId,
            ),

        ...evaluatePaymentExpiry(
            payment,
        ),

        isSandbox:
            true,
    };
}

/* =========================================================
   ASSESS PAYMENT SETTLEMENT READINESS

   This assessment cannot establish
   provider settlement.
========================================================= */

export function evaluatePaymentSettlementReadiness(
    payment,
) {
    const status =
        normalizeStoredPaymentStatus(
            payment.recordStatus
            ?? payment.status,
        );

    const sandbox =
        isSandboxPayment(
            payment,
        );

    const blockers = [];

    if (sandbox) {
        blockers.push(
            'SANDBOX_PAYMENT_NOT_REAL_SETTLEMENT',
        );
    }

    if (
        status !== 'completed'
    ) {
        blockers.push(
            'PAYMENT_NOT_COMPLETED',
        );
    }

    blockers.push(
        'PROVIDER_SETTLEMENT_VERIFICATION_REQUIRED',
    );

    blockers.push(
        'PERSISTENT_SETTLEMENT_IDEMPOTENCY_REQUIRED',
    );

    blockers.push(
        'PAYMENT_EVENT_PERSISTENCE_REQUIRED',
    );

    blockers.push(
        'PARENT_LIFECYCLE_INTEGRATION_REQUIRED',
    );

    return {
        recordStatus:
            status,

        isSandbox:
            sandbox,

        storedCompletion:
            status === 'completed',

        providerSettlementVerified:
            false,

        amountReceivedVerified:
            false,

        currencyReceivedVerified:
            false,

        providerTransactionVerified:
            false,

        canSettle:
            false,

        canConfirmOrder:
            false,

        canConfirmProgramRegistration:
            false,

        blockers,
    };
}

/* =========================================================
   ASSERT SETTLEMENT INTEGRATIONS
========================================================= */

export function assertPaymentSettlementIntegrationsReady(
    payment,
) {
    const assessment =
        evaluatePaymentSettlementReadiness(
            payment,
        );

    throw serviceError(
        'Payment settlement integration is incomplete.',

        PAYMENT_SERVICE_ERROR_CODES
            .SETTLEMENT_UNAVAILABLE,

        503,

        assessment.blockers.map(
            (code) => ({
                code,
            }),
        ),
    );
}

/* =========================================================
   ORDER PAYMENT SETTLEMENT GUARD

   Future order settlement must coordinate:
   - Verified provider settlement
   - Exact order amount and currency
   - Persistent idempotency
   - Order state transition
   - Inventory reservation completion

   The Payments service must not duplicate
   Orders persistence responsibilities.
========================================================= */

export function assertOrderPaymentSettlementReady() {
    throw serviceError(
        'Order payment settlement integration is incomplete.',

        'ORDER_PAYMENT_SETTLEMENT_UNAVAILABLE',

        503,
    );
}

/* =========================================================
   PROGRAM PAYMENT SETTLEMENT GUARD

   Program registration confirmation
   remains the responsibility of Programs.
========================================================= */

export function assertProgramPaymentSettlementReady() {
    throw serviceError(
        'Program registration payment settlement integration is incomplete.',

        'PROGRAM_PAYMENT_SETTLEMENT_UNAVAILABLE',

        503,
    );
}

/* =========================================================
   PAYMENT REFUND GUARD

   No refund provider operation or refund
   persistence infrastructure is available.
========================================================= */

export function assertPaymentRefundIntegrationsReady() {
    throw serviceError(
        'Payment refund integration is incomplete.',

        PAYMENT_SERVICE_ERROR_CODES
            .REFUNDS_UNAVAILABLE,

        503,
    );
}

/* =========================================================
   PAYMENT EXPIRY MUTATION GUARD

   Expiry assessments must not automatically
   cancel payments, orders or registrations.
========================================================= */

export function assertAutomaticPaymentExpiryReady() {
    throw serviceError(
        'Automatic payment expiry integration is incomplete.',

        'PAYMENT_EXPIRY_INTEGRATION_UNAVAILABLE',

        503,
    );
}

/* =========================================================
   PROVIDER CALLBACK GUARD

   No callback is accepted as verified
   provider settlement by this service.
========================================================= */

export function assertPaymentProviderCallbackReady() {
    throw serviceError(
        'Payment provider callback verification is unavailable.',

        'PAYMENT_CALLBACK_VERIFICATION_UNAVAILABLE',

        503,
    );
}

/* =========================================================
   PAYMENT SERVICE CAPABILITIES
========================================================= */

export function getPaymentServiceCapabilities() {
    return {
        ...PAYMENT_SERVICE_CAPABILITIES,

        paymentsEnabled:
            paymentsConfig.enabled === true,

        sandboxConfigured:
            paymentsConfig.sandboxEnabled === true,

        simulationConfigured:
            paymentsConfig.simulationEnabled === true,

        internalSandboxRunnerConnected:
            false,

        orderPaymentsConfigured:
            ordersConfig.enabled === true,

        programPaymentsConfigured:
            programsConfig.enabled === true,

        checkoutConfigured:
            checkoutConfig.enabled === true,

        livePaymentInitiationReady:
            false,

        livePaymentRetryReady:
            false,

        livePaymentCancellationReady:
            false,

        sandboxMutationExecutionReady:
            false,

        providerSettlementReady:
            false,

        authoritativeTargetContractVerified:
            false,

        persistentIdempotencyReady:
            false,

        creationBlockers:
            getPaymentCreationBlockers(),
    };
}

/* =========================================================
   PUBLIC SERVICE COMPATIBILITY ALIASES
========================================================= */

export const getPaymentDetails =
    getCustomerPaymentDetails;

export const getPaymentStatus =
    getCustomerPaymentStatus;

export const getOrderPayments =
    listCustomerOrderPayments;

export const getProgramRegistrationPayments =
    listCustomerProgramRegistrationPayments;

export const createCustomerPayment =
    initiatePayment;

export const retryCustomerPayment =
    retryPayment;

export const cancelCustomerPayment =
    cancelPayment;

/* =========================================================
   DEFAULT SERVICE EXPORT

   Only public-facing service operations
   are included in the default export.

   Internal sandbox operations are not
   included in this public service object.
========================================================= */

const paymentsService =
    Object.freeze({
        PAYMENT_SERVICE_ERROR_CODES,

        PAYMENT_SERVICE_LIMITS,

        PAYMENT_SERVICE_METHODS,

        PAYMENT_SERVICE_RECORD_STATUSES,

        PAYMENT_SERVICE_TARGET_TYPES,

        PaymentServiceError,

        getPaymentConfig,

        getPaymentMethods,

        getCustomerPaymentDetails,

        getCustomerPaymentStatus,

        getPaymentDetails,

        getPaymentStatus,

        getPaymentById,

        getPaymentByReference,

        listCustomerPayments,

        listCustomerOrderPayments,

        listCustomerProgramRegistrationPayments,

        getOrderPayments,

        getProgramRegistrationPayments,

        initiatePayment,

        createCustomerPayment,

        retryPayment,

        retryCustomerPayment,

        cancelPayment,

        cancelCustomerPayment,
    });

export default paymentsService;
