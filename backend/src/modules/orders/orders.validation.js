import { z } from 'zod';

import {
    ordersConfig,
    checkoutConfig,
    shippingConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    isCustomerAuthenticated,
} from '../../middleware/authenticate.js';

import {
    ORDERS_REPOSITORY_LIMITS,
    ORDERS_INTEGRATION_CAPABILITIES,
    ORDER_STATUSES,
    ORDER_PAYMENT_STATUSES,
    PAYMENT_RECORD_STATUSES,
    ORDER_SORT_OPTIONS,

    assertOrdersEnabled,
    assertOrderCreationEnabled,
    assertOrderHistoryEnabled,
    assertOrderTrackingEnabled,
    assertOrderCancellationEnabled,
    assertOrderCreationIntegrationsReady,
    assertGuestOrderAccessSupported,

    normalizeOrderIdentifier,
    normalizeOrderSelection,
    normalizeOrderPagination,
    normalizeCustomerOrderFilters,
    normalizeOrderCurrency,
    orderMoneyToMinorUnits,
    orderMinorUnitsToMoney,

    requireOrderCustomerId,
    assertOrderStatusTransition,
    assertOrderPaymentStatusTransition,
    getOrderCreationBlockers,
} from './orders.repository.js';

/* =========================================================
   SUE — ORDERS VALIDATION

   File:
   src/modules/orders/orders.validation.js

   Responsibilities:
   - Order creation request validation
   - Checkout quotation reference validation
   - Idempotency key validation
   - Customer contact validation
   - Delivery address validation
   - Checkout consent validation
   - Customer order identifier validation
   - Order history filters
   - Pagination
   - Cancellation request validation
   - Tracking request validation
   - Internal lifecycle validation
   - Repository input preparation
   - Authentication context enforcement

   Security boundaries:
   - Client input cannot determine customer identity.
   - Client input cannot determine authoritative prices.
   - Client input cannot verify payments.
   - Client input cannot authorize inventory mutations.
   - Client input cannot authorize order transitions.
   - Checkout quotations require cryptographic verification.
   - Idempotency keys require persistent enforcement.

   Successful validation does not authorize persistence.
========================================================= */

/* =========================================================
   VALIDATION ERROR
========================================================= */

export class OrdersValidationError extends ApiError {
    constructor(
        message = 'The order request contains invalid information.',
        code = 'ORDER_VALIDATION_FAILED',
        details = null,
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

        this.name = 'OrdersValidationError';
    }
}

/* =========================================================
   VALIDATION OPERATIONS
========================================================= */

export const ORDERS_VALIDATION_OPERATIONS =
    Object.freeze({
        CREATE_ORDER:
            'createOrder',

        ORDER_HISTORY:
            'orderHistory',

        ORDER_DETAILS:
            'orderDetails',

        ORDER_TRACKING:
            'orderTracking',

        CANCEL_ORDER:
            'cancelOrder',

        CANCELLATION_ELIGIBILITY:
            'cancellationEligibility',
    });

/* =========================================================
   VALIDATION LIMITS
========================================================= */

export const ORDERS_VALIDATION_LIMITS =
    Object.freeze({
        MAX_UNSIGNED_BIGINT:
            ORDERS_REPOSITORY_LIMITS
                .MAX_UNSIGNED_BIGINT,

        MAX_ORDER_NUMBER_LENGTH:
            ORDERS_REPOSITORY_LIMITS
                .MAX_ORDER_NUMBER_LENGTH,

        MAX_SEARCH_LENGTH:
            ORDERS_REPOSITORY_LIMITS
                .MAX_SEARCH_LENGTH,

        MAX_OFFSET:
            ORDERS_REPOSITORY_LIMITS
                .MAX_OFFSET,

        MAX_PAGE_SIZE:
            Math.min(
                ordersConfig.maxPageSize,
                ORDERS_REPOSITORY_LIMITS
                    .MAX_PAGE_SIZE,
            ),

        MAX_QUOTE_ID_LENGTH:
            512,

        MIN_IDEMPOTENCY_KEY_LENGTH:
            16,

        MAX_IDEMPOTENCY_KEY_LENGTH:
            200,

        MAX_FIRST_NAME_LENGTH:
            100,

        MAX_LAST_NAME_LENGTH:
            100,

        MAX_EMAIL_LENGTH:
            254,

        MAX_PHONE_LENGTH:
            30,

        MIN_PHONE_DIGITS:
            7,

        MAX_PHONE_DIGITS:
            15,

        MAX_ADDRESS_LINE_LENGTH:
            250,

        MAX_COMBINED_ADDRESS_LENGTH:
            500,

        MAX_COUNTY_LENGTH:
            100,

        MAX_CITY_LENGTH:
            100,

        MAX_AREA_LENGTH:
            150,

        MAX_POSTAL_CODE_LENGTH:
            20,

        MAX_LANDMARK_LENGTH:
            250,

        MAX_ADDRESS_NOTES_LENGTH:
            1000,

        MAX_ORDER_NOTES_LENGTH:
            500,

        MAX_CANCELLATION_REASON_LENGTH:
            500,

        MAX_PAYMENT_METHOD_LENGTH:
            64,

        MAX_PAYMENT_REFERENCE_LENGTH:
            ORDERS_REPOSITORY_LIMITS
                .MAX_PAYMENT_REFERENCE_LENGTH,

        MAX_CONSENT_VERSION_LENGTH:
            100,

        MAX_PICKUP_POINT_ID_LENGTH:
            100,

        MAX_TRACKING_NUMBER_LENGTH:
            ORDERS_REPOSITORY_LIMITS
                .MAX_TRACKING_NUMBER_LENGTH,

        MAX_TRACKING_URL_LENGTH:
            ORDERS_REPOSITORY_LIMITS
                .MAX_TRACKING_URL_LENGTH,
    });

/* =========================================================
   SHARED VALIDATION CONSTANTS
========================================================= */

const CONTROL_CHARACTER_PATTERN =
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const IDENTIFIER_PATTERN =
    /^[1-9]\d{0,19}$/;

const IDEMPOTENCY_KEY_PATTERN =
    /^[A-Za-z0-9_-]+$/;

const PAYMENT_METHOD_PATTERN =
    /^[a-z0-9_-]+$/;

const OPAQUE_REFERENCE_PATTERN =
    /^[A-Za-z0-9._~-]+$/;

const PHONE_PATTERN =
    /^\+?[0-9]{7,15}$/;

const DATE_ONLY_PATTERN =
    /^\d{4}-\d{2}-\d{2}$/;

const ISO_TIMESTAMP_PATTERN =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

const ORDER_STATUS_VALUES =
    Object.values(
        ORDER_STATUSES,
    );

const ORDER_PAYMENT_STATUS_VALUES =
    Object.values(
        ORDER_PAYMENT_STATUSES,
    );

const PAYMENT_RECORD_STATUS_VALUES =
    Object.values(
        PAYMENT_RECORD_STATUSES,
    );

const ORDER_SORT_VALUES =
    Object.keys(
        ORDER_SORT_OPTIONS,
    );

/* =========================================================
   GENERIC VALUE HELPERS
========================================================= */

function isObject(value) {
    return (
        value !== null

        && typeof value === 'object'

        && !Array.isArray(value)
    );
}

function isMissing(value) {
    return (
        value === undefined

        || value === null

        || (
            typeof value === 'string'

            && value.trim() === ''
        )
    );
}

function optionalValue(schema) {
    return z.preprocess(
        (value) =>
            isMissing(value)
                ? undefined
                : value,

        schema.optional(),
    );
}

/* =========================================================
   REQUIRED TEXT SCHEMA
========================================================= */

function requiredText(
    maxLength,
    field = 'Value',
) {
    return z
        .string()
        .trim()
        .min(
            1,
            `${field} is required.`,
        )
        .max(
            maxLength,
            `${field} exceeds the supported length.`,
        )
        .refine(
            (value) =>
                !CONTROL_CHARACTER_PATTERN
                    .test(value),

            {
                message:
                    `${field} contains invalid characters.`,
            },
        );
}

/* =========================================================
   OPTIONAL TEXT SCHEMA

   Empty strings and null values are normalized to
   undefined where the field is optional.
========================================================= */

function optionalText(
    maxLength,
    field = 'Value',
) {
    return optionalValue(
        requiredText(
            maxLength,
            field,
        ),
    );
}

/* =========================================================
   DATABASE IDENTIFIER SCHEMA

   BIGINT identifiers are normalized to strings.

   Unsafe JavaScript numeric identifiers are rejected.
========================================================= */

export const orderIdentifierSchema =
    z.preprocess(
        (value) => {
            if (
                typeof value === 'number'

                && Number.isSafeInteger(value)
            ) {
                return String(value);
            }

            if (typeof value === 'bigint') {
                return value.toString();
            }

            return value;
        },

        z
            .string()
            .trim()
            .regex(
                IDENTIFIER_PATTERN,

                'A valid database identifier is required.',
            )
            .refine(
                (value) => {
                    if (
                        !IDENTIFIER_PATTERN
                            .test(value)
                    ) {
                        return false;
                    }

                    return (
                        BigInt(value)

                        <= BigInt(
                            ORDERS_VALIDATION_LIMITS
                                .MAX_UNSIGNED_BIGINT,
                        )
                    );
                },

                {
                    message:
                        'The identifier exceeds supported limits.',
                },
            ),
    );

/* =========================================================
   ORDER NUMBER SCHEMA
========================================================= */

export const orderNumberSchema =
    requiredText(
        ORDERS_VALIDATION_LIMITS
            .MAX_ORDER_NUMBER_LENGTH,

        'Order number',
    );

/* =========================================================
   ORDER IDENTIFIER SELECTION

   Exactly one identifier is required.
========================================================= */

export const orderSelectionSchema =
    z
        .object({
            orderId:
                optionalValue(
                    orderIdentifierSchema,
                ),

            orderNumber:
                optionalValue(
                    orderNumberSchema,
                ),
        })
        .strict()
        .superRefine(
            (value, context) => {
                const hasId =
                    value.orderId !== undefined;

                const hasNumber =
                    value.orderNumber !== undefined;

                if (hasId === hasNumber) {
                    context.addIssue({
                        code:
                            z.ZodIssueCode.custom,

                        path:
                            ['orderId'],

                        message:
                            'Exactly one order identifier is required.',
                    });
                }
            },
        );

/* =========================================================
   CUSTOMER ORDER ROUTE PARAMETERS

   Supported routes:

   /account/orders/:id
   /account/orders/:id/tracking
   /account/orders/:id/cancel

   Numeric identifiers become orderId.

   Non-numeric identifiers become orderNumber.
========================================================= */

export const customerOrderParamsSchema =
    z
        .object({
            id:
                requiredText(
                    ORDERS_VALIDATION_LIMITS
                        .MAX_ORDER_NUMBER_LENGTH,

                    'Order identifier',
                ),
        })
        .strict()
        .superRefine(
            (value, context) => {
                if (
                    /^\d+$/.test(value.id)

                    && !orderIdentifierSchema
                        .safeParse(value.id)
                        .success
                ) {
                    context.addIssue({
                        code:
                            z.ZodIssueCode.custom,

                        path:
                            ['id'],

                        message:
                            'The numeric order identifier is invalid.',
                    });
                }
            },
        )
        .transform(
            ({ id }) =>
                /^\d+$/.test(id)

                    ? {
                        orderId: id,
                    }

                    : {
                        orderNumber: id,
                    },
        );

/* =========================================================
   CHECKOUT QUOTATION REFERENCE

   This validates an opaque token only.

   It does not:
   - Verify the HMAC signature.
   - Verify the quotation expiry.
   - Verify cart ownership.
   - Verify the reviewed total.
   - Establish persistent quotation validity.
========================================================= */

export const orderQuoteIdSchema =
    z
        .string()
        .min(
            1,
            'A checkout quotation is required.',
        )
        .max(
            ORDERS_VALIDATION_LIMITS
                .MAX_QUOTE_ID_LENGTH,

            'The checkout quotation exceeds supported limits.',
        )
        .regex(
            OPAQUE_REFERENCE_PATTERN,

            'The checkout quotation reference is invalid.',
        );

/* =========================================================
   IDEMPOTENCY KEY SCHEMA

   Matches the existing frontend contract.
========================================================= */

export const orderIdempotencyKeySchema =
    z
        .string()
        .min(
            ORDERS_VALIDATION_LIMITS
                .MIN_IDEMPOTENCY_KEY_LENGTH,

            'A valid order request identifier is required.',
        )
        .max(
            ORDERS_VALIDATION_LIMITS
                .MAX_IDEMPOTENCY_KEY_LENGTH,

            'The order request identifier is too long.',
        )
        .regex(
            IDEMPOTENCY_KEY_PATTERN,

            'The order request identifier contains invalid characters.',
        );

/* =========================================================
   MUTATION HEADER SCHEMA

   Only the relevant header is extracted.

   The complete HTTP headers object is not parsed
   as a strict Zod object.
========================================================= */

export const orderMutationHeadersSchema =
    z
        .object({
            idempotencyKey:
                orderIdempotencyKeySchema,
        })
        .strict();

/* =========================================================
   EMAIL SCHEMA
========================================================= */

export const orderEmailSchema =
    z
        .string()
        .trim()
        .max(
            ORDERS_VALIDATION_LIMITS
                .MAX_EMAIL_LENGTH,
        )
        .email(
            'Enter a valid email address.',
        )
        .transform(
            (value) =>
                value.toLowerCase(),
        );

/* =========================================================
   PHONE SCHEMA

   Matches the frontend phone normalization.

   Empty phone numbers are permitted.
========================================================= */

export const orderPhoneSchema =
    z.preprocess(
        (value) => {
            if (isMissing(value)) {
                return undefined;
            }

            if (typeof value !== 'string') {
                return value;
            }

            return value
                .trim()
                .replace(/[\s()-]/g, '');
        },

        z
            .string()
            .max(
                ORDERS_VALIDATION_LIMITS
                    .MAX_PHONE_LENGTH,
            )
            .regex(
                PHONE_PATTERN,

                'Enter a valid phone number.',
            )
            .optional(),
    );

/* =========================================================
   CUSTOMER CONTACT SCHEMA

   This is a historical order contact snapshot.

   It is not an authenticated customer identity.

   customerId, id, role, permissions and account
   status are deliberately unsupported.
========================================================= */

export const orderCustomerContactSchema =
    z
        .object({
            firstName:
                requiredText(
                    ORDERS_VALIDATION_LIMITS
                        .MAX_FIRST_NAME_LENGTH,

                    'First name',
                ),

            lastName:
                requiredText(
                    ORDERS_VALIDATION_LIMITS
                        .MAX_LAST_NAME_LENGTH,

                    'Last name',
                ),

            email:
                orderEmailSchema,

            phone:
                orderPhoneSchema,
        })
        .strict();

/* =========================================================
   DELIVERY COUNTRY SCHEMA

   Country support follows the configured shipping
   country.

   The current frontend supports Kenya.
========================================================= */

export const orderCountrySchema =
    z
        .string()
        .trim()
        .length(
            2,
            'Enter a valid country code.',
        )
        .transform(
            (value) =>
                value.toUpperCase(),
        )
        .refine(
            (value) =>
                value === shippingConfig.country,

            {
                message:
                    'The selected country is not supported.',
            },
        );

/* =========================================================
   ADDRESS REFERENCE SCHEMA

   The frontend may send id: null for a manually
   entered address.

   A non-null identifier must not be trusted until
   saved-address ownership is implemented.
========================================================= */

export const orderAddressReferenceSchema =
    z.preprocess(
        (value) =>
            isMissing(value)
                ? undefined
                : value,

        orderIdentifierSchema.optional(),
    );

/* =========================================================
   ADDRESS SCHEMA

   Compatible with the existing frontend normalized
   checkout address shape.

   No saved-address ownership is established here.
========================================================= */

export const orderAddressSchema =
    z
        .object({
            id:
                orderAddressReferenceSchema,

            firstName:
                optionalText(
                    ORDERS_VALIDATION_LIMITS
                        .MAX_FIRST_NAME_LENGTH,

                    'Recipient first name',
                ),

            lastName:
                optionalText(
                    ORDERS_VALIDATION_LIMITS
                        .MAX_LAST_NAME_LENGTH,

                    'Recipient last name',
                ),

            phone:
                orderPhoneSchema,

            country:
                orderCountrySchema.default(
                    shippingConfig.country,
                ),

            county:
                requiredText(
                    ORDERS_VALIDATION_LIMITS
                        .MAX_COUNTY_LENGTH,

                    'County',
                ),

            city:
                requiredText(
                    ORDERS_VALIDATION_LIMITS
                        .MAX_CITY_LENGTH,

                    'Town or city',
                ),

            area:
                optionalText(
                    ORDERS_VALIDATION_LIMITS
                        .MAX_AREA_LENGTH,

                    'Area',
                ),

            addressLine1:
                requiredText(
                    ORDERS_VALIDATION_LIMITS
                        .MAX_ADDRESS_LINE_LENGTH,

                    'Address line one',
                ),

            addressLine2:
                optionalText(
                    ORDERS_VALIDATION_LIMITS
                        .MAX_ADDRESS_LINE_LENGTH,

                    'Address line two',
                ),

            postalCode:
                optionalText(
                    ORDERS_VALIDATION_LIMITS
                        .MAX_POSTAL_CODE_LENGTH,

                    'Postal code',
                ),

            landmark:
                optionalText(
                    ORDERS_VALIDATION_LIMITS
                        .MAX_LANDMARK_LENGTH,

                    'Landmark',
                ),
        })
        .strict()
        .superRefine(
            (value, context) => {
                const hasFirstName =
                    value.firstName !== undefined;

                const hasLastName =
                    value.lastName !== undefined;

                if (
                    hasFirstName !== hasLastName
                ) {
                    context.addIssue({
                        code:
                            z.ZodIssueCode.custom,

                        path:
                            hasFirstName

                                ? ['lastName']

                                : ['firstName'],

                        message:
                            'Provide both recipient names or neither.',
                    });
                }

                const combinedAddress =
                    [
                        value.addressLine1,

                        value.addressLine2,

                        value.area,

                        value.postalCode,
                    ]
                        .filter(Boolean)
                        .join(', ');

                if (
                    combinedAddress.length

                    > ORDERS_VALIDATION_LIMITS
                        .MAX_COMBINED_ADDRESS_LENGTH
                ) {
                    context.addIssue({
                        code:
                            z.ZodIssueCode.custom,

                        path:
                            ['addressLine1'],

                        message:
                            'The combined delivery address is too long.',
                    });
                }
            },
        );

/* =========================================================
   PAYMENT METHOD SCHEMA

   Syntax validation only.

   The Payments service must determine whether the
   selected method is actually available.
========================================================= */

export const orderPaymentMethodSchema =
    z
        .string()
        .trim()
        .min(
            1,
            'Select a payment method.',
        )
        .max(
            ORDERS_VALIDATION_LIMITS
                .MAX_PAYMENT_METHOD_LENGTH,
        )
        .regex(
            PAYMENT_METHOD_PATTERN,

            'The selected payment method is invalid.',
        );

/* =========================================================
   PAYMENT REFERENCE SCHEMA
========================================================= */

export const orderPaymentReferenceSchema =
    requiredText(
        ORDERS_VALIDATION_LIMITS
            .MAX_PAYMENT_REFERENCE_LENGTH,

        'Payment reference',
    );

/* =========================================================
   CONSENT VERSION SCHEMA

   A submitted version is not proof that the version
   matches the current published legal document.
========================================================= */

export const orderConsentVersionSchema =
    z
        .string()
        .trim()
        .min(1)
        .max(
            ORDERS_VALIDATION_LIMITS
                .MAX_CONSENT_VERSION_LENGTH,
        )
        .regex(
            OPAQUE_REFERENCE_PATTERN,

            'The consent version reference is invalid.',
        );

/* =========================================================
   PICKUP POINT IDENTIFIER SCHEMA

   Validates syntax only.

   The current database does not support multiple
   independently selectable pickup points.
========================================================= */

export const orderPickupPointIdSchema =
    z
        .string()
        .trim()
        .min(1)
        .max(
            ORDERS_VALIDATION_LIMITS
                .MAX_PICKUP_POINT_ID_LENGTH,
        )
        .regex(
            OPAQUE_REFERENCE_PATTERN,

            'The pickup point identifier is invalid.',
        );

/* =========================================================
   CHECKOUT CONSENT SCHEMAS
========================================================= */

export const orderAcceptedTermsSchema =
    z
        .boolean()
        .refine(
            (value) =>
                value === true,

            {
                message:
                    'The checkout terms must be accepted.',
            },
        );

export const orderAcceptedPrivacyPolicySchema =
    z
        .boolean()
        .refine(
            (value) =>
                value === true,

            {
                message:
                    'The privacy policy must be accepted.',
            },
        );

/* =========================================================
   CREATE ORDER BODY SCHEMA

   Strictly matches the supported frontend fields.

   Deliberately excluded:
   - customerId
   - owner
   - guestTokenHash
   - items
   - subtotal
   - discountAmount
   - deliveryAmount
   - taxAmount
   - totalAmount
   - expectedTotal
   - currency
   - expectedCurrency
   - couponId
   - couponCode
   - status
   - paymentStatus
   - inventoryReserved
   - finalPricingVerified
   - paymentVerified
   - idempotencyKey in the request body

   The reviewed price and coupon must be recovered
   from trusted Checkout data.
========================================================= */

export const createOrderBodySchema =
    z
        .object({
            cartId:
                orderIdentifierSchema,

            quoteId:
                orderQuoteIdSchema,

            customer:
                orderCustomerContactSchema,

            guestCheckout:
                z.boolean().default(false),

            deliveryMethodId:
                orderIdentifierSchema,

            deliveryAddress:
                optionalValue(
                    orderAddressSchema,
                ),

            billingAddress:
                optionalValue(
                    orderAddressSchema,
                ),

            pickupPointId:
                optionalValue(
                    orderPickupPointIdSchema,
                ),

            paymentMethod:
                orderPaymentMethodSchema,

            acceptedTerms:
                orderAcceptedTermsSchema,

            acceptedPrivacyPolicy:
                orderAcceptedPrivacyPolicySchema,

            notes:
                optionalText(
                    ORDERS_VALIDATION_LIMITS
                        .MAX_ORDER_NOTES_LENGTH,

                    'Order notes',
                ),

            termsVersion:
                optionalValue(
                    orderConsentVersionSchema,
                ),

            privacyPolicyVersion:
                optionalValue(
                    orderConsentVersionSchema,
                ),
        })
        .strict()
        .superRefine(
            (value, context) => {
                if (
                    value.pickupPointId !== undefined

                    && value.deliveryAddress !== undefined
                ) {
                    context.addIssue({
                        code:
                            z.ZodIssueCode.custom,

                        path:
                            ['pickupPointId'],

                        message:
                            'A pickup point and delivery address cannot both be selected.',
                    });
                }
            },
        );

/* =========================================================
   ORDER STATUS SCHEMAS
========================================================= */

export const orderStatusSchema =
    z.enum(
        ORDER_STATUS_VALUES,
    );

export const orderPaymentStatusSchema =
    z.enum(
        ORDER_PAYMENT_STATUS_VALUES,
    );

export const paymentRecordStatusSchema =
    z.enum(
        PAYMENT_RECORD_STATUS_VALUES,
    );

export const orderSortSchema =
    z.enum(
        ORDER_SORT_VALUES,
    );

/* =========================================================
   QUERY INTEGER SCHEMA

   Rejects:
   - Arrays
   - Boolean values
   - Decimal numbers
   - Negative numbers
   - Scientific notation
   - Unsafe integers
========================================================= */

function queryInteger({
    minimum = 1,

    maximum =
    Number.MAX_SAFE_INTEGER,

    defaultValue,
} = {}) {
    const schema =
        z.preprocess(
            (value) => {
                if (
                    typeof value === 'string'

                    && /^\d+$/.test(value)
                ) {
                    return Number(value);
                }

                return value;
            },

            z
                .number()
                .int()
                .min(minimum)
                .max(maximum),
        );

    return defaultValue === undefined

        ? schema

        : schema.default(defaultValue);
}

/* =========================================================
   PAGINATION SCHEMA
========================================================= */

export const orderPaginationSchema =
    z
        .object({
            page:
                queryInteger({
                    minimum: 1,

                    defaultValue: 1,
                }),

            limit:
                queryInteger({
                    minimum: 1,

                    maximum:
                        ORDERS_VALIDATION_LIMITS
                            .MAX_PAGE_SIZE,

                    defaultValue:
                        Math.min(
                            ordersConfig.defaultPageSize,

                            ORDERS_VALIDATION_LIMITS
                                .MAX_PAGE_SIZE,
                        ),
                }),
        })
        .strict()
        .superRefine(
            (value, context) => {
                const offset =
                    (value.page - 1)
                    * value.limit;

                if (
                    !Number.isSafeInteger(offset)

                    || offset >
                    ORDERS_VALIDATION_LIMITS
                        .MAX_OFFSET
                ) {
                    context.addIssue({
                        code:
                            z.ZodIssueCode.custom,

                        path:
                            ['page'],

                        message:
                            'The requested page exceeds supported pagination limits.',
                    });
                }
            },
        );

/* =========================================================
   DATE FILTER VALIDATION

   Accepts:
   - YYYY-MM-DD
   - ISO timestamp with an explicit timezone

   Date-only values are preserved so the repository
   can apply inclusive calendar-day filtering.
========================================================= */

function isValidCalendarDate(value) {
    if (
        !DATE_ONLY_PATTERN.test(value)
    ) {
        return false;
    }

    const date =
        new Date(
            `${value}T00:00:00.000Z`,
        );

    if (
        Number.isNaN(date.getTime())
    ) {
        return false;
    }

    return (
        date.toISOString().slice(0, 10)
        === value
    );
}

function isValidOrderDateFilter(value) {
    if (
        DATE_ONLY_PATTERN.test(value)
    ) {
        return isValidCalendarDate(value);
    }

    if (
        !ISO_TIMESTAMP_PATTERN.test(value)
    ) {
        return false;
    }

    if (
        !isValidCalendarDate(
            value.slice(0, 10),
        )
    ) {
        return false;
    }

    const hour =
        Number(value.slice(11, 13));

    const minute =
        Number(value.slice(14, 16));

    const second =
        Number(value.slice(17, 19));

    if (
        hour > 23

        || minute > 59

        || second > 59
    ) {
        return false;
    }

    return !Number.isNaN(
        Date.parse(value),
    );
}

export const orderDateFilterSchema =
    z
        .string()
        .trim()
        .max(40)
        .refine(
            isValidOrderDateFilter,

            {
                message:
                    'Enter a valid date or ISO timestamp.',
            },
        );

function dateFilterBoundary(
    value,
    {
        endOfDay = false,
    } = {},
) {
    if (value === undefined) {
        return null;
    }

    if (
        DATE_ONLY_PATTERN.test(value)
    ) {
        return Date.parse(
            endOfDay

                ? `${value}T23:59:59.999Z`

                : `${value}T00:00:00.000Z`,
        );
    }

    return Date.parse(value);
}

/* =========================================================
   OPTIONAL STATUS FILTERS
========================================================= */

function optionalStatusFilter(schema) {
    return z.preprocess(
        (value) => {
            if (
                isMissing(value)

                || value === 'all'
            ) {
                return undefined;
            }

            return value;
        },

        schema.optional(),
    );
}

/* =========================================================
   FULFILMENT FILTER SCHEMA

   No independent fulfilment status column exists.

   An empty filter or "all" is accepted.

   Any specific fulfilment status is rejected.
========================================================= */

export const orderFulfilmentFilterSchema =
    z.preprocess(
        (value) => {
            if (
                isMissing(value)

                || value === 'all'
            ) {
                return undefined;
            }

            return value;
        },

        z
            .string()
            .refine(
                () => false,

                {
                    message:
                        'Independent fulfilment status filtering is not supported.',
                },
            )
            .optional(),
    );

/* =========================================================
   CUSTOMER ORDER HISTORY QUERY
========================================================= */

export const getCustomerOrdersQuerySchema =
    z
        .object({
            page:
                queryInteger({
                    minimum: 1,

                    defaultValue: 1,
                }),

            limit:
                queryInteger({
                    minimum: 1,

                    maximum:
                        ORDERS_VALIDATION_LIMITS
                            .MAX_PAGE_SIZE,

                    defaultValue:
                        Math.min(
                            ordersConfig.defaultPageSize,

                            ORDERS_VALIDATION_LIMITS
                                .MAX_PAGE_SIZE,
                        ),
                }),

            search:
                optionalText(
                    ORDERS_VALIDATION_LIMITS
                        .MAX_SEARCH_LENGTH,

                    'Search',
                ),

            status:
                optionalStatusFilter(
                    orderStatusSchema,
                ),

            paymentStatus:
                optionalStatusFilter(
                    orderPaymentStatusSchema,
                ),

            fulfilmentStatus:
                orderFulfilmentFilterSchema,

            sort:
                orderSortSchema.default(
                    'newest',
                ),

            createdFrom:
                optionalValue(
                    orderDateFilterSchema,
                ),

            createdTo:
                optionalValue(
                    orderDateFilterSchema,
                ),
        })
        .strict()
        .superRefine(
            (value, context) => {
                const offset =
                    (value.page - 1)
                    * value.limit;

                if (
                    !Number.isSafeInteger(offset)

                    || offset >
                    ORDERS_VALIDATION_LIMITS
                        .MAX_OFFSET
                ) {
                    context.addIssue({
                        code:
                            z.ZodIssueCode.custom,

                        path:
                            ['page'],

                        message:
                            'The requested page exceeds supported limits.',
                    });
                }

                const from =
                    dateFilterBoundary(
                        value.createdFrom,
                    );

                const to =
                    dateFilterBoundary(
                        value.createdTo,

                        {
                            endOfDay: true,
                        },
                    );

                if (
                    from !== null

                    && to !== null

                    && from > to
                ) {
                    context.addIssue({
                        code:
                            z.ZodIssueCode.custom,

                        path:
                            ['createdTo'],

                        message:
                            'The order date range is invalid.',
                    });
                }
            },
        );

/* =========================================================
   EMPTY QUERY AND BODY SCHEMAS

   Prevent unexpected filters and unsupported
   request properties.
========================================================= */

export const emptyOrderQuerySchema =
    z.object({}).strict();

export const emptyOrderBodySchema =
    z.object({}).strict();

export const emptyOrderParamsSchema =
    z.object({}).strict();

/* =========================================================
   ORDER CANCELLATION BODY

   The frontend submits a cancellation reason.

   The existing database does not persist a
   cancellation reason or cancellation timestamp.

   The reason is validated for future workflow use.
========================================================= */

export const cancelOrderBodySchema =
    z
        .object({
            reason:
                optionalText(
                    ORDERS_VALIDATION_LIMITS
                        .MAX_CANCELLATION_REASON_LENGTH,

                    'Cancellation reason',
                ),
        })
        .strict();

/* =========================================================
   INTERNAL MONEY SCHEMA

   This schema is for trusted internal service data.

   It must never be used to accept authoritative
   order totals directly from the HTTP request.
========================================================= */

export const internalOrderMoneySchema =
    z
        .union([
            z.string(),

            z.number().finite(),
        ])
        .superRefine(
            (value, context) => {
                try {
                    orderMoneyToMinorUnits(value);
                } catch {
                    context.addIssue({
                        code:
                            z.ZodIssueCode.custom,

                        message:
                            'A valid non-negative monetary amount is required.',
                    });
                }
            },
        )
        .transform(
            (value) =>
                orderMinorUnitsToMoney(
                    orderMoneyToMinorUnits(value),
                ),
        );

/* =========================================================
   INTERNAL CURRENCY SCHEMA
========================================================= */

export const internalOrderCurrencySchema =
    z
        .string()
        .regex(
            /^[A-Z]{3}$/,

            'A valid currency code is required.',
        );

/* =========================================================
   INTERNAL CUSTOMER ORDER SELECTION

   Only trusted services may supply customerId.
========================================================= */

export const internalCustomerOrderSelectionSchema =
    z
        .object({
            customerId:
                orderIdentifierSchema,

            orderId:
                optionalValue(
                    orderIdentifierSchema,
                ),

            orderNumber:
                optionalValue(
                    orderNumberSchema,
                ),
        })
        .strict()
        .superRefine(
            (value, context) => {
                const hasId =
                    value.orderId !== undefined;

                const hasNumber =
                    value.orderNumber !== undefined;

                if (hasId === hasNumber) {
                    context.addIssue({
                        code:
                            z.ZodIssueCode.custom,

                        path:
                            ['orderId'],

                        message:
                            'Exactly one order identifier is required.',
                    });
                }
            },
        );

/* =========================================================
   INTERNAL CUSTOMER CART SELECTION
========================================================= */

export const internalCustomerOrderCartSchema =
    z
        .object({
            customerId:
                orderIdentifierSchema,

            cartId:
                orderIdentifierSchema,
        })
        .strict();

/* =========================================================
   INTERNAL ORDER CREATION PREPARATION

   Matches:

   prepareLockedOrderCreation(transaction, input)

   expectedTotal and expectedCurrency must originate
   from a cryptographically verified Checkout quote.
========================================================= */

export const internalOrderCreationPreparationSchema =
    z
        .object({
            customerId:
                orderIdentifierSchema,

            cartId:
                orderIdentifierSchema,

            expectedTotal:
                internalOrderMoneySchema,

            expectedCurrency:
                internalOrderCurrencySchema,
        })
        .strict();

/* =========================================================
   INTERNAL ORDER STATUS TRANSITION

   No public customer endpoint may accept this schema.

   This validates transition inputs only.
========================================================= */

export const internalOrderStatusTransitionSchema =
    z
        .object({
            customerId:
                orderIdentifierSchema,

            orderId:
                optionalValue(
                    orderIdentifierSchema,
                ),

            orderNumber:
                optionalValue(
                    orderNumberSchema,
                ),

            expectedStatus:
                orderStatusSchema,

            nextStatus:
                orderStatusSchema,
        })
        .strict()
        .superRefine(
            (value, context) => {
                const hasId =
                    value.orderId !== undefined;

                const hasNumber =
                    value.orderNumber !== undefined;

                if (hasId === hasNumber) {
                    context.addIssue({
                        code:
                            z.ZodIssueCode.custom,

                        path:
                            ['orderId'],

                        message:
                            'Exactly one order identifier is required.',
                    });
                }

                try {
                    assertOrderStatusTransition(
                        value.expectedStatus,

                        value.nextStatus,
                    );
                } catch {
                    context.addIssue({
                        code:
                            z.ZodIssueCode.custom,

                        path:
                            ['nextStatus'],

                        message:
                            'The requested order status transition is not allowed.',
                    });
                }
            },
        );

/* =========================================================
   INTERNAL PAYMENT STATUS TRANSITION

   Payment settlement must still be verified by
   the Payments service.
========================================================= */

export const internalOrderPaymentTransitionSchema =
    z
        .object({
            customerId:
                orderIdentifierSchema,

            orderId:
                optionalValue(
                    orderIdentifierSchema,
                ),

            orderNumber:
                optionalValue(
                    orderNumberSchema,
                ),

            expectedPaymentStatus:
                orderPaymentStatusSchema,

            nextPaymentStatus:
                orderPaymentStatusSchema,
        })
        .strict()
        .superRefine(
            (value, context) => {
                const hasId =
                    value.orderId !== undefined;

                const hasNumber =
                    value.orderNumber !== undefined;

                if (hasId === hasNumber) {
                    context.addIssue({
                        code:
                            z.ZodIssueCode.custom,

                        path:
                            ['orderId'],

                        message:
                            'Exactly one order identifier is required.',
                    });
                }

                try {
                    assertOrderPaymentStatusTransition(
                        value.expectedPaymentStatus,

                        value.nextPaymentStatus,
                    );
                } catch {
                    context.addIssue({
                        code:
                            z.ZodIssueCode.custom,

                        path:
                            ['nextPaymentStatus'],

                        message:
                            'The requested payment status transition is not allowed.',
                    });
                }
            },
        );

/* =========================================================
   INTERNAL PAYMENT REFERENCE LOOKUP

   Matches:

   findCustomerOrderPaymentByReference(input)
========================================================= */

export const internalOrderPaymentReferenceLookupSchema =
    z
        .object({
            customerId:
                orderIdentifierSchema,

            orderId:
                orderIdentifierSchema,

            paymentReference:
                orderPaymentReferenceSchema,
        })
        .strict();

/* =========================================================
   INTERNAL TRACKING NUMBER SCHEMA
========================================================= */

export const internalOrderTrackingNumberSchema =
    optionalText(
        ORDERS_VALIDATION_LIMITS
            .MAX_TRACKING_NUMBER_LENGTH,

        'Tracking number',
    );

/* =========================================================
   INTERNAL TRACKING URL SCHEMA

   Only HTTP and HTTPS URLs are supported.

   Embedded usernames and passwords are rejected.
========================================================= */

export const internalOrderTrackingUrlSchema =
    optionalValue(
        z
            .string()
            .trim()
            .max(
                ORDERS_VALIDATION_LIMITS
                    .MAX_TRACKING_URL_LENGTH,
            )
            .superRefine(
                (value, context) => {
                    try {
                        const url =
                            new URL(value);

                        if (
                            ![
                                'http:',
                                'https:',
                            ].includes(url.protocol)

                            || url.username

                            || url.password
                        ) {
                            throw new Error(
                                'Unsupported URL.',
                            );
                        }

                        if (
                            url.toString().length

                            > ORDERS_VALIDATION_LIMITS
                                .MAX_TRACKING_URL_LENGTH
                        ) {
                            throw new Error(
                                'Tracking URL too long.',
                            );
                        }
                    } catch {
                        context.addIssue({
                            code:
                                z.ZodIssueCode.custom,

                            message:
                                'A valid HTTP or HTTPS tracking URL is required.',
                        });
                    }
                },
            )
            .transform(
                (value) =>
                    new URL(value).toString(),
            ),
    );

/* =========================================================
   INTERNAL TRACKING DATA SCHEMA

   This schema does not authorize a tracking update.

   No public tracking mutation route is supported.
========================================================= */

export const internalOrderTrackingDataSchema =
    z
        .object({
            customerId:
                orderIdentifierSchema,

            orderId:
                orderIdentifierSchema,

            trackingNumber:
                internalOrderTrackingNumberSchema,

            trackingUrl:
                internalOrderTrackingUrlSchema,
        })
        .strict()
        .superRefine(
            (value, context) => {
                if (
                    value.trackingNumber === undefined

                    && value.trackingUrl === undefined
                ) {
                    context.addIssue({
                        code:
                            z.ZodIssueCode.custom,

                        path:
                            ['trackingNumber'],

                        message:
                            'Tracking information is required.',
                    });
                }
            },
        );

/* =========================================================
   REQUEST ENVELOPE SCHEMAS
========================================================= */

export const createOrderRequestSchema =
    z
        .object({
            params:
                emptyOrderParamsSchema,

            query:
                emptyOrderQuerySchema,

            body:
                createOrderBodySchema,

            headers:
                orderMutationHeadersSchema,
        })
        .strict();

export const getCustomerOrdersRequestSchema =
    z
        .object({
            params:
                emptyOrderParamsSchema,

            query:
                getCustomerOrdersQuerySchema,

            body:
                emptyOrderBodySchema,
        })
        .strict();

export const getCustomerOrderRequestSchema =
    z
        .object({
            params:
                customerOrderParamsSchema,

            query:
                emptyOrderQuerySchema,

            body:
                emptyOrderBodySchema,
        })
        .strict();

export const getCustomerOrderTrackingRequestSchema =
    getCustomerOrderRequestSchema;

export const getOrderCancellationEligibilityRequestSchema =
    getCustomerOrderRequestSchema;

export const cancelOrderRequestSchema =
    z
        .object({
            params:
                customerOrderParamsSchema,

            query:
                emptyOrderQuerySchema,

            body:
                cancelOrderBodySchema,

            headers:
                orderMutationHeadersSchema,
        })
        .strict();

/* =========================================================
   ZOD ISSUE FORMATTING

   Do not include raw submitted values.

   Quote tokens, idempotency keys and personal
   contact information must not be copied into
   validation error details.
========================================================= */

function formatOrderValidationIssues(error) {
    const issues =
        Array.isArray(error?.issues)

            ? error.issues

            : [];

    return issues.map(
        (issue) => ({
            field:
                Array.isArray(issue.path)

                    && issue.path.length > 0

                    ? issue.path.join('.')

                    : 'request',

            code:
                issue.code
                ?? 'invalid_value',

            message:
                issue.code === 'unrecognized_keys'

                    ? 'Unsupported request fields were supplied.'

                    : issue.message
                    ?? 'The supplied value is invalid.',
        }),
    );
}

/* =========================================================
   GENERIC SCHEMA PARSER
========================================================= */

export function parseOrdersSchema(
    schema,

    value,

    {
        message =
        'The order request contains invalid information.',

        code =
        'ORDER_VALIDATION_FAILED',

        statusCode =
        422,
    } = {},
) {
    const result =
        schema.safeParse(value);

    if (!result.success) {
        throw new OrdersValidationError(
            message,

            code,

            formatOrderValidationIssues(
                result.error,
            ),

            statusCode,
        );
    }

    return result.data;
}

/* =========================================================
   IDEMPOTENCY HEADER EXTRACTION

   Header names are case-insensitive.

   Duplicate header values are rejected.
========================================================= */

export function extractOrderIdempotencyKey(req) {
    if (
        !req

        || typeof req !== 'object'
    ) {
        throw new OrdersValidationError(
            'An order request is required.',

            'INVALID_ORDER_REQUEST',

            null,

            400,
        );
    }

    if (
        Array.isArray(req.rawHeaders)
    ) {
        let headerCount = 0;

        for (
            let index = 0;

            index < req.rawHeaders.length;

            index += 2
        ) {
            const name =
                String(
                    req.rawHeaders[index],
                ).toLowerCase();

            if (
                name === 'idempotency-key'
            ) {
                headerCount += 1;
            }
        }

        if (headerCount > 1) {
            throw new OrdersValidationError(
                'Only one idempotency key may be supplied.',

                'DUPLICATE_IDEMPOTENCY_KEY',

                null,

                400,
            );
        }
    }

    const value =
        typeof req.get === 'function'

            ? req.get('Idempotency-Key')

            : req.headers?.['idempotency-key'];

    if (
        value === undefined

        || value === null

        || value === ''
    ) {
        throw new OrdersValidationError(
            'An idempotency key is required.',

            'IDEMPOTENCY_KEY_REQUIRED',

            null,

            400,
        );
    }

    return parseOrdersSchema(
        orderIdempotencyKeySchema,

        value,

        {
            message:
                'The supplied idempotency key is invalid.',

            code:
                'INVALID_IDEMPOTENCY_KEY',

            statusCode:
                400,
        },
    );
}

/* =========================================================
   REQUEST PARSING

   Express request properties are not mutated.

   In particular, req.query may be read-only under
   Express 5.
========================================================= */

export function parseOrdersRequest(
    schema,

    req,

    {
        mutation = false,

        message =
        'The order request contains invalid information.',

        code =
        'ORDER_VALIDATION_FAILED',
    } = {},
) {
    const input = {
        params:
            req?.params ?? {},

        query:
            req?.query ?? {},

        body:
            req?.body === undefined

                ? {}

                : req.body,
    };

    if (mutation) {
        input.headers = {
            idempotencyKey:
                extractOrderIdempotencyKey(req),
        };
    }

    return parseOrdersSchema(
        schema,

        input,

        {
            message,

            code,
        },
    );
}

/* =========================================================
   AUTHENTICATED CUSTOMER CONTEXT

   Identity is derived exclusively from the
   authenticated server-side request.

   Never read identity from:
   - req.body.customerId
   - req.query.customerId
   - req.params.customerId
   - req.body.customer.id
========================================================= */

export function requireOrdersCustomerContext(req) {
    if (
        !isCustomerAuthenticated(req)
    ) {
        throw new OrdersValidationError(
            'Please sign in to continue.',

            'CUSTOMER_AUTH_REQUIRED',

            null,

            401,
        );
    }

    const customerId =
        requireOrderCustomerId(
            req.customerId,
        );

    return Object.freeze({
        authenticated:
            true,

        customerId,

        isGuest:
            false,
    });
}

/* =========================================================
   GUEST CHECKOUT GUARD
========================================================= */

export function assertOrderGuestCheckoutSupported(
    value,
) {
    if (
        value?.guestCheckout !== true
    ) {
        return;
    }

    if (
        checkoutConfig.guestCheckoutEnabled
        !== true
    ) {
        throw new OrdersValidationError(
            'Please sign in before placing an order.',

            'GUEST_CHECKOUT_DISABLED',

            null,

            401,
        );
    }

    /*
     * Even when the configuration enables guest
     * checkout, the repository currently has no
     * verified guest order ownership lifecycle.
     */

    assertGuestOrderAccessSupported();
}

/* =========================================================
   SAVED ADDRESS OWNERSHIP GUARD

   A supplied saved-address ID must not be silently
   ignored or treated as verified.
========================================================= */

export function assertOrderAddressReferenceSupported(
    address,
) {
    if (
        address?.id === undefined

        || address?.id === null
    ) {
        return;
    }

    throw new OrdersValidationError(
        'Saved-address ownership verification is not currently supported.',

        'ORDER_SAVED_ADDRESS_UNSUPPORTED',

        {
            field:
                'address.id',
        },

        503,
    );
}

/* =========================================================
   BILLING ADDRESS INTEGRATION GUARD
========================================================= */

export function assertOrderBillingAddressSupported(
    address,
) {
    if (
        address === undefined

        || address === null
    ) {
        return;
    }

    throw new OrdersValidationError(
        'Separate billing address persistence is not currently supported.',

        'ORDER_BILLING_ADDRESS_UNSUPPORTED',

        {
            field:
                'billingAddress',
        },

        503,
    );
}

/* =========================================================
   PICKUP POINT INTEGRATION GUARD
========================================================= */

export function assertOrderPickupPointSupported(
    pickupPointId,
) {
    if (
        pickupPointId === undefined

        || pickupPointId === null
    ) {
        return;
    }

    throw new OrdersValidationError(
        'Independently selectable pickup points are not currently supported.',

        'ORDER_PICKUP_POINT_UNSUPPORTED',

        {
            field:
                'pickupPointId',
        },

        503,
    );
}

/* =========================================================
   CREATE ORDER INTEGRATION INPUT GUARDS

   These guards reject unsupported selections.

   They do not establish final creation readiness.
========================================================= */

export function assertOrderCreationInputSupported(
    input,
) {
    assertOrderGuestCheckoutSupported(
        input,
    );

    assertOrderAddressReferenceSupported(
        input.deliveryAddress,
    );

    assertOrderAddressReferenceSupported(
        input.billingAddress,
    );

    assertOrderBillingAddressSupported(
        input.billingAddress,
    );

    assertOrderPickupPointSupported(
        input.pickupPointId,
    );

    return input;
}

/* =========================================================
   DELIVERY METHOD REQUIREMENTS

   deliveryMethod must originate from a trusted
   repository lookup.

   Never use a client-provided isPickup property.
========================================================= */

export function assertOrderDeliveryRequirements(
    input,

    deliveryMethod,
) {
    if (
        !isObject(deliveryMethod)

        || typeof deliveryMethod.isPickup
        !== 'boolean'
    ) {
        throw new OrdersValidationError(
            'A verified delivery method is required.',

            'ORDER_DELIVERY_METHOD_REQUIRED',

            null,

            500,
        );
    }

    if (
        normalizeOrderIdentifier(
            deliveryMethod.id,

            'deliveryMethodId',
        )

        !== normalizeOrderIdentifier(
            input.deliveryMethodId,

            'deliveryMethodId',
        )
    ) {
        throw new OrdersValidationError(
            'The selected delivery method has changed.',

            'ORDER_DELIVERY_METHOD_MISMATCH',

            null,

            409,
        );
    }

    if (
        deliveryMethod.isActive !== true
    ) {
        throw new OrdersValidationError(
            'The selected delivery method is unavailable.',

            'ORDER_DELIVERY_METHOD_UNAVAILABLE',

            null,

            409,
        );
    }

    if (
        shippingConfig.enabled !== true
    ) {
        throw new OrdersValidationError(
            'Delivery services are currently unavailable.',

            'SHIPPING_DISABLED',

            null,

            503,
        );
    }

    if (deliveryMethod.isPickup) {
        if (
            shippingConfig.pickupEnabled !== true

            || typeof shippingConfig.pickupLocation
            !== 'string'

            || !shippingConfig.pickupLocation.trim()
        ) {
            throw new OrdersValidationError(
                'Customer pickup is currently unavailable.',

                'ORDER_PICKUP_UNAVAILABLE',

                null,

                503,
            );
        }

        if (
            input.deliveryAddress !== undefined

            && input.deliveryAddress !== null
        ) {
            throw new OrdersValidationError(
                'A delivery address cannot be used with customer pickup.',

                'ORDER_PICKUP_ADDRESS_CONFLICT',

                null,

                422,
            );
        }

        return {
            isPickup:
                true,

            requiresDeliveryAddress:
                false,

            pickupLocation:
                shippingConfig.pickupLocation,

            destinationVerified:
                false,

            finalDeliveryVerified:
                false,
        };
    }

    if (
        input.deliveryAddress === undefined

        || input.deliveryAddress === null
    ) {
        throw new OrdersValidationError(
            'A delivery address is required.',

            'ORDER_DELIVERY_ADDRESS_REQUIRED',

            {
                field:
                    'deliveryAddress',
            },

            422,
        );
    }

    const address =
        validateOrderAddress(
            input.deliveryAddress,
        );

    assertOrderAddressReferenceSupported(
        address,
    );

    return {
        isPickup:
            false,

        requiresDeliveryAddress:
            true,

        pickupLocation:
            null,

        destinationVerified:
            false,

        finalDeliveryVerified:
            false,
    };
}

/* =========================================================
   INDIVIDUAL FIELD VALIDATORS
========================================================= */

export function validateOrderIdentifier(value) {
    return parseOrdersSchema(
        orderIdentifierSchema,

        value,

        {
            code:
                'INVALID_ORDER_IDENTIFIER',
        },
    );
}

export function validateOrderNumber(value) {
    return parseOrdersSchema(
        orderNumberSchema,

        value,

        {
            code:
                'INVALID_ORDER_NUMBER',
        },
    );
}

export function validateOrderSelection(value) {
    return parseOrdersSchema(
        orderSelectionSchema,

        value,

        {
            code:
                'INVALID_ORDER_SELECTION',
        },
    );
}

export function validateOrderQuoteId(value) {
    return parseOrdersSchema(
        orderQuoteIdSchema,

        value,

        {
            code:
                'INVALID_CHECKOUT_QUOTE',
        },
    );
}

export function validateOrderIdempotencyKey(value) {
    return parseOrdersSchema(
        orderIdempotencyKeySchema,

        value,

        {
            code:
                'INVALID_IDEMPOTENCY_KEY',

            statusCode:
                400,
        },
    );
}

export function validateOrderCustomerContact(value) {
    return parseOrdersSchema(
        orderCustomerContactSchema,

        value,

        {
            message:
                'Please review your customer information.',

            code:
                'INVALID_ORDER_CUSTOMER',
        },
    );
}

export function validateOrderAddress(value) {
    return parseOrdersSchema(
        orderAddressSchema,

        value,

        {
            message:
                'Please review your delivery address.',

            code:
                'INVALID_ORDER_ADDRESS',
        },
    );
}

export function validateOrderPaymentMethod(value) {
    return parseOrdersSchema(
        orderPaymentMethodSchema,

        value,

        {
            code:
                'INVALID_PAYMENT_METHOD',
        },
    );
}

export function validateOrderStatus(value) {
    return parseOrdersSchema(
        orderStatusSchema,

        value,

        {
            code:
                'INVALID_ORDER_STATUS',
        },
    );
}

export function validateOrderPaymentStatus(value) {
    return parseOrdersSchema(
        orderPaymentStatusSchema,

        value,

        {
            code:
                'INVALID_ORDER_PAYMENT_STATUS',
        },
    );
}

export function validateOrderDateFilter(value) {
    return parseOrdersSchema(
        orderDateFilterSchema,

        value,

        {
            code:
                'INVALID_ORDER_DATE_FILTER',
        },
    );
}

export function validateOrderPagination(value = {}) {
    return parseOrdersSchema(
        orderPaginationSchema,

        value,

        {
            code:
                'INVALID_ORDER_PAGINATION',
        },
    );
}

/* =========================================================
   ENDPOINT BODY AND QUERY VALIDATORS
========================================================= */

export function validateCreateOrderBody(value) {
    const body =
        parseOrdersSchema(
            createOrderBodySchema,

            value,

            {
                message:
                    'Please review your order information.',

                code:
                    'INVALID_ORDER_CREATION_REQUEST',
            },
        );

    return assertOrderCreationInputSupported(
        body,
    );
}

export function validateGetCustomerOrdersQuery(
    value = {},
) {
    return parseOrdersSchema(
        getCustomerOrdersQuerySchema,

        value,

        {
            code:
                'INVALID_ORDER_HISTORY_QUERY',
        },
    );
}

export function validateCustomerOrderParams(value) {
    return parseOrdersSchema(
        customerOrderParamsSchema,

        value,

        {
            code:
                'INVALID_ORDER_IDENTIFIER',
        },
    );
}

export function validateCancelOrderBody(
    value = {},
) {
    return parseOrdersSchema(
        cancelOrderBodySchema,

        value,

        {
            code:
                'INVALID_ORDER_CANCELLATION_REQUEST',
        },
    );
}

/* =========================================================
   COMPLETE CREATE ORDER REQUEST VALIDATION
========================================================= */

export function validateCreateOrderRequest(req) {
    assertOrderCreationEnabled();

    const request =
        parseOrdersRequest(
            createOrderRequestSchema,

            req,

            {
                mutation:
                    true,

                message:
                    'Please review your order information.',

                code:
                    'INVALID_ORDER_CREATION_REQUEST',
            },
        );

    assertOrderCreationInputSupported(
        request.body,
    );

    const customerContext =
        requireOrdersCustomerContext(req);

    return {
        ...request,

        customerContext,
    };
}

/* =========================================================
   CUSTOMER ORDER HISTORY REQUEST VALIDATION
========================================================= */

export function validateGetCustomerOrdersRequest(req) {
    assertOrderHistoryEnabled();

    const customerContext =
        requireOrdersCustomerContext(req);

    const request =
        parseOrdersRequest(
            getCustomerOrdersRequestSchema,

            req,

            {
                code:
                    'INVALID_ORDER_HISTORY_REQUEST',
            },
        );

    return {
        ...request,

        customerContext,
    };
}

/* =========================================================
   CUSTOMER ORDER DETAILS REQUEST VALIDATION
========================================================= */

export function validateGetCustomerOrderRequest(req) {
    assertOrderHistoryEnabled();

    const customerContext =
        requireOrdersCustomerContext(req);

    const request =
        parseOrdersRequest(
            getCustomerOrderRequestSchema,

            req,

            {
                code:
                    'INVALID_ORDER_DETAILS_REQUEST',
            },
        );

    return {
        ...request,

        customerContext,
    };
}

/* =========================================================
   CUSTOMER ORDER TRACKING REQUEST VALIDATION
========================================================= */

export function validateGetCustomerOrderTrackingRequest(
    req,
) {
    assertOrderTrackingEnabled();

    const customerContext =
        requireOrdersCustomerContext(req);

    const request =
        parseOrdersRequest(
            getCustomerOrderTrackingRequestSchema,

            req,

            {
                code:
                    'INVALID_ORDER_TRACKING_REQUEST',
            },
        );

    return {
        ...request,

        customerContext,
    };
}

/* =========================================================
   CANCELLATION ELIGIBILITY REQUEST VALIDATION

   Internal support for future use.

   This does not introduce a new public endpoint.
========================================================= */

export function validateGetOrderCancellationEligibilityRequest(
    req,
) {
    assertOrderCancellationEnabled();

    const customerContext =
        requireOrdersCustomerContext(req);

    const request =
        parseOrdersRequest(
            getOrderCancellationEligibilityRequestSchema,

            req,

            {
                code:
                    'INVALID_ORDER_CANCELLATION_REQUEST',
            },
        );

    return {
        ...request,

        customerContext,
    };
}

/* =========================================================
   CUSTOMER ORDER CANCELLATION REQUEST VALIDATION
========================================================= */

export function validateCancelOrderRequest(req) {
    assertOrderCancellationEnabled();

    const customerContext =
        requireOrdersCustomerContext(req);

    const request =
        parseOrdersRequest(
            cancelOrderRequestSchema,

            req,

            {
                mutation:
                    true,

                code:
                    'INVALID_ORDER_CANCELLATION_REQUEST',
            },
        );

    return {
        ...request,

        customerContext,
    };
}

/* =========================================================
   INTERNAL VALIDATORS
========================================================= */

export function validateInternalCustomerOrderSelection(
    value,
) {
    return parseOrdersSchema(
        internalCustomerOrderSelectionSchema,

        value,

        {
            code:
                'INVALID_INTERNAL_ORDER_SELECTION',
        },
    );
}

export function validateInternalCustomerOrderCart(
    value,
) {
    return parseOrdersSchema(
        internalCustomerOrderCartSchema,

        value,

        {
            code:
                'INVALID_INTERNAL_ORDER_CART',
        },
    );
}

export function validateInternalOrderCreationPreparation(
    value,
) {
    return parseOrdersSchema(
        internalOrderCreationPreparationSchema,

        value,

        {
            code:
                'INVALID_ORDER_CREATION_PREPARATION',
        },
    );
}

export function validateInternalOrderStatusTransition(
    value,
) {
    return parseOrdersSchema(
        internalOrderStatusTransitionSchema,

        value,

        {
            code:
                'INVALID_ORDER_STATUS_TRANSITION',
        },
    );
}

export function validateInternalOrderPaymentTransition(
    value,
) {
    return parseOrdersSchema(
        internalOrderPaymentTransitionSchema,

        value,

        {
            code:
                'INVALID_ORDER_PAYMENT_TRANSITION',
        },
    );
}

export function validateInternalOrderPaymentReferenceLookup(
    value,
) {
    return parseOrdersSchema(
        internalOrderPaymentReferenceLookupSchema,

        value,

        {
            code:
                'INVALID_ORDER_PAYMENT_REFERENCE',
        },
    );
}

export function validateInternalOrderTrackingData(
    value,
) {
    return parseOrdersSchema(
        internalOrderTrackingDataSchema,

        value,

        {
            code:
                'INVALID_ORDER_TRACKING_DATA',
        },
    );
}

/* =========================================================
   CUSTOMER ORDER REPOSITORY INPUT

   Matches:
   - findCustomerOrder()
   - requireCustomerOrder()
   - getCustomerOrderDetails()
   - getCustomerOrderTracking()
   - getCustomerOrderCancellationEligibility()
   - cancelCustomerOrder()

   selection must already be normalized.

   Do not reparse normalized selection as raw
   Express route parameters.
========================================================= */

export function toCustomerOrderRepositoryInput(
    req,

    selection,
) {
    const context =
        requireOrdersCustomerContext(req);

    const normalizedSelection =
        validateOrderSelection(
            selection,
        );

    return validateInternalCustomerOrderSelection({
        customerId:
            context.customerId,

        ...normalizedSelection,
    });
}

/* =========================================================
   CUSTOMER ORDER HISTORY REPOSITORY INPUT

   Matches:

   listCustomerOrders(input)

   Repository filters are validated again for
   compatibility, but the original date-only values
   are preserved.
========================================================= */

export function toCustomerOrdersRepositoryInput(
    req,

    query = {},
) {
    const context =
        requireOrdersCustomerContext(req);

    const validatedQuery =
        validateGetCustomerOrdersQuery(
            query,
        );

    const input = {
        customerId:
            context.customerId,

        ...validatedQuery,
    };

    normalizeCustomerOrderFilters(input);

    return input;
}

/* =========================================================
   CUSTOMER ORDER CART REPOSITORY INPUT

   Matches:
   - findCustomerOrderByCart()
   - lockCustomerOrderByCart()
   - lockCustomerOrderCart()
========================================================= */

export function toCustomerOrderCartRepositoryInput(
    req,

    cartId,
) {
    const context =
        requireOrdersCustomerContext(req);

    return validateInternalCustomerOrderCart({
        customerId:
            context.customerId,

        cartId,
    });
}

/* =========================================================
   CUSTOMER CONTACT ADAPTER

   Converts frontend firstName and lastName into
   the Checkout contact snapshot shape.

   Account identity is deliberately excluded.
========================================================= */

export function toOrderContactSnapshot(value) {
    const customer =
        validateOrderCustomerContact(value);

    const name =
        `${customer.firstName} ${customer.lastName}`;

    if (
        name.length

        > ORDERS_REPOSITORY_LIMITS
            .MAX_CUSTOMER_NAME_LENGTH
    ) {
        throw new OrdersValidationError(
            'The customer name exceeds supported limits.',

            'INVALID_ORDER_CUSTOMER',

            null,

            422,
        );
    }

    return {
        name,

        email:
            customer.email,

        phone:
            customer.phone ?? null,
    };
}

/* =========================================================
   DELIVERY ADDRESS SNAPSHOT ADAPTER

   Maps the frontend address into fields supported
   by the existing orders table.

   Recipient information and landmark information
   are preserved in delivery notes.

   This is a persistence-shaped snapshot, not a
   verified delivery authorization.
========================================================= */

export function toOrderDeliveryAddressSnapshot(value) {
    const address =
        validateOrderAddress(value);

    assertOrderAddressReferenceSupported(
        address,
    );

    const combinedAddress =
        [
            address.addressLine1,

            address.addressLine2,

            address.area,

            address.postalCode,
        ]
            .filter(Boolean)
            .join(', ');

    const notes = [];

    if (
        address.firstName

        && address.lastName
    ) {
        notes.push(
            `Recipient: ${address.firstName} ${address.lastName}`,
        );
    }

    if (address.phone) {
        notes.push(
            `Recipient phone: ${address.phone}`,
        );
    }

    if (address.landmark) {
        notes.push(
            `Landmark: ${address.landmark}`,
        );
    }

    const combinedNotes =
        notes.join('\n');

    if (
        combinedNotes.length

        > ORDERS_VALIDATION_LIMITS
            .MAX_ADDRESS_NOTES_LENGTH
    ) {
        throw new OrdersValidationError(
            'The delivery notes exceed supported limits.',

            'INVALID_ORDER_ADDRESS',

            null,

            422,
        );
    }

    return {
        address:
            combinedAddress,

        city:
            address.city,

        county:
            address.county,

        country:
            address.country,

        notes:
            combinedNotes || null,
    };
}

/* =========================================================
   PICKUP ADDRESS SNAPSHOT ADAPTER

   Pickup location comes from trusted configuration,
   never from the customer request.
========================================================= */

export function toOrderPickupAddressSnapshot() {
    if (
        shippingConfig.enabled !== true

        || shippingConfig.pickupEnabled !== true

        || typeof shippingConfig.pickupLocation
        !== 'string'

        || !shippingConfig.pickupLocation.trim()
    ) {
        throw new OrdersValidationError(
            'Customer pickup is currently unavailable.',

            'ORDER_PICKUP_UNAVAILABLE',

            null,

            503,
        );
    }

    const location =
        shippingConfig.pickupLocation.trim();

    if (
        location.length

        > ORDERS_VALIDATION_LIMITS
            .MAX_COMBINED_ADDRESS_LENGTH
    ) {
        throw new OrdersValidationError(
            'The configured pickup location exceeds supported limits.',

            'INVALID_PICKUP_CONFIGURATION',

            null,

            500,
        );
    }

    return {
        address:
            location,

        city:
            null,

        county:
            null,

        country:
            shippingConfig.country,

        notes:
            'Customer pickup',
    };
}

/* =========================================================
   ORDER CREATION SERVICE INPUT

   This is not a repository persistence input.

   The Orders service must still:
   - Resolve the authenticated cart owner.
   - Verify the signed quotation.
   - Verify quotation expiry.
   - Recalculate authoritative pricing.
   - Validate the selected payment method.
   - Verify the selected delivery method.
   - Verify legal document versions.
   - Enforce persistent idempotency.
   - Enforce inventory reservation.
   - Enforce all creation integration guards.
========================================================= */

export function toOrderCreationServiceInput(
    req,

    body,

    idempotencyKey,
) {
    const context =
        requireOrdersCustomerContext(req);

    const input =
        validateCreateOrderBody(body);

    const key =
        validateOrderIdempotencyKey(
            idempotencyKey,
        );

    return {
        customerId:
            context.customerId,

        cartId:
            input.cartId,

        quoteId:
            input.quoteId,

        idempotencyKey:
            key,

        customer:
            input.customer,

        contact:
            toOrderContactSnapshot(
                input.customer,
            ),

        deliveryMethodId:
            input.deliveryMethodId,

        deliveryAddress:
            input.deliveryAddress ?? null,

        paymentMethod:
            input.paymentMethod,

        customerNotes:
            input.notes ?? null,

        guestCheckout:
            false,

        acceptedTerms:
            input.acceptedTerms,

        acceptedPrivacyPolicy:
            input.acceptedPrivacyPolicy,

        termsVersion:
            input.termsVersion ?? null,

        privacyPolicyVersion:
            input.privacyPolicyVersion ?? null,
    };
}

/* =========================================================
   ORDER CANCELLATION SERVICE INPUT

   Reason and idempotency key belong to the service
   workflow.

   The current repository cancellation function
   accepts only the customer-scoped order selection.
========================================================= */

export function toOrderCancellationServiceInput(
    req,

    selection,

    body,

    idempotencyKey,
) {
    const repositoryInput =
        toCustomerOrderRepositoryInput(
            req,

            selection,
        );

    const validatedBody =
        validateCancelOrderBody(body);

    return {
        repositoryInput,

        reason:
            validatedBody.reason ?? null,

        idempotencyKey:
            validateOrderIdempotencyKey(
                idempotencyKey,
            ),
    };
}

/* =========================================================
   INTERNAL LOCKED ORDER PREPARATION ADAPTER

   Only call after trusted quotation verification.

   This helper validates data shape, not the
   authenticity of the quotation.
========================================================= */

export function toLockedOrderPreparationRepositoryInput(
    req,

    {
        cartId,

        expectedTotal,

        expectedCurrency,
    } = {},
) {
    const context =
        requireOrdersCustomerContext(req);

    const input =
        validateInternalOrderCreationPreparation({
            customerId:
                context.customerId,

            cartId,

            expectedTotal,

            expectedCurrency,
        });

    return {
        ...input,

        expectedCurrency:
            normalizeOrderCurrency(
                input.expectedCurrency,
            ),
    };
}

/* =========================================================
   INTERNAL ORDER STATUS TRANSITION ADAPTER

   For trusted service use only.
========================================================= */

export function toOrderStatusTransitionRepositoryInput(
    value,
) {
    const input =
        validateInternalOrderStatusTransition(
            value,
        );

    const selection =
        normalizeOrderSelection({
            orderId:
                input.orderId ?? null,

            orderNumber:
                input.orderNumber ?? null,
        });

    return {
        customerId:
            input.customerId,

        ...selection,

        expectedStatus:
            input.expectedStatus,

        nextStatus:
            input.nextStatus,
    };
}

/* =========================================================
   FEATURE VALIDATION GUARDS
========================================================= */

export function assertOrdersValidationEnabled() {
    return assertOrdersEnabled();
}

export function assertOrderCreationValidationEnabled() {
    return assertOrderCreationEnabled();
}

export function assertOrderHistoryValidationEnabled() {
    return assertOrderHistoryEnabled();
}

export function assertOrderTrackingValidationEnabled() {
    return assertOrderTrackingEnabled();
}

export function assertOrderCancellationValidationEnabled() {
    return assertOrderCancellationEnabled();
}

export function assertOrderCreationValidationReady() {
    return assertOrderCreationIntegrationsReady();
}

/* =========================================================
   FREEZE VALIDATED REQUEST DATA

   Validated data contains ordinary objects, arrays
   and primitive values.

   Deep freezing prevents accidental downstream
   mutation of nested validated request fields.

   This is not an authentication mechanism.
========================================================= */

function freezeValidatedData(value) {
    if (
        value === null

        || typeof value !== 'object'

        || Object.isFrozen(value)
    ) {
        return value;
    }

    for (
        const child of Object.values(value)
    ) {
        freezeValidatedData(child);
    }

    return Object.freeze(value);
}

/* =========================================================
   VALIDATION MIDDLEWARE FACTORY
========================================================= */

export function createOrdersValidationMiddleware({
    operation,

    validator,
}) {
    if (
        !Object.values(
            ORDERS_VALIDATION_OPERATIONS,
        ).includes(operation)

        || typeof validator !== 'function'
    ) {
        throw new OrdersValidationError(
            'The order validation middleware is incorrectly configured.',

            'INVALID_ORDER_VALIDATION_CONFIGURATION',

            null,

            500,
        );
    }

    return async function ordersValidationMiddleware(
        req,

        res,

        next,
    ) {
        try {
            delete req.validatedOrdersRequest;

            const validated =
                await validator(req);

            if (
                !isObject(validated)

                || !isObject(validated.params)

                || !isObject(validated.query)

                || !isObject(validated.body)

                || !isObject(
                    validated.customerContext,
                )
            ) {
                throw new OrdersValidationError(
                    'Order request validation did not produce a valid result.',

                    'INVALID_ORDER_VALIDATION_RESULT',

                    null,

                    500,
                );
            }

            req.validatedOrdersRequest =
                freezeValidatedData({
                    operation,

                    params:
                        validated.params,

                    query:
                        validated.query,

                    body:
                        validated.body,

                    headers:
                        validated.headers ?? {},

                    customerContext:
                        validated.customerContext,
                });

            next();
        } catch (error) {
            next(error);
        }
    };
}

/* =========================================================
   VALIDATED REQUEST ACCESSOR

   No fallback to raw request data is permitted.

   Authentication is rechecked when the validated
   request is consumed.
========================================================= */

export function getValidatedOrdersRequest(
    req,

    expectedOperation,
) {
    const request =
        req?.validatedOrdersRequest;

    if (
        !isObject(request)

        || request.operation
        !== expectedOperation
    ) {
        throw new OrdersValidationError(
            'The order request has not been validated for this operation.',

            'ORDER_REQUEST_NOT_VALIDATED',

            null,

            500,
        );
    }

    const currentContext =
        requireOrdersCustomerContext(req);

    if (
        currentContext.customerId

        !== request.customerContext?.customerId
    ) {
        throw new OrdersValidationError(
            'The authenticated customer context has changed.',

            'ORDER_CUSTOMER_CONTEXT_MISMATCH',

            null,

            401,
        );
    }

    return request;
}

/* =========================================================
   VALIDATED REQUEST FIELD ACCESSORS
========================================================= */

export function getValidatedOrdersParams(
    req,

    operation,
) {
    return getValidatedOrdersRequest(
        req,

        operation,
    ).params;
}

export function getValidatedOrdersQuery(
    req,

    operation,
) {
    return getValidatedOrdersRequest(
        req,

        operation,
    ).query;
}

export function getValidatedOrdersBody(
    req,

    operation,
) {
    return getValidatedOrdersRequest(
        req,

        operation,
    ).body;
}

export function getValidatedOrdersHeaders(
    req,

    operation,
) {
    return getValidatedOrdersRequest(
        req,

        operation,
    ).headers;
}

export function getValidatedOrdersCustomerContext(
    req,

    operation,
) {
    return getValidatedOrdersRequest(
        req,

        operation,
    ).customerContext;
}

export function getValidatedOrderIdempotencyKey(
    req,

    operation,
) {
    const headers =
        getValidatedOrdersHeaders(
            req,

            operation,
        );

    return validateOrderIdempotencyKey(
        headers.idempotencyKey,
    );
}

/* =========================================================
   CREATE ORDER MIDDLEWARE
========================================================= */

export const validateCreateOrder =
    createOrdersValidationMiddleware({
        operation:
            ORDERS_VALIDATION_OPERATIONS
                .CREATE_ORDER,

        validator:
            validateCreateOrderRequest,
    });

/* =========================================================
   CUSTOMER ORDER HISTORY MIDDLEWARE
========================================================= */

export const validateGetCustomerOrders =
    createOrdersValidationMiddleware({
        operation:
            ORDERS_VALIDATION_OPERATIONS
                .ORDER_HISTORY,

        validator:
            validateGetCustomerOrdersRequest,
    });

/* =========================================================
   CUSTOMER ORDER DETAILS MIDDLEWARE
========================================================= */

export const validateGetCustomerOrder =
    createOrdersValidationMiddleware({
        operation:
            ORDERS_VALIDATION_OPERATIONS
                .ORDER_DETAILS,

        validator:
            validateGetCustomerOrderRequest,
    });

/* =========================================================
   CUSTOMER ORDER TRACKING MIDDLEWARE
========================================================= */

export const validateGetCustomerOrderTracking =
    createOrdersValidationMiddleware({
        operation:
            ORDERS_VALIDATION_OPERATIONS
                .ORDER_TRACKING,

        validator:
            validateGetCustomerOrderTrackingRequest,
    });

/* =========================================================
   CUSTOMER ORDER CANCELLATION MIDDLEWARE
========================================================= */

export const validateCancelOrder =
    createOrdersValidationMiddleware({
        operation:
            ORDERS_VALIDATION_OPERATIONS
                .CANCEL_ORDER,

        validator:
            validateCancelOrderRequest,
    });

/* =========================================================
   CANCELLATION ELIGIBILITY MIDDLEWARE

   Available for internal or future route use.

   Do not register an additional public endpoint
   without an established frontend requirement.
========================================================= */

export const validateGetOrderCancellationEligibility =
    createOrdersValidationMiddleware({
        operation:
            ORDERS_VALIDATION_OPERATIONS
                .CANCELLATION_ELIGIBILITY,

        validator:
            validateGetOrderCancellationEligibilityRequest,
    });

/* =========================================================
   VALIDATION CONFIGURATION
========================================================= */

export function getOrdersValidationConfiguration() {
    return {
        enabled:
            ordersConfig.enabled === true,

        creationEnabled:
            ordersConfig.enabled === true

            && ordersConfig.creationEnabled === true

            && checkoutConfig.enabled === true,

        historyEnabled:
            ordersConfig.enabled === true

            && ordersConfig.historyEnabled === true,

        trackingEnabled:
            ordersConfig.enabled === true

            && ordersConfig.trackingEnabled === true,

        cancellationEnabled:
            ordersConfig.enabled === true

            && ordersConfig.cancellationEnabled === true,

        authenticationRequired:
            true,

        guestOrderAccessSupported:
            false,

        checkoutQuoteRequired:
            true,

        checkoutQuoteSignatureVerificationRequired:
            true,

        checkoutQuoteExpiryVerificationRequired:
            true,

        checkoutQuoteOwnershipVerificationRequired:
            true,

        idempotencyKeyRequired:
            true,

        persistentIdempotencySupported:
            false,

        clientAuthoritativePricesAccepted:
            false,

        clientCustomerIdentityAccepted:
            false,

        clientPaymentVerificationAccepted:
            false,

        clientInventoryVerificationAccepted:
            false,

        savedAddressOwnershipSupported:
            false,

        separateBillingAddressSupported:
            false,

        multiplePickupPointsSupported:
            false,

        independentFulfilmentFilteringSupported:
            false,

        cancellationReasonPersistenceSupported:
            false,

        acceptedTermsRequired:
            true,

        acceptedPrivacyPolicyRequired:
            true,

        orderCreationReady:
            false,

        orderCancellationReady:
            false,

        creationBlockers:
            getOrderCreationBlockers(),

        limits:
            ORDERS_VALIDATION_LIMITS,

        operations:
            ORDERS_VALIDATION_OPERATIONS,

        capabilities:
            ORDERS_INTEGRATION_CAPABILITIES,
    };
}

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default Object.freeze({
    OrdersValidationError,

    ORDERS_VALIDATION_OPERATIONS,

    ORDERS_VALIDATION_LIMITS,

    orderIdentifierSchema,

    orderNumberSchema,

    orderSelectionSchema,

    customerOrderParamsSchema,

    orderQuoteIdSchema,

    orderIdempotencyKeySchema,

    orderMutationHeadersSchema,

    orderEmailSchema,

    orderPhoneSchema,

    orderCustomerContactSchema,

    orderCountrySchema,

    orderAddressReferenceSchema,

    orderAddressSchema,

    orderPaymentMethodSchema,

    orderPaymentReferenceSchema,

    orderConsentVersionSchema,

    orderPickupPointIdSchema,

    orderAcceptedTermsSchema,

    orderAcceptedPrivacyPolicySchema,

    createOrderBodySchema,

    orderStatusSchema,

    orderPaymentStatusSchema,

    paymentRecordStatusSchema,

    orderSortSchema,

    orderPaginationSchema,

    orderDateFilterSchema,

    orderFulfilmentFilterSchema,

    getCustomerOrdersQuerySchema,

    emptyOrderQuerySchema,

    emptyOrderBodySchema,

    emptyOrderParamsSchema,

    cancelOrderBodySchema,

    internalOrderMoneySchema,

    internalOrderCurrencySchema,

    internalCustomerOrderSelectionSchema,

    internalCustomerOrderCartSchema,

    internalOrderCreationPreparationSchema,

    internalOrderStatusTransitionSchema,

    internalOrderPaymentTransitionSchema,

    internalOrderPaymentReferenceLookupSchema,

    internalOrderTrackingNumberSchema,

    internalOrderTrackingUrlSchema,

    internalOrderTrackingDataSchema,

    createOrderRequestSchema,

    getCustomerOrdersRequestSchema,

    getCustomerOrderRequestSchema,

    getCustomerOrderTrackingRequestSchema,

    getOrderCancellationEligibilityRequestSchema,

    cancelOrderRequestSchema,

    parseOrdersSchema,

    parseOrdersRequest,

    extractOrderIdempotencyKey,

    requireOrdersCustomerContext,

    assertOrderGuestCheckoutSupported,

    assertOrderAddressReferenceSupported,

    assertOrderBillingAddressSupported,

    assertOrderPickupPointSupported,

    assertOrderCreationInputSupported,

    assertOrderDeliveryRequirements,

    validateOrderIdentifier,

    validateOrderNumber,

    validateOrderSelection,

    validateOrderQuoteId,

    validateOrderIdempotencyKey,

    validateOrderCustomerContact,

    validateOrderAddress,

    validateOrderPaymentMethod,

    validateOrderStatus,

    validateOrderPaymentStatus,

    validateOrderDateFilter,

    validateOrderPagination,

    validateCreateOrderBody,

    validateGetCustomerOrdersQuery,

    validateCustomerOrderParams,

    validateCancelOrderBody,

    validateCreateOrderRequest,

    validateGetCustomerOrdersRequest,

    validateGetCustomerOrderRequest,

    validateGetCustomerOrderTrackingRequest,

    validateGetOrderCancellationEligibilityRequest,

    validateCancelOrderRequest,

    validateInternalCustomerOrderSelection,

    validateInternalCustomerOrderCart,

    validateInternalOrderCreationPreparation,

    validateInternalOrderStatusTransition,

    validateInternalOrderPaymentTransition,

    validateInternalOrderPaymentReferenceLookup,

    validateInternalOrderTrackingData,

    toCustomerOrderRepositoryInput,

    toCustomerOrdersRepositoryInput,

    toCustomerOrderCartRepositoryInput,

    toOrderContactSnapshot,

    toOrderDeliveryAddressSnapshot,

    toOrderPickupAddressSnapshot,

    toOrderCreationServiceInput,

    toOrderCancellationServiceInput,

    toLockedOrderPreparationRepositoryInput,

    toOrderStatusTransitionRepositoryInput,

    assertOrdersValidationEnabled,

    assertOrderCreationValidationEnabled,

    assertOrderHistoryValidationEnabled,

    assertOrderTrackingValidationEnabled,

    assertOrderCancellationValidationEnabled,

    assertOrderCreationValidationReady,

    createOrdersValidationMiddleware,

    getValidatedOrdersRequest,

    getValidatedOrdersParams,

    getValidatedOrdersQuery,

    getValidatedOrdersBody,

    getValidatedOrdersHeaders,

    getValidatedOrdersCustomerContext,

    getValidatedOrderIdempotencyKey,

    validateCreateOrder,

    validateGetCustomerOrders,

    validateGetCustomerOrder,

    validateGetCustomerOrderTracking,

    validateCancelOrder,

    validateGetOrderCancellationEligibility,

    getOrdersValidationConfiguration,
});
