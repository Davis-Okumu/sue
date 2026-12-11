import { z } from 'zod';

import {
    CART_REPOSITORY_LIMITS,
} from './cart.repository.js';

/* =========================================================
   SUE — CART VALIDATION

   File:
   src/modules/cart/cart.validation.js

   Responsibilities:
   - Cart request validation
   - Book identifier validation
   - Cart item identifier validation
   - Quantity validation
   - Guest cart merge validation
   - Idempotency key validation
   - Coupon code validation
   - Shipping destination validation
   - Delivery selection validation
   - Request normalization
   - Rejection of unauthorized request fields
========================================================= */

/* =========================================================
   VALIDATION LIMITS
========================================================= */

export const CART_VALIDATION_LIMITS = Object.freeze({
    MAX_ITEM_QUANTITY:
        CART_REPOSITORY_LIMITS.MAX_ITEM_QUANTITY,

    MAX_UNIQUE_ITEMS:
        CART_REPOSITORY_LIMITS.MAX_UNIQUE_ITEMS,

    MAX_UNSIGNED_BIGINT:
        CART_REPOSITORY_LIMITS.MAX_UNSIGNED_BIGINT,

    MIN_COUPON_CODE_LENGTH: 2,

    MAX_COUPON_CODE_LENGTH:
        CART_REPOSITORY_LIMITS.MAX_COUPON_CODE_LENGTH,

    MAX_DELIVERY_CODE_LENGTH:
        CART_REPOSITORY_LIMITS.MAX_DELIVERY_CODE_LENGTH,

    MIN_IDEMPOTENCY_KEY_LENGTH: 16,

    MAX_IDEMPOTENCY_KEY_LENGTH: 200,

    MAX_COUNTY_LENGTH: 100,

    MAX_CITY_LENGTH: 150,

    MAX_POSTAL_CODE_LENGTH: 20,

    DEFAULT_COUNTRY_CODE: 'KE',

    DEFAULT_CURRENCY:
        CART_REPOSITORY_LIMITS.DEFAULT_CURRENCY,
});

/* =========================================================
   VALIDATION ERROR CODES
========================================================= */

export const CART_VALIDATION_ERROR_CODES =
    Object.freeze({
        VALIDATION_FAILED:
            'CART_VALIDATION_FAILED',

        INVALID_IDENTIFIER:
            'INVALID_IDENTIFIER',

        INVALID_QUANTITY:
            'INVALID_QUANTITY',

        INVALID_MERGE_ITEMS:
            'INVALID_MERGE_ITEMS',

        CART_LIMIT_REACHED:
            'CART_LIMIT_REACHED',

        INVALID_COUPON_CODE:
            'INVALID_COUPON_CODE',

        INVALID_DESTINATION:
            'INVALID_DESTINATION',

        INVALID_DELIVERY_METHOD:
            'INVALID_DELIVERY_METHOD',

        IDEMPOTENCY_KEY_REQUIRED:
            'IDEMPOTENCY_KEY_REQUIRED',

        INVALID_IDEMPOTENCY_KEY:
            'INVALID_IDEMPOTENCY_KEY',

        INVALID_REQUEST_BODY:
            'INVALID_REQUEST_BODY',

        INVALID_REQUEST_PARAMS:
            'INVALID_REQUEST_PARAMS',

        INVALID_REQUEST_QUERY:
            'INVALID_REQUEST_QUERY',

        INVALID_REQUEST_HEADERS:
            'INVALID_REQUEST_HEADERS',
    });

/* =========================================================
   VALIDATION ERROR
========================================================= */

export class CartValidationError extends Error {
    constructor(
        message,
        code =
        CART_VALIDATION_ERROR_CODES
            .VALIDATION_FAILED,

        details = undefined,
    ) {
        super(message);

        this.name = 'CartValidationError';

        this.code = code;

        this.statusCode = 422;

        this.status = 422;

        this.details = details;

        this.isOperational = true;

        Error.captureStackTrace?.(
            this,
            CartValidationError,
        );
    }
}

/* =========================================================
   GENERAL HELPERS
========================================================= */

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : value;
}

function normalizeUppercaseText(value) {
    return typeof value === 'string'
        ? value.trim().toUpperCase()
        : value;
}

function normalizeIntegerInput(value) {
    if (typeof value === 'number') {
        return value;
    }

    if (typeof value === 'string') {
        const text = value.trim();

        if (/^[0-9]+$/.test(text)) {
            return Number(text);
        }
    }

    return value;
}

function normalizeIdentifierInput(value) {
    if (typeof value === 'number') {
        if (
            Number.isSafeInteger(value)
            && value > 0
        ) {
            return String(value);
        }

        return value;
    }

    return normalizeText(value);
}

function normalizeEmptyBody(value) {
    return value === undefined
        ? {}
        : value;
}

function normalizeNullableText(value) {
    if (
        value === undefined
        || value === null
    ) {
        return null;
    }

    if (typeof value === 'string') {
        return value.trim() || null;
    }

    return value;
}

/* =========================================================
   MYSQL UNSIGNED BIGINT IDENTIFIER

   Return identifiers as strings to
   avoid JavaScript integer precision
   loss for large database IDs.
========================================================= */

export const cartIdentifierSchema =
    z.preprocess(
        normalizeIdentifierInput,

        z.string()
            .regex(
                /^[1-9][0-9]{0,19}$/,

                'A valid positive identifier is required.',
            )
            .refine(
                (value) => {
                    if (
                        !/^[1-9][0-9]{0,19}$/
                            .test(value)
                    ) {
                        return false;
                    }

                    return (
                        BigInt(value)
                        <= BigInt(
                            CART_VALIDATION_LIMITS
                                .MAX_UNSIGNED_BIGINT,
                        )
                    );
                },

                {
                    message:
                        'The identifier exceeds the supported database range.',
                },
            ),
    );

export const bookIdSchema =
    cartIdentifierSchema;

export const cartIdSchema =
    cartIdentifierSchema;

export const cartItemIdSchema =
    cartIdentifierSchema;

export const deliveryMethodIdSchema =
    cartIdentifierSchema;

/* =========================================================
   QUANTITY VALIDATION

   Quantity zero is not accepted.

   Item removal must use the
   DELETE /cart/items/:id endpoint.
========================================================= */

export const cartQuantitySchema =
    z.preprocess(
        normalizeIntegerInput,

        z.number()
            .int(
                'Quantity must be a whole number.',
            )
            .min(
                1,

                'Quantity must be at least one.',
            )
            .max(
                CART_VALIDATION_LIMITS
                    .MAX_ITEM_QUANTITY,

                `Quantity cannot exceed ${CART_VALIDATION_LIMITS
                    .MAX_ITEM_QUANTITY
                }.`,
            ),
    );

/* =========================================================
   CURRENCY VALIDATION

   Internal use only.

   Public cart mutations must not
   accept client-controlled currency.
========================================================= */

export const cartCurrencySchema =
    z.preprocess(
        normalizeUppercaseText,

        z.string()
            .regex(
                /^[A-Z]{3}$/,

                'A valid currency code is required.',
            ),
    );

/* =========================================================
   COUPON CODE VALIDATION

   Matches the frontend contract:
   uppercase letters, numbers,
   underscores and hyphens.

   Length: 2–50 characters.
========================================================= */

export const couponCodeSchema =
    z.preprocess(
        normalizeUppercaseText,

        z.string()
            .min(
                CART_VALIDATION_LIMITS
                    .MIN_COUPON_CODE_LENGTH,

                'Enter a valid coupon code.',
            )
            .max(
                CART_VALIDATION_LIMITS
                    .MAX_COUPON_CODE_LENGTH,

                'The coupon code is too long.',
            )
            .regex(
                /^[A-Z0-9_-]+$/,

                'The coupon code contains invalid characters.',
            ),
    );

/* =========================================================
   IDEMPOTENCY KEY VALIDATION

   Compatible with the repository's
   current idempotency key format.

   Validation does not provide
   persistent request deduplication.
========================================================= */

export const idempotencyKeySchema =
    z.string()
        .min(
            CART_VALIDATION_LIMITS
                .MIN_IDEMPOTENCY_KEY_LENGTH,

            'The idempotency key is too short.',
        )
        .max(
            CART_VALIDATION_LIMITS
                .MAX_IDEMPOTENCY_KEY_LENGTH,

            'The idempotency key is too long.',
        )
        .regex(
            /^[A-Za-z0-9_-]+$/,

            'The idempotency key contains invalid characters.',
        );

export const optionalIdempotencyKeySchema =
    idempotencyKeySchema.optional();

/* =========================================================
   EMPTY REQUEST SCHEMAS

   Endpoints that do not require
   input must reject unexpected
   request fields.
========================================================= */

export const emptyCartParamsSchema =
    z.object({}).strict();

export const emptyCartQuerySchema =
    z.object({}).strict();

export const emptyCartBodySchema =
    z.preprocess(
        normalizeEmptyBody,

        z.object({}).strict(),
    );

/* =========================================================
   GET CURRENT CART

   GET /cart

   Ownership is resolved through
   authenticated customer context
   or trusted guest session state.
========================================================= */

export const getCartParamsSchema =
    emptyCartParamsSchema;

export const getCartQuerySchema =
    emptyCartQuerySchema;

export const getCartBodySchema =
    emptyCartBodySchema;

/* =========================================================
   ADD CART ITEM

   POST /cart/items

   Accepted body:
   {
       bookId: "123",
       quantity: 2
   }

   Prices, stock, currency, customer
   identity and cart ownership are
   resolved by the server.
========================================================= */

export const addCartItemBodySchema =
    z.object({
        bookId:
            bookIdSchema,

        quantity:
            cartQuantitySchema.default(1),
    }).strict();

/* =========================================================
   CART ITEM ROUTE PARAMETERS

   PATCH /cart/items/:id
   DELETE /cart/items/:id

   The identifier represents the
   cart_items.id value, not books.id.
========================================================= */

export const cartItemParamsSchema =
    z.object({
        id:
            cartItemIdSchema,
    }).strict();

/* =========================================================
   UPDATE CART ITEM

   PATCH /cart/items/:id

   Accepted body:
   {
       quantity: 3
   }

   Quantity replaces the current
   item quantity.
========================================================= */

export const updateCartItemBodySchema =
    z.object({
        quantity:
            cartQuantitySchema,
    }).strict();

export const updateCartItemParamsSchema =
    cartItemParamsSchema;

/* =========================================================
   REMOVE CART ITEM

   DELETE /cart/items/:id
========================================================= */

export const removeCartItemParamsSchema =
    cartItemParamsSchema;

export const removeCartItemBodySchema =
    emptyCartBodySchema;

/* =========================================================
   CLEAR CART

   DELETE /cart/items
========================================================= */

export const clearCartBodySchema =
    emptyCartBodySchema;

/* =========================================================
   MERGE CART ITEM

   The frontend sends only book
   identifiers and quantities.

   Do not accept prices, titles,
   stock levels or ownership data.
========================================================= */

export const mergeCartItemSchema =
    z.object({
        bookId:
            bookIdSchema,

        quantity:
            cartQuantitySchema,
    }).strict();

/* =========================================================
   MERGE CART ITEMS

   Validate duplicate book quantities
   before normalizing the collection.

   Duplicate books are consolidated.

   Combined quantities must remain
   within the configured limit.
========================================================= */

export const mergeCartItemsSchema =
    z.array(
        mergeCartItemSchema,
    )
        .max(
            CART_VALIDATION_LIMITS
                .MAX_UNIQUE_ITEMS,

            `A cart merge cannot contain more than ${CART_VALIDATION_LIMITS
                .MAX_UNIQUE_ITEMS
            } items.`,
        )
        .superRefine(
            (items, context) => {
                const quantities =
                    new Map();

                for (
                    let index = 0;
                    index < items.length;
                    index += 1
                ) {
                    const item =
                        items[index];

                    const existingQuantity =
                        quantities.get(
                            item.bookId,
                        ) ?? 0;

                    const combinedQuantity =
                        existingQuantity
                        + item.quantity;

                    quantities.set(
                        item.bookId,
                        combinedQuantity,
                    );

                    if (
                        combinedQuantity >
                        CART_VALIDATION_LIMITS
                            .MAX_ITEM_QUANTITY
                    ) {
                        context.addIssue({
                            code: 'custom',

                            path: [
                                index,
                                'quantity',
                            ],

                            message:
                                `Combined quantity for book ${item.bookId
                                } exceeds the permitted maximum.`,
                        });
                    }
                }

                if (
                    quantities.size >
                    CART_VALIDATION_LIMITS
                        .MAX_UNIQUE_ITEMS
                ) {
                    context.addIssue({
                        code: 'custom',

                        message:
                            'The merge contains too many distinct books.',
                    });
                }
            },
        )
        .transform((items) => {
            const normalizedItems =
                new Map();

            for (const item of items) {
                const existing =
                    normalizedItems.get(
                        item.bookId,
                    );

                normalizedItems.set(
                    item.bookId,

                    {
                        bookId:
                            item.bookId,

                        quantity:
                            (existing?.quantity ?? 0)
                            + item.quantity,
                    },
                );
            }

            return Array.from(
                normalizedItems.values(),
            ).sort(
                (first, second) => {
                    const firstId =
                        BigInt(first.bookId);

                    const secondId =
                        BigInt(second.bookId);

                    if (firstId < secondId) {
                        return -1;
                    }

                    if (firstId > secondId) {
                        return 1;
                    }

                    return 0;
                },
            );
        });

/* =========================================================
   MERGE CART REQUEST

   POST /cart/merge

   Accepted body:
   {
       items: [
           {
               bookId: "123",
               quantity: 2
           }
       ]
   }

   An empty items array is allowed
   for session-backed guest cart
   reconciliation.

   Nonempty local merges remain
   guarded until durable idempotency
   is implemented.
========================================================= */

export const mergeCartBodySchema =
    z.object({
        items:
            mergeCartItemsSchema,
    }).strict();

/* =========================================================
   REQUEST HEADERS

   HTTP requests contain standard
   headers in addition to application
   headers.

   Unknown standard headers are
   stripped rather than rejected.
========================================================= */

export const cartMutationHeadersSchema =
    z.object({
        'idempotency-key':
            optionalIdempotencyKeySchema,
    });

export const mergeCartHeadersSchema =
    z.object({
        'idempotency-key':
            idempotencyKeySchema,
    });

/* =========================================================
   VALIDATE CART

   POST /cart/validate

   The frontend sends an empty
   object. All validation data is
   retrieved from the current cart.
========================================================= */

export const validateCartBodySchema =
    emptyCartBodySchema;

/* =========================================================
   APPLY COUPON

   POST /cart/coupon

   Accepted body:
   {
       code: "WELCOME10"
   }

   Coupon amount, discount type,
   usage limits and eligibility
   are server-controlled.
========================================================= */

export const applyCartCouponBodySchema =
    z.object({
        code:
            couponCodeSchema,
    }).strict();

/* =========================================================
   REMOVE COUPON

   DELETE /cart/coupon
========================================================= */

export const removeCartCouponBodySchema =
    emptyCartBodySchema;

/* =========================================================
   COUNTRY CODE

   Validate the country code format.

   Whether a country is supported
   for delivery is a service-layer
   decision.

   Do not infer delivery availability
   from a valid country code.
========================================================= */

export const shippingCountryCodeSchema =
    z.preprocess(
        normalizeUppercaseText,

        z.string()
            .regex(
                /^[A-Z]{2}$/,

                'Enter a valid two-letter country code.',
            ),
    );

/* =========================================================
   SHIPPING LOCATION TEXT

   Allow international place names,
   spaces, punctuation and accents.

   Reject control characters.
========================================================= */

function createLocationTextSchema(
    label,
    maximumLength,
) {
    return z.preprocess(
        normalizeText,

        z.string()
            .min(
                1,

                `${label} is required.`,
            )
            .max(
                maximumLength,

                `${label} is too long.`,
            )
            .refine(
                (value) =>
                    !/[\u0000-\u001F\u007F]/
                        .test(value),

                {
                    message:
                        `${label} contains invalid characters.`,
                },
            ),
    );
}

/* =========================================================
   SHIPPING COUNTY
========================================================= */

export const shippingCountySchema =
    createLocationTextSchema(
        'County or region',

        CART_VALIDATION_LIMITS
            .MAX_COUNTY_LENGTH,
    );

/* =========================================================
   SHIPPING CITY
========================================================= */

export const shippingCitySchema =
    createLocationTextSchema(
        'City or town',

        CART_VALIDATION_LIMITS
            .MAX_CITY_LENGTH,
    );

/* =========================================================
   SHIPPING POSTAL CODE

   Postal codes remain strings so
   leading zeros are preserved.

   Null, omitted and blank values
   normalize to null.
========================================================= */

export const shippingPostalCodeSchema =
    z.preprocess(
        normalizeNullableText,

        z.string()
            .max(
                CART_VALIDATION_LIMITS
                    .MAX_POSTAL_CODE_LENGTH,

                'The postal code is too long.',
            )
            .regex(
                /^[A-Za-z0-9 -]+$/,

                'The postal code contains invalid characters.',
            )
            .nullable(),
    );

/* =========================================================
   SHIPPING DESTINATION

   Matches the frontend's normalized
   shipping destination structure.

   Full addresses, phone numbers,
   customer names and other personal
   information are not required
   for cart-level estimates.
========================================================= */

export const shippingDestinationSchema =
    z.object({
        countryCode:
            shippingCountryCodeSchema
                .default(
                    CART_VALIDATION_LIMITS
                        .DEFAULT_COUNTRY_CODE,
                ),

        county:
            shippingCountySchema,

        city:
            shippingCitySchema,

        postalCode:
            shippingPostalCodeSchema,
    }).strict();

/* =========================================================
   ESTIMATE CART SHIPPING

   POST /cart/shipping

   Accepted body:
   {
       destination: {
           countryCode: "KE",
           county: "Nairobi",
           city: "Nairobi",
           postalCode: "00100"
       }
   }

   This endpoint estimates available
   delivery methods.

   It does not select a method or
   persist a complete shipping address.
========================================================= */

export const estimateCartShippingBodySchema =
    z.object({
        destination:
            shippingDestinationSchema,
    }).strict();

/* =========================================================
   DELIVERY METHOD CODE

   Reserved for internal Delivery
   and Checkout integration.
========================================================= */

export const deliveryMethodCodeSchema =
    z.preprocess(
        normalizeText,

        z.string()
            .min(
                1,

                'A delivery method code is required.',
            )
            .max(
                CART_VALIDATION_LIMITS
                    .MAX_DELIVERY_CODE_LENGTH,

                'The delivery method code is too long.',
            )
            .refine(
                (value) =>
                    !/[\u0000-\u001F\u007F]/
                        .test(value),

                {
                    message:
                        'The delivery method code contains invalid characters.',
                },
            ),
    );

/* =========================================================
   DELIVERY METHOD SELECTION

   Internal integration schema.

   Not the public POST /cart/shipping
   request schema.

   Exactly one identifier is required.
========================================================= */

export const selectCartDeliveryMethodSchema =
    z.object({
        deliveryMethodId:
            deliveryMethodIdSchema
                .nullable()
                .optional(),

        deliveryMethodCode:
            deliveryMethodCodeSchema
                .nullable()
                .optional(),
    })
        .strict()
        .superRefine(
            (value, context) => {
                const hasId =
                    value.deliveryMethodId != null;

                const hasCode =
                    value.deliveryMethodCode != null;

                if (hasId === hasCode) {
                    context.addIssue({
                        code: 'custom',

                        message:
                            'Provide exactly one delivery method identifier.',
                    });
                }
            },
        )
        .transform((value) => ({
            deliveryMethodId:
                value.deliveryMethodId ?? null,

            deliveryMethodCode:
                value.deliveryMethodCode ?? null,
        }));

/* =========================================================
   GET CART SUMMARY

   GET /cart/summary

   Totals are calculated using
   authoritative server data.
========================================================= */

export const getCartSummaryParamsSchema =
    emptyCartParamsSchema;

export const getCartSummaryQuerySchema =
    emptyCartQuerySchema;

export const getCartSummaryBodySchema =
    emptyCartBodySchema;

/* =========================================================
   INTERNAL GUEST TOKEN HASH

   Never expose this schema as a
   public request body field.

   The value must originate from
   trusted server session state.
========================================================= */

export const guestCartTokenHashSchema =
    z.string()
        .regex(
            /^[a-f0-9]{64}$/,

            'Invalid guest cart credentials.',
        );

/* =========================================================
   INTERNAL CART OWNER

   For service-layer validation only.

   Customer and guest ownership are
   mutually exclusive.
========================================================= */

export const internalCartOwnerSchema =
    z.object({
        type:
            z.enum([
                'customer',
                'guest',
            ]).optional(),

        customerId:
            cartIdentifierSchema
                .nullable()
                .optional(),

        guestTokenHash:
            guestCartTokenHashSchema
                .nullable()
                .optional(),
    })
        .strict()
        .superRefine(
            (owner, context) => {
                const hasCustomer =
                    owner.customerId != null;

                const hasGuest =
                    owner.guestTokenHash != null;

                if (hasCustomer === hasGuest) {
                    context.addIssue({
                        code: 'custom',

                        message:
                            'Exactly one cart owner is required.',
                    });

                    return;
                }

                if (
                    owner.type !== undefined
                    && owner.type !== (
                        hasCustomer
                            ? 'customer'
                            : 'guest'
                    )
                ) {
                    context.addIssue({
                        code: 'custom',

                        path: ['type'],

                        message:
                            'Cart ownership type is inconsistent.',
                    });
                }
            },
        )
        .transform((owner) => ({
            type:
                owner.customerId != null
                    ? 'customer'
                    : 'guest',

            customerId:
                owner.customerId ?? null,

            guestTokenHash:
                owner.guestTokenHash ?? null,
        }));

/* =========================================================
   REQUEST SCHEMA FACTORY

   Full request schemas support
   direct controller validation.

   Individual body, query and
   parameter schemas remain available
   for centralized middleware.
========================================================= */

function createCartRequestSchema({
    params = emptyCartParamsSchema,

    query = emptyCartQuerySchema,

    body = emptyCartBodySchema,

    headers = cartMutationHeadersSchema,
} = {}) {
    return z.object({
        params,

        query,

        body,

        headers,
    }).strict();
}

/* =========================================================
   ENDPOINT REQUEST SCHEMAS
========================================================= */

/*
 * 1. GET /cart
 */

export const getCartRequestSchema =
    createCartRequestSchema({
        params:
            getCartParamsSchema,

        query:
            getCartQuerySchema,

        body:
            getCartBodySchema,
    });

/*
 * 2. POST /cart/items
 */

export const addCartItemRequestSchema =
    createCartRequestSchema({
        body:
            addCartItemBodySchema,
    });

/*
 * 3. PATCH /cart/items/:id
 */

export const updateCartItemRequestSchema =
    createCartRequestSchema({
        params:
            updateCartItemParamsSchema,

        body:
            updateCartItemBodySchema,
    });

/*
 * 4. DELETE /cart/items/:id
 */

export const removeCartItemRequestSchema =
    createCartRequestSchema({
        params:
            removeCartItemParamsSchema,

        body:
            removeCartItemBodySchema,
    });

/*
 * 5. DELETE /cart/items
 */

export const clearCartRequestSchema =
    createCartRequestSchema({
        body:
            clearCartBodySchema,
    });

/*
 * 6. POST /cart/merge
 */

export const mergeCartRequestSchema =
    createCartRequestSchema({
        body:
            mergeCartBodySchema,

        headers:
            mergeCartHeadersSchema,
    });

/*
 * 7. POST /cart/validate
 */

export const validateCartRequestSchema =
    createCartRequestSchema({
        body:
            validateCartBodySchema,
    });

/*
 * 8. POST /cart/coupon
 */

export const applyCartCouponRequestSchema =
    createCartRequestSchema({
        body:
            applyCartCouponBodySchema,
    });

/*
 * 9. DELETE /cart/coupon
 */

export const removeCartCouponRequestSchema =
    createCartRequestSchema({
        body:
            removeCartCouponBodySchema,
    });

/*
 * 10. POST /cart/shipping
 */

export const estimateCartShippingRequestSchema =
    createCartRequestSchema({
        body:
            estimateCartShippingBodySchema,
    });

/*
 * 11. GET /cart/summary
 */

export const getCartSummaryRequestSchema =
    createCartRequestSchema({
        params:
            getCartSummaryParamsSchema,

        query:
            getCartSummaryQuerySchema,

        body:
            getCartSummaryBodySchema,
    });

/* =========================================================
   FORMAT VALIDATION ISSUES

   Do not include submitted values,
   session credentials or raw
   request bodies in error details.
========================================================= */

export function formatCartValidationIssues(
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

        return {
            field:
                path.join('.') || 'request',

            path,

            code:
                issue.code
                ?? 'invalid_value',

            message:
                issue.message
                ?? 'Invalid request value.',
        };
    });
}

/* =========================================================
   GENERIC SCHEMA PARSER
========================================================= */

export function parseCartSchema(
    schema,
    value,
    {
        message =
        'The cart request contains invalid information.',

        code =
        CART_VALIDATION_ERROR_CODES
            .VALIDATION_FAILED,
    } = {},
) {
    const result =
        schema.safeParse(value);

    if (!result.success) {
        throw new CartValidationError(
            message,

            code,

            formatCartValidationIssues(
                result.error,
            ),
        );
    }

    return result.data;
}

/* =========================================================
   REQUEST HEADER NORMALIZATION

   Express normally lowercases
   incoming header names.

   Normalize names defensively
   without changing header values.

   Reject repeated idempotency
   headers rather than choosing one.
========================================================= */

function normalizeRequestHeaders(
    headers = {},
) {
    const normalized =
        Object.create(null);

    for (
        const [name, value]
        of Object.entries(headers)
    ) {
        const key =
            name.toLowerCase();

        if (
            key === 'idempotency-key'
            && Object.prototype.hasOwnProperty.call(
                normalized,
                key,
            )
        ) {
            throw new CartValidationError(
                'Multiple idempotency keys are not permitted.',

                CART_VALIDATION_ERROR_CODES
                    .INVALID_IDEMPOTENCY_KEY,
            );
        }

        normalized[key] = value;
    }

    return normalized;
}

/* =========================================================
   EXTRACT REQUEST INPUT

   Never copy the entire Express
   request object into Zod.

   Authentication, sessions, cookies
   and internal request metadata
   remain outside public validation.
========================================================= */

export function extractCartRequestInput(
    request,
) {
    if (
        !request
        || typeof request !== 'object'
    ) {
        throw new CartValidationError(
            'A valid request is required.',
        );
    }

    return {
        params:
            request.params ?? {},

        query:
            request.query ?? {},

        body:
            request.body,

        headers:
            normalizeRequestHeaders(
                request.headers ?? {},
            ),
    };
}

/* =========================================================
   FULL REQUEST PARSER
========================================================= */

export function parseCartRequest(
    schema,
    request,
    options = {},
) {
    return parseCartSchema(
        schema,

        extractCartRequestInput(
            request,
        ),

        options,
    );
}

/* =========================================================
   IDEMPOTENCY KEY EXTRACTION
========================================================= */

export function parseCartIdempotencyKey(
    headers = {},
    {
        required = false,
    } = {},
) {
    const normalized =
        normalizeRequestHeaders(
            headers,
        );

    const key =
        normalized['idempotency-key'];

    if (
        required
        && (
            key === undefined
            || key === null
            || key === ''
        )
    ) {
        throw new CartValidationError(
            'An Idempotency-Key header is required.',

            CART_VALIDATION_ERROR_CODES
                .IDEMPOTENCY_KEY_REQUIRED,
        );
    }

    return parseCartSchema(
        required
            ? idempotencyKeySchema
            : optionalIdempotencyKeySchema,

        key,

        {
            message:
                'The idempotency key is invalid.',

            code:
                CART_VALIDATION_ERROR_CODES
                    .INVALID_IDEMPOTENCY_KEY,
        },
    );
}

/* =========================================================
   INDIVIDUAL BODY PARSERS

   Useful when controllers use
   existing centralized validation
   middleware for other request parts.
========================================================= */

export function parseAddCartItemBody(
    body,
) {
    return parseCartSchema(
        addCartItemBodySchema,

        body,

        {
            message:
                'The requested cart item is invalid.',
        },
    );
}

export function parseUpdateCartItemBody(
    body,
) {
    return parseCartSchema(
        updateCartItemBodySchema,

        body,

        {
            message:
                'The requested item quantity is invalid.',

            code:
                CART_VALIDATION_ERROR_CODES
                    .INVALID_QUANTITY,
        },
    );
}

export function parseCartItemParams(
    params,
) {
    return parseCartSchema(
        cartItemParamsSchema,

        params,

        {
            message:
                'A valid cart item identifier is required.',

            code:
                CART_VALIDATION_ERROR_CODES
                    .INVALID_IDENTIFIER,
        },
    );
}

export function parseMergeCartBody(
    body,
) {
    return parseCartSchema(
        mergeCartBodySchema,

        body,

        {
            message:
                'The cart merge contains invalid items.',

            code:
                CART_VALIDATION_ERROR_CODES
                    .INVALID_MERGE_ITEMS,
        },
    );
}

export function parseApplyCartCouponBody(
    body,
) {
    return parseCartSchema(
        applyCartCouponBodySchema,

        body,

        {
            message:
                'Enter a valid coupon code.',

            code:
                CART_VALIDATION_ERROR_CODES
                    .INVALID_COUPON_CODE,
        },
    );
}

export function parseShippingDestination(
    destination,
) {
    return parseCartSchema(
        shippingDestinationSchema,

        destination,

        {
            message:
                'The shipping destination is invalid.',

            code:
                CART_VALIDATION_ERROR_CODES
                    .INVALID_DESTINATION,
        },
    );
}

export function parseEstimateCartShippingBody(
    body,
) {
    return parseCartSchema(
        estimateCartShippingBodySchema,

        body,

        {
            message:
                'Provide a valid shipping destination.',

            code:
                CART_VALIDATION_ERROR_CODES
                    .INVALID_DESTINATION,
        },
    );
}

export function parseSelectCartDeliveryMethod(
    value,
) {
    return parseCartSchema(
        selectCartDeliveryMethodSchema,

        value,

        {
            message:
                'The delivery method selection is invalid.',

            code:
                CART_VALIDATION_ERROR_CODES
                    .INVALID_DELIVERY_METHOD,
        },
    );
}

export function parseInternalCartOwner(
    owner,
) {
    return parseCartSchema(
        internalCartOwnerSchema,

        owner,

        {
            message:
                'The internal cart ownership context is invalid.',
        },
    );
}

/* =========================================================
   ENDPOINT REQUEST PARSERS
========================================================= */

export function parseGetCartRequest(
    request,
) {
    return parseCartRequest(
        getCartRequestSchema,
        request,
    );
}

export function parseAddCartItemRequest(
    request,
) {
    return parseCartRequest(
        addCartItemRequestSchema,
        request,
    );
}

export function parseUpdateCartItemRequest(
    request,
) {
    return parseCartRequest(
        updateCartItemRequestSchema,
        request,
    );
}

export function parseRemoveCartItemRequest(
    request,
) {
    return parseCartRequest(
        removeCartItemRequestSchema,
        request,
    );
}

export function parseClearCartRequest(
    request,
) {
    return parseCartRequest(
        clearCartRequestSchema,
        request,
    );
}

export function parseMergeCartRequest(
    request,
) {
    /*
     * Validate the required header
     * separately to preserve the
     * specific missing-key error.
     */

    const idempotencyKey =
        parseCartIdempotencyKey(
            request?.headers ?? {},

            {
                required: true,
            },
        );

    const parsed =
        parseCartRequest(
            mergeCartRequestSchema,
            request,
        );

    return {
        ...parsed,

        idempotencyKey,
    };
}

export function parseValidateCartRequest(
    request,
) {
    return parseCartRequest(
        validateCartRequestSchema,
        request,
    );
}

export function parseApplyCartCouponRequest(
    request,
) {
    return parseCartRequest(
        applyCartCouponRequestSchema,
        request,
    );
}

export function parseRemoveCartCouponRequest(
    request,
) {
    return parseCartRequest(
        removeCartCouponRequestSchema,
        request,
    );
}

export function parseEstimateCartShippingRequest(
    request,
) {
    return parseCartRequest(
        estimateCartShippingRequestSchema,
        request,
    );
}

export function parseGetCartSummaryRequest(
    request,
) {
    return parseCartRequest(
        getCartSummaryRequestSchema,
        request,
    );
}

/* =========================================================
   EXPRESS VALIDATION MIDDLEWARE

   Store normalized input separately
   from the original request.

   Do not overwrite req.query,
   which is a getter in Express 5.

   Authentication and authorization
   remain separate middleware.
========================================================= */

export function createCartValidationMiddleware(
    parser,
) {
    if (typeof parser !== 'function') {
        throw new TypeError(
            'A cart request parser is required.',
        );
    }

    return function validateCartRequestMiddleware(
        req,
        _res,
        next,
    ) {
        try {
            req.validatedCartRequest =
                parser(req);

            return next();
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   GET VALIDATED CART REQUEST

   Controllers can retrieve the
   normalized request from middleware.

   A parser may be supplied as a
   fallback when middleware has not
   already validated the request.
========================================================= */

export function getValidatedCartRequest(
    request,
    fallbackParser = null,
) {
    if (
        request?.validatedCartRequest
        !== undefined
    ) {
        return request.validatedCartRequest;
    }

    if (
        typeof fallbackParser
        === 'function'
    ) {
        return fallbackParser(request);
    }

    throw new CartValidationError(
        'The cart request has not been validated.',
    );
}

/* =========================================================
   ENDPOINT VALIDATION MIDDLEWARE
========================================================= */

export const validateGetCart =
    createCartValidationMiddleware(
        parseGetCartRequest,
    );

export const validateAddCartItem =
    createCartValidationMiddleware(
        parseAddCartItemRequest,
    );

export const validateUpdateCartItem =
    createCartValidationMiddleware(
        parseUpdateCartItemRequest,
    );

export const validateRemoveCartItem =
    createCartValidationMiddleware(
        parseRemoveCartItemRequest,
    );

export const validateClearCart =
    createCartValidationMiddleware(
        parseClearCartRequest,
    );

export const validateMergeCart =
    createCartValidationMiddleware(
        parseMergeCartRequest,
    );

export const validateCurrentCart =
    createCartValidationMiddleware(
        parseValidateCartRequest,
    );

export const validateApplyCartCoupon =
    createCartValidationMiddleware(
        parseApplyCartCouponRequest,
    );

export const validateRemoveCartCoupon =
    createCartValidationMiddleware(
        parseRemoveCartCouponRequest,
    );

export const validateEstimateCartShipping =
    createCartValidationMiddleware(
        parseEstimateCartShippingRequest,
    );

export const validateGetCartSummary =
    createCartValidationMiddleware(
        parseGetCartSummaryRequest,
    );

/* =========================================================
   REQUEST SCHEMA REGISTRY
========================================================= */

export const CART_REQUEST_SCHEMAS =
    Object.freeze({
        GET_CART:
            getCartRequestSchema,

        ADD_ITEM:
            addCartItemRequestSchema,

        UPDATE_ITEM:
            updateCartItemRequestSchema,

        REMOVE_ITEM:
            removeCartItemRequestSchema,

        CLEAR_CART:
            clearCartRequestSchema,

        MERGE_CART:
            mergeCartRequestSchema,

        VALIDATE_CART:
            validateCartRequestSchema,

        APPLY_COUPON:
            applyCartCouponRequestSchema,

        REMOVE_COUPON:
            removeCartCouponRequestSchema,

        ESTIMATE_SHIPPING:
            estimateCartShippingRequestSchema,

        GET_SUMMARY:
            getCartSummaryRequestSchema,
    });

/* =========================================================
   VALIDATION MIDDLEWARE REGISTRY
========================================================= */

export const CART_VALIDATION_MIDDLEWARE =
    Object.freeze({
        GET_CART:
            validateGetCart,

        ADD_ITEM:
            validateAddCartItem,

        UPDATE_ITEM:
            validateUpdateCartItem,

        REMOVE_ITEM:
            validateRemoveCartItem,

        CLEAR_CART:
            validateClearCart,

        MERGE_CART:
            validateMergeCart,

        VALIDATE_CART:
            validateCurrentCart,

        APPLY_COUPON:
            validateApplyCartCoupon,

        REMOVE_COUPON:
            validateRemoveCartCoupon,

        ESTIMATE_SHIPPING:
            validateEstimateCartShipping,

        GET_SUMMARY:
            validateGetCartSummary,
    });

/* =========================================================
   COMPATIBILITY ALIASES
========================================================= */

export {
    cartQuantitySchema
    as quantitySchema,

    cartIdentifierSchema
    as identifierSchema,

    cartItemParamsSchema
    as itemIdParamsSchema,

    addCartItemBodySchema
    as addItemBodySchema,

    updateCartItemBodySchema
    as updateItemBodySchema,

    mergeCartBodySchema
    as mergeGuestCartBodySchema,

    applyCartCouponBodySchema
    as applyCouponBodySchema,

    estimateCartShippingBodySchema
    as shippingEstimateBodySchema,

    estimateCartShippingBodySchema
    as cartShippingBodySchema,

    validateCurrentCart
    as validateCart,

    validateMergeCart
    as validateMergeGuestCart,

    validateApplyCartCoupon
    as validateApplyCoupon,

    validateRemoveCartCoupon
    as validateRemoveCoupon,

    validateEstimateCartShipping
    as validateEstimateShipping,

    validateGetCartSummary
    as validateCartSummary,
};

/* =========================================================
   DEFAULT VALIDATION EXPORT
========================================================= */

const cartValidation = Object.freeze({
    CART_VALIDATION_LIMITS,

    CART_VALIDATION_ERROR_CODES,

    CART_REQUEST_SCHEMAS,

    CART_VALIDATION_MIDDLEWARE,

    CartValidationError,

    /* -------------------------------------------------
       SHARED FIELD SCHEMAS
    ------------------------------------------------- */

    cartIdentifierSchema,

    bookIdSchema,

    cartIdSchema,

    cartItemIdSchema,

    cartQuantitySchema,

    cartCurrencySchema,

    couponCodeSchema,

    idempotencyKeySchema,

    optionalIdempotencyKeySchema,

    deliveryMethodIdSchema,

    deliveryMethodCodeSchema,

    shippingCountryCodeSchema,

    shippingCountySchema,

    shippingCitySchema,

    shippingPostalCodeSchema,

    shippingDestinationSchema,

    /* -------------------------------------------------
       EMPTY REQUEST SCHEMAS
    ------------------------------------------------- */

    emptyCartParamsSchema,

    emptyCartQuerySchema,

    emptyCartBodySchema,

    /* -------------------------------------------------
       ENDPOINT INPUT SCHEMAS
    ------------------------------------------------- */

    getCartParamsSchema,

    getCartQuerySchema,

    getCartBodySchema,

    addCartItemBodySchema,

    cartItemParamsSchema,

    updateCartItemParamsSchema,

    updateCartItemBodySchema,

    removeCartItemParamsSchema,

    removeCartItemBodySchema,

    clearCartBodySchema,

    mergeCartItemSchema,

    mergeCartItemsSchema,

    mergeCartBodySchema,

    cartMutationHeadersSchema,

    mergeCartHeadersSchema,

    validateCartBodySchema,

    applyCartCouponBodySchema,

    removeCartCouponBodySchema,

    estimateCartShippingBodySchema,

    getCartSummaryParamsSchema,

    getCartSummaryQuerySchema,

    getCartSummaryBodySchema,

    /* -------------------------------------------------
       INTERNAL INTEGRATION SCHEMAS
    ------------------------------------------------- */

    guestCartTokenHashSchema,

    internalCartOwnerSchema,

    selectCartDeliveryMethodSchema,

    /* -------------------------------------------------
       COMPLETE REQUEST SCHEMAS
    ------------------------------------------------- */

    getCartRequestSchema,

    addCartItemRequestSchema,

    updateCartItemRequestSchema,

    removeCartItemRequestSchema,

    clearCartRequestSchema,

    mergeCartRequestSchema,

    validateCartRequestSchema,

    applyCartCouponRequestSchema,

    removeCartCouponRequestSchema,

    estimateCartShippingRequestSchema,

    getCartSummaryRequestSchema,

    /* -------------------------------------------------
       GENERIC VALIDATION HELPERS
    ------------------------------------------------- */

    formatCartValidationIssues,

    parseCartSchema,

    extractCartRequestInput,

    parseCartRequest,

    parseCartIdempotencyKey,

    /* -------------------------------------------------
       INDIVIDUAL INPUT PARSERS
    ------------------------------------------------- */

    parseAddCartItemBody,

    parseUpdateCartItemBody,

    parseCartItemParams,

    parseMergeCartBody,

    parseApplyCartCouponBody,

    parseShippingDestination,

    parseEstimateCartShippingBody,

    parseSelectCartDeliveryMethod,

    parseInternalCartOwner,

    /* -------------------------------------------------
       COMPLETE REQUEST PARSERS
    ------------------------------------------------- */

    parseGetCartRequest,

    parseAddCartItemRequest,

    parseUpdateCartItemRequest,

    parseRemoveCartItemRequest,

    parseClearCartRequest,

    parseMergeCartRequest,

    parseValidateCartRequest,

    parseApplyCartCouponRequest,

    parseRemoveCartCouponRequest,

    parseEstimateCartShippingRequest,

    parseGetCartSummaryRequest,

    /* -------------------------------------------------
       MIDDLEWARE HELPERS
    ------------------------------------------------- */

    createCartValidationMiddleware,

    getValidatedCartRequest,

    /* -------------------------------------------------
       ENDPOINT MIDDLEWARE
    ------------------------------------------------- */

    validateGetCart,

    validateAddCartItem,

    validateUpdateCartItem,

    validateRemoveCartItem,

    validateClearCart,

    validateMergeCart,

    validateCurrentCart,

    validateApplyCartCoupon,

    validateRemoveCartCoupon,

    validateEstimateCartShipping,

    validateGetCartSummary,
});

export default cartValidation;
