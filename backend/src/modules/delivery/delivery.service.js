import {
    shippingConfig,
    ordersConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    isCustomerAuthenticated,
    getAuthenticatedCustomerId,
} from '../../middleware/authenticate.js';

import * as repository from './delivery.repository.js';

import * as validation from './delivery.validation.js';

/* =========================================================
   SUE — DELIVERY SERVICE

   File:
   src/modules/delivery/delivery.service.js

   Responsibilities:
   - Public delivery configuration
   - Delivery method discovery
   - Individual delivery method retrieval
   - Destination coverage evaluation
   - Authoritative base delivery pricing
   - Provisional delivery estimates
   - Customer pickup options
   - Customer-owned order delivery information
   - Customer-owned order tracking
   - Customer delivery history
   - Checkout delivery preparation
   - Transactional delivery preparation
   - Final delivery integration guards

   Architectural boundaries:
   - Cart owns cart state and shipping selection.
   - Checkout owns signed checkout quotations.
   - Orders owns order creation and order lifecycle.
   - Delivery owns delivery pricing and serviceability.

   This service does not create orders, reserve inventory,
   create shipments or initiate payments.
========================================================= */

/* =========================================================
   SERVICE ERROR CODES
========================================================= */

export const DELIVERY_SERVICE_ERROR_CODES =
    Object.freeze({
        SERVICE_ERROR:
            'DELIVERY_SERVICE_ERROR',

        DELIVERY_DISABLED:
            'DELIVERY_DISABLED',

        DELIVERY_ESTIMATES_DISABLED:
            'DELIVERY_ESTIMATES_DISABLED',

        DELIVERY_METHOD_NOT_FOUND:
            'DELIVERY_METHOD_NOT_FOUND',

        DELIVERY_METHOD_INACTIVE:
            'DELIVERY_METHOD_INACTIVE',

        DELIVERY_CURRENCY_MISMATCH:
            'DELIVERY_CURRENCY_MISMATCH',

        DELIVERY_DESTINATION_UNSUPPORTED:
            'DELIVERY_DESTINATION_UNSUPPORTED',

        DELIVERY_DESTINATION_UNVERIFIED:
            'DELIVERY_DESTINATION_UNVERIFIED',

        DELIVERY_PRICE_CHANGED:
            'DELIVERY_PRICE_CHANGED',

        INVALID_DELIVERY_DATA:
            'INVALID_DELIVERY_DATA',

        INVALID_DELIVERY_SELECTION:
            'INVALID_DELIVERY_SELECTION',

        INVALID_DELIVERY_ADDRESS:
            'INVALID_DELIVERY_ADDRESS',

        INVALID_DELIVERY_PRICE:
            'INVALID_DELIVERY_PRICE',

        INVALID_DELIVERY_CONTEXT:
            'INVALID_DELIVERY_CONTEXT',

        PICKUP_DISABLED:
            'PICKUP_DISABLED',

        PICKUP_LOCATION_UNAVAILABLE:
            'PICKUP_LOCATION_UNAVAILABLE',

        PICKUP_POINT_UNSUPPORTED:
            'PICKUP_POINT_UNSUPPORTED',

        CUSTOMER_AUTH_REQUIRED:
            'CUSTOMER_AUTH_REQUIRED',

        ORDERS_DISABLED:
            'ORDERS_DISABLED',

        ORDER_NOT_FOUND:
            'ORDER_NOT_FOUND',

        GUEST_ORDER_VERIFICATION_REQUIRED:
            'GUEST_ORDER_VERIFICATION_REQUIRED',

        SAVED_ADDRESS_VERIFICATION_REQUIRED:
            'SAVED_ADDRESS_VERIFICATION_REQUIRED',

        DELIVERY_TRANSACTION_REQUIRED:
            'DELIVERY_TRANSACTION_REQUIRED',

        DELIVERY_INTEGRATION_INCOMPLETE:
            'DELIVERY_INTEGRATION_INCOMPLETE',
    });

/* =========================================================
   SERVICE ERROR
========================================================= */

export class DeliveryServiceError extends ApiError {
    constructor(
        message,

        code =
        DELIVERY_SERVICE_ERROR_CODES.SERVICE_ERROR,

        statusCode = 500,

        details = null,
    ) {
        const isOperational =
            statusCode < 500
            || statusCode === 503;

        super(
            statusCode,

            message,

            {
                code,

                details,

                isOperational,

                expose:
                    isOperational,
            },
        );

        this.name =
            'DeliveryServiceError';

        Error.captureStackTrace?.(
            this,

            DeliveryServiceError,
        );
    }
}

/* =========================================================
   ERROR NORMALIZATION

   Repository and validation errors are converted into
   the existing application ApiError structure.

   Unexpected errors are forwarded to the centralized
   error handler without exposing database internals.
========================================================= */

function normalizeDeliveryServiceError(error) {
    if (error instanceof ApiError) {
        return error;
    }

    if (
        error instanceof
        repository.DeliveryRepositoryError

        || error instanceof
        validation.DeliveryValidationError
    ) {
        const statusCode =
            Number.isInteger(error.statusCode)

                && error.statusCode >= 400

                && error.statusCode <= 599

                ? error.statusCode

                : 500;

        const expose =
            statusCode < 500
            || statusCode === 503;

        return new DeliveryServiceError(
            expose

                ? error.message

                : 'An unexpected delivery service error occurred.',

            expose

                ? error.code

                : DELIVERY_SERVICE_ERROR_CODES
                    .SERVICE_ERROR,

            statusCode,

            expose

                ? error.details ?? null

                : null,
        );
    }

    return error;
}

/* =========================================================
   OPERATION EXECUTION
========================================================= */

function executeDeliveryOperation(operation) {
    try {
        return operation();
    } catch (error) {
        throw normalizeDeliveryServiceError(
            error,
        );
    }
}

async function executeAsyncDeliveryOperation(
    operation,
) {
    try {
        return await operation();
    } catch (error) {
        throw normalizeDeliveryServiceError(
            error,
        );
    }
}

/* =========================================================
   FEATURE GUARDS
========================================================= */

export function assertDeliveryEnabled() {
    return executeDeliveryOperation(
        () =>
            validation.assertDeliveryValidationEnabled(),
    );
}

export function assertDeliveryEstimatesEnabled() {
    return executeDeliveryOperation(
        () =>
            validation
                .assertDeliveryEstimateValidationEnabled(),
    );
}

export function assertPickupEnabled() {
    return executeDeliveryOperation(
        () =>
            validation.assertPickupValidationEnabled(),
    );
}

export function assertOrderDeliveryEnabled() {
    return executeDeliveryOperation(
        () =>
            validation.assertOrderDeliveryValidationEnabled(),
    );
}

/* =========================================================
   OBJECT VALIDATION
========================================================= */

function requireObject(
    value,

    field = 'input',
) {
    if (
        !value

        || typeof value !== 'object'

        || Array.isArray(value)
    ) {
        throw new DeliveryServiceError(
            `${field} must be an object.`,

            DELIVERY_SERVICE_ERROR_CODES
                .INVALID_DELIVERY_DATA,

            422,

            {
                field,
            },
        );
    }

    return value;
}

/* =========================================================
   AUTHENTICATED CUSTOMER CONTEXT

   Customer identity is obtained exclusively from
   the existing authentication middleware.

   Never accept customerId from:
   - Request bodies
   - Query parameters
   - Route parameters
   - Arbitrary request headers
========================================================= */

export function requireDeliveryCustomerContext(
    req,
) {
    return executeDeliveryOperation(() => {
        if (
            !req

            || !isCustomerAuthenticated(req)
        ) {
            throw new DeliveryServiceError(
                'Please sign in to access your order delivery information.',

                DELIVERY_SERVICE_ERROR_CODES
                    .CUSTOMER_AUTH_REQUIRED,

                401,
            );
        }

        const customerId =
            getAuthenticatedCustomerId(req);

        if (customerId == null) {
            throw new DeliveryServiceError(
                'Verified customer access is required.',

                DELIVERY_SERVICE_ERROR_CODES
                    .CUSTOMER_AUTH_REQUIRED,

                401,
            );
        }

        return validation
            .requireDeliveryCustomerContext({
                authenticated:
                    true,

                customerId,

                isGuest:
                    false,
            });
    });
}

/* =========================================================
   GUEST ORDER ACCESS GUARD

   Guest order tracking requires a separate verified
   access mechanism.

   An order number alone is not sufficient proof
   of ownership.
========================================================= */

export function assertGuestOrderDeliveryAccess() {
    return executeDeliveryOperation(
        () =>
            repository.assertGuestOrderDeliveryAccess(),
    );
}

/* =========================================================
   TRANSACTION GUARD

   The transaction must originate from the existing
   database transaction utility.

   This service never commits or rolls back a
   caller-owned transaction.
========================================================= */

function assertDeliveryTransaction(transaction) {
    if (
        !transaction

        || typeof transaction.queryOne
        !== 'function'

        || typeof transaction.execute
        !== 'function'
    ) {
        throw new DeliveryServiceError(
            'An active database transaction is required.',

            DELIVERY_SERVICE_ERROR_CODES
                .DELIVERY_TRANSACTION_REQUIRED,

            500,
        );
    }

    return transaction;
}

/* =========================================================
   CONFIGURATION HELPERS
========================================================= */

function getRepositoryConfiguration() {
    return repository
        .getDeliveryRepositoryConfiguration();
}

function getDeliveryIntegrationBlockers({
    isPickup = false,
} = {}) {
    const capabilities =
        repository.DELIVERY_INTEGRATION_CAPABILITIES;

    const blockers = [];

    if (!shippingConfig.enabled) {
        blockers.push(
            'DELIVERY_DISABLED',
        );
    }

    if (
        !isPickup

        && !shippingConfig.estimatesEnabled
    ) {
        blockers.push(
            'DELIVERY_ESTIMATES_DISABLED',
        );
    }

    if (
        !isPickup

        && !capabilities.destinationCoverageVerification
    ) {
        blockers.push(
            'DELIVERY_DESTINATION_UNVERIFIED',
        );
    }

    if (
        !isPickup

        && !capabilities.destinationSpecificPricing
    ) {
        blockers.push(
            'DESTINATION_SPECIFIC_PRICING_UNAVAILABLE',
        );
    }

    if (
        isPickup

        && !getRepositoryConfiguration().pickupEnabled
    ) {
        blockers.push(
            'PICKUP_LOCATION_UNAVAILABLE',
        );
    }

    if (
        !capabilities.deliveryCapacityManagement
    ) {
        blockers.push(
            'DELIVERY_CAPACITY_UNVERIFIED',
        );
    }

    if (
        !capabilities.shipmentLifecycle
    ) {
        blockers.push(
            'SHIPMENT_LIFECYCLE_UNAVAILABLE',
        );
    }

    blockers.push(
        'FINAL_DELIVERY_VERIFICATION_REQUIRED',
    );

    return [...new Set(blockers)];
}

/* =========================================================
   MONEY SERIALIZATION

   Repository monetary calculations remain authoritative.

   Monetary values are converted to frontend-compatible
   numbers only after validation against integer
   minor units.
========================================================= */

function serializeDeliveryMoney(value) {
    const minorUnits =
        repository.deliveryMoneyToMinorUnits(
            value,
        );

    return Number(
        repository.deliveryMinorUnitsToMoney(
            minorUnits,
        ),
    );
}

/* =========================================================
   COVERAGE SERIALIZATION

   A compatible country is not equivalent to a
   verified delivery destination.
========================================================= */

function serializeDeliveryCoverage(coverage) {
    if (!coverage) {
        return null;
    }

    return {
        destination:
            coverage.destination ?? null,

        countrySupported:
            coverage.countrySupported === true,

        covered:
            typeof coverage.covered === 'boolean'

                ? coverage.covered

                : null,

        destinationVerified:
            coverage.destinationVerified === true,

        coverageStatus:
            coverage.coverageStatus
            ?? 'unverified',

        requiresDestinationVerification:
            coverage.requiresDestinationVerification
            !== false,

        pickupLocationConfigured:
            coverage.pickupLocationConfigured === true,

        reason:
            coverage.reason ?? null,
    };
}

/* =========================================================
   PUBLIC DELIVERY METHOD SERIALIZATION

   Public methods expose only customer-facing information.

   The repository's "delivery" type is mapped to
   "doorstep" for storefront compatibility.

   enabled and available are separate from final
   destination verification.
========================================================= */

function serializeDeliveryMethod(
    method,

    {
        coverage = method?.coverage ?? null,
    } = {},
) {
    requireObject(
        method,

        'deliveryMethod',
    );

    const configuration =
        getRepositoryConfiguration();

    const isPickup =
        method.isPickup === true;

    const active =
        method.isActive === true;

    const enabled =
        configuration.enabled === true

        && active

        && (
            isPickup

                ? configuration.pickupEnabled === true

                : configuration.estimatesEnabled === true
        );

    const normalizedCoverage =
        serializeDeliveryCoverage(
            coverage,
        );

    const countrySupported =
        normalizedCoverage?.countrySupported
        !== false;

    /*
     * available means available for provisional
     * selection, not guaranteed fulfillment.
     */

    const available =
        enabled

        && countrySupported

        && normalizedCoverage?.covered !== false;

    const price =
        serializeDeliveryMoney(
            method.price,
        );

    let unavailableReason = null;

    if (!enabled) {
        unavailableReason =
            'This delivery method is currently unavailable.';
    } else if (!countrySupported) {
        unavailableReason =
            'This delivery method does not support the selected country.';
    } else if (
        normalizedCoverage?.covered === false
    ) {
        unavailableReason =
            'This delivery method does not serve the selected destination.';
    }

    return {
        id:
            method.id,

        deliveryMethodId:
            method.id,

        name:
            method.name,

        code:
            method.code,

        description:
            method.description ?? null,

        type:
            isPickup
                ? 'pickup'
                : 'doorstep',

        isPickup,

        isActive:
            active,

        enabled,

        available,

        unavailableReason,

        currency:
            method.currency,

        price,

        amount:
            price,

        basePrice:
            price,

        deliveryAmount:
            price,

        estimatedDelivery:
            method.estimatedDelivery ?? null,

        minimumDeliveryDays:
            null,

        maximumDeliveryDays:
            null,

        pickupLocation:
            isPickup && configuration.pickupEnabled

                ? configuration.pickupLocation

                : null,

        pickupPointId:
            null,

        supportedCountries:
            configuration.supportedCountries,

        /*
         * Empty arrays do not establish verified
         * county, city or area coverage.
         */

        supportedCounties:
            [],

        supportedCities:
            [],

        supportedAreas:
            [],

        coverage:
            normalizedCoverage,

        coverageStatus:
            normalizedCoverage?.coverageStatus
            ?? 'unverified',

        destinationVerified:
            normalizedCoverage?.destinationVerified
            === true,

        destinationCoverageVerified:
            normalizedCoverage?.destinationVerified
            === true,

        authoritativeBasePrice:
            true,

        requiresDestinationVerification:
            !isPickup

            && normalizedCoverage?.destinationVerified
            !== true,

        isEstimate:
            true,

        isGuaranteed:
            false,

        isFinal:
            false,

        canFinalizeDelivery:
            false,

        sortOrder:
            method.sortOrder,
    };
}

/* =========================================================
   DELIVERY PRICING SERIALIZATION
========================================================= */

function serializeDeliveryPricing(pricing) {
    requireObject(
        pricing,

        'deliveryPricing',
    );

    return {
        deliveryMethodId:
            pricing.deliveryMethodId,

        deliveryMethodCode:
            pricing.deliveryMethodCode,

        currency:
            pricing.currency,

        basePrice:
            serializeDeliveryMoney(
                pricing.basePrice,
            ),

        basePriceMinorUnits:
            pricing.basePriceMinorUnits,

        deliveryAmount:
            serializeDeliveryMoney(
                pricing.deliveryAmount,
            ),

        deliveryMinorUnits:
            pricing.deliveryMinorUnits,

        priceSource:
            'delivery_methods',

        authoritativeBasePrice:
            pricing.authoritativeBasePrice === true,

        destinationSpecificPrice:
            pricing.destinationSpecificPrice === true,

        additionalChargesVerified:
            pricing.additionalChargesVerified === true,

        taxCalculated:
            pricing.taxCalculated === true,

        isEstimate:
            true,

        isFinal:
            false,
    };
}

/* =========================================================
   DELIVERY ESTIMATE SERIALIZATION

   Delivery estimates are not signed checkout quotes.

   Do not create artificial quote IDs.
========================================================= */

function serializeDeliveryEstimate(estimate) {
    requireObject(
        estimate,

        'deliveryEstimate',
    );

    const amount =
        serializeDeliveryMoney(
            estimate.deliveryAmount,
        );

    const coverage =
        serializeDeliveryCoverage(
            estimate.coverage,
        );

    const method =
        serializeDeliveryMethod(
            estimate.deliveryMethod,

            {
                coverage:
                    estimate.coverage,
            },
        );

    const blockers =
        getDeliveryIntegrationBlockers({
            isPickup:
                estimate.isPickup === true,
        });

    return {
        id:
            null,

        quoteId:
            null,

        deliveryMethodId:
            estimate.deliveryMethodId,

        deliveryMethodCode:
            estimate.deliveryMethodCode,

        deliveryMethod:
            method,

        destination:
            estimate.destination,

        currency:
            estimate.currency,

        amount,

        price:
            amount,

        shippingAmount:
            amount,

        deliveryAmount:
            amount,

        deliveryMinorUnits:
            estimate.deliveryMinorUnits,

        estimatedDelivery:
            estimate.estimatedDelivery ?? null,

        isPickup:
            estimate.isPickup === true,

        pickupLocation:
            estimate.pickupLocation ?? null,

        pickupPointId:
            null,

        coverage,

        pricing:
            serializeDeliveryPricing(
                estimate.pricing,
            ),

        destinationVerified:
            estimate.destinationVerified === true,

        destinationCoverageVerified:
            estimate.destinationVerified === true,

        requiresDestinationVerification:
            estimate.requiresDestinationVerification
            !== false,

        authoritativeBasePrice:
            true,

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

        estimatedAt:
            estimate.estimatedAt,

        expiresAt:
            estimate.expiresAt,

        blockers,

        message:
            estimate.isPickup

                ? 'This is a provisional pickup estimate. Final fulfillment has not been verified.'

                : 'This is a base delivery estimate. Destination coverage and final delivery charges have not been verified.',
    };
}

/* =========================================================
   PUBLIC DELIVERY CONFIGURATION

   Configuration discovery remains available even when
   delivery services are disabled.

   No database query is required.
========================================================= */

export function getDeliveryConfig(query = {}) {
    return executeDeliveryOperation(() => {
        validation.validateGetDeliveryConfigQuery(
            query,
        );

        const configuration =
            getRepositoryConfiguration();

        return {
            enabled:
                configuration.enabled === true,

            shippingEnabled:
                configuration.enabled === true,

            estimatesEnabled:
                configuration.estimatesEnabled === true,

            shippingEstimatesEnabled:
                configuration.estimatesEnabled === true,

            isMock:
                false,

            currency:
                configuration.currency,

            country:
                configuration.country,

            supportedCountries:
                configuration.supportedCountries,

            pickupEnabled:
                configuration.pickupEnabled === true,

            pickupLocation:
                configuration.pickupLocation,

            pickupLocationConfigured:
                configuration.pickupLocationConfigured
                === true,

            quoteExpiryMinutes:
                configuration.quoteExpiryMinutes,

            ordersEnabled:
                configuration.ordersEnabled === true,

            customerOrderTrackingEnabled:
                configuration.ordersEnabled === true,

            guestOrderTrackingEnabled:
                false,

            authoritativeBasePricing:
                configuration.authoritativeBasePricing
                === true,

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
                configuration.capabilities,

            blockers:
                getDeliveryIntegrationBlockers(),

            message:
                configuration.enabled

                    ? 'Delivery configuration is available. Final delivery verification remains incomplete.'

                    : 'Delivery services are currently unavailable.',
        };
    });
}

/* =========================================================
   GET DELIVERY METHODS

   Returns active methods for the configured currency
   with explicit destination coverage information.

   No inactive administrative methods are exposed.
========================================================= */

export async function getDeliveryMethods(
    query = {},
) {
    return executeAsyncDeliveryOperation(
        async () => {
            assertDeliveryEnabled();

            const input =
                validation
                    .toDeliveryMethodsRepositoryInput(
                        query,
                    );

            const result =
                await repository
                    .listDeliveryMethodsForDestination(
                        input,
                    );

            const items =
                result.items.map(
                    (method) =>
                        serializeDeliveryMethod(
                            method,
                        ),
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
                    result.currency,

                destination:
                    result.destination,

                destinationCoverageVerified:
                    false,

                estimatesOnly:
                    true,

                canFinalizeDelivery:
                    false,

                message:
                    'Available methods are provisional selections and do not guarantee delivery coverage.',
            };
        },
    );
}

/* =========================================================
   GET INDIVIDUAL DELIVERY METHOD
========================================================= */

export async function getDeliveryMethod(query) {
    return executeAsyncDeliveryOperation(
        async () => {
            assertDeliveryEnabled();

            const {
                selection,

                options,
            } =
                validation
                    .toDeliveryMethodRepositoryInput(
                        query,
                    );

            const method =
                await repository
                    .findAvailableDeliveryMethod(
                        selection,

                        options,
                    );

            if (!method.isPickup) {
                assertDeliveryEstimatesEnabled();
            }

            const coverage =
                repository.evaluateDeliveryCoverage({
                    destination: {
                        country:
                            shippingConfig.country,
                    },

                    deliveryMethod:
                        method,
                });

            return serializeDeliveryMethod(
                method,

                {
                    coverage,
                },
            );
        },
    );
}

/* =========================================================
   DESTINATION COVERAGE

   Coverage evaluation may be performed with or without
   selecting an individual delivery method.

   Unsupported destinations return explicit coverage
   results instead of being reported as serviceable.
========================================================= */

export async function checkDeliveryCoverage(input) {
    return executeAsyncDeliveryOperation(
        async () => {
            assertDeliveryEnabled();

            const {
                selection,

                destination,

                currency,
            } =
                validation
                    .toDeliveryCoverageRepositoryInput(
                        input,
                    );

            repository.assertDeliveryCurrencySupported(
                currency,
            );

            const deliveryMethod =
                selection

                    ? await repository
                        .findAvailableDeliveryMethod(
                            selection,

                            {
                                currency,
                            },
                        )

                    : null;

            if (
                deliveryMethod

                && !deliveryMethod.isPickup
            ) {
                assertDeliveryEstimatesEnabled();
            }

            const coverage =
                repository.evaluateDeliveryCoverage({
                    destination,

                    deliveryMethod,
                });

            const normalizedCoverage =
                serializeDeliveryCoverage(
                    coverage,
                );

            let message;

            switch (coverage.coverageStatus) {
                case 'unsupported':
                    message =
                        'Delivery is unavailable in the selected country.';

                    break;

                case 'pickup_location_configured':
                    message =
                        'A pickup location is configured. Pickup capacity and fulfillment have not been verified.';

                    break;

                default:
                    message =
                        'The destination country is supported, but delivery coverage has not been verified.';
            }

            return {
                ...normalizedCoverage,

                currency,

                deliveryMethod:
                    deliveryMethod

                        ? serializeDeliveryMethod(
                            deliveryMethod,

                            {
                                coverage,
                            },
                        )

                        : null,

                available:
                    coverage.covered === true

                    && coverage.destinationVerified
                    === true,

                canFinalizeDelivery:
                    false,

                message,
            };
        },
    );
}

/* =========================================================
   AUTHORITATIVE BASE DELIVERY PRICING

   Internal shared operation for Cart, Checkout and Orders.

   No price is accepted from the client.

   This operation is not a replacement for the existing
   Checkout quotation endpoint.
========================================================= */

export async function getAuthoritativeDeliveryPricing(
    input,
) {
    return executeAsyncDeliveryOperation(
        async () => {
            assertDeliveryEnabled();

            const {
                selection,

                options,
            } =
                validation
                    .toDeliveryMethodRepositoryInput(
                        input,
                    );

            const result =
                await repository
                    .getAuthoritativeDeliveryPricing({
                        ...selection,

                        currency:
                            options.currency,
                    });

            if (
                result.deliveryMethod.isPickup
                !== true
            ) {
                assertDeliveryEstimatesEnabled();
            }

            return result;
        },
    );
}

/* =========================================================
   SERIALIZED BASE DELIVERY PRICE
========================================================= */

export async function getDeliveryBasePrice(input) {
    return executeAsyncDeliveryOperation(
        async () => {
            const result =
                await getAuthoritativeDeliveryPricing(
                    input,
                );

            const pricing =
                serializeDeliveryPricing(
                    result.pricing,
                );

            return {
                deliveryMethod:
                    serializeDeliveryMethod(
                        result.deliveryMethod,
                    ),

                pricing,

                currency:
                    pricing.currency,

                amount:
                    pricing.deliveryAmount,

                price:
                    pricing.basePrice,

                authoritativeBasePrice:
                    true,

                destinationSpecificPrice:
                    false,

                isEstimate:
                    true,

                isFinal:
                    false,

                canFinalizeDelivery:
                    false,
            };
        },
    );
}

/* =========================================================
   DELIVERY ADDRESS GUARD

   Saved address identifiers remain unsupported until
   ownership is integrated with the Customers module.

   Never silently discard an address ID.
========================================================= */

function assertDeliveryAddressReference(
    input,
) {
    if (input?.deliveryAddress != null) {
        repository.assertNoUnverifiedAddressReference(
            input.deliveryAddress,
        );
    }
}

/* =========================================================
   ESTIMATE INPUT VALIDATION
========================================================= */

function validateEstimateInput(input) {
    requireObject(
        input,

        'deliveryEstimate',
    );

    assertDeliveryAddressReference(
        input,
    );

    const validated =
        validation.validateCreateDeliveryEstimateBody(
            input,
        );

    repository.assertSupportedPickupPoint(
        validated.pickupPointId,
    );

    return validated;
}

/* =========================================================
   ESTIMATE SELECTION REQUIREMENTS

   The method returned by the repository is used for
   the final selection checks.

   This avoids a separate preliminary method lookup.
========================================================= */

function assertEstimateSelection(
    input,

    estimate,

    {
        requireCompleteAddress = false,
    } = {},
) {
    return validation.assertDeliverySelectionRequirements(
        input,

        estimate.deliveryMethod,

        {
            requireCompleteAddress,
        },
    );
}

/* =========================================================
   CREATE PROVISIONAL DELIVERY ESTIMATE

   The estimate:
   - Uses database-backed delivery pricing.
   - Does not modify the cart.
   - Does not create a persistent quote.
   - Does not reserve delivery capacity.
   - Does not establish guaranteed delivery.
========================================================= */

export async function createDeliveryEstimate(input) {
    return executeAsyncDeliveryOperation(
        async () => {
            assertDeliveryEnabled();

            const validated =
                validateEstimateInput(
                    input,
                );

            const repositoryInput =
                validation
                    .toDeliveryEstimateRepositoryInput(
                        validated,
                    );

            const estimate =
                await repository.createDeliveryEstimate(
                    repositoryInput,
                );

            assertEstimateSelection(
                validated,

                estimate,
            );

            return serializeDeliveryEstimate(
                estimate,
            );
        },
    );
}

/* =========================================================
   GET PICKUP OPTIONS

   Only the configured pickup location is supported.

   No artificial pickup-point IDs, coordinates, opening
   hours or capacity information are generated.
========================================================= */

export async function getPickupOptions(query = {}) {
    return executeAsyncDeliveryOperation(
        async () => {
            assertDeliveryEnabled();

            const input =
                validation
                    .toPickupOptionsRepositoryInput(
                        query,
                    );

            const configuration =
                getRepositoryConfiguration();

            /*
             * Disabled pickup discovery returns an empty
             * result rather than advertising unavailable
             * pickup locations.
             */

            if (!configuration.pickupEnabled) {
                return {
                    enabled:
                        false,

                    available:
                        false,

                    currency:
                        configuration.currency,

                    country:
                        configuration.country,

                    items:
                        [],

                    methods:
                        [],

                    pickupPoints:
                        [],

                    pickupLocation:
                        null,

                    multiplePickupPointsSupported:
                        false,

                    capacityVerified:
                        false,

                    canFinalizeDelivery:
                        false,

                    message:
                        'Customer pickup is currently unavailable.',
                };
            }

            assertPickupEnabled();

            const location =
                repository.getConfiguredPickupLocation();

            const methods =
                await repository.listPickupMethods(
                    input,
                );

            const items =
                methods.map((method) => {
                    const coverage =
                        repository
                            .evaluateDeliveryCoverage({
                                destination: {
                                    country:
                                        location.country,
                                },

                                deliveryMethod:
                                    method,
                            });

                    return serializeDeliveryMethod(
                        method,

                        {
                            coverage,
                        },
                    );
                });

            return {
                enabled:
                    true,

                available:
                    items.length > 0,

                currency:
                    configuration.currency,

                country:
                    configuration.country,

                items,

                methods:
                    items,

                pickupLocation:
                    location.location,

                location: {
                    name:
                        location.name,

                    location:
                        location.location,

                    country:
                        location.country,

                    source:
                        location.source,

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
                },

                /*
                 * The configured location is not a
                 * selectable pickup-point database record.
                 */

                pickupPoints:
                    [],

                multiplePickupPointsSupported:
                    false,

                capacityVerified:
                    false,

                canFinalizeDelivery:
                    false,

                message:
                    items.length > 0

                        ? 'Customer pickup is available for provisional selection at the configured location.'

                        : 'No active pickup delivery methods are currently available.',
            };
        },
    );
}

/* =========================================================
   TRACKING URL SERIALIZATION

   Tracking URLs are returned as stored references.

   The backend does not fetch or visit them.
========================================================= */

function serializeTrackingUrl(value) {
    if (
        typeof value !== 'string'

        || !value.trim()

        || value.length >
        repository.DELIVERY_REPOSITORY_LIMITS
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

   The current delivery method record is not a
   historical snapshot.

   Do not use its current price to replace the delivery
   amount stored on an existing order.
========================================================= */

function serializeHistoricalDeliveryMethod(
    method,
) {
    if (!method) {
        return null;
    }

    return {
        id:
            method.id,

        name:
            method.name,

        code:
            method.code,

        type:
            method.isPickup

                ? 'pickup'

                : 'doorstep',

        isPickup:
            method.isPickup === true,

        isActive:
            method.isActive === true,

        estimatedDelivery:
            method.estimatedDelivery ?? null,

        historicalSnapshot:
            false,

        currentMetadata:
            true,
    };
}

/* =========================================================
   ORDER DELIVERY ADDRESS SERIALIZATION

   The address originates from the stored order record.

   It is exposed only after customer ownership has
   been established by the repository.
========================================================= */

function serializeOrderDeliveryAddress(address) {
    if (!address) {
        return null;
    }

    return {
        address:
            address.address ?? null,

        city:
            address.city ?? null,

        county:
            address.county ?? null,

        country:
            address.country ?? null,

        notes:
            address.notes ?? null,
    };
}

/* =========================================================
   ORDER DELIVERY RECORD SERIALIZATION
========================================================= */

function serializeOrderDelivery(
    order,

    {
        includeAddress = true,
    } = {},
) {
    requireObject(
        order,

        'orderDelivery',
    );

    const deliveryAmount =
        serializeDeliveryMoney(
            order.deliveryAmount,
        );

    const trackingUrl =
        serializeTrackingUrl(
            order.trackingUrl,
        );

    const trackingNumber =
        order.trackingNumber ?? null;

    const trackingAvailable =
        Boolean(
            trackingNumber
            || trackingUrl,
        );

    return {
        id:
            order.orderId,

        orderId:
            order.orderId,

        orderNumber:
            order.orderNumber,

        status:
            order.orderStatus,

        orderStatus:
            order.orderStatus,

        paymentStatus:
            order.paymentStatus,

        /*
         * Order status and delivery status are
         * different concepts.
         */

        deliveryStatus:
            null,

        deliveryMethodId:
            order.deliveryMethodId,

        deliveryMethod:
            serializeHistoricalDeliveryMethod(
                order.currentDeliveryMethod,
            ),

        deliveryAddress:
            includeAddress

                ? serializeOrderDeliveryAddress(
                    order.deliveryAddress,
                )

                : null,

        currency:
            order.currency,

        deliveryAmount,

        shippingAmount:
            deliveryAmount,

        deliveryMinorUnits:
            order.deliveryMinorUnits,

        historicalDeliveryAmount:
            true,

        historicalMethodSnapshotAvailable:
            false,

        trackingNumber,

        trackingUrl,

        trackingAvailable,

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
            order.createdAt,

        updatedAt:
            order.updatedAt,
    };
}

/* =========================================================
   CUSTOMER ORDER DELIVERY

   Order lookup is scoped to the authenticated
   customer ID by the repository.

   An order belonging to another customer is treated
   as not found.
========================================================= */

export async function getCustomerOrderDelivery(
    req,

    selection,
) {
    return executeAsyncDeliveryOperation(
        async () => {
            const customer =
                requireDeliveryCustomerContext(
                    req,
                );

            assertOrderDeliveryEnabled();

            const input =
                validation
                    .toCustomerOrderDeliveryRepositoryInput(
                        selection,

                        customer,
                    );

            const order =
                await repository
                    .requireCustomerOrderDelivery(
                        input,
                    );

            return serializeOrderDelivery(
                order,
            );
        },
    );
}

/* =========================================================
   CUSTOMER ORDER TRACKING

   Returns only tracking information supported by
   the existing orders table.

   No fabricated shipment events or carrier status
   updates are generated.
========================================================= */

export async function getCustomerOrderTracking(
    req,

    selection,
) {
    return executeAsyncDeliveryOperation(
        async () => {
            const customer =
                requireDeliveryCustomerContext(
                    req,
                );

            assertOrderDeliveryEnabled();

            const input =
                validation
                    .toCustomerOrderDeliveryRepositoryInput(
                        selection,

                        customer,
                    );

            const tracking =
                await repository
                    .getCustomerOrderTracking(
                        input,
                    );

            const trackingNumber =
                tracking.trackingNumber ?? null;

            const trackingUrl =
                serializeTrackingUrl(
                    tracking.trackingUrl,
                );

            const trackingAvailable =
                Boolean(
                    trackingNumber
                    || trackingUrl,
                );

            return {
                orderId:
                    tracking.orderId,

                orderNumber:
                    tracking.orderNumber,

                status:
                    tracking.orderStatus,

                orderStatus:
                    tracking.orderStatus,

                paymentStatus:
                    tracking.paymentStatus,

                deliveryStatus:
                    null,

                deliveryMethodId:
                    tracking.deliveryMethodId,

                deliveryMethod:
                    serializeHistoricalDeliveryMethod(
                        tracking.deliveryMethod,
                    ),

                trackingNumber,

                trackingUrl,

                trackingAvailable,

                carrier:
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
                    tracking.updatedAt,

                message:
                    trackingAvailable

                        ? 'Stored order tracking information is available. Live carrier tracking is not currently integrated.'

                        : 'Tracking information has not yet been recorded for this order.',
            };
        },
    );
}

/* =========================================================
   CUSTOMER DELIVERY HISTORY

   Returns paginated delivery records for the
   authenticated customer.

   Full delivery addresses are omitted from the list
   response. They remain available through the
   authorized individual order delivery operation.
========================================================= */

export async function getOrderDeliveryHistory(
    req,

    query = {},
) {
    return executeAsyncDeliveryOperation(
        async () => {
            const customer =
                requireDeliveryCustomerContext(
                    req,
                );

            assertOrderDeliveryEnabled();

            const input =
                validation
                    .toCustomerDeliveryHistoryRepositoryInput(
                        query,

                        customer,
                    );

            const result =
                await repository
                    .listCustomerOrderDeliveries(
                        input,
                    );

            const items =
                result.items.map(
                    (order) =>
                        serializeOrderDelivery(
                            order,

                            {
                                includeAddress:
                                    false,
                            },
                        ),
                );

            const nextOffset =
                result.offset
                + result.limit;

            const maximumOffset =
                repository.DELIVERY_REPOSITORY_LIMITS
                    .MAX_OFFSET;

            const hasMore =
                result.hasMore === true;

            const canPaginate =
                hasMore

                && nextOffset <= maximumOffset;

            return {
                items,

                deliveries:
                    items,

                count:
                    items.length,

                pagination: {
                    limit:
                        result.limit,

                    offset:
                        result.offset,

                    hasMore,

                    nextOffset:
                        canPaginate

                            ? nextOffset

                            : null,

                    paginationLimitReached:
                        hasMore
                        && !canPaginate,
                },

                limit:
                    result.limit,

                offset:
                    result.offset,

                hasMore,

                nextOffset:
                    canPaginate

                        ? nextOffset

                        : null,

                trackingHistoryAvailable:
                    false,

                liveTrackingAvailable:
                    false,
            };
        },
    );
}

/* =========================================================
   CUSTOMER DELIVERY HISTORY ALIAS

   Shared service name for the Orders module.
========================================================= */

export async function getCustomerDeliveryHistory(
    req,

    query = {},
) {
    return getOrderDeliveryHistory(
        req,

        query,
    );
}

/* =========================================================
   INTERNAL DELIVERY ADDRESS PREPARATION

   Physical delivery requires a complete address.

   Pickup uses the configured pickup location.

   Address normalization does not establish coverage
   or customer ownership.
========================================================= */

function prepareDeliveryAddress(
    input,

    method,
) {
    if (method.isPickup === true) {
        return validation
            .toDeliveryRepositoryPickupAddress();
    }

    if (!input.deliveryAddress) {
        throw new DeliveryServiceError(
            'A complete delivery address is required.',

            DELIVERY_SERVICE_ERROR_CODES
                .INVALID_DELIVERY_ADDRESS,

            422,
        );
    }

    repository.assertNoUnverifiedAddressReference(
        input.deliveryAddress,
    );

    return validation.toDeliveryRepositoryAddress(
        input.deliveryAddress,
    );
}

/* =========================================================
   CHECKOUT DELIVERY PREPARATION

   Internal operation for the Checkout service.

   This operation:
   - Validates the selected delivery method.
   - Validates the delivery address.
   - Retrieves authoritative base pricing.
   - Optionally compares an expected delivery price.
   - Returns provisional delivery preparation.

   It does not replace Checkout's signed quote.
========================================================= */

export async function prepareDeliveryForCheckout(
    input,
) {
    return executeAsyncDeliveryOperation(
        async () => {
            assertDeliveryEnabled();

            requireObject(
                input,

                'checkoutDelivery',
            );

            assertDeliveryAddressReference(
                input,
            );

            const validated =
                validation.validatePrepareLockedDelivery(
                    input,
                );

            const repositoryInput =
                validation
                    .toLockedDeliveryRepositoryInput(
                        validated,
                    );

            /*
             * Expected pricing is intentionally separated
             * from the estimate request.
             */

            const {
                expectedAmount,

                expectedCurrency,

                ...estimateInput
            } = repositoryInput;

            const estimate =
                await repository.createDeliveryEstimate(
                    estimateInput,
                );

            const requirements =
                assertEstimateSelection(
                    validated,

                    estimate,

                    {
                        requireCompleteAddress:
                            true,
                    },
                );

            const deliveryAddress =
                prepareDeliveryAddress(
                    validated,

                    estimate.deliveryMethod,
                );

            const hasExpectedPricing =
                expectedAmount !== undefined

                && expectedCurrency !== undefined;

            if (hasExpectedPricing) {
                repository.assertExpectedDeliveryPrice(
                    estimate.pricing,

                    expectedAmount,

                    expectedCurrency,
                );
            }

            return {
                /*
                 * Preserve the original repository
                 * monetary representation for internal
                 * checkout calculations.
                 */

                ...estimate,

                deliveryAddress,

                requirements,

                expectedAmount,

                expectedCurrency,

                expectedPriceVerified:
                    hasExpectedPricing,

                deliveryMethodLocked:
                    false,

                priceRevalidated:
                    false,

                deliveryCapacityReserved:
                    false,

                shipmentCreated:
                    false,

                finalDeliveryVerified:
                    false,

                requiresFinalVerification:
                    true,

                canFinalizeDelivery:
                    false,

                blockers:
                    getDeliveryIntegrationBlockers({
                        isPickup:
                            estimate.isPickup,
                    }),
            };
        },
    );
}

/* =========================================================
   TRANSACTIONAL DELIVERY PREPARATION

   Internal operation for Checkout and Orders.

   The repository locks the selected delivery method
   using SELECT ... FOR UPDATE.

   Expected delivery pricing is compared against
   the current locked database price.

   The caller owns the transaction lifecycle.
========================================================= */

export async function prepareLockedDelivery(
    transaction,

    input,
) {
    return executeAsyncDeliveryOperation(
        async () => {
            assertDeliveryEnabled();

            assertDeliveryTransaction(
                transaction,
            );

            requireObject(
                input,

                'lockedDelivery',
            );

            assertDeliveryAddressReference(
                input,
            );

            const validated =
                validation.validatePrepareLockedDelivery(
                    input,
                );

            const repositoryInput =
                validation
                    .toLockedDeliveryRepositoryInput(
                        validated,
                    );

            /*
             * All authoritative pricing and method
             * retrieval occur within the caller's
             * existing transaction.
             */

            const prepared =
                await repository.prepareLockedDelivery(
                    transaction,

                    repositoryInput,
                );

            const requirements =
                assertEstimateSelection(
                    validated,

                    prepared,

                    {
                        requireCompleteAddress:
                            true,
                    },
                );

            const deliveryAddress =
                prepareDeliveryAddress(
                    validated,

                    prepared.deliveryMethod,
                );

            return {
                ...prepared,

                deliveryAddress,

                requirements,

                expectedAmount:
                    repositoryInput.expectedAmount,

                expectedCurrency:
                    repositoryInput.expectedCurrency,

                /*
                 * Do not override repository readiness
                 * indicators with successful assumptions.
                 */

                finalDeliveryVerified:
                    false,

                deliveryCapacityReserved:
                    false,

                shipmentCreated:
                    false,

                requiresFinalVerification:
                    true,

                canFinalizeDelivery:
                    false,

                blockers:
                    getDeliveryIntegrationBlockers({
                        isPickup:
                            prepared.isPickup,
                    }),
            };
        },
    );
}

/* =========================================================
   EXPECTED DELIVERY PRICE VERIFICATION

   Intended for trusted internal workflows.

   Expected amounts are comparison values, not the
   source of authoritative delivery pricing.
========================================================= */

export function assertExpectedDeliveryPrice(
    pricing,

    expectedAmount,

    expectedCurrency,
) {
    return executeDeliveryOperation(() => {
        requireObject(
            pricing,

            'deliveryPricing',
        );

        const expected =
            validation.validateDeliveryExpectedPricing({
                expectedAmount,

                expectedCurrency,
            });

        return repository.assertExpectedDeliveryPrice(
            pricing,

            expected.expectedAmount,

            expected.expectedCurrency,
        );
    });
}

/* =========================================================
   VERIFIED DELIVERY COVERAGE GUARD

   This is an internal guard.

   A configured pickup location does not require
   customer destination coverage verification.

   Physical delivery must have verified coverage.
========================================================= */

export function assertDeliveryCoverageVerified(
    coverage,
) {
    return executeDeliveryOperation(() => {
        requireObject(
            coverage,

            'deliveryCoverage',
        );

        const capabilities =
            repository.DELIVERY_INTEGRATION_CAPABILITIES;

        const isConfiguredPickup =
            coverage.coverageStatus
            === 'pickup_location_configured'

            && coverage.pickupLocationConfigured
            === true;

        if (
            !isConfiguredPickup

            && !capabilities.destinationCoverageVerification
        ) {
            throw new DeliveryServiceError(
                'Delivery destination verification is not currently integrated.',

                DELIVERY_SERVICE_ERROR_CODES
                    .DELIVERY_DESTINATION_UNVERIFIED,

                503,
            );
        }

        return repository.assertDeliveryCoverageVerified(
            coverage,
        );
    });
}

/* =========================================================
   FINAL DELIVERY READINESS GUARD

   This guard must be called before a trusted workflow
   treats prepared delivery as finalized.

   Neither a successful estimate nor a locked database
   price establishes final delivery readiness.

   This function is intentionally fail-closed.
========================================================= */

export function assertFinalDeliveryReady(
    preparedDelivery,
) {
    return executeDeliveryOperation(() => {
        assertDeliveryEnabled();

        requireObject(
            preparedDelivery,

            'preparedDelivery',
        );

        const blockers =
            getDeliveryIntegrationBlockers({
                isPickup:
                    preparedDelivery.isPickup === true,
            });

        if (blockers.length > 0) {
            throw new DeliveryServiceError(
                'Final delivery verification is not yet available.',

                DELIVERY_SERVICE_ERROR_CODES
                    .DELIVERY_INTEGRATION_INCOMPLETE,

                503,

                {
                    blockers,
                },
            );
        }

        /*
         * Preserve the repository guard even when
         * future service-level integrations are added.
         */

        return validation.assertValidatedFinalDelivery(
            preparedDelivery,
        );
    });
}

/* =========================================================
   PREPARE FINAL DELIVERY

   Reserved for future order creation integration.

   The operation currently fails closed because final
   fulfillment verification remains incomplete.
========================================================= */

export async function prepareFinalDelivery(
    transaction,

    input,
) {
    return executeAsyncDeliveryOperation(
        async () => {
            const prepared =
                await prepareLockedDelivery(
                    transaction,

                    input,
                );

            return assertFinalDeliveryReady(
                prepared,
            );
        },
    );
}

/* =========================================================
   INTERNAL DELIVERY SERVICE CONFIGURATION

   Intended for trusted application diagnostics and
   future module integration.

   No environment secrets are returned.
========================================================= */

export function getDeliveryServiceConfiguration() {
    return executeDeliveryOperation(() => {
        const configuration =
            getRepositoryConfiguration();

        return {
            ...configuration,

            ordersEnabled:
                ordersConfig.enabled === true,

            publicConfigurationDiscovery:
                true,

            deliveryMethodDiscovery:
                configuration.enabled === true,

            provisionalDeliveryEstimates:
                configuration.estimatesEnabled === true,

            authoritativeBasePricing:
                true,

            customerOrderDelivery:
                ordersConfig.enabled === true,

            customerOrderTracking:
                ordersConfig.enabled === true,

            customerDeliveryHistory:
                ordersConfig.enabled === true,

            transactionalPreparation:
                true,

            persistentDeliveryQuotes:
                false,

            signedCheckoutQuotesOwnedByCheckout:
                true,

            finalDeliveryReady:
                false,

            canFinalizeDelivery:
                false,

            guestOrderTracking:
                false,

            savedAddressOwnershipIntegration:
                false,

            liveCarrierTracking:
                false,

            shipmentCreation:
                false,

            blockers:
                getDeliveryIntegrationBlockers(),

            capabilities:
                repository.DELIVERY_INTEGRATION_CAPABILITIES,
        };
    });
}

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default Object.freeze({
    assertDeliveryEnabled,

    assertDeliveryEstimatesEnabled,

    assertPickupEnabled,

    assertOrderDeliveryEnabled,

    requireDeliveryCustomerContext,

    assertGuestOrderDeliveryAccess,

    getDeliveryConfig,

    getDeliveryMethods,

    getDeliveryMethod,

    checkDeliveryCoverage,

    getAuthoritativeDeliveryPricing,

    getDeliveryBasePrice,

    createDeliveryEstimate,

    getPickupOptions,

    getCustomerOrderDelivery,

    getCustomerOrderTracking,

    getOrderDeliveryHistory,

    getCustomerDeliveryHistory,

    prepareDeliveryForCheckout,

    prepareLockedDelivery,

    assertExpectedDeliveryPrice,

    assertDeliveryCoverageVerified,

    assertFinalDeliveryReady,

    prepareFinalDelivery,

    getDeliveryServiceConfiguration,
});
