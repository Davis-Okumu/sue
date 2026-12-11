import { z } from 'zod';

import {
    shippingConfig,
    ordersConfig,
} from '../../config/env.js';

import {
    DELIVERY_REPOSITORY_LIMITS,
    DELIVERY_INTEGRATION_CAPABILITIES,
    assertDeliveryEnabled,
    assertDeliveryEstimatesEnabled,
    assertPickupEnabled,
    assertDeliveryOrdersEnabled,
    assertDeliveryCurrencySupported,
    assertDeliveryCountrySupported,
    assertSupportedPickupPoint,
    assertNoUnverifiedAddressReference,
    assertDeliveryMethodAvailable,
    assertDeliveryCoverageVerified,
    assertExpectedDeliveryPrice,
    assertFinalDeliveryReady,
    normalizeDeliveryDestination,
    normalizeDeliveryAddress,
} from './delivery.repository.js';

/* =========================================================
   SUE — DELIVERY VALIDATION

   File:
   src/modules/delivery/delivery.validation.js

   Responsibilities:
   - Delivery request validation
   - Delivery method identifiers
   - Destination normalization
   - Delivery address validation
   - Currency compatibility
   - Pickup selection
   - Delivery estimates
   - Pagination
   - Customer order tracking
   - Internal transactional delivery preparation
   - Feature availability guards
   - Express validation middleware

   Important:
   Successful validation does not establish:
   - Customer authentication
   - Saved address ownership
   - Destination coverage
   - Final delivery pricing
   - Shipment availability
   - Order ownership

   These responsibilities remain with the appropriate
   authentication, service and repository layers.
========================================================= */

/* =========================================================
   VALIDATION LIMITS
========================================================= */

export const DELIVERY_VALIDATION_LIMITS =
    Object.freeze({
        DEFAULT_COUNTRY:
            shippingConfig.country,

        DEFAULT_CURRENCY:
            shippingConfig.currency,

        MAX_UNSIGNED_BIGINT:
            DELIVERY_REPOSITORY_LIMITS
                .MAX_UNSIGNED_BIGINT,

        MAX_MONEY_MINOR_UNITS:
            DELIVERY_REPOSITORY_LIMITS
                .MAX_MONEY_MINOR_UNITS,

        MAX_METHOD_CODE_LENGTH:
            DELIVERY_REPOSITORY_LIMITS
                .MAX_METHOD_CODE_LENGTH,

        MAX_ADDRESS_LENGTH:
            DELIVERY_REPOSITORY_LIMITS
                .MAX_ADDRESS_LENGTH,

        MAX_ADDRESS_LINE_LENGTH:
            250,

        MAX_COUNTY_LENGTH:
            DELIVERY_REPOSITORY_LIMITS
                .MAX_COUNTY_LENGTH,

        MAX_CITY_LENGTH:
            DELIVERY_REPOSITORY_LIMITS
                .MAX_CITY_LENGTH,

        MAX_AREA_LENGTH:
            DELIVERY_REPOSITORY_LIMITS
                .MAX_AREA_LENGTH,

        MAX_POSTAL_CODE_LENGTH:
            DELIVERY_REPOSITORY_LIMITS
                .MAX_POSTAL_CODE_LENGTH,

        MAX_DELIVERY_NOTES_LENGTH:
            DELIVERY_REPOSITORY_LIMITS
                .MAX_DELIVERY_NOTES_LENGTH,

        MAX_LANDMARK_LENGTH:
            250,

        MAX_FIRST_NAME_LENGTH:
            100,

        MAX_LAST_NAME_LENGTH:
            100,

        MAX_PHONE_LENGTH:
            30,

        MIN_PHONE_DIGITS:
            7,

        MAX_PHONE_DIGITS:
            15,

        MAX_PICKUP_POINT_ID_LENGTH:
            100,

        MAX_ORDER_NUMBER_LENGTH:
            DELIVERY_REPOSITORY_LIMITS
                .MAX_ORDER_NUMBER_LENGTH,

        DEFAULT_PAGE_SIZE:
            DELIVERY_REPOSITORY_LIMITS
                .DEFAULT_PAGE_SIZE,

        MAX_PAGE_SIZE:
            DELIVERY_REPOSITORY_LIMITS
                .MAX_PAGE_SIZE,

        MAX_OFFSET:
            DELIVERY_REPOSITORY_LIMITS
                .MAX_OFFSET,
    });

/* =========================================================
   VALIDATION ERROR CODES
========================================================= */

export const DELIVERY_VALIDATION_ERROR_CODES =
    Object.freeze({
        VALIDATION_FAILED:
            'DELIVERY_VALIDATION_FAILED',

        INVALID_IDENTIFIER:
            'INVALID_DELIVERY_IDENTIFIER',

        INVALID_METHOD_SELECTION:
            'INVALID_DELIVERY_SELECTION',

        INVALID_DESTINATION:
            'INVALID_DELIVERY_DESTINATION',

        INVALID_ADDRESS:
            'INVALID_DELIVERY_ADDRESS',

        INVALID_CURRENCY:
            'INVALID_DELIVERY_CURRENCY',

        INVALID_PRICE:
            'INVALID_DELIVERY_PRICE',

        INVALID_PAGINATION:
            'INVALID_DELIVERY_PAGINATION',

        INVALID_ORDER_SELECTION:
            'INVALID_ORDER_SELECTION',

        INVALID_PICKUP_SELECTION:
            'INVALID_PICKUP_SELECTION',

        AUTH_REQUIRED:
            'CUSTOMER_AUTH_REQUIRED',

        SAVED_ADDRESS_VERIFICATION_REQUIRED:
            'SAVED_ADDRESS_VERIFICATION_REQUIRED',

        GUEST_ORDER_VERIFICATION_REQUIRED:
            'GUEST_ORDER_VERIFICATION_REQUIRED',

        VALIDATION_RESULT_REQUIRED:
            'DELIVERY_VALIDATION_RESULT_REQUIRED',

        INVALID_VALIDATION_OPERATION:
            'INVALID_DELIVERY_VALIDATION_OPERATION',

        INVALID_INTERNAL_CONTEXT:
            'INVALID_DELIVERY_INTERNAL_CONTEXT',

        INTEGRATION_INCOMPLETE:
            'DELIVERY_INTEGRATION_INCOMPLETE',
    });

/* =========================================================
   VALIDATION OPERATIONS

   Shared operation names for future routes
   and controllers.
========================================================= */

export const DELIVERY_VALIDATION_OPERATIONS =
    Object.freeze({
        CONFIG:
            'config',

        DELIVERY_METHODS:
            'deliveryMethods',

        DELIVERY_METHOD:
            'deliveryMethod',

        DESTINATION_COVERAGE:
            'destinationCoverage',

        DELIVERY_ESTIMATE:
            'deliveryEstimate',

        PICKUP_OPTIONS:
            'pickupOptions',

        ORDER_DELIVERY:
            'orderDelivery',

        ORDER_TRACKING:
            'orderTracking',

        ORDER_DELIVERY_HISTORY:
            'orderDeliveryHistory',
    });

/* =========================================================
   VALIDATION ERROR CLASS
========================================================= */

export class DeliveryValidationError extends Error {
    constructor(
        message =
        'The delivery request contains invalid information.',

        code =
        DELIVERY_VALIDATION_ERROR_CODES
            .VALIDATION_FAILED,

        details = [],

        statusCode = 422,
    ) {
        super(message);

        this.name =
            'DeliveryValidationError';

        this.code =
            code;

        this.details =
            details;

        this.statusCode =
            statusCode;

        this.isOperational =
            statusCode < 500
            || statusCode === 503;

        this.expose =
            statusCode < 500
            || statusCode === 503;

        Error.captureStackTrace?.(
            this,
            DeliveryValidationError,
        );
    }
}

/* =========================================================
   GENERIC VALIDATION HELPERS
========================================================= */

function isObject(value) {
    return (
        value !== null
        && typeof value === 'object'
        && !Array.isArray(value)
    );
}

function emptyToUndefined(value) {
    if (
        value === null
        || value === undefined
    ) {
        return undefined;
    }

    if (
        typeof value === 'string'
        && !value.trim()
    ) {
        return undefined;
    }

    return value;
}

function normalizeIdentifierInput(value) {
    if (
        typeof value === 'number'
        && Number.isSafeInteger(value)
    ) {
        return String(value);
    }

    if (typeof value === 'bigint') {
        return String(value);
    }

    return value;
}

function normalizeBooleanInput(value) {
    if (
        value === true
        || value === 'true'
        || value === '1'
    ) {
        return true;
    }

    if (
        value === false
        || value === 'false'
        || value === '0'
    ) {
        return false;
    }

    return value;
}

function normalizeIntegerInput(value) {
    if (
        typeof value === 'string'
        && /^\d+$/.test(value)
    ) {
        const parsed =
            Number(value);

        return Number.isSafeInteger(parsed)
            ? parsed
            : value;
    }

    return value;
}

/* =========================================================
   TEXT SCHEMA FACTORY
========================================================= */

function createTextSchema(
    maxLength,
    fieldName,
) {
    return z
        .string()
        .trim()
        .min(
            1,
            `${fieldName} is required.`,
        )
        .max(
            maxLength,
            `${fieldName} is too long.`,
        )
        .refine(
            (value) =>
                !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/
                    .test(value),

            {
                message:
                    `${fieldName} contains invalid characters.`,
            },
        );
}

function createOptionalTextSchema(
    maxLength,
    fieldName,
) {
    return z.preprocess(
        emptyToUndefined,

        createTextSchema(
            maxLength,
            fieldName,
        ).optional(),
    );
}

/* =========================================================
   EMPTY OBJECT SCHEMA

   Unknown fields are rejected.
========================================================= */

export const emptyDeliveryObjectSchema =
    z.object({}).strict();

/* =========================================================
   IDENTIFIER SCHEMA

   Database BIGINT identifiers are represented
   as strings to preserve precision.
========================================================= */

export const deliveryIdentifierSchema =
    z.preprocess(
        normalizeIdentifierInput,

        z
            .string()
            .trim()
            .regex(
                /^[1-9]\d{0,19}$/,

                'The identifier must be a positive integer.',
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
                            DELIVERY_VALIDATION_LIMITS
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

export const optionalDeliveryIdentifierSchema =
    z.preprocess(
        emptyToUndefined,

        deliveryIdentifierSchema.optional(),
    );

/* =========================================================
   DELIVERY METHOD CODE
========================================================= */

export const deliveryMethodCodeSchema =
    z
        .string()
        .trim()
        .min(
            1,
            'The delivery method code is required.',
        )
        .max(
            DELIVERY_VALIDATION_LIMITS
                .MAX_METHOD_CODE_LENGTH,
        )
        .regex(
            /^[A-Za-z0-9_-]+$/,

            'The delivery method code is invalid.',
        );

export const optionalDeliveryMethodCodeSchema =
    z.preprocess(
        emptyToUndefined,

        deliveryMethodCodeSchema.optional(),
    );

/* =========================================================
   COUNTRY SCHEMA

   Country compatibility is not proof of coverage.
========================================================= */

export const deliveryCountrySchema =
    z
        .string()
        .trim()
        .toUpperCase()
        .regex(
            /^[A-Z]{2}$/,

            'A valid two-letter country code is required.',
        )
        .refine(
            (value) =>
                value === shippingConfig.country,

            {
                message:
                    'Delivery is unavailable in the selected country.',
            },
        );

export const defaultDeliveryCountrySchema =
    z.preprocess(
        emptyToUndefined,

        deliveryCountrySchema.default(
            shippingConfig.country,
        ),
    );

/* =========================================================
   CURRENCY SCHEMA
========================================================= */

export const deliveryCurrencySchema =
    z
        .string()
        .trim()
        .toUpperCase()
        .regex(
            /^[A-Z]{3}$/,

            'A valid currency code is required.',
        )
        .refine(
            (value) =>
                value === shippingConfig.currency,

            {
                message:
                    'Delivery pricing is unavailable in the selected currency.',
            },
        );

export const defaultDeliveryCurrencySchema =
    z.preprocess(
        emptyToUndefined,

        deliveryCurrencySchema.default(
            shippingConfig.currency,
        ),
    );

/* =========================================================
   BOOLEAN SCHEMAS

   Query parameters may contain string values.

   Do not use z.coerce.boolean(), because the
   string "false" would become true.
========================================================= */

export const deliveryQueryBooleanSchema =
    z.preprocess(
        normalizeBooleanInput,

        z.boolean(),
    );

export const optionalDeliveryQueryBooleanSchema =
    z.preprocess(
        emptyToUndefined,

        deliveryQueryBooleanSchema.optional(),
    );

/* =========================================================
   PHONE NUMBER SCHEMA
========================================================= */

export const deliveryPhoneSchema =
    z
        .string()
        .trim()
        .max(
            DELIVERY_VALIDATION_LIMITS
                .MAX_PHONE_LENGTH,
        )
        .transform(
            (value) =>
                value.replace(
                    /[\s()-]/g,
                    '',
                ),
        )
        .refine(
            (value) =>
                /^\+?\d{7,15}$/
                    .test(value),

            {
                message:
                    'A valid telephone number is required.',
            },
        );

export const optionalDeliveryPhoneSchema =
    z.preprocess(
        emptyToUndefined,

        deliveryPhoneSchema.optional(),
    );

/* =========================================================
   MONETARY AMOUNT SCHEMA

   Compatible with DECIMAL(12,2).

   Output:
   A decimal string containing exactly two
   fractional digits.
========================================================= */

export const deliveryMoneySchema =
    z.preprocess(
        (value) => {
            if (
                typeof value === 'number'
                && Number.isFinite(value)
            ) {
                return String(value);
            }

            return value;
        },

        z
            .string()
            .trim()
            .regex(
                /^\d{1,10}(?:\.\d{1,2})?$/,

                'A valid non-negative monetary amount is required.',
            )
            .transform(
                (value) => {
                    const [
                        whole,
                        fraction = '',
                    ] = value.split('.');

                    return (
                        `${BigInt(whole)}.`

                        + fraction.padEnd(
                            2,
                            '0',
                        )
                    );
                },
            ),
    );

/* =========================================================
   EXPECTED DELIVERY PRICING

   Expected amounts are comparison values only.

   They must never replace the database price.
========================================================= */

export const deliveryExpectedPricingSchema =
    z
        .object({
            expectedAmount:
                deliveryMoneySchema,

            expectedCurrency:
                deliveryCurrencySchema,
        })
        .strict();

/* =========================================================
   PICKUP POINT IDENTIFIER

   Syntax validation is separate from availability.

   The repository currently supports a single
   configured location, not individual pickup IDs.
========================================================= */

export const deliveryPickupPointIdSchema =
    z.preprocess(
        normalizeIdentifierInput,

        z
            .string()
            .trim()
            .min(1)
            .max(
                DELIVERY_VALIDATION_LIMITS
                    .MAX_PICKUP_POINT_ID_LENGTH,
            )
            .regex(
                /^[A-Za-z0-9][A-Za-z0-9._-]*$/,

                'The pickup point identifier is invalid.',
            ),
    );

export const optionalDeliveryPickupPointIdSchema =
    z.preprocess(
        emptyToUndefined,

        deliveryPickupPointIdSchema.optional(),
    );

/* =========================================================
   DESTINATION FIELD DEFINITIONS
========================================================= */

const destinationFieldShape = {
    country:
        defaultDeliveryCountrySchema,

    county:
        createOptionalTextSchema(
            DELIVERY_VALIDATION_LIMITS
                .MAX_COUNTY_LENGTH,

            'County',
        ),

    city:
        createOptionalTextSchema(
            DELIVERY_VALIDATION_LIMITS
                .MAX_CITY_LENGTH,

            'City',
        ),

    area:
        createOptionalTextSchema(
            DELIVERY_VALIDATION_LIMITS
                .MAX_AREA_LENGTH,

            'Area',
        ),

    postalCode:
        createOptionalTextSchema(
            DELIVERY_VALIDATION_LIMITS
                .MAX_POSTAL_CODE_LENGTH,

            'Postal code',
        ),
};

/* =========================================================
   DELIVERY DESTINATION SCHEMA
========================================================= */

export const deliveryDestinationSchema =
    z
        .object(
            destinationFieldShape,
        )
        .strict();

/* =========================================================
   COMPLETE DELIVERY DESTINATION

   Required for a complete physical delivery address.

   This validates completeness, not serviceability.
========================================================= */

export const completeDeliveryDestinationSchema =
    z
        .object({
            ...destinationFieldShape,

            county:
                createTextSchema(
                    DELIVERY_VALIDATION_LIMITS
                        .MAX_COUNTY_LENGTH,

                    'County',
                ),

            city:
                createTextSchema(
                    DELIVERY_VALIDATION_LIMITS
                        .MAX_CITY_LENGTH,

                    'City',
                ),
        })
        .strict();

/* =========================================================
   DELIVERY ADDRESS SCHEMA

   Compatible with the previously generated
   Checkout address field structure.

   A supplied saved address ID must be verified
   separately before repository normalization.
========================================================= */

export const deliveryAddressSchema =
    z
        .object({
            id:
                optionalDeliveryIdentifierSchema,

            firstName:
                createOptionalTextSchema(
                    DELIVERY_VALIDATION_LIMITS
                        .MAX_FIRST_NAME_LENGTH,

                    'First name',
                ),

            lastName:
                createOptionalTextSchema(
                    DELIVERY_VALIDATION_LIMITS
                        .MAX_LAST_NAME_LENGTH,

                    'Last name',
                ),

            phone:
                optionalDeliveryPhoneSchema,

            ...destinationFieldShape,

            county:
                createTextSchema(
                    DELIVERY_VALIDATION_LIMITS
                        .MAX_COUNTY_LENGTH,

                    'County',
                ),

            city:
                createTextSchema(
                    DELIVERY_VALIDATION_LIMITS
                        .MAX_CITY_LENGTH,

                    'City',
                ),

            addressLine1:
                createTextSchema(
                    DELIVERY_VALIDATION_LIMITS
                        .MAX_ADDRESS_LINE_LENGTH,

                    'Address line one',
                ),

            addressLine2:
                createOptionalTextSchema(
                    DELIVERY_VALIDATION_LIMITS
                        .MAX_ADDRESS_LINE_LENGTH,

                    'Address line two',
                ),

            landmark:
                createOptionalTextSchema(
                    DELIVERY_VALIDATION_LIMITS
                        .MAX_LANDMARK_LENGTH,

                    'Landmark',
                ),

            notes:
                createOptionalTextSchema(
                    DELIVERY_VALIDATION_LIMITS
                        .MAX_DELIVERY_NOTES_LENGTH,

                    'Delivery notes',
                ),
        })
        .strict()
        .superRefine(
            (value, context) => {
                const combinedAddress = [
                    value.addressLine1,

                    value.addressLine2,

                    value.area,

                    value.postalCode,
                ]
                    .filter(Boolean)
                    .join(', ');

                if (
                    combinedAddress.length

                    > DELIVERY_VALIDATION_LIMITS
                        .MAX_ADDRESS_LENGTH
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path: [
                            'addressLine1',
                        ],

                        message:
                            'The combined delivery address is too long.',
                    });
                }

                const hasFirstName =
                    Boolean(value.firstName);

                const hasLastName =
                    Boolean(value.lastName);

                if (
                    hasFirstName
                    !== hasLastName
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path: [
                            hasFirstName
                                ? 'lastName'
                                : 'firstName',
                        ],

                        message:
                            'Both recipient names must be provided together.',
                    });
                }
            },
        );

export const optionalDeliveryAddressSchema =
    z.preprocess(
        emptyToUndefined,

        deliveryAddressSchema.optional(),
    );

/* =========================================================
   DELIVERY METHOD SELECTION FIELDS
========================================================= */

const deliverySelectionFieldShape = {
    deliveryMethodId:
        optionalDeliveryIdentifierSchema,

    deliveryMethodCode:
        optionalDeliveryMethodCodeSchema,
};

/* =========================================================
   EXACTLY ONE DELIVERY METHOD IDENTIFIER
========================================================= */

function refineDeliveryMethodSelection(
    value,
    context,
) {
    const hasId =
        value.deliveryMethodId
        !== undefined;

    const hasCode =
        value.deliveryMethodCode
        !== undefined;

    if (hasId === hasCode) {
        context.addIssue({
            code:
                'custom',

            path: [
                'deliveryMethodId',
            ],

            message:
                'Provide exactly one delivery method ID or code.',
        });
    }
}

export const deliveryMethodSelectionSchema =
    z
        .object(
            deliverySelectionFieldShape,
        )
        .strict()
        .superRefine(
            refineDeliveryMethodSelection,
        );

/* =========================================================
   PAGINATION SCHEMAS
========================================================= */

export const deliveryLimitSchema =
    z.preprocess(
        normalizeIntegerInput,

        z
            .number()
            .int()
            .min(1)
            .max(
                DELIVERY_VALIDATION_LIMITS
                    .MAX_PAGE_SIZE,
            )
            .default(
                DELIVERY_VALIDATION_LIMITS
                    .DEFAULT_PAGE_SIZE,
            ),
    );

export const deliveryOffsetSchema =
    z.preprocess(
        normalizeIntegerInput,

        z
            .number()
            .int()
            .min(0)
            .max(
                DELIVERY_VALIDATION_LIMITS
                    .MAX_OFFSET,
            )
            .default(0),
    );

export const deliveryPaginationSchema =
    z
        .object({
            limit:
                deliveryLimitSchema,

            offset:
                deliveryOffsetSchema,
        })
        .strict();

/* =========================================================
   ORDER NUMBER SCHEMA
========================================================= */

export const deliveryOrderNumberSchema =
    z
        .string()
        .trim()
        .min(1)
        .max(
            DELIVERY_VALIDATION_LIMITS
                .MAX_ORDER_NUMBER_LENGTH,
        )
        .regex(
            /^[A-Za-z0-9][A-Za-z0-9_-]*$/,

            'The order number is invalid.',
        );

export const optionalDeliveryOrderNumberSchema =
    z.preprocess(
        emptyToUndefined,

        deliveryOrderNumberSchema.optional(),
    );

/* =========================================================
   ORDER SELECTION

   Exactly one order identifier is required.
========================================================= */

export const deliveryOrderSelectionSchema =
    z
        .object({
            orderId:
                optionalDeliveryIdentifierSchema,

            orderNumber:
                optionalDeliveryOrderNumberSchema,
        })
        .strict()
        .superRefine(
            (value, context) => {
                const hasId =
                    value.orderId
                    !== undefined;

                const hasNumber =
                    value.orderNumber
                    !== undefined;

                if (hasId === hasNumber) {
                    context.addIssue({
                        code:
                            'custom',

                        path: [
                            'orderId',
                        ],

                        message:
                            'Provide exactly one order ID or order number.',
                    });
                }
            },
        );

/* =========================================================
   CUSTOMER ORDER ROUTE IDENTIFIER

   Supports:
   - /account/orders/:id/tracking

   A numeric identifier becomes orderId.
   A non-numeric valid identifier becomes orderNumber.

   Authentication is enforced separately.
========================================================= */

export const customerOrderRouteIdentifierSchema =
    z.preprocess(
        normalizeIdentifierInput,

        z
            .string()
            .trim()
            .min(1)
            .max(
                DELIVERY_VALIDATION_LIMITS
                    .MAX_ORDER_NUMBER_LENGTH,
            )
            .superRefine(
                (value, context) => {
                    const schema =
                        /^\d+$/.test(value)

                            ? deliveryIdentifierSchema

                            : deliveryOrderNumberSchema;

                    const result =
                        schema.safeParse(value);

                    if (!result.success) {
                        context.addIssue({
                            code:
                                'custom',

                            message:
                                'The order identifier is invalid.',
                        });
                    }
                },
            )
            .transform(
                (value) =>
                    /^\d+$/.test(value)

                        ? {
                            orderId:
                                value,
                        }

                        : {
                            orderNumber:
                                value,
                        },
            ),
    );

export const customerOrderDeliveryParamsSchema =
    z
        .object({
            id:
                customerOrderRouteIdentifierSchema,
        })
        .strict()
        .transform(
            ({ id }) => id,
        );

/* =========================================================
   DELIVERY CONFIGURATION QUERY
========================================================= */

export const getDeliveryConfigQuerySchema =
    emptyDeliveryObjectSchema;

/* =========================================================
   DELIVERY METHODS QUERY

   Public destination-aware method discovery.

   Internal administrative filters, such as
   includeInactive, are intentionally excluded.
========================================================= */

export const getDeliveryMethodsQuerySchema =
    z
        .object({
            ...destinationFieldShape,

            currency:
                defaultDeliveryCurrencySchema,

            includePickup:
                deliveryQueryBooleanSchema
                    .default(true),

            includeDelivery:
                deliveryQueryBooleanSchema
                    .default(true),
        })
        .strict()
        .superRefine(
            (value, context) => {
                if (
                    !value.includePickup

                    && !value.includeDelivery
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path: [
                            'includeDelivery',
                        ],

                        message:
                            'At least one delivery method type must be requested.',
                    });
                }
            },
        );

/* =========================================================
   DELIVERY METHOD DETAIL QUERY
========================================================= */

export const getDeliveryMethodQuerySchema =
    z
        .object({
            ...deliverySelectionFieldShape,

            currency:
                defaultDeliveryCurrencySchema,
        })
        .strict()
        .superRefine(
            refineDeliveryMethodSelection,
        );

/* =========================================================
   DESTINATION COVERAGE BODY

   Coverage may be evaluated for a country
   without selecting a delivery method.

   If a method is supplied, its identity must
   be unambiguous.
========================================================= */

export const checkDeliveryCoverageBodySchema =
    z
        .object({
            ...deliverySelectionFieldShape,

            destination:
                deliveryDestinationSchema,

            currency:
                defaultDeliveryCurrencySchema,
        })
        .strict()
        .superRefine(
            (value, context) => {
                if (
                    value.deliveryMethodId
                    !== undefined

                    && value.deliveryMethodCode
                    !== undefined
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path: [
                            'deliveryMethodCode',
                        ],

                        message:
                            'Provide only one delivery method identifier.',
                    });
                }
            },
        );

/* =========================================================
   DELIVERY ESTIMATE BODY

   No client-supplied shipping price is accepted.

   The selected method determines whether the
   destination is a pickup or physical delivery.
========================================================= */

export const createDeliveryEstimateBodySchema =
    z
        .object({
            ...deliverySelectionFieldShape,

            destination:
                deliveryDestinationSchema
                    .optional(),

            deliveryAddress:
                optionalDeliveryAddressSchema,

            pickupPointId:
                optionalDeliveryPickupPointIdSchema,

            currency:
                defaultDeliveryCurrencySchema,
        })
        .strict()
        .superRefine(
            (value, context) => {
                refineDeliveryMethodSelection(
                    value,
                    context,
                );

                if (
                    value.destination

                    && value.deliveryAddress
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path: [
                            'deliveryAddress',
                        ],

                        message:
                            'Provide either a destination or a complete delivery address, not both.',
                    });
                }

                if (
                    value.pickupPointId

                    && value.deliveryAddress
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path: [
                            'pickupPointId',
                        ],

                        message:
                            'Pickup selection cannot include a physical delivery address.',
                    });
                }
            },
        );

/* =========================================================
   PICKUP OPTIONS QUERY
========================================================= */

export const getPickupOptionsQuerySchema =
    z
        .object({
            country:
                defaultDeliveryCountrySchema,

            currency:
                defaultDeliveryCurrencySchema,
        })
        .strict();

/* =========================================================
   CUSTOMER ORDER DELIVERY HISTORY QUERY
========================================================= */

export const getOrderDeliveryHistoryQuerySchema =
    deliveryPaginationSchema;

/* =========================================================
   INTERNAL DELIVERY METHOD LIST QUERY

   Not intended for unauthenticated public routes.
========================================================= */

export const internalDeliveryMethodListSchema =
    z
        .object({
            currency:
                z.preprocess(
                    emptyToUndefined,

                    z
                        .string()
                        .trim()
                        .toUpperCase()
                        .regex(/^[A-Z]{3}$/)
                        .optional(),
                ),

            includeInactive:
                deliveryQueryBooleanSchema
                    .default(false),

            isPickup:
                optionalDeliveryQueryBooleanSchema,

            limit:
                deliveryLimitSchema,

            offset:
                deliveryOffsetSchema,
        })
        .strict();

/* =========================================================
   INTERNAL TRANSACTIONAL DELIVERY PREPARATION

   Only trusted backend workflows should invoke
   this schema.

   Expected price fields are optional as a pair.
   Finalization still requires repository guards.
========================================================= */

export const prepareLockedDeliverySchema =
    z
        .object({
            ...deliverySelectionFieldShape,

            destination:
                deliveryDestinationSchema
                    .optional(),

            deliveryAddress:
                optionalDeliveryAddressSchema,

            pickupPointId:
                optionalDeliveryPickupPointIdSchema,

            currency:
                defaultDeliveryCurrencySchema,

            expectedAmount:
                deliveryMoneySchema
                    .optional(),

            expectedCurrency:
                deliveryCurrencySchema
                    .optional(),
        })
        .strict()
        .superRefine(
            (value, context) => {
                refineDeliveryMethodSelection(
                    value,
                    context,
                );

                const hasExpectedAmount =
                    value.expectedAmount
                    !== undefined;

                const hasExpectedCurrency =
                    value.expectedCurrency
                    !== undefined;

                if (
                    hasExpectedAmount
                    !== hasExpectedCurrency
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path: [
                            hasExpectedAmount

                                ? 'expectedCurrency'

                                : 'expectedAmount',
                        ],

                        message:
                            'Expected delivery amount and currency must be provided together.',
                    });
                }

                if (
                    value.destination

                    && value.deliveryAddress
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path: [
                            'deliveryAddress',
                        ],

                        message:
                            'Provide either a destination or a delivery address, not both.',
                    });
                }

                if (
                    value.pickupPointId

                    && value.deliveryAddress
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path: [
                            'pickupPointId',
                        ],

                        message:
                            'Pickup cannot include a physical delivery address.',
                    });
                }

                if (
                    hasExpectedCurrency

                    && value.expectedCurrency
                    !== value.currency
                ) {
                    context.addIssue({
                        code:
                            'custom',

                        path: [
                            'expectedCurrency',
                        ],

                        message:
                            'The expected currency must match the delivery currency.',
                    });
                }
            },
        );

/* =========================================================
   INTERNAL CUSTOMER ORDER LOOKUP

   customerId must originate from authenticated
   server context, never directly from client input.
========================================================= */

export const internalCustomerOrderDeliverySchema =
    z
        .object({
            customerId:
                deliveryIdentifierSchema,

            orderId:
                optionalDeliveryIdentifierSchema,

            orderNumber:
                optionalDeliveryOrderNumberSchema,
        })
        .strict()
        .superRefine(
            (value, context) => {
                const hasId =
                    value.orderId
                    !== undefined;

                const hasNumber =
                    value.orderNumber
                    !== undefined;

                if (hasId === hasNumber) {
                    context.addIssue({
                        code:
                            'custom',

                        path: [
                            'orderId',
                        ],

                        message:
                            'Provide exactly one order identifier.',
                    });
                }
            },
        );

/* =========================================================
   INTERNAL CUSTOMER DELIVERY HISTORY
========================================================= */

export const internalCustomerDeliveryHistorySchema =
    z
        .object({
            customerId:
                deliveryIdentifierSchema,

            limit:
                deliveryLimitSchema,

            offset:
                deliveryOffsetSchema,
        })
        .strict();

/* =========================================================
   ZOD ISSUE SERIALIZATION

   Do not include raw client values, stack traces
   or internal database information.
========================================================= */

function serializeValidationIssues(error) {
    return error.issues.map(
        (issue) => ({
            field:
                issue.path.length > 0

                    ? issue.path
                        .map(String)
                        .join('.')

                    : null,

            code:
                issue.code,

            message:
                issue.message,
        }),
    );
}

/* =========================================================
   GENERIC DELIVERY SCHEMA PARSER
========================================================= */

export function parseDeliverySchema(
    schema,

    value,

    {
        message =
        'The delivery request contains invalid information.',

        code =
        DELIVERY_VALIDATION_ERROR_CODES
            .VALIDATION_FAILED,

        statusCode = 422,
    } = {},
) {
    const result =
        schema.safeParse(value);

    if (!result.success) {
        throw new DeliveryValidationError(
            message,

            code,

            serializeValidationIssues(
                result.error,
            ),

            statusCode,
        );
    }

    return result.data;
}

/* =========================================================
   INDIVIDUAL FIELD VALIDATORS
========================================================= */

export function validateDeliveryIdentifier(
    value,
) {
    return parseDeliverySchema(
        deliveryIdentifierSchema,

        value,

        {
            code:
                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_IDENTIFIER,
        },
    );
}

export function validateDeliveryMethodCode(
    value,
) {
    return parseDeliverySchema(
        deliveryMethodCodeSchema,

        value,

        {
            code:
                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_METHOD_SELECTION,
        },
    );
}

export function validateDeliveryMethodSelection(
    value,
) {
    return parseDeliverySchema(
        deliveryMethodSelectionSchema,

        value,

        {
            code:
                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_METHOD_SELECTION,
        },
    );
}

export function validateDeliveryCountry(
    value,
) {
    return parseDeliverySchema(
        defaultDeliveryCountrySchema,

        value,

        {
            code:
                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_DESTINATION,
        },
    );
}

export function validateDeliveryCurrency(
    value,
) {
    return parseDeliverySchema(
        defaultDeliveryCurrencySchema,

        value,

        {
            code:
                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_CURRENCY,
        },
    );
}

export function validateDeliveryDestination(
    value,
) {
    return parseDeliverySchema(
        deliveryDestinationSchema,

        value,

        {
            code:
                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_DESTINATION,
        },
    );
}

export function validateCompleteDeliveryDestination(
    value,
) {
    return parseDeliverySchema(
        completeDeliveryDestinationSchema,

        value,

        {
            code:
                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_DESTINATION,
        },
    );
}

export function validateDeliveryAddress(
    value,
) {
    return parseDeliverySchema(
        deliveryAddressSchema,

        value,

        {
            code:
                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_ADDRESS,
        },
    );
}

export function validateDeliveryMoney(
    value,
) {
    return parseDeliverySchema(
        deliveryMoneySchema,

        value,

        {
            code:
                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_PRICE,
        },
    );
}

export function validateDeliveryExpectedPricing(
    value,
) {
    return parseDeliverySchema(
        deliveryExpectedPricingSchema,

        value,

        {
            code:
                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_PRICE,
        },
    );
}

export function validateDeliveryPickupPointId(
    value,
) {
    const pickupPointId =
        parseDeliverySchema(
            optionalDeliveryPickupPointIdSchema,

            value,

            {
                code:
                    DELIVERY_VALIDATION_ERROR_CODES
                        .INVALID_PICKUP_SELECTION,
            },
        );

    assertSupportedPickupPoint(
        pickupPointId,
    );

    return pickupPointId;
}

export function validateDeliveryPagination(
    value = {},
) {
    return parseDeliverySchema(
        deliveryPaginationSchema,

        value,

        {
            code:
                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_PAGINATION,
        },
    );
}

export function validateDeliveryOrderSelection(
    value,
) {
    return parseDeliverySchema(
        deliveryOrderSelectionSchema,

        value,

        {
            code:
                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_ORDER_SELECTION,
        },
    );
}

/* =========================================================
   ENDPOINT QUERY VALIDATORS
========================================================= */

export function validateGetDeliveryConfigQuery(
    value = {},
) {
    return parseDeliverySchema(
        getDeliveryConfigQuerySchema,
        value,
    );
}

export function validateGetDeliveryMethodsQuery(
    value = {},
) {
    return parseDeliverySchema(
        getDeliveryMethodsQuerySchema,
        value,
    );
}

export function validateGetDeliveryMethodQuery(
    value,
) {
    return parseDeliverySchema(
        getDeliveryMethodQuerySchema,
        value,
    );
}

export function validateGetPickupOptionsQuery(
    value = {},
) {
    return parseDeliverySchema(
        getPickupOptionsQuerySchema,
        value,
    );
}

export function validateGetOrderDeliveryHistoryQuery(
    value = {},
) {
    return parseDeliverySchema(
        getOrderDeliveryHistoryQuerySchema,
        value,
    );
}

/* =========================================================
   ENDPOINT BODY VALIDATORS
========================================================= */

export function validateCheckDeliveryCoverageBody(
    value,
) {
    return parseDeliverySchema(
        checkDeliveryCoverageBodySchema,
        value,
    );
}

export function validateCreateDeliveryEstimateBody(
    value,
) {
    const validated =
        parseDeliverySchema(
            createDeliveryEstimateBodySchema,
            value,
        );

    assertSupportedPickupPoint(
        validated.pickupPointId,
    );

    if (validated.deliveryAddress) {
        assertNoUnverifiedAddressReference(
            validated.deliveryAddress,
        );
    }

    return validated;
}

/* =========================================================
   ENDPOINT PARAMETER VALIDATORS
========================================================= */

export function validateCustomerOrderDeliveryParams(
    value,
) {
    return parseDeliverySchema(
        customerOrderDeliveryParamsSchema,

        value,

        {
            code:
                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_ORDER_SELECTION,
        },
    );
}

export const validateCustomerOrderTrackingParams =
    validateCustomerOrderDeliveryParams;

/* =========================================================
   INTERNAL VALIDATORS
========================================================= */

export function validateInternalDeliveryMethodList(
    value = {},
) {
    return parseDeliverySchema(
        internalDeliveryMethodListSchema,
        value,
    );
}

export function validatePrepareLockedDelivery(
    value,
) {
    const validated =
        parseDeliverySchema(
            prepareLockedDeliverySchema,
            value,
        );

    assertSupportedPickupPoint(
        validated.pickupPointId,
    );

    if (validated.deliveryAddress) {
        assertNoUnverifiedAddressReference(
            validated.deliveryAddress,
        );
    }

    return validated;
}

export function validateInternalCustomerOrderDelivery(
    value,
) {
    return parseDeliverySchema(
        internalCustomerOrderDeliverySchema,

        value,

        {
            code:
                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_INTERNAL_CONTEXT,

            statusCode:
                500,
        },
    );
}

export function validateInternalCustomerDeliveryHistory(
    value,
) {
    return parseDeliverySchema(
        internalCustomerDeliveryHistorySchema,

        value,

        {
            code:
                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_INTERNAL_CONTEXT,

            statusCode:
                500,
        },
    );
}

/* =========================================================
   FULL REQUEST SCHEMA FACTORY

   All request parsers return:

   {
       params: {},
       query: {},
       body: {}
   }
========================================================= */

function createDeliveryRequestSchema({
    params =
    emptyDeliveryObjectSchema,

    query =
    emptyDeliveryObjectSchema,

    body =
    emptyDeliveryObjectSchema,
} = {}) {
    return z
        .object({
            params,

            query,

            body,
        })
        .strict();
}

/* =========================================================
   FULL REQUEST SCHEMAS
========================================================= */

export const getDeliveryConfigRequestSchema =
    createDeliveryRequestSchema({
        query:
            getDeliveryConfigQuerySchema,
    });

export const getDeliveryMethodsRequestSchema =
    createDeliveryRequestSchema({
        query:
            getDeliveryMethodsQuerySchema,
    });

export const getDeliveryMethodRequestSchema =
    createDeliveryRequestSchema({
        query:
            getDeliveryMethodQuerySchema,
    });

export const checkDeliveryCoverageRequestSchema =
    createDeliveryRequestSchema({
        body:
            checkDeliveryCoverageBodySchema,
    });

export const createDeliveryEstimateRequestSchema =
    createDeliveryRequestSchema({
        body:
            createDeliveryEstimateBodySchema,
    });

export const getPickupOptionsRequestSchema =
    createDeliveryRequestSchema({
        query:
            getPickupOptionsQuerySchema,
    });

export const getCustomerOrderDeliveryRequestSchema =
    createDeliveryRequestSchema({
        params:
            customerOrderDeliveryParamsSchema,
    });

export const getCustomerOrderTrackingRequestSchema =
    createDeliveryRequestSchema({
        params:
            customerOrderDeliveryParamsSchema,
    });

export const getOrderDeliveryHistoryRequestSchema =
    createDeliveryRequestSchema({
        query:
            getOrderDeliveryHistoryQuerySchema,
    });

/* =========================================================
   GENERIC FULL REQUEST PARSER
========================================================= */

export function parseDeliveryRequest(
    schema,

    request,

    options = {},
) {
    if (!isObject(request)) {
        throw new DeliveryValidationError(
            'The delivery request is invalid.',
        );
    }

    return parseDeliverySchema(
        schema,

        {
            params:
                request.params ?? {},

            query:
                request.query ?? {},

            body:
                request.body === undefined

                    ? {}

                    : request.body,
        },

        options,
    );
}

/* =========================================================
   FULL REQUEST VALIDATORS
========================================================= */

export function validateGetDeliveryConfigRequest(
    request,
) {
    return parseDeliveryRequest(
        getDeliveryConfigRequestSchema,
        request,
    );
}

export function validateGetDeliveryMethodsRequest(
    request,
) {
    return parseDeliveryRequest(
        getDeliveryMethodsRequestSchema,
        request,
    );
}

export function validateGetDeliveryMethodRequest(
    request,
) {
    return parseDeliveryRequest(
        getDeliveryMethodRequestSchema,
        request,
    );
}

export function validateCheckDeliveryCoverageRequest(
    request,
) {
    return parseDeliveryRequest(
        checkDeliveryCoverageRequestSchema,
        request,
    );
}

export function validateCreateDeliveryEstimateRequest(
    request,
) {
    const validated =
        parseDeliveryRequest(
            createDeliveryEstimateRequestSchema,
            request,
        );

    assertSupportedPickupPoint(
        validated.body.pickupPointId,
    );

    if (validated.body.deliveryAddress) {
        assertNoUnverifiedAddressReference(
            validated.body.deliveryAddress,
        );
    }

    return validated;
}

export function validateGetPickupOptionsRequest(
    request,
) {
    return parseDeliveryRequest(
        getPickupOptionsRequestSchema,
        request,
    );
}

export function validateGetCustomerOrderDeliveryRequest(
    request,
) {
    return parseDeliveryRequest(
        getCustomerOrderDeliveryRequestSchema,
        request,
    );
}

export function validateGetCustomerOrderTrackingRequest(
    request,
) {
    return parseDeliveryRequest(
        getCustomerOrderTrackingRequestSchema,
        request,
    );
}

export function validateGetOrderDeliveryHistoryRequest(
    request,
) {
    return parseDeliveryRequest(
        getOrderDeliveryHistoryRequestSchema,
        request,
    );
}

/* =========================================================
   DELIVERY FEATURE GUARDS

   Reuse the repository's authoritative guards.
========================================================= */

export function assertDeliveryValidationEnabled() {
    assertDeliveryEnabled();
}

export function assertDeliveryEstimateValidationEnabled() {
    assertDeliveryEstimatesEnabled();
}

export function assertPickupValidationEnabled() {
    assertPickupEnabled();
}

export function assertOrderDeliveryValidationEnabled() {
    assertDeliveryOrdersEnabled();
}

/* =========================================================
   TRUSTED CUSTOMER CONTEXT

   The supplied context must already have been
   established by authentication middleware.

   This function checks context consistency.
   It does not authenticate a customer.
========================================================= */

export function requireDeliveryCustomerContext(
    context,
) {
    if (
        !isObject(context)

        || context.authenticated !== true

        || context.customerId == null

        || context.isGuest === true
    ) {
        throw new DeliveryValidationError(
            'Please sign in to access your order delivery information.',

            DELIVERY_VALIDATION_ERROR_CODES
                .AUTH_REQUIRED,

            [],

            401,
        );
    }

    const customerId =
        parseDeliverySchema(
            deliveryIdentifierSchema,

            context.customerId,

            {
                code:
                    DELIVERY_VALIDATION_ERROR_CODES
                        .INVALID_INTERNAL_CONTEXT,

                statusCode:
                    500,
            },
        );

    return {
        authenticated:
            true,

        customerId,

        isGuest:
            false,
    };
}

/* =========================================================
   GUEST ORDER ACCESS GUARD
========================================================= */

export function assertGuestOrderDeliveryValidation() {
    throw new DeliveryValidationError(
        'Verified guest order delivery access is not currently available.',

        DELIVERY_VALIDATION_ERROR_CODES
            .GUEST_ORDER_VERIFICATION_REQUIRED,

        [],

        401,
    );
}

/* =========================================================
   DELIVERY METHOD REQUIREMENTS

   The deliveryMethod argument must be loaded
   from the database by the service or repository.

   Do not pass a client-supplied method object.
========================================================= */

export function assertDeliverySelectionRequirements(
    input,

    deliveryMethod,

    {
        requireCompleteAddress = false,
    } = {},
) {
    if (!isObject(input)) {
        throw new DeliveryValidationError(
            'The delivery selection is invalid.',
        );
    }

    assertDeliveryMethodAvailable(
        deliveryMethod,

        {
            currency:
                input.currency
                ?? shippingConfig.currency,
        },
    );

    assertSupportedPickupPoint(
        input.pickupPointId,
    );

    if (deliveryMethod.isPickup === true) {
        assertPickupEnabled();

        if (input.deliveryAddress) {
            throw new DeliveryValidationError(
                'A physical delivery address must not be supplied for customer pickup.',

                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_PICKUP_SELECTION,
            );
        }

        return {
            isPickup:
                true,

            requiresDeliveryAddress:
                false,

            pickupLocation:
                shippingConfig.pickupLocation,

            pickupPointId:
                null,
        };
    }

    if (requireCompleteAddress) {
        if (!input.deliveryAddress) {
            throw new DeliveryValidationError(
                'A complete delivery address is required.',

                DELIVERY_VALIDATION_ERROR_CODES
                    .INVALID_ADDRESS,
            );
        }

        const address =
            validateDeliveryAddress(
                input.deliveryAddress,
            );

        assertNoUnverifiedAddressReference(
            address,
        );
    }

    return {
        isPickup:
            false,

        requiresDeliveryAddress:
            true,

        pickupLocation:
            null,

        pickupPointId:
            null,
    };
}

/* =========================================================
   DESTINATION ADAPTER

   Convert validated destination input into the
   repository's normalized destination structure.
========================================================= */

export function toDeliveryRepositoryDestination(
    value = {},
) {
    const destination =
        validateDeliveryDestination(
            value,
        );

    assertDeliveryCountrySupported(
        destination,
    );

    return normalizeDeliveryDestination(
        destination,
    );
}

/* =========================================================
   DELIVERY ADDRESS DESTINATION EXTRACTION

   Only destination fields are extracted.

   No saved address reference is silently discarded.
========================================================= */

export function extractDeliveryAddressDestination(
    value,
) {
    const address =
        validateDeliveryAddress(
            value,
        );

    assertNoUnverifiedAddressReference(
        address,
    );

    return toDeliveryRepositoryDestination({
        country:
            address.country,

        county:
            address.county,

        city:
            address.city,

        area:
            address.area,

        postalCode:
            address.postalCode,
    });
}

/* =========================================================
   DELIVERY ADDRESS ADAPTER

   Preserve recipient details and landmark information
   within the existing order delivery notes structure.

   Never silently truncate address information.
========================================================= */

export function toDeliveryRepositoryAddress(
    value,
) {
    const address =
        validateDeliveryAddress(
            value,
        );

    assertNoUnverifiedAddressReference(
        address,
    );

    const recipientName = [
        address.firstName,

        address.lastName,
    ]
        .filter(Boolean)
        .join(' ');

    const notes = [
        recipientName

            ? `Recipient: ${recipientName}`

            : null,

        address.phone

            ? `Recipient phone: ${address.phone}`

            : null,

        address.landmark

            ? `Landmark: ${address.landmark}`

            : null,

        address.notes,
    ]
        .filter(Boolean)
        .join('\n');

    if (
        notes.length

        > DELIVERY_VALIDATION_LIMITS
            .MAX_DELIVERY_NOTES_LENGTH
    ) {
        throw new DeliveryValidationError(
            'The combined delivery notes are too long.',

            DELIVERY_VALIDATION_ERROR_CODES
                .INVALID_ADDRESS,
        );
    }

    return normalizeDeliveryAddress(
        {
            country:
                address.country,

            county:
                address.county,

            city:
                address.city,

            area:
                address.area,

            postalCode:
                address.postalCode,

            addressLine1:
                address.addressLine1,

            addressLine2:
                address.addressLine2,

            notes:
                notes || null,
        },

        {
            required:
                true,
        },
    );
}

/* =========================================================
   PICKUP ADDRESS ADAPTER

   The location must originate from server
   configuration, never from client input.
========================================================= */

export function toDeliveryRepositoryPickupAddress() {
    assertPickupEnabled();

    const location =
        shippingConfig.pickupLocation.trim();

    if (
        location.length

        > DELIVERY_VALIDATION_LIMITS
            .MAX_ADDRESS_LENGTH
    ) {
        throw new DeliveryValidationError(
            'The configured pickup location exceeds supported address limits.',

            DELIVERY_VALIDATION_ERROR_CODES
                .INTEGRATION_INCOMPLETE,

            [],

            503,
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
   DELIVERY METHODS REPOSITORY ADAPTER
========================================================= */

export function toDeliveryMethodsRepositoryInput(
    value = {},
) {
    const validated =
        validateGetDeliveryMethodsQuery(
            value,
        );

    const {
        currency,

        includePickup,

        includeDelivery,

        ...destination
    } = validated;

    return {
        destination:
            toDeliveryRepositoryDestination(
                destination,
            ),

        currency,

        includePickup,

        includeDelivery,
    };
}

/* =========================================================
   DELIVERY METHOD DETAIL REPOSITORY ADAPTER
========================================================= */

export function toDeliveryMethodRepositoryInput(
    value,
) {
    const validated =
        validateGetDeliveryMethodQuery(
            value,
        );

    return {
        selection: {
            deliveryMethodId:
                validated.deliveryMethodId
                ?? null,

            deliveryMethodCode:
                validated.deliveryMethodCode
                ?? null,
        },

        options: {
            currency:
                validated.currency,
        },
    };
}

/* =========================================================
   DESTINATION COVERAGE REPOSITORY ADAPTER
========================================================= */

export function toDeliveryCoverageRepositoryInput(
    value,
) {
    const validated =
        validateCheckDeliveryCoverageBody(
            value,
        );

    const hasSelection =
        validated.deliveryMethodId
        !== undefined

        || validated.deliveryMethodCode
        !== undefined;

    return {
        selection:
            hasSelection

                ? {
                    deliveryMethodId:
                        validated.deliveryMethodId
                        ?? null,

                    deliveryMethodCode:
                        validated.deliveryMethodCode
                        ?? null,
                }

                : null,

        destination:
            toDeliveryRepositoryDestination(
                validated.destination,
            ),

        currency:
            validated.currency,
    };
}

/* =========================================================
   DELIVERY ESTIMATE REPOSITORY ADAPTER
========================================================= */

export function toDeliveryEstimateRepositoryInput(
    value,
) {
    const validated =
        validateCreateDeliveryEstimateBody(
            value,
        );

    const destination =
        validated.deliveryAddress

            ? extractDeliveryAddressDestination(
                validated.deliveryAddress,
            )

            : toDeliveryRepositoryDestination(
                validated.destination ?? {},
            );

    return {
        deliveryMethodId:
            validated.deliveryMethodId
            ?? null,

        deliveryMethodCode:
            validated.deliveryMethodCode
            ?? null,

        destination,

        pickupPointId:
            validated.pickupPointId
            ?? null,

        currency:
            validated.currency,
    };
}

/* =========================================================
   PICKUP OPTIONS REPOSITORY ADAPTER
========================================================= */

export function toPickupOptionsRepositoryInput(
    value = {},
) {
    const validated =
        validateGetPickupOptionsQuery(
            value,
        );

    assertDeliveryCountrySupported({
        country:
            validated.country,
    });

    return {
        currency:
            validated.currency,
    };
}

/* =========================================================
   TRANSACTIONAL DELIVERY REPOSITORY ADAPTER

   The transaction is supplied separately by
   the trusted backend caller.

   Client input cannot supply a transaction,
   authoritative price or verification flags.
========================================================= */

export function toLockedDeliveryRepositoryInput(
    value,
) {
    const validated =
        validatePrepareLockedDelivery(
            value,
        );

    const destination =
        validated.deliveryAddress

            ? extractDeliveryAddressDestination(
                validated.deliveryAddress,
            )

            : toDeliveryRepositoryDestination(
                validated.destination ?? {},
            );

    return {
        deliveryMethodId:
            validated.deliveryMethodId
            ?? null,

        deliveryMethodCode:
            validated.deliveryMethodCode
            ?? null,

        destination,

        pickupPointId:
            validated.pickupPointId
            ?? null,

        currency:
            validated.currency,

        expectedAmount:
            validated.expectedAmount,

        expectedCurrency:
            validated.expectedCurrency,
    };
}

/* =========================================================
   CUSTOMER ORDER DELIVERY REPOSITORY ADAPTER

   Ownership is established by the repository
   using the authenticated customer ID.
========================================================= */

export function toCustomerOrderDeliveryRepositoryInput(
    selection,

    trustedCustomerContext,
) {
    const customer =
        requireDeliveryCustomerContext(
            trustedCustomerContext,
        );

    const order =
        validateDeliveryOrderSelection(
            selection,
        );

    return validateInternalCustomerOrderDelivery({
        customerId:
            customer.customerId,

        orderId:
            order.orderId,

        orderNumber:
            order.orderNumber,
    });
}

/* =========================================================
   CUSTOMER DELIVERY HISTORY REPOSITORY ADAPTER
========================================================= */

export function toCustomerDeliveryHistoryRepositoryInput(
    query,

    trustedCustomerContext,
) {
    const customer =
        requireDeliveryCustomerContext(
            trustedCustomerContext,
        );

    const pagination =
        validateDeliveryPagination(
            query,
        );

    return validateInternalCustomerDeliveryHistory({
        customerId:
            customer.customerId,

        limit:
            pagination.limit,

        offset:
            pagination.offset,
    });
}

/* =========================================================
   EXPECTED PRICE VERIFICATION

   pricing must be obtained from the repository,
   not from the request body.
========================================================= */

export function assertValidatedExpectedDeliveryPrice(
    pricing,

    expectedPricing,
) {
    const validated =
        validateDeliveryExpectedPricing(
            expectedPricing,
        );

    return assertExpectedDeliveryPrice(
        pricing,

        validated.expectedAmount,

        validated.expectedCurrency,
    );
}

/* =========================================================
   COVERAGE VERIFICATION GUARD

   Coverage must be produced by the trusted
   Delivery repository.

   Schema validation cannot prove coverage.
========================================================= */

export function assertValidatedDeliveryCoverage(
    coverage,
) {
    return assertDeliveryCoverageVerified(
        coverage,
    );
}

/* =========================================================
   FINAL DELIVERY VERIFICATION GUARD

   Preserve all repository integration restrictions.
========================================================= */

export function assertValidatedFinalDelivery(
    preparedDelivery,
) {
    return assertFinalDeliveryReady(
        preparedDelivery,
    );
}

/* =========================================================
   VALIDATION MIDDLEWARE FACTORY

   Stores normalized data using:

   req.validatedDeliveryRequest = {
       operation,
       params,
       query,
       body
   };

   Controllers must consume this validated object
   rather than raw request fields.
========================================================= */

export function createDeliveryValidationMiddleware({
    operation,

    validator,
}) {
    if (
        !Object.values(
            DELIVERY_VALIDATION_OPERATIONS,
        ).includes(operation)
    ) {
        throw new TypeError(
            'A valid delivery validation operation is required.',
        );
    }

    if (typeof validator !== 'function') {
        throw new TypeError(
            'A delivery request validator is required.',
        );
    }

    return async function validateDeliveryRequestMiddleware(
        req,

        _res,

        next,
    ) {
        try {
            delete req.validatedDeliveryRequest;

            const validated =
                await validator({
                    params:
                        req.params,

                    query:
                        req.query,

                    body:
                        req.body,
                });

            if (
                !isObject(validated)

                || !isObject(validated.params)

                || !isObject(validated.query)

                || !isObject(validated.body)
            ) {
                throw new DeliveryValidationError(
                    'The delivery validator returned an invalid request structure.',

                    DELIVERY_VALIDATION_ERROR_CODES
                        .VALIDATION_RESULT_REQUIRED,

                    [],

                    500,
                );
            }

            req.validatedDeliveryRequest =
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
                });

            return next();
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   VALIDATED REQUEST EXTRACTION

   No fallback to unvalidated request input.
========================================================= */

export function getValidatedDeliveryRequest(
    req,

    expectedOperation,
) {
    const validated =
        req?.validatedDeliveryRequest;

    if (
        !isObject(validated)

        || !isObject(validated.params)

        || !isObject(validated.query)

        || !isObject(validated.body)
    ) {
        throw new DeliveryValidationError(
            'Validated delivery request information is unavailable.',

            DELIVERY_VALIDATION_ERROR_CODES
                .VALIDATION_RESULT_REQUIRED,

            [],

            500,
        );
    }

    if (
        !Object.values(
            DELIVERY_VALIDATION_OPERATIONS,
        ).includes(
            validated.operation,
        )

        || (
            expectedOperation !== undefined

            && validated.operation
            !== expectedOperation
        )
    ) {
        throw new DeliveryValidationError(
            'The delivery validation operation does not match the requested operation.',

            DELIVERY_VALIDATION_ERROR_CODES
                .INVALID_VALIDATION_OPERATION,

            [],

            500,
        );
    }

    return validated;
}

export function getValidatedDeliveryParams(
    req,

    operation,
) {
    return getValidatedDeliveryRequest(
        req,
        operation,
    ).params;
}

export function getValidatedDeliveryQuery(
    req,

    operation,
) {
    return getValidatedDeliveryRequest(
        req,
        operation,
    ).query;
}

export function getValidatedDeliveryBody(
    req,

    operation,
) {
    return getValidatedDeliveryRequest(
        req,
        operation,
    ).body;
}

/* =========================================================
   READY-TO-USE EXPRESS VALIDATION MIDDLEWARE
========================================================= */

export const validateGetDeliveryConfig =
    createDeliveryValidationMiddleware({
        operation:
            DELIVERY_VALIDATION_OPERATIONS
                .CONFIG,

        validator:
            validateGetDeliveryConfigRequest,
    });

export const validateGetDeliveryMethods =
    createDeliveryValidationMiddleware({
        operation:
            DELIVERY_VALIDATION_OPERATIONS
                .DELIVERY_METHODS,

        validator:
            validateGetDeliveryMethodsRequest,
    });

export const validateGetDeliveryMethod =
    createDeliveryValidationMiddleware({
        operation:
            DELIVERY_VALIDATION_OPERATIONS
                .DELIVERY_METHOD,

        validator:
            validateGetDeliveryMethodRequest,
    });

export const validateCheckDeliveryCoverage =
    createDeliveryValidationMiddleware({
        operation:
            DELIVERY_VALIDATION_OPERATIONS
                .DESTINATION_COVERAGE,

        validator:
            validateCheckDeliveryCoverageRequest,
    });

export const validateCreateDeliveryEstimate =
    createDeliveryValidationMiddleware({
        operation:
            DELIVERY_VALIDATION_OPERATIONS
                .DELIVERY_ESTIMATE,

        validator:
            validateCreateDeliveryEstimateRequest,
    });

export const validateGetPickupOptions =
    createDeliveryValidationMiddleware({
        operation:
            DELIVERY_VALIDATION_OPERATIONS
                .PICKUP_OPTIONS,

        validator:
            validateGetPickupOptionsRequest,
    });

export const validateGetCustomerOrderDelivery =
    createDeliveryValidationMiddleware({
        operation:
            DELIVERY_VALIDATION_OPERATIONS
                .ORDER_DELIVERY,

        validator:
            validateGetCustomerOrderDeliveryRequest,
    });

export const validateGetCustomerOrderTracking =
    createDeliveryValidationMiddleware({
        operation:
            DELIVERY_VALIDATION_OPERATIONS
                .ORDER_TRACKING,

        validator:
            validateGetCustomerOrderTrackingRequest,
    });

export const validateGetOrderDeliveryHistory =
    createDeliveryValidationMiddleware({
        operation:
            DELIVERY_VALIDATION_OPERATIONS
                .ORDER_DELIVERY_HISTORY,

        validator:
            validateGetOrderDeliveryHistoryRequest,
    });

/* =========================================================
   VALIDATION CONFIGURATION
========================================================= */

export function getDeliveryValidationConfiguration() {
    const pickupLocationConfigured =
        typeof shippingConfig.pickupLocation
        === 'string'

        && Boolean(
            shippingConfig.pickupLocation.trim(),
        );

    return {
        enabled:
            shippingConfig.enabled,

        estimatesEnabled:
            shippingConfig.enabled

            && shippingConfig.estimatesEnabled,

        country:
            shippingConfig.country,

        currency:
            shippingConfig.currency,

        pickupEnabled:
            shippingConfig.enabled

            && shippingConfig.pickupEnabled

            && pickupLocationConfigured,

        pickupLocationConfigured,

        quoteExpiryMinutes:
            shippingConfig.quoteExpiryMinutes,

        ordersEnabled:
            ordersConfig.enabled,

        multiplePickupPointsSupported:
            false,

        guestOrderTrackingSupported:
            false,

        savedAddressOwnershipIntegration:
            false,

        destinationCoverageVerification:
            false,

        finalDeliveryPricingReady:
            false,

        limits:
            DELIVERY_VALIDATION_LIMITS,

        capabilities:
            DELIVERY_INTEGRATION_CAPABILITIES,
    };
}

/* =========================================================
   DEFAULT VALIDATION EXPORT
========================================================= */

const deliveryValidation = Object.freeze({
    DELIVERY_VALIDATION_LIMITS,

    DELIVERY_VALIDATION_ERROR_CODES,

    DELIVERY_VALIDATION_OPERATIONS,

    /*
     * Primitive schemas.
     */

    emptyDeliveryObjectSchema,

    deliveryIdentifierSchema,

    optionalDeliveryIdentifierSchema,

    deliveryMethodCodeSchema,

    optionalDeliveryMethodCodeSchema,

    deliveryCountrySchema,

    defaultDeliveryCountrySchema,

    deliveryCurrencySchema,

    defaultDeliveryCurrencySchema,

    deliveryQueryBooleanSchema,

    optionalDeliveryQueryBooleanSchema,

    deliveryPhoneSchema,

    optionalDeliveryPhoneSchema,

    deliveryMoneySchema,

    deliveryExpectedPricingSchema,

    deliveryPickupPointIdSchema,

    optionalDeliveryPickupPointIdSchema,

    /*
     * Composite schemas.
     */

    deliveryDestinationSchema,

    completeDeliveryDestinationSchema,

    deliveryAddressSchema,

    optionalDeliveryAddressSchema,

    deliveryMethodSelectionSchema,

    deliveryLimitSchema,

    deliveryOffsetSchema,

    deliveryPaginationSchema,

    deliveryOrderNumberSchema,

    optionalDeliveryOrderNumberSchema,

    deliveryOrderSelectionSchema,

    customerOrderRouteIdentifierSchema,

    customerOrderDeliveryParamsSchema,

    /*
     * Endpoint schemas.
     */

    getDeliveryConfigQuerySchema,

    getDeliveryMethodsQuerySchema,

    getDeliveryMethodQuerySchema,

    checkDeliveryCoverageBodySchema,

    createDeliveryEstimateBodySchema,

    getPickupOptionsQuerySchema,

    getOrderDeliveryHistoryQuerySchema,

    /*
     * Internal schemas.
     */

    internalDeliveryMethodListSchema,

    prepareLockedDeliverySchema,

    internalCustomerOrderDeliverySchema,

    internalCustomerDeliveryHistorySchema,

    /*
     * Full request schemas.
     */

    getDeliveryConfigRequestSchema,

    getDeliveryMethodsRequestSchema,

    getDeliveryMethodRequestSchema,

    checkDeliveryCoverageRequestSchema,

    createDeliveryEstimateRequestSchema,

    getPickupOptionsRequestSchema,

    getCustomerOrderDeliveryRequestSchema,

    getCustomerOrderTrackingRequestSchema,

    getOrderDeliveryHistoryRequestSchema,

    /*
     * Generic parsers.
     */

    parseDeliverySchema,

    parseDeliveryRequest,

    /*
     * Field validators.
     */

    validateDeliveryIdentifier,

    validateDeliveryMethodCode,

    validateDeliveryMethodSelection,

    validateDeliveryCountry,

    validateDeliveryCurrency,

    validateDeliveryDestination,

    validateCompleteDeliveryDestination,

    validateDeliveryAddress,

    validateDeliveryMoney,

    validateDeliveryExpectedPricing,

    validateDeliveryPickupPointId,

    validateDeliveryPagination,

    validateDeliveryOrderSelection,

    /*
     * Query validators.
     */

    validateGetDeliveryConfigQuery,

    validateGetDeliveryMethodsQuery,

    validateGetDeliveryMethodQuery,

    validateGetPickupOptionsQuery,

    validateGetOrderDeliveryHistoryQuery,

    /*
     * Body validators.
     */

    validateCheckDeliveryCoverageBody,

    validateCreateDeliveryEstimateBody,

    /*
     * Parameter validators.
     */

    validateCustomerOrderDeliveryParams,

    validateCustomerOrderTrackingParams,

    /*
     * Internal validators.
     */

    validateInternalDeliveryMethodList,

    validatePrepareLockedDelivery,

    validateInternalCustomerOrderDelivery,

    validateInternalCustomerDeliveryHistory,

    /*
     * Full request validators.
     */

    validateGetDeliveryConfigRequest,

    validateGetDeliveryMethodsRequest,

    validateGetDeliveryMethodRequest,

    validateCheckDeliveryCoverageRequest,

    validateCreateDeliveryEstimateRequest,

    validateGetPickupOptionsRequest,

    validateGetCustomerOrderDeliveryRequest,

    validateGetCustomerOrderTrackingRequest,

    validateGetOrderDeliveryHistoryRequest,

    /*
     * Feature and authorization guards.
     */

    assertDeliveryValidationEnabled,

    assertDeliveryEstimateValidationEnabled,

    assertPickupValidationEnabled,

    assertOrderDeliveryValidationEnabled,

    requireDeliveryCustomerContext,

    assertGuestOrderDeliveryValidation,

    assertDeliverySelectionRequirements,

    /*
     * Repository adapters.
     */

    toDeliveryRepositoryDestination,

    extractDeliveryAddressDestination,

    toDeliveryRepositoryAddress,

    toDeliveryRepositoryPickupAddress,

    toDeliveryMethodsRepositoryInput,

    toDeliveryMethodRepositoryInput,

    toDeliveryCoverageRepositoryInput,

    toDeliveryEstimateRepositoryInput,

    toPickupOptionsRepositoryInput,

    toLockedDeliveryRepositoryInput,

    toCustomerOrderDeliveryRepositoryInput,

    toCustomerDeliveryHistoryRepositoryInput,

    /*
     * Verification guards.
     */

    assertValidatedExpectedDeliveryPrice,

    assertValidatedDeliveryCoverage,

    assertValidatedFinalDelivery,

    /*
     * Middleware utilities.
     */

    createDeliveryValidationMiddleware,

    getValidatedDeliveryRequest,

    getValidatedDeliveryParams,

    getValidatedDeliveryQuery,

    getValidatedDeliveryBody,

    /*
     * Express middleware.
     */

    validateGetDeliveryConfig,

    validateGetDeliveryMethods,

    validateGetDeliveryMethod,

    validateCheckDeliveryCoverage,

    validateCreateDeliveryEstimate,

    validateGetPickupOptions,

    validateGetCustomerOrderDelivery,

    validateGetCustomerOrderTracking,

    validateGetOrderDeliveryHistory,

    /*
     * Configuration.
     */

    getDeliveryValidationConfiguration,
});

export default deliveryValidation;
