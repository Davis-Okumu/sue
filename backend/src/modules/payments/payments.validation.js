import { z } from 'zod';

import {
    paymentsConfig,
    ordersConfig,
    programsConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    PAYMENTS_REPOSITORY_LIMITS,
    PAYMENT_TARGET_TYPES,
    PAYMENT_RECORD_METHODS,
    PAYMENT_RECORD_STATUSES,
    PARENT_PAYMENT_STATUSES,
    PAYMENT_INTEGRATION_CAPABILITIES,

    normalizePaymentIdentifier,
    normalizePaymentReference,
    normalizePaymentSelection,
    normalizePaymentTargetSelection,
    normalizePaymentPagination,

    assertSandboxPaymentsEnabled,
    assertPaymentSimulationEnabled,
    assertLivePaymentsSupported,
    assertPersistentPaymentIdempotencySupported,
    assertPaymentTargetEnabled,
    assertGuestPaymentAccessSupported,

    canTransitionPaymentStatus,
    assertSandboxPaymentStatusTransition,
} from './payments.repository.js';

/* =========================================================
   SUE — PAYMENTS VALIDATION

   File:
   src/modules/payments/payments.validation.js

   Responsibilities:
   - Strict HTTP request validation
   - Payment configuration validation
   - Payment method discovery validation
   - Payment initiation validation
   - Customer payment identifier validation
   - Order payment reference validation
   - Program registration payment validation
   - Payment pagination and filtering
   - Payment retry validation
   - Payment cancellation validation
   - Idempotency header validation
   - Internal sandbox validation
   - Internal lifecycle validation
   - Repository input adaptation

   Security boundaries:
   - Customer identities originate from authentication.
   - Authoritative amounts originate from the database.
   - Public requests cannot establish provider settlement.
   - Sandbox operations cannot represent live payments.
   - Validation cannot bypass integration guards.
========================================================= */

/* =========================================================
   VALIDATION LIMITS
========================================================= */

export const PAYMENT_VALIDATION_LIMITS =
    Object.freeze({
        MAX_UNSIGNED_BIGINT:
            PAYMENTS_REPOSITORY_LIMITS
                .MAX_UNSIGNED_BIGINT,

        MAX_PAYMENT_REFERENCE_LENGTH:
            PAYMENTS_REPOSITORY_LIMITS
                .MAX_REFERENCE_LENGTH,

        MAX_PARENT_REFERENCE_LENGTH:
            PAYMENTS_REPOSITORY_LIMITS
                .MAX_PARENT_REFERENCE_LENGTH,

        MAX_MONEY_MINOR_UNITS:
            PAYMENTS_REPOSITORY_LIMITS
                .MAX_MONEY_MINOR_UNITS,

        MIN_IDEMPOTENCY_KEY_LENGTH:
            16,

        MAX_IDEMPOTENCY_KEY_LENGTH:
            200,

        MAX_QUOTE_ID_LENGTH:
            512,

        MAX_CANCELLATION_REASON_LENGTH:
            500,

        DEFAULT_PAGE_SIZE:
            PAYMENTS_REPOSITORY_LIMITS
                .DEFAULT_PAGE_SIZE,

        MAX_PAGE_SIZE:
            PAYMENTS_REPOSITORY_LIMITS
                .MAX_PAGE_SIZE,

        MAX_OFFSET:
            PAYMENTS_REPOSITORY_LIMITS
                .MAX_OFFSET,
    });

/* =========================================================
   FRONTEND PAYMENT METHODS

   These are recognized request values.

   Recognition does not imply availability.
========================================================= */

export const FRONTEND_PAYMENT_METHODS =
    Object.freeze({
        MPESA:
            'mpesa',

        CARD:
            'card',

        CASH_ON_DELIVERY:
            'cash_on_delivery',
    });

export const FRONTEND_PAYMENT_METHOD_VALUES =
    Object.freeze(
        Object.values(
            FRONTEND_PAYMENT_METHODS,
        ),
    );

/* =========================================================
   FRONTEND PAYMENT STATUSES

   These must not be written directly into
   the database payments.status column.
========================================================= */

export const FRONTEND_PAYMENT_STATUSES =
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
   INTERNAL PAYMENT METHODS
========================================================= */

export const INTERNAL_PAYMENT_METHODS =
    Object.freeze([
        PAYMENT_RECORD_METHODS.SANDBOX,
    ]);

/* =========================================================
   INTERNAL SANDBOX OUTCOMES
========================================================= */

export const SANDBOX_PAYMENT_OUTCOMES =
    Object.freeze([
        'completed',

        'failed',

        'cancelled',
    ]);

/* =========================================================
   VALIDATION OPERATIONS
========================================================= */

export const PAYMENT_VALIDATION_OPERATIONS =
    Object.freeze({
        CONFIG:
            'config',

        METHODS:
            'paymentMethods',

        INITIATE:
            'initiatePayment',

        PAYMENT_DETAILS:
            'paymentDetails',

        PAYMENT_STATUS:
            'paymentStatus',

        CUSTOMER_PAYMENTS:
            'customerPayments',

        ORDER_PAYMENTS:
            'orderPayments',

        PROGRAM_REGISTRATION_PAYMENTS:
            'programRegistrationPayments',

        RETRY:
            'retryPayment',

        CANCEL:
            'cancelPayment',

        INTERNAL_SANDBOX_CREATE:
            'internalSandboxCreate',

        INTERNAL_SANDBOX_SIMULATE:
            'internalSandboxSimulate',

        INTERNAL_SANDBOX_RETRY:
            'internalSandboxRetry',

        INTERNAL_SANDBOX_CANCEL:
            'internalSandboxCancel',

        INTERNAL_RECONCILIATION:
            'internalReconciliation',

        INTERNAL_TRANSITION:
            'internalTransition',
    });

/* =========================================================
   VALIDATION ERROR CODES
========================================================= */

export const PAYMENT_VALIDATION_ERROR_CODES =
    Object.freeze({
        VALIDATION_FAILED:
            'PAYMENT_VALIDATION_FAILED',

        INVALID_REQUEST:
            'INVALID_PAYMENT_REQUEST',

        INVALID_IDENTIFIER:
            'INVALID_PAYMENT_IDENTIFIER',

        INVALID_TARGET:
            'INVALID_PAYMENT_TARGET',

        INVALID_METHOD:
            'INVALID_PAYMENT_METHOD',

        INVALID_STATUS:
            'INVALID_PAYMENT_STATUS',

        INVALID_IDEMPOTENCY_KEY:
            'INVALID_IDEMPOTENCY_KEY',

        INVALID_CANCELLATION_REASON:
            'INVALID_CANCELLATION_REASON',

        INVALID_PAGINATION:
            'INVALID_PAYMENT_PAGINATION',

        INVALID_TRANSITION:
            'INVALID_PAYMENT_STATUS_TRANSITION',

        AUTH_REQUIRED:
            'AUTH_REQUIRED',

        INTERNAL_OPERATION_REQUIRED:
            'INTERNAL_PAYMENT_OPERATION_REQUIRED',

        PAYMENTS_DISABLED:
            'PAYMENTS_DISABLED',

        PAYMENT_METHOD_UNAVAILABLE:
            'PAYMENT_METHOD_UNAVAILABLE',

        PAYMENT_INTEGRATION_INCOMPLETE:
            'PAYMENT_INTEGRATION_INCOMPLETE',

        INVALID_VALIDATED_REQUEST:
            'INVALID_VALIDATED_PAYMENT_REQUEST',
    });

/* =========================================================
   VALIDATION ERROR
========================================================= */

export class PaymentValidationError extends ApiError {
    constructor(
        message =
        'The payment request contains invalid information.',

        code =
        PAYMENT_VALIDATION_ERROR_CODES
            .VALIDATION_FAILED,

        details = [],

        statusCode = 422,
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
            'PaymentValidationError';
    }
}

/* =========================================================
   PRIVATE VALIDATION ERROR HELPER
========================================================= */

function validationError(
    message,

    code,

    details = [],

    statusCode = 422,
) {
    return new PaymentValidationError(
        message,

        code,

        details,

        statusCode,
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
   CONTROL CHARACTER CHECK
========================================================= */

function containsControlCharacters(value) {
    return /[\u0000-\u001f\u007f]/.test(
        value,
    );
}

/* =========================================================
   EMPTY REQUEST OBJECT

   Unknown fields are rejected rather than
   silently removed.
========================================================= */

export const emptyPaymentObjectSchema =
    z.object({}).strict();

/* =========================================================
   POSITIVE BIGINT IDENTIFIER

   BIGINT identifiers remain strings.

   Unsafe JavaScript integers are rejected.
========================================================= */

export const paymentIdentifierSchema =
    z.preprocess(
        (value) => {
            if (
                typeof value === 'bigint'
            ) {
                return value.toString();
            }

            if (
                typeof value === 'number'
                && Number.isSafeInteger(value)
            ) {
                return String(value);
            }

            if (
                typeof value === 'string'
            ) {
                return value.trim();
            }

            return value;
        },

        z.string()
            .regex(
                /^[1-9]\d{0,19}$/,

                'A positive identifier is required.',
            )
            .refine(
                (value) => {
                    if (
                        !/^[1-9]\d{0,19}$/
                            .test(value)
                    ) {
                        return false;
                    }

                    return (
                        BigInt(value)
                        <= BigInt(
                            PAYMENT_VALIDATION_LIMITS
                                .MAX_UNSIGNED_BIGINT,
                        )
                    );
                },

                {
                    message:
                        'The identifier exceeds the supported range.',
                },
            ),
    );

/* =========================================================
   OPTIONAL IDENTIFIER
========================================================= */

export const optionalPaymentIdentifierSchema =
    paymentIdentifierSchema.optional();

/* =========================================================
   PAYMENT REFERENCE
========================================================= */

export const paymentReferenceSchema =
    z.string()
        .trim()
        .min(
            1,

            'A payment reference is required.',
        )
        .max(
            PAYMENT_VALIDATION_LIMITS
                .MAX_PAYMENT_REFERENCE_LENGTH,
        )
        .refine(
            (value) =>
                !containsControlCharacters(
                    value,
                ),

            {
                message:
                    'The payment reference contains invalid characters.',
            },
        );

/* =========================================================
   ORDER AND REGISTRATION REFERENCES
========================================================= */

export const paymentParentReferenceSchema =
    z.string()
        .trim()
        .min(1)
        .max(
            PAYMENT_VALIDATION_LIMITS
                .MAX_PARENT_REFERENCE_LENGTH,
        )
        .refine(
            (value) =>
                !containsControlCharacters(
                    value,
                ),

            {
                message:
                    'The associated record reference is invalid.',
            },
        );

/* =========================================================
   CHECKOUT QUOTE REFERENCE

   Quote references are opaque values.

   This schema does not verify:
   - Quote signatures
   - Quote expiry
   - Cart ownership
   - Final pricing
   - Inventory availability

   Those responsibilities remain with Checkout.
========================================================= */

export const paymentQuoteReferenceSchema =
    z.string()
        .trim()
        .min(1)
        .max(
            PAYMENT_VALIDATION_LIMITS
                .MAX_QUOTE_ID_LENGTH,
        )
        .refine(
            (value) =>
                !containsControlCharacters(
                    value,
                )
                && !/\s/.test(value),

            {
                message:
                    'The checkout quotation reference is invalid.',
            },
        );

/* =========================================================
   FRONTEND PAYMENT METHOD SCHEMA
========================================================= */

export const frontendPaymentMethodSchema =
    z.enum(
        FRONTEND_PAYMENT_METHOD_VALUES,
    );

/* =========================================================
   INTERNAL SANDBOX METHOD SCHEMA
========================================================= */

export const sandboxPaymentMethodSchema =
    z.literal(
        PAYMENT_RECORD_METHODS.SANDBOX,
    );

/* =========================================================
   FRONTEND PAYMENT STATUS SCHEMA
========================================================= */

export const frontendPaymentStatusSchema =
    z.enum(
        FRONTEND_PAYMENT_STATUSES,
    );

/* =========================================================
   DATABASE PAYMENT STATUS SCHEMA
========================================================= */

export const paymentRecordStatusSchema =
    z.enum(
        PAYMENT_RECORD_STATUSES,
    );

/* =========================================================
   PARENT PAYMENT STATUS SCHEMA
========================================================= */

export const parentPaymentStatusSchema =
    z.enum(
        PARENT_PAYMENT_STATUSES,
    );

/* =========================================================
   PAYMENT TARGET TYPE SCHEMA
========================================================= */

export const paymentTargetTypeSchema =
    z.enum([
        PAYMENT_TARGET_TYPES.ORDER,

        PAYMENT_TARGET_TYPES
            .PROGRAM_REGISTRATION,
    ]);

/* =========================================================
   CURRENCY SCHEMA

   Internal comparison values only.

   Public payment initiation does not accept
   client-supplied currency.
========================================================= */

export const paymentCurrencySchema =
    z.string()
        .trim()
        .toUpperCase()
        .regex(
            /^[A-Z]{3}$/,

            'A valid three-letter currency code is required.',
        );

/* =========================================================
   MONEY SCHEMA

   Internal expected-value comparisons only.

   The database remains authoritative.

   DECIMAL(12,2) supports:
   0.00 through 9999999999.99.
========================================================= */

export const paymentMoneySchema =
    z.preprocess(
        (value) => {
            if (
                typeof value === 'number'
                && Number.isFinite(value)
                && value >= 0
            ) {
                return String(value);
            }

            if (
                typeof value === 'string'
            ) {
                return value.trim();
            }

            return value;
        },

        z.string()
            .regex(
                /^\d{1,10}(?:\.\d{1,2})?$/,

                'A valid amount with at most two decimal places is required.',
            )
            .transform(
                (value) => {
                    const [
                        whole,

                        fraction = '',
                    ] = value.split('.');

                    return (
                        `${BigInt(whole)}.${fraction.padEnd(2, '0')}`
                    );
                },
            ),
    );

/* =========================================================
   IDEMPOTENCY KEY SCHEMA

   Matches the existing frontend contract:

   - Minimum 16 characters
   - Maximum 200 characters
   - Letters, numbers, underscore and hyphen

   Example:
   sue-payment-<uuid>

   Validation does not establish durable
   idempotency or replay protection.
========================================================= */

export const paymentIdempotencyKeySchema =
    z.string()
        .min(
            PAYMENT_VALIDATION_LIMITS
                .MIN_IDEMPOTENCY_KEY_LENGTH,
        )
        .max(
            PAYMENT_VALIDATION_LIMITS
                .MAX_IDEMPOTENCY_KEY_LENGTH,
        )
        .regex(
            /^[A-Za-z0-9_-]+$/,

            'The payment request identifier is invalid.',
        );

/* =========================================================
   IDEMPOTENCY HEADER SCHEMA
========================================================= */

export const paymentIdempotencyHeadersSchema =
    z.object({
        'idempotency-key':
            paymentIdempotencyKeySchema,
    }).strict();

/* =========================================================
   CANCELLATION REASON SCHEMA

   Empty reasons are accepted because the
   frontend may submit an empty string.

   The existing payments table does not
   persist cancellation reasons.
========================================================= */

export const paymentCancellationReasonSchema =
    z.string()
        .trim()
        .max(
            PAYMENT_VALIDATION_LIMITS
                .MAX_CANCELLATION_REASON_LENGTH,

            'The cancellation reason is too long.',
        )
        .refine(
            (value) =>
                !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/
                    .test(value),

            {
                message:
                    'The cancellation reason contains invalid characters.',
            },
        );

/* =========================================================
   POSITIVE QUERY INTEGER
========================================================= */

function createPositiveIntegerSchema(
    maximum,
) {
    return z.preprocess(
        (value) => {
            if (
                typeof value === 'string'
                && /^[1-9]\d*$/.test(value)
            ) {
                return Number(value);
            }

            return value;
        },

        z.number()
            .int()
            .min(1)
            .max(maximum),
    );
}

/* =========================================================
   PAGINATION FIELD SCHEMAS
========================================================= */

export const paymentPageSchema =
    createPositiveIntegerSchema(
        PAYMENT_VALIDATION_LIMITS
            .MAX_OFFSET + 1,
    ).default(1);

export const paymentPageSizeSchema =
    createPositiveIntegerSchema(
        PAYMENT_VALIDATION_LIMITS
            .MAX_PAGE_SIZE,
    ).default(
        PAYMENT_VALIDATION_LIMITS
            .DEFAULT_PAGE_SIZE,
    );

/* =========================================================
   PAGINATION OFFSET VALIDATION
========================================================= */

function validatePaginationOffset(
    value,

    context,
) {
    const offset =
        (
            value.page - 1
        ) * value.limit;

    if (
        !Number.isSafeInteger(offset)
        || offset
        > PAYMENT_VALIDATION_LIMITS
            .MAX_OFFSET
    ) {
        context.addIssue({
            code:
                'custom',

            path: [
                'page',
            ],

            message:
                'The requested page exceeds the supported range.',
        });
    }
}

/* =========================================================
   PAYMENT PAGINATION SCHEMA
========================================================= */

export const paymentPaginationSchema =
    z.object({
        page:
            paymentPageSchema,

        limit:
            paymentPageSizeSchema,
    })
        .strict()
        .superRefine(
            validatePaginationOffset,
        );

/* =========================================================
   PAYMENT SELECTION

   Exactly one payment identifier is required.
========================================================= */

export const paymentSelectionSchema =
    z.object({
        paymentId:
            paymentIdentifierSchema
                .optional(),

        paymentReference:
            paymentReferenceSchema
                .optional(),
    })
        .strict()
        .superRefine(
            (value, context) => {
                const count =
                    [
                        value.paymentId,

                        value.paymentReference,
                    ].filter(
                        (item) =>
                            item !== undefined,
                    ).length;

                if (count !== 1) {
                    context.addIssue({
                        code:
                            'custom',

                        message:
                            'Exactly one payment identifier is required.',
                    });
                }
            },
        );

/* =========================================================
   PAYMENT TARGET SELECTION

   Exactly one parent identifier is accepted.

   The caller cannot associate a payment with
   both an order and a program registration.
========================================================= */

const paymentTargetSelectionFields = {
    orderId:
        paymentIdentifierSchema
            .optional(),

    orderNumber:
        paymentParentReferenceSchema
            .optional(),

    programRegistrationId:
        paymentIdentifierSchema
            .optional(),

    registrationNumber:
        paymentParentReferenceSchema
            .optional(),
};

function validateSinglePaymentTarget(
    value,

    context,
) {
    const selectors = [
        value.orderId,

        value.orderNumber,

        value.programRegistrationId,

        value.registrationNumber,
    ].filter(
        (item) =>
            item !== undefined,
    );

    if (
        selectors.length !== 1
    ) {
        context.addIssue({
            code:
                'custom',

            message:
                'Exactly one order or program registration identifier is required.',
        });
    }
}

export const paymentTargetSelectionSchema =
    z.object(
        paymentTargetSelectionFields,
    )
        .strict()
        .superRefine(
            validateSinglePaymentTarget,
        );

/* =========================================================
   PATH IDENTIFIER SCHEMA

   Numeric identifiers and opaque references
   are accepted for internal lookup.

   Public response identity must still match
   the frontend's requested identifier.
========================================================= */

export const paymentPathIdentifierSchema =
    z.string()
        .trim()
        .min(1)
        .max(
            PAYMENT_VALIDATION_LIMITS
                .MAX_PAYMENT_REFERENCE_LENGTH,
        )
        .refine(
            (value) =>
                !containsControlCharacters(
                    value,
                ),

            {
                message:
                    'The payment identifier is invalid.',
            },
        );

/* =========================================================
   NUMERIC PATH IDENTIFIER CLASSIFICATION

   Numeric-looking identifiers are treated
   as database identifiers.

   Invalid numeric identifiers must not fall
   back to opaque reference lookup.
========================================================= */

function isNumericPathIdentifier(
    value,
) {
    return /^\d+$/.test(value);
}

/* =========================================================
   CUSTOMER PAYMENT PATH PARAMETERS

   Route:
   /payments/:id
========================================================= */

export const customerPaymentParamsSchema =
    z.object({
        id:
            paymentPathIdentifierSchema,
    })
        .strict()
        .superRefine(
            (value, context) => {
                if (
                    isNumericPathIdentifier(
                        value.id,
                    )

                    && !paymentIdentifierSchema
                        .safeParse(value.id)
                        .success
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path: [
                            'id',
                        ],

                        message:
                            'The payment identifier is outside the supported range.',
                    });
                }
            },
        )
        .transform(
            ({ id }) => {
                if (
                    isNumericPathIdentifier(
                        id,
                    )
                ) {
                    return {
                        paymentId:
                            id,
                    };
                }

                return {
                    paymentReference:
                        id,
                };
            },
        );

/* =========================================================
   PARENT PATH IDENTIFIER SCHEMA
========================================================= */

const paymentParentPathIdentifierSchema =
    z.string()
        .trim()
        .min(1)
        .max(
            PAYMENT_VALIDATION_LIMITS
                .MAX_PARENT_REFERENCE_LENGTH,
        )
        .refine(
            (value) =>
                !containsControlCharacters(
                    value,
                ),

            {
                message:
                    'The associated record identifier is invalid.',
            },
        );

/* =========================================================
   PARENT PATH IDENTIFIER VALIDATION
========================================================= */

function validateParentPathIdentifier(
    value,

    context,
) {
    if (
        isNumericPathIdentifier(
            value.id,
        )

        && !paymentIdentifierSchema
            .safeParse(value.id)
            .success
    ) {
        context.addIssue({
            code:
                'custom',

            path: [
                'id',
            ],

            message:
                'The associated record identifier is invalid.',
        });
    }
}

/* =========================================================
   CUSTOMER ORDER PAYMENT PARAMETERS

   Route:
   /account/orders/:id/payments
========================================================= */

export const customerOrderPaymentParamsSchema =
    z.object({
        id:
            paymentParentPathIdentifierSchema,
    })
        .strict()
        .superRefine(
            validateParentPathIdentifier,
        )
        .transform(
            ({ id }) =>
                isNumericPathIdentifier(id)
                    ? {
                        orderId:
                            id,
                    }
                    : {
                        orderNumber:
                            id,
                    },
        );

/* =========================================================
   PROGRAM REGISTRATION PAYMENT PARAMETERS

   Backend support only.

   No public route is registered by this file.
========================================================= */

export const customerProgramRegistrationPaymentParamsSchema =
    z.object({
        id:
            paymentParentPathIdentifierSchema,
    })
        .strict()
        .superRefine(
            validateParentPathIdentifier,
        )
        .transform(
            ({ id }) =>
                isNumericPathIdentifier(id)
                    ? {
                        programRegistrationId:
                            id,
                    }
                    : {
                        registrationNumber:
                            id,
                    },
        );

/* =========================================================
   PAYMENT CONFIGURATION QUERY

   GET /payments/config
========================================================= */

export const getPaymentConfigQuerySchema =
    emptyPaymentObjectSchema;

/* =========================================================
   PAYMENT METHODS QUERY

   GET /payments/methods

   Matches the frontend request fields.

   The quote and delivery method identifiers
   are contextual references only.
========================================================= */

export const getPaymentMethodsQuerySchema =
    z.object({
        orderId:
            paymentIdentifierSchema
                .optional(),

        quoteId:
            paymentQuoteReferenceSchema
                .optional(),

        deliveryMethodId:
            paymentIdentifierSchema
                .optional(),
    }).strict();

/* =========================================================
   PAYMENT INITIATION BODY

   POST /payments/initiate

   The existing frontend submits:
   {
       orderId,
       method
   }

   Additional backend-supported target selectors
   permit future program payment integration.

   Strict validation rejects:
   - customerId
   - amount
   - currency
   - totalAmount
   - status
   - isTest
   - verified
   - providerReference
   - transactionReference
   - receiptNumber
   - card credentials
   - provider settlement claims
   - body idempotency keys
========================================================= */

export const initiatePaymentBodySchema =
    z.object({
        ...paymentTargetSelectionFields,

        method:
            frontendPaymentMethodSchema,
    })
        .strict()
        .superRefine(
            validateSinglePaymentTarget,
        );

/* =========================================================
   PAYMENT DETAILS QUERY
========================================================= */

export const getPaymentDetailsQuerySchema =
    emptyPaymentObjectSchema;

/* =========================================================
   PAYMENT STATUS QUERY
========================================================= */

export const getPaymentStatusQuerySchema =
    emptyPaymentObjectSchema;

/* =========================================================
   PAYMENT HISTORY STATUS FILTER

   Repository filters operate on actual
   database payment record statuses.

   No paid-to-completed conversion is made.
========================================================= */

export const paymentHistoryStatusFilterSchema =
    z.union([
        paymentRecordStatusSchema,

        z.literal('all'),
    ])
        .optional()
        .transform(
            (value) =>
                value === undefined
                    || value === 'all'
                    ? null
                    : value,
        );

/* =========================================================
   PAYMENT HISTORY TARGET FILTER
========================================================= */

export const paymentHistoryTargetFilterSchema =
    z.union([
        paymentTargetTypeSchema,

        z.literal('all'),
    ])
        .optional()
        .transform(
            (value) =>
                value === undefined
                    || value === 'all'
                    ? null
                    : value,
        );

/* =========================================================
   CUSTOMER PAYMENT HISTORY QUERY

   Backend extension.

   The current frontend does not define a
   general customer-wide payment history route.
========================================================= */

export const listCustomerPaymentsQuerySchema =
    z.object({
        page:
            paymentPageSchema,

        limit:
            paymentPageSizeSchema,

        status:
            paymentHistoryStatusFilterSchema,

        targetType:
            paymentHistoryTargetFilterSchema,
    })
        .strict()
        .superRefine(
            validatePaginationOffset,
        );

/* =========================================================
   ORDER PAYMENT HISTORY QUERY

   The existing frontend sends no pagination
   or filter parameters for this endpoint.

   The repository currently returns all
   payment attempts belonging to the order.
========================================================= */

export const listOrderPaymentsQuerySchema =
    emptyPaymentObjectSchema;

/* =========================================================
   PROGRAM REGISTRATION PAYMENT HISTORY QUERY
========================================================= */

export const listProgramRegistrationPaymentsQuerySchema =
    emptyPaymentObjectSchema;

/* =========================================================
   PAYMENT RETRY BODY

   POST /payments/:id/retry

   A retry may request a different supported
   frontend payment method.

   The service must verify availability.

   The repository must not reset an existing
   failed payment record to pending.
========================================================= */

export const retryPaymentBodySchema =
    z.object({
        method:
            frontendPaymentMethodSchema
                .optional(),
    }).strict();

/* =========================================================
   PAYMENT CANCELLATION BODY

   POST /payments/:id/cancel
========================================================= */

export const cancelPaymentBodySchema =
    z.object({
        reason:
            paymentCancellationReasonSchema
                .default(''),
    }).strict();

/* =========================================================
   INTERNAL EXPECTED AMOUNT AND CURRENCY

   Expected values are comparisons only.

   They cannot override stored values.
========================================================= */

const internalExpectedPricingFields = {
    expectedAmount:
        paymentMoneySchema
            .optional(),

    expectedCurrency:
        paymentCurrencySchema
            .optional(),
};

function validateExpectedPricingPair(
    value,

    context,
) {
    const hasAmount =
        value.expectedAmount
        !== undefined;

    const hasCurrency =
        value.expectedCurrency
        !== undefined;

    if (
        hasAmount !== hasCurrency
    ) {
        context.addIssue({
            code:
                'custom',

            message:
                'Expected amount and currency must be supplied together.',
        });
    }
}

/* =========================================================
   INTERNAL SANDBOX CREATION SCHEMA

   This is not a public HTTP request schema.

   Customer ownership must be provided
   separately through trusted context.
========================================================= */

export const createSandboxPaymentSchema =
    z.object({
        ...paymentTargetSelectionFields,

        ...internalExpectedPricingFields,

        method:
            sandboxPaymentMethodSchema
                .default(
                    PAYMENT_RECORD_METHODS.SANDBOX,
                ),

        isTest:
            z.literal(true)
                .default(true),
    })
        .strict()
        .superRefine(
            validateSinglePaymentTarget,
        )
        .superRefine(
            validateExpectedPricingPair,
        );

/* =========================================================
   INTERNAL PAYMENT SELECTION FIELDS
========================================================= */

const internalPaymentSelectionFields = {
    paymentId:
        paymentIdentifierSchema
            .optional(),

    paymentReference:
        paymentReferenceSchema
            .optional(),
};

function validateSinglePaymentSelection(
    value,

    context,
) {
    const selectors = [
        value.paymentId,

        value.paymentReference,
    ].filter(
        (item) =>
            item !== undefined,
    );

    if (
        selectors.length !== 1
    ) {
        context.addIssue({
            code:
                'custom',

            message:
                'Exactly one payment identifier is required.',
        });
    }
}

/* =========================================================
   INTERNAL SANDBOX SIMULATION SCHEMA

   Outcomes are simulated database statuses.

   They are not provider confirmations.
========================================================= */

export const simulateSandboxPaymentSchema =
    z.object({
        ...internalPaymentSelectionFields,

        outcome:
            z.enum(
                SANDBOX_PAYMENT_OUTCOMES,
            ),
    })
        .strict()
        .superRefine(
            validateSinglePaymentSelection,
        );

/* =========================================================
   INTERNAL SANDBOX RETRY SCHEMA
========================================================= */

export const retrySandboxPaymentSchema =
    z.object({
        ...internalPaymentSelectionFields,

        ...internalExpectedPricingFields,
    })
        .strict()
        .superRefine(
            validateSinglePaymentSelection,
        )
        .superRefine(
            validateExpectedPricingPair,
        );

/* =========================================================
   INTERNAL SANDBOX CANCELLATION SCHEMA
========================================================= */

export const cancelSandboxPaymentSchema =
    paymentSelectionSchema;

/* =========================================================
   INTERNAL RECONCILIATION SCHEMA

   Reconciliation accepts a target selector.

   It does not accept external settlement
   evidence or provider confirmation flags.
========================================================= */

export const paymentReconciliationSchema =
    paymentTargetSelectionSchema;

/* =========================================================
   INTERNAL PAYMENT STATUS TRANSITION SCHEMA

   Used to validate proposed transitions.

   Passing this schema does not authorize
   execution of the transition.
========================================================= */

export const paymentStatusTransitionSchema =
    z.object({
        ...internalPaymentSelectionFields,

        expectedStatus:
            paymentRecordStatusSchema,

        nextStatus:
            paymentRecordStatusSchema,
    })
        .strict()
        .superRefine(
            validateSinglePaymentSelection,
        )
        .superRefine(
            (value, context) => {
                if (
                    !PAYMENT_RECORD_STATUSES.includes(
                        value.expectedStatus,
                    )

                    || !PAYMENT_RECORD_STATUSES.includes(
                        value.nextStatus,
                    )
                ) {
                    return;
                }

                if (
                    !canTransitionPaymentStatus(
                        value.expectedStatus,

                        value.nextStatus,
                    )
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path: [
                            'nextStatus',
                        ],

                        message:
                            'The proposed payment status transition is not permitted.',
                    });
                }
            },
        );

/* =========================================================
   INTERNAL SANDBOX STATUS TRANSITION SCHEMA
========================================================= */

export const sandboxPaymentStatusTransitionSchema =
    z.object({
        ...internalPaymentSelectionFields,

        expectedStatus:
            z.literal('pending'),

        nextStatus:
            z.enum(
                SANDBOX_PAYMENT_OUTCOMES,
            ),
    })
        .strict()
        .superRefine(
            validateSinglePaymentSelection,
        );

/* =========================================================
   FORMAT ZOD VALIDATION ISSUES

   Raw request values are not included in
   validation error responses.
========================================================= */

export function formatPaymentValidationIssues(
    issues = [],

    location = null,
) {
    if (
        !Array.isArray(issues)
    ) {
        return [];
    }

    return issues.map(
        (issue) => ({
            location,

            field:
                Array.isArray(issue.path)
                    && issue.path.length > 0
                    ? issue.path
                        .map(String)
                        .join('.')
                    : null,

            code:
                issue.code
                ?? 'invalid_value',

            message:
                issue.code === 'unrecognized_keys'
                    ? 'The request contains unsupported fields.'
                    : issue.message
                    ?? 'The supplied value is invalid.',
        }),
    );
}

/* =========================================================
   GENERIC PAYMENT SCHEMA PARSER
========================================================= */

export function parsePaymentSchema(
    schema,

    value,

    {
        location = null,

        message =
        'The payment request contains invalid information.',

        code =
        PAYMENT_VALIDATION_ERROR_CODES
            .VALIDATION_FAILED,

        statusCode = 422,
    } = {},
) {
    const result =
        schema.safeParse(value);

    if (!result.success) {
        throw validationError(
            message,

            code,

            formatPaymentValidationIssues(
                result.error.issues,

                location,
            ),

            statusCode,
        );
    }

    return result.data;
}

/* =========================================================
   EXTRACT IDEMPOTENCY HEADER

   HTTP header names are case-insensitive.

   Duplicate values, arrays and combined
   comma-separated values are rejected.
========================================================= */

export function extractPaymentIdempotencyHeader(
    headers = {},
) {
    if (
        !isObject(headers)
    ) {
        throw validationError(
            'The payment request headers are invalid.',

            'INVALID_IDEMPOTENCY_KEY',

            [],

            400,
        );
    }

    const entries =
        Object.entries(headers)
            .filter(
                ([name]) =>
                    name.toLowerCase()
                    === 'idempotency-key',
            );

    if (
        entries.length !== 1
    ) {
        throw validationError(
            'Exactly one Idempotency-Key header is required.',

            'INVALID_IDEMPOTENCY_KEY',

            [
                {
                    location:
                        'headers',

                    field:
                        'idempotency-key',

                    message:
                        'A unique payment request identifier is required.',
                },
            ],

            400,
        );
    }

    const value =
        entries[0][1];

    return parsePaymentSchema(
        paymentIdempotencyHeadersSchema,

        {
            'idempotency-key':
                value,
        },

        {
            location:
                'headers',

            code:
                'INVALID_IDEMPOTENCY_KEY',

            message:
                'The payment request identifier is invalid.',

            statusCode:
                400,
        },
    )['idempotency-key'];
}

/* =========================================================
   CHECK RAW IDEMPOTENCY HEADER DUPLICATES

   Node may normalize or combine repeated
   HTTP headers.

   Checking rawHeaders provides an additional
   duplicate-header safeguard.
========================================================= */

export function assertSingleRawIdempotencyHeader(
    rawHeaders,
) {
    if (
        rawHeaders === undefined
        || rawHeaders === null
    ) {
        return true;
    }

    if (
        !Array.isArray(rawHeaders)
        || rawHeaders.length % 2 !== 0
    ) {
        throw validationError(
            'The payment request headers are invalid.',

            'INVALID_IDEMPOTENCY_KEY',

            [],

            400,
        );
    }

    let count = 0;

    for (
        let index = 0;

        index < rawHeaders.length;

        index += 2
    ) {
        if (
            String(rawHeaders[index])
                .toLowerCase()
            === 'idempotency-key'
        ) {
            count += 1;
        }
    }

    if (
        count !== 1
    ) {
        throw validationError(
            'Exactly one Idempotency-Key header is required.',

            'INVALID_IDEMPOTENCY_KEY',

            [],

            400,
        );
    }

    return true;
}

/* =========================================================
   GENERIC PAYMENT REQUEST PARSER

   Validates:
   - Route parameters
   - Query parameters
   - Request body
   - Required idempotency header

   No customer identity is extracted from
   public request data.
========================================================= */

export function parsePaymentRequest(
    request = {},

    {
        paramsSchema =
        emptyPaymentObjectSchema,

        querySchema =
        emptyPaymentObjectSchema,

        bodySchema =
        emptyPaymentObjectSchema,

        requireIdempotency =
        false,
    } = {},
) {
    if (
        !isObject(request)
    ) {
        throw validationError(
            'The payment request is invalid.',

            'INVALID_PAYMENT_REQUEST',

            [],

            400,
        );
    }

    const params =
        parsePaymentSchema(
            paramsSchema,

            request.params === undefined
                ? {}
                : request.params,

            {
                location:
                    'params',

                statusCode:
                    400,
            },
        );

    const query =
        parsePaymentSchema(
            querySchema,

            request.query === undefined
                ? {}
                : request.query,

            {
                location:
                    'query',

                statusCode:
                    400,
            },
        );

    const body =
        parsePaymentSchema(
            bodySchema,

            request.body === undefined
                ? {}
                : request.body,

            {
                location:
                    'body',

                statusCode:
                    422,
            },
        );

    let idempotencyKey;

    if (
        requireIdempotency
    ) {
        assertSingleRawIdempotencyHeader(
            request.rawHeaders,
        );

        idempotencyKey =
            extractPaymentIdempotencyHeader(
                request.headers,
            );
    }

    return {
        params,

        query,

        body,

        ...(
            idempotencyKey !== undefined
                ? {
                    idempotencyKey,
                }
                : {}
        ),
    };
}

/* =========================================================
   VALIDATE PAYMENT CONFIGURATION REQUEST
========================================================= */

export function validateGetPaymentConfigRequest(
    request = {},
) {
    return parsePaymentRequest(
        request,

        {
            querySchema:
                getPaymentConfigQuerySchema,
        },
    );
}

/* =========================================================
   VALIDATE PAYMENT METHODS REQUEST
========================================================= */

export function validateGetPaymentMethodsRequest(
    request = {},
) {
    return parsePaymentRequest(
        request,

        {
            querySchema:
                getPaymentMethodsQuerySchema,
        },
    );
}

/* =========================================================
   VALIDATE PAYMENT INITIATION REQUEST
========================================================= */

export function validateInitiatePaymentRequest(
    request = {},
) {
    return parsePaymentRequest(
        request,

        {
            bodySchema:
                initiatePaymentBodySchema,

            requireIdempotency:
                true,
        },
    );
}

/* =========================================================
   VALIDATE PAYMENT DETAILS REQUEST
========================================================= */

export function validateGetPaymentDetailsRequest(
    request = {},
) {
    return parsePaymentRequest(
        request,

        {
            paramsSchema:
                customerPaymentParamsSchema,

            querySchema:
                getPaymentDetailsQuerySchema,
        },
    );
}

/* =========================================================
   VALIDATE PAYMENT STATUS REQUEST
========================================================= */

export function validateGetPaymentStatusRequest(
    request = {},
) {
    return parsePaymentRequest(
        request,

        {
            paramsSchema:
                customerPaymentParamsSchema,

            querySchema:
                getPaymentStatusQuerySchema,
        },
    );
}

/* =========================================================
   VALIDATE CUSTOMER PAYMENT HISTORY REQUEST
========================================================= */

export function validateListCustomerPaymentsRequest(
    request = {},
) {
    return parsePaymentRequest(
        request,

        {
            querySchema:
                listCustomerPaymentsQuerySchema,
        },
    );
}

/* =========================================================
   VALIDATE ORDER PAYMENT HISTORY REQUEST
========================================================= */

export function validateListOrderPaymentsRequest(
    request = {},
) {
    return parsePaymentRequest(
        request,

        {
            paramsSchema:
                customerOrderPaymentParamsSchema,

            querySchema:
                listOrderPaymentsQuerySchema,
        },
    );
}

/* =========================================================
   VALIDATE PROGRAM REGISTRATION PAYMENTS
========================================================= */

export function validateListProgramRegistrationPaymentsRequest(
    request = {},
) {
    return parsePaymentRequest(
        request,

        {
            paramsSchema:
                customerProgramRegistrationPaymentParamsSchema,

            querySchema:
                listProgramRegistrationPaymentsQuerySchema,
        },
    );
}

/* =========================================================
   VALIDATE PAYMENT RETRY REQUEST
========================================================= */

export function validateRetryPaymentRequest(
    request = {},
) {
    return parsePaymentRequest(
        request,

        {
            paramsSchema:
                customerPaymentParamsSchema,

            bodySchema:
                retryPaymentBodySchema,

            requireIdempotency:
                true,
        },
    );
}

/* =========================================================
   VALIDATE PAYMENT CANCELLATION REQUEST
========================================================= */

export function validateCancelPaymentRequest(
    request = {},
) {
    return parsePaymentRequest(
        request,

        {
            paramsSchema:
                customerPaymentParamsSchema,

            bodySchema:
                cancelPaymentBodySchema,

            requireIdempotency:
                true,
        },
    );
}

/* =========================================================
   TRUSTED CUSTOMER CONTEXT SCHEMA

   This schema validates context already
   established by authentication middleware.

   It is not an authentication mechanism.

   Never construct this context from
   req.body, req.query or arbitrary headers.
========================================================= */

export const trustedPaymentCustomerContextSchema =
    z.object({
        authenticated:
            z.literal(true),

        customerId:
            paymentIdentifierSchema,

        isGuest:
            z.literal(false)
                .default(false),
    }).strict();

/* =========================================================
   REQUIRE TRUSTED CUSTOMER CONTEXT
========================================================= */

export function requirePaymentCustomerContext(
    context,
) {
    if (
        context?.isGuest === true
    ) {
        assertGuestPaymentAccessSupported();
    }

    return parsePaymentSchema(
        trustedPaymentCustomerContextSchema,

        context,

        {
            location:
                'authentication',

            code:
                'AUTH_REQUIRED',

            message:
                'Customer authentication is required.',

            statusCode:
                401,
        },
    );
}

/* =========================================================
   PUBLIC PAYMENT AVAILABILITY GUARD

   Public live payments remain disabled.

   Sandbox availability must not enable
   public live payment operations.
========================================================= */

export function assertPublicPaymentsEnabled() {
    if (
        paymentsConfig.enabled !== true
    ) {
        throw validationError(
            'Payment services are currently unavailable.',

            'PAYMENTS_DISABLED',

            [],

            503,
        );
    }

    return true;
}

/* =========================================================
   PAYMENT METHOD AVAILABILITY ASSESSMENT

   Frontend recognition is not equivalent to
   backend provider availability.
========================================================= */

export function evaluatePublicPaymentMethodAvailability(
    method,
) {
    const normalizedMethod =
        parsePaymentSchema(
            frontendPaymentMethodSchema,

            method,

            {
                location:
                    'method',

                code:
                    'INVALID_PAYMENT_METHOD',
            },
        );

    const configuredMethods =
        Array.isArray(
            paymentsConfig.methods,
        )
            ? paymentsConfig.methods
            : [];

    const configured =
        configuredMethods.includes(
            normalizedMethod,
        );

    const blockers = [];

    if (
        paymentsConfig.enabled !== true
    ) {
        blockers.push(
            'PAYMENTS_DISABLED',
        );
    }

    if (!configured) {
        blockers.push(
            'PAYMENT_METHOD_NOT_CONFIGURED',
        );
    }

    if (
        !PAYMENT_INTEGRATION_CAPABILITIES
            .livePaymentPersistence
    ) {
        blockers.push(
            'LIVE_PAYMENT_SCHEMA_REQUIRED',
        );
    }

    if (
        !PAYMENT_INTEGRATION_CAPABILITIES
            .providerSettlementVerification
    ) {
        blockers.push(
            'PROVIDER_SETTLEMENT_VERIFICATION_REQUIRED',
        );
    }

    if (
        !PAYMENT_INTEGRATION_CAPABILITIES
            .persistentIdempotency
    ) {
        blockers.push(
            'PERSISTENT_IDEMPOTENCY_REQUIRED',
        );
    }

    return {
        method:
            normalizedMethod,

        recognized:
            true,

        configured,

        available:
            false,

        enabled:
            false,

        isSandbox:
            false,

        providerReady:
            false,

        blockers,
    };
}

/* =========================================================
   REQUIRE AVAILABLE PUBLIC PAYMENT METHOD
========================================================= */

export function assertPublicPaymentMethodAvailable(
    method,
) {
    const assessment =
        evaluatePublicPaymentMethodAvailability(
            method,
        );

    if (
        !assessment.available
    ) {
        throw validationError(
            'The selected payment method is currently unavailable.',

            'PAYMENT_METHOD_UNAVAILABLE',

            assessment.blockers.map(
                (blocker) => ({
                    code:
                        blocker,
                }),
            ),

            503,
        );
    }

    return assessment;
}

/* =========================================================
   PAYMENT TARGET AVAILABILITY ASSESSMENT
========================================================= */

export function evaluatePaymentTargetAvailability(
    selection,
) {
    const validated =
        parsePaymentSchema(
            paymentTargetSelectionSchema,

            selection,
        );

    const target =
        normalizePaymentTargetSelection(
            validated,
        );

    const blockers = [];

    if (
        target.targetType
        === PAYMENT_TARGET_TYPES.ORDER

        && ordersConfig.enabled !== true
    ) {
        blockers.push(
            'ORDERS_DISABLED',
        );
    }

    if (
        target.targetType
        === PAYMENT_TARGET_TYPES
            .PROGRAM_REGISTRATION

        && programsConfig.enabled !== true
    ) {
        blockers.push(
            'PROGRAMS_DISABLED',
        );
    }

    return {
        ...target,

        available:
            blockers.length === 0,

        ownershipVerified:
            false,

        authoritativePricingVerified:
            false,

        blockers,
    };
}

/* =========================================================
   PUBLIC PAYMENT INITIATION GUARD

   Must be called before public payment
   initiation is executed.
========================================================= */

export function assertPublicPaymentInitiationReady(
    body,
) {
    const validated =
        parsePaymentSchema(
            initiatePaymentBodySchema,

            body,
        );

    assertPublicPaymentsEnabled();

    const target =
        normalizePaymentTargetSelection(
            validated,
        );

    assertPaymentTargetEnabled(
        target.targetType,
    );

    assertPublicPaymentMethodAvailable(
        validated.method,
    );

    assertPersistentPaymentIdempotencySupported();

    assertLivePaymentsSupported();
}

/* =========================================================
   PUBLIC PAYMENT RETRY GUARD
========================================================= */

export function assertPublicPaymentRetryReady(
    body = {},
) {
    const validated =
        parsePaymentSchema(
            retryPaymentBodySchema,

            body,
        );

    assertPublicPaymentsEnabled();

    if (
        validated.method !== undefined
    ) {
        assertPublicPaymentMethodAvailable(
            validated.method,
        );
    }

    assertPersistentPaymentIdempotencySupported();

    assertLivePaymentsSupported();
}

/* =========================================================
   PUBLIC PAYMENT CANCELLATION GUARD
========================================================= */

export function assertPublicPaymentCancellationReady() {
    assertPublicPaymentsEnabled();

    assertPersistentPaymentIdempotencySupported();

    throw validationError(
        'Public payment cancellation integration is incomplete.',

        'PAYMENT_INTEGRATION_INCOMPLETE',

        [],

        503,
    );
}

/* =========================================================
   GUEST PAYMENT VALIDATION GUARD
========================================================= */

export function assertGuestPaymentValidationSupported() {
    return assertGuestPaymentAccessSupported();
}

/* =========================================================
   INTERNAL SANDBOX VALIDATORS

   These functions validate internal data.

   They do not authorize an HTTP caller.

   Do not register these validators as public
   sandbox simulation endpoints.
========================================================= */

export function validateCreateSandboxPayment(
    input,
) {
    assertSandboxPaymentsEnabled();

    return parsePaymentSchema(
        createSandboxPaymentSchema,

        input,

        {
            location:
                'internal',
        },
    );
}

export function validateSimulateSandboxPayment(
    input,
) {
    assertPaymentSimulationEnabled();

    return parsePaymentSchema(
        simulateSandboxPaymentSchema,

        input,

        {
            location:
                'internal',
        },
    );
}

export function validateRetrySandboxPayment(
    input,
) {
    assertSandboxPaymentsEnabled();

    return parsePaymentSchema(
        retrySandboxPaymentSchema,

        input,

        {
            location:
                'internal',
        },
    );
}

export function validateCancelSandboxPayment(
    input,
) {
    assertSandboxPaymentsEnabled();

    return parsePaymentSchema(
        cancelSandboxPaymentSchema,

        input,

        {
            location:
                'internal',
        },
    );
}

/* =========================================================
   INTERNAL RECONCILIATION VALIDATOR

   Read-only reconciliation preparation.
========================================================= */

export function validatePaymentReconciliation(
    input,
) {
    return parsePaymentSchema(
        paymentReconciliationSchema,

        input,

        {
            location:
                'internal',
        },
    );
}

/* =========================================================
   INTERNAL PAYMENT TRANSITION VALIDATOR
========================================================= */

export function validatePaymentStatusTransition(
    input,
) {
    return parsePaymentSchema(
        paymentStatusTransitionSchema,

        input,

        {
            location:
                'internal',

            code:
                'INVALID_PAYMENT_STATUS_TRANSITION',
        },
    );
}

/* =========================================================
   INTERNAL SANDBOX TRANSITION VALIDATOR
========================================================= */

export function validateSandboxPaymentStatusTransition(
    input,
) {
    assertPaymentSimulationEnabled();

    const validated =
        parsePaymentSchema(
            sandboxPaymentStatusTransitionSchema,

            input,

            {
                location:
                    'internal',

                code:
                    'INVALID_PAYMENT_STATUS_TRANSITION',
            },
        );

    assertSandboxPaymentStatusTransition(
        validated.expectedStatus,

        validated.nextStatus,
    );

    return validated;
}

/* =========================================================
   DATABASE STATUS FILTER ADAPTER

   Only statuses supported by payments.status
   may be used as repository filters.

   Frontend-only statuses are rejected.
========================================================= */

export function toPaymentRecordStatusFilter(
    value,
) {
    if (
        value === undefined
        || value === null
        || value === 'all'
    ) {
        return null;
    }

    return parsePaymentSchema(
        paymentRecordStatusSchema,

        value,

        {
            location:
                'query',

            code:
                'INVALID_PAYMENT_STATUS',
        },
    );
}

/* =========================================================
   PAYMENT SELECTION ADAPTER

   Produces the exact repository selector
   structure:

   {
       paymentId,
       paymentReference
   }
========================================================= */

export function toPaymentRepositorySelection(
    selection,
) {
    const validated =
        parsePaymentSchema(
            paymentSelectionSchema,

            selection,
        );

    return normalizePaymentSelection(
        validated,
    );
}

/* =========================================================
   TARGET SELECTOR ADAPTER

   Repository public functions accept:

   - orderId
   - orderNumber
   - programRegistrationId
   - registrationNumber

   Do not pass targetType and targetId
   directly into those functions.
========================================================= */

export function toPaymentTargetRepositorySelection(
    selection,
) {
    const validated =
        parsePaymentSchema(
            paymentTargetSelectionSchema,

            selection,
        );

    const target =
        normalizePaymentTargetSelection(
            validated,
        );

    if (
        target.targetType
        === PAYMENT_TARGET_TYPES.ORDER
    ) {
        if (
            target.targetId !== null
        ) {
            return {
                orderId:
                    target.targetId,
            };
        }

        return {
            orderNumber:
                target.targetReference,
        };
    }

    if (
        target.targetId !== null
    ) {
        return {
            programRegistrationId:
                target.targetId,
        };
    }

    return {
        registrationNumber:
            target.targetReference,
    };
}

/* =========================================================
   EXTRACT PAYMENT TARGET FIELDS

   Explicit allowlist prevents unrelated
   request data from entering repository
   target selectors.
========================================================= */

function extractPaymentTargetFields(
    value,
) {
    return {
        ...(
            value.orderId !== undefined
                ? {
                    orderId:
                        value.orderId,
                }
                : {}
        ),

        ...(
            value.orderNumber !== undefined
                ? {
                    orderNumber:
                        value.orderNumber,
                }
                : {}
        ),

        ...(
            value.programRegistrationId
                !== undefined
                ? {
                    programRegistrationId:
                        value.programRegistrationId,
                }
                : {}
        ),

        ...(
            value.registrationNumber
                !== undefined
                ? {
                    registrationNumber:
                        value.registrationNumber,
                }
                : {}
        ),
    };
}

/* =========================================================
   EXTRACT PAYMENT SELECTION FIELDS
========================================================= */

function extractPaymentSelectionFields(
    value,
) {
    return {
        ...(
            value.paymentId !== undefined
                ? {
                    paymentId:
                        value.paymentId,
                }
                : {}
        ),

        ...(
            value.paymentReference !== undefined
                ? {
                    paymentReference:
                        value.paymentReference,
                }
                : {}
        ),
    };
}

/* =========================================================
   EXTRACT INTERNAL EXPECTED PRICING
========================================================= */

function extractExpectedPaymentPricing(
    value,
) {
    if (
        value.expectedAmount === undefined
        && value.expectedCurrency === undefined
    ) {
        return {};
    }

    return {
        expectedAmount:
            value.expectedAmount,

        expectedCurrency:
            value.expectedCurrency,
    };
}

/* =========================================================
   PAYMENT CONFIGURATION SERVICE ADAPTER
========================================================= */

export function toPaymentConfigServiceInput(
    query = {},
) {
    return parsePaymentSchema(
        getPaymentConfigQuerySchema,

        query,
    );
}

/* =========================================================
   PAYMENT METHODS SERVICE ADAPTER

   Quote and delivery method references
   remain contextual values.

   They must not be treated as verified
   Checkout or Delivery records.
========================================================= */

export function toPaymentMethodsServiceInput(
    query = {},
) {
    const validated =
        parsePaymentSchema(
            getPaymentMethodsQuerySchema,

            query,
        );

    return {
        orderId:
            validated.orderId
            ?? null,

        quoteId:
            validated.quoteId
            ?? null,

        deliveryMethodId:
            validated.deliveryMethodId
            ?? null,
    };
}

/* =========================================================
   PAYMENT INITIATION REPOSITORY ADAPTER

   Expected repository contract:

   createCustomerPayment({
       customerId,
       idempotencyKey,
       orderId OR other target selector,
       method
   })

   No client-supplied amount or currency
   is forwarded.
========================================================= */

export function toInitiatePaymentRepositoryInput(
    body,

    idempotencyKey,

    trustedCustomerContext,
) {
    const customer =
        requirePaymentCustomerContext(
            trustedCustomerContext,
        );

    const validated =
        parsePaymentSchema(
            initiatePaymentBodySchema,

            body,
        );

    const key =
        parsePaymentSchema(
            paymentIdempotencyKeySchema,

            idempotencyKey,

            {
                code:
                    'INVALID_IDEMPOTENCY_KEY',
            },
        );

    const selection =
        toPaymentTargetRepositorySelection(
            extractPaymentTargetFields(
                validated,
            ),
        );

    return {
        customerId:
            customer.customerId,

        ...selection,

        method:
            validated.method,

        idempotencyKey:
            key,
    };
}

/* =========================================================
   PAYMENT DETAILS REPOSITORY ADAPTER

   Used by:
   - findCustomerPayment
   - requireCustomerPayment
   - getCustomerPaymentDetails
   - getCustomerPaymentStatus
========================================================= */

export function toCustomerPaymentRepositoryInput(
    selection,

    trustedCustomerContext,
) {
    const customer =
        requirePaymentCustomerContext(
            trustedCustomerContext,
        );

    const normalized =
        toPaymentRepositorySelection(
            selection,
        );

    return {
        customerId:
            customer.customerId,

        ...normalized,
    };
}

/* =========================================================
   CUSTOMER PAYMENT HISTORY REPOSITORY ADAPTER
========================================================= */

export function toCustomerPaymentsRepositoryInput(
    query,

    trustedCustomerContext,
) {
    const customer =
        requirePaymentCustomerContext(
            trustedCustomerContext,
        );

    /*
     * Accept normalized query output from the
     * request validator without re-parsing
     * null filters through the raw schema.
     */

    const normalizedQuery =
        isObject(query)
            ? {
                ...query,

                status:
                    query.status === null
                        ? undefined
                        : query.status,

                targetType:
                    query.targetType === null
                        ? undefined
                        : query.targetType,
            }
            : query;

    const validated =
        parsePaymentSchema(
            listCustomerPaymentsQuerySchema,

            normalizedQuery,
        );

    const pagination =
        normalizePaymentPagination({
            page:
                validated.page,

            limit:
                validated.limit,
        });

    return {
        customerId:
            customer.customerId,

        page:
            pagination.page,

        limit:
            pagination.limit,

        status:
            validated.status,

        targetType:
            validated.targetType,
    };
}

/* =========================================================
   ORDER PAYMENT HISTORY REPOSITORY ADAPTER
========================================================= */

export function toOrderPaymentsRepositoryInput(
    selection,

    trustedCustomerContext,
) {
    const customer =
        requirePaymentCustomerContext(
            trustedCustomerContext,
        );

    const normalized =
        toPaymentTargetRepositorySelection(
            selection,
        );

    if (
        normalized.orderId === undefined

        && normalized.orderNumber === undefined
    ) {
        throw validationError(
            'An order identifier is required.',

            'INVALID_PAYMENT_TARGET',
        );
    }

    return {
        customerId:
            customer.customerId,

        ...normalized,
    };
}

/* =========================================================
   PROGRAM REGISTRATION PAYMENT ADAPTER
========================================================= */

export function toProgramRegistrationPaymentsRepositoryInput(
    selection,

    trustedCustomerContext,
) {
    const customer =
        requirePaymentCustomerContext(
            trustedCustomerContext,
        );

    const normalized =
        toPaymentTargetRepositorySelection(
            selection,
        );

    if (
        normalized.programRegistrationId
        === undefined

        && normalized.registrationNumber
        === undefined
    ) {
        throw validationError(
            'A program registration identifier is required.',

            'INVALID_PAYMENT_TARGET',
        );
    }

    return {
        customerId:
            customer.customerId,

        ...normalized,
    };
}

/* =========================================================
   PAYMENT RETRY REPOSITORY ADAPTER

   The requested method is returned separately
   because the existing repository does not
   implement provider switching.
========================================================= */

export function toRetryPaymentRepositoryInput(
    selection,

    body,

    idempotencyKey,

    trustedCustomerContext,
) {
    const payment =
        toCustomerPaymentRepositoryInput(
            selection,

            trustedCustomerContext,
        );

    const validated =
        parsePaymentSchema(
            retryPaymentBodySchema,

            body,
        );

    const key =
        parsePaymentSchema(
            paymentIdempotencyKeySchema,

            idempotencyKey,
        );

    return {
        repositoryInput: {
            ...payment,

            idempotencyKey:
                key,
        },

        requestedMethod:
            validated.method
            ?? null,

        providerSwitchVerified:
            false,
    };
}

/* =========================================================
   PAYMENT CANCELLATION REPOSITORY ADAPTER

   The cancellation reason is retained at
   service level.

   It must not be represented as persisted.
========================================================= */

export function toCancelPaymentRepositoryInput(
    selection,

    body,

    idempotencyKey,

    trustedCustomerContext,
) {
    const payment =
        toCustomerPaymentRepositoryInput(
            selection,

            trustedCustomerContext,
        );

    const validated =
        parsePaymentSchema(
            cancelPaymentBodySchema,

            body,
        );

    const key =
        parsePaymentSchema(
            paymentIdempotencyKeySchema,

            idempotencyKey,
        );

    return {
        repositoryInput: {
            ...payment,

            idempotencyKey:
                key,
        },

        cancellationReason:
            validated.reason
            || null,

        cancellationReasonPersisted:
            false,
    };
}

/* =========================================================
   INTERNAL SANDBOX CREATION ADAPTER
========================================================= */

export function toCreateSandboxPaymentRepositoryInput(
    input,

    trustedCustomerContext,
) {
    const customer =
        requirePaymentCustomerContext(
            trustedCustomerContext,
        );

    const validated =
        validateCreateSandboxPayment(
            input,
        );

    const selection =
        toPaymentTargetRepositorySelection(
            extractPaymentTargetFields(
                validated,
            ),
        );

    return {
        customerId:
            customer.customerId,

        ...selection,

        ...extractExpectedPaymentPricing(
            validated,
        ),

        method:
            PAYMENT_RECORD_METHODS.SANDBOX,

        isTest:
            true,
    };
}

/* =========================================================
   INTERNAL SANDBOX SIMULATION ADAPTER
========================================================= */

export function toSimulateSandboxPaymentRepositoryInput(
    input,

    trustedCustomerContext,
) {
    const validated =
        validateSimulateSandboxPayment(
            input,
        );

    const payment =
        toCustomerPaymentRepositoryInput(
            extractPaymentSelectionFields(
                validated,
            ),

            trustedCustomerContext,
        );

    return {
        ...payment,

        outcome:
            validated.outcome,
    };
}

/* =========================================================
   INTERNAL SANDBOX RETRY ADAPTER
========================================================= */

export function toRetrySandboxPaymentRepositoryInput(
    input,

    trustedCustomerContext,
) {
    const validated =
        validateRetrySandboxPayment(
            input,
        );

    const payment =
        toCustomerPaymentRepositoryInput(
            extractPaymentSelectionFields(
                validated,
            ),

            trustedCustomerContext,
        );

    return {
        ...payment,

        ...extractExpectedPaymentPricing(
            validated,
        ),
    };
}

/* =========================================================
   INTERNAL SANDBOX CANCELLATION ADAPTER
========================================================= */

export function toCancelSandboxPaymentRepositoryInput(
    input,

    trustedCustomerContext,
) {
    const validated =
        validateCancelSandboxPayment(
            input,
        );

    return toCustomerPaymentRepositoryInput(
        validated,

        trustedCustomerContext,
    );
}

/* =========================================================
   PAYMENT RECONCILIATION REPOSITORY ADAPTER
========================================================= */

export function toPaymentReconciliationRepositoryInput(
    input,

    trustedCustomerContext,
) {
    const customer =
        requirePaymentCustomerContext(
            trustedCustomerContext,
        );

    const validated =
        validatePaymentReconciliation(
            input,
        );

    const selection =
        toPaymentTargetRepositorySelection(
            validated,
        );

    return {
        customerId:
            customer.customerId,

        ...selection,
    };
}

/* =========================================================
   INTERNAL TRANSITION ASSESSMENT ADAPTER

   This produces an assessment input.

   It does not call a repository mutation
   or authorize financial settlement.
========================================================= */

export function toPaymentTransitionAssessmentInput(
    input,

    trustedCustomerContext,
) {
    const validated =
        validatePaymentStatusTransition(
            input,
        );

    const payment =
        toCustomerPaymentRepositoryInput(
            extractPaymentSelectionFields(
                validated,
            ),

            trustedCustomerContext,
        );

    return {
        ...payment,

        expectedStatus:
            validated.expectedStatus,

        nextStatus:
            validated.nextStatus,
    };
}

/* =========================================================
   PAYMENT VALIDATION CAPABILITIES

   This describes validation support rather
   than operational provider readiness.
========================================================= */

export function getPaymentValidationCapabilities() {
    return {
        strictPublicRequestValidation:
            true,

        frontendPaymentMethods: [
            ...FRONTEND_PAYMENT_METHOD_VALUES,
        ],

        frontendPaymentStatuses: [
            ...FRONTEND_PAYMENT_STATUSES,
        ],

        databasePaymentStatuses: [
            ...PAYMENT_RECORD_STATUSES,
        ],

        parentPaymentStatuses: [
            ...PARENT_PAYMENT_STATUSES,
        ],

        internalSandboxMethods: [
            ...INTERNAL_PAYMENT_METHODS,
        ],

        idempotencyHeaderRequired:
            true,

        idempotencyKeyMinimumLength:
            PAYMENT_VALIDATION_LIMITS
                .MIN_IDEMPOTENCY_KEY_LENGTH,

        idempotencyKeyMaximumLength:
            PAYMENT_VALIDATION_LIMITS
                .MAX_IDEMPOTENCY_KEY_LENGTH,

        persistentIdempotencySupported:
            false,

        clientSuppliedCustomerIdAccepted:
            false,

        clientSuppliedAmountAccepted:
            false,

        clientSuppliedCurrencyAccepted:
            false,

        clientSuppliedProviderConfirmationAccepted:
            false,

        clientSuppliedPaymentStatusAccepted:
            false,

        orderPaymentReferencesSupported:
            true,

        programRegistrationReferencesSupported:
            true,

        guestPaymentAccessSupported:
            false,

        publicSandboxSimulationSupported:
            false,

        livePaymentInitiationReady:
            false,

        providerSettlementVerificationReady:
            false,

        cancellationReasonPersistenceSupported:
            false,
    };
}

/* =========================================================
   PUBLIC REQUEST VALIDATOR REGISTRY

   Internal sandbox validators are
   intentionally excluded.
========================================================= */

export const PUBLIC_PAYMENT_REQUEST_VALIDATORS =
    Object.freeze({
        [
        PAYMENT_VALIDATION_OPERATIONS.CONFIG
        ]:
            validateGetPaymentConfigRequest,

        [
        PAYMENT_VALIDATION_OPERATIONS.METHODS
        ]:
            validateGetPaymentMethodsRequest,

        [
        PAYMENT_VALIDATION_OPERATIONS.INITIATE
        ]:
            validateInitiatePaymentRequest,

        [
        PAYMENT_VALIDATION_OPERATIONS
            .PAYMENT_DETAILS
        ]:
            validateGetPaymentDetailsRequest,

        [
        PAYMENT_VALIDATION_OPERATIONS
            .PAYMENT_STATUS
        ]:
            validateGetPaymentStatusRequest,

        [
        PAYMENT_VALIDATION_OPERATIONS
            .CUSTOMER_PAYMENTS
        ]:
            validateListCustomerPaymentsRequest,

        [
        PAYMENT_VALIDATION_OPERATIONS
            .ORDER_PAYMENTS
        ]:
            validateListOrderPaymentsRequest,

        [
        PAYMENT_VALIDATION_OPERATIONS
            .PROGRAM_REGISTRATION_PAYMENTS
        ]:
            validateListProgramRegistrationPaymentsRequest,

        [
        PAYMENT_VALIDATION_OPERATIONS.RETRY
        ]:
            validateRetryPaymentRequest,

        [
        PAYMENT_VALIDATION_OPERATIONS.CANCEL
        ]:
            validateCancelPaymentRequest,
    });

/* =========================================================
   VALIDATED REQUEST PROPERTY
========================================================= */

export const PAYMENT_VALIDATED_REQUEST_PROPERTY =
    'validatedPaymentRequest';

/* =========================================================
   CREATE PAYMENT VALIDATION MIDDLEWARE

   Usage:

   createPaymentValidationMiddleware({
       operation:
           PAYMENT_VALIDATION_OPERATIONS.INITIATE
   })

   The validated request is stored separately
   from req.body, req.query and req.params.

   Express request properties are not mutated.
========================================================= */

export function createPaymentValidationMiddleware({
    operation,
} = {}) {
    if (
        typeof operation !== 'string'

        || !Object.hasOwn(
            PUBLIC_PAYMENT_REQUEST_VALIDATORS,

            operation,
        )
    ) {
        throw new TypeError(
            'A supported public payment validation operation is required.',
        );
    }

    const validator =
        PUBLIC_PAYMENT_REQUEST_VALIDATORS[
            operation
        ];

    return function paymentValidationMiddleware(
        req,

        _res,

        next,
    ) {
        try {
            const validated =
                validator({
                    params:
                        req.params,

                    query:
                        req.query,

                    body:
                        req.body,

                    headers:
                        req.headers,

                    rawHeaders:
                        req.rawHeaders,
                });

            const request =
                Object.freeze({
                    operation,

                    params:
                        Object.freeze(
                            validated.params,
                        ),

                    query:
                        Object.freeze(
                            validated.query,
                        ),

                    body:
                        Object.freeze(
                            validated.body,
                        ),

                    ...(
                        validated.idempotencyKey
                            !== undefined
                            ? {
                                idempotencyKey:
                                    validated.idempotencyKey,
                            }
                            : {}
                    ),
                });

            req[
                PAYMENT_VALIDATED_REQUEST_PROPERTY
            ] = request;

            return next();
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   REQUIRE VALIDATED PAYMENT REQUEST

   Controllers should consume the validated
   request instead of raw request data.
========================================================= */

export function requireValidatedPaymentRequest(
    req,

    expectedOperation,
) {
    const validated =
        req?.[
            PAYMENT_VALIDATED_REQUEST_PROPERTY
        ];

    if (
        !isObject(validated)

        || validated.operation
        !== expectedOperation

        || !isObject(validated.params)

        || !isObject(validated.query)

        || !isObject(validated.body)
    ) {
        throw validationError(
            'The payment request validation context is unavailable.',

            'INVALID_VALIDATED_PAYMENT_REQUEST',

            [],

            500,
        );
    }

    return validated;
}

/* =========================================================
   ROUTE VALIDATION MIDDLEWARE EXPORTS
========================================================= */

export const validatePaymentConfig =
    createPaymentValidationMiddleware({
        operation:
            PAYMENT_VALIDATION_OPERATIONS.CONFIG,
    });

export const validatePaymentMethods =
    createPaymentValidationMiddleware({
        operation:
            PAYMENT_VALIDATION_OPERATIONS.METHODS,
    });

export const validatePaymentInitiation =
    createPaymentValidationMiddleware({
        operation:
            PAYMENT_VALIDATION_OPERATIONS.INITIATE,
    });

export const validatePaymentDetails =
    createPaymentValidationMiddleware({
        operation:
            PAYMENT_VALIDATION_OPERATIONS
                .PAYMENT_DETAILS,
    });

export const validatePaymentStatus =
    createPaymentValidationMiddleware({
        operation:
            PAYMENT_VALIDATION_OPERATIONS
                .PAYMENT_STATUS,
    });

export const validateCustomerPaymentHistory =
    createPaymentValidationMiddleware({
        operation:
            PAYMENT_VALIDATION_OPERATIONS
                .CUSTOMER_PAYMENTS,
    });

export const validateOrderPaymentHistory =
    createPaymentValidationMiddleware({
        operation:
            PAYMENT_VALIDATION_OPERATIONS
                .ORDER_PAYMENTS,
    });

export const validateProgramRegistrationPaymentHistory =
    createPaymentValidationMiddleware({
        operation:
            PAYMENT_VALIDATION_OPERATIONS
                .PROGRAM_REGISTRATION_PAYMENTS,
    });

export const validatePaymentRetry =
    createPaymentValidationMiddleware({
        operation:
            PAYMENT_VALIDATION_OPERATIONS.RETRY,
    });

export const validatePaymentCancellation =
    createPaymentValidationMiddleware({
        operation:
            PAYMENT_VALIDATION_OPERATIONS.CANCEL,
    });

/* =========================================================
   IDENTIFIER NORMALIZATION HELPERS

   These helpers reuse the repository's
   existing normalization conventions.
========================================================= */

export function normalizeValidatedPaymentIdentifier(
    value,
) {
    const validated =
        parsePaymentSchema(
            paymentIdentifierSchema,

            value,
        );

    return normalizePaymentIdentifier(
        validated,

        'paymentId',
    );
}

export function normalizeValidatedPaymentReference(
    value,
) {
    const validated =
        parsePaymentSchema(
            paymentReferenceSchema,

            value,
        );

    return normalizePaymentReference(
        validated,
    );
}

/* =========================================================
   DEFAULT VALIDATION EXPORT
========================================================= */

const paymentsValidation =
    Object.freeze({
        /*
         * Constants.
         */

        PAYMENT_VALIDATION_LIMITS,

        FRONTEND_PAYMENT_METHODS,

        FRONTEND_PAYMENT_METHOD_VALUES,

        FRONTEND_PAYMENT_STATUSES,

        INTERNAL_PAYMENT_METHODS,

        SANDBOX_PAYMENT_OUTCOMES,

        PAYMENT_VALIDATION_OPERATIONS,

        PAYMENT_VALIDATION_ERROR_CODES,

        PAYMENT_VALIDATED_REQUEST_PROPERTY,

        PUBLIC_PAYMENT_REQUEST_VALIDATORS,

        PaymentValidationError,

        /*
         * Primitive schemas.
         */

        emptyPaymentObjectSchema,

        paymentIdentifierSchema,

        optionalPaymentIdentifierSchema,

        paymentReferenceSchema,

        paymentParentReferenceSchema,

        paymentQuoteReferenceSchema,

        frontendPaymentMethodSchema,

        sandboxPaymentMethodSchema,

        frontendPaymentStatusSchema,

        paymentRecordStatusSchema,

        parentPaymentStatusSchema,

        paymentTargetTypeSchema,

        paymentCurrencySchema,

        paymentMoneySchema,

        paymentIdempotencyKeySchema,

        paymentIdempotencyHeadersSchema,

        paymentCancellationReasonSchema,

        paymentPageSchema,

        paymentPageSizeSchema,

        paymentPaginationSchema,

        /*
         * Selection schemas.
         */

        paymentSelectionSchema,

        paymentTargetSelectionSchema,

        paymentPathIdentifierSchema,

        customerPaymentParamsSchema,

        customerOrderPaymentParamsSchema,

        customerProgramRegistrationPaymentParamsSchema,

        /*
         * Public request schemas.
         */

        getPaymentConfigQuerySchema,

        getPaymentMethodsQuerySchema,

        initiatePaymentBodySchema,

        getPaymentDetailsQuerySchema,

        getPaymentStatusQuerySchema,

        paymentHistoryStatusFilterSchema,

        paymentHistoryTargetFilterSchema,

        listCustomerPaymentsQuerySchema,

        listOrderPaymentsQuerySchema,

        listProgramRegistrationPaymentsQuerySchema,

        retryPaymentBodySchema,

        cancelPaymentBodySchema,

        /*
         * Internal schemas.
         */

        createSandboxPaymentSchema,

        simulateSandboxPaymentSchema,

        retrySandboxPaymentSchema,

        cancelSandboxPaymentSchema,

        paymentReconciliationSchema,

        paymentStatusTransitionSchema,

        sandboxPaymentStatusTransitionSchema,

        trustedPaymentCustomerContextSchema,

        /*
         * Generic parsers.
         */

        formatPaymentValidationIssues,

        parsePaymentSchema,

        parsePaymentRequest,

        extractPaymentIdempotencyHeader,

        assertSingleRawIdempotencyHeader,

        /*
         * Public request validators.
         */

        validateGetPaymentConfigRequest,

        validateGetPaymentMethodsRequest,

        validateInitiatePaymentRequest,

        validateGetPaymentDetailsRequest,

        validateGetPaymentStatusRequest,

        validateListCustomerPaymentsRequest,

        validateListOrderPaymentsRequest,

        validateListProgramRegistrationPaymentsRequest,

        validateRetryPaymentRequest,

        validateCancelPaymentRequest,

        /*
         * Authentication and availability.
         */

        requirePaymentCustomerContext,

        assertPublicPaymentsEnabled,

        evaluatePublicPaymentMethodAvailability,

        assertPublicPaymentMethodAvailable,

        evaluatePaymentTargetAvailability,

        assertPublicPaymentInitiationReady,

        assertPublicPaymentRetryReady,

        assertPublicPaymentCancellationReady,

        assertGuestPaymentValidationSupported,

        /*
         * Internal validators.
         */

        validateCreateSandboxPayment,

        validateSimulateSandboxPayment,

        validateRetrySandboxPayment,

        validateCancelSandboxPayment,

        validatePaymentReconciliation,

        validatePaymentStatusTransition,

        validateSandboxPaymentStatusTransition,

        /*
         * Repository adapters.
         */

        toPaymentRecordStatusFilter,

        toPaymentRepositorySelection,

        toPaymentTargetRepositorySelection,

        toPaymentConfigServiceInput,

        toPaymentMethodsServiceInput,

        toInitiatePaymentRepositoryInput,

        toCustomerPaymentRepositoryInput,

        toCustomerPaymentsRepositoryInput,

        toOrderPaymentsRepositoryInput,

        toProgramRegistrationPaymentsRepositoryInput,

        toRetryPaymentRepositoryInput,

        toCancelPaymentRepositoryInput,

        toCreateSandboxPaymentRepositoryInput,

        toSimulateSandboxPaymentRepositoryInput,

        toRetrySandboxPaymentRepositoryInput,

        toCancelSandboxPaymentRepositoryInput,

        toPaymentReconciliationRepositoryInput,

        toPaymentTransitionAssessmentInput,

        /*
         * Middleware.
         */

        createPaymentValidationMiddleware,

        requireValidatedPaymentRequest,

        validatePaymentConfig,

        validatePaymentMethods,

        validatePaymentInitiation,

        validatePaymentDetails,

        validatePaymentStatus,

        validateCustomerPaymentHistory,

        validateOrderPaymentHistory,

        validateProgramRegistrationPaymentHistory,

        validatePaymentRetry,

        validatePaymentCancellation,

        /*
         * Normalization and capabilities.
         */

        normalizeValidatedPaymentIdentifier,

        normalizeValidatedPaymentReference,

        getPaymentValidationCapabilities,
    });

export default paymentsValidation;
