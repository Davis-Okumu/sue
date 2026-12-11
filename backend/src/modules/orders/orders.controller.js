import {
    sendOk,
} from '../../utils/api-response.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    isCustomerAuthenticated,
} from '../../middleware/authenticate.js';

import * as validation from './orders.validation.js';

import * as service from './orders.service.js';

/* =========================================================
   SUE — ORDERS CONTROLLER

   File:
   src/modules/orders/orders.controller.js

   Responsibilities:
   - Validated request extraction
   - Customer authentication enforcement
   - Idempotency header forwarding
   - Customer order creation
   - Customer order history
   - Customer order details
   - Stored order tracking
   - Customer order cancellation
   - Secure response serialization
   - Private response cache control
   - Centralized error forwarding

   Security boundaries:
   - Never trust raw request bodies.
   - Never trust client-supplied customer identities.
   - Never bypass service integration guards.
   - Never expose internal checkout preparations.
   - Never expose payment provider credentials.
   - Never fabricate successful order creation.
   - Never fabricate successful cancellation.
========================================================= */

/* =========================================================
   CONTROLLER OPERATIONS

   Must match the operation identifiers assigned by
   orders.validation.js.

   No fallback to raw request data is permitted.
========================================================= */

export const ORDERS_CONTROLLER_OPERATIONS =
    Object.freeze({
        CREATE_ORDER:
            'createOrder',

        CUSTOMER_ORDERS:
            'orderHistory',

        CUSTOMER_ORDER:
            'orderDetails',

        ORDER_TRACKING:
            'orderTracking',

        CANCEL_ORDER:
            'cancelOrder',
    });

/* =========================================================
   CONTROLLER ERROR CODES
========================================================= */

export const ORDERS_CONTROLLER_ERROR_CODES =
    Object.freeze({
        AUTH_REQUIRED:
            'AUTH_REQUIRED',

        VALIDATED_REQUEST_REQUIRED:
            'VALIDATED_ORDERS_REQUEST_REQUIRED',

        INVALID_VALIDATION_OPERATION:
            'INVALID_ORDERS_VALIDATION_OPERATION',

        INVALID_VALIDATED_REQUEST:
            'INVALID_VALIDATED_ORDERS_REQUEST',

        INVALID_ORDER_IDENTIFIER:
            'INVALID_ORDER_IDENTIFIER',

        INVALID_IDEMPOTENCY_KEY:
            'INVALID_IDEMPOTENCY_KEY',

        IDEMPOTENCY_KEY_REQUIRED:
            'IDEMPOTENCY_KEY_REQUIRED',

        INVALID_SERVICE_RESPONSE:
            'INVALID_ORDERS_SERVICE_RESPONSE',

        ORDER_CREATION_UNCONFIRMED:
            'ORDER_CREATION_UNCONFIRMED',

        ORDER_CANCELLATION_UNCONFIRMED:
            'ORDER_CANCELLATION_UNCONFIRMED',

        RESPONSE_OWNERSHIP_MISMATCH:
            'ORDER_RESPONSE_OWNERSHIP_MISMATCH',

        CONTROLLER_ERROR:
            'ORDERS_CONTROLLER_ERROR',
    });

/* =========================================================
   RESPONSE MESSAGES
========================================================= */

export const ORDERS_RESPONSE_MESSAGES =
    Object.freeze({
        ORDER_CREATED:
            'Your order has been created successfully.',

        ORDER_CANCELLED:
            'Your order has been cancelled successfully.',

        CANCELLATION_REQUESTED:
            'Your cancellation request has been received.',
    });

/* =========================================================
   CONTROLLER ERROR
========================================================= */

export class OrdersControllerError extends ApiError {
    constructor(
        message =
        'The order request could not be completed.',

        code =
        ORDERS_CONTROLLER_ERROR_CODES
            .CONTROLLER_ERROR,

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
            'OrdersControllerError';
    }
}

/* =========================================================
   GENERIC OBJECT HELPERS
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

    field = 'response',
) {
    if (!isObject(value)) {
        throw new OrdersControllerError(
            'The order service returned an invalid response.',

            'INVALID_ORDERS_SERVICE_RESPONSE',

            500,

            {
                field,
            },
        );
    }

    return value;
}

function requireValidatedObject(
    value,

    field,
) {
    if (!isObject(value)) {
        throw new OrdersControllerError(
            'Validated order request data is unavailable.',

            'INVALID_VALIDATED_ORDERS_REQUEST',

            500,

            {
                field,
            },
        );
    }

    return value;
}

/* =========================================================
   PRIVATE RESPONSE HEADERS

   Order responses may contain:
   - Customer contact details
   - Delivery addresses
   - Order history
   - Payment references
   - Tracking information

   These responses must not be stored by shared
   caches, browsers or intermediary proxies.
========================================================= */

export function setOrdersResponseHeaders(res) {
    res.setHeader(
        'Cache-Control',

        'private, no-store, no-cache, max-age=0, must-revalidate',
    );

    res.setHeader(
        'Pragma',

        'no-cache',
    );

    res.setHeader(
        'Expires',

        '0',
    );

    res.setHeader(
        'Surrogate-Control',

        'no-store',
    );

    res.setHeader(
        'X-Content-Type-Options',

        'nosniff',
    );

    res.vary('Cookie');

    res.vary('Authorization');

    return res;
}

/* =========================================================
   PRIVATE RESPONSE MIDDLEWARE

   Register before authentication, validation and
   endpoint-specific middleware in orders.routes.js.

   This ensures that rejected requests also receive
   private cache-control headers.
========================================================= */

export function ordersResponseHeaders(
    req,

    res,

    next,
) {
    try {
        setOrdersResponseHeaders(res);

        return next();
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   AUTHENTICATION ENFORCEMENT

   Authentication middleware remains responsible
   for resolving and validating the session.

   The controller performs a defensive check.
========================================================= */

export function requireOrdersAuthentication(req) {
    if (
        !isCustomerAuthenticated(req)
    ) {
        throw new OrdersControllerError(
            'Please sign in to access your orders.',

            'AUTH_REQUIRED',

            401,
        );
    }

    return service.requireOrdersCustomerId(
        req,
    );
}

/* =========================================================
   VALIDATED REQUEST EXTRACTION

   Do not use:
   - req.body
   - req.query
   - req.params

   as fallback sources.

   Missing validation indicates incorrect route
   registration and must fail closed.
========================================================= */

export function getOrdersControllerRequest(
    req,

    expectedOperation,
) {
    const request =
        req.validatedOrdersRequest;

    if (!isObject(request)) {
        throw new OrdersControllerError(
            'Order request validation was not completed.',

            'VALIDATED_ORDERS_REQUEST_REQUIRED',

            500,
        );
    }

    if (
        request.operation
        !== expectedOperation
    ) {
        throw new OrdersControllerError(
            'The order validation operation does not match the controller.',

            'INVALID_ORDERS_VALIDATION_OPERATION',

            500,
        );
    }

    return request;
}

/* =========================================================
   VALIDATED BODY EXTRACTION
========================================================= */

export function getOrdersControllerBody(
    req,

    operation,
) {
    const request =
        getOrdersControllerRequest(
            req,

            operation,
        );

    return requireValidatedObject(
        request.body,

        'body',
    );
}

/* =========================================================
   VALIDATED QUERY EXTRACTION
========================================================= */

export function getOrdersControllerQuery(
    req,

    operation,
) {
    const request =
        getOrdersControllerRequest(
            req,

            operation,
        );

    return requireValidatedObject(
        request.query,

        'query',
    );
}

/* =========================================================
   VALIDATED PARAMETERS EXTRACTION
========================================================= */

export function getOrdersControllerParams(
    req,

    operation,
) {
    const request =
        getOrdersControllerRequest(
            req,

            operation,
        );

    return requireValidatedObject(
        request.params,

        'params',
    );
}

/* =========================================================
   TRANSFORMED ORDER IDENTIFIER EXTRACTION

   Validation must already have transformed:

   { id: '123' }

   into:

   { orderId: '123' }

   or:

   { orderNumber: 'SUE-...' }

   Never reinterpret normalized parameters as
   raw Express route parameters.
========================================================= */

export function getOrdersControllerSelection(
    req,

    operation,
) {
    const params =
        getOrdersControllerParams(
            req,

            operation,
        );

    const allowedFields =
        new Set([
            'orderId',

            'orderNumber',
        ]);

    if (
        Object.keys(params).some(
            (key) =>
                !allowedFields.has(key),
        )
    ) {
        throw new OrdersControllerError(
            'The validated order identifier is invalid.',

            'INVALID_ORDER_IDENTIFIER',

            500,
        );
    }

    const hasOrderId =
        typeof params.orderId === 'string'

        && params.orderId.length > 0;

    const hasOrderNumber =
        typeof params.orderNumber === 'string'

        && params.orderNumber.length > 0;

    if (
        hasOrderId === hasOrderNumber
    ) {
        throw new OrdersControllerError(
            'Exactly one validated order identifier is required.',

            'INVALID_ORDER_IDENTIFIER',

            500,
        );
    }

    if (hasOrderId) {
        return Object.freeze({
            orderId:
                params.orderId,
        });
    }

    return Object.freeze({
        orderNumber:
            params.orderNumber,
    });
}

/* =========================================================
   VALIDATED IDEMPOTENCY KEY EXTRACTION

   The validation middleware must extract and
   validate the Idempotency-Key HTTP header.

   The controller forwards that validated value.

   The Orders service independently reconciles
   the value with the original HTTP header.

   An idempotency key alone does not establish
   persistent idempotency.
========================================================= */

export function getOrdersControllerIdempotencyKey(
    req,

    operation,
) {
    const request =
        getOrdersControllerRequest(
            req,

            operation,
        );

    if (
        typeof request.idempotencyKey
        !== 'string'

        || !request.idempotencyKey
    ) {
        throw new OrdersControllerError(
            'A validated order request identifier is required.',

            'IDEMPOTENCY_KEY_REQUIRED',

            422,
        );
    }

    const key =
        validation.validateOrderIdempotencyKey(
            request.idempotencyKey,
        );

    const headerKey =
        req.headers?.['idempotency-key'];

    if (
        typeof headerKey !== 'string'

        || headerKey !== key
    ) {
        throw new OrdersControllerError(
            'The order request identifier does not match the validated header.',

            'INVALID_IDEMPOTENCY_KEY',

            422,
        );
    }

    return key;
}

/* =========================================================
   MUTATION OPTIONS
========================================================= */

export function getOrdersControllerMutationOptions(
    req,

    operation,
) {
    return Object.freeze({
        idempotencyKey:
            getOrdersControllerIdempotencyKey(
                req,

                operation,
            ),
    });
}

/* =========================================================
   PUBLIC TEXT SERIALIZATION
========================================================= */

function serializeText(value) {
    return typeof value === 'string'

        ? value

        : null;
}

/* =========================================================
   PUBLIC IDENTIFIER SERIALIZATION

   BIGINT identifiers must remain strings.
========================================================= */

function serializeIdentifier(value) {
    if (
        typeof value === 'string'

        && value.length > 0
    ) {
        return value;
    }

    if (
        typeof value === 'bigint'

        && value > 0n
    ) {
        return value.toString();
    }

    if (
        Number.isSafeInteger(value)

        && value > 0
    ) {
        return String(value);
    }

    return null;
}

function requireResponseIdentifier(
    value,

    field = 'id',
) {
    const identifier =
        serializeIdentifier(value);

    if (identifier === null) {
        throw new OrdersControllerError(
            'The order response contains an invalid identifier.',

            'INVALID_ORDERS_SERVICE_RESPONSE',

            500,

            {
                field,
            },
        );
    }

    return identifier;
}

/* =========================================================
   PUBLIC MONEY SERIALIZATION

   Preserve exact decimal values.

   The controller never calculates order totals.
========================================================= */

function serializeMoney(value) {
    if (
        value === null

        || value === undefined
    ) {
        return null;
    }

    if (
        typeof value === 'string'

        && /^\d{1,10}(?:\.\d{1,2})?$/
            .test(value)
    ) {
        return value;
    }

    if (
        typeof value === 'number'

        && Number.isFinite(value)

        && value >= 0

        && value <= 9999999999.99
    ) {
        return value;
    }

    throw new OrdersControllerError(
        'The order response contains an invalid monetary value.',

        'INVALID_ORDERS_SERVICE_RESPONSE',

        500,
    );
}

/* =========================================================
   PUBLIC DATE SERIALIZATION
========================================================= */

function serializeDate(value) {
    if (
        value === null

        || value === undefined
    ) {
        return null;
    }

    if (
        typeof value !== 'string'

        && !(value instanceof Date)
    ) {
        return null;
    }

    const date =
        value instanceof Date

            ? value

            : new Date(value);

    return Number.isNaN(
        date.getTime(),
    )

        ? null

        : date.toISOString();
}

/* =========================================================
   PUBLIC COUNT SERIALIZATION
========================================================= */

function serializeCount(value) {
    return (
        Number.isSafeInteger(value)

        && value >= 0
    )

        ? value

        : null;
}

/* =========================================================
   SAFE PUBLIC URL SERIALIZATION

   Do not expose:
   - javascript: URLs
   - data: URLs
   - file: URLs
   - URLs containing embedded credentials

   URLs are not fetched by the controller.
========================================================= */

function serializePublicUrl(
    value,

    {
        allowRelative = false,
    } = {},
) {
    if (
        typeof value !== 'string'

        || !value.trim()
    ) {
        return null;
    }

    const normalized =
        value.trim();

    if (
        /[\u0000-\u001f\u007f\\]/
            .test(normalized)
    ) {
        return null;
    }

    if (
        allowRelative

        && normalized.startsWith('/')

        && !normalized.startsWith('//')
    ) {
        return normalized;
    }

    try {
        const url =
            new URL(normalized);

        if (
            ![
                'http:',

                'https:',
            ].includes(url.protocol)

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
   RESPONSE OWNERSHIP CHECK

   The repository and service remain responsible
   for customer-scoped database queries.

   This is an additional defensive check when
   ownership metadata is present.

   Ownership metadata is never returned publicly.
========================================================= */

function assertOrderResponseOwnership(
    order,

    customerId,
) {
    if (
        order.customerId === undefined

        || order.customerId === null
    ) {
        return;
    }

    if (
        String(order.customerId)
        !== String(customerId)
    ) {
        throw new OrdersControllerError(
            'The order response could not be verified.',

            'ORDER_RESPONSE_OWNERSHIP_MISMATCH',

            500,
        );
    }
}

/* =========================================================
   ORDER SELECTION RESPONSE CHECK

   Ensure the returned order matches the validated
   identifier used to retrieve it.
========================================================= */

function assertOrderResponseSelection(
    order,

    selection,
) {
    if (
        selection.orderId !== undefined
    ) {
        const actualId =
            serializeIdentifier(
                order.id
                ?? order.orderId,
            );

        if (
            actualId
            !== selection.orderId
        ) {
            throw new OrdersControllerError(
                'The returned order does not match the requested identifier.',

                'INVALID_ORDERS_SERVICE_RESPONSE',

                500,
            );
        }

        return;
    }

    if (
        typeof order.orderNumber
        !== 'string'

        || order.orderNumber
        !== selection.orderNumber
    ) {
        throw new OrdersControllerError(
            'The returned order does not match the requested order number.',

            'INVALID_ORDERS_SERVICE_RESPONSE',

            500,
        );
    }
}

/* =========================================================
   ORDER CONTACT SERIALIZATION
========================================================= */

function serializeOrderContact(contact) {
    if (!isObject(contact)) {
        return null;
    }

    return {
        name:
            serializeText(
                contact.name,
            ),

        firstName:
            serializeText(
                contact.firstName,
            ),

        lastName:
            serializeText(
                contact.lastName,
            ),

        email:
            serializeText(
                contact.email,
            ),

        phone:
            serializeText(
                contact.phone,
            ),
    };
}

/* =========================================================
   ORDER ADDRESS SERIALIZATION
========================================================= */

function serializeOrderAddress(address) {
    if (!isObject(address)) {
        return null;
    }

    return {
        address:
            serializeText(
                address.address,
            ),

        addressLine1:
            serializeText(
                address.addressLine1
                ?? address.address,
            ),

        addressLine2:
            serializeText(
                address.addressLine2,
            ),

        city:
            serializeText(
                address.city,
            ),

        county:
            serializeText(
                address.county,
            ),

        country:
            serializeText(
                address.country,
            ),

        notes:
            serializeText(
                address.notes,
            ),
    };
}

/* =========================================================
   ORDER DELIVERY METHOD SERIALIZATION
========================================================= */

function serializeOrderDeliveryMethod(method) {
    if (!isObject(method)) {
        return null;
    }

    return {
        id:
            serializeIdentifier(
                method.id,
            ),

        name:
            serializeText(
                method.name,
            ),

        code:
            serializeText(
                method.code,
            ),

        isPickup:
            typeof method.isPickup === 'boolean'

                ? method.isPickup

                : null,

        estimatedDelivery:
            serializeText(
                method.estimatedDelivery,
            ),

        historicalSnapshot:
            method.historicalSnapshot === true,
    };
}

/* =========================================================
   ORDER ITEM RESPONSE SERIALIZATION

   Preserve historical order item prices and
   titles supplied by the service.

   Do not retrieve current catalogue prices.
========================================================= */

export function serializeOrderItemResponse(item) {
    requireServiceObject(
        item,

        'orderItem',
    );

    const imageUrl =
        serializePublicUrl(
            item.imageUrl,

            {
                allowRelative:
                    true,
            },
        );

    return {
        id:
            requireResponseIdentifier(
                item.id,

                'orderItem.id',
            ),

        bookId:
            serializeIdentifier(
                item.bookId,
            ),

        title:
            serializeText(
                item.title,
            ),

        isbn:
            serializeText(
                item.isbn,
            ),

        quantity:
            serializeCount(
                item.quantity,
            ),

        unitPrice:
            serializeMoney(
                item.unitPrice,
            ),

        totalAmount:
            serializeMoney(
                item.totalAmount,
            ),

        currency:
            serializeText(
                item.currency,
            ),

        imageUrl,

        createdAt:
            serializeDate(
                item.createdAt,
            ),
    };
}

/* =========================================================
   STORED PAYMENT RESPONSE SERIALIZATION

   Explicit allowlist.

   Never expose raw provider callbacks, payment
   credentials, card details or internal metadata.
========================================================= */

export function serializeOrderPaymentResponse(
    payment,
) {
    requireServiceObject(
        payment,

        'payment',
    );

    return {
        id:
            serializeIdentifier(
                payment.id,
            ),

        paymentReference:
            serializeText(
                payment.paymentReference,
            ),

        method:
            serializeText(
                payment.method,
            ),

        amount:
            serializeMoney(
                payment.amount,
            ),

        currency:
            serializeText(
                payment.currency,
            ),

        status:
            serializeText(
                payment.status,
            ),

        isTest:
            payment.isTest === true,

        createdAt:
            serializeDate(
                payment.createdAt,
            ),

        updatedAt:
            serializeDate(
                payment.updatedAt,
            ),
    };
}

/* =========================================================
   ORDER TOTALS RESPONSE SERIALIZATION
========================================================= */

function serializeOrderTotals(order) {
    const totals =
        isObject(order.totals)

            ? order.totals

            : order;

    return {
        subtotal:
            serializeMoney(
                totals.subtotal,
            ),

        discountAmount:
            serializeMoney(
                totals.discountAmount,
            ),

        deliveryAmount:
            serializeMoney(
                totals.deliveryAmount,
            ),

        totalAmount:
            serializeMoney(
                totals.totalAmount,
            ),

        currency:
            serializeText(
                totals.currency
                ?? order.currency,
            ),
    };
}

/* =========================================================
   CUSTOMER ORDER RESPONSE SERIALIZATION

   The service already performs business-level
   serialization.

   This final allowlist protects the HTTP response
   from accidental internal field exposure.
========================================================= */

export function serializeCustomerOrderResponse(
    order,

    customerId,
) {
    requireServiceObject(
        order,

        'order',
    );

    assertOrderResponseOwnership(
        order,

        customerId,
    );

    const totals =
        serializeOrderTotals(
            order,
        );

    const trackingNumber =
        serializeText(
            order.trackingNumber,
        );

    const trackingUrl =
        serializePublicUrl(
            order.trackingUrl,
        );

    const items =
        Array.isArray(order.items)

            ? order.items.map(
                serializeOrderItemResponse,
            )

            : [];

    const payments =
        Array.isArray(order.payments)

            ? order.payments.map(
                serializeOrderPaymentResponse,
            )

            : [];

    const trackingAvailable =
        Boolean(
            trackingNumber
            || trackingUrl,
        );

    return {
        id:
            requireResponseIdentifier(
                order.id
                ?? order.orderId,
            ),

        orderNumber:
            serializeText(
                order.orderNumber,
            ),

        status:
            serializeText(
                order.status
                ?? order.orderStatus,
            ),

        paymentStatus:
            serializeText(
                order.paymentStatus,
            ),

        fulfilmentStatus:
            serializeText(
                order.fulfilmentStatus,
            ),

        currency:
            totals.currency,

        subtotal:
            totals.subtotal,

        discountAmount:
            totals.discountAmount,

        deliveryAmount:
            totals.deliveryAmount,

        totalAmount:
            totals.totalAmount,

        totals,

        customer:
            serializeOrderContact(
                order.customer,
            ),

        deliveryAddress:
            serializeOrderAddress(
                order.deliveryAddress,
            ),

        deliveryMethodId:
            serializeIdentifier(
                order.deliveryMethodId,
            ),

        deliveryMethod:
            serializeOrderDeliveryMethod(
                order.deliveryMethod,
            ),

        items,

        itemCount:
            serializeCount(
                order.itemCount,
            ),

        itemsIncluded:
            order.itemsIncluded === true,

        payments,

        paymentsIncluded:
            order.paymentsIncluded === true,

        couponCode:
            serializeText(
                order.couponCode,
            ),

        notes:
            serializeText(
                order.notes,
            ),

        trackingNumber,

        trackingUrl,

        trackingAvailable,

        /*
         * Do not infer tracking endpoint
         * availability from a tracking number.
         */

        canTrack:
            order.canTrack === true,

        /*
         * Do not infer cancellation eligibility
         * from order status alone.
         */

        canCancel:
            order.canCancel === true,

        /*
         * An unpaid order does not establish
         * that payment initiation is available.
         */

        canPay:
            order.canPay === true,

        liveTrackingAvailable:
            false,

        createdAt:
            serializeDate(
                order.createdAt,
            ),

        updatedAt:
            serializeDate(
                order.updatedAt,
            ),
    };
}

/* =========================================================
   CUSTOMER ORDER HISTORY ITEM SERIALIZATION

   Avoid returning delivery addresses, customer
   contact details and payment references in
   order history responses.

   These remain available through the individual
   customer-scoped order details endpoint.
========================================================= */

function serializeOrderHistoryItem(
    order,

    customerId,
) {
    const serialized =
        serializeCustomerOrderResponse(
            order,

            customerId,
        );

    const {
        customer: _customer,

        deliveryAddress: _deliveryAddress,

        payments: _payments,

        notes: _notes,

        ...summary
    } = serialized;

    return {
        ...summary,

        paymentsIncluded:
            false,
    };
}

/* =========================================================
   PAGINATION RESPONSE SERIALIZATION
========================================================= */

export function serializeOrderPaginationResponse(
    pagination,
) {
    requireServiceObject(
        pagination,

        'pagination',
    );

    const page =
        serializeCount(
            pagination.page,
        );

    const limit =
        serializeCount(
            pagination.limit,
        );

    if (
        page === null

        || page < 1

        || limit === null

        || limit < 1
    ) {
        throw new OrdersControllerError(
            'The order pagination response is invalid.',

            'INVALID_ORDERS_SERVICE_RESPONSE',

            500,
        );
    }

    const total =
        serializeCount(
            pagination.total,
        );

    const totalPages =
        serializeCount(
            pagination.totalPages,
        );

    return {
        page,

        limit,

        total,

        totalPages,

        hasNext:
            typeof pagination.hasNext === 'boolean'

                ? pagination.hasNext

                : null,

        hasPrevious:
            typeof pagination.hasPrevious === 'boolean'

                ? pagination.hasPrevious

                : page > 1,
    };
}

/* =========================================================
   ORDER HISTORY RESPONSE SERIALIZATION
========================================================= */

export function serializeOrderHistoryResponse(
    result,

    customerId,
) {
    requireServiceObject(
        result,

        'orderHistory',
    );

    if (!Array.isArray(result.items)) {
        throw new OrdersControllerError(
            'The order history response is invalid.',

            'INVALID_ORDERS_SERVICE_RESPONSE',

            500,
        );
    }

    return {
        items:
            result.items.map(
                (order) =>
                    serializeOrderHistoryItem(
                        order,

                        customerId,
                    ),
            ),

        pagination:
            serializeOrderPaginationResponse(
                result.pagination,
            ),

        isMock:
            false,
    };
}

/* =========================================================
   ORDER DETAILS RESPONSE SERIALIZATION
========================================================= */

export function serializeOrderDetailsResponse(
    result,

    customerId,

    selection,
) {
    requireServiceObject(
        result,

        'orderDetails',
    );

    const order =
        requireServiceObject(
            result.order,

            'order',
        );

    assertOrderResponseSelection(
        order,

        selection,
    );

    return {
        order:
            serializeCustomerOrderResponse(
                order,

                customerId,
            ),
    };
}

/* =========================================================
   ORDER TRACKING RESPONSE SERIALIZATION

   Current database support is limited to stored
   tracking numbers and tracking URLs.

   Do not fabricate:
   - Carrier names
   - Shipment records
   - Tracking events
   - Estimated delivery timestamps
   - Live tracking availability
========================================================= */

export function serializeOrderTrackingResponse(
    result,

    customerId,

    selection,
) {
    requireServiceObject(
        result,

        'orderTracking',
    );

    assertOrderResponseOwnership(
        result,

        customerId,
    );

    assertOrderResponseSelection(
        result,

        selection,
    );

    const trackingNumber =
        serializeText(
            result.trackingNumber,
        );

    const trackingUrl =
        serializePublicUrl(
            result.trackingUrl,
        );

    return {
        orderId:
            requireResponseIdentifier(
                result.orderId
                ?? result.id,

                'orderId',
            ),

        orderNumber:
            serializeText(
                result.orderNumber,
            ),

        status:
            serializeText(
                result.status
                ?? result.orderStatus,
            ),

        orderStatus:
            serializeText(
                result.orderStatus
                ?? result.status,
            ),

        paymentStatus:
            serializeText(
                result.paymentStatus,
            ),

        deliveryStatus:
            null,

        trackingNumber,

        trackingUrl,

        trackingAvailable:
            Boolean(
                trackingNumber
                || trackingUrl,
            ),

        deliveryMethod:
            serializeOrderDeliveryMethod(
                result.deliveryMethod,
            ),

        /*
         * Frontend compatibility fields.
         */

        provider:
            null,

        carrier:
            null,

        estimatedDeliveryAt:
            null,

        estimatedArrival:
            null,

        shippedAt:
            null,

        deliveredAt:
            null,

        shipments:
            [],

        events:
            [],

        trackingHistoryAvailable:
            false,

        liveTrackingAvailable:
            false,

        updatedAt:
            serializeDate(
                result.updatedAt,
            ),
    };
}

/* =========================================================
   ORDER CREATION RESPONSE SERIALIZATION

   Never serialize an internal preparation object
   as a successfully created order.

   A future persistence implementation must
   explicitly confirm the committed result.
========================================================= */

export function serializeOrderCreationResponse(
    result,

    customerId,
) {
    requireServiceObject(
        result,

        'orderCreation',
    );

    if (
        result.orderCreated !== true

        || !isObject(result.order)
    ) {
        throw new OrdersControllerError(
            'Final order creation has not been confirmed.',

            'ORDER_CREATION_UNCONFIRMED',

            503,
        );
    }

    if (
        typeof result.requiresPayment
        !== 'boolean'
    ) {
        throw new OrdersControllerError(
            'The order payment requirement is unavailable.',

            'INVALID_ORDERS_SERVICE_RESPONSE',

            500,
        );
    }

    return {
        order:
            serializeCustomerOrderResponse(
                result.order,

                customerId,
            ),

        orderCreated:
            true,

        requiresPayment:
            result.requiresPayment,

        message:
            ORDERS_RESPONSE_MESSAGES
                .ORDER_CREATED,
    };
}

/* =========================================================
   ORDER CANCELLATION RESPONSE SERIALIZATION

   A prepared cancellation is not a completed
   cancellation or an accepted asynchronous
   cancellation request.
========================================================= */

export function serializeOrderCancellationResponse(
    result,

    customerId,

    selection,
) {
    requireServiceObject(
        result,

        'orderCancellation',
    );

    const orderCancelled =
        result.orderCancelled === true;

    const cancellationRequested =
        result.cancellationRequested === true;

    if (
        !orderCancelled

        && !cancellationRequested
    ) {
        throw new OrdersControllerError(
            'Order cancellation has not been confirmed.',

            'ORDER_CANCELLATION_UNCONFIRMED',

            503,
        );
    }

    const order =
        requireServiceObject(
            result.order,

            'order',
        );

    assertOrderResponseSelection(
        order,

        selection,
    );

    if (
        orderCancelled

        && (
            order.status
            ?? order.orderStatus
        ) !== 'cancelled'
    ) {
        throw new OrdersControllerError(
            'The cancellation result contains an inconsistent order status.',

            'INVALID_ORDERS_SERVICE_RESPONSE',

            500,
        );
    }

    return {
        order:
            serializeCustomerOrderResponse(
                order,

                customerId,
            ),

        orderCancelled,

        cancellationRequested,

        message:
            orderCancelled

                ? ORDERS_RESPONSE_MESSAGES
                    .ORDER_CANCELLED

                : ORDERS_RESPONSE_MESSAGES
                    .CANCELLATION_REQUESTED,
    };
}

/* =========================================================
   STANDARD SUCCESS RESPONSE

   Existing API utility remains responsible for
   the standard success envelope and request ID.
========================================================= */

function sendOrdersOk(
    res,

    data,
) {
    setOrdersResponseHeaders(res);

    return sendOk(
        res,

        data,
    );
}

/* =========================================================
   NON-200 SUCCESS RESPONSE

   The exact sendCreated/sendAccepted utility
   signatures must be confirmed before importing
   those functions.

   This helper preserves the established API
   success envelope for HTTP 201 and HTTP 202.
========================================================= */

function sendOrdersSuccess(
    req,

    res,

    statusCode,

    data,
) {
    setOrdersResponseHeaders(res);

    const requestId =
        req.requestId
        ?? res.locals?.requestId
        ?? null;

    return res
        .status(statusCode)
        .json({
            success:
                true,

            data,

            requestId,
        });
}

/* =========================================================
   CENTRALIZED CONTROLLER EXECUTION

   All controller errors are forwarded to the
   existing application error handler.

   No local error envelope is constructed.
========================================================= */

function createOrdersController(handler) {
    return async function ordersController(
        req,

        res,

        next,
    ) {
        try {
            setOrdersResponseHeaders(res);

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
   CREATE ORDER

   POST /orders

   Authentication:
       Required

   Validation:
       CREATE_ORDER

   Success:
       201 Created

   Persistent idempotency replay:
       200 OK

   Current integration state:
       Final order creation remains blocked by
       the Orders and Checkout service guards.
========================================================= */

export const createOrderController =
    createOrdersController(
        async (
            req,

            res,
        ) => {
            const customerId =
                requireOrdersAuthentication(
                    req,
                );

            const operation =
                ORDERS_CONTROLLER_OPERATIONS
                    .CREATE_ORDER;

            const body =
                getOrdersControllerBody(
                    req,

                    operation,
                );

            const options =
                getOrdersControllerMutationOptions(
                    req,

                    operation,
                );

            const result =
                await service.createOrder(
                    req,

                    body,

                    options,
                );

            const response =
                serializeOrderCreationResponse(
                    result,

                    customerId,
                );

            /*
             * A replay must be explicitly
             * established by a future persistent
             * idempotency implementation.
             */

            if (
                result.idempotencyReplayed === true
            ) {
                return sendOrdersOk(
                    res,

                    response,
                );
            }

            return sendOrdersSuccess(
                req,

                res,

                201,

                response,
            );
        },
    );

/* =========================================================
   CUSTOMER ORDER HISTORY

   GET /account/orders

   Authentication:
       Required

   Validation:
       CUSTOMER_ORDERS

   Success:
       200 OK
========================================================= */

export const getCustomerOrdersController =
    createOrdersController(
        async (
            req,

            res,
        ) => {
            const customerId =
                requireOrdersAuthentication(
                    req,
                );

            const operation =
                ORDERS_CONTROLLER_OPERATIONS
                    .CUSTOMER_ORDERS;

            const query =
                getOrdersControllerQuery(
                    req,

                    operation,
                );

            const result =
                await service.getCustomerOrders(
                    req,

                    query,
                );

            const response =
                serializeOrderHistoryResponse(
                    result,

                    customerId,
                );

            return sendOrdersOk(
                res,

                response,
            );
        },
    );

/* =========================================================
   CUSTOMER ORDER DETAILS

   GET /account/orders/:id

   Authentication:
       Required

   Validation:
       CUSTOMER_ORDER

   Success:
       200 OK
========================================================= */

export const getCustomerOrderController =
    createOrdersController(
        async (
            req,

            res,
        ) => {
            const customerId =
                requireOrdersAuthentication(
                    req,
                );

            const operation =
                ORDERS_CONTROLLER_OPERATIONS
                    .CUSTOMER_ORDER;

            const selection =
                getOrdersControllerSelection(
                    req,

                    operation,
                );

            const result =
                await service.getCustomerOrder(
                    req,

                    selection,
                );

            const response =
                serializeOrderDetailsResponse(
                    result,

                    customerId,

                    selection,
                );

            return sendOrdersOk(
                res,

                response,
            );
        },
    );

/* =========================================================
   CUSTOMER ORDER TRACKING

   GET /account/orders/:id/tracking

   Authentication:
       Required

   Validation:
       ORDER_TRACKING

   Success:
       200 OK

   Tracking source:
       Stored order tracking fields.

   No carrier request or live tracking operation
   is performed by this controller.
========================================================= */

export const getCustomerOrderTrackingController =
    createOrdersController(
        async (
            req,

            res,
        ) => {
            const customerId =
                requireOrdersAuthentication(
                    req,
                );

            const operation =
                ORDERS_CONTROLLER_OPERATIONS
                    .ORDER_TRACKING;

            const selection =
                getOrdersControllerSelection(
                    req,

                    operation,
                );

            const result =
                await service.getCustomerOrderTracking(
                    req,

                    selection,
                );

            const response =
                serializeOrderTrackingResponse(
                    result,

                    customerId,

                    selection,
                );

            return sendOrdersOk(
                res,

                response,
            );
        },
    );

/* =========================================================
   CANCEL CUSTOMER ORDER

   POST /account/orders/:id/cancel

   Authentication:
       Required

   Validation:
       CANCEL_ORDER

   Success:
       200 OK — completed cancellation
       202 Accepted — persisted cancellation request

   Current integration state:
       Cancellation remains blocked by the Orders
       service until all lifecycle integrations
       have been implemented.
========================================================= */

export const cancelOrderController =
    createOrdersController(
        async (
            req,

            res,
        ) => {
            const customerId =
                requireOrdersAuthentication(
                    req,
                );

            const operation =
                ORDERS_CONTROLLER_OPERATIONS
                    .CANCEL_ORDER;

            const selection =
                getOrdersControllerSelection(
                    req,

                    operation,
                );

            const body =
                getOrdersControllerBody(
                    req,

                    operation,
                );

            const options =
                getOrdersControllerMutationOptions(
                    req,

                    operation,
                );

            const result =
                await service.cancelOrder(
                    req,

                    selection,

                    body,

                    options,
                );

            const response =
                serializeOrderCancellationResponse(
                    result,

                    customerId,

                    selection,
                );

            if (
                response.orderCancelled === true
            ) {
                return sendOrdersOk(
                    res,

                    response,
                );
            }

            return sendOrdersSuccess(
                req,

                res,

                202,

                response,
            );
        },
    );

/* =========================================================
   CONTROLLER ALIASES

   Named aliases support consistent route naming
   without duplicating controller implementations.
========================================================= */

export const getMyOrdersController =
    getCustomerOrdersController;

export const listCustomerOrdersController =
    getCustomerOrdersController;

export const getCustomerOrderDetailsController =
    getCustomerOrderController;

export const getOrderByIdController =
    getCustomerOrderController;

export const getOrderTrackingController =
    getCustomerOrderTrackingController;

export const cancelCustomerOrderController =
    cancelOrderController;

/* =========================================================
   DEFAULT CONTROLLER EXPORT
========================================================= */

const ordersController =
    Object.freeze({
        ORDERS_CONTROLLER_OPERATIONS,

        ORDERS_CONTROLLER_ERROR_CODES,

        ORDERS_RESPONSE_MESSAGES,

        OrdersControllerError,

        /*
         * Response headers.
         */

        setOrdersResponseHeaders,

        ordersResponseHeaders,

        /*
         * Authentication.
         */

        requireOrdersAuthentication,

        /*
         * Validated request extraction.
         */

        getOrdersControllerRequest,

        getOrdersControllerBody,

        getOrdersControllerQuery,

        getOrdersControllerParams,

        getOrdersControllerSelection,

        getOrdersControllerIdempotencyKey,

        getOrdersControllerMutationOptions,

        /*
         * Response serialization.
         */

        serializeOrderItemResponse,

        serializeOrderPaymentResponse,

        serializeCustomerOrderResponse,

        serializeOrderPaginationResponse,

        serializeOrderHistoryResponse,

        serializeOrderDetailsResponse,

        serializeOrderTrackingResponse,

        serializeOrderCreationResponse,

        serializeOrderCancellationResponse,

        /*
         * Main endpoint controllers.
         */

        createOrderController,

        getCustomerOrdersController,

        getCustomerOrderController,

        getCustomerOrderTrackingController,

        cancelOrderController,

        /*
         * Controller aliases.
         */

        getMyOrdersController,

        listCustomerOrdersController,

        getCustomerOrderDetailsController,

        getOrderByIdController,

        getOrderTrackingController,

        cancelCustomerOrderController,
    });

export default ordersController;
