import { z } from 'zod';

import {
    checkoutConfig,
    ordersConfig,
    couponsConfig,
    shippingConfig,
    paymentsConfig,
} from '../../config/env.js';

import {
    CHECKOUT_REPOSITORY_LIMITS,
} from './checkout.repository.js';

/* =========================================================
   SUE — CHECKOUT VALIDATION

   File:
   src/modules/checkout/checkout.validation.js

   Responsibilities:
   - Checkout request validation
   - Customer contact validation
   - Delivery address validation
   - Billing address validation
   - Cart identifier validation
   - Checkout quotation validation
   - Delivery method validation
   - Pickup point validation
   - Coupon validation
   - Payment method validation
   - Terms and privacy acceptance
   - Expected total validation
   - Idempotency header validation
   - Shared order creation validation
   - Request normalization
   - Structured validation errors

   Security:
   - Never trust client-supplied ownership.
   - Never trust client-supplied prices.
   - Never accept client payment statuses.
   - Never accept payment card credentials.
   - Never accept client inventory adjustments.
========================================================= */

/* =========================================================
   VALIDATION LIMITS
========================================================= */

export const CHECKOUT_VALIDATION_LIMITS =
    Object.freeze({
        MAX_UNSIGNED_BIGINT:
            CHECKOUT_REPOSITORY_LIMITS
                .MAX_UNSIGNED_BIGINT,

        MAX_MONEY_MINOR_UNITS:
            CHECKOUT_REPOSITORY_LIMITS
                .MAX_MONEY_MINOR_UNITS,

        MAX_FIRST_NAME_LENGTH: 100,

        MAX_LAST_NAME_LENGTH: 100,

        MAX_CUSTOMER_NAME_LENGTH:
            CHECKOUT_REPOSITORY_LIMITS
                .MAX_CUSTOMER_NAME_LENGTH,

        MAX_EMAIL_LENGTH:
            CHECKOUT_REPOSITORY_LIMITS
                .MAX_EMAIL_LENGTH,

        MIN_PHONE_DIGITS: 7,

        MAX_PHONE_DIGITS: 15,

        MAX_PHONE_INPUT_LENGTH: 30,

        MAX_COUNTY_LENGTH: 100,

        MAX_CITY_LENGTH: 100,

        MAX_AREA_LENGTH: 150,

        MAX_ADDRESS_LINE_LENGTH: 250,

        MAX_ADDRESS_LENGTH:
            CHECKOUT_REPOSITORY_LIMITS
                .MAX_ADDRESS_LENGTH,

        MAX_LANDMARK_LENGTH: 250,

        MAX_POSTAL_CODE_LENGTH: 20,

        MAX_DELIVERY_NOTES_LENGTH:
            CHECKOUT_REPOSITORY_LIMITS
                .MAX_DELIVERY_NOTES_LENGTH,

        MAX_ORDER_NOTES_LENGTH: 500,

        MAX_COUPON_CODE_LENGTH:
            Math.min(
                couponsConfig.codeMaxLength ?? 50,

                CHECKOUT_REPOSITORY_LIMITS
                    .MAX_COUPON_CODE_LENGTH,
            ),

        MAX_DELIVERY_CODE_LENGTH:
            CHECKOUT_REPOSITORY_LIMITS
                .MAX_DELIVERY_CODE_LENGTH,

        MAX_PAYMENT_METHOD_LENGTH: 50,

        MAX_ORDER_NUMBER_LENGTH:
            CHECKOUT_REPOSITORY_LIMITS
                .MAX_ORDER_NUMBER_LENGTH,

        MAX_QUOTE_ID_LENGTH: 200,

        MAX_LEGAL_VERSION_LENGTH: 100,

        MIN_IDEMPOTENCY_KEY_LENGTH: 16,

        MAX_IDEMPOTENCY_KEY_LENGTH: 200,

        DEFAULT_COUNTRY_CODE:
            shippingConfig.country ?? 'KE',

        DEFAULT_CURRENCY:
            CHECKOUT_REPOSITORY_LIMITS
                .DEFAULT_CURRENCY,
    });

/* =========================================================
   VALIDATION ERROR CODES
========================================================= */

export const CHECKOUT_VALIDATION_ERROR_CODES =
    Object.freeze({
        VALIDATION_FAILED:
            'CHECKOUT_VALIDATION_FAILED',

        INVALID_IDENTIFIER:
            'INVALID_IDENTIFIER',

        INVALID_CUSTOMER:
            'INVALID_CHECKOUT_CUSTOMER',

        INVALID_ADDRESS:
            'INVALID_CHECKOUT_ADDRESS',

        INVALID_DELIVERY_METHOD:
            'INVALID_DELIVERY_METHOD',

        INVALID_PICKUP_POINT:
            'INVALID_PICKUP_POINT',

        INVALID_COUPON_CODE:
            'INVALID_COUPON_CODE',

        INVALID_PAYMENT_METHOD:
            'INVALID_PAYMENT_METHOD',

        PAYMENT_METHOD_UNAVAILABLE:
            'PAYMENT_METHOD_UNAVAILABLE',

        PAYMENTS_DISABLED:
            'PAYMENTS_DISABLED',

        INVALID_EXPECTED_TOTAL:
            'INVALID_EXPECTED_TOTAL',

        INVALID_CURRENCY:
            'INVALID_CURRENCY',

        INVALID_QUOTE:
            'INVALID_CHECKOUT_QUOTE',

        CONSENT_REQUIRED:
            'CHECKOUT_CONSENT_REQUIRED',

        INVALID_IDEMPOTENCY_KEY:
            'INVALID_IDEMPOTENCY_KEY',

        IDEMPOTENCY_KEY_REQUIRED:
            'IDEMPOTENCY_KEY_REQUIRED',

        GUEST_CHECKOUT_DISABLED:
            'GUEST_CHECKOUT_DISABLED',

        CHECKOUT_DISABLED:
            'CHECKOUT_DISABLED',

        ORDER_CREATION_DISABLED:
            'ORDER_CREATION_DISABLED',

        COUPONS_DISABLED:
            'COUPONS_DISABLED',

        SHIPPING_DISABLED:
            'SHIPPING_DISABLED',

        PICKUP_DISABLED:
            'PICKUP_DISABLED',

        SHIPPING_DESTINATION_UNSUPPORTED:
            'SHIPPING_DESTINATION_UNSUPPORTED',
    });

/* =========================================================
   CHECKOUT VALIDATION ERROR
========================================================= */

export class CheckoutValidationError extends Error {
    constructor(
        message =
        'The checkout request contains invalid information.',

        code =
        CHECKOUT_VALIDATION_ERROR_CODES
            .VALIDATION_FAILED,

        details = [],

        statusCode = 422,
    ) {
        super(message);

        this.name =
            'CheckoutValidationError';

        this.code = code;

        this.statusCode = statusCode;

        this.status = statusCode;

        this.details = details;

        this.isOperational = true;

        Error.captureStackTrace?.(
            this,
            CheckoutValidationError,
        );
    }
}

/* =========================================================
   SHARED NORMALIZATION HELPERS
========================================================= */

function normalizeOptionalText(value) {
    if (
        value === null
        || value === undefined
    ) {
        return undefined;
    }

    if (typeof value !== 'string') {
        return value;
    }

    const normalized = value.trim();

    return normalized || undefined;
}

function normalizeIdentifierInput(value) {
    if (typeof value === 'number') {
        if (
            !Number.isSafeInteger(value)
            || value <= 0
        ) {
            return value;
        }

        return String(value);
    }

    if (typeof value === 'string') {
        return value.trim();
    }

    return value;
}

function normalizeOptionalIdentifierInput(value) {
    if (
        value === null
        || value === undefined
        || (
            typeof value === 'string'
            && value.trim() === ''
        )
    ) {
        return undefined;
    }

    return normalizeIdentifierInput(value);
}

function normalizeUppercaseText(value) {
    if (typeof value !== 'string') {
        return value;
    }

    return value.trim().toUpperCase();
}

function normalizePhoneInput(value) {
    const normalized =
        normalizeOptionalText(value);

    if (typeof normalized !== 'string') {
        return normalized;
    }

    /*
     * Reject excessively long raw values
     * before removing formatting.
     */

    if (
        normalized.length >
        CHECKOUT_VALIDATION_LIMITS
            .MAX_PHONE_INPUT_LENGTH
    ) {
        return normalized;
    }

    return normalized.replace(
        /[\s()-]/g,
        '',
    );
}

/* =========================================================
   SHARED ZOD ISSUE HELPER
========================================================= */

function addValidationIssue(
    context,
    path,
    message,
) {
    context.addIssue({
        code: 'custom',

        path:
            Array.isArray(path)
                ? path
                : [path],

        message,
    });
}

/* =========================================================
   REQUIRED TEXT SCHEMA
========================================================= */

function createRequiredTextSchema(
    maxLength,
    label,
) {
    return z
        .string()
        .trim()
        .min(
            1,
            `${label} is required.`,
        )
        .max(
            maxLength,
            `${label} must not exceed ${maxLength} characters.`,
        )
        .refine(
            (value) =>
                !/[\u0000-\u001F\u007F]/.test(
                    value,
                ),

            `${label} contains unsupported characters.`,
        );
}

/* =========================================================
   OPTIONAL TEXT SCHEMA
========================================================= */

function createOptionalTextSchema(
    maxLength,
    label,
) {
    return z.preprocess(
        normalizeOptionalText,

        createRequiredTextSchema(
            maxLength,
            label,
        ).optional(),
    );
}

/* =========================================================
   OPTIONAL MULTILINE TEXT SCHEMA
========================================================= */

function createOptionalMultilineTextSchema(
    maxLength,
    label,
) {
    return z.preprocess(
        normalizeOptionalText,

        z
            .string()
            .trim()
            .max(
                maxLength,
                `${label} must not exceed ${maxLength} characters.`,
            )
            .refine(
                (value) =>
                    !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/
                        .test(value),

                `${label} contains unsupported characters.`,
            )
            .optional(),
    );
}

/* =========================================================
   UNSIGNED BIGINT IDENTIFIERS

   IDs remain strings to avoid
   JavaScript integer precision loss.
========================================================= */

const unsignedBigIntStringSchema =
    z
        .string()
        .regex(
            /^[1-9]\d{0,19}$/,

            'A valid positive identifier is required.',
        )
        .refine(
            (value) => {
                if (
                    !/^[1-9]\d{0,19}$/.test(value)
                ) {
                    return false;
                }

                return (
                    BigInt(value)
                    <= BigInt(
                        CHECKOUT_VALIDATION_LIMITS
                            .MAX_UNSIGNED_BIGINT,
                    )
                );
            },

            'The identifier exceeds supported limits.',
        );

export const checkoutIdentifierSchema =
    z.preprocess(
        normalizeIdentifierInput,

        unsignedBigIntStringSchema,
    );

export const optionalCheckoutIdentifierSchema =
    z.preprocess(
        normalizeOptionalIdentifierInput,

        unsignedBigIntStringSchema.optional(),
    );

/* =========================================================
   CART IDENTIFIER
========================================================= */

export const checkoutCartIdSchema =
    checkoutIdentifierSchema;

/* =========================================================
   ORDER IDENTIFIER
========================================================= */

export const checkoutOrderIdSchema =
    checkoutIdentifierSchema;

/* =========================================================
   DELIVERY METHOD IDENTIFIER
========================================================= */

export const checkoutDeliveryMethodIdSchema =
    checkoutIdentifierSchema;

/* =========================================================
   SAVED ADDRESS IDENTIFIER

   Syntax validation does not establish
   ownership of a saved address.
========================================================= */

export const checkoutAddressIdSchema =
    checkoutIdentifierSchema;

/* =========================================================
   OPAQUE REFERENCE IDENTIFIERS

   Quotation IDs, legal versions and
   pickup point references may use
   non-numeric public identifiers.

   They must subsequently be verified
   against authoritative server records.
========================================================= */

function createReferenceSchema(
    maxLength,
    label,
) {
    return z.preprocess(
        normalizeIdentifierInput,

        z
            .string()
            .min(
                1,
                `${label} is required.`,
            )
            .max(
                maxLength,
                `${label} exceeds supported limits.`,
            )
            .regex(
                /^[A-Za-z0-9][A-Za-z0-9._-]*$/,

                `${label} is invalid.`,
            ),
    );
}

export const checkoutQuoteIdSchema =
    createReferenceSchema(
        CHECKOUT_VALIDATION_LIMITS
            .MAX_QUOTE_ID_LENGTH,

        'Checkout quotation',
    );

export const checkoutPickupPointIdSchema =
    createReferenceSchema(
        100,

        'Pickup point',
    );

export const checkoutLegalVersionSchema =
    createReferenceSchema(
        CHECKOUT_VALIDATION_LIMITS
            .MAX_LEGAL_VERSION_LENGTH,

        'Legal document version',
    );

/* =========================================================
   ORDER NUMBER
========================================================= */

export const checkoutOrderNumberSchema =
    z
        .string()
        .trim()
        .min(
            1,

            'An order number is required.',
        )
        .max(
            CHECKOUT_VALIDATION_LIMITS
                .MAX_ORDER_NUMBER_LENGTH,
        )
        .regex(
            /^[A-Za-z0-9_-]+$/,

            'The order number is invalid.',
        );

/* =========================================================
   CURRENCY SCHEMA
========================================================= */

export const checkoutCurrencySchema =
    z.preprocess(
        normalizeUppercaseText,

        z
            .string()
            .regex(
                /^[A-Z]{3}$/,

                'A valid currency code is required.',
            ),
    );

export const optionalCheckoutCurrencySchema =
    z.preprocess(
        (value) => {
            const normalized =
                normalizeOptionalText(value);

            return normalizeUppercaseText(
                normalized,
            );
        },

        z
            .string()
            .regex(
                /^[A-Z]{3}$/,

                'A valid currency code is required.',
            )
            .optional(),
    );

/* =========================================================
   COUNTRY SCHEMA

   The current frontend checkout
   supports Kenya.

   Backend configuration must also
   permit the selected country.
========================================================= */

export const checkoutCountrySchema =
    z.preprocess(
        (value) => {
            const normalized =
                normalizeOptionalText(value);

            return normalizeUppercaseText(
                normalized
                ?? CHECKOUT_VALIDATION_LIMITS
                    .DEFAULT_COUNTRY_CODE,
            );
        },

        z
            .string()
            .regex(
                /^[A-Z]{2}$/,

                'A valid country code is required.',
            )
            .refine(
                (country) =>
                    country === 'KE'
                    && country ===
                    shippingConfig.country,

                'The selected country is not supported by checkout.',
            ),
    );

/* =========================================================
   EMAIL SCHEMA
========================================================= */

export const checkoutEmailSchema =
    z
        .string()
        .trim()
        .max(
            CHECKOUT_VALIDATION_LIMITS
                .MAX_EMAIL_LENGTH,

            'The email address is too long.',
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

   Accept formatted phone numbers
   and normalize them to digits
   with an optional leading plus.

   Empty phone numbers remain optional
   under the current frontend contract.
========================================================= */

export const checkoutPhoneSchema =
    z.preprocess(
        normalizePhoneInput,

        z
            .string()
            .regex(
                /^\+?[0-9]{7,15}$/,

                'Enter a valid phone number.',
            )
            .optional(),
    );

/* =========================================================
   CUSTOMER CONTACT SCHEMA

   Frontend contract:
   {
       firstName,
       lastName,
       email,
       phone
   }

   Do not accept customerId, account
   status or authentication claims.
========================================================= */

export const checkoutCustomerSchema =
    z
        .object({
            firstName:
                createRequiredTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_FIRST_NAME_LENGTH,

                    'First name',
                ),

            lastName:
                createRequiredTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_LAST_NAME_LENGTH,

                    'Last name',
                ),

            email:
                checkoutEmailSchema,

            phone:
                checkoutPhoneSchema,
        })
        .strict();

/* =========================================================
   DESTINATION SCHEMA

   Used for delivery method discovery.

   County, city and area may be omitted
   while the customer is still selecting
   a destination.
========================================================= */

export const checkoutDestinationSchema =
    z
        .object({
            country:
                checkoutCountrySchema,

            county:
                createOptionalTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_COUNTY_LENGTH,

                    'County',
                ),

            city:
                createOptionalTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_CITY_LENGTH,

                    'Town or city',
                ),

            area:
                createOptionalTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_AREA_LENGTH,

                    'Area',
                ),

            postalCode:
                createOptionalTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_POSTAL_CODE_LENGTH,

                    'Postal code',
                ),
        })
        .strict();

/* =========================================================
   STRUCTURED CHECKOUT ADDRESS

   Matches the frontend's normalized
   delivery and billing address fields.

   The optional id is a reference only.
   It does not establish saved address
   ownership.
========================================================= */

export const checkoutAddressSchema =
    z
        .object({
            id:
                optionalCheckoutIdentifierSchema,

            firstName:
                createOptionalTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_FIRST_NAME_LENGTH,

                    'Recipient first name',
                ),

            lastName:
                createOptionalTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_LAST_NAME_LENGTH,

                    'Recipient last name',
                ),

            phone:
                checkoutPhoneSchema,

            country:
                checkoutCountrySchema,

            county:
                createRequiredTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_COUNTY_LENGTH,

                    'County',
                ),

            city:
                createRequiredTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_CITY_LENGTH,

                    'Town or city',
                ),

            area:
                createOptionalTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_AREA_LENGTH,

                    'Area',
                ),

            addressLine1:
                createRequiredTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_ADDRESS_LINE_LENGTH,

                    'Address line one',
                ),

            addressLine2:
                createOptionalTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_ADDRESS_LINE_LENGTH,

                    'Address line two',
                ),

            postalCode:
                createOptionalTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_POSTAL_CODE_LENGTH,

                    'Postal code',
                ),

            landmark:
                createOptionalTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_LANDMARK_LENGTH,

                    'Landmark',
                ),

            notes:
                createOptionalMultilineTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_DELIVERY_NOTES_LENGTH,

                    'Delivery instructions',
                ),
        })
        .strict();

/* =========================================================
   DELIVERY AND BILLING ADDRESS SCHEMAS
========================================================= */

export const checkoutDeliveryAddressSchema =
    checkoutAddressSchema;

export const checkoutBillingAddressSchema =
    checkoutAddressSchema;

/* =========================================================
   COUPON CODE SCHEMA

   The frontend permits up to 64
   characters, but the database
   column supports only 50.

   Use the smaller configured and
   database-supported limit.
========================================================= */

export const checkoutCouponCodeSchema =
    z.preprocess(
        normalizeUppercaseText,

        z
            .string()
            .min(
                1,

                'A coupon code is required.',
            )
            .max(
                CHECKOUT_VALIDATION_LIMITS
                    .MAX_COUPON_CODE_LENGTH,

                'The coupon code is too long.',
            )
            .regex(
                /^[A-Z0-9_-]+$/,

                'Enter a valid coupon code.',
            ),
    );

/* =========================================================
   OPTIONAL COUPON CODE

   undefined:
       Use the cart's existing selection.

   null:
       Explicitly request no coupon.

   string:
       Validate the supplied coupon.
========================================================= */

export const optionalCheckoutCouponCodeSchema =
    z.preprocess(
        (value) => {
            if (value === null) {
                return null;
            }

            return normalizeOptionalText(value);
        },

        checkoutCouponCodeSchema
            .nullable()
            .optional(),
    );

/* =========================================================
   DELIVERY METHOD CODE
========================================================= */

export const checkoutDeliveryMethodCodeSchema =
    z
        .string()
        .trim()
        .min(
            1,

            'A delivery method code is required.',
        )
        .max(
            CHECKOUT_VALIDATION_LIMITS
                .MAX_DELIVERY_CODE_LENGTH,
        )
        .regex(
            /^[A-Za-z0-9_-]+$/,

            'The delivery method code is invalid.',
        );

/* =========================================================
   PAYMENT METHOD SCHEMA

   This validates syntax only.

   Actual availability is checked
   separately using server configuration.

   Never accept payment credentials,
   card numbers, CVVs or PINs here.
========================================================= */

export const checkoutPaymentMethodSchema =
    z
        .string()
        .trim()
        .min(
            1,

            'Select a payment method.',
        )
        .max(
            CHECKOUT_VALIDATION_LIMITS
                .MAX_PAYMENT_METHOD_LENGTH,

            'The payment method identifier is too long.',
        )
        .regex(
            /^[a-z0-9_-]+$/,

            'Select a valid payment method.',
        );

/* =========================================================
   EXPECTED TOTAL NORMALIZATION

   DECIMAL(12,2) database limit:
   9,999,999,999.99

   Expected totals are comparison
   values only. They never determine
   authoritative checkout pricing.
========================================================= */

function normalizeExpectedMoneyInput(value) {
    if (typeof value === 'number') {
        if (
            !Number.isFinite(value)
            || value < 0
        ) {
            return value;
        }

        return String(value);
    }

    if (typeof value === 'string') {
        return value.trim();
    }

    return value;
}

export const checkoutExpectedTotalSchema =
    z.preprocess(
        normalizeExpectedMoneyInput,

        z
            .string()
            .regex(
                /^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/,

                'Enter a valid amount with no more than two decimal places.',
            )
            .transform((value) => {
                const [
                    whole,
                    fraction = '',
                ] = value.split('.');

                return (
                    `${whole}.`
                    + fraction.padEnd(2, '0')
                );
            }),
    );

/* =========================================================
   EXPECTED PRICING SCHEMA

   Both expectedTotal and expectedCurrency
   are required when using this optional
   price comparison mechanism.
========================================================= */

export const checkoutExpectedPricingSchema =
    z
        .object({
            expectedTotal:
                checkoutExpectedTotalSchema,

            expectedCurrency:
                checkoutCurrencySchema,
        })
        .strict();

/* =========================================================
   IDEMPOTENCY KEY

   Compatible with:
   sue-order-{UUID}

   This schema validates format only.
   Persistent replay protection must
   be implemented separately.
========================================================= */

export const checkoutIdempotencyKeySchema =
    z
        .string()
        .trim()
        .min(
            CHECKOUT_VALIDATION_LIMITS
                .MIN_IDEMPOTENCY_KEY_LENGTH,

            'The idempotency key is too short.',
        )
        .max(
            CHECKOUT_VALIDATION_LIMITS
                .MAX_IDEMPOTENCY_KEY_LENGTH,

            'The idempotency key is too long.',
        )
        .regex(
            /^[A-Za-z0-9_-]+$/,

            'The idempotency key is invalid.',
        );

/* =========================================================
   CONSENT SCHEMAS

   Do not coerce strings such as
   "true", "yes" or "1" into consent.

   Explicit boolean acceptance is
   required by the current frontend.
========================================================= */

export const checkoutAcceptedTermsSchema =
    z.literal(true, {
        message:
            'The checkout terms must be accepted.',
    });

export const checkoutAcceptedPrivacyPolicySchema =
    z.literal(true, {
        message:
            'The privacy policy must be accepted.',
    });

export const checkoutConsentSchema =
    z
        .object({
            acceptedTerms:
                checkoutAcceptedTermsSchema,

            acceptedPrivacyPolicy:
                checkoutAcceptedPrivacyPolicySchema,

            termsVersion:
                checkoutLegalVersionSchema
                    .optional(),

            privacyPolicyVersion:
                checkoutLegalVersionSchema
                    .optional(),
        })
        .strict();

/* =========================================================
   CUSTOMER NOTES
========================================================= */

export const checkoutOrderNotesSchema =
    createOptionalMultilineTextSchema(
        CHECKOUT_VALIDATION_LIMITS
            .MAX_ORDER_NOTES_LENGTH,

        'Order notes',
    );

/* =========================================================
   EMPTY REQUEST SCHEMAS

   Reject unexpected request fields.
========================================================= */

export const emptyCheckoutParamsSchema =
    z.object({}).strict();

export const emptyCheckoutQuerySchema =
    z.object({}).strict();

export const emptyCheckoutBodySchema =
    z.object({}).strict();

/* =========================================================
   DELIVERY SELECTION REFINEMENT
========================================================= */

function refineDeliverySelection(
    data,
    context,
    {
        required = false,
    } = {},
) {
    const hasId =
        data.deliveryMethodId !== undefined
        && data.deliveryMethodId !== null;

    const hasCode =
        data.deliveryMethodCode !== undefined
        && data.deliveryMethodCode !== null;

    if (hasId && hasCode) {
        addValidationIssue(
            context,

            ['deliveryMethodCode'],

            'Provide either a delivery method ID or code, not both.',
        );
    }

    if (
        required
        && !hasId
        && !hasCode
    ) {
        addValidationIssue(
            context,

            ['deliveryMethodId'],

            'Select a delivery or pickup method.',
        );
    }
}

/* =========================================================
   DELIVERY SELECTION SCHEMA
========================================================= */

export const checkoutDeliverySelectionSchema =
    z
        .object({
            deliveryMethodId:
                optionalCheckoutIdentifierSchema,

            deliveryMethodCode:
                checkoutDeliveryMethodCodeSchema
                    .optional(),

            pickupPointId:
                checkoutPickupPointIdSchema
                    .optional(),
        })
        .strict()
        .superRefine(
            (data, context) => {
                refineDeliverySelection(
                    data,
                    context,
                    {
                        required: true,
                    },
                );
            },
        );

/* =========================================================
   1. GET /checkout/config
========================================================= */

export const getCheckoutConfigQuerySchema =
    z.object({}).strict();

/* =========================================================
   2. GET /checkout/delivery-methods

   Existing frontend query:
   - country
   - county
   - city
   - area

   Currency and postalCode are
   supported as optional extensions.
========================================================= */

export const getCheckoutDeliveryMethodsQuerySchema =
    z
        .object({
            country:
                checkoutCountrySchema,

            county:
                createOptionalTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_COUNTY_LENGTH,

                    'County',
                ),

            city:
                createOptionalTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_CITY_LENGTH,

                    'Town or city',
                ),

            area:
                createOptionalTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_AREA_LENGTH,

                    'Area',
                ),

            postalCode:
                createOptionalTextSchema(
                    CHECKOUT_VALIDATION_LIMITS
                        .MAX_POSTAL_CODE_LENGTH,

                    'Postal code',
                ),

            currency:
                optionalCheckoutCurrencySchema,
        })
        .strict();

/* =========================================================
   3. POST /checkout/quote

   Existing frontend payload:
   {
       cartId,
       deliveryMethodId?,
       deliveryAddress?,
       pickupPointId?,
       couponCode?
   }

   A quote does not create an order,
   reserve stock or redeem a coupon.
========================================================= */

export const getCheckoutQuoteBodySchema =
    z
        .object({
            cartId:
                checkoutCartIdSchema,

            deliveryMethodId:
                optionalCheckoutIdentifierSchema,

            deliveryMethodCode:
                checkoutDeliveryMethodCodeSchema
                    .optional(),

            deliveryAddress:
                checkoutDeliveryAddressSchema
                    .optional(),

            pickupPointId:
                checkoutPickupPointIdSchema
                    .optional(),

            couponCode:
                optionalCheckoutCouponCodeSchema,
        })
        .strict()
        .superRefine(
            (data, context) => {
                refineDeliverySelection(
                    data,
                    context,
                );

                /*
                 * Delivery selection may
                 * already exist on the cart.
                 *
                 * The service resolves the
                 * selected method and checks
                 * whether pickupPointId is
                 * appropriate for that method.
                 */
            },
        );

/* =========================================================
   4. POST /checkout/coupons/validate

   The frontend sends "code".

   The repository expects "couponCode".

   Support both names while rejecting
   conflicting values.
========================================================= */

export const validateCheckoutCouponBodySchema =
    z
        .object({
            cartId:
                checkoutCartIdSchema,

            code:
                checkoutCouponCodeSchema
                    .optional(),

            couponCode:
                checkoutCouponCodeSchema
                    .optional(),
        })
        .strict()
        .superRefine(
            (data, context) => {
                if (
                    data.code === undefined
                    && data.couponCode === undefined
                ) {
                    addValidationIssue(
                        context,

                        ['code'],

                        'A coupon code is required.',
                    );
                }

                if (
                    data.code !== undefined
                    && data.couponCode !== undefined
                    && data.code !== data.couponCode
                ) {
                    addValidationIssue(
                        context,

                        ['couponCode'],

                        'Conflicting coupon codes were supplied.',
                    );
                }
            },
        )
        .transform((data) => ({
            cartId:
                data.cartId,

            couponCode:
                data.couponCode
                ?? data.code,
        }));

/* =========================================================
   5. POST /checkout/confirmation

   Existing frontend payload:
   {
       orderId
   }

   Also supports an order number.

   An order identifier is not proof
   of ownership or successful payment.
========================================================= */

export const getCheckoutConfirmationBodySchema =
    z
        .object({
            orderId:
                optionalCheckoutIdentifierSchema,

            orderNumber:
                checkoutOrderNumberSchema
                    .optional(),
        })
        .strict()
        .superRefine(
            (data, context) => {
                const hasId =
                    data.orderId !== undefined;

                const hasNumber =
                    data.orderNumber !== undefined;

                if (hasId === hasNumber) {
                    addValidationIssue(
                        context,

                        ['orderId'],

                        'Provide exactly one order identifier.',
                    );
                }
            },
        );

/* =========================================================
   SHARED ORDER CREATION VALIDATION

   POST /orders

   This schema is exported for the
   upcoming Orders module.

   Frontend contract:
   {
       cartId,
       quoteId,
       customer,
       guestCheckout,
       deliveryMethodId,
       deliveryAddress?,
       billingAddress?,
       pickupPointId?,
       paymentMethod,
       acceptedTerms,
       acceptedPrivacyPolicy,
       notes?,
       termsVersion?,
       privacyPolicyVersion?
   }

   Optional extensions:
   - deliveryMethodCode
   - expectedTotal
   - expectedCurrency
   - couponCode

   Idempotency is supplied through
   the Idempotency-Key HTTP header.
========================================================= */

export const createCheckoutOrderBodySchema =
    z
        .object({
            cartId:
                checkoutCartIdSchema,

            quoteId:
                checkoutQuoteIdSchema,

            customer:
                checkoutCustomerSchema,

            guestCheckout:
                z.boolean().default(false),

            deliveryMethodId:
                optionalCheckoutIdentifierSchema,

            deliveryMethodCode:
                checkoutDeliveryMethodCodeSchema
                    .optional(),

            deliveryAddress:
                checkoutDeliveryAddressSchema
                    .optional(),

            billingAddress:
                checkoutBillingAddressSchema
                    .optional(),

            pickupPointId:
                checkoutPickupPointIdSchema
                    .optional(),

            couponCode:
                optionalCheckoutCouponCodeSchema,

            paymentMethod:
                checkoutPaymentMethodSchema,

            acceptedTerms:
                checkoutAcceptedTermsSchema,

            acceptedPrivacyPolicy:
                checkoutAcceptedPrivacyPolicySchema,

            termsVersion:
                checkoutLegalVersionSchema
                    .optional(),

            privacyPolicyVersion:
                checkoutLegalVersionSchema
                    .optional(),

            expectedTotal:
                checkoutExpectedTotalSchema
                    .optional(),

            expectedCurrency:
                checkoutCurrencySchema
                    .optional(),

            notes:
                checkoutOrderNotesSchema,
        })
        .strict()
        .superRefine(
            (data, context) => {
                refineDeliverySelection(
                    data,
                    context,
                    {
                        required: true,
                    },
                );

                const hasExpectedTotal =
                    data.expectedTotal !== undefined;

                const hasExpectedCurrency =
                    data.expectedCurrency !== undefined;

                if (
                    hasExpectedTotal
                    !== hasExpectedCurrency
                ) {
                    addValidationIssue(
                        context,

                        [
                            hasExpectedTotal
                                ? 'expectedCurrency'
                                : 'expectedTotal',
                        ],

                        'Expected total and expected currency must be supplied together.',
                    );
                }

                /*
                 * Do not infer whether a
                 * delivery address is required
                 * from pickupPointId alone.
                 *
                 * The service must first load
                 * the authoritative delivery
                 * method and determine whether
                 * it is delivery or pickup.
                 *
                 * The same service must resolve
                 * and verify the quotation.
                 */
            },
        );

/* =========================================================
   ORDER CREATION SCHEMA ALIAS
========================================================= */

export const createOrderBodySchema =
    createCheckoutOrderBodySchema;

/* =========================================================
   REQUEST HEADER SCHEMAS

   Validate selected headers only.

   Authentication cookies and CSRF
   tokens belong to their respective
   middleware.
========================================================= */

export const checkoutIdempotencyHeadersSchema =
    z
        .object({
            'idempotency-key':
                checkoutIdempotencyKeySchema,
        })
        .strict();

export const optionalCheckoutIdempotencyHeadersSchema =
    z
        .object({
            'idempotency-key':
                checkoutIdempotencyKeySchema
                    .optional(),
        })
        .strict();

/* =========================================================
   REQUEST SCHEMA FACTORY

   Match the existing Cart module's
   params/query/body validation pattern.
========================================================= */

function createCheckoutRequestSchema({
    params =
    emptyCheckoutParamsSchema,

    query =
    emptyCheckoutQuerySchema,

    body =
    emptyCheckoutBodySchema,

    headers = null,
} = {}) {
    const shape = {
        params:
            params.default({}),

        query:
            query.default({}),

        body,
    };

    if (headers !== null) {
        shape.headers = headers;
    }

    return z.object(shape).strict();
}

/* =========================================================
   COMPLETE ENDPOINT REQUEST SCHEMAS
========================================================= */

/*
 * 1. GET /checkout/config
 */

export const getCheckoutConfigRequestSchema =
    createCheckoutRequestSchema({
        query:
            getCheckoutConfigQuerySchema,
    });

/*
 * 2. GET /checkout/delivery-methods
 */

export const getCheckoutDeliveryMethodsRequestSchema =
    createCheckoutRequestSchema({
        query:
            getCheckoutDeliveryMethodsQuerySchema,
    });

/*
 * 3. POST /checkout/quote
 */

export const getCheckoutQuoteRequestSchema =
    createCheckoutRequestSchema({
        body:
            getCheckoutQuoteBodySchema,
    });

/*
 * 4. POST /checkout/coupons/validate
 */

export const validateCheckoutCouponRequestSchema =
    createCheckoutRequestSchema({
        body:
            validateCheckoutCouponBodySchema,
    });

/*
 * 5. POST /checkout/confirmation
 */

export const getCheckoutConfirmationRequestSchema =
    createCheckoutRequestSchema({
        body:
            getCheckoutConfirmationBodySchema,
    });

/*
 * Shared: POST /orders
 */

export const createCheckoutOrderRequestSchema =
    createCheckoutRequestSchema({
        body:
            createCheckoutOrderBodySchema,

        headers:
            checkoutIdempotencyHeadersSchema,
    });

export const createOrderRequestSchema =
    createCheckoutOrderRequestSchema;

/* =========================================================
   FORMAT VALIDATION ISSUES

   Do not include raw submitted values,
   payment credentials, authentication
   tokens or complete request bodies.
========================================================= */

export function formatCheckoutValidationIssues(
    error,
) {
    const issues =
        Array.isArray(error?.issues)
            ? error.issues
            : [];

    return issues.map((issue) => {
        const path =
            Array.isArray(issue.path)
                ? issue.path.map(String)
                : [];

        const code =
            issue.code
            ?? 'invalid_value';

        /*
         * Unknown property names can
         * contain arbitrary user input.
         * Avoid reflecting them.
         */

        const message =
            code === 'unrecognized_keys'
                ? 'Unsupported request fields were supplied.'
                : issue.message
                ?? 'Invalid checkout value.';

        return {
            field:
                path.join('.')
                || 'request',

            path,

            code,

            message,
        };
    });
}

/* =========================================================
   GENERIC SCHEMA PARSER
========================================================= */

export function parseCheckoutSchema(
    schema,
    value,
    {
        message =
        'The checkout request contains invalid information.',

        code =
        CHECKOUT_VALIDATION_ERROR_CODES
            .VALIDATION_FAILED,

        statusCode = 422,
    } = {},
) {
    const result =
        schema.safeParse(value);

    if (!result.success) {
        throw new CheckoutValidationError(
            message,

            code,

            formatCheckoutValidationIssues(
                result.error,
            ),

            statusCode,
        );
    }

    return result.data;
}

/* =========================================================
   IDEMPOTENCY HEADER EXTRACTION

   Express normally lowercases
   incoming header names.

   Reject duplicate keys rather than
   choosing an arbitrary value.

   rawHeaders is inspected when
   available to detect repeated
   HTTP header occurrences.
========================================================= */

export function extractCheckoutIdempotencyHeader(
    headers = {},
    rawHeaders = undefined,
) {
    if (
        !headers
        || typeof headers !== 'object'
        || Array.isArray(headers)
    ) {
        throw new CheckoutValidationError(
            'Invalid request headers.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .INVALID_IDEMPOTENCY_KEY,
        );
    }

    const matchingEntries =
        Object.entries(headers)
            .filter(([name]) =>
                name.toLowerCase()
                === 'idempotency-key',
            );

    if (matchingEntries.length > 1) {
        throw new CheckoutValidationError(
            'Multiple idempotency keys are not permitted.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .INVALID_IDEMPOTENCY_KEY,
        );
    }

    if (Array.isArray(rawHeaders)) {
        let occurrences = 0;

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
                occurrences += 1;
            }
        }

        if (occurrences > 1) {
            throw new CheckoutValidationError(
                'Multiple idempotency keys are not permitted.',

                CHECKOUT_VALIDATION_ERROR_CODES
                    .INVALID_IDEMPOTENCY_KEY,
            );
        }
    }

    const value =
        matchingEntries[0]?.[1];

    if (value === undefined) {
        return undefined;
    }

    if (
        typeof value !== 'string'
        || value.includes(',')
    ) {
        throw new CheckoutValidationError(
            'The idempotency key is invalid.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .INVALID_IDEMPOTENCY_KEY,
        );
    }

    return value;
}

/* =========================================================
   IDEMPOTENCY KEY VALIDATOR
========================================================= */

export function validateCheckoutIdempotencyKey(
    headers = {},
    {
        required = true,

        rawHeaders = undefined,
    } = {},
) {
    const value =
        extractCheckoutIdempotencyHeader(
            headers,

            rawHeaders,
        );

    if (value === undefined) {
        if (!required) {
            return undefined;
        }

        throw new CheckoutValidationError(
            'An idempotency key is required.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .IDEMPOTENCY_KEY_REQUIRED,

            [
                {
                    field:
                        'headers.idempotency-key',

                    path: [
                        'headers',
                        'idempotency-key',
                    ],

                    code:
                        'required',

                    message:
                        'Supply an Idempotency-Key header.',
                },
            ],
        );
    }

    return parseCheckoutSchema(
        checkoutIdempotencyKeySchema,

        value,

        {
            message:
                'The idempotency key is invalid.',

            code:
                CHECKOUT_VALIDATION_ERROR_CODES
                    .INVALID_IDEMPOTENCY_KEY,
        },
    );
}

/* =========================================================
   REQUEST EXTRACTION

   Accept an Express request or a
   plain request-shaped object.

   Do not modify req.query directly.
   Express 5 may expose it through
   a getter.
========================================================= */

function extractCheckoutRequest(
    request = {},
    {
        includeIdempotency = false,
    } = {},
) {
    if (
        !request
        || typeof request !== 'object'
        || Array.isArray(request)
    ) {
        throw new CheckoutValidationError(
            'The checkout request is invalid.',
        );
    }

    const extracted = {
        params:
            request.params === undefined
                ? {}
                : request.params,

        query:
            request.query === undefined
                ? {}
                : request.query,

        body:
            request.body === undefined
                ? {}
                : request.body,
    };

    if (includeIdempotency) {
        const idempotencyKey =
            validateCheckoutIdempotencyKey(
                request.headers,

                {
                    required: true,

                    rawHeaders:
                        request.rawHeaders,
                },
            );

        extracted.headers = {
            'idempotency-key':
                idempotencyKey,
        };
    }

    return extracted;
}

/* =========================================================
   INDIVIDUAL FIELD VALIDATORS
========================================================= */

export function validateCheckoutIdentifier(
    value,
) {
    return parseCheckoutSchema(
        checkoutIdentifierSchema,

        value,

        {
            code:
                CHECKOUT_VALIDATION_ERROR_CODES
                    .INVALID_IDENTIFIER,
        },
    );
}

export function validateCheckoutCustomer(
    value,
) {
    return parseCheckoutSchema(
        checkoutCustomerSchema,

        value,

        {
            message:
                'Please review your customer information.',

            code:
                CHECKOUT_VALIDATION_ERROR_CODES
                    .INVALID_CUSTOMER,
        },
    );
}

export function validateCheckoutAddress(
    value,
) {
    return parseCheckoutSchema(
        checkoutAddressSchema,

        value,

        {
            message:
                'Please review your checkout address.',

            code:
                CHECKOUT_VALIDATION_ERROR_CODES
                    .INVALID_ADDRESS,
        },
    );
}

export function validateCheckoutDeliveryAddress(
    value,
) {
    return validateCheckoutAddress(value);
}

export function validateCheckoutBillingAddress(
    value,
) {
    return validateCheckoutAddress(value);
}

export function validateCheckoutDestination(
    value,
) {
    return parseCheckoutSchema(
        checkoutDestinationSchema,

        value,
    );
}

export function validateCheckoutDeliverySelection(
    value,
) {
    return parseCheckoutSchema(
        checkoutDeliverySelectionSchema,

        value,

        {
            code:
                CHECKOUT_VALIDATION_ERROR_CODES
                    .INVALID_DELIVERY_METHOD,
        },
    );
}

export function validateCheckoutCouponCode(
    value,
) {
    return parseCheckoutSchema(
        checkoutCouponCodeSchema,

        value,

        {
            code:
                CHECKOUT_VALIDATION_ERROR_CODES
                    .INVALID_COUPON_CODE,
        },
    );
}

export function validateCheckoutPaymentMethod(
    value,
) {
    return parseCheckoutSchema(
        checkoutPaymentMethodSchema,

        value,

        {
            code:
                CHECKOUT_VALIDATION_ERROR_CODES
                    .INVALID_PAYMENT_METHOD,
        },
    );
}

export function validateCheckoutQuoteId(
    value,
) {
    return parseCheckoutSchema(
        checkoutQuoteIdSchema,

        value,

        {
            code:
                CHECKOUT_VALIDATION_ERROR_CODES
                    .INVALID_QUOTE,
        },
    );
}

export function validateCheckoutExpectedPricing(
    value,
) {
    return parseCheckoutSchema(
        checkoutExpectedPricingSchema,

        value,

        {
            code:
                CHECKOUT_VALIDATION_ERROR_CODES
                    .INVALID_EXPECTED_TOTAL,
        },
    );
}

export function validateCheckoutConsent(
    value,
) {
    return parseCheckoutSchema(
        checkoutConsentSchema,

        value,

        {
            code:
                CHECKOUT_VALIDATION_ERROR_CODES
                    .CONSENT_REQUIRED,
        },
    );
}

/* =========================================================
   ENDPOINT QUERY AND BODY VALIDATORS
========================================================= */

export function validateGetCheckoutConfigQuery(
    query = {},
) {
    return parseCheckoutSchema(
        getCheckoutConfigQuerySchema,

        query,
    );
}

export function validateGetCheckoutDeliveryMethodsQuery(
    query = {},
) {
    return parseCheckoutSchema(
        getCheckoutDeliveryMethodsQuerySchema,

        query,
    );
}

export function validateGetCheckoutQuoteBody(
    body,
) {
    return parseCheckoutSchema(
        getCheckoutQuoteBodySchema,

        body,
    );
}

export function validateCheckoutCouponBody(
    body,
) {
    return parseCheckoutSchema(
        validateCheckoutCouponBodySchema,

        body,
    );
}

export function validateGetCheckoutConfirmationBody(
    body,
) {
    return parseCheckoutSchema(
        getCheckoutConfirmationBodySchema,

        body,
    );
}

export function validateCreateCheckoutOrderBody(
    body,
) {
    return parseCheckoutSchema(
        createCheckoutOrderBodySchema,

        body,
    );
}

export const validateCreateOrderBody =
    validateCreateCheckoutOrderBody;

/* =========================================================
   COMPLETE REQUEST VALIDATORS
========================================================= */

/*
 * GET /checkout/config
 */

export function validateGetCheckoutConfigRequest(
    request,
) {
    return parseCheckoutSchema(
        getCheckoutConfigRequestSchema,

        extractCheckoutRequest(request),
    );
}

/*
 * GET /checkout/delivery-methods
 */

export function validateGetCheckoutDeliveryMethodsRequest(
    request,
) {
    return parseCheckoutSchema(
        getCheckoutDeliveryMethodsRequestSchema,

        extractCheckoutRequest(request),
    );
}

/*
 * POST /checkout/quote
 */

export function validateGetCheckoutQuoteRequest(
    request,
) {
    return parseCheckoutSchema(
        getCheckoutQuoteRequestSchema,

        extractCheckoutRequest(request),
    );
}

/*
 * POST /checkout/coupons/validate
 */

export function validateCheckoutCouponRequest(
    request,
) {
    return parseCheckoutSchema(
        validateCheckoutCouponRequestSchema,

        extractCheckoutRequest(request),
    );
}

/*
 * POST /checkout/confirmation
 */

export function validateGetCheckoutConfirmationRequest(
    request,
) {
    return parseCheckoutSchema(
        getCheckoutConfirmationRequestSchema,

        extractCheckoutRequest(request),
    );
}

/*
 * POST /orders
 */

export function validateCreateCheckoutOrderRequest(
    request,
) {
    const parsed =
        parseCheckoutSchema(
            createCheckoutOrderRequestSchema,

            extractCheckoutRequest(
                request,

                {
                    includeIdempotency: true,
                },
            ),
        );

    return {
        ...parsed,

        idempotencyKey:
            parsed.headers[
                'idempotency-key'
            ],
    };
}

export const validateCreateOrderRequest =
    validateCreateCheckoutOrderRequest;

/* =========================================================
   CHECKOUT FEATURE GUARD

   Keep feature availability separate
   from structural request validation.

   The configuration endpoint must
   remain capable of reporting that
   checkout is disabled.
========================================================= */

export function assertCheckoutValidationEnabled() {
    if (!checkoutConfig.enabled) {
        throw new CheckoutValidationError(
            'Checkout is currently unavailable.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .CHECKOUT_DISABLED,

            [],

            503,
        );
    }
}

/* =========================================================
   ORDER CREATION FEATURE GUARD
========================================================= */

export function assertOrderCreationValidationEnabled() {
    assertCheckoutValidationEnabled();

    if (
        !ordersConfig.enabled
        || !ordersConfig.creationEnabled
    ) {
        throw new CheckoutValidationError(
            'Order creation is currently unavailable.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .ORDER_CREATION_DISABLED,

            [],

            503,
        );
    }
}

/* =========================================================
   COUPON FEATURE GUARD
========================================================= */

export function assertCheckoutCouponsEnabled() {
    if (!couponsConfig.enabled) {
        throw new CheckoutValidationError(
            'Coupons are currently unavailable.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .COUPONS_DISABLED,

            [],

            503,
        );
    }
}

/* =========================================================
   SHIPPING FEATURE GUARD
========================================================= */

export function assertCheckoutShippingEnabled() {
    if (!shippingConfig.enabled) {
        throw new CheckoutValidationError(
            'Shipping is currently unavailable.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .SHIPPING_DISABLED,

            [],

            503,
        );
    }
}

/* =========================================================
   PICKUP FEATURE GUARD
========================================================= */

export function assertCheckoutPickupEnabled() {
    assertCheckoutShippingEnabled();

    if (
        !shippingConfig.pickupEnabled
        || !shippingConfig.pickupLocation
    ) {
        throw new CheckoutValidationError(
            'Pickup is currently unavailable.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .PICKUP_DISABLED,

            [],

            503,
        );
    }
}

/* =========================================================
   GUEST CHECKOUT POLICY

   trustedVisitor must originate from
   authentication middleware.

   Never construct it using values
   supplied by the request body.
========================================================= */

export function assertCheckoutGuestPolicy(
    {
        guestCheckout,
    },

    trustedVisitor,
) {
    if (
        !trustedVisitor
        || typeof trustedVisitor !== 'object'
    ) {
        throw new CheckoutValidationError(
            'A verified checkout visitor is required.',

            'CHECKOUT_VISITOR_REQUIRED',

            [],

            401,
        );
    }

    const isAuthenticatedCustomer =
        trustedVisitor.authenticated === true
        && trustedVisitor.customerId !== null
        && trustedVisitor.customerId !== undefined
        && trustedVisitor.isGuest === false;

    const isGuest =
        trustedVisitor.authenticated === false
        && trustedVisitor.isGuest === true
        && trustedVisitor.customerId === null;

    if (
        !isAuthenticatedCustomer
        && !isGuest
    ) {
        throw new CheckoutValidationError(
            'The checkout visitor could not be verified.',

            'CHECKOUT_VISITOR_REQUIRED',

            [],

            401,
        );
    }

    if (guestCheckout !== isGuest) {
        throw new CheckoutValidationError(
            'The selected checkout mode does not match the current session.',

            'CHECKOUT_VISITOR_MISMATCH',

            [],

            409,
        );
    }

    if (
        isGuest
        && !checkoutConfig.guestEnabled
    ) {
        throw new CheckoutValidationError(
            'Please sign in before placing an order.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .GUEST_CHECKOUT_DISABLED,

            [],

            401,
        );
    }

    return {
        isGuest,

        isAuthenticatedCustomer,
    };
}

/* =========================================================
   PAYMENT METHOD AVAILABILITY

   Current backend configuration:
   - Live payments disabled
   - M-Pesa disabled
   - Card payments disabled
   - Cash on delivery disabled
   - Sandbox separately configurable

   A syntactically valid method is
   not necessarily an available method.
========================================================= */

export function getAvailableCheckoutPaymentMethods() {
    /*
     * Do not advertise sandbox as an
     * operational checkout method
     * merely because sandbox testing
     * is enabled.
     *
     * The order/payment lifecycle
     * must first be integrated.
     */

    if (!paymentsConfig.enabled) {
        return [];
    }

    if (
        !Array.isArray(
            paymentsConfig.methods,
        )
    ) {
        return [];
    }

    const availableMethods = [];

    for (
        const method
        of paymentsConfig.methods
    ) {
        const parsed =
            checkoutPaymentMethodSchema
                .safeParse(method);

        if (!parsed.success) {
            continue;
        }

        /*
         * The current payments table
         * explicitly permits test
         * payments only.
         *
         * Do not enable real payment
         * methods through configuration
         * alone.
         */

        if (
            parsed.data === 'sandbox'
            && paymentsConfig.sandboxEnabled
        ) {
            availableMethods.push(
                parsed.data,
            );
        }
    }

    return [
        ...new Set(availableMethods),
    ];
}

/* =========================================================
   PAYMENT METHOD POLICY GUARD
========================================================= */

export function assertCheckoutPaymentMethodAvailable(
    value,
) {
    const method =
        validateCheckoutPaymentMethod(
            value,
        );

    if (!paymentsConfig.enabled) {
        throw new CheckoutValidationError(
            'Checkout payments are currently unavailable.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .PAYMENTS_DISABLED,

            [],

            503,
        );
    }

    const availableMethods =
        getAvailableCheckoutPaymentMethods();

    if (
        !availableMethods.includes(method)
    ) {
        throw new CheckoutValidationError(
            'The selected payment method is unavailable.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .PAYMENT_METHOD_UNAVAILABLE,

            [],

            422,
        );
    }

    return method;
}

/* =========================================================
   DELIVERY DESTINATION POLICY

   This function receives an
   authoritative delivery method
   loaded by the repository.

   Never pass a client-supplied
   delivery method object here.
========================================================= */

export function assertCheckoutDeliveryRequirements(
    {
        deliveryAddress,

        pickupPointId,
    },

    deliveryMethod,
) {
    assertCheckoutShippingEnabled();

    if (
        !deliveryMethod
        || deliveryMethod.isActive !== true
        || typeof deliveryMethod.isPickup !== 'boolean'
    ) {
        throw new CheckoutValidationError(
            'The selected delivery method is unavailable.',

            'DELIVERY_METHOD_UNAVAILABLE',

            [],

            409,
        );
    }

    if (deliveryMethod.isPickup) {
        assertCheckoutPickupEnabled();

        if (deliveryAddress !== undefined) {
            throw new CheckoutValidationError(
                'A delivery address must not be supplied for a pickup order.',

                'CONFLICTING_DELIVERY_SELECTION',
            );
        }

        /*
         * A pickupPointId must still be
         * resolved and verified by the
         * service when supplied.
         */

        return {
            isPickup: true,

            requiresDeliveryAddress: false,

            requiresPickupVerification:
                pickupPointId !== undefined,
        };
    }

    if (pickupPointId !== undefined) {
        throw new CheckoutValidationError(
            'A pickup point cannot be used with this delivery method.',

            'CONFLICTING_DELIVERY_SELECTION',
        );
    }

    if (!deliveryAddress) {
        throw new CheckoutValidationError(
            'A delivery address is required.',

            'DELIVERY_ADDRESS_REQUIRED',

            [
                {
                    field:
                        'deliveryAddress',

                    path: [
                        'deliveryAddress',
                    ],

                    code:
                        'required',

                    message:
                        'Provide a valid delivery address.',
                },
            ],
        );
    }

    validateCheckoutDeliveryAddress(
        deliveryAddress,
    );

    return {
        isPickup: false,

        requiresDeliveryAddress: true,

        requiresPickupVerification: false,
    };
}

/* =========================================================
   CHECKOUT CONSENT POLICY

   The frontend requires both terms
   and privacy policy acceptance.

   Retain that requirement even when
   a backend configuration flag is
   less restrictive.

   Version verification and consent
   persistence belong to the service
   and database layers.
========================================================= */

export function assertCheckoutConsentPolicy(
    {
        acceptedTerms,

        acceptedPrivacyPolicy,
    },
) {
    if (
        acceptedTerms !== true
        || acceptedPrivacyPolicy !== true
    ) {
        throw new CheckoutValidationError(
            'The checkout terms and privacy policy must be accepted.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .CONSENT_REQUIRED,
        );
    }

    return true;
}

/* =========================================================
   CUSTOMER CONTACT ADAPTER

   Frontend:
   {
       firstName,
       lastName,
       email,
       phone
   }

   Repository:
   {
       name,
       email,
       phone
   }
========================================================= */

export function toCheckoutRepositoryContact(
    customer,
) {
    const validated =
        validateCheckoutCustomer(
            customer,
        );

    const name = [
        validated.firstName,

        validated.lastName,
    ].join(' ');

    if (
        name.length >
        CHECKOUT_VALIDATION_LIMITS
            .MAX_CUSTOMER_NAME_LENGTH
    ) {
        throw new CheckoutValidationError(
            'The customer name is too long.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .INVALID_CUSTOMER,
        );
    }

    return {
        name,

        email:
            validated.email,

        phone:
            validated.phone ?? null,
    };
}

/* =========================================================
   ADDRESS FLATTENING ADAPTER

   Existing orders table:
   - delivery_address
   - delivery_city
   - delivery_county
   - delivery_country
   - delivery_notes

   Preserve additional address details
   without silently truncating them.

   This is an adapter for the current
   flattened order address schema,
   not a replacement for structured
   address persistence.
========================================================= */

export function toCheckoutRepositoryAddress(
    address,
) {
    const validated =
        validateCheckoutAddress(
            address,
        );

    const addressParts = [
        validated.addressLine1,

        validated.addressLine2,

        validated.area,

        validated.postalCode
            ? `Postal code: ${validated.postalCode}`
            : undefined,
    ].filter(Boolean);

    const flattenedAddress =
        addressParts.join(', ');

    if (
        flattenedAddress.length >
        CHECKOUT_VALIDATION_LIMITS
            .MAX_ADDRESS_LENGTH
    ) {
        throw new CheckoutValidationError(
            'The combined delivery address exceeds supported limits.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .INVALID_ADDRESS,

            [
                {
                    field:
                        'deliveryAddress',

                    path: [
                        'deliveryAddress',
                    ],

                    code:
                        'too_big',

                    message:
                        'The combined address must not exceed 500 characters.',
                },
            ],
        );
    }

    const recipientName = [
        validated.firstName,

        validated.lastName,
    ]
        .filter(Boolean)
        .join(' ');

    const noteParts = [
        recipientName
            ? `Recipient: ${recipientName}`
            : undefined,

        validated.phone
            ? `Recipient phone: ${validated.phone}`
            : undefined,

        validated.landmark
            ? `Landmark: ${validated.landmark}`
            : undefined,

        validated.notes,
    ].filter(Boolean);

    const notes =
        noteParts.join('; ');

    if (
        notes.length >
        CHECKOUT_VALIDATION_LIMITS
            .MAX_DELIVERY_NOTES_LENGTH
    ) {
        throw new CheckoutValidationError(
            'The combined delivery instructions exceed supported limits.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .INVALID_ADDRESS,
        );
    }

    return {
        address:
            flattenedAddress,

        city:
            validated.city,

        county:
            validated.county,

        country:
            validated.country,

        notes:
            notes || null,
    };
}

/* =========================================================
   PICKUP ADDRESS ADAPTER

   Use the server-configured pickup
   location rather than a client-
   supplied address.

   A supplied pickup point identifier
   must still be verified separately.
========================================================= */

export function toCheckoutRepositoryPickupAddress() {
    assertCheckoutPickupEnabled();

    const pickupLocation =
        parseCheckoutSchema(
            createRequiredTextSchema(
                CHECKOUT_VALIDATION_LIMITS
                    .MAX_ADDRESS_LENGTH,

                'Pickup location',
            ),

            shippingConfig.pickupLocation,
        );

    return {
        address:
            pickupLocation,

        city: null,

        county: null,

        country:
            shippingConfig.country,

        notes:
            'Customer pickup',
    };
}

/* =========================================================
   EXPECTED TOTAL COMPARISON ADAPTER

   The reviewed quotation must be
   loaded and verified by the service.

   Never substitute the current cart
   total when the reviewed quotation
   is missing or expired.
========================================================= */

export function toCheckoutExpectedPricing(
    verifiedQuote,
) {
    if (
        !verifiedQuote
        || typeof verifiedQuote !== 'object'
        || !verifiedQuote.totals
    ) {
        throw new CheckoutValidationError(
            'A verified checkout quotation is required.',

            CHECKOUT_VALIDATION_ERROR_CODES
                .INVALID_QUOTE,

            [],

            409,
        );
    }

    return validateCheckoutExpectedPricing({
        expectedTotal:
            verifiedQuote.totals.totalAmount,

        expectedCurrency:
            verifiedQuote.totals.currency
            ?? verifiedQuote.currency,
    });
}

/* =========================================================
   CHECKOUT VALIDATION CONFIGURATION

   Internal configuration information
   for the service layer.

   Does not imply that checkout or
   payment processing is operational.
========================================================= */

export function getCheckoutValidationConfiguration() {
    return {
        checkoutEnabled:
            checkoutConfig.enabled,

        guestCheckoutEnabled:
            checkoutConfig.guestEnabled,

        orderCreationEnabled:
            ordersConfig.enabled
            && ordersConfig.creationEnabled,

        quoteExpiryMinutes:
            checkoutConfig.quoteExpiryMinutes,

        requireTermsAcceptance:
            true,

        configuredTermsAcceptance:
            checkoutConfig.requireTermsAcceptance,

        requirePrivacyPolicyAcceptance:
            true,

        couponsEnabled:
            couponsConfig.enabled,

        shippingEnabled:
            shippingConfig.enabled,

        pickupEnabled:
            shippingConfig.enabled
            && shippingConfig.pickupEnabled
            && Boolean(
                shippingConfig.pickupLocation,
            ),

        paymentsEnabled:
            paymentsConfig.enabled,

        sandboxPaymentsEnabled:
            paymentsConfig.sandboxEnabled,

        paymentMethods:
            getAvailableCheckoutPaymentMethods(),

        supportedCountries:
            shippingConfig.country === 'KE'
                ? ['KE']
                : [],

        currency:
            CHECKOUT_VALIDATION_LIMITS
                .DEFAULT_CURRENCY,

        limits:
            CHECKOUT_VALIDATION_LIMITS,
    };
}

/* =========================================================
   DEFAULT VALIDATION EXPORT
========================================================= */

const checkoutValidation =
    Object.freeze({
        /*
         * Constants and errors.
         */

        CHECKOUT_VALIDATION_LIMITS,

        CHECKOUT_VALIDATION_ERROR_CODES,

        CheckoutValidationError,

        /*
         * Shared field schemas.
         */

        checkoutIdentifierSchema,

        optionalCheckoutIdentifierSchema,

        checkoutCartIdSchema,

        checkoutOrderIdSchema,

        checkoutDeliveryMethodIdSchema,

        checkoutAddressIdSchema,

        checkoutQuoteIdSchema,

        checkoutPickupPointIdSchema,

        checkoutLegalVersionSchema,

        checkoutOrderNumberSchema,

        checkoutCurrencySchema,

        optionalCheckoutCurrencySchema,

        checkoutCountrySchema,

        checkoutEmailSchema,

        checkoutPhoneSchema,

        checkoutCustomerSchema,

        checkoutDestinationSchema,

        checkoutAddressSchema,

        checkoutDeliveryAddressSchema,

        checkoutBillingAddressSchema,

        checkoutCouponCodeSchema,

        optionalCheckoutCouponCodeSchema,

        checkoutDeliveryMethodCodeSchema,

        checkoutDeliverySelectionSchema,

        checkoutPaymentMethodSchema,

        checkoutExpectedTotalSchema,

        checkoutExpectedPricingSchema,

        checkoutIdempotencyKeySchema,

        checkoutAcceptedTermsSchema,

        checkoutAcceptedPrivacyPolicySchema,

        checkoutConsentSchema,

        checkoutOrderNotesSchema,

        /*
         * Empty request schemas.
         */

        emptyCheckoutParamsSchema,

        emptyCheckoutQuerySchema,

        emptyCheckoutBodySchema,

        /*
         * Endpoint schemas.
         */

        getCheckoutConfigQuerySchema,

        getCheckoutDeliveryMethodsQuerySchema,

        getCheckoutQuoteBodySchema,

        validateCheckoutCouponBodySchema,

        getCheckoutConfirmationBodySchema,

        createCheckoutOrderBodySchema,

        createOrderBodySchema,

        /*
         * Header schemas.
         */

        checkoutIdempotencyHeadersSchema,

        optionalCheckoutIdempotencyHeadersSchema,

        /*
         * Complete request schemas.
         */

        getCheckoutConfigRequestSchema,

        getCheckoutDeliveryMethodsRequestSchema,

        getCheckoutQuoteRequestSchema,

        validateCheckoutCouponRequestSchema,

        getCheckoutConfirmationRequestSchema,

        createCheckoutOrderRequestSchema,

        createOrderRequestSchema,

        /*
         * Generic validation utilities.
         */

        formatCheckoutValidationIssues,

        parseCheckoutSchema,

        extractCheckoutIdempotencyHeader,

        validateCheckoutIdempotencyKey,

        /*
         * Field validators.
         */

        validateCheckoutIdentifier,

        validateCheckoutCustomer,

        validateCheckoutAddress,

        validateCheckoutDeliveryAddress,

        validateCheckoutBillingAddress,

        validateCheckoutDestination,

        validateCheckoutDeliverySelection,

        validateCheckoutCouponCode,

        validateCheckoutPaymentMethod,

        validateCheckoutQuoteId,

        validateCheckoutExpectedPricing,

        validateCheckoutConsent,

        /*
         * Query and body validators.
         */

        validateGetCheckoutConfigQuery,

        validateGetCheckoutDeliveryMethodsQuery,

        validateGetCheckoutQuoteBody,

        validateCheckoutCouponBody,

        validateGetCheckoutConfirmationBody,

        validateCreateCheckoutOrderBody,

        validateCreateOrderBody,

        /*
         * Complete request validators.
         */

        validateGetCheckoutConfigRequest,

        validateGetCheckoutDeliveryMethodsRequest,

        validateGetCheckoutQuoteRequest,

        validateCheckoutCouponRequest,

        validateGetCheckoutConfirmationRequest,

        validateCreateCheckoutOrderRequest,

        validateCreateOrderRequest,

        /*
         * Configuration and policy guards.
         */

        assertCheckoutValidationEnabled,

        assertOrderCreationValidationEnabled,

        assertCheckoutCouponsEnabled,

        assertCheckoutShippingEnabled,

        assertCheckoutPickupEnabled,

        assertCheckoutGuestPolicy,

        getAvailableCheckoutPaymentMethods,

        assertCheckoutPaymentMethodAvailable,

        assertCheckoutDeliveryRequirements,

        assertCheckoutConsentPolicy,

        /*
         * Repository adapters.
         */

        toCheckoutRepositoryContact,

        toCheckoutRepositoryAddress,

        toCheckoutRepositoryPickupAddress,

        toCheckoutExpectedPricing,

        /*
         * Configuration information.
         */

        getCheckoutValidationConfiguration,
    });

export default checkoutValidation;
