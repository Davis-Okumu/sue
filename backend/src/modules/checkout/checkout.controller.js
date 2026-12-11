import {
    sendOk,
} from '../../utils/api-response.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import * as checkoutService from './checkout.service.js';

/* =========================================================
   SUE — CHECKOUT CONTROLLER

   File:
   src/modules/checkout/checkout.controller.js

   Responsibilities:
   - Checkout configuration
   - Delivery method retrieval
   - Checkout quotation generation
   - Coupon eligibility validation
   - Authorized order confirmation
   - Validated request extraction
   - Secure public response serialization
   - Private response cache controls
   - Central error forwarding

   Important:
   - No direct database operations.
   - No client-controlled pricing.
   - No direct payment processing.
   - No order creation.
   - No exposure of internal ownership credentials.
========================================================= */

/* =========================================================
   CONTROLLER CONFIGURATION
========================================================= */

export const CHECKOUT_CONTROLLER_CONFIG =
    Object.freeze({
        CACHE_CONTROL:
            'private, no-store, max-age=0',

        PRAGMA:
            'no-cache',

        EXPIRES:
            '0',

        VALIDATED_REQUEST_PROPERTY:
            'validatedCheckoutRequest',

        CONTENT_TYPE_OPTIONS:
            'nosniff',
    });

/* =========================================================
   CONTROLLER ERROR CODES
========================================================= */

export const CHECKOUT_CONTROLLER_ERROR_CODES =
    Object.freeze({
        VALIDATION_REQUIRED:
            'CHECKOUT_VALIDATION_REQUIRED',

        INVALID_SERVICE_RESPONSE:
            'INVALID_CHECKOUT_SERVICE_RESPONSE',

        INVALID_VALIDATED_REQUEST:
            'INVALID_VALIDATED_CHECKOUT_REQUEST',
    });

/* =========================================================
   PRIVATE RESPONSE HEADERS

   Checkout responses may contain:
   - Shopping cart contents
   - Customer information
   - Delivery addresses
   - Signed quotation identifiers
   - Order information

   These responses must not be cached by shared
   proxies, browsers or content delivery networks.
========================================================= */

export function setCheckoutResponseHeaders(res) {
    res.setHeader(
        'Cache-Control',
        CHECKOUT_CONTROLLER_CONFIG.CACHE_CONTROL,
    );

    res.setHeader(
        'Pragma',
        CHECKOUT_CONTROLLER_CONFIG.PRAGMA,
    );

    res.setHeader(
        'Expires',
        CHECKOUT_CONTROLLER_CONFIG.EXPIRES,
    );

    res.setHeader(
        'X-Content-Type-Options',
        CHECKOUT_CONTROLLER_CONFIG.CONTENT_TYPE_OPTIONS,
    );

    res.vary('Cookie');

    res.vary('Authorization');

    return res;
}

/* =========================================================
   RESPONSE HEADER MIDDLEWARE

   Mount before checkout authentication and validation
   middleware so rejected requests also receive
   private cache-control headers.
========================================================= */

export function checkoutResponseHeaders(
    _req,
    res,
    next,
) {
    try {
        setCheckoutResponseHeaders(res);

        return next();
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   INTERNAL CONTROLLER ERROR
========================================================= */

function createControllerError(
    code,
    message,
) {
    return new ApiError(
        500,
        message,
        {
            code,

            isOperational: false,

            expose: false,
        },
    );
}

/* =========================================================
   OBJECT ASSERTION
========================================================= */

function isObject(value) {
    return (
        value !== null
        && typeof value === 'object'
        && !Array.isArray(value)
    );
}

function requireServiceObject(
    value,
    operation,
) {
    if (!isObject(value)) {
        throw createControllerError(
            CHECKOUT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            `Invalid service response for ${operation}.`,
        );
    }

    return value;
}

function requireServiceArray(
    value,
    operation,
) {
    if (!Array.isArray(value)) {
        throw createControllerError(
            CHECKOUT_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,

            `Invalid service collection for ${operation}.`,
        );
    }

    return value;
}

/* =========================================================
   VALIDATED REQUEST EXTRACTION

   Required middleware contract:

   req.validatedCheckoutRequest = {
       operation: 'quote',
       body: { ...validatedBody },
   };

   or:

   req.validatedCheckoutRequest = {
       operation: 'deliveryMethods',
       query: { ...validatedQuery },
   };

   This object must be assigned exclusively by
   trusted checkout validation middleware.

   Never populate it directly from unvalidated
   req.body or req.query.
========================================================= */

export function getValidatedCheckoutRequest(
    req,
    operation,
    source,
) {
    const validated =
        req[
            CHECKOUT_CONTROLLER_CONFIG
                .VALIDATED_REQUEST_PROPERTY
        ];

    if (!isObject(validated)) {
        throw createControllerError(
            CHECKOUT_CONTROLLER_ERROR_CODES
                .VALIDATION_REQUIRED,

            `Checkout validation was not executed for ${operation}.`,
        );
    }

    if (validated.operation !== operation) {
        throw createControllerError(
            CHECKOUT_CONTROLLER_ERROR_CODES
                .INVALID_VALIDATED_REQUEST,

            `Checkout validation operation mismatch for ${operation}.`,
        );
    }

    const input = validated[source];

    if (!isObject(input)) {
        throw createControllerError(
            CHECKOUT_CONTROLLER_ERROR_CODES
                .INVALID_VALIDATED_REQUEST,

            `Validated checkout ${source} is unavailable.`,
        );
    }

    return input;
}

/* =========================================================
   VALIDATED BODY
========================================================= */

export function getValidatedCheckoutBody(
    req,
    operation,
) {
    return getValidatedCheckoutRequest(
        req,
        operation,
        'body',
    );
}

/* =========================================================
   VALIDATED QUERY
========================================================= */

export function getValidatedCheckoutQuery(
    req,
    operation,
) {
    return getValidatedCheckoutRequest(
        req,
        operation,
        'query',
    );
}

/* =========================================================
   CONTROLLER EXECUTION WRAPPER

   All exceptions are forwarded to the existing
   central Express error handler.

   No internal exception details are returned
   directly from this module.
========================================================= */

function createCheckoutController(handler) {
    return async function checkoutController(
        req,
        res,
        next,
    ) {
        try {
            setCheckoutResponseHeaders(res);

            return await handler(req, res);
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   PUBLIC FIELD SELECTION

   Explicit allowlists prevent accidental exposure
   of newly introduced internal service properties.
========================================================= */

function selectPublicFields(
    source,
    fields,
) {
    const result = {};

    for (const field of fields) {
        if (
            Object.hasOwn(source, field)
            && source[field] !== undefined
        ) {
            result[field] = source[field];
        }
    }

    return result;
}

/* =========================================================
   PUBLIC PAYMENT METHOD
========================================================= */

export function serializeCheckoutPaymentMethod(
    method,
) {
    requireServiceObject(
        method,
        'payment method',
    );

    return selectPublicFields(
        method,
        [
            'id',
            'code',
            'name',
            'label',
            'description',
            'type',
            'enabled',
            'isAvailable',
            'isSandbox',
            'requiresPhone',
            'requiresRedirect',
        ],
    );
}

/* =========================================================
   PUBLIC INTEGRATION CAPABILITIES

   Only boolean capability indicators are exposed.
   Internal configuration objects and credentials
   must never be returned.
========================================================= */

function serializeCheckoutCapabilities(
    capabilities,
) {
    if (!isObject(capabilities)) {
        return {};
    }

    const result = {};

    const allowedFields = [
        'persistentIdempotency',

        'inventoryReservationLifecycle',

        'inventoryReleaseLifecycle',

        'finalTaxPolicy',

        'destinationCoverageVerification',

        'guestOrderAccessVerification',

        'paymentLifecycleIntegration',
    ];

    for (const field of allowedFields) {
        if (
            typeof capabilities[field]
            === 'boolean'
        ) {
            result[field] =
                capabilities[field];
        }
    }

    return result;
}

/* =========================================================
   PUBLIC CHECKOUT BLOCKERS
========================================================= */

function serializeCheckoutBlockers(
    blockers,
) {
    if (!Array.isArray(blockers)) {
        return [];
    }

    return blockers.filter(
        (blocker) =>
            typeof blocker === 'string'
            && /^[A-Z0-9_]{1,100}$/.test(blocker),
    );
}

/* =========================================================
   PUBLIC CHECKOUT CONFIGURATION
========================================================= */

export function serializeCheckoutConfig(
    configuration,
) {
    requireServiceObject(
        configuration,
        'checkout configuration',
    );

    return {
        ...selectPublicFields(
            configuration,
            [
                'enabled',

                'isMock',

                'currency',

                'previewEnabled',

                'guestCheckoutEnabled',

                'guestOrderCreationEnabled',

                'shippingEnabled',

                'shippingEstimatesEnabled',

                'pickupEnabled',

                'pickupLocation',

                'couponsEnabled',

                'requireTermsAcceptance',

                'requirePrivacyPolicyAcceptance',

                'paymentsEnabled',

                'sandboxPaymentsEnabled',

                'sandboxCheckoutPaymentsAvailable',

                'quoteExpiryMinutes',

                'orderCreationEnabled',

                'canPlaceOrder',

                'message',
            ],
        ),

        supportedCountries:
            Array.isArray(
                configuration.supportedCountries,
            )
                ? configuration.supportedCountries
                    .filter(
                        (country) =>
                            typeof country === 'string'
                            && /^[A-Z]{2}$/.test(country),
                    )
                : [],

        paymentMethods:
            requireServiceArray(
                configuration.paymentMethods,
                'checkout payment methods',
            ).map(
                serializeCheckoutPaymentMethod,
            ),

        capabilities:
            serializeCheckoutCapabilities(
                configuration.capabilities,
            ),

        blockers:
            serializeCheckoutBlockers(
                configuration.blockers,
            ),
    };
}

/* =========================================================
   PUBLIC DELIVERY DESTINATION
========================================================= */

function serializeDeliveryDestination(
    destination,
) {
    if (destination == null) {
        return null;
    }

    requireServiceObject(
        destination,
        'delivery destination',
    );

    return selectPublicFields(
        destination,
        [
            'country',
            'countryCode',
            'county',
            'city',
            'area',
            'postalCode',
        ],
    );
}

/* =========================================================
   PUBLIC DELIVERY METHOD
========================================================= */

export function serializeCheckoutDeliveryMethod(
    method,
) {
    if (method == null) {
        return null;
    }

    requireServiceObject(
        method,
        'checkout delivery method',
    );

    return selectPublicFields(
        method,
        [
            'id',

            'name',

            'code',

            'description',

            'price',

            'amount',

            'currency',

            'estimatedDelivery',

            'isPickup',

            'type',

            'isActive',

            'pickupLocation',

            'destinationVerified',

            'isEstimate',
        ],
    );
}

/* =========================================================
   PUBLIC DELIVERY METHODS RESPONSE
========================================================= */

export function serializeCheckoutDeliveryMethods(
    result,
) {
    requireServiceObject(
        result,
        'checkout delivery methods',
    );

    const methods =
        requireServiceArray(
            result.methods ?? result.items,
            'checkout delivery methods',
        ).map(
            serializeCheckoutDeliveryMethod,
        );

    return {
        ...selectPublicFields(
            result,
            [
                'currency',

                'destinationCoverageVerified',

                'estimatesOnly',

                'message',
            ],
        ),

        items: methods,

        methods,

        deliveryMethods: methods,

        destination:
            serializeDeliveryDestination(
                result.destination,
            ),
    };
}

/* =========================================================
   PUBLIC CHECKOUT ITEM

   Internal cart ownership information and raw
   inventory records are not exposed.
========================================================= */

export function serializeCheckoutItem(
    item,
) {
    requireServiceObject(
        item,
        'checkout item',
    );

    return selectPublicFields(
        item,
        [
            'id',

            'bookId',

            'title',

            'author',

            'image',

            'coverImage',

            'quantity',

            'unitPrice',

            'price',

            'totalPrice',

            'lineTotal',

            'currency',
        ],
    );
}

/* =========================================================
   PUBLIC CHECKOUT TOTALS

   Preserve the authoritative service values.

   Do not:
   - Recalculate prices.
   - Substitute missing tax with zero.
   - Convert estimates into final payable totals.
   - Accept totals directly from the client.
========================================================= */

export function serializeCheckoutTotals(
    totals,
) {
    requireServiceObject(
        totals,
        'checkout totals',
    );

    return selectPublicFields(
        totals,
        [
            'currency',

            'itemCount',

            'uniqueItemCount',

            'subtotal',

            'discount',

            'discountAmount',

            'discountedSubtotal',

            'shipping',

            'shippingAmount',

            'deliveryAmount',

            'tax',

            'taxAmount',

            'total',

            'totalAmount',

            'grandTotal',

            'taxCalculated',

            'deliveryCalculated',

            'isEstimate',

            'isFinal',
        ],
    );
}

/* =========================================================
   PUBLIC QUOTATION COUPON
========================================================= */

export function serializeCheckoutCoupon(
    coupon,
) {
    if (coupon == null) {
        return null;
    }

    requireServiceObject(
        coupon,
        'checkout coupon',
    );

    return selectPublicFields(
        coupon,
        [
            'code',

            'description',

            'discountType',

            'discount',

            'discountAmount',

            'currency',

            'valid',

            'redeemed',
        ],
    );
}

/* =========================================================
   PUBLIC CHECKOUT ISSUE
========================================================= */

function serializeCheckoutIssue(
    issue,
) {
    requireServiceObject(
        issue,
        'checkout issue',
    );

    return selectPublicFields(
        issue,
        [
            'code',

            'message',

            'severity',

            'field',

            'bookId',

            'cartItemId',
        ],
    );
}

/* =========================================================
   PUBLIC CHECKOUT QUOTATION

   The signed quote identifier is intentionally
   public to its authorized checkout session.

   Signing keys, owner fingerprints and internal
   verification data must not be returned.
========================================================= */

export function serializeCheckoutQuote(
    quote,
) {
    requireServiceObject(
        quote,
        'checkout quotation',
    );

    return {
        ...selectPublicFields(
            quote,
            [
                'id',

                'publicId',

                'quoteId',

                'cartId',

                'valid',

                'previewValid',

                'canPlaceOrder',

                'isGuest',

                'currency',

                'destinationVerified',

                'inventoryReserved',

                'isEstimate',

                'isFinal',

                'createdAt',

                'expiresAt',
            ],
        ),

        items:
            requireServiceArray(
                quote.items,
                'checkout quotation items',
            ).map(
                serializeCheckoutItem,
            ),

        totals:
            serializeCheckoutTotals(
                quote.totals,
            ),

        coupon:
            serializeCheckoutCoupon(
                quote.coupon,
            ),

        deliveryMethod:
            serializeCheckoutDeliveryMethod(
                quote.deliveryMethod,
            ),

        issues:
            requireServiceArray(
                quote.issues,
                'checkout quotation issues',
            ).map(
                serializeCheckoutIssue,
            ),
    };
}

/* =========================================================
   PUBLIC COUPON VALIDATION RESULT

   A rejected coupon is a valid business response.

   Coupon validation does not redeem a coupon,
   consume usage or modify the shopping cart.
========================================================= */

export function serializeCouponValidation(
    result,
) {
    requireServiceObject(
        result,
        'coupon validation',
    );

    return selectPublicFields(
        result,
        [
            'code',

            'valid',

            'discount',

            'discountAmount',

            'subtotal',

            'discountedSubtotal',

            'currency',

            'redeemed',

            'applied',

            'reason',

            'message',

            'validatedAt',
        ],
    );
}

/* =========================================================
   PUBLIC ORDER CUSTOMER

   This serializer must only receive an order that
   has already passed service-level authorization.
========================================================= */

function serializeOrderCustomer(
    customer,
) {
    if (customer == null) {
        return null;
    }

    requireServiceObject(
        customer,
        'order customer',
    );

    return selectPublicFields(
        customer,
        [
            'name',

            'firstName',

            'lastName',

            'email',

            'phone',
        ],
    );
}

/* =========================================================
   PUBLIC ORDER DELIVERY ADDRESS
========================================================= */

function serializeOrderDeliveryAddress(
    address,
) {
    if (address == null) {
        return null;
    }

    requireServiceObject(
        address,
        'order delivery address',
    );

    return selectPublicFields(
        address,
        [
            'address',

            'addressLine1',

            'addressLine2',

            'city',

            'county',

            'country',

            'countryCode',

            'area',

            'postalCode',

            'notes',
        ],
    );
}

/* =========================================================
   PUBLIC TRACKING URL

   Reject unsupported URL schemes and URLs
   containing embedded authentication credentials.
========================================================= */

function serializeTrackingUrl(value) {
    if (
        typeof value !== 'string'
        || !value.trim()
    ) {
        return null;
    }

    try {
        const url = new URL(value);

        if (
            !['https:', 'http:']
                .includes(url.protocol)

            || url.username

            || url.password
        ) {
            return null;
        }

        return url.toString();
    } catch {
        return null;
    }
}

/* =========================================================
   PUBLIC CONFIRMED ORDER
========================================================= */

export function serializeConfirmedOrder(
    order,
) {
    requireServiceObject(
        order,
        'confirmed order',
    );

    return {
        ...selectPublicFields(
            order,
            [
                'id',

                'orderId',

                'orderNumber',

                'status',

                'paymentStatus',

                'currency',

                'deliveryMethodId',

                'trackingNumber',

                'customerNotes',

                'expiresAt',

                'createdAt',

                'updatedAt',
            ],
        ),

        customer:
            serializeOrderCustomer(
                order.customer,
            ),

        deliveryAddress:
            serializeOrderDeliveryAddress(
                order.deliveryAddress,
            ),

        items:
            requireServiceArray(
                order.items,
                'confirmed order items',
            ).map(
                serializeCheckoutItem,
            ),

        totals:
            serializeCheckoutTotals(
                order.totals,
            ),

        trackingUrl:
            serializeTrackingUrl(
                order.trackingUrl,
            ),
    };
}

/* =========================================================
   PUBLIC ORDER CONFIRMATION RESPONSE
========================================================= */

export function serializeCheckoutConfirmation(
    result,
) {
    requireServiceObject(
        result,
        'checkout confirmation',
    );

    const order =
        serializeConfirmedOrder(
            result.order,
        );

    return {
        ...selectPublicFields(
            result,
            [
                'orderId',

                'orderNumber',

                'status',

                'paymentStatus',

                'confirmed',

                'paymentRequired',

                'paymentVerified',

                'message',
            ],
        ),

        order,

        paymentMethods:
            requireServiceArray(
                result.paymentMethods,
                'confirmation payment methods',
            ).map(
                serializeCheckoutPaymentMethod,
            ),
    };
}

/* =========================================================
   1. CHECKOUT CONFIGURATION

   GET /api/v1/checkout/config

   Access:
   Public configuration.

   No customer credentials or cart ownership
   information are included.
========================================================= */

export const getCheckoutConfigController =
    createCheckoutController(
        async (_req, res) => {
            const result =
                await checkoutService
                    .getCheckoutConfig();

            const configuration =
                serializeCheckoutConfig(
                    result,
                );

            return sendOk(
                res,
                configuration,
            );
        },
    );

/* =========================================================
   2. AVAILABLE DELIVERY METHODS

   GET /api/v1/checkout/delivery-methods

   Input:
   Validated destination query.

   Delivery coverage and pricing limitations
   remain controlled by the Checkout service.
========================================================= */

export const getCheckoutDeliveryMethodsController =
    createCheckoutController(
        async (req, res) => {
            const query =
                getValidatedCheckoutQuery(
                    req,
                    'deliveryMethods',
                );

            const result =
                await checkoutService
                    .getCheckoutDeliveryMethods(
                        query,
                    );

            const deliveryMethods =
                serializeCheckoutDeliveryMethods(
                    result,
                );

            return sendOk(
                res,
                deliveryMethods,
            );
        },
    );

/* =========================================================
   3. CHECKOUT QUOTATION

   POST /api/v1/checkout/quote

   Access:
   Authenticated customer or eligible guest.

   Input:
   Validated checkout quotation body.

   Important:
   Cart ownership, pricing and quotation signing
   are enforced by the Checkout service.
========================================================= */

export const getCheckoutQuoteController =
    createCheckoutController(
        async (req, res) => {
            const input =
                getValidatedCheckoutBody(
                    req,
                    'quote',
                );

            const result =
                await checkoutService
                    .getCheckoutQuote(
                        req,
                        input,
                    );

            const quote =
                serializeCheckoutQuote(
                    result,
                );

            return sendOk(
                res,
                quote,
            );
        },
    );

/* =========================================================
   4. CHECKOUT COUPON VALIDATION

   POST /api/v1/checkout/coupons/validate

   Access:
   Authenticated customer or eligible guest.

   Input:
   {
       cartId,
       code
   }

   This endpoint validates eligibility only.
   It does not redeem or apply the coupon.
========================================================= */

export const validateCheckoutCouponController =
    createCheckoutController(
        async (req, res) => {
            const input =
                getValidatedCheckoutBody(
                    req,
                    'couponValidation',
                );

            const result =
                await checkoutService
                    .validateCheckoutCoupon(
                        req,
                        input,
                    );

            const coupon =
                serializeCouponValidation(
                    result,
                );

            return sendOk(
                res,
                coupon,
            );
        },
    );

/* =========================================================
   5. ORDER CONFIRMATION

   POST /api/v1/checkout/confirmation

   Access:
   Authenticated customer.

   Frontend request:
   {
       orderId
   }

   The Checkout service also supports orderNumber
   when explicitly permitted by validation.

   Important:
   This endpoint retrieves an existing order.
   It does not create an order, confirm a payment
   or transition an order status.
========================================================= */

export const getCheckoutConfirmationController =
    createCheckoutController(
        async (req, res) => {
            const input =
                getValidatedCheckoutBody(
                    req,
                    'confirmation',
                );

            const result =
                await checkoutService
                    .getCheckoutConfirmation(
                        req,
                        input,
                    );

            const confirmation =
                serializeCheckoutConfirmation(
                    result,
                );

            return sendOk(
                res,
                confirmation,
            );
        },
    );

/* =========================================================
   DEFAULT CONTROLLER EXPORT
========================================================= */

const checkoutController = Object.freeze({
    CHECKOUT_CONTROLLER_CONFIG,

    CHECKOUT_CONTROLLER_ERROR_CODES,

    /*
     * Response middleware.
     */

    setCheckoutResponseHeaders,

    checkoutResponseHeaders,

    /*
     * Validated request extraction.
     */

    getValidatedCheckoutRequest,

    getValidatedCheckoutBody,

    getValidatedCheckoutQuery,

    /*
     * Public response serializers.
     */

    serializeCheckoutPaymentMethod,

    serializeCheckoutConfig,

    serializeCheckoutDeliveryMethod,

    serializeCheckoutDeliveryMethods,

    serializeCheckoutItem,

    serializeCheckoutTotals,

    serializeCheckoutCoupon,

    serializeCheckoutQuote,

    serializeCouponValidation,

    serializeConfirmedOrder,

    serializeCheckoutConfirmation,

    /*
     * Public Checkout controllers.
     */

    getCheckoutConfigController,

    getCheckoutDeliveryMethodsController,

    getCheckoutQuoteController,

    validateCheckoutCouponController,

    getCheckoutConfirmationController,
});

export default checkoutController;
