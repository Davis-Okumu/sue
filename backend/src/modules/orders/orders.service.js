import {
    createHash,
} from 'node:crypto';

import {
    ordersConfig,
    checkoutConfig,
    cartConfig,
    shippingConfig,
    couponsConfig,
    paymentsConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    isCustomerAuthenticated,
} from '../../middleware/authenticate.js';

import * as repository from './orders.repository.js';

import * as validation from './orders.validation.js';

import * as checkoutService from '../checkout/checkout.service.js';

import * as cartService from '../cart/cart.service.js';

import * as deliveryService from '../delivery/delivery.service.js';

/* =========================================================
   SUE — ORDERS SERVICE

   File:
   src/modules/orders/orders.service.js

   Responsibilities:
   - Orders configuration
   - Customer authentication
   - Customer-scoped order history
   - Customer-scoped order details
   - Stored tracking information
   - Stored payment references
   - Order cancellation eligibility
   - Cancellation preparation
   - Signed checkout quotation verification
   - Authoritative checkout reconciliation
   - Order creation preparation
   - Transactional checkout revalidation
   - Internal lifecycle coordination
   - Integration readiness enforcement

   Security boundaries:
   - Never trust client-supplied customer identities.
   - Never trust client-supplied authoritative prices.
   - Never treat an idempotency key as persistent
     idempotency enforcement.
   - Never fabricate inventory reservations.
   - Never fabricate payment settlement.
   - Never bypass Checkout integration guards.
   - Never expose guest orders without verification.
   - Never introduce unsupported database fields.
========================================================= */

/* =========================================================
   SERVICE LIMITS
========================================================= */

export const ORDERS_SERVICE_LIMITS =
    Object.freeze({
        MAX_QUOTE_ID_LENGTH:
            validation.ORDERS_VALIDATION_LIMITS
                .MAX_QUOTE_ID_LENGTH,

        MIN_IDEMPOTENCY_KEY_LENGTH:
            validation.ORDERS_VALIDATION_LIMITS
                .MIN_IDEMPOTENCY_KEY_LENGTH,

        MAX_IDEMPOTENCY_KEY_LENGTH:
            validation.ORDERS_VALIDATION_LIMITS
                .MAX_IDEMPOTENCY_KEY_LENGTH,

        MAX_CANCELLATION_REASON_LENGTH:
            validation.ORDERS_VALIDATION_LIMITS
                .MAX_CANCELLATION_REASON_LENGTH,

        MAX_PAGE_SIZE:
            validation.ORDERS_VALIDATION_LIMITS
                .MAX_PAGE_SIZE,

        MAX_OFFSET:
            validation.ORDERS_VALIDATION_LIMITS
                .MAX_OFFSET,

        MAX_PAYMENT_METHOD_LENGTH:
            50,
    });

/* =========================================================
   SERVICE ERROR CODES
========================================================= */

export const ORDERS_SERVICE_ERROR_CODES =
    Object.freeze({
        ORDERS_DISABLED:
            'ORDERS_DISABLED',

        ORDER_CREATION_DISABLED:
            'ORDER_CREATION_DISABLED',

        ORDER_HISTORY_DISABLED:
            'ORDER_HISTORY_DISABLED',

        ORDER_TRACKING_DISABLED:
            'ORDER_TRACKING_DISABLED',

        ORDER_CANCELLATION_DISABLED:
            'ORDER_CANCELLATION_DISABLED',

        CUSTOMER_AUTH_REQUIRED:
            'CUSTOMER_AUTH_REQUIRED',

        CUSTOMER_CONTEXT_MISMATCH:
            'CUSTOMER_CONTEXT_MISMATCH',

        GUEST_ORDER_VERIFICATION_REQUIRED:
            'GUEST_ORDER_VERIFICATION_REQUIRED',

        ORDER_NOT_FOUND:
            'ORDER_NOT_FOUND',

        ORDER_CART_MISMATCH:
            'ORDER_CART_MISMATCH',

        ORDER_ALREADY_EXISTS:
            'ORDER_ALREADY_EXISTS',

        INVALID_ORDER_REQUEST:
            'INVALID_ORDER_REQUEST',

        INVALID_CHECKOUT_QUOTE:
            'INVALID_CHECKOUT_QUOTE',

        CHECKOUT_QUOTE_REQUIRED:
            'CHECKOUT_QUOTE_REQUIRED',

        CHECKOUT_QUOTE_UNVERIFIED:
            'CHECKOUT_QUOTE_UNVERIFIED',

        CHECKOUT_PRICE_CHANGED:
            'CHECKOUT_PRICE_CHANGED',

        INVALID_IDEMPOTENCY_KEY:
            'INVALID_IDEMPOTENCY_KEY',

        IDEMPOTENCY_KEY_REQUIRED:
            'IDEMPOTENCY_KEY_REQUIRED',

        IDEMPOTENCY_INTEGRATION_REQUIRED:
            'IDEMPOTENCY_INTEGRATION_REQUIRED',

        INVENTORY_RESERVATION_REQUIRED:
            'INVENTORY_RESERVATION_REQUIRED',

        INVENTORY_RELEASE_REQUIRED:
            'INVENTORY_RELEASE_REQUIRED',

        PAYMENT_INTEGRATION_REQUIRED:
            'PAYMENT_INTEGRATION_REQUIRED',

        PAYMENT_METHOD_UNAVAILABLE:
            'PAYMENT_METHOD_UNAVAILABLE',

        PAYMENT_VERIFICATION_REQUIRED:
            'PAYMENT_VERIFICATION_REQUIRED',

        DELIVERY_VERIFICATION_REQUIRED:
            'DELIVERY_VERIFICATION_REQUIRED',

        CONSENT_INTEGRATION_REQUIRED:
            'CONSENT_INTEGRATION_REQUIRED',

        ORDER_CREATION_INTEGRATION_INCOMPLETE:
            'ORDER_CREATION_INTEGRATION_INCOMPLETE',

        ORDER_CANCELLATION_INTEGRATION_INCOMPLETE:
            'ORDER_CANCELLATION_INTEGRATION_INCOMPLETE',

        ORDER_CANCELLATION_NOT_ALLOWED:
            'ORDER_CANCELLATION_NOT_ALLOWED',

        ORDER_TRANSACTION_REQUIRED:
            'ORDER_TRANSACTION_REQUIRED',

        INVALID_ORDER_PREPARATION:
            'INVALID_ORDER_PREPARATION',

        ORDER_LIFECYCLE_INTEGRATION_REQUIRED:
            'ORDER_LIFECYCLE_INTEGRATION_REQUIRED',

        ORDER_SERVICE_ERROR:
            'ORDER_SERVICE_ERROR',
    });

/* =========================================================
   SERVICE ERROR
========================================================= */

export class OrdersServiceError extends ApiError {
    constructor(
        message = 'The order operation could not be completed.',
        code = ORDERS_SERVICE_ERROR_CODES
            .ORDER_SERVICE_ERROR,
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

        this.name = 'OrdersServiceError';
    }
}

/* =========================================================
   SERVICE-OWNED PREPARATION CONTEXT

   WeakMap entries establish that a preparation
   object was created by this service in the current
   process.

   This is not persistent idempotency.

   It does not survive:
   - Server restarts
   - Multiple application instances
   - Process termination
========================================================= */

const trustedOrderPreparations =
    new WeakMap();

/* =========================================================
   GENERIC HELPERS
========================================================= */

function isObject(value) {
    return (
        value !== null

        && typeof value === 'object'

        && !Array.isArray(value)
    );
}

function requireObject(
    value,
    field = 'request',
) {
    if (!isObject(value)) {
        throw new OrdersServiceError(
            'Valid order information is required.',

            'INVALID_ORDER_REQUEST',

            422,

            {
                field,
            },
        );
    }

    return value;
}

function uniqueValues(values) {
    return [
        ...new Set(
            values.filter(
                (value) =>
                    typeof value === 'string'

                    && value.length > 0,
            ),
        ),
    ];
}

function freezeData(value) {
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
        freezeData(child);
    }

    return Object.freeze(value);
}

/* =========================================================
   INTERNAL INTEGRATION RESOLUTION

   Missing repository functions must fail closed.

   No alternative SQL or unscoped fallback query
   is permitted.
========================================================= */

function requireRepositoryFunction(name) {
    const handler =
        repository[name];

    if (typeof handler !== 'function') {
        throw new OrdersServiceError(
            'The requested order integration is unavailable.',

            'ORDER_REPOSITORY_INTEGRATION_REQUIRED',

            503,

            {
                integration: name,
            },
        );
    }

    return handler;
}

function requireCheckoutFunction(name) {
    const handler =
        checkoutService[name];

    if (typeof handler !== 'function') {
        throw new OrdersServiceError(
            'The required checkout integration is unavailable.',

            'ORDER_CHECKOUT_INTEGRATION_REQUIRED',

            503,

            {
                integration: name,
            },
        );
    }

    return handler;
}

/* =========================================================
   SERVICE OPERATION EXECUTION

   Preserve operational API errors.

   Unexpected errors are forwarded to the central
   error handler without exposing database details.
========================================================= */

async function executeOrdersOperation(operation) {
    try {
        return await operation();
    } catch (error) {
        if (error instanceof ApiError) {
            throw error;
        }

        if (
            error?.isOperational === true

            && Number.isInteger(
                error.statusCode,
            )

            && (
                (
                    error.statusCode >= 400

                    && error.statusCode < 500
                )

                || error.statusCode === 503
            )
        ) {
            throw new OrdersServiceError(
                error.message,

                error.code
                ?? 'ORDER_SERVICE_ERROR',

                error.statusCode,

                error.details ?? null,
            );
        }

        throw error;
    }
}

/* =========================================================
   FEATURE GUARDS
========================================================= */

export function assertOrdersEnabled() {
    return requireRepositoryFunction(
        'assertOrdersEnabled',
    )();
}

export function assertOrderCreationEnabled() {
    return requireRepositoryFunction(
        'assertOrderCreationEnabled',
    )();
}

export function assertOrderHistoryEnabled() {
    return requireRepositoryFunction(
        'assertOrderHistoryEnabled',
    )();
}

export function assertOrderTrackingEnabled() {
    return requireRepositoryFunction(
        'assertOrderTrackingEnabled',
    )();
}

export function assertOrderCancellationEnabled() {
    return requireRepositoryFunction(
        'assertOrderCancellationEnabled',
    )();
}

/* =========================================================
   AUTHENTICATED CUSTOMER IDENTIFIER
========================================================= */

export function getOrdersCustomerId(req) {
    if (
        !isCustomerAuthenticated(req)
    ) {
        return null;
    }

    return validation.validateOrderIdentifier(
        req.customerId,
    );
}

export function requireOrdersCustomerId(req) {
    const customerId =
        getOrdersCustomerId(req);

    if (customerId === null) {
        throw new OrdersServiceError(
            'Please sign in to continue.',

            'CUSTOMER_AUTH_REQUIRED',

            401,
        );
    }

    return customerId;
}

export function requireOrdersCustomerContext(req) {
    const customerId =
        requireOrdersCustomerId(req);

    return Object.freeze({
        authenticated:
            true,

        customerId,

        isGuest:
            false,
    });
}

/* =========================================================
   CUSTOMER CONTEXT VERIFICATION
========================================================= */

export function assertOrdersCustomerContext(
    req,
    expectedCustomerId,
) {
    const currentCustomerId =
        requireOrdersCustomerId(req);

    const normalizedExpectedId =
        validation.validateOrderIdentifier(
            expectedCustomerId,
        );

    if (
        currentCustomerId
        !== normalizedExpectedId
    ) {
        throw new OrdersServiceError(
            'The authenticated customer context has changed.',

            'CUSTOMER_CONTEXT_MISMATCH',

            403,
        );
    }

    return currentCustomerId;
}

/* =========================================================
   GUEST ORDER ACCESS

   Guest cart support does not establish verified
   guest order ownership.
========================================================= */

export function assertGuestOrderAccessSupported() {
    throw new OrdersServiceError(
        'Verified customer access is required.',

        'GUEST_ORDER_VERIFICATION_REQUIRED',

        401,
    );
}

/* =========================================================
   ORDER CREATION BLOCKERS
========================================================= */

export function getOrderCreationBlockers() {
    const blockers = [];

    if (ordersConfig.enabled !== true) {
        blockers.push(
            'ORDERS_DISABLED',
        );
    }

    if (
        ordersConfig.creationEnabled !== true
    ) {
        blockers.push(
            'ORDER_CREATION_DISABLED',
        );
    }

    if (
        checkoutConfig.enabled !== true

        || checkoutConfig.previewEnabled !== true
    ) {
        blockers.push(
            'CHECKOUT_DISABLED',
        );
    }

    if (
        cartConfig.enabled !== true

        || cartConfig.serverSyncEnabled !== true

        || cartConfig.validationEnabled !== true
    ) {
        blockers.push(
            'CART_VALIDATION_REQUIRED',
        );
    }

    if (
        shippingConfig.enabled !== true
    ) {
        blockers.push(
            'SHIPPING_DISABLED',
        );
    }

    if (
        paymentsConfig.enabled !== true
    ) {
        blockers.push(
            'PAYMENT_INTEGRATION_REQUIRED',
        );
    }

    /*
     * These service-level blockers remain explicit
     * until the corresponding integrations have
     * actually been implemented.
     *
     * Configuration flags alone must not remove them.
     */

    blockers.push(
        'PERSISTENT_IDEMPOTENCY_REQUIRED',

        'INVENTORY_RESERVATION_REQUIRED',

        'FINAL_DELIVERY_VERIFICATION_REQUIRED',

        'FINAL_TAX_TREATMENT_REQUIRED',

        'PAYMENT_LIFECYCLE_REQUIRED',

        'CONSENT_VERSION_VERIFICATION_REQUIRED',

        'CONSENT_PERSISTENCE_REQUIRED',
    );

    if (
        typeof repository.getOrderCreationBlockers
        === 'function'
    ) {
        const repositoryBlockers =
            repository.getOrderCreationBlockers();

        if (
            Array.isArray(repositoryBlockers)
        ) {
            blockers.push(
                ...repositoryBlockers,
            );
        }
    }

    if (
        typeof checkoutService
            .getCheckoutIntegrationBlockers
        === 'function'
    ) {
        const checkoutBlockers =
            checkoutService
                .getCheckoutIntegrationBlockers();

        if (
            Array.isArray(checkoutBlockers)
        ) {
            blockers.push(
                ...checkoutBlockers,
            );
        }
    }

    return uniqueValues(blockers);
}

/* =========================================================
   ORDER CANCELLATION BLOCKERS
========================================================= */

export function getOrderCancellationBlockers() {
    const blockers = [];

    if (
        ordersConfig.enabled !== true
    ) {
        blockers.push(
            'ORDERS_DISABLED',
        );
    }

    if (
        ordersConfig.cancellationEnabled !== true
    ) {
        blockers.push(
            'ORDER_CANCELLATION_DISABLED',
        );
    }

    blockers.push(
        'PERSISTENT_IDEMPOTENCY_REQUIRED',

        'INVENTORY_RELEASE_REQUIRED',

        'PAYMENT_CANCELLATION_REQUIRED',

        'COUPON_REDEMPTION_RECONCILIATION_REQUIRED',

        'CANCELLATION_REASON_PERSISTENCE_REQUIRED',

        'ORDER_LIFECYCLE_AUDIT_REQUIRED',
    );

    return uniqueValues(blockers);
}

/* =========================================================
   ORDER CREATION READINESS
========================================================= */

export function assertOrderCreationReady() {
    assertOrderCreationEnabled();

    const blockers =
        getOrderCreationBlockers();

    if (blockers.length > 0) {
        throw new OrdersServiceError(
            'Final order creation is not currently available.',

            'ORDER_CREATION_INTEGRATION_INCOMPLETE',

            503,

            {
                blockers,
            },
        );
    }

    requireRepositoryFunction(
        'assertOrderCreationIntegrationsReady',
    )();
}

/* =========================================================
   ORDER CANCELLATION READINESS
========================================================= */

export function assertOrderCancellationReady() {
    assertOrderCancellationEnabled();

    const blockers =
        getOrderCancellationBlockers();

    if (blockers.length > 0) {
        throw new OrdersServiceError(
            'Order cancellation is not currently available.',

            'ORDER_CANCELLATION_INTEGRATION_INCOMPLETE',

            503,

            {
                blockers,
            },
        );
    }
}

/* =========================================================
   PAYMENT METHOD AVAILABILITY

   Delegate to Checkout.

   Do not create a second independent list of
   supported payment providers.
========================================================= */

export function getAvailableOrderPaymentMethods() {
    const getMethods =
        requireCheckoutFunction(
            'getAvailableCheckoutPaymentMethods',
        );

    const methods =
        getMethods();

    if (!Array.isArray(methods)) {
        throw new OrdersServiceError(
            'Payment method configuration is unavailable.',

            'PAYMENT_METHOD_UNAVAILABLE',

            503,
        );
    }

    return methods.map(
        (method) => ({
            id:
                method.id,

            code:
                method.code,

            name:
                method.name,

            enabled:
                method.enabled === true,
        }),
    );
}

export function assertOrderPaymentMethod(
    paymentMethod,
) {
    const code =
        validation.validateOrderPaymentMethod(
            paymentMethod,
        );

    if (
        code.length

        > ORDERS_SERVICE_LIMITS
            .MAX_PAYMENT_METHOD_LENGTH
    ) {
        throw new OrdersServiceError(
            'The selected payment method is invalid.',

            'INVALID_PAYMENT_METHOD',

            422,
        );
    }

    return requireCheckoutFunction(
        'assertCheckoutPaymentMethod',
    )(code);
}

/* =========================================================
   ORDERS CONFIGURATION

   Internal configuration discovery.

   Do not introduce a duplicate Checkout
   configuration endpoint.
========================================================= */

export function getOrdersServiceConfiguration() {
    const creationBlockers =
        getOrderCreationBlockers();

    const cancellationBlockers =
        getOrderCancellationBlockers();

    return {
        enabled:
            ordersConfig.enabled === true,

        creationEnabled:
            ordersConfig.enabled === true

            && ordersConfig.creationEnabled === true,

        historyEnabled:
            ordersConfig.enabled === true

            && ordersConfig.historyEnabled === true,

        trackingEnabled:
            ordersConfig.enabled === true

            && ordersConfig.trackingEnabled === true,

        cancellationEnabled:
            ordersConfig.enabled === true

            && ordersConfig.cancellationEnabled === true,

        creationReady:
            creationBlockers.length === 0,

        cancellationReady:
            cancellationBlockers.length === 0,

        customerAuthenticationRequired:
            true,

        guestCheckoutConfigured:
            checkoutConfig.guestEnabled === true,

        guestOrderCreationSupported:
            false,

        guestOrderAccessSupported:
            false,

        signedCheckoutQuoteRequired:
            true,

        persistentIdempotencySupported:
            false,

        inventoryReservationSupported:
            false,

        inventoryReleaseSupported:
            false,

        paymentLifecycleSupported:
            false,

        storedTrackingSupported:
            true,

        liveTrackingSupported:
            false,

        trackingEventHistorySupported:
            false,

        savedAddressOwnershipSupported:
            false,

        separateBillingAddressSupported:
            false,

        consentPersistenceSupported:
            false,

        cancellationReasonPersistenceSupported:
            false,

        couponsConfigured:
            couponsConfig.enabled === true,

        currency:
            shippingConfig.currency,

        defaultPageSize:
            ordersConfig.defaultPageSize,

        maxPageSize:
            ordersConfig.maxPageSize,

        pendingExpiryMinutes:
            ordersConfig.pendingExpiryMinutes,

        inventoryReservationMinutes:
            ordersConfig.inventoryReservationMinutes,

        creationBlockers,

        cancellationBlockers,
    };
}

/* =========================================================
   IDEMPOTENCY KEY RESOLUTION

   The HTTP header is the authoritative transport
   for the frontend request identifier.

   An internal options value may be supplied only
   when it matches the header.
========================================================= */

export function resolveOrderIdempotencyKey(
    req,

    options = {},
) {
    const headerKey =
        validation.extractOrderIdempotencyKey(
            req,
        );

    if (
        options.idempotencyKey !== undefined

        && options.idempotencyKey !== null
    ) {
        const suppliedKey =
            validation.validateOrderIdempotencyKey(
                options.idempotencyKey,
            );

        if (headerKey !== suppliedKey) {
            throw new OrdersServiceError(
                'Conflicting order request identifiers were supplied.',

                'INVALID_IDEMPOTENCY_KEY',

                422,
            );
        }
    }

    return headerKey;
}

/* =========================================================
   DETERMINISTIC INTERNAL FINGERPRINT

   This fingerprint can support a future persistent
   idempotency implementation.

   It is not an authentication signature.
========================================================= */

function canonicalize(value) {
    if (Array.isArray(value)) {
        return value.map(canonicalize);
    }

    if (isObject(value)) {
        return Object.fromEntries(
            Object.keys(value)
                .sort()
                .filter(
                    (key) =>
                        value[key] !== undefined,
                )
                .map(
                    (key) => [
                        key,

                        canonicalize(
                            value[key],
                        ),
                    ],
                ),
        );
    }

    return value;
}

function createRequestFingerprint(value) {
    return createHash('sha256')
        .update(
            JSON.stringify(
                canonicalize(value),
            ),
            'utf8',
        )
        .digest('hex');
}

/* =========================================================
   CHECKOUT QUOTATION REFERENCE VERIFICATION

   This verifies the token signature and expiry.

   Ownership and checkout fingerprint verification
   are performed by prepareOrderCreation().
========================================================= */

export function verifyOrderQuoteReference(
    quoteId,
) {
    const validatedQuoteId =
        validation.validateOrderQuoteId(
            quoteId,
        );

    const decode =
        requireCheckoutFunction(
            'decodeSignedCheckoutQuote',
        );

    const payload =
        decode(validatedQuoteId);

    if (!isObject(payload)) {
        throw new OrdersServiceError(
            'The checkout quotation is invalid.',

            'INVALID_CHECKOUT_QUOTE',

            422,
        );
    }

    return {
        quoteId:
            validatedQuoteId,

        signatureVerified:
            true,

        expiresAt:
            new Date(
                payload.exp * 1000,
            ).toISOString(),

        ownershipVerified:
            false,

        checkoutFingerprintVerified:
            false,
    };
}

/* =========================================================
   CUSTOMER CART OWNERSHIP

   Cart service remains responsible for resolving
   the active cart and its authoritative contents.
========================================================= */

export async function resolveOrderCart(
    req,

    cartId,
) {
    const customerId =
        requireOrdersCustomerId(req);

    const requestedCartId =
        validation.validateOrderIdentifier(
            cartId,
        );

    const cart =
        await cartService.getCartForCheckout(
            req,
        );

    if (
        !isObject(cart)

        || !isObject(cart.owner)
    ) {
        throw new OrdersServiceError(
            'A valid shopping cart is required.',

            'ORDER_CART_REQUIRED',

            409,
        );
    }

    const actualCartId =
        validation.validateOrderIdentifier(
            cart.cartId,
        );

    if (
        actualCartId !== requestedCartId
    ) {
        throw new OrdersServiceError(
            'The selected shopping cart does not match your current cart.',

            'ORDER_CART_MISMATCH',

            409,
        );
    }

    if (
        cart.owner.customerId == null

        || validation.validateOrderIdentifier(
            cart.owner.customerId,
        ) !== customerId
    ) {
        throw new OrdersServiceError(
            'The shopping cart does not belong to the authenticated customer.',

            'CUSTOMER_CONTEXT_MISMATCH',

            403,
        );
    }

    if (
        cart.owner.guestTokenHash != null
    ) {
        throw new OrdersServiceError(
            'The shopping cart ownership is invalid.',

            'ORDER_CART_OWNER_INVALID',

            409,
        );
    }

    return {
        customerId,

        cartId:
            actualCartId,

        owner:
            cart.owner,

        checkoutCart:
            cart,
    };
}

/* =========================================================
   EXISTING CUSTOMER ORDER BY CART

   This is a duplicate-order detection helper.

   A matching cart does not establish that a new
   request has the same idempotency key or payload.
========================================================= */

export async function findExistingCustomerOrderByCart(
    req,

    cartId,
) {
    return executeOrdersOperation(
        async () => {
            assertOrdersEnabled();

            const input =
                validation
                    .toCustomerOrderCartRepositoryInput(
                        req,

                        cartId,
                    );

            return requireRepositoryFunction(
                'findCustomerOrderByCart',
            )(input);
        },
    );
}

export async function assertOrderCartNotConverted(
    req,

    cartId,
) {
    const existingOrder =
        await findExistingCustomerOrderByCart(
            req,

            cartId,
        );

    if (existingOrder) {
        throw new OrdersServiceError(
            'An order already exists for this shopping cart.',

            'ORDER_ALREADY_EXISTS',

            409,
        );
    }
}

/* =========================================================
   DELIVERY SELECTION VALIDATION

   Delivery service remains responsible for the
   authoritative delivery method and base price.

   No destination is marked as verified here.
========================================================= */

export async function resolveOrderDeliverySelection(
    input,

    currency,
) {
    const deliveryMethodId =
        validation.validateOrderIdentifier(
            input.deliveryMethodId,
        );

    if (
        typeof deliveryService
            .getAuthoritativeDeliveryPricing
        !== 'function'
    ) {
        throw new OrdersServiceError(
            'Delivery pricing integration is unavailable.',

            'DELIVERY_VERIFICATION_REQUIRED',

            503,
        );
    }

    const result =
        await deliveryService
            .getAuthoritativeDeliveryPricing({
                deliveryMethodId,

                currency,
            });

    if (
        !isObject(result)

        || !isObject(result.deliveryMethod)

        || !isObject(result.pricing)
    ) {
        throw new OrdersServiceError(
            'Authoritative delivery pricing is unavailable.',

            'DELIVERY_VERIFICATION_REQUIRED',

            503,
        );
    }

    const requirements =
        validation.assertOrderDeliveryRequirements(
            input,

            result.deliveryMethod,
        );

    return {
        deliveryMethod:
            result.deliveryMethod,

        pricing:
            result.pricing,

        requirements,

        finalDeliveryVerified:
            false,
    };
}

/* =========================================================
   ORDER CREATION REQUEST PREPARATION

   This helper performs request-level preparation.

   It does not:
   - Insert an order
   - Reserve stock
   - Redeem a coupon
   - Create a payment
   - Convert a cart
   - Persist idempotency
========================================================= */

export async function prepareOrderCreationRequest(
    req,

    body,

    options = {},
) {
    return executeOrdersOperation(
        async () => {
            assertOrderCreationEnabled();

            const customerId =
                requireOrdersCustomerId(req);

            const input =
                validation.validateCreateOrderBody(
                    body,
                );

            const idempotencyKey =
                resolveOrderIdempotencyKey(
                    req,

                    options,
                );

            if (
                input.guestCheckout === true
            ) {
                assertGuestOrderAccessSupported();
            }

            /*
             * Verify token authenticity and expiry
             * before performing expensive checkout
             * preparation.
             */

            const quote =
                verifyOrderQuoteReference(
                    input.quoteId,
                );

            await assertOrderCartNotConverted(
                req,

                input.cartId,
            );

            /*
             * This fingerprint includes consent
             * version references as part of the
             * request identity.
             *
             * It does not establish that those
             * versions are current or persisted.
             */

            const requestFingerprint =
                createRequestFingerprint({
                    customerId,

                    cartId:
                        input.cartId,

                    quoteId:
                        input.quoteId,

                    customer:
                        input.customer,

                    deliveryMethodId:
                        input.deliveryMethodId,

                    deliveryAddress:
                        input.deliveryAddress ?? null,

                    paymentMethod:
                        input.paymentMethod,

                    notes:
                        input.notes ?? null,

                    acceptedTerms:
                        input.acceptedTerms,

                    acceptedPrivacyPolicy:
                        input.acceptedPrivacyPolicy,

                    termsVersion:
                        input.termsVersion ?? null,

                    privacyPolicyVersion:
                        input.privacyPolicyVersion
                        ?? null,
                });

            return {
                customerId,

                input,

                idempotencyKey,

                requestFingerprint,

                quote,

                persistentIdempotencyVerified:
                    false,

                inventoryReserved:
                    false,

                paymentVerified:
                    false,

                consentPersisted:
                    false,

                orderCreated:
                    false,
            };
        },
    );
}

/* =========================================================
   AUTHORITATIVE CHECKOUT PREPARATION

   Delegate quotation ownership, checkout fingerprint
   verification, cart pricing, coupon reconciliation
   and delivery selection to Checkout.

   Do not pass client-supplied authoritative prices.
========================================================= */

export async function prepareOrderCreation(
    req,

    body,

    options = {},
) {
    return executeOrdersOperation(
        async () => {
            const request =
                await prepareOrderCreationRequest(
                    req,

                    body,

                    options,
                );

            const prepareCheckout =
                requireCheckoutFunction(
                    'prepareOrderCreation',
                );

            const checkout =
                await prepareCheckout(
                    req,

                    request.input,

                    {
                        idempotencyKey:
                            request.idempotencyKey,
                    },
                );

            requireObject(
                checkout,

                'preparedCheckout',
            );

            assertOrdersCustomerContext(
                req,

                checkout.customerId,
            );

            if (
                checkout.isGuest !== false
            ) {
                assertGuestOrderAccessSupported();
            }

            if (
                validation.validateOrderIdentifier(
                    checkout.cartId,
                )

                !== request.input.cartId
            ) {
                throw new OrdersServiceError(
                    'The prepared checkout does not match the selected cart.',

                    'ORDER_CART_MISMATCH',

                    409,
                );
            }

            if (
                checkout.quoteId
                !== request.input.quoteId

                || typeof checkout.quoteFingerprint
                !== 'string'

                || !checkout.quoteFingerprint
            ) {
                throw new OrdersServiceError(
                    'A verified checkout quotation is required.',

                    'CHECKOUT_QUOTE_UNVERIFIED',

                    409,
                );
            }

            if (
                !isObject(checkout.owner)

                || checkout.owner.customerId == null

                || validation.validateOrderIdentifier(
                    checkout.owner.customerId,
                ) !== request.customerId

                || checkout.owner.guestTokenHash
                != null
            ) {
                throw new OrdersServiceError(
                    'The prepared checkout ownership is invalid.',

                    'CUSTOMER_CONTEXT_MISMATCH',

                    403,
                );
            }

            if (
                validation.validateOrderIdentifier(
                    checkout.deliveryMethodId,
                )

                !== request.input.deliveryMethodId
            ) {
                throw new OrdersServiceError(
                    'The checkout delivery method has changed.',

                    'ORDER_DELIVERY_METHOD_MISMATCH',

                    409,
                );
            }

            const expectedPricing =
                validation
                    .validateInternalOrderCreationPreparation({
                        customerId:
                            request.customerId,

                        cartId:
                            checkout.cartId,

                        expectedTotal:
                            checkout.expectedTotal,

                        expectedCurrency:
                            checkout.expectedCurrency,
                    });

            /*
             * No integration flags are promoted to
             * true simply because Checkout returned
             * a preparation object.
             */

            const preparation =
                freezeData({
                    customerId:
                        request.customerId,

                    cartId:
                        expectedPricing.cartId,

                    deliveryMethodId:
                        request.input.deliveryMethodId,

                    quoteFingerprint:
                        checkout.quoteFingerprint,

                    expectedTotal:
                        expectedPricing.expectedTotal,

                    expectedCurrency:
                        expectedPricing.expectedCurrency,

                    requestFingerprint:
                        request.requestFingerprint,

                    quoteVerified:
                        true,

                    persistentIdempotencyVerified:
                        false,

                    inventoryReserved:
                        false,

                    finalDeliveryVerified:
                        false,

                    paymentVerified:
                        false,

                    consentPersisted:
                        false,

                    orderCreated:
                        false,
                });

            /*
             * Keep sensitive Checkout context out
             * of the public preparation object.
             */

            trustedOrderPreparations.set(
                preparation,

                {
                    req,

                    customerId:
                        request.customerId,

                    checkout,

                    requestFingerprint:
                        request.requestFingerprint,

                    idempotencyKey:
                        request.idempotencyKey,

                    input:
                        request.input,
                },
            );

            return preparation;
        },
    );
}

/* =========================================================
   TRANSACTION REQUIREMENT
========================================================= */

function assertOrderTransaction(transaction) {
    if (
        !transaction

        || typeof transaction.queryOne
        !== 'function'

        || typeof transaction.queryMany
        !== 'function'

        || typeof transaction.execute
        !== 'function'
    ) {
        throw new OrdersServiceError(
            'An active order transaction is required.',

            'ORDER_TRANSACTION_REQUIRED',

            500,
        );
    }

    return transaction;
}

/* =========================================================
   TRUSTED PREPARATION RESOLUTION

   Prevent arbitrary request objects from being
   treated as verified internal preparations.
========================================================= */

function requireTrustedOrderPreparation(
    req,

    preparation,
) {
    if (!isObject(preparation)) {
        throw new OrdersServiceError(
            'A valid internal order preparation is required.',

            'INVALID_ORDER_PREPARATION',

            500,
        );
    }

    const trusted =
        trustedOrderPreparations.get(
            preparation,
        );

    if (
        !trusted

        || trusted.req !== req
    ) {
        throw new OrdersServiceError(
            'The order preparation is not trusted.',

            'INVALID_ORDER_PREPARATION',

            500,
        );
    }

    assertOrdersCustomerContext(
        req,

        trusted.customerId,
    );

    return trusted;
}

/* =========================================================
   TRANSACTIONAL CHECKOUT REVALIDATION

   This must run within the transaction that will
   eventually own:
   - Persistent idempotency
   - Inventory reservation
   - Order creation
   - Order item snapshots
   - Coupon redemption
   - Cart conversion

   No independent transaction is opened here.
========================================================= */

export async function prepareLockedOrderCreation(
    transaction,

    req,

    preparation,
) {
    return executeOrdersOperation(
        async () => {
            assertOrderCreationEnabled();

            assertOrderTransaction(
                transaction,
            );

            const trusted =
                requireTrustedOrderPreparation(
                    req,

                    preparation,
                );

            const prepareLockedCheckout =
                requireCheckoutFunction(
                    'prepareLockedOrderCreation',
                );

            const locked =
                await prepareLockedCheckout(
                    transaction,

                    req,

                    trusted.checkout,
                );

            requireObject(
                locked,

                'lockedCheckout',
            );

            if (
                locked.quoteVerified !== true

                || locked.quoteFingerprint
                !== preparation.quoteFingerprint
            ) {
                throw new OrdersServiceError(
                    'The checkout quotation could not be revalidated.',

                    'CHECKOUT_QUOTE_UNVERIFIED',

                    409,
                );
            }

            if (!isObject(locked.totals)) {
                throw new OrdersServiceError(
                    'Authoritative checkout pricing is unavailable.',

                    'CHECKOUT_PRICE_CHANGED',

                    409,
                );
            }

            const lockedTotal =
                repository.orderMoneyToMinorUnits(
                    locked.totals.totalAmount,
                );

            const expectedTotal =
                repository.orderMoneyToMinorUnits(
                    preparation.expectedTotal,
                );

            const lockedCurrency =
                repository.normalizeOrderCurrency(
                    locked.totals.currency,
                );

            const expectedCurrency =
                repository.normalizeOrderCurrency(
                    preparation.expectedCurrency,
                );

            if (
                lockedTotal !== expectedTotal

                || lockedCurrency !== expectedCurrency
            ) {
                throw new OrdersServiceError(
                    'Checkout pricing has changed. Request a new quotation.',

                    'CHECKOUT_PRICE_CHANGED',

                    409,
                );
            }

            /*
             * Do not return a persistence-ready
             * result until every integration guard
             * has been satisfied.
             */

            assertOrderCreationReady();

            return {
                lockedCheckout:
                    locked,

                customerId:
                    trusted.customerId,

                cartId:
                    preparation.cartId,

                expectedTotal:
                    preparation.expectedTotal,

                expectedCurrency:
                    preparation.expectedCurrency,

                quoteVerified:
                    true,

                pricingRevalidated:
                    true,

                requiresPersistentIdempotency:
                    true,

                requiresInventoryReservation:
                    true,

                orderCreated:
                    false,
            };
        },
    );
}

/* =========================================================
   CREATE ORDER

   POST /orders

   This endpoint must not create an order until
   persistent idempotency, inventory reservation,
   delivery verification, payment lifecycle and
   consent integrations are available.

   The repository remains the intended persistence
   owner. No duplicate order INSERT is introduced.
========================================================= */

export async function createOrder(
    req,

    body,

    options = {},
) {
    return executeOrdersOperation(
        async () => {
            const preparation =
                await prepareOrderCreation(
                    req,

                    body,

                    options,
                );

            requireTrustedOrderPreparation(
                req,

                preparation,
            );

            assertOrderCreationReady();

            /*
             * Intentionally fail closed.
             *
             * The existing repository creation
             * function does not yet expose a
             * transaction contract that combines
             * all required integrations.
             *
             * Do not call it with invented
             * verification flags.
             */

            throw new OrdersServiceError(
                'Final order persistence requires additional integrations.',

                'ORDER_CREATION_INTEGRATION_INCOMPLETE',

                503,

                {
                    blockers:
                        getOrderCreationBlockers(),
                },
            );
        },
    );
}

/* =========================================================
   CUSTOMER ORDER REPOSITORY INPUT
========================================================= */

function createCustomerOrderRepositoryInput(
    req,

    selection,
) {
    return validation
        .toCustomerOrderRepositoryInput(
            req,

            selection,
        );
}

/* =========================================================
   SAFE ORDER IDENTIFIER SERIALIZATION
========================================================= */

function serializeIdentifier(value) {
    if (
        value === undefined

        || value === null
    ) {
        return null;
    }

    return String(value);
}

/* =========================================================
   MONEY SERIALIZATION

   Preserve decimal precision.

   Never use floating-point arithmetic to calculate
   authoritative order totals.
========================================================= */

function serializeMoney(value) {
    if (
        value === undefined

        || value === null
    ) {
        return null;
    }

    return repository.orderMinorUnitsToMoney(
        repository.orderMoneyToMinorUnits(
            value,
        ),
    );
}

/* =========================================================
   DATE SERIALIZATION
========================================================= */

function serializeDate(value) {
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
        Number.isNaN(date.getTime())
    ) {
        return null;
    }

    return date.toISOString();
}

/* =========================================================
   TRACKING URL SERIALIZATION

   Stored URLs are not fetched by this service.

   Only HTTP and HTTPS URLs without embedded
   credentials are returned.
========================================================= */

function serializeTrackingUrl(value) {
    if (
        typeof value !== 'string'

        || !value.trim()
    ) {
        return null;
    }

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
            return null;
        }

        return url.toString();
    } catch {
        return null;
    }
}

/* =========================================================
   ORDER ITEM SNAPSHOT SERIALIZATION

   Never replace historical prices with current
   catalogue prices.
========================================================= */

export function serializeOrderItem(item) {
    requireObject(
        item,

        'orderItem',
    );

    return {
        id:
            serializeIdentifier(
                item.id,
            ),

        bookId:
            serializeIdentifier(
                item.bookId,
            ),

        title:
            item.title
            ?? item.bookTitle
            ?? null,

        isbn:
            item.isbn ?? null,

        quantity:
            item.quantity,

        unitPrice:
            serializeMoney(
                item.unitPrice,
            ),

        totalAmount:
            serializeMoney(
                item.totalAmount
                ?? item.lineTotal,
            ),

        currency:
            item.currency ?? null,

        imageUrl:
            item.imageUrl
            ?? item.coverImage
            ?? null,

        createdAt:
            serializeDate(
                item.createdAt,
            ),
    };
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
            contact.name ?? null,

        firstName:
            contact.firstName ?? null,

        lastName:
            contact.lastName ?? null,

        email:
            contact.email ?? null,

        phone:
            contact.phone ?? null,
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
            address.address ?? null,

        addressLine1:
            address.addressLine1
            ?? address.address
            ?? null,

        addressLine2:
            address.addressLine2 ?? null,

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
   ORDER DELIVERY METHOD SERIALIZATION

   Current delivery method metadata must not be
   represented as an immutable historical snapshot.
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
            method.name ?? null,

        code:
            method.code ?? null,

        isPickup:
            typeof method.isPickup === 'boolean'

                ? method.isPickup

                : null,

        estimatedDelivery:
            method.estimatedDelivery ?? null,

        historicalSnapshot:
            method.historicalSnapshot === true,
    };
}

/* =========================================================
   STORED PAYMENT RECORD SERIALIZATION

   Return stored payment information only.

   Never expose provider secrets, raw callbacks,
   authorization credentials or internal tokens.
========================================================= */

export function serializeOrderPayment(payment) {
    if (!isObject(payment)) {
        return null;
    }

    return {
        id:
            serializeIdentifier(
                payment.id,
            ),

        paymentReference:
            payment.paymentReference ?? null,

        method:
            payment.method ?? null,

        amount:
            serializeMoney(
                payment.amount,
            ),

        currency:
            payment.currency ?? null,

        status:
            payment.status ?? null,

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
   ORDER TOTALS SERIALIZATION
========================================================= */

function serializeOrderTotals(order) {
    const totals =
        isObject(order.totals)

            ? order.totals

            : order;

    return {
        subtotal:
            serializeMoney(
                totals.subtotal
                ?? totals.subtotalAmount,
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
                totals.totalAmount
                ?? totals.grandTotal,
            ),

        currency:
            totals.currency
            ?? order.currency
            ?? null,
    };
}

/* =========================================================
   CUSTOMER ORDER SERIALIZATION

   Explicit allowlist.

   No raw repository object is returned to the
   frontend.
========================================================= */

export function serializeCustomerOrder(order) {
    requireObject(
        order,

        'order',
    );

    const totals =
        serializeOrderTotals(order);

    const contact =
        serializeOrderContact(
            order.contact
            ?? order.customer,
        );

    const address =
        serializeOrderAddress(
            order.deliveryAddress
            ?? order.address,
        );

    const deliveryMethod =
        serializeOrderDeliveryMethod(
            order.deliveryMethod
            ?? order.currentDeliveryMethod,
        );

    const items =
        Array.isArray(order.items)

            ? order.items.map(
                serializeOrderItem,
            )

            : [];

    const payments =
        Array.isArray(order.payments)

            ? order.payments
                .map(serializeOrderPayment)
                .filter(Boolean)

            : [];

    const trackingNumber =
        order.trackingNumber ?? null;

    const trackingUrl =
        serializeTrackingUrl(
            order.trackingUrl,
        );

    return {
        id:
            serializeIdentifier(
                order.id
                ?? order.orderId,
            ),

        orderNumber:
            order.orderNumber ?? null,

        status:
            order.status
            ?? order.orderStatus
            ?? null,

        paymentStatus:
            order.paymentStatus ?? null,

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
            contact,

        deliveryAddress:
            address,

        deliveryMethodId:
            serializeIdentifier(
                order.deliveryMethodId,
            ),

        deliveryMethod,

        items,

        itemCount:
            order.itemCount ?? null,

        itemsIncluded:
            Array.isArray(order.items),

        payments,

        paymentsIncluded:
            Array.isArray(order.payments),

        couponCode:
            order.couponCode ?? null,

        notes:
            order.customerNotes
            ?? order.notes
            ?? null,

        trackingNumber,

        trackingUrl,

        trackingAvailable:
            Boolean(
                trackingNumber
                || trackingUrl,
            ),

        liveTrackingAvailable:
            false,

        fulfilmentStatus:
            null,

        canCancel:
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
   PAGINATION SERIALIZATION

   Do not invent a total count when the repository
   has not returned one.
========================================================= */

function serializeOrderPagination(
    pagination,

    query,
) {
    if (!isObject(pagination)) {
        throw new OrdersServiceError(
            'Order pagination information is unavailable.',

            'INVALID_ORDER_HISTORY_RESULT',

            500,
        );
    }

    const page =
        pagination.page
        ?? query.page;

    const limit =
        pagination.limit
        ?? query.limit;

    const total =
        pagination.total
        ?? pagination.totalItems
        ?? null;

    if (
        !Number.isSafeInteger(page)

        || page < 1

        || !Number.isSafeInteger(limit)

        || limit < 1

        || (
            total !== null

            && (
                !Number.isSafeInteger(total)

                || total < 0
            )
        )
    ) {
        throw new OrdersServiceError(
            'Order pagination information is invalid.',

            'INVALID_ORDER_HISTORY_RESULT',

            500,
        );
    }

    const totalPages =
        total === null

            ? null

            : Math.ceil(total / limit);

    return {
        page,

        limit,

        total,

        totalPages,

        hasNext:
            typeof pagination.hasNext === 'boolean'

                ? pagination.hasNext

                : typeof pagination.hasMore === 'boolean'

                    ? pagination.hasMore

                    : totalPages !== null

                        ? page < totalPages

                        : null,

        hasPrevious:
            page > 1,
    };
}

/* =========================================================
   CUSTOMER ORDER HISTORY

   GET /account/orders

   Historical order access does not depend on
   current shipping or payment creation availability.
========================================================= */

export async function getCustomerOrders(
    req,

    query = {},
) {
    return executeOrdersOperation(
        async () => {
            assertOrderHistoryEnabled();

            const input =
                validation
                    .toCustomerOrdersRepositoryInput(
                        req,

                        query,
                    );

            const result =
                await requireRepositoryFunction(
                    'listCustomerOrders',
                )(input);

            if (
                !isObject(result)

                || !Array.isArray(result.items)
            ) {
                throw new OrdersServiceError(
                    'Order history could not be retrieved.',

                    'INVALID_ORDER_HISTORY_RESULT',

                    500,
                );
            }

            return {
                items:
                    result.items.map(
                        serializeCustomerOrder,
                    ),

                pagination:
                    serializeOrderPagination(
                        result.pagination
                        ?? result,

                        input,
                    ),

                isMock:
                    false,
            };
        },
    );
}

/* =========================================================
   CUSTOMER ORDER HISTORY ALIAS
========================================================= */

export const getMyOrders =
    getCustomerOrders;

/* =========================================================
   CUSTOMER ORDER DETAILS

   GET /account/orders/:id

   selection must contain normalized orderId or
   orderNumber, not raw Express route parameters.
========================================================= */

export async function getCustomerOrder(
    req,

    selection,
) {
    return executeOrdersOperation(
        async () => {
            assertOrderHistoryEnabled();

            const input =
                createCustomerOrderRepositoryInput(
                    req,

                    selection,
                );

            const result =
                await requireRepositoryFunction(
                    'getCustomerOrderDetails',
                )(input);

            if (!result) {
                throw new OrdersServiceError(
                    'The requested order was not found.',

                    'ORDER_NOT_FOUND',

                    404,
                );
            }

            /*
             * Support an order detail envelope
             * without exposing unrelated fields.
             */

            const order =
                isObject(result.order)

                    ? {
                        ...result.order,

                        items:
                            result.items
                            ?? result.order.items,

                        payments:
                            result.payments
                            ?? result.order.payments,
                    }

                    : result;

            return {
                order:
                    serializeCustomerOrder(
                        order,
                    ),
            };
        },
    );
}

/* =========================================================
   CUSTOMER ORDER DETAILS ALIAS
========================================================= */

export const getCustomerOrderDetails =
    getCustomerOrder;

/* =========================================================
   CUSTOMER ORDER PAYMENT REFERENCES

   Internal service support.

   Does not introduce a duplicate Payments route.
========================================================= */

export async function getCustomerOrderPaymentReferences(
    req,

    selection,
) {
    return executeOrdersOperation(
        async () => {
            assertOrderHistoryEnabled();

            const result =
                await getCustomerOrder(
                    req,

                    selection,
                );

            if (
                result.order.paymentsIncluded
                !== true
            ) {
                throw new OrdersServiceError(
                    'Stored order payment references are unavailable.',

                    'ORDER_PAYMENT_REFERENCES_UNAVAILABLE',

                    503,
                );
            }

            return {
                orderId:
                    result.order.id,

                orderNumber:
                    result.order.orderNumber,

                paymentStatus:
                    result.order.paymentStatus,

                payments:
                    result.order.payments,

                providerVerificationPerformed:
                    false,
            };
        },
    );
}

/* =========================================================
   CUSTOMER PAYMENT REFERENCE LOOKUP

   Internal service support.

   Both order ownership and payment-to-order
   association must be enforced by the repository.
========================================================= */

export async function getCustomerOrderPaymentByReference(
    req,

    {
        orderId,

        paymentReference,
    } = {},
) {
    return executeOrdersOperation(
        async () => {
            assertOrderHistoryEnabled();

            const customerId =
                requireOrdersCustomerId(req);

            const input =
                validation
                    .validateInternalOrderPaymentReferenceLookup({
                        customerId,

                        orderId,

                        paymentReference,
                    });

            const payment =
                await requireRepositoryFunction(
                    'findCustomerOrderPaymentByReference',
                )(input);

            if (!payment) {
                throw new OrdersServiceError(
                    'The requested payment was not found.',

                    'ORDER_PAYMENT_NOT_FOUND',

                    404,
                );
            }

            return {
                payment:
                    serializeOrderPayment(
                        payment,
                    ),

                providerVerificationPerformed:
                    false,
            };
        },
    );
}

/* =========================================================
   CUSTOMER ORDER TRACKING

   GET /account/orders/:id/tracking

   Stored tracking information is owned by Orders.

   Live carrier tracking is not available.

   No fabricated tracking events or estimated
   delivery timestamps are returned.
========================================================= */

export async function getCustomerOrderTracking(
    req,

    selection,
) {
    return executeOrdersOperation(
        async () => {
            assertOrderTrackingEnabled();

            const input =
                createCustomerOrderRepositoryInput(
                    req,

                    selection,
                );

            const result =
                await requireRepositoryFunction(
                    'getCustomerOrderTracking',
                )(input);

            if (!result) {
                throw new OrdersServiceError(
                    'The requested order was not found.',

                    'ORDER_NOT_FOUND',

                    404,
                );
            }

            const trackingNumber =
                result.trackingNumber ?? null;

            const trackingUrl =
                serializeTrackingUrl(
                    result.trackingUrl,
                );

            return {
                orderId:
                    serializeIdentifier(
                        result.orderId
                        ?? result.id,
                    ),

                orderNumber:
                    result.orderNumber ?? null,

                status:
                    result.status
                    ?? result.orderStatus
                    ?? null,

                orderStatus:
                    result.orderStatus
                    ?? result.status
                    ?? null,

                paymentStatus:
                    result.paymentStatus ?? null,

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
                        result.deliveryMethod
                        ?? result.currentDeliveryMethod,
                    ),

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

                trackingHistoryAvailable:
                    false,

                liveTrackingAvailable:
                    false,

                updatedAt:
                    serializeDate(
                        result.updatedAt,
                    ),
            };
        },
    );
}

/* =========================================================
   CUSTOMER ORDER CANCELLATION ELIGIBILITY

   Repository eligibility and complete cancellation
   readiness are separate concepts.
========================================================= */

export async function getCustomerOrderCancellationEligibility(
    req,

    selection,
) {
    return executeOrdersOperation(
        async () => {
            assertOrderCancellationEnabled();

            const input =
                createCustomerOrderRepositoryInput(
                    req,

                    selection,
                );

            const eligibility =
                await requireRepositoryFunction(
                    'getCustomerOrderCancellationEligibility',
                )(input);

            if (!isObject(eligibility)) {
                throw new OrdersServiceError(
                    'Order cancellation eligibility is unavailable.',

                    'ORDER_CANCELLATION_ELIGIBILITY_UNAVAILABLE',

                    503,
                );
            }

            const blockers =
                getOrderCancellationBlockers();

            const repositoryEligible =
                eligibility.eligible === true

                || eligibility.canCancel === true;

            return {
                orderId:
                    serializeIdentifier(
                        eligibility.orderId,
                    ),

                orderNumber:
                    eligibility.orderNumber ?? null,

                status:
                    eligibility.status
                    ?? eligibility.orderStatus
                    ?? null,

                paymentStatus:
                    eligibility.paymentStatus ?? null,

                statusEligible:
                    repositoryEligible,

                canCancel:
                    repositoryEligible

                    && blockers.length === 0,

                cancellationReady:
                    blockers.length === 0,

                reason:
                    eligibility.reason ?? null,

                blockers,
            };
        },
    );
}

/* =========================================================
   CUSTOMER CANCELLATION PREPARATION

   No order status, payment status, stock level or
   coupon redemption is changed here.
========================================================= */

export async function prepareOrderCancellation(
    req,

    selection,

    body = {},

    options = {},
) {
    return executeOrdersOperation(
        async () => {
            assertOrderCancellationEnabled();

            const customerId =
                requireOrdersCustomerId(req);

            const idempotencyKey =
                resolveOrderIdempotencyKey(
                    req,

                    options,
                );

            const input =
                validation
                    .toOrderCancellationServiceInput(
                        req,

                        selection,

                        body,

                        idempotencyKey,
                    );

            const eligibility =
                await getCustomerOrderCancellationEligibility(
                    req,

                    selection,
                );

            if (
                eligibility.statusEligible !== true
            ) {
                throw new OrdersServiceError(
                    'The order is not eligible for cancellation.',

                    'ORDER_CANCELLATION_NOT_ALLOWED',

                    409,
                );
            }

            const requestFingerprint =
                createRequestFingerprint({
                    customerId,

                    orderId:
                        eligibility.orderId,

                    orderNumber:
                        eligibility.orderNumber,

                    reason:
                        input.reason,
                });

            return {
                repositoryInput:
                    input.repositoryInput,

                reason:
                    input.reason,

                idempotencyKey,

                requestFingerprint,

                eligibility,

                persistentIdempotencyVerified:
                    false,

                inventoryReleased:
                    false,

                paymentCancelled:
                    false,

                couponReconciled:
                    false,

                cancellationReasonPersisted:
                    false,

                cancellationRequested:
                    false,

                orderCancelled:
                    false,
            };
        },
    );
}

/* =========================================================
   CANCEL CUSTOMER ORDER

   POST /account/orders/:id/cancel

   Cancellation must eventually coordinate:
   - Locked order eligibility
   - Persistent idempotency
   - Inventory release
   - Payment cancellation or refund
   - Coupon redemption reconciliation
   - Cancellation reason persistence
   - Lifecycle auditing

   No partial cancellation is permitted.
========================================================= */

export async function cancelOrder(
    req,

    selection,

    body = {},

    options = {},
) {
    return executeOrdersOperation(
        async () => {
            await prepareOrderCancellation(
                req,

                selection,

                body,

                options,
            );

            assertOrderCancellationReady();

            /*
             * The current repository cancellation
             * function cannot guarantee the complete
             * lifecycle described above.
             */

            throw new OrdersServiceError(
                'Final order cancellation requires additional integrations.',

                'ORDER_CANCELLATION_INTEGRATION_INCOMPLETE',

                503,

                {
                    blockers:
                        getOrderCancellationBlockers(),
                },
            );
        },
    );
}

export const cancelCustomerOrder =
    cancelOrder;

/* =========================================================
   INTERNAL ORDER STATUS TRANSITION VALIDATION

   No public route may expose this function.

   A valid status transition is not authorization
   to persist that transition.
========================================================= */

export async function prepareOrderStatusTransition(
    transaction,

    input,
) {
    return executeOrdersOperation(
        async () => {
            assertOrdersEnabled();

            assertOrderTransaction(
                transaction,
            );

            const validated =
                validation
                    .validateInternalOrderStatusTransition(
                        input,
                    );

            const repositoryInput =
                validation
                    .toOrderStatusTransitionRepositoryInput(
                        validated,
                    );

            return {
                repositoryInput,

                transitionValidated:
                    true,

                currentDatabaseStatusVerified:
                    false,

                lifecycleAuthorizationVerified:
                    false,

                inventoryReconciled:
                    false,

                paymentReconciled:
                    false,

                auditPersisted:
                    false,

                transitionApplied:
                    false,
            };
        },
    );
}

/* =========================================================
   INTERNAL PAYMENT STATUS TRANSITION VALIDATION

   A payment status cannot be promoted to completed
   merely because the requested transition is valid.

   Actual provider settlement must be established
   by the Payments service.
========================================================= */

export async function prepareOrderPaymentStatusTransition(
    transaction,

    input,
) {
    return executeOrdersOperation(
        async () => {
            assertOrdersEnabled();

            assertOrderTransaction(
                transaction,
            );

            const validated =
                validation
                    .validateInternalOrderPaymentTransition(
                        input,
                    );

            return {
                repositoryInput:
                    validated,

                transitionValidated:
                    true,

                currentDatabaseStatusVerified:
                    false,

                providerSettlementVerified:
                    false,

                paymentAssociationVerified:
                    false,

                inventoryReconciled:
                    false,

                transitionApplied:
                    false,
            };
        },
    );
}

/* =========================================================
   INTERNAL TRACKING DATA VALIDATION

   Does not introduce an unsupported public
   tracking mutation endpoint.
========================================================= */

export async function prepareOrderTrackingUpdate(
    transaction,

    input,
) {
    return executeOrdersOperation(
        async () => {
            assertOrdersEnabled();

            assertOrderTransaction(
                transaction,
            );

            const validated =
                validation
                    .validateInternalOrderTrackingData(
                        input,
                    );

            return {
                repositoryInput:
                    validated,

                trackingDataValidated:
                    true,

                orderOwnershipVerified:
                    false,

                carrierVerified:
                    false,

                lifecycleAuthorizationVerified:
                    false,

                trackingUpdated:
                    false,
            };
        },
    );
}

/* =========================================================
   INTERNAL LIFECYCLE PERSISTENCE GUARD

   No caller-supplied boolean flags are accepted as
   proof that an integration has completed.
========================================================= */

export function assertOrderLifecyclePersistenceReady() {
    throw new OrdersServiceError(
        'Order lifecycle persistence requires additional integrations.',

        'ORDER_LIFECYCLE_INTEGRATION_REQUIRED',

        503,

        {
            blockers: [
                'LIFECYCLE_AUTHORIZATION_REQUIRED',

                'TRANSACTIONAL_STATUS_VERIFICATION_REQUIRED',

                'INVENTORY_RECONCILIATION_REQUIRED',

                'PAYMENT_RECONCILIATION_REQUIRED',

                'LIFECYCLE_AUDIT_REQUIRED',
            ],
        },
    );
}

/* =========================================================
   DEFAULT SERVICE EXPORT
========================================================= */

const ordersService =
    Object.freeze({
        ORDERS_SERVICE_LIMITS,

        ORDERS_SERVICE_ERROR_CODES,

        OrdersServiceError,

        /*
         * Feature guards.
         */

        assertOrdersEnabled,

        assertOrderCreationEnabled,

        assertOrderHistoryEnabled,

        assertOrderTrackingEnabled,

        assertOrderCancellationEnabled,

        /*
         * Authentication and ownership.
         */

        getOrdersCustomerId,

        requireOrdersCustomerId,

        requireOrdersCustomerContext,

        assertOrdersCustomerContext,

        assertGuestOrderAccessSupported,

        /*
         * Configuration and integration readiness.
         */

        getOrdersServiceConfiguration,

        getOrderCreationBlockers,

        getOrderCancellationBlockers,

        assertOrderCreationReady,

        assertOrderCancellationReady,

        /*
         * Payment method availability.
         */

        getAvailableOrderPaymentMethods,

        assertOrderPaymentMethod,

        /*
         * Checkout and order preparation.
         */

        resolveOrderIdempotencyKey,

        verifyOrderQuoteReference,

        resolveOrderCart,

        findExistingCustomerOrderByCart,

        assertOrderCartNotConverted,

        resolveOrderDeliverySelection,

        prepareOrderCreationRequest,

        prepareOrderCreation,

        prepareLockedOrderCreation,

        createOrder,

        /*
         * Response serialization.
         */

        serializeOrderItem,

        serializeOrderPayment,

        serializeCustomerOrder,

        /*
         * Customer order history and details.
         */

        getCustomerOrders,

        getMyOrders,

        getCustomerOrder,

        getCustomerOrderDetails,

        /*
         * Stored payment references.
         */

        getCustomerOrderPaymentReferences,

        getCustomerOrderPaymentByReference,

        /*
         * Stored tracking.
         */

        getCustomerOrderTracking,

        /*
         * Cancellation.
         */

        getCustomerOrderCancellationEligibility,

        prepareOrderCancellation,

        cancelOrder,

        cancelCustomerOrder,

        /*
         * Internal lifecycle preparation.
         */

        prepareOrderStatusTransition,

        prepareOrderPaymentStatusTransition,

        prepareOrderTrackingUpdate,

        assertOrderLifecyclePersistenceReady,
    });

export default ordersService;
