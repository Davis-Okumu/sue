import {
    sendOk,
} from '../../utils/api-response.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    isCustomerAuthenticated,
} from '../../middleware/authenticate.js';

import * as deliveryService from './delivery.service.js';

/* =========================================================
   SUE — DELIVERY CONTROLLER

   File:
   src/modules/delivery/delivery.controller.js

   Responsibilities:
   - Validated request extraction
   - Public delivery configuration
   - Delivery method discovery
   - Destination coverage responses
   - Provisional delivery estimates
   - Pickup option discovery
   - Authenticated order delivery information
   - Authenticated order tracking
   - Customer delivery history
   - Secure response serialization
   - Cache-control headers
   - Centralized error forwarding

   Architectural boundaries:
   - Cart owns cart state and shipping selection.
   - Checkout owns signed checkout quotations.
   - Orders owns order creation and lifecycle.
   - Delivery owns delivery pricing and serviceability.

   This controller does not perform database operations,
   calculate prices, create shipments or finalize delivery.
========================================================= */

/* =========================================================
   CONTROLLER CONFIGURATION
========================================================= */

export const DELIVERY_CONTROLLER_CONFIG =
    Object.freeze({
        VALIDATED_REQUEST_PROPERTY:
            'validatedDeliveryRequest',

        CACHE_CONTROL:
            'private, no-store, max-age=0',

        PRAGMA:
            'no-cache',

        EXPIRES:
            '0',

        CONTENT_TYPE_OPTIONS:
            'nosniff',

        MAX_TRACKING_URL_LENGTH:
            1000,

        MAX_RESPONSE_ITEMS:
            1000,

        MAX_TEXT_LENGTH:
            5000,
    });

/* =========================================================
   CONTROLLER OPERATIONS

   These identifiers must match the operation names
   assigned by delivery.routes.js.
========================================================= */

export const DELIVERY_CONTROLLER_OPERATIONS =
    Object.freeze({
        CONFIG:
            'config',

        METHODS:
            'deliveryMethods',

        METHOD:
            'deliveryMethod',

        COVERAGE:
            'coverage',

        ESTIMATE:
            'estimate',

        PICKUP_OPTIONS:
            'pickupOptions',

        ORDER_DELIVERY:
            'orderDelivery',

        ORDER_TRACKING:
            'orderTracking',

        DELIVERY_HISTORY:
            'deliveryHistory',
    });

/* =========================================================
   CONTROLLER ERROR CODES
========================================================= */

export const DELIVERY_CONTROLLER_ERROR_CODES =
    Object.freeze({
        VALIDATION_REQUIRED:
            'DELIVERY_VALIDATION_REQUIRED',

        INVALID_VALIDATED_REQUEST:
            'INVALID_VALIDATED_DELIVERY_REQUEST',

        INVALID_SERVICE_RESPONSE:
            'INVALID_DELIVERY_SERVICE_RESPONSE',

        CUSTOMER_AUTH_REQUIRED:
            'CUSTOMER_AUTH_REQUIRED',
    });

/* =========================================================
   CONTROLLER ERROR FACTORY

   Controller contract violations are internal errors.

   Internal response structures must not be exposed
   to the client through error details.
========================================================= */

function createControllerError(
    message,

    code =
    DELIVERY_CONTROLLER_ERROR_CODES
        .INVALID_SERVICE_RESPONSE,
) {
    return new ApiError(
        500,

        message,

        {
            code,

            isOperational:
                false,

            expose:
                false,
        },
    );
}

/* =========================================================
   OBJECT VALIDATION
========================================================= */

function isObject(value) {
    return (
        value !== null

        && typeof value === 'object'

        && !Array.isArray(value)
    );
}

function requireResponseObject(
    value,

    field = 'deliveryResponse',
) {
    if (!isObject(value)) {
        throw createControllerError(
            `Invalid ${field} returned by the delivery service.`,
        );
    }

    return value;
}

/* =========================================================
   RESPONSE HEADERS

   Delivery estimates and customer order information
   must not be stored in shared caches.

   The same policy is applied to public configuration
   and method discovery to avoid stale availability.
========================================================= */

export function setDeliveryResponseHeaders(res) {
    res.set(
        'Cache-Control',

        DELIVERY_CONTROLLER_CONFIG.CACHE_CONTROL,
    );

    res.set(
        'Pragma',

        DELIVERY_CONTROLLER_CONFIG.PRAGMA,
    );

    res.set(
        'Expires',

        DELIVERY_CONTROLLER_CONFIG.EXPIRES,
    );

    res.set(
        'X-Content-Type-Options',

        DELIVERY_CONTROLLER_CONFIG.CONTENT_TYPE_OPTIONS,
    );

    res.vary('Cookie');

    res.vary('Authorization');

    return res;
}

/* =========================================================
   RESPONSE HEADER MIDDLEWARE

   Mount before authentication and validation so that
   delivery-related error responses also receive the
   appropriate cache-control headers.
========================================================= */

export function deliveryResponseHeaders(
    _req,

    res,

    next,
) {
    try {
        setDeliveryResponseHeaders(
            res,
        );

        return next();
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   VALIDATED REQUEST EXTRACTION

   Do not fall back to:
   - req.body
   - req.query
   - req.params

   Only consume the validated request produced by
   the delivery route validation middleware.
========================================================= */

export function getValidatedDeliveryRequest(
    req,

    operation,
) {
    const validated =
        req?.[
            DELIVERY_CONTROLLER_CONFIG
                .VALIDATED_REQUEST_PROPERTY
        ];

    if (!isObject(validated)) {
        throw createControllerError(
            'Delivery request validation is required.',

            DELIVERY_CONTROLLER_ERROR_CODES
                .VALIDATION_REQUIRED,
        );
    }

    if (
        validated.operation !== operation
    ) {
        throw createControllerError(
            'The validated delivery operation does not match the controller.',

            DELIVERY_CONTROLLER_ERROR_CODES
                .INVALID_VALIDATED_REQUEST,
        );
    }

    return validated;
}

/* =========================================================
   VALIDATED REQUEST SOURCE EXTRACTION
========================================================= */

function getValidatedDeliverySource(
    req,

    operation,

    source,
) {
    const validated =
        getValidatedDeliveryRequest(
            req,

            operation,
        );

    if (
        !['params', 'query', 'body']
            .includes(source)
    ) {
        throw createControllerError(
            'An unsupported delivery request source was requested.',

            DELIVERY_CONTROLLER_ERROR_CODES
                .INVALID_VALIDATED_REQUEST,
        );
    }

    const value =
        validated[source];

    if (!isObject(value)) {
        throw createControllerError(
            `The validated delivery ${source} is missing or invalid.`,

            DELIVERY_CONTROLLER_ERROR_CODES
                .INVALID_VALIDATED_REQUEST,
        );
    }

    return value;
}

export function getValidatedDeliveryQuery(
    req,

    operation,
) {
    return getValidatedDeliverySource(
        req,

        operation,

        'query',
    );
}

export function getValidatedDeliveryBody(
    req,

    operation,
) {
    return getValidatedDeliverySource(
        req,

        operation,

        'body',
    );
}

export function getValidatedDeliveryParams(
    req,

    operation,
) {
    return getValidatedDeliverySource(
        req,

        operation,

        'params',
    );
}

/* =========================================================
   CUSTOMER AUTHENTICATION GUARD

   Route authentication remains mandatory.

   This controller-level check provides an additional
   safeguard if a protected controller is accidentally
   registered without authentication middleware.

   The service and repository independently enforce
   authenticated customer ownership.
========================================================= */

function assertAuthenticatedDeliveryCustomer(
    req,
) {
    if (
        !req

        || !isCustomerAuthenticated(req)
    ) {
        throw new ApiError(
            401,

            'Please sign in to access your order delivery information.',

            {
                code:
                    DELIVERY_CONTROLLER_ERROR_CODES
                        .CUSTOMER_AUTH_REQUIRED,

                isOperational:
                    true,

                expose:
                    true,
            },
        );
    }
}

/* =========================================================
   VALIDATED ORDER SELECTION

   Only orderId or orderNumber may be forwarded.

   Never forward a customerId supplied by the client.

   Preserve undefined optional identifiers because
   the service's strict validation schema expects
   exactly one order identifier.
========================================================= */

export function getValidatedDeliveryOrderSelection(
    req,

    operation,
) {
    const params =
        getValidatedDeliveryParams(
            req,

            operation,
        );

    const orderId =
        params.orderId;

    const orderNumber =
        params.orderNumber;

    const hasOrderId =
        orderId !== undefined
        && orderId !== null;

    const hasOrderNumber =
        orderNumber !== undefined
        && orderNumber !== null;

    if (
        hasOrderId === hasOrderNumber
    ) {
        throw createControllerError(
            'Exactly one validated order identifier is required.',

            DELIVERY_CONTROLLER_ERROR_CODES
                .INVALID_VALIDATED_REQUEST,
        );
    }

    if (hasOrderId) {
        return {
            orderId,
        };
    }

    return {
        orderNumber,
    };
}

/* =========================================================
   CONTROLLER EXECUTION WRAPPER

   All errors are forwarded to the existing centralized
   Express error handler.

   No controller sends its own error response.
========================================================= */

function createDeliveryController(handler) {
    return async function deliveryController(
        req,

        res,

        next,
    ) {
        try {
            setDeliveryResponseHeaders(
                res,
            );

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
   RESPONSE SERIALIZATION HELPERS

   Explicit primitive serialization prevents accidental
   exposure of nested repository records, environment
   objects or internal application state.
========================================================= */

function serializeText(
    value,

    {
        nullable = true,

        maxLength =
        DELIVERY_CONTROLLER_CONFIG
            .MAX_TEXT_LENGTH,
    } = {},
) {
    if (value == null) {
        if (nullable) {
            return null;
        }

        throw createControllerError(
            'A required delivery response field is missing.',
        );
    }

    if (
        typeof value !== 'string'

        || value.length > maxLength

        || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/
            .test(value)
    ) {
        throw createControllerError(
            'An invalid delivery response text value was encountered.',
        );
    }

    return value;
}

/* =========================================================
   IDENTIFIER SERIALIZATION

   Preserve BIGINT identifiers as strings.
========================================================= */

function serializeIdentifier(
    value,

    {
        nullable = true,
    } = {},
) {
    if (value == null) {
        if (nullable) {
            return null;
        }

        throw createControllerError(
            'A required delivery identifier is missing.',
        );
    }

    if (
        typeof value !== 'string'

        && typeof value !== 'number'

        && typeof value !== 'bigint'
    ) {
        throw createControllerError(
            'An invalid delivery identifier was encountered.',
        );
    }

    if (
        typeof value === 'number'

        && !Number.isSafeInteger(value)
    ) {
        throw createControllerError(
            'An unsafe numeric delivery identifier was encountered.',
        );
    }

    const identifier =
        String(value);

    if (
        !/^[1-9]\d{0,19}$/
            .test(identifier)

        || BigInt(identifier)
        > 18446744073709551615n
    ) {
        throw createControllerError(
            'An invalid delivery identifier was encountered.',
        );
    }

    return identifier;
}

/* =========================================================
   BOOLEAN SERIALIZATION
========================================================= */

function serializeBoolean(value) {
    return value === true;
}

function serializeNullableBoolean(value) {
    if (
        value === true

        || value === false
    ) {
        return value;
    }

    return null;
}

/* =========================================================
   INTEGER SERIALIZATION
========================================================= */

function serializeInteger(
    value,

    {
        nullable = true,

        minimum = 0,

        maximum =
        Number.MAX_SAFE_INTEGER,
    } = {},
) {
    if (value == null) {
        if (nullable) {
            return null;
        }

        throw createControllerError(
            'A required delivery numeric value is missing.',
        );
    }

    if (
        !Number.isSafeInteger(value)

        || value < minimum

        || value > maximum
    ) {
        throw createControllerError(
            'An invalid delivery numeric value was encountered.',
        );
    }

    return value;
}

/* =========================================================
   MONEY SERIALIZATION

   The service already provides frontend-compatible
   monetary numbers.

   This serializer validates representation only.
   It does not calculate or change delivery pricing.
========================================================= */

function serializeMoney(
    value,

    {
        nullable = false,
    } = {},
) {
    if (value == null) {
        if (nullable) {
            return null;
        }

        throw createControllerError(
            'A required delivery monetary value is missing.',
        );
    }

    if (
        typeof value !== 'number'

        && typeof value !== 'string'
    ) {
        throw createControllerError(
            'An invalid delivery monetary value was encountered.',
        );
    }

    const text =
        String(value);

    if (
        !/^\d{1,10}(?:\.\d{1,2})?$/
            .test(text)
    ) {
        throw createControllerError(
            'An invalid delivery monetary value was encountered.',
        );
    }

    const amount =
        Number(text);

    if (
        !Number.isFinite(amount)

        || amount < 0

        || amount > 9999999999.99
    ) {
        throw createControllerError(
            'The delivery monetary value exceeds supported limits.',
        );
    }

    return amount;
}

/* =========================================================
   MINOR UNIT SERIALIZATION
========================================================= */

function serializeMinorUnits(value) {
    return serializeInteger(
        value,

        {
            nullable:
                true,

            minimum:
                0,

            maximum:
                999999999999,
        },
    );
}

/* =========================================================
   CURRENCY SERIALIZATION
========================================================= */

function serializeCurrency(value) {
    if (
        typeof value !== 'string'

        || !/^[A-Z]{3}$/.test(value)
    ) {
        throw createControllerError(
            'An invalid delivery currency was encountered.',
        );
    }

    return value;
}

/* =========================================================
   COUNTRY SERIALIZATION
========================================================= */

function serializeCountry(
    value,

    {
        nullable = true,
    } = {},
) {
    if (value == null && nullable) {
        return null;
    }

    if (
        typeof value !== 'string'

        || !/^[A-Z]{2}$/.test(value)
    ) {
        throw createControllerError(
            'An invalid delivery country was encountered.',
        );
    }

    return value;
}

/* =========================================================
   DATE SERIALIZATION
========================================================= */

function serializeDate(value) {
    if (value == null) {
        return null;
    }

    if (
        typeof value !== 'string'

        && !(value instanceof Date)
    ) {
        throw createControllerError(
            'An invalid delivery date was encountered.',
        );
    }

    const date =
        value instanceof Date

            ? value

            : new Date(value);

    if (
        Number.isNaN(date.getTime())
    ) {
        throw createControllerError(
            'An invalid delivery date was encountered.',
        );
    }

    return date.toISOString();
}

/* =========================================================
   ARRAY SERIALIZATION
========================================================= */

function serializeArray(
    value,

    serializer,

    {
        optional = false,
    } = {},
) {
    if (
        value == null

        && optional
    ) {
        return [];
    }

    if (
        !Array.isArray(value)

        || value.length >
        DELIVERY_CONTROLLER_CONFIG
            .MAX_RESPONSE_ITEMS
    ) {
        throw createControllerError(
            'An invalid delivery response collection was encountered.',
        );
    }

    return value.map(
        serializer,
    );
}

/* =========================================================
   TEXT COLLECTION SERIALIZATION
========================================================= */

function serializeTextArray(value) {
    return serializeArray(
        value,

        (item) =>
            serializeText(
                item,

                {
                    nullable:
                        false,

                    maxLength:
                        150,
                },
            ),

        {
            optional:
                true,
        },
    );
}

function serializeCountries(value) {
    return serializeArray(
        value,

        (item) =>
            serializeCountry(
                item,

                {
                    nullable:
                        false,
                },
            ),

        {
            optional:
                true,
        },
    );
}

/* =========================================================
   INTEGRATION BLOCKER SERIALIZATION

   Only machine-readable blocker codes are exposed.
   Internal error details are not returned.
========================================================= */

function serializeBlockers(value) {
    return serializeArray(
        value,

        (item) => {
            if (
                typeof item !== 'string'

                || !/^[A-Z][A-Z0-9_]{0,99}$/
                    .test(item)
            ) {
                throw createControllerError(
                    'An invalid delivery integration blocker was encountered.',
                );
            }

            return item;
        },

        {
            optional:
                true,
        },
    );
}

/* =========================================================
   CAPABILITY SERIALIZATION

   Explicitly allowlist known integration capabilities.

   Missing capability flags are treated as unsupported.
========================================================= */

const DELIVERY_CAPABILITY_FIELDS =
    Object.freeze([
        'databaseDeliveryMethods',

        'activeMethodFiltering',

        'currencyCompatibility',

        'authoritativeBasePricing',

        'transactionalMethodLocking',

        'configuredPickupLocation',

        'orderDeliverySnapshots',

        'customerScopedOrderLookup',

        'orderTrackingFields',

        'destinationCoverageVerification',

        'destinationSpecificPricing',

        'deliveryZones',

        'multiplePickupPoints',

        'carrierRateIntegration',

        'carrierTrackingIntegration',

        'deliveryCapacityManagement',

        'deliveryTimeSlots',

        'shipmentLifecycle',

        'trackingEventHistory',

        'persistentDeliveryQuotes',

        'guestOrderAccessVerification',

        'savedAddressOwnershipIntegration',
    ]);

function serializeDeliveryCapabilities(value) {
    if (value == null) {
        return Object.fromEntries(
            DELIVERY_CAPABILITY_FIELDS.map(
                (field) => [
                    field,

                    false,
                ],
            ),
        );
    }

    requireResponseObject(
        value,

        'deliveryCapabilities',
    );

    return Object.fromEntries(
        DELIVERY_CAPABILITY_FIELDS.map(
            (field) => [
                field,

                value[field] === true,
            ],
        ),
    );
}

/* =========================================================
   DESTINATION SERIALIZATION

   No customer address identifiers or personal
   contact information are exposed here.
========================================================= */

export function serializeDeliveryDestination(value) {
    if (value == null) {
        return null;
    }

    requireResponseObject(
        value,

        'deliveryDestination',
    );

    return {
        country:
            serializeCountry(
                value.country,
            ),

        county:
            serializeText(
                value.county,

                {
                    maxLength:
                        150,
                },
            ),

        city:
            serializeText(
                value.city,

                {
                    maxLength:
                        150,
                },
            ),

        area:
            serializeText(
                value.area,

                {
                    maxLength:
                        150,
                },
            ),

        postalCode:
            serializeText(
                value.postalCode,

                {
                    maxLength:
                        20,
                },
            ),
    };
}

/* =========================================================
   COVERAGE STATUS SERIALIZATION
========================================================= */

const DELIVERY_COVERAGE_STATUSES =
    new Set([
        'unsupported',

        'unverified',

        'pickup_location_configured',

        'verified',
    ]);

function serializeCoverageStatus(value) {
    if (value == null) {
        return 'unverified';
    }

    if (
        !DELIVERY_COVERAGE_STATUSES
            .has(value)
    ) {
        throw createControllerError(
            'An invalid delivery coverage status was encountered.',
        );
    }

    /*
     * Verified coverage is not supported by the
     * current Delivery integration.
     */

    if (value === 'verified') {
        throw createControllerError(
            'Verified delivery coverage is not supported by the current integration.',
        );
    }

    return value;
}

/* =========================================================
   DELIVERY COVERAGE SERIALIZATION

   Country compatibility must not be converted into
   verified destination coverage.
========================================================= */

export function serializeDeliveryCoverage(value) {
    if (value == null) {
        return null;
    }

    requireResponseObject(
        value,

        'deliveryCoverage',
    );

    const countrySupported =
        serializeBoolean(
            value.countrySupported,
        );

    const coverageStatus =
        serializeCoverageStatus(
            value.coverageStatus,
        );

    if (
        value.destinationVerified === true

        || value.covered === true
    ) {
        throw createControllerError(
            'The delivery service returned unsupported verified coverage.',
        );
    }

    return {
        destination:
            serializeDeliveryDestination(
                value.destination,
            ),

        countrySupported,

        covered:
            countrySupported

                ? serializeNullableBoolean(
                    value.covered,
                )

                : false,

        destinationVerified:
            false,

        coverageStatus,

        requiresDestinationVerification:
            value.requiresDestinationVerification
            !== false,

        pickupLocationConfigured:
            serializeBoolean(
                value.pickupLocationConfigured,
            ),

        reason:
            serializeText(
                value.reason,

                {
                    maxLength:
                        150,
                },
            ),
    };
}

/* =========================================================
   DELIVERY METHOD TYPE SERIALIZATION
========================================================= */

function serializeDeliveryMethodType(
    value,

    isPickup,
) {
    if (isPickup === true) {
        return 'pickup';
    }

    if (
        value == null

        || value === 'delivery'

        || value === 'doorstep'
    ) {
        return 'doorstep';
    }

    throw createControllerError(
        'An invalid delivery method type was encountered.',
    );
}

/* =========================================================
   DELIVERY METHOD SERIALIZATION

   Public methods are provisional selections.

   Availability does not mean guaranteed fulfillment.
========================================================= */

export function serializeDeliveryMethod(value) {
    requireResponseObject(
        value,

        'deliveryMethod',
    );

    const id =
        serializeIdentifier(
            value.id
            ?? value.deliveryMethodId,

            {
                nullable:
                    false,
            },
        );

    const isPickup =
        serializeBoolean(
            value.isPickup,
        );

    const isActive =
        serializeBoolean(
            value.isActive,
        );

    const enabled =
        isActive

        && serializeBoolean(
            value.enabled,
        );

    const coverage =
        serializeDeliveryCoverage(
            value.coverage,
        );

    const available =
        enabled

        && serializeBoolean(
            value.available,
        )

        && coverage?.countrySupported
        !== false

        && coverage?.covered
        !== false;

    const price =
        serializeMoney(
            value.price,
        );

    if (
        value.isFinal === true

        || value.isGuaranteed === true

        || value.canFinalizeDelivery === true

        || value.destinationVerified === true

        || value.destinationCoverageVerified === true
    ) {
        throw createControllerError(
            'The delivery method contains unsupported final delivery guarantees.',
        );
    }

    return {
        id,

        deliveryMethodId:
            id,

        name:
            serializeText(
                value.name,

                {
                    nullable:
                        false,

                    maxLength:
                        150,
                },
            ),

        code:
            serializeText(
                value.code,

                {
                    nullable:
                        false,

                    maxLength:
                        50,
                },
            ),

        description:
            serializeText(
                value.description,

                {
                    maxLength:
                        1000,
                },
            ),

        type:
            serializeDeliveryMethodType(
                value.type,

                isPickup,
            ),

        isPickup,

        isActive,

        enabled,

        available,

        unavailableReason:
            serializeText(
                value.unavailableReason,
            ),

        currency:
            serializeCurrency(
                value.currency,
            ),

        price,

        amount:
            price,

        basePrice:
            price,

        deliveryAmount:
            price,

        estimatedDelivery:
            serializeText(
                value.estimatedDelivery,

                {
                    maxLength:
                        150,
                },
            ),

        minimumDeliveryDays:
            serializeInteger(
                value.minimumDeliveryDays,
            ),

        maximumDeliveryDays:
            serializeInteger(
                value.maximumDeliveryDays,
            ),

        pickupLocation:
            isPickup

                ? serializeText(
                    value.pickupLocation,
                )

                : null,

        pickupPointId:
            null,

        supportedCountries:
            serializeCountries(
                value.supportedCountries,
            ),

        /*
         * Verified regional coverage is not supported.
         */

        supportedCounties:
            [],

        supportedCities:
            [],

        supportedAreas:
            [],

        coverage,

        coverageStatus:
            coverage?.coverageStatus
            ?? serializeCoverageStatus(
                value.coverageStatus,
            ),

        destinationVerified:
            false,

        destinationCoverageVerified:
            false,

        authoritativeBasePrice:
            serializeBoolean(
                value.authoritativeBasePrice,
            ),

        requiresDestinationVerification:
            !isPickup,

        isEstimate:
            true,

        isGuaranteed:
            false,

        isFinal:
            false,

        canFinalizeDelivery:
            false,

        sortOrder:
            serializeInteger(
                value.sortOrder,
            ),
    };
}

/* =========================================================
   DELIVERY CONFIGURATION SERIALIZATION
========================================================= */

export function serializeDeliveryConfig(value) {
    requireResponseObject(
        value,

        'deliveryConfiguration',
    );

    const enabled =
        serializeBoolean(
            value.enabled,
        );

    const estimatesEnabled =
        enabled

        && serializeBoolean(
            value.estimatesEnabled,
        );

    const pickupEnabled =
        enabled

        && serializeBoolean(
            value.pickupEnabled,
        );

    const ordersEnabled =
        serializeBoolean(
            value.ordersEnabled,
        );

    return {
        enabled,

        shippingEnabled:
            enabled,

        estimatesEnabled,

        shippingEstimatesEnabled:
            estimatesEnabled,

        isMock:
            false,

        currency:
            serializeCurrency(
                value.currency,
            ),

        country:
            serializeCountry(
                value.country,

                {
                    nullable:
                        false,
                },
            ),

        supportedCountries:
            serializeCountries(
                value.supportedCountries,
            ),

        pickupEnabled,

        pickupLocation:
            pickupEnabled

                ? serializeText(
                    value.pickupLocation,
                )

                : null,

        pickupLocationConfigured:
            serializeBoolean(
                value.pickupLocationConfigured,
            ),

        quoteExpiryMinutes:
            serializeInteger(
                value.quoteExpiryMinutes,

                {
                    minimum:
                        1,
                },
            ),

        ordersEnabled,

        customerOrderTrackingEnabled:
            ordersEnabled

            && serializeBoolean(
                value.customerOrderTrackingEnabled,
            ),

        guestOrderTrackingEnabled:
            false,

        authoritativeBasePricing:
            serializeBoolean(
                value.authoritativeBasePricing,
            ),

        destinationCoverageVerified:
            false,

        finalDeliveryPricingReady:
            false,

        carrierIntegrationEnabled:
            false,

        liveTrackingAvailable:
            false,

        multiplePickupPointsSupported:
            false,

        deliveryTimeSlotsSupported:
            false,

        persistentDeliveryQuotesSupported:
            false,

        savedAddressSelectionSupported:
            false,

        canFinalizeDelivery:
            false,

        capabilities:
            serializeDeliveryCapabilities(
                value.capabilities,
            ),

        blockers:
            serializeBlockers(
                value.blockers,
            ),

        message:
            serializeText(
                value.message,
            ),
    };
}

/* =========================================================
   DELIVERY METHOD COLLECTION SERIALIZATION
========================================================= */

export function serializeDeliveryMethods(value) {
    requireResponseObject(
        value,

        'deliveryMethods',
    );

    const items =
        serializeArray(
            value.items,

            serializeDeliveryMethod,
        );

    return {
        items,

        methods:
            items,

        deliveryMethods:
            items,

        count:
            items.length,

        currency:
            serializeCurrency(
                value.currency,
            ),

        destination:
            serializeDeliveryDestination(
                value.destination,
            ),

        destinationCoverageVerified:
            false,

        estimatesOnly:
            true,

        canFinalizeDelivery:
            false,

        message:
            serializeText(
                value.message,
            ),
    };
}

/* =========================================================
   COVERAGE RESULT SERIALIZATION
========================================================= */

export function serializeDeliveryCoverageResult(
    value,
) {
    requireResponseObject(
        value,

        'deliveryCoverageResult',
    );

    const coverage =
        serializeDeliveryCoverage(
            value,
        );

    return {
        ...coverage,

        currency:
            serializeCurrency(
                value.currency,
            ),

        deliveryMethod:
            value.deliveryMethod == null

                ? null

                : serializeDeliveryMethod(
                    value.deliveryMethod,
                ),

        /*
         * This field represents verified serviceability,
         * not provisional delivery method availability.
         */

        available:
            false,

        canFinalizeDelivery:
            false,

        message:
            serializeText(
                value.message,
            ),
    };
}

/* =========================================================
   DELIVERY PRICING SERIALIZATION

   Base pricing originates from delivery_methods.

   Destination-specific pricing, additional charges
   and tax remain unverified.
========================================================= */

export function serializeDeliveryPricing(value) {
    requireResponseObject(
        value,

        'deliveryPricing',
    );

    if (
        value.isFinal === true

        || value.destinationSpecificPrice === true

        || value.additionalChargesVerified === true

        || value.taxCalculated === true
    ) {
        throw createControllerError(
            'The delivery pricing contains unsupported final pricing information.',
        );
    }

    return {
        deliveryMethodId:
            serializeIdentifier(
                value.deliveryMethodId,

                {
                    nullable:
                        false,
                },
            ),

        deliveryMethodCode:
            serializeText(
                value.deliveryMethodCode,

                {
                    nullable:
                        false,

                    maxLength:
                        50,
                },
            ),

        currency:
            serializeCurrency(
                value.currency,
            ),

        basePrice:
            serializeMoney(
                value.basePrice,
            ),

        basePriceMinorUnits:
            serializeMinorUnits(
                value.basePriceMinorUnits,
            ),

        deliveryAmount:
            serializeMoney(
                value.deliveryAmount,
            ),

        deliveryMinorUnits:
            serializeMinorUnits(
                value.deliveryMinorUnits,
            ),

        priceSource:
            'delivery_methods',

        authoritativeBasePrice:
            serializeBoolean(
                value.authoritativeBasePrice,
            ),

        destinationSpecificPrice:
            false,

        additionalChargesVerified:
            false,

        taxCalculated:
            false,

        isEstimate:
            true,

        isFinal:
            false,
    };
}

/* =========================================================
   DELIVERY ESTIMATE SERIALIZATION

   Delivery estimates are not persistent quotations.

   The Checkout module remains responsible for
   signed checkout quotation identifiers.
========================================================= */

export function serializeDeliveryEstimate(value) {
    requireResponseObject(
        value,

        'deliveryEstimate',
    );

    if (
        value.quoteId != null

        || value.id != null

        || value.persisted === true

        || value.isFinal === true

        || value.isGuaranteed === true

        || value.canFinalizeDelivery === true

        || value.destinationVerified === true

        || value.destinationCoverageVerified === true
    ) {
        throw createControllerError(
            'The delivery estimate contains unsupported final quotation information.',
        );
    }

    const deliveryMethod =
        serializeDeliveryMethod(
            value.deliveryMethod,
        );

    const pricing =
        serializeDeliveryPricing(
            value.pricing,
        );

    const coverage =
        serializeDeliveryCoverage(
            value.coverage,
        );

    const amount =
        serializeMoney(
            value.deliveryAmount,
        );

    const currency =
        serializeCurrency(
            value.currency,
        );

    const deliveryMethodId =
        serializeIdentifier(
            value.deliveryMethodId,

            {
                nullable:
                    false,
            },
        );

    const deliveryMinorUnits =
        serializeMinorUnits(
            value.deliveryMinorUnits,
        );

    const estimatedAt =
        serializeDate(
            value.estimatedAt,
        );

    const expiresAt =
        serializeDate(
            value.expiresAt,
        );

    /*
     * Validate consistency between the service's
     * estimate and its nested pricing information.
     *
     * No new price calculation is performed here.
     */

    if (
        deliveryMethod.id !== deliveryMethodId

        || pricing.deliveryMethodId
        !== deliveryMethodId

        || deliveryMethod.currency !== currency

        || pricing.currency !== currency

        || pricing.deliveryAmount !== amount

        || deliveryMethod.price !== amount

        || pricing.deliveryMinorUnits
        !== deliveryMinorUnits

        || !estimatedAt

        || !expiresAt

        || Date.parse(expiresAt)
        <= Date.parse(estimatedAt)
    ) {
        throw createControllerError(
            'The delivery estimate response is inconsistent.',
        );
    }

    return {
        id:
            null,

        quoteId:
            null,

        deliveryMethodId,

        deliveryMethodCode:
            serializeText(
                value.deliveryMethodCode,

                {
                    nullable:
                        false,

                    maxLength:
                        50,
                },
            ),

        deliveryMethod,

        destination:
            serializeDeliveryDestination(
                value.destination,
            ),

        currency,

        amount,

        price:
            amount,

        shippingAmount:
            amount,

        deliveryAmount:
            amount,

        deliveryMinorUnits,

        estimatedDelivery:
            serializeText(
                value.estimatedDelivery,

                {
                    maxLength:
                        150,
                },
            ),

        isPickup:
            deliveryMethod.isPickup,

        pickupLocation:
            deliveryMethod.isPickup

                ? serializeText(
                    value.pickupLocation,
                )

                : null,

        pickupPointId:
            null,

        coverage,

        pricing,

        destinationVerified:
            false,

        destinationCoverageVerified:
            false,

        requiresDestinationVerification:
            !deliveryMethod.isPickup,

        authoritativeBasePrice:
            serializeBoolean(
                value.authoritativeBasePrice,
            ),

        isEstimate:
            true,

        isGuaranteed:
            false,

        isFinal:
            false,

        persisted:
            false,

        canFinalizeDelivery:
            false,

        estimatedAt,

        expiresAt,

        blockers:
            serializeBlockers(
                value.blockers,
            ),

        message:
            serializeText(
                value.message,
            ),
    };
}

/* =========================================================
   CONFIGURED PICKUP LOCATION SERIALIZATION

   No unsupported pickup-point identifiers,
   coordinates, opening hours or capacity values
   are generated.
========================================================= */

function serializePickupLocation(value) {
    if (value == null) {
        return null;
    }

    requireResponseObject(
        value,

        'pickupLocation',
    );

    return {
        name:
            serializeText(
                value.name,
            ),

        location:
            serializeText(
                value.location,
            ),

        country:
            serializeCountry(
                value.country,
            ),

        source:
            'configuration',

        pickupPointId:
            null,

        openingHours:
            null,

        latitude:
            null,

        longitude:
            null,

        capacityVerified:
            false,
    };
}

/* =========================================================
   PICKUP OPTIONS SERIALIZATION
========================================================= */

export function serializePickupOptions(value) {
    requireResponseObject(
        value,

        'pickupOptions',
    );

    const enabled =
        serializeBoolean(
            value.enabled,
        );

    const items =
        serializeArray(
            value.items,

            serializeDeliveryMethod,
        );

    if (
        items.some(
            (method) =>
                method.isPickup !== true,
        )
    ) {
        throw createControllerError(
            'The pickup options contain a non-pickup delivery method.',
        );
    }

    if (
        !enabled

        && items.length > 0
    ) {
        throw createControllerError(
            'Disabled pickup options contain active delivery methods.',
        );
    }

    return {
        enabled,

        available:
            enabled

            && items.some(
                (method) =>
                    method.available === true,
            ),

        currency:
            serializeCurrency(
                value.currency,
            ),

        country:
            serializeCountry(
                value.country,

                {
                    nullable:
                        false,
                },
            ),

        items,

        methods:
            items,

        pickupPoints:
            [],

        pickupLocation:
            enabled

                ? serializeText(
                    value.pickupLocation,
                )

                : null,

        location:
            enabled

                ? serializePickupLocation(
                    value.location,
                )

                : null,

        multiplePickupPointsSupported:
            false,

        capacityVerified:
            false,

        canFinalizeDelivery:
            false,

        message:
            serializeText(
                value.message,
            ),
    };
}

/* =========================================================
   TRACKING URL SERIALIZATION

   Only HTTP and HTTPS URLs without embedded
   credentials are permitted.

   The controller never fetches tracking URLs.
========================================================= */

export function serializeTrackingUrl(value) {
    if (
        typeof value !== 'string'

        || !value.trim()

        || value.length >
        DELIVERY_CONTROLLER_CONFIG
            .MAX_TRACKING_URL_LENGTH
    ) {
        return null;
    }

    try {
        const url =
            new URL(value);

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
   HISTORICAL DELIVERY METHOD SERIALIZATION

   Current delivery method metadata is not a
   historical order snapshot.

   Do not include current delivery prices in
   historical order delivery responses.
========================================================= */

function serializeHistoricalDeliveryMethod(value) {
    if (value == null) {
        return null;
    }

    requireResponseObject(
        value,

        'historicalDeliveryMethod',
    );

    const isPickup =
        serializeBoolean(
            value.isPickup,
        );

    return {
        id:
            serializeIdentifier(
                value.id,
            ),

        name:
            serializeText(
                value.name,

                {
                    maxLength:
                        150,
                },
            ),

        code:
            serializeText(
                value.code,

                {
                    maxLength:
                        50,
                },
            ),

        type:
            serializeDeliveryMethodType(
                value.type,

                isPickup,
            ),

        isPickup,

        isActive:
            serializeBoolean(
                value.isActive,
            ),

        estimatedDelivery:
            serializeText(
                value.estimatedDelivery,

                {
                    maxLength:
                        150,
                },
            ),

        historicalSnapshot:
            false,

        currentMetadata:
            true,
    };
}

/* =========================================================
   ORDER DELIVERY ADDRESS SERIALIZATION

   Only called for customer-owned order records.

   Customer delivery history omits full addresses.
========================================================= */

function serializeOrderDeliveryAddress(value) {
    if (value == null) {
        return null;
    }

    requireResponseObject(
        value,

        'orderDeliveryAddress',
    );

    return {
        address:
            serializeText(
                value.address,

                {
                    maxLength:
                        500,
                },
            ),

        city:
            serializeText(
                value.city,

                {
                    maxLength:
                        150,
                },
            ),

        county:
            serializeText(
                value.county,

                {
                    maxLength:
                        150,
                },
            ),

        country:
            serializeCountry(
                value.country,
            ),

        notes:
            serializeText(
                value.notes,

                {
                    maxLength:
                        1000,
                },
            ),
    };
}

/* =========================================================
   ORDER STATUS SERIALIZATION

   Preserve the stored order status.

   Do not derive shipment or delivery status from
   order status.
========================================================= */

function serializeOrderStatus(value) {
    return serializeText(
        value,

        {
            nullable:
                false,

            maxLength:
                50,
        },
    );
}

function serializePaymentStatus(value) {
    return serializeText(
        value,

        {
            maxLength:
                50,
        },
    );
}

/* =========================================================
   ORDER DELIVERY SERIALIZATION
========================================================= */

export function serializeCustomerOrderDelivery(
    value,

    {
        includeAddress = true,
    } = {},
) {
    requireResponseObject(
        value,

        'customerOrderDelivery',
    );

    const orderId =
        serializeIdentifier(
            value.orderId
            ?? value.id,

            {
                nullable:
                    false,
            },
        );

    const orderStatus =
        serializeOrderStatus(
            value.orderStatus
            ?? value.status,
        );

    const deliveryAmount =
        serializeMoney(
            value.deliveryAmount,
        );

    const trackingNumber =
        serializeText(
            value.trackingNumber,

            {
                maxLength:
                    150,
            },
        );

    const trackingUrl =
        serializeTrackingUrl(
            value.trackingUrl,
        );

    return {
        id:
            orderId,

        orderId,

        orderNumber:
            serializeText(
                value.orderNumber,

                {
                    nullable:
                        false,

                    maxLength:
                        50,
                },
            ),

        status:
            orderStatus,

        orderStatus,

        paymentStatus:
            serializePaymentStatus(
                value.paymentStatus,
            ),

        /*
         * Shipment lifecycle data is not currently
         * available in the Delivery repository.
         */

        deliveryStatus:
            null,

        deliveryMethodId:
            serializeIdentifier(
                value.deliveryMethodId,
            ),

        deliveryMethod:
            serializeHistoricalDeliveryMethod(
                value.deliveryMethod,
            ),

        deliveryAddress:
            includeAddress

                ? serializeOrderDeliveryAddress(
                    value.deliveryAddress,
                )

                : null,

        currency:
            serializeCurrency(
                value.currency,
            ),

        deliveryAmount,

        shippingAmount:
            deliveryAmount,

        deliveryMinorUnits:
            serializeMinorUnits(
                value.deliveryMinorUnits,
            ),

        historicalDeliveryAmount:
            true,

        historicalMethodSnapshotAvailable:
            false,

        trackingNumber,

        trackingUrl,

        trackingAvailable:
            Boolean(
                trackingNumber
                || trackingUrl,
            ),

        carrier:
            null,

        shipmentId:
            null,

        estimatedArrival:
            null,

        shippedAt:
            null,

        deliveredAt:
            null,

        trackingHistoryAvailable:
            false,

        liveTrackingAvailable:
            false,

        createdAt:
            serializeDate(
                value.createdAt,
            ),

        updatedAt:
            serializeDate(
                value.updatedAt,
            ),
    };
}

/* =========================================================
   CUSTOMER ORDER TRACKING SERIALIZATION

   Only stored order tracking information is exposed.

   Do not generate:
   - Carrier names
   - Shipment identifiers
   - Tracking events
   - Estimated arrival dates
   - Shipment timestamps
   - Delivery timestamps
========================================================= */

export function serializeCustomerOrderTracking(
    value,
) {
    requireResponseObject(
        value,

        'customerOrderTracking',
    );

    const orderStatus =
        serializeOrderStatus(
            value.orderStatus
            ?? value.status,
        );

    const trackingNumber =
        serializeText(
            value.trackingNumber,

            {
                maxLength:
                    150,
            },
        );

    const trackingUrl =
        serializeTrackingUrl(
            value.trackingUrl,
        );

    return {
        orderId:
            serializeIdentifier(
                value.orderId,

                {
                    nullable:
                        false,
                },
            ),

        orderNumber:
            serializeText(
                value.orderNumber,

                {
                    nullable:
                        false,

                    maxLength:
                        50,
                },
            ),

        status:
            orderStatus,

        orderStatus,

        paymentStatus:
            serializePaymentStatus(
                value.paymentStatus,
            ),

        deliveryStatus:
            null,

        deliveryMethodId:
            serializeIdentifier(
                value.deliveryMethodId,
            ),

        deliveryMethod:
            serializeHistoricalDeliveryMethod(
                value.deliveryMethod,
            ),

        trackingNumber,

        trackingUrl,

        trackingAvailable:
            Boolean(
                trackingNumber
                || trackingUrl,
            ),

        carrier:
            null,

        shipmentId:
            null,

        estimatedArrival:
            null,

        shippedAt:
            null,

        deliveredAt:
            null,

        events:
            [],

        trackingEvents:
            [],

        trackingHistoryAvailable:
            false,

        liveTrackingAvailable:
            false,

        updatedAt:
            serializeDate(
                value.updatedAt,
            ),

        message:
            serializeText(
                value.message,
            ),
    };
}

/* =========================================================
   DELIVERY HISTORY PAGINATION SERIALIZATION
========================================================= */

function serializeDeliveryPagination(value) {
    requireResponseObject(
        value,

        'deliveryPagination',
    );

    const limit =
        serializeInteger(
            value.limit,

            {
                nullable:
                    false,

                minimum:
                    1,

                maximum:
                    100,
            },
        );

    const offset =
        serializeInteger(
            value.offset,

            {
                nullable:
                    false,

                maximum:
                    100000,
            },
        );

    const hasMore =
        serializeBoolean(
            value.hasMore,
        );

    const nextOffset =
        serializeInteger(
            value.nextOffset,

            {
                maximum:
                    100000,
            },
        );

    if (
        nextOffset !== null

        && (
            !hasMore

            || nextOffset !== offset + limit
        )
    ) {
        throw createControllerError(
            'The delivery pagination response is inconsistent.',
        );
    }

    return {
        limit,

        offset,

        hasMore,

        nextOffset,

        paginationLimitReached:
            hasMore

            && nextOffset === null

            && serializeBoolean(
                value.paginationLimitReached,
            ),
    };
}

/* =========================================================
   CUSTOMER DELIVERY HISTORY SERIALIZATION

   Full delivery addresses are deliberately excluded
   even if a future service implementation returns
   them in the collection.
========================================================= */

export function serializeCustomerDeliveryHistory(
    value,
) {
    requireResponseObject(
        value,

        'customerDeliveryHistory',
    );

    const items =
        serializeArray(
            value.items,

            (item) =>
                serializeCustomerOrderDelivery(
                    item,

                    {
                        includeAddress:
                            false,
                    },
                ),
        );

    const pagination =
        serializeDeliveryPagination(
            value.pagination,
        );

    if (
        items.length > pagination.limit
    ) {
        throw createControllerError(
            'The delivery history exceeds the requested page size.',
        );
    }

    return {
        items,

        deliveries:
            items,

        count:
            items.length,

        pagination,

        limit:
            pagination.limit,

        offset:
            pagination.offset,

        hasMore:
            pagination.hasMore,

        nextOffset:
            pagination.nextOffset,

        trackingHistoryAvailable:
            false,

        liveTrackingAvailable:
            false,
    };
}

/* =========================================================
   PUBLIC CONTROLLERS
========================================================= */

/* =========================================================
   GET DELIVERY CONFIGURATION

   Configuration discovery must remain available even
   when delivery services are disabled.

   Do not add a shipping-enabled guard here.
========================================================= */

export const getDeliveryConfigController =
    createDeliveryController(
        async (req, res) => {
            const query =
                getValidatedDeliveryQuery(
                    req,

                    DELIVERY_CONTROLLER_OPERATIONS
                        .CONFIG,
                );

            const result =
                await deliveryService
                    .getDeliveryConfig(
                        query,
                    );

            return sendOk(
                res,

                serializeDeliveryConfig(
                    result,
                ),
            );
        },
    );

/* =========================================================
   GET DELIVERY METHODS

   Public delivery method discovery.

   Existing Checkout delivery method endpoints
   remain owned by the Checkout module.
========================================================= */

export const getDeliveryMethodsController =
    createDeliveryController(
        async (req, res) => {
            const query =
                getValidatedDeliveryQuery(
                    req,

                    DELIVERY_CONTROLLER_OPERATIONS
                        .METHODS,
                );

            const result =
                await deliveryService
                    .getDeliveryMethods(
                        query,
                    );

            return sendOk(
                res,

                serializeDeliveryMethods(
                    result,
                ),
            );
        },
    );

/* =========================================================
   GET INDIVIDUAL DELIVERY METHOD

   The supplied validation contract uses query
   parameters for delivery method selection.

   Do not substitute unvalidated route parameters.
========================================================= */

export const getDeliveryMethodController =
    createDeliveryController(
        async (req, res) => {
            const query =
                getValidatedDeliveryQuery(
                    req,

                    DELIVERY_CONTROLLER_OPERATIONS
                        .METHOD,
                );

            const result =
                await deliveryService
                    .getDeliveryMethod(
                        query,
                    );

            return sendOk(
                res,

                serializeDeliveryMethod(
                    result,
                ),
            );
        },
    );

/* =========================================================
   CHECK DELIVERY COVERAGE

   Returns country compatibility and provisional
   coverage information.

   Does not guarantee destination serviceability.
========================================================= */

export const checkDeliveryCoverageController =
    createDeliveryController(
        async (req, res) => {
            const body =
                getValidatedDeliveryBody(
                    req,

                    DELIVERY_CONTROLLER_OPERATIONS
                        .COVERAGE,
                );

            const result =
                await deliveryService
                    .checkDeliveryCoverage(
                        body,
                    );

            return sendOk(
                res,

                serializeDeliveryCoverageResult(
                    result,
                ),
            );
        },
    );

/* =========================================================
   CREATE DELIVERY ESTIMATE

   Returns a provisional delivery estimate.

   This is not a persistent resource creation
   operation, so HTTP 200 is appropriate.

   Does not:
   - Modify a cart
   - Reserve delivery capacity
   - Create a signed checkout quote
   - Create a shipment
========================================================= */

export const createDeliveryEstimateController =
    createDeliveryController(
        async (req, res) => {
            const body =
                getValidatedDeliveryBody(
                    req,

                    DELIVERY_CONTROLLER_OPERATIONS
                        .ESTIMATE,
                );

            const result =
                await deliveryService
                    .createDeliveryEstimate(
                        body,
                    );

            return sendOk(
                res,

                serializeDeliveryEstimate(
                    result,
                ),
            );
        },
    );

/* =========================================================
   GET PICKUP OPTIONS

   Returns the configured pickup location and active
   pickup methods when supported.

   Does not expose artificial pickup-point IDs.
========================================================= */

export const getPickupOptionsController =
    createDeliveryController(
        async (req, res) => {
            const query =
                getValidatedDeliveryQuery(
                    req,

                    DELIVERY_CONTROLLER_OPERATIONS
                        .PICKUP_OPTIONS,
                );

            const result =
                await deliveryService
                    .getPickupOptions(
                        query,
                    );

            return sendOk(
                res,

                serializePickupOptions(
                    result,
                ),
            );
        },
    );

/* =========================================================
   AUTHENTICATED CUSTOMER CONTROLLERS
========================================================= */

/* =========================================================
   GET CUSTOMER ORDER DELIVERY

   Requires authenticated customer access.

   The repository scopes order retrieval to the
   authenticated customer's identifier.

   Full delivery addresses are returned only
   through this authorized individual operation.
========================================================= */

export const getCustomerOrderDeliveryController =
    createDeliveryController(
        async (req, res) => {
            assertAuthenticatedDeliveryCustomer(
                req,
            );

            const selection =
                getValidatedDeliveryOrderSelection(
                    req,

                    DELIVERY_CONTROLLER_OPERATIONS
                        .ORDER_DELIVERY,
                );

            const result =
                await deliveryService
                    .getCustomerOrderDelivery(
                        req,

                        selection,
                    );

            return sendOk(
                res,

                serializeCustomerOrderDelivery(
                    result,
                ),
            );
        },
    );

/* =========================================================
   GET CUSTOMER ORDER TRACKING

   Returns stored order tracking information.

   This controller must not be mounted as a public
   guest tracking endpoint.

   Existing Orders tracking paths must not be
   registered twice.
========================================================= */

export const getCustomerOrderTrackingController =
    createDeliveryController(
        async (req, res) => {
            assertAuthenticatedDeliveryCustomer(
                req,
            );

            const selection =
                getValidatedDeliveryOrderSelection(
                    req,

                    DELIVERY_CONTROLLER_OPERATIONS
                        .ORDER_TRACKING,
                );

            const result =
                await deliveryService
                    .getCustomerOrderTracking(
                        req,

                        selection,
                    );

            return sendOk(
                res,

                serializeCustomerOrderTracking(
                    result,
                ),
            );
        },
    );

/* =========================================================
   GET CUSTOMER DELIVERY HISTORY

   Returns paginated delivery records for the
   authenticated customer.

   Full delivery addresses are excluded.
========================================================= */

export const getOrderDeliveryHistoryController =
    createDeliveryController(
        async (req, res) => {
            assertAuthenticatedDeliveryCustomer(
                req,
            );

            const query =
                getValidatedDeliveryQuery(
                    req,

                    DELIVERY_CONTROLLER_OPERATIONS
                        .DELIVERY_HISTORY,
                );

            const result =
                await deliveryService
                    .getOrderDeliveryHistory(
                        req,

                        query,
                    );

            return sendOk(
                res,

                serializeCustomerDeliveryHistory(
                    result,
                ),
            );
        },
    );

/* =========================================================
   CUSTOMER DELIVERY HISTORY ALIAS

   Provides naming compatibility for future Orders
   integration without duplicating controller logic.
========================================================= */

export const getCustomerDeliveryHistoryController =
    getOrderDeliveryHistoryController;

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default Object.freeze({
    DELIVERY_CONTROLLER_CONFIG,

    DELIVERY_CONTROLLER_OPERATIONS,

    DELIVERY_CONTROLLER_ERROR_CODES,

    setDeliveryResponseHeaders,

    deliveryResponseHeaders,

    getValidatedDeliveryRequest,

    getValidatedDeliveryQuery,

    getValidatedDeliveryBody,

    getValidatedDeliveryParams,

    getValidatedDeliveryOrderSelection,

    serializeDeliveryDestination,

    serializeDeliveryCoverage,

    serializeDeliveryMethod,

    serializeDeliveryConfig,

    serializeDeliveryMethods,

    serializeDeliveryCoverageResult,

    serializeDeliveryPricing,

    serializeDeliveryEstimate,

    serializePickupOptions,

    serializeTrackingUrl,

    serializeCustomerOrderDelivery,

    serializeCustomerOrderTracking,

    serializeCustomerDeliveryHistory,

    getDeliveryConfigController,

    getDeliveryMethodsController,

    getDeliveryMethodController,

    checkDeliveryCoverageController,

    createDeliveryEstimateController,

    getPickupOptionsController,

    getCustomerOrderDeliveryController,

    getCustomerOrderTrackingController,

    getOrderDeliveryHistoryController,

    getCustomerDeliveryHistoryController,
});
