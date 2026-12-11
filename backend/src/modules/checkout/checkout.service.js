import {
    createHash,
    createHmac,
    timingSafeEqual,
} from 'node:crypto';

import {
    cartConfig,
    checkoutConfig,
    couponsConfig,
    shippingConfig,
    ordersConfig,
    paymentsConfig,
    sessionConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    isCustomerAuthenticated,
} from '../../middleware/authenticate.js';

import {
    getCartCustomerId,
    requireCartContext,
    getCartForCheckout,
} from '../cart/cart.service.js';

import * as repository from './checkout.repository.js';

/* =========================================================
   SUE — CHECKOUT SERVICE

   File:
   src/modules/checkout/checkout.service.js

   Responsibilities:
   - Checkout configuration
   - Customer and guest authorization
   - Authoritative checkout quotations
   - Signed quotation verification
   - Delivery method availability
   - Coupon eligibility
   - Order confirmation
   - Shared order creation preparation
   - Integration readiness enforcement

   Important:
   Client-supplied prices are never authoritative.
   Incomplete integrations must fail closed.
========================================================= */

/* =========================================================
   CONSTANTS
========================================================= */

export const CHECKOUT_SERVICE_LIMITS = Object.freeze({
    DEFAULT_CURRENCY:
        repository.CHECKOUT_REPOSITORY_LIMITS
            .DEFAULT_CURRENCY,

    MAX_UNSIGNED_BIGINT:
        repository.CHECKOUT_REPOSITORY_LIMITS
            .MAX_UNSIGNED_BIGINT,

    MAX_QUOTE_ID_LENGTH: 512,

    MIN_SIGNING_SECRET_LENGTH: 32,

    MIN_IDEMPOTENCY_KEY_LENGTH: 16,

    MAX_IDEMPOTENCY_KEY_LENGTH: 200,

    MAX_CUSTOMER_NOTES_LENGTH: 5000,

    QUOTE_VERSION: 1,

    QUOTE_PURPOSE: 'sue-checkout-quote-v1',

    QUOTE_SIGNATURE_ALGORITHM: 'sha256',
});

export const CHECKOUT_SERVICE_ERROR_CODES =
    Object.freeze({
        CHECKOUT_DISABLED:
            'CHECKOUT_DISABLED',

        CHECKOUT_PREVIEW_DISABLED:
            'CHECKOUT_PREVIEW_DISABLED',

        CART_DISABLED:
            'CART_DISABLED',

        CART_VALIDATION_DISABLED:
            'CART_VALIDATION_DISABLED',

        CART_NOT_FOUND:
            'CART_NOT_FOUND',

        AUTH_REQUIRED:
            'AUTH_REQUIRED',

        GUEST_CHECKOUT_DISABLED:
            'GUEST_CHECKOUT_DISABLED',

        INVALID_CHECKOUT_DATA:
            'INVALID_CHECKOUT_DATA',

        INVALID_IDENTIFIER:
            'INVALID_IDENTIFIER',

        INVALID_QUOTE:
            'INVALID_QUOTE',

        QUOTE_EXPIRED:
            'QUOTE_EXPIRED',

        QUOTE_CHANGED:
            'QUOTE_CHANGED',

        QUOTE_SIGNING_UNAVAILABLE:
            'QUOTE_SIGNING_UNAVAILABLE',

        DELIVERY_METHOD_REQUIRED:
            'DELIVERY_METHOD_REQUIRED',

        DELIVERY_METHOD_UNAVAILABLE:
            'DELIVERY_METHOD_UNAVAILABLE',

        DELIVERY_DESTINATION_UNVERIFIED:
            'DELIVERY_DESTINATION_UNVERIFIED',

        SHIPPING_DISABLED:
            'SHIPPING_DISABLED',

        SHIPPING_DESTINATION_UNSUPPORTED:
            'SHIPPING_DESTINATION_UNSUPPORTED',

        PICKUP_POINT_UNSUPPORTED:
            'PICKUP_POINT_UNSUPPORTED',

        SAVED_ADDRESS_UNSUPPORTED:
            'SAVED_ADDRESS_UNSUPPORTED',

        BILLING_ADDRESS_UNSUPPORTED:
            'BILLING_ADDRESS_UNSUPPORTED',

        COUPONS_DISABLED:
            'COUPONS_DISABLED',

        CHECKOUT_CONSENT_REQUIRED:
            'CHECKOUT_CONSENT_REQUIRED',

        INVALID_IDEMPOTENCY_KEY:
            'INVALID_IDEMPOTENCY_KEY',

        PAYMENT_METHOD_UNAVAILABLE:
            'PAYMENT_METHOD_UNAVAILABLE',

        ORDER_CREATION_DISABLED:
            'ORDER_CREATION_DISABLED',

        CHECKOUT_INTEGRATION_INCOMPLETE:
            'CHECKOUT_INTEGRATION_INCOMPLETE',

        GUEST_ORDER_VERIFICATION_REQUIRED:
            'GUEST_ORDER_VERIFICATION_REQUIRED',
    });

/* =========================================================
   SERVICE ERROR
========================================================= */

export class CheckoutServiceError extends ApiError {
    constructor(
        message,
        code = 'CHECKOUT_SERVICE_ERROR',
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

        this.name = 'CheckoutServiceError';
    }
}

/* =========================================================
   GENERAL VALIDATION HELPERS
========================================================= */

function requireObject(
    value,
    field = 'checkout',
) {
    if (
        !value
        || typeof value !== 'object'
        || Array.isArray(value)
    ) {
        throw new CheckoutServiceError(
            `${field} must be an object.`,
            'INVALID_CHECKOUT_DATA',
            422,
            { field },
        );
    }

    return value;
}

function normalizeId(
    value,
    field = 'id',
) {
    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        throw new CheckoutServiceError(
            `${field} is invalid.`,
            'INVALID_IDENTIFIER',
            422,
            { field },
        );
    }

    const id = String(value ?? '').trim();

    if (
        !/^[1-9]\d{0,19}$/.test(id)
        || BigInt(id) >
        BigInt(
            CHECKOUT_SERVICE_LIMITS
                .MAX_UNSIGNED_BIGINT,
        )
    ) {
        throw new CheckoutServiceError(
            `${field} is invalid.`,
            'INVALID_IDENTIFIER',
            422,
            { field },
        );
    }

    return id;
}

function normalizeOptionalId(
    value,
    field,
) {
    if (
        value === undefined
        || value === null
        || value === ''
    ) {
        return null;
    }

    return normalizeId(value, field);
}

function normalizeText(
    value,
    field,
    maxLength,
    {
        required = false,
    } = {},
) {
    if (
        value !== undefined
        && value !== null
        && typeof value !== 'string'
    ) {
        throw new CheckoutServiceError(
            `${field} must be text.`,
            'INVALID_CHECKOUT_DATA',
            422,
            { field },
        );
    }

    const text = String(value ?? '').trim();

    if (
        (required && !text)
        || text.length > maxLength
        || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)
    ) {
        throw new CheckoutServiceError(
            `${field} is invalid.`,
            'INVALID_CHECKOUT_DATA',
            422,
            { field, maxLength },
        );
    }

    return text || null;
}

function normalizeCurrency(value) {
    const currency = String(
        value
        ?? CHECKOUT_SERVICE_LIMITS.DEFAULT_CURRENCY,
    ).trim().toUpperCase();

    if (!/^[A-Z]{3}$/.test(currency)) {
        throw new CheckoutServiceError(
            'The checkout currency is invalid.',
            'INVALID_CURRENCY',
            422,
        );
    }

    return currency;
}

function normalizeCouponCode(value) {
    if (value === undefined) {
        return undefined;
    }

    if (value === null || value === '') {
        return null;
    }

    const code = normalizeText(
        value,
        'couponCode',
        Math.min(
            couponsConfig.codeMaxLength,
            repository.CHECKOUT_REPOSITORY_LIMITS
                .MAX_COUPON_CODE_LENGTH,
        ),
        { required: true },
    ).toUpperCase();

    if (!/^[A-Z0-9_-]+$/.test(code)) {
        throw new CheckoutServiceError(
            'The coupon code is invalid.',
            'INVALID_COUPON_CODE',
            422,
        );
    }

    return code;
}

function normalizeIdempotencyKey(value) {
    const key = normalizeText(
        value,
        'idempotencyKey',
        CHECKOUT_SERVICE_LIMITS
            .MAX_IDEMPOTENCY_KEY_LENGTH,
        { required: true },
    );

    if (
        key.length <
        CHECKOUT_SERVICE_LIMITS
            .MIN_IDEMPOTENCY_KEY_LENGTH
        || !/^[A-Za-z0-9_-]+$/.test(key)
    ) {
        throw new CheckoutServiceError(
            'A valid idempotency key is required.',
            'INVALID_IDEMPOTENCY_KEY',
            422,
        );
    }

    return key;
}

function createIssue(
    code,
    message,
    severity = 'error',
) {
    return {
        code,
        message,
        severity,
    };
}

/* =========================================================
   ERROR TRANSLATION
========================================================= */

async function executeCheckoutOperation(operation) {
    try {
        return await operation();
    } catch (error) {
        if (error instanceof CheckoutServiceError) {
            throw error;
        }

        if (
            error instanceof
            repository.CheckoutRepositoryError
        ) {
            throw new CheckoutServiceError(
                error.statusCode >= 500
                    && error.statusCode !== 503
                    ? 'Checkout could not be processed.'
                    : error.message,

                error.code,

                error.statusCode,

                error.statusCode < 500
                    || error.statusCode === 503
                    ? error.details
                    : null,
            );
        }

        throw error;
    }
}

/* =========================================================
   FEATURE GUARDS
========================================================= */

export function assertCheckoutEnabled() {
    if (
        !cartConfig.enabled
        || !cartConfig.serverSyncEnabled
    ) {
        throw new CheckoutServiceError(
            'Server-side shopping carts are unavailable.',
            'CART_DISABLED',
            503,
        );
    }

    if (!checkoutConfig.enabled) {
        throw new CheckoutServiceError(
            'Checkout is currently unavailable.',
            'CHECKOUT_DISABLED',
            503,
        );
    }
}

export function assertCheckoutPreviewEnabled() {
    assertCheckoutEnabled();

    if (!checkoutConfig.previewEnabled) {
        throw new CheckoutServiceError(
            'Checkout quotations are currently unavailable.',
            'CHECKOUT_PREVIEW_DISABLED',
            503,
        );
    }

    if (!cartConfig.validationEnabled) {
        throw new CheckoutServiceError(
            'Cart validation must be enabled before checkout.',
            'CART_VALIDATION_DISABLED',
            503,
        );
    }
}

export function assertCheckoutShippingEnabled() {
    assertCheckoutEnabled();

    if (!shippingConfig.enabled) {
        throw new CheckoutServiceError(
            'Delivery services are currently unavailable.',
            'SHIPPING_DISABLED',
            503,
        );
    }
}

export function assertCheckoutCouponsEnabled() {
    assertCheckoutEnabled();

    if (!couponsConfig.enabled) {
        throw new CheckoutServiceError(
            'Discount coupons are currently unavailable.',
            'COUPONS_DISABLED',
            503,
        );
    }
}

export function assertOrderCreationEnabled() {
    assertCheckoutEnabled();

    if (
        !ordersConfig.enabled
        || !ordersConfig.creationEnabled
    ) {
        throw new CheckoutServiceError(
            'Order creation is currently unavailable.',
            'ORDER_CREATION_DISABLED',
            503,
        );
    }
}

/* =========================================================
   AUTHENTICATION AND CART OWNERSHIP
========================================================= */

export function getCheckoutCustomerId(req) {
    return getCartCustomerId(req);
}

export function requireCheckoutCustomerId(req) {
    const customerId = getCheckoutCustomerId(req);

    if (
        customerId === null
        || !isCustomerAuthenticated(req)
    ) {
        throw new CheckoutServiceError(
            'Please sign in to continue.',
            'AUTH_REQUIRED',
            401,
        );
    }

    return normalizeId(
        customerId,
        'customerId',
    );
}

export async function resolveCheckoutContext(
    req,
    cartId,
    {
        validateCart = true,
    } = {},
) {
    assertCheckoutEnabled();

    const requestedCartId =
        normalizeId(cartId, 'cartId');

    const customerId =
        getCheckoutCustomerId(req);

    if (
        customerId === null
        && (
            !checkoutConfig.guestEnabled
            || !cartConfig.guestEnabled
        )
    ) {
        throw new CheckoutServiceError(
            'Please sign in before proceeding to checkout.',
            'GUEST_CHECKOUT_DISABLED',
            401,
        );
    }

    const context =
        await requireCartContext(
            req,
            { create: false },
        );

    if (
        !context.cart
        || !context.owner
        || String(context.cart.id) !== requestedCartId
    ) {
        throw new CheckoutServiceError(
            'The shopping cart could not be found.',
            'CART_NOT_FOUND',
            404,
        );
    }

    if (validateCart) {
        const validated =
            await getCartForCheckout(req);

        if (
            String(validated.cartId)
            !== requestedCartId
        ) {
            throw new CheckoutServiceError(
                'The shopping cart has changed.',
                'CART_NOT_FOUND',
                409,
            );
        }
    }

    return {
        cartId: requestedCartId,

        customerId:
            customerId === null
                ? null
                : normalizeId(
                    customerId,
                    'customerId',
                ),

        isGuest:
            customerId === null,

        owner:
            context.owner,

        cart:
            context.cart,
    };
}

/* =========================================================
   INTEGRATION READINESS
========================================================= */

export function getCheckoutIntegrationBlockers({
    isGuest = false,
    deliveryMethod = null,
} = {}) {
    const capabilities =
        repository.CHECKOUT_INTEGRATION_CAPABILITIES;

    const blockers = [];

    if (!capabilities.persistentIdempotency) {
        blockers.push(
            'PERSISTENT_IDEMPOTENCY_REQUIRED',
        );
    }

    if (
        !capabilities.inventoryReservationLifecycle
        || !capabilities.inventoryReleaseLifecycle
    ) {
        blockers.push(
            'INVENTORY_LIFECYCLE_REQUIRED',
        );
    }

    if (!capabilities.finalTaxPolicy) {
        blockers.push(
            'FINAL_TAX_POLICY_REQUIRED',
        );
    }

    if (
        deliveryMethod?.isPickup !== true
        && !capabilities.destinationCoverageVerification
    ) {
        blockers.push(
            'DELIVERY_DESTINATION_UNVERIFIED',
        );
    }

    if (
        isGuest
        && !capabilities.guestOrderAccessVerification
    ) {
        blockers.push(
            'GUEST_ORDER_VERIFICATION_REQUIRED',
        );
    }

    if (!capabilities.paymentLifecycleIntegration) {
        blockers.push(
            'PAYMENT_LIFECYCLE_REQUIRED',
        );
    }

    return blockers;
}

/* =========================================================
   PAYMENT METHOD AVAILABILITY

   Sandbox configuration alone does not establish
   a working checkout payment lifecycle.
========================================================= */

export function getAvailableCheckoutPaymentMethods() {
    const capabilities =
        repository.CHECKOUT_INTEGRATION_CAPABILITIES;

    if (
        !paymentsConfig.enabled
        || !capabilities.paymentLifecycleIntegration
    ) {
        return [];
    }

    const configuredMethods =
        Array.isArray(paymentsConfig.methods)
            ? paymentsConfig.methods
            : [];

    const supported = [];

    if (
        paymentsConfig.mpesaEnabled
        && configuredMethods.includes('mpesa')
    ) {
        supported.push({
            id: 'mpesa',
            code: 'mpesa',
            name: 'M-Pesa',
            enabled: true,
        });
    }

    if (
        paymentsConfig.cardEnabled
        && configuredMethods.includes('card')
    ) {
        supported.push({
            id: 'card',
            code: 'card',
            name: 'Card payment',
            enabled: true,
        });
    }

    if (
        paymentsConfig.cashOnDeliveryEnabled
        && configuredMethods.includes('cash_on_delivery')
    ) {
        supported.push({
            id: 'cash_on_delivery',
            code: 'cash_on_delivery',
            name: 'Cash on delivery',
            enabled: true,
        });
    }

    return supported;
}

export function assertCheckoutPaymentMethod(
    paymentMethod,
) {
    const code = normalizeText(
        paymentMethod,
        'paymentMethod',
        50,
        { required: true },
    ).toLowerCase();

    const method =
        getAvailableCheckoutPaymentMethods()
            .find(
                (entry) =>
                    entry.code === code,
            );

    if (!method) {
        throw new CheckoutServiceError(
            'The selected payment method is unavailable.',
            'PAYMENT_METHOD_UNAVAILABLE',
            503,
        );
    }

    return method;
}

/* =========================================================
   CHECKOUT CONFIGURATION

   GET /checkout/config
========================================================= */

export function getCheckoutConfig() {
    const repositoryConfig =
        repository.getCheckoutRepositoryConfiguration();

    const enabled =
        checkoutConfig.enabled
        && checkoutConfig.previewEnabled
        && cartConfig.enabled
        && cartConfig.serverSyncEnabled
        && cartConfig.validationEnabled
        && ordersConfig.enabled;

    const paymentMethods =
        getAvailableCheckoutPaymentMethods();

    const blockers =
        getCheckoutIntegrationBlockers();

    const orderCreationReady =
        enabled
        && ordersConfig.creationEnabled
        && repositoryConfig.orderCreationReady
        && blockers.length === 0
        && paymentMethods.length > 0;

    return {
        enabled,

        isMock: false,

        currency:
            repositoryConfig.currency,

        previewEnabled:
            enabled,

        guestCheckoutEnabled:
            enabled
            && checkoutConfig.guestEnabled
            && cartConfig.guestEnabled,

        guestOrderCreationEnabled:
            orderCreationReady
            && repositoryConfig.capabilities
                .guestOrderAccessVerification
            && checkoutConfig.guestEnabled,

        shippingEnabled:
            enabled
            && shippingConfig.enabled,

        shippingEstimatesEnabled:
            enabled
            && shippingConfig.enabled
            && shippingConfig.estimatesEnabled,

        pickupEnabled:
            enabled
            && shippingConfig.enabled
            && shippingConfig.pickupEnabled
            && Boolean(shippingConfig.pickupLocation),

        pickupLocation:
            shippingConfig.enabled
                && shippingConfig.pickupEnabled
                ? shippingConfig.pickupLocation
                : null,

        couponsEnabled:
            enabled
            && couponsConfig.enabled,

        requireTermsAcceptance: true,

        requirePrivacyPolicyAcceptance: true,

        supportedCountries: [
            shippingConfig.country,
        ],

        paymentMethods,

        paymentsEnabled:
            paymentMethods.length > 0,

        sandboxPaymentsEnabled:
            paymentsConfig.sandboxEnabled,

        sandboxCheckoutPaymentsAvailable: false,

        quoteExpiryMinutes:
            checkoutConfig.quoteExpiryMinutes,

        orderCreationEnabled:
            orderCreationReady,

        canPlaceOrder:
            orderCreationReady,

        capabilities:
            repositoryConfig.capabilities,

        blockers,

        message:
            !enabled
                ? 'Checkout is currently unavailable.'
                : orderCreationReady
                    ? 'Checkout is available.'
                    : 'Checkout preview is available. Final order placement is not yet available.',
    };
}

/* =========================================================
   DELIVERY DESTINATION NORMALIZATION
========================================================= */

function normalizeDestination(
    input = {},
) {
    requireObject(input, 'destination');

    const country = normalizeText(
        input.country
        ?? input.countryCode
        ?? shippingConfig.country,

        'country',

        2,

        { required: true },
    ).toUpperCase();

    if (
        !/^[A-Z]{2}$/.test(country)
        || country !== shippingConfig.country
    ) {
        throw new CheckoutServiceError(
            'The delivery country is unsupported.',
            'SHIPPING_DESTINATION_UNSUPPORTED',
            422,
        );
    }

    return {
        country,

        county:
            normalizeText(
                input.county,
                'county',
                150,
            ),

        city:
            normalizeText(
                input.city,
                'city',
                150,
            ),

        area:
            normalizeText(
                input.area,
                'area',
                150,
            ),

        postalCode:
            normalizeText(
                input.postalCode,
                'postalCode',
                20,
            ),
    };
}

/* =========================================================
   ADDRESS INTEGRATION

   The existing order schema stores a flattened
   delivery address.

   Saved address IDs and separate billing addresses
   require dedicated persistence and ownership support.
========================================================= */

function assertNoSavedAddressReference(
    input,
) {
    if (
        input?.addressId != null
        || input?.savedAddressId != null
        || input?.customerAddressId != null
        || input?.deliveryAddressId != null
        || input?.billingAddressId != null
    ) {
        throw new CheckoutServiceError(
            'Saved checkout addresses are not yet supported. Enter the delivery address directly.',
            'SAVED_ADDRESS_UNSUPPORTED',
            422,
        );
    }
}

export function normalizeCheckoutDeliveryAddress(
    input,
    {
        isPickup = false,
    } = {},
) {
    if (input == null) {
        if (isPickup) {
            return repository.normalizeCheckoutAddress(
                {
                    country:
                        shippingConfig.country,
                },
                { isPickup: true },
            );
        }

        return null;
    }

    requireObject(input, 'deliveryAddress');

    assertNoSavedAddressReference(input);

    const destination =
        normalizeDestination(input);

    const addressLine = normalizeText(
        input.address
        ?? input.addressLine1
        ?? input.streetAddress,

        'address',

        500,
    );

    const addressLine2 = normalizeText(
        input.addressLine2,

        'addressLine2',

        500,
    );

    const address = [
        addressLine,
        addressLine2,
    ].filter(Boolean).join(', ');

    const notes = normalizeText(
        input.notes
        ?? input.deliveryNotes,

        'deliveryNotes',

        1000,
    );

    return {
        ...repository.normalizeCheckoutAddress(
            {
                address: address || null,

                city: destination.city,

                county: destination.county,

                country: destination.country,

                notes,
            },
            { isPickup },
        ),

        area:
            destination.area,

        postalCode:
            destination.postalCode,
    };
}

function assertSupportedPickupSelection(
    pickupPointId,
) {
    if (pickupPointId != null) {
        throw new CheckoutServiceError(
            'Individual pickup point selection is not yet supported.',
            'PICKUP_POINT_UNSUPPORTED',
            422,
        );
    }
}

/* =========================================================
   PUBLIC DELIVERY METHOD SERIALIZATION
========================================================= */

function serializeDeliveryMethod(method) {
    if (!method) {
        return null;
    }

    const isPickup =
        method.isPickup === true;

    return {
        id: String(method.id),

        name: method.name,

        code: method.code,

        description:
            method.description ?? null,

        price:
            method.price,

        amount:
            method.price,

        currency:
            method.currency,

        estimatedDelivery:
            method.estimatedDelivery ?? null,

        isPickup,

        type:
            isPickup
                ? 'pickup'
                : 'delivery',

        isActive:
            method.isActive === true,

        pickupLocation:
            isPickup
                ? shippingConfig.pickupLocation
                : null,

        destinationVerified:
            isPickup
            && shippingConfig.pickupEnabled
            && Boolean(shippingConfig.pickupLocation),

        isEstimate:
            !isPickup,
    };
}

/* =========================================================
   AVAILABLE DELIVERY METHODS

   GET /checkout/delivery-methods
========================================================= */

export async function getCheckoutDeliveryMethods(
    query = {},
) {
    return executeCheckoutOperation(
        async () => {
            assertCheckoutShippingEnabled();

            const destination =
                normalizeDestination(query);

            const methods =
                await repository.listCheckoutDeliveryMethods({
                    currency:
                        CHECKOUT_SERVICE_LIMITS
                            .DEFAULT_CURRENCY,
                });

            const items = methods
                .filter(
                    (method) =>
                        method.currency
                        === shippingConfig.currency,
                )
                .filter(
                    (method) =>
                        method.isPickup
                        || shippingConfig.estimatesEnabled,
                )
                .map(serializeDeliveryMethod);

            return {
                items,

                methods: items,

                currency:
                    CHECKOUT_SERVICE_LIMITS
                        .DEFAULT_CURRENCY,

                destination,

                destinationCoverageVerified: false,

                estimatesOnly: true,

                message:
                    items.length > 0
                        ? 'Available delivery and pickup options.'
                        : 'No delivery methods are currently available.',
            };
        },
    );
}

/* =========================================================
   CANONICAL SERIALIZATION

   Stable object ordering ensures that equivalent
   checkout data produces the same fingerprint.
========================================================= */

function canonicalize(value) {
    if (
        value === null
        || typeof value !== 'object'
    ) {
        return value;
    }

    if (Array.isArray(value)) {
        return value.map(canonicalize);
    }

    const result = Object.create(null);

    for (const key of Object.keys(value).sort()) {
        if (value[key] !== undefined) {
            result[key] =
                canonicalize(value[key]);
        }
    }

    return result;
}

function canonicalStringify(value) {
    return JSON.stringify(
        canonicalize(value),
    );
}

function hashValue(value) {
    return createHash('sha256')
        .update(
            canonicalStringify(value),
            'utf8',
        )
        .digest('base64url');
}

/* =========================================================
   QUOTE SIGNING KEY

   Domain-separated key derivation prevents direct
   reuse of the session signing key for quotations.
========================================================= */

function getQuoteSigningKey() {
    const secret =
        sessionConfig.secret;

    if (
        typeof secret !== 'string'
        || Buffer.byteLength(secret, 'utf8') <
        CHECKOUT_SERVICE_LIMITS
            .MIN_SIGNING_SECRET_LENGTH
    ) {
        throw new CheckoutServiceError(
            'Secure checkout quotation signing is unavailable.',
            'QUOTE_SIGNING_UNAVAILABLE',
            503,
        );
    }

    return createHmac(
        'sha256',
        secret,
    )
        .update(
            CHECKOUT_SERVICE_LIMITS.QUOTE_PURPOSE,
            'utf8',
        )
        .digest();
}

function signQuotePayload(encodedPayload) {
    return createHmac(
        CHECKOUT_SERVICE_LIMITS
            .QUOTE_SIGNATURE_ALGORITHM,

        getQuoteSigningKey(),
    )
        .update(
            encodedPayload,
            'utf8',
        )
        .digest('base64url');
}

function safeEqual(
    first,
    second,
) {
    if (
        typeof first !== 'string'
        || typeof second !== 'string'
    ) {
        return false;
    }

    const left =
        Buffer.from(first, 'utf8');

    const right =
        Buffer.from(second, 'utf8');

    return (
        left.length === right.length
        && timingSafeEqual(left, right)
    );
}

/* =========================================================
   OWNER FINGERPRINT

   Raw guest tokens, guest token hashes and session
   identifiers must never appear in public responses.
========================================================= */

function createOwnerFingerprint(
    req,
    context,
) {
    const sessionId = req.sessionID;

    if (
        typeof sessionId !== 'string'
        || !sessionId
    ) {
        throw new CheckoutServiceError(
            'A valid checkout session is required.',
            'SESSION_REQUIRED',
            401,
        );
    }

    return createHmac(
        'sha256',
        getQuoteSigningKey(),
    )
        .update(
            canonicalStringify({
                purpose:
                    'checkout-owner-v1',

                sessionId,

                owner:
                    context.owner,

                customerId:
                    context.customerId,

                cartId:
                    context.cartId,
            }),
        )
        .digest('base64url');
}

/* =========================================================
   AUTHORITATIVE CHECKOUT FINGERPRINT

   Client prices are not included.

   Only database-derived prices, item quantities,
   coupon data, delivery data and normalized
   destination information determine the fingerprint.
========================================================= */

function createCheckoutFingerprint(
    quoteData,
    deliveryAddress,
) {
    const items = quoteData.items
        .map((item) => ({
            cartItemId:
                String(item.cartItemId),

            bookId:
                String(item.bookId),

            title:
                item.title,

            quantity:
                item.quantity,

            currency:
                item.currency,

            unitPriceMinorUnits:
                item.unitPriceMinorUnits,

            totalPriceMinorUnits:
                item.totalPriceMinorUnits,
        }))
        .sort(
            (first, second) =>
                first.cartItemId.localeCompare(
                    second.cartItemId,
                ),
        );

    return hashValue({
        cartId:
            String(quoteData.cartId),

        currency:
            quoteData.currency
            ?? quoteData.totals.currency,

        items,

        coupon:
            quoteData.coupon
                ? {
                    id:
                        String(quoteData.coupon.id),

                    code:
                        quoteData.coupon.code,

                    discountType:
                        quoteData.coupon.discountType,

                    discountValueDecimal:
                        quoteData.coupon
                            .discountValueDecimal,

                    minimumOrderMinorUnits:
                        quoteData.coupon
                            .minimumOrderMinorUnits,

                    expiresAt:
                        quoteData.coupon.expiresAt,
                }
                : null,

        deliveryMethod:
            quoteData.deliveryMethod
                ? {
                    id:
                        String(
                            quoteData.deliveryMethod.id,
                        ),

                    code:
                        quoteData.deliveryMethod.code,

                    priceMinorUnits:
                        quoteData.deliveryMethod
                            .priceMinorUnits,

                    currency:
                        quoteData.deliveryMethod.currency,

                    isPickup:
                        quoteData.deliveryMethod.isPickup,

                    pickupLocation:
                        quoteData.deliveryMethod.isPickup
                            ? shippingConfig.pickupLocation
                            : null,
                }
                : null,

        deliveryAddress,

        totals: {
            subtotalMinorUnits:
                quoteData.totals.subtotalMinorUnits,

            discountMinorUnits:
                quoteData.totals.discountMinorUnits,

            deliveryMinorUnits:
                quoteData.totals.deliveryMinorUnits,

            totalMinorUnits:
                quoteData.totals.totalMinorUnits,

            taxCalculated:
                quoteData.totals.taxCalculated === true,

            isFinal:
                quoteData.totals.isFinal === true,
        },
    });
}

/* =========================================================
   SIGNED QUOTATION GENERATION

   The token contains fingerprints, not customer
   contact details or raw delivery addresses.

   Format:
   q1.<base64url payload>.<HMAC signature>
========================================================= */

export function createSignedCheckoutQuote({
    req,
    context,
    quoteData,
    deliveryAddress,
}) {
    const issuedAt =
        Math.floor(Date.now() / 1000);

    const lifetime =
        Math.min(
            checkoutConfig.quoteExpiryMinutes,

            shippingConfig.quoteExpiryMinutes,
        ) * 60;

    const expiresAt =
        issuedAt + lifetime;

    const payload = {
        v:
            CHECKOUT_SERVICE_LIMITS.QUOTE_VERSION,

        iat:
            issuedAt,

        exp:
            expiresAt,

        o:
            createOwnerFingerprint(
                req,
                context,
            ),

        f:
            createCheckoutFingerprint(
                quoteData,
                deliveryAddress,
            ),
    };

    const encodedPayload =
        Buffer.from(
            JSON.stringify(payload),
            'utf8',
        ).toString('base64url');

    const signature =
        signQuotePayload(encodedPayload);

    const quoteId =
        `q1.${encodedPayload}.${signature}`;

    if (
        quoteId.length >
        CHECKOUT_SERVICE_LIMITS.MAX_QUOTE_ID_LENGTH
    ) {
        throw new CheckoutServiceError(
            'The checkout quotation could not be generated.',
            'INVALID_QUOTE',
            500,
        );
    }

    return {
        quoteId,

        createdAt:
            new Date(
                issuedAt * 1000,
            ).toISOString(),

        expiresAt:
            new Date(
                expiresAt * 1000,
            ).toISOString(),
    };
}

/* =========================================================
   SIGNED QUOTATION DECODING
========================================================= */

export function decodeSignedCheckoutQuote(
    quoteId,
) {
    if (
        typeof quoteId !== 'string'
        || quoteId.length >
        CHECKOUT_SERVICE_LIMITS.MAX_QUOTE_ID_LENGTH
        || !/^q1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/
            .test(quoteId)
    ) {
        throw new CheckoutServiceError(
            'The checkout quotation is invalid.',
            'INVALID_QUOTE',
            422,
        );
    }

    const [
        ,
        encodedPayload,
        providedSignature,
    ] = quoteId.split('.');

    const expectedSignature =
        signQuotePayload(encodedPayload);

    if (
        !safeEqual(
            providedSignature,
            expectedSignature,
        )
    ) {
        throw new CheckoutServiceError(
            'The checkout quotation is invalid.',
            'INVALID_QUOTE',
            422,
        );
    }

    let payload;

    try {
        payload = JSON.parse(
            Buffer.from(
                encodedPayload,
                'base64url',
            ).toString('utf8'),
        );
    } catch {
        throw new CheckoutServiceError(
            'The checkout quotation is invalid.',
            'INVALID_QUOTE',
            422,
        );
    }

    const now =
        Math.floor(Date.now() / 1000);

    if (
        !payload
        || typeof payload !== 'object'
        || payload.v !==
        CHECKOUT_SERVICE_LIMITS.QUOTE_VERSION
        || !Number.isSafeInteger(payload.iat)
        || !Number.isSafeInteger(payload.exp)
        || payload.iat > now + 5
        || payload.exp <= payload.iat
        || payload.exp - payload.iat > 7200
        || typeof payload.o !== 'string'
        || typeof payload.f !== 'string'
        || !/^[A-Za-z0-9_-]{43}$/.test(payload.o)
        || !/^[A-Za-z0-9_-]{43}$/.test(payload.f)
    ) {
        throw new CheckoutServiceError(
            'The checkout quotation is invalid.',
            'INVALID_QUOTE',
            422,
        );
    }

    if (payload.exp <= now) {
        throw new CheckoutServiceError(
            'The checkout quotation has expired. Request a new quotation.',
            'QUOTE_EXPIRED',
            409,
        );
    }

    return payload;
}

/* =========================================================
   QUOTATION VERIFICATION

   This operation does not reserve inventory,
   redeem coupons or create orders.
========================================================= */

export function verifySignedCheckoutQuote({
    req,
    context,
    quoteId,
    quoteData,
    deliveryAddress,
}) {
    const payload =
        decodeSignedCheckoutQuote(quoteId);

    const expectedOwner =
        createOwnerFingerprint(
            req,
            context,
        );

    if (
        !safeEqual(
            payload.o,
            expectedOwner,
        )
    ) {
        throw new CheckoutServiceError(
            'The checkout quotation is invalid for this session.',
            'INVALID_QUOTE',
            403,
        );
    }

    const expectedFingerprint =
        createCheckoutFingerprint(
            quoteData,
            deliveryAddress,
        );

    if (
        !safeEqual(
            payload.f,
            expectedFingerprint,
        )
    ) {
        throw new CheckoutServiceError(
            'Checkout details have changed. Request a new quotation.',
            'QUOTE_CHANGED',
            409,
        );
    }

    return {
        verified: true,

        quoteId,

        fingerprint:
            expectedFingerprint,

        createdAt:
            new Date(
                payload.iat * 1000,
            ).toISOString(),

        expiresAt:
            new Date(
                payload.exp * 1000,
            ).toISOString(),
    };
}

/* =========================================================
   PUBLIC CHECKOUT ITEM SERIALIZATION
========================================================= */

function serializeCheckoutItem(item) {
    return {
        id:
            String(
                item.id
                ?? item.cartItemId
                ?? item.bookId,
            ),

        bookId:
            item.bookId == null
                ? null
                : String(item.bookId),

        title:
            item.title,

        author:
            item.author ?? null,

        image:
            item.image ?? null,

        coverImage:
            item.image ?? null,

        quantity:
            item.quantity,

        unitPrice:
            item.unitPrice,

        price:
            item.unitPrice,

        totalPrice:
            item.totalPrice,

        lineTotal:
            item.totalPrice,

        currency:
            item.currency ?? null,
    };
}

/* =========================================================
   PUBLIC TOTALS SERIALIZATION
========================================================= */

function serializeCheckoutTotals(totals) {
    return {
        currency:
            totals.currency,

        itemCount:
            totals.itemCount ?? null,

        uniqueItemCount:
            totals.uniqueItemCount ?? null,

        subtotal:
            totals.subtotal,

        discount:
            totals.discountAmount,

        discountAmount:
            totals.discountAmount,

        discountedSubtotal:
            totals.discountedSubtotal
            ?? null,

        shipping:
            totals.deliveryAmount,

        shippingAmount:
            totals.deliveryAmount,

        deliveryAmount:
            totals.deliveryAmount,

        tax:
            totals.taxAmount ?? null,

        taxAmount:
            totals.taxAmount ?? null,

        total:
            totals.totalAmount,

        totalAmount:
            totals.totalAmount,

        grandTotal:
            totals.totalAmount,

        taxCalculated:
            totals.taxCalculated === true,

        deliveryCalculated:
            totals.deliveryCalculated === true,

        isEstimate:
            totals.isEstimate !== false,

        isFinal:
            totals.isFinal === true,
    };
}

function serializeCheckoutCoupon(
    coupon,
    totals,
) {
    if (!coupon) {
        return null;
    }

    return {
        code:
            coupon.code,

        description:
            coupon.description ?? null,

        discountType:
            coupon.discountType,

        discount:
            totals.discountAmount,

        discountAmount:
            totals.discountAmount,

        currency:
            totals.currency,

        valid: true,

        redeemed: false,
    };
}

/* =========================================================
   QUOTE ISSUE EVALUATION
========================================================= */

function evaluateCheckoutQuoteIssues(
    quoteData,
    deliveryAddress,
) {
    const issues = [];

    if (!quoteData.deliveryMethod) {
        issues.push(
            createIssue(
                'DELIVERY_METHOD_REQUIRED',
                'Select a delivery or pickup method.',
            ),
        );
    } else if (
        !quoteData.deliveryMethod.isPickup
    ) {
        if (!deliveryAddress) {
            issues.push(
                createIssue(
                    'DELIVERY_ADDRESS_REQUIRED',
                    'Enter a delivery address.',
                ),
            );
        }

        if (!quoteData.destinationVerified) {
            issues.push(
                createIssue(
                    'DELIVERY_DESTINATION_UNVERIFIED',
                    'Delivery coverage has not been verified.',
                ),
            );
        }
    }

    if (
        quoteData.totals.taxCalculated !== true
        || quoteData.totals.isFinal !== true
    ) {
        issues.push(
            createIssue(
                'FINAL_PRICING_REQUIRED',
                'The displayed totals are estimates pending final pricing verification.',
            ),
        );
    }

    if (!quoteData.inventoryReserved) {
        issues.push(
            createIssue(
                'INVENTORY_NOT_RESERVED',
                'Book availability must be rechecked before placing an order.',
                'warning',
            ),
        );
    }

    if (
        getAvailableCheckoutPaymentMethods()
            .length === 0
    ) {
        issues.push(
            createIssue(
                'PAYMENT_METHOD_UNAVAILABLE',
                'Checkout payment methods are not yet available.',
            ),
        );
    }

    const blockers =
        getCheckoutIntegrationBlockers({
            isGuest:
                quoteData.isGuest,

            deliveryMethod:
                quoteData.deliveryMethod,
        });

    for (const blocker of blockers) {
        if (
            !issues.some(
                (issue) =>
                    issue.code === blocker,
            )
        ) {
            issues.push(
                createIssue(
                    blocker,
                    'A required checkout integration is not yet available.',
                ),
            );
        }
    }

    return issues;
}

/* =========================================================
   AUTHORITATIVE QUOTE DATA RESOLUTION
========================================================= */

async function resolveAuthoritativeQuoteData(
    context,
    input,
) {
    assertNoSavedAddressReference(input);

    assertSupportedPickupSelection(
        input.pickupPointId,
    );

    const couponCode =
        normalizeCouponCode(
            input.couponCode,
        );

    if (couponCode) {
        assertCheckoutCouponsEnabled();
    }

    const deliveryMethodId =
        input.deliveryMethodId === undefined
            ? undefined
            : normalizeOptionalId(
                input.deliveryMethodId,
                'deliveryMethodId',
            );

    const deliveryMethodCode =
        input.deliveryMethodCode === undefined
            ? undefined
            : normalizeText(
                input.deliveryMethodCode,
                'deliveryMethodCode',
                50,
            );

    if (
        deliveryMethodId != null
        && deliveryMethodCode != null
    ) {
        throw new CheckoutServiceError(
            'Provide only one delivery method identifier.',
            'INVALID_CHECKOUT_DATA',
            422,
        );
    }

    const quoteData =
        await repository.getCheckoutQuoteData({
            cartId:
                context.cartId,

            owner:
                context.owner,

            couponCode,

            deliveryMethodId,

            deliveryMethodCode,
        });

    if (
        quoteData.deliveryMethod
        && !quoteData.deliveryMethod.isPickup
        && !shippingConfig.estimatesEnabled
    ) {
        throw new CheckoutServiceError(
            'Delivery estimates are currently unavailable.',
            'SHIPPING_ESTIMATES_DISABLED',
            503,
        );
    }

    const deliveryAddress =
        normalizeCheckoutDeliveryAddress(
            input.deliveryAddress,
            {
                isPickup:
                    quoteData.deliveryMethod
                        ?.isPickup === true,
            },
        );

    return {
        quoteData,
        deliveryAddress,
    };
}

/* =========================================================
   CHECKOUT QUOTATION

   POST /checkout/quote
========================================================= */

export async function getCheckoutQuote(
    req,
    input,
) {
    return executeCheckoutOperation(
        async () => {
            assertCheckoutPreviewEnabled();

            requireObject(input, 'checkoutQuote');

            const context =
                await resolveCheckoutContext(
                    req,
                    input.cartId,
                );

            const {
                quoteData,
                deliveryAddress,
            } = await resolveAuthoritativeQuoteData(
                context,
                input,
            );

            const signedQuote =
                createSignedCheckoutQuote({
                    req,
                    context,
                    quoteData,
                    deliveryAddress,
                });

            const issues =
                evaluateCheckoutQuoteIssues(
                    quoteData,
                    deliveryAddress,
                );

            const valid =
                issues.every(
                    (issue) =>
                        issue.severity !== 'error',
                );

            const canPlaceOrder =
                valid
                && getCheckoutConfig()
                    .orderCreationEnabled
                && quoteData.totals.isFinal === true;

            return {
                id:
                    signedQuote.quoteId,

                publicId:
                    signedQuote.quoteId,

                quoteId:
                    signedQuote.quoteId,

                cartId:
                    context.cartId,

                valid,

                previewValid: true,

                canPlaceOrder,

                isGuest:
                    context.isGuest,

                currency:
                    quoteData.currency,

                items:
                    quoteData.items.map(
                        serializeCheckoutItem,
                    ),

                totals:
                    serializeCheckoutTotals(
                        quoteData.totals,
                    ),

                coupon:
                    serializeCheckoutCoupon(
                        quoteData.coupon,
                        quoteData.totals,
                    ),

                deliveryMethod:
                    serializeDeliveryMethod(
                        quoteData.deliveryMethod,
                    ),

                destinationVerified:
                    quoteData.destinationVerified,

                inventoryReserved:
                    quoteData.inventoryReserved,

                isEstimate:
                    quoteData.isEstimate,

                isFinal:
                    quoteData.isFinal,

                issues,

                createdAt:
                    signedQuote.createdAt,

                expiresAt:
                    signedQuote.expiresAt,
            };
        },
    );
}

/* =========================================================
   CHECKOUT COUPON VALIDATION

   POST /checkout/coupons/validate

   Does not apply the coupon to the cart.
   Does not increment coupon usage.
========================================================= */

const COUPON_REJECTION_CODES = new Set([
    'COUPON_UNAVAILABLE',

    'COUPON_MINIMUM_NOT_MET',

    'COUPON_USAGE_LIMIT_REACHED',

    'COUPON_CURRENCY_MISMATCH',
]);

export async function validateCheckoutCoupon(
    req,
    input,
) {
    return executeCheckoutOperation(
        async () => {
            assertCheckoutPreviewEnabled();

            assertCheckoutCouponsEnabled();

            requireObject(input, 'coupon');

            const couponCode =
                normalizeCouponCode(
                    input.code
                    ?? input.couponCode,
                );

            if (!couponCode) {
                throw new CheckoutServiceError(
                    'A coupon code is required.',
                    'COUPON_REQUIRED',
                    422,
                );
            }

            const context =
                await resolveCheckoutContext(
                    req,
                    input.cartId,
                    {
                        validateCart: false,
                    },
                );

            try {
                const result =
                    await repository.validateCheckoutCoupon({
                        cartId:
                            context.cartId,

                        owner:
                            context.owner,

                        couponCode,
                    });

                return {
                    code:
                        result.coupon.code,

                    valid:
                        result.valid === true,

                    discount:
                        result.discountAmount,

                    discountAmount:
                        result.discountAmount,

                    subtotal:
                        result.subtotal,

                    discountedSubtotal:
                        result.discountedSubtotal,

                    currency:
                        result.currency,

                    redeemed: false,

                    applied: false,

                    validatedAt:
                        result.validatedAt,

                    message:
                        'The coupon is eligible for this shopping cart.',
                };
            } catch (error) {
                if (
                    error instanceof
                    repository.CheckoutRepositoryError
                    && COUPON_REJECTION_CODES.has(
                        error.code,
                    )
                ) {
                    return {
                        code:
                            couponCode,

                        valid: false,

                        discount: 0,

                        discountAmount: 0,

                        currency:
                            context.cart.currency
                            ?? CHECKOUT_SERVICE_LIMITS
                                .DEFAULT_CURRENCY,

                        redeemed: false,

                        applied: false,

                        reason:
                            error.code,

                        message:
                            error.message,
                    };
                }

                throw error;
            }
        },
    );
}

/* =========================================================
   ORDER CONFIRMATION SERIALIZATION

   Only explicitly approved fields are returned.
========================================================= */

function serializeConfirmedOrder(order) {
    return {
        id:
            String(order.id),

        orderId:
            String(order.id),

        orderNumber:
            order.orderNumber,

        status:
            order.status,

        paymentStatus:
            order.paymentStatus,

        currency:
            order.currency,

        customer: {
            name:
                order.customer.name,

            email:
                order.customer.email,

            phone:
                order.customer.phone,
        },

        deliveryAddress:
            order.deliveryAddress,

        deliveryMethodId:
            order.deliveryMethodId,

        items:
            order.items.map(
                (item) =>
                    serializeCheckoutItem({
                        ...item,

                        currency:
                            order.currency,
                    }),
            ),

        totals: {
            currency:
                order.currency,

            subtotal:
                order.subtotal,

            discount:
                order.discountAmount,

            discountAmount:
                order.discountAmount,

            shipping:
                order.deliveryAmount,

            shippingAmount:
                order.deliveryAmount,

            deliveryAmount:
                order.deliveryAmount,

            total:
                order.totalAmount,

            totalAmount:
                order.totalAmount,

            grandTotal:
                order.totalAmount,

            taxAmount: null,
        },

        trackingNumber:
            order.trackingNumber,

        trackingUrl:
            order.trackingUrl,

        customerNotes:
            order.customerNotes,

        expiresAt:
            order.expiresAt,

        createdAt:
            order.createdAt,

        updatedAt:
            order.updatedAt,
    };
}

/* =========================================================
   ORDER CONFIRMATION

   POST /checkout/confirmation

   An order number, email address or payment
   reference does not establish ownership.
========================================================= */

export async function getCheckoutConfirmation(
    req,
    input,
) {
    return executeCheckoutOperation(
        async () => {
            if (!ordersConfig.enabled) {
                throw new CheckoutServiceError(
                    'Order services are currently unavailable.',
                    'ORDERS_DISABLED',
                    503,
                );
            }

            requireObject(
                input,
                'checkoutConfirmation',
            );

            const customerId =
                getCheckoutCustomerId(req);

            if (customerId === null) {
                throw new CheckoutServiceError(
                    'Verified customer access is required to retrieve this order.',
                    'GUEST_ORDER_VERIFICATION_REQUIRED',
                    401,
                );
            }

            const verifiedCustomerId =
                requireCheckoutCustomerId(req);

            const orderId =
                normalizeOptionalId(
                    input.orderId,
                    'orderId',
                );

            const orderNumber =
                normalizeText(
                    input.orderNumber,
                    'orderNumber',
                    repository.CHECKOUT_REPOSITORY_LIMITS
                        .MAX_ORDER_NUMBER_LENGTH,
                );

            if (
                (orderId === null)
                === (orderNumber === null)
            ) {
                throw new CheckoutServiceError(
                    'Provide exactly one order identifier.',
                    'INVALID_IDENTIFIER',
                    422,
                );
            }

            const result =
                await repository.getCheckoutConfirmationData({
                    customerId:
                        verifiedCustomerId,

                    orderId,

                    orderNumber,
                });

            const order =
                serializeConfirmedOrder(
                    result.order,
                );

            return {
                order,

                orderId:
                    order.id,

                orderNumber:
                    order.orderNumber,

                status:
                    order.status,

                paymentStatus:
                    order.paymentStatus,

                confirmed:
                    result.confirmed === true,

                paymentRequired:
                    result.paymentRequired === true,

                paymentVerified:
                    result.paymentVerified === true,

                paymentMethods:
                    result.paymentRequired
                        ? getAvailableCheckoutPaymentMethods()
                        : [],

                message:
                    result.confirmed
                        ? 'Your order has been confirmed.'
                        : 'Your order has been retrieved.',
            };
        },
    );
}

/* =========================================================
   CHECKOUT CONSENT
========================================================= */

export function assertCheckoutConsent(input) {
    if (
        input.acceptedTerms !== true
        || input.acceptedPrivacyPolicy !== true
    ) {
        throw new CheckoutServiceError(
            'The checkout terms and privacy policy must be accepted.',
            'CHECKOUT_CONSENT_REQUIRED',
            422,
        );
    }
}

/* =========================================================
   ORDER CREATION INTEGRATION GUARD
========================================================= */

export function assertCheckoutOrderCreationReady({
    isGuest,
    quoteData,
}) {
    assertOrderCreationEnabled();

    const blockers =
        getCheckoutIntegrationBlockers({
            isGuest,

            deliveryMethod:
                quoteData.deliveryMethod,
        });

    if (!quoteData.deliveryMethod) {
        blockers.push(
            'DELIVERY_METHOD_REQUIRED',
        );
    }

    if (
        quoteData.totals.isFinal !== true
        || quoteData.totals.taxCalculated !== true
    ) {
        blockers.push(
            'FINAL_PRICING_REQUIRED',
        );
    }

    if (
        getAvailableCheckoutPaymentMethods()
            .length === 0
    ) {
        blockers.push(
            'PAYMENT_METHOD_UNAVAILABLE',
        );
    }

    const repositoryConfig =
        repository.getCheckoutRepositoryConfiguration();

    if (!repositoryConfig.orderCreationReady) {
        blockers.push(
            'ORDER_REPOSITORY_NOT_READY',
        );
    }

    if (blockers.length > 0) {
        throw new CheckoutServiceError(
            'Final order creation is not yet available.',
            'CHECKOUT_INTEGRATION_INCOMPLETE',
            503,
            {
                blockers:
                    [...new Set(blockers)],
            },
        );
    }
}

/* =========================================================
   SHARED ORDER CREATION PREPARATION

   Intended for the upcoming Orders service.

   Internal use only.

   This method must never be exposed directly
   through an API controller.
========================================================= */

export async function prepareOrderCreation(
    req,
    input,
    options = {},
) {
    return executeCheckoutOperation(
        async () => {
            assertCheckoutPreviewEnabled();

            assertOrderCreationEnabled();

            requireObject(
                input,
                'orderCreation',
            );

            assertCheckoutConsent(input);

            assertNoSavedAddressReference(input);

            if (
                input.billingAddress != null
                || input.billingSameAsDelivery === false
            ) {
                throw new CheckoutServiceError(
                    'Separate billing addresses are not yet supported.',
                    'BILLING_ADDRESS_UNSUPPORTED',
                    422,
                );
            }

            const headerKey =
                req.headers?.['idempotency-key'];

            const suppliedKey =
                options.idempotencyKey
                ?? input.idempotencyKey;

            if (
                headerKey != null
                && suppliedKey != null
                && headerKey !== suppliedKey
            ) {
                throw new CheckoutServiceError(
                    'Conflicting idempotency keys were provided.',
                    'INVALID_IDEMPOTENCY_KEY',
                    422,
                );
            }

            const idempotencyKey =
                normalizeIdempotencyKey(
                    headerKey
                    ?? suppliedKey,
                );

            const context =
                await resolveCheckoutContext(
                    req,
                    input.cartId,
                );

            if (
                (input.guestCheckout === true)
                !== context.isGuest
            ) {
                throw new CheckoutServiceError(
                    'The checkout identity does not match the current session.',
                    'CHECKOUT_IDENTITY_MISMATCH',
                    409,
                );
            }

            const deliveryMethodId =
                normalizeId(
                    input.deliveryMethodId,
                    'deliveryMethodId',
                );

            const {
                quoteData,
                deliveryAddress,
            } = await resolveAuthoritativeQuoteData(
                context,
                {
                    ...input,

                    deliveryMethodId,

                    deliveryMethodCode:
                        undefined,
                },
            );

            if (
                !quoteData.deliveryMethod
                || String(
                    quoteData.deliveryMethod.id,
                ) !== deliveryMethodId
            ) {
                throw new CheckoutServiceError(
                    'The selected delivery method is unavailable.',
                    'DELIVERY_METHOD_UNAVAILABLE',
                    409,
                );
            }

            if (
                !quoteData.deliveryMethod.isPickup
                && !deliveryAddress
            ) {
                throw new CheckoutServiceError(
                    'A delivery address is required.',
                    'DELIVERY_ADDRESS_REQUIRED',
                    422,
                );
            }

            const verifiedQuote =
                verifySignedCheckoutQuote({
                    req,

                    context,

                    quoteId:
                        input.quoteId,

                    quoteData,

                    deliveryAddress,
                });

            /*
             * The quotation signature, ownership, expiry and
             * authoritative checkout fingerprint must already
             * have been verified before reaching this block.
             */

            if (verifiedQuote.verified !== true) {
                throw new CheckoutServiceError(
                    'A verified checkout quotation is required.',
                    'INVALID_QUOTE',
                    409,
                );
            }

            const expectedTotal =
                input.expectedTotal
                ?? input.expectedTotalAmount
                ?? input.expectedTotals?.totalAmount
                ?? input.expectedTotals?.grandTotal
                ?? quoteData.totals.totalAmount;

            const expectedCurrency =
                input.expectedCurrency
                ?? input.expectedTotals?.currency
                ?? quoteData.totals.currency;

            if (
                expectedTotal == null
                || expectedCurrency == null
            ) {
                throw new CheckoutServiceError(
                    'The verified checkout total is unavailable.',
                    'INVALID_CHECKOUT_DATA',
                    422,
                );
            }

            repository.assertExpectedCheckoutTotal(
                quoteData.totals,

                expectedTotal,

                normalizeCurrency(
                    expectedCurrency,
                ),
            );

            const customer =
                requireObject(
                    input.customer,
                    'customer',
                );

            const customerName =
                customer.name
                ?? customer.fullName
                ?? [
                    customer.firstName,
                    customer.lastName,
                ].filter(Boolean).join(' ');

            const contact =
                repository.normalizeCheckoutContact({
                    name:
                        customerName,

                    email:
                        customer.email,

                    phone:
                        customer.phone,
                });

            const customerNotes =
                normalizeText(
                    input.customerNotes
                    ?? input.notes,

                    'customerNotes',

                    CHECKOUT_SERVICE_LIMITS
                        .MAX_CUSTOMER_NOTES_LENGTH,
                );

            /*
             * Never bypass these integration guards.
             *
             * A valid signature and matching total
             * do not establish inventory reservation,
             * final tax treatment or payment readiness.
             */

            assertCheckoutOrderCreationReady({
                isGuest:
                    context.isGuest,

                quoteData,
            });

            const paymentMethod =
                assertCheckoutPaymentMethod(
                    input.paymentMethod,
                );

            const requestFingerprint =
                hashValue({
                    cartId:
                        context.cartId,

                    owner:
                        context.owner,

                    quoteFingerprint:
                        verifiedQuote.fingerprint,

                    contact,

                    deliveryAddress,

                    customerNotes,

                    paymentMethod:
                        paymentMethod.code,

                    acceptedTerms: true,

                    acceptedPrivacyPolicy: true,
                });

            return {
                cartId:
                    context.cartId,

                customerId:
                    context.customerId,

                isGuest:
                    context.isGuest,

                owner:
                    context.owner,

                contact,

                address:
                    deliveryAddress,

                couponCode:
                    quoteData.coupon?.code
                    ?? null,

                deliveryMethodId,

                customerNotes,

                expectedTotal:
                    quoteData.totals.totalAmount,

                expectedCurrency:
                    quoteData.totals.currency,

                quoteId:
                    verifiedQuote.quoteId,

                quoteFingerprint:
                    verifiedQuote.fingerprint,

                quoteExpiresAt:
                    verifiedQuote.expiresAt,

                idempotencyKey,

                requestFingerprint,

                paymentMethod:
                    paymentMethod.code,

                acceptedTerms: true,

                acceptedPrivacyPolicy: true,

                requiresTransactionalRevalidation: true,

                requiresPersistentIdempotency: true,

                inventoryReserved: false,

                orderCreated: false,

                paymentCreated: false,
            };
        },
    );
}

/* =========================================================
   TRANSACTIONAL ORDER CREATION REVALIDATION

   Future Orders service integration.

   Must execute inside the same database transaction
   used for persistent idempotency, inventory
   reservation and order creation.
========================================================= */

export async function prepareLockedOrderCreation(
    transaction,
    req,
    preparedInput,
) {
    return executeCheckoutOperation(
        async () => {
            assertOrderCreationEnabled();

            requireObject(
                preparedInput,
                'preparedCheckout',
            );

            if (
                !transaction
                || typeof transaction.queryOne !== 'function'
                || typeof transaction.execute !== 'function'
            ) {
                throw new CheckoutServiceError(
                    'An active order transaction is required.',
                    'CHECKOUT_TRANSACTION_REQUIRED',
                    500,
                );
            }

            const context =
                await resolveCheckoutContext(
                    req,
                    preparedInput.cartId,
                    {
                        validateCart: false,
                    },
                );

            const locked =
                await repository.prepareLockedCheckout(
                    transaction,
                    {
                        cartId:
                            context.cartId,

                        owner:
                            context.owner,

                        couponCode:
                            preparedInput.couponCode,

                        deliveryMethodId:
                            preparedInput.deliveryMethodId,
                    },
                );

            const verifiedQuote =
                verifySignedCheckoutQuote({
                    req,

                    context,

                    quoteId:
                        preparedInput.quoteId,

                    quoteData:
                        locked,

                    deliveryAddress:
                        preparedInput.address,
                });

            repository.assertExpectedCheckoutTotal(
                locked.totals,

                preparedInput.expectedTotal,

                preparedInput.expectedCurrency,
            );

            assertCheckoutOrderCreationReady({
                isGuest:
                    context.isGuest,

                quoteData:
                    locked,
            });

            return {
                ...locked,

                quoteVerified: true,

                quoteFingerprint:
                    verifiedQuote.fingerprint,

                requiresInventoryReservation: true,

                requiresPersistentIdempotency: true,

                orderCreated: false,
            };
        },
    );
}

/* =========================================================
   DEFAULT SERVICE EXPORT
========================================================= */

const checkoutService = Object.freeze({
    CHECKOUT_SERVICE_LIMITS,

    CHECKOUT_SERVICE_ERROR_CODES,

    /*
     * Feature guards.
     */

    assertCheckoutEnabled,

    assertCheckoutPreviewEnabled,

    assertCheckoutShippingEnabled,

    assertCheckoutCouponsEnabled,

    assertOrderCreationEnabled,

    /*
     * Authentication and ownership.
     */

    getCheckoutCustomerId,

    requireCheckoutCustomerId,

    resolveCheckoutContext,

    /*
     * Configuration and availability.
     */

    getCheckoutConfig,

    getCheckoutIntegrationBlockers,

    getAvailableCheckoutPaymentMethods,

    assertCheckoutPaymentMethod,

    /*
     * Delivery.
     */

    normalizeCheckoutDeliveryAddress,

    getCheckoutDeliveryMethods,

    /*
     * Quotations.
     */

    createSignedCheckoutQuote,

    decodeSignedCheckoutQuote,

    verifySignedCheckoutQuote,

    getCheckoutQuote,

    /*
     * Coupons.
     */

    validateCheckoutCoupon,

    /*
     * Confirmation.
     */

    getCheckoutConfirmation,

    /*
     * Shared Orders integration.
     */

    assertCheckoutConsent,

    assertCheckoutOrderCreationReady,

    prepareOrderCreation,

    prepareLockedOrderCreation,
});

export default checkoutService;
