import {
    ApiError,
} from '../../utils/api-error.js';

import {
    sendOk,
} from '../../utils/api-response.js';

import * as couponsService from './coupons.service.js';

import * as couponsValidation from './coupons.validation.js';

/* =========================================================
   SUE — COUPONS CONTROLLER

   File:
   src/modules/coupons/coupons.controller.js

   Responsibilities:
   - Validated coupon request enforcement
   - Coupon application
   - Coupon removal
   - Authoritative checkout coupon validation
   - Safe response serialization
   - Private response cache protection
   - Centralized error forwarding

   Existing endpoint ownership:

   POST   /cart/coupon
   DELETE /cart/coupon
   POST   /checkout/coupons/validate

   Important:
   - Customer and guest ownership is resolved by services.
   - Never accept client-supplied authoritative pricing.
   - Never independently redeem or reverse coupons.
   - Never expose internal repository operations.
   - Do not introduce duplicate public endpoints.
========================================================= */

/* =========================================================
   1. CONTROLLER OPERATIONS

   Controller operation identifiers.

   These are mapped to the validation module's
   operation identifiers before request processing.
========================================================= */

export const COUPON_CONTROLLER_OPERATIONS =
    Object.freeze({
        APPLY: 'applyCoupon',

        REMOVE: 'removeCoupon',

        VALIDATE: 'validateCoupon',
    });

/*
 * Proposed validation enum mapping.
 *
 * Reconcile these keys with the actual
 * coupons.validation.js before mounting routes.
 *
 * Missing keys fail closed.
 */

const VALIDATION_OPERATION_KEYS =
    Object.freeze({
        [COUPON_CONTROLLER_OPERATIONS.APPLY]:
            'APPLY',

        [COUPON_CONTROLLER_OPERATIONS.REMOVE]:
            'REMOVE',

        [COUPON_CONTROLLER_OPERATIONS.VALIDATE]:
            'VALIDATE',
    });

/* =========================================================
   2. CONTROLLER ERROR CODES
========================================================= */

export const COUPON_CONTROLLER_ERROR_CODES =
    Object.freeze({
        INVALID_VALIDATED_REQUEST:
            'INVALID_VALIDATED_COUPON_REQUEST',

        INVALID_VALIDATION_OPERATION:
            'INVALID_COUPON_VALIDATION_OPERATION',

        VALIDATION_CONTRACT_UNAVAILABLE:
            'COUPON_VALIDATION_CONTRACT_UNAVAILABLE',

        INVALID_SERVICE_RESPONSE:
            'INVALID_COUPON_SERVICE_RESPONSE',

        INVALID_CART_RESPONSE:
            'INVALID_COUPON_CART_RESPONSE',

        INVALID_ELIGIBILITY_RESPONSE:
            'INVALID_COUPON_ELIGIBILITY_RESPONSE',

        INVALID_MONETARY_RESPONSE:
            'INVALID_COUPON_MONETARY_RESPONSE',

        INVALID_CURRENCY_RESPONSE:
            'INVALID_COUPON_CURRENCY_RESPONSE',

        UNEXPECTED_MUTATION_RESPONSE:
            'UNEXPECTED_COUPON_MUTATION_RESPONSE',

        PRIVATE_DATA_IN_RESPONSE:
            'PRIVATE_COUPON_DATA_IN_RESPONSE',
    });

/* =========================================================
   3. CONTROLLER ERROR CLASS
========================================================= */

export class CouponControllerError
    extends ApiError {
    constructor(
        message =
        'The coupon request could not be completed.',

        code =
        COUPON_CONTROLLER_ERROR_CODES
            .INVALID_SERVICE_RESPONSE,

        statusCode = 500,
    ) {
        super(
            statusCode,

            message,

            {
                code,

                isOperational:
                    statusCode === 503
                    || statusCode < 500,

                expose:
                    statusCode === 503
                    || statusCode < 500,
            },
        );

        this.name =
            'CouponControllerError';
    }
}

/* =========================================================
   4. GENERAL RESPONSE HELPERS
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

    code =
    COUPON_CONTROLLER_ERROR_CODES
        .INVALID_SERVICE_RESPONSE,
) {
    if (!isObject(value)) {
        throw new CouponControllerError(
            'The coupon service returned an invalid result.',

            code,
        );
    }

    return value;
}

function requireString(
    value,

    {
        maximumLength = 1000,
    } = {},
) {
    if (
        typeof value !== 'string'

        || value.trim().length === 0

        || value.length > maximumLength
    ) {
        throw new CouponControllerError(
            'The coupon service returned invalid text.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,
        );
    }

    return value;
}

function requireBoolean(value) {
    if (typeof value !== 'boolean') {
        throw new CouponControllerError(
            'The coupon service returned an invalid eligibility result.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_ELIGIBILITY_RESPONSE,
        );
    }

    return value;
}

/* =========================================================
   5. PRIVATE RESPONSE HEADERS

   Apply before validation and service execution
   when used as route middleware.

   Also applied defensively inside each handler.
========================================================= */

function applyCouponResponseHeaders(res) {
    res.setHeader(
        'Cache-Control',

        'private, no-store, no-cache, must-revalidate, max-age=0',
    );

    res.setHeader(
        'Pragma',

        'no-cache',
    );

    res.setHeader(
        'Expires',

        '0',
    );

    /*
     * Preserve existing Vary headers.
     *
     * Do not overwrite CORS or compression
     * middleware response variations.
     */

    res.vary('Cookie');

    res.vary('Authorization');
}

export function couponResponseHeaders(
    req,

    res,

    next,
) {
    try {
        applyCouponResponseHeaders(
            res,
        );

        return next();
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   6. VALIDATION OPERATION RESOLUTION

   Do not silently substitute a controller
   operation identifier for an unknown
   validation operation identifier.
========================================================= */

export function resolveCouponValidationOperation(
    controllerOperation,
) {
    const validationKey =
        VALIDATION_OPERATION_KEYS[
            controllerOperation
        ];

    if (!validationKey) {
        throw new CouponControllerError(
            'The coupon controller operation is invalid.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_VALIDATION_OPERATION,
        );
    }

    const operations =
        couponsValidation
            .COUPON_VALIDATION_OPERATIONS;

    const operation =
        operations?.[validationKey];

    if (
        typeof operation !== 'string'

        || operation.length === 0
    ) {
        throw new CouponControllerError(
            'The coupon validation integration is unavailable.',

            COUPON_CONTROLLER_ERROR_CODES
                .VALIDATION_CONTRACT_UNAVAILABLE,

            503,
        );
    }

    return operation;
}

/* =========================================================
   7. VALIDATION CONTRACT VERIFICATION

   Intended to be called during route registration
   after the exact validation exports have
   been reconciled.
========================================================= */

export function assertCouponControllerCompatibility() {
    const accessor =
        couponsValidation
            .requireValidatedCouponRequest;

    if (typeof accessor !== 'function') {
        throw new CouponControllerError(
            'The coupon validation accessor is unavailable.',

            COUPON_CONTROLLER_ERROR_CODES
                .VALIDATION_CONTRACT_UNAVAILABLE,

            503,
        );
    }

    const operations =
        Object.values(
            COUPON_CONTROLLER_OPERATIONS,
        ).map(
            resolveCouponValidationOperation,
        );

    if (
        new Set(operations).size
        !== operations.length
    ) {
        throw new CouponControllerError(
            'Coupon validation operations must be distinct.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_VALIDATION_OPERATION,
        );
    }

    return true;
}

/* =========================================================
   8. VALIDATED REQUEST ACCESS

   Expected request property:

   req.validatedCouponRequest = {
       operation,
       params,
       query,
       body
   };

   Never fall back to raw req.body.
========================================================= */

export function getValidatedCouponRequest(
    req,

    controllerOperation,
) {
    const operation =
        resolveCouponValidationOperation(
            controllerOperation,
        );

    const accessor =
        couponsValidation
            .requireValidatedCouponRequest;

    if (typeof accessor !== 'function') {
        throw new CouponControllerError(
            'The coupon request validation integration is unavailable.',

            COUPON_CONTROLLER_ERROR_CODES
                .VALIDATION_CONTRACT_UNAVAILABLE,

            503,
        );
    }

    const validated =
        accessor(
            req,

            operation,
        );

    if (
        !isObject(validated)

        || validated !== req.validatedCouponRequest

        || validated.operation !== operation

        || !isObject(validated.params)

        || !isObject(validated.query)

        || !isObject(validated.body)
    ) {
        throw new CouponControllerError(
            'The coupon request was not correctly validated.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_VALIDATED_REQUEST,
        );
    }

    return validated;
}

/* =========================================================
   9. VALIDATED BODY FIELD ENFORCEMENT

   Secondary defensive check.

   Full schema validation remains the
   responsibility of coupons.validation.js.
========================================================= */

function assertAllowedBodyFields(
    body,

    allowedFields,
) {
    const allowed =
        new Set(allowedFields);

    for (const key of Object.keys(body)) {
        if (!allowed.has(key)) {
            throw new CouponControllerError(
                'The validated coupon request contains unsupported fields.',

                COUPON_CONTROLLER_ERROR_CODES
                    .INVALID_VALIDATED_REQUEST,
            );
        }
    }

    return body;
}

function assertEmptyParamsAndQuery(
    validated,
) {
    if (
        Object.keys(validated.params).length > 0

        || Object.keys(validated.query).length > 0
    ) {
        throw new CouponControllerError(
            'The coupon request contains unexpected parameters.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_VALIDATED_REQUEST,
        );
    }
}

/* =========================================================
   10. VALIDATED APPLY REQUEST

   Accepted normalized body:

   {
       code: "WELCOME10"
   }
========================================================= */

export function getValidatedApplyCouponBody(
    req,
) {
    const validated =
        getValidatedCouponRequest(
            req,

            COUPON_CONTROLLER_OPERATIONS.APPLY,
        );

    assertEmptyParamsAndQuery(
        validated,
    );

    assertAllowedBodyFields(
        validated.body,

        ['code'],
    );

    return {
        code:
            couponsService.normalizeCouponCode(
                validated.body.code,
            ),
    };
}

/* =========================================================
   11. VALIDATED REMOVE REQUEST

   Expected normalized body:

   {}

   Removal must remain available when
   coupons are disabled.
========================================================= */

export function getValidatedRemoveCouponBody(
    req,
) {
    const validated =
        getValidatedCouponRequest(
            req,

            COUPON_CONTROLLER_OPERATIONS.REMOVE,
        );

    assertEmptyParamsAndQuery(
        validated,
    );

    assertAllowedBodyFields(
        validated.body,

        [],
    );

    return {};
}

/* =========================================================
   12. VALIDATED CHECKOUT COUPON REQUEST

   Expected normalized body:

   {
       cartId: "123",
       code: "WELCOME10"
   }

   No customer ID, guest ownership token,
   subtotal, discount or currency is accepted.
========================================================= */

export function getValidatedCheckoutCouponBody(
    req,
) {
    const validated =
        getValidatedCouponRequest(
            req,

            COUPON_CONTROLLER_OPERATIONS.VALIDATE,
        );

    assertEmptyParamsAndQuery(
        validated,
    );

    assertAllowedBodyFields(
        validated.body,

        [
            'cartId',

            'code',
        ],
    );

    return {
        cartId:
            couponsService
                .normalizeCouponIdentifier(
                    validated.body.cartId,
                ),

        code:
            couponsService
                .normalizeCouponCode(
                    validated.body.code,
                ),
    };
}

/* =========================================================
   13. PRIVATE DATA PROTECTION

   Existing Cart service already serializes
   public cart responses.

   Preserve that DTO rather than duplicating
   the complete Cart serializer here.

   Reject accidental private ownership data
   before sending the response.
========================================================= */

const PRIVATE_RESPONSE_FIELDS =
    new Set([
        'guesttoken',

        'guesttokenhash',

        'guestcarttoken',

        'guestcarttokenhash',

        'session',

        'sessionid',

        'sessiontoken',

        'sessionsecret',

        'sessiondata',

        'password',

        'passwordhash',

        'accesstoken',

        'refreshtoken',

        'authorization',

        'csrfsecret',

        'owner',

        'transaction',

        'repositoryinput',

        'rawrecord',

        'databaseerror',

        'stack',
    ]);

function normalizeResponseFieldName(
    value,
) {
    return value
        .replace(/[^a-zA-Z0-9]/g, '')
        .toLowerCase();
}

function assertNoPrivateResponseData(
    value,

    visited = new WeakSet(),
) {
    if (
        value === null

        || typeof value !== 'object'
    ) {
        return;
    }

    if (visited.has(value)) {
        throw new CouponControllerError(
            'The coupon response contains circular data.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,
        );
    }

    visited.add(value);

    if (Array.isArray(value)) {
        for (const item of value) {
            assertNoPrivateResponseData(
                item,

                visited,
            );
        }

        visited.delete(value);

        return;
    }

    for (
        const [key, child] of Object.entries(value)
    ) {
        const normalizedKey =
            normalizeResponseFieldName(
                key,
            );

        if (
            PRIVATE_RESPONSE_FIELDS.has(
                normalizedKey,
            )
        ) {
            throw new CouponControllerError(
                'The coupon response contains private internal data.',

                COUPON_CONTROLLER_ERROR_CODES
                    .PRIVATE_DATA_IN_RESPONSE,
            );
        }

        assertNoPrivateResponseData(
            child,

            visited,
        );
    }

    visited.delete(value);
}

/* =========================================================
   14. MONETARY RESPONSE NORMALIZATION

   This verifies already calculated values.

   It does not calculate coupon eligibility
   or replace authoritative repository pricing.
========================================================= */

const MAX_MONEY_MINOR_UNITS =
    999999999999;

function toResponseMinorUnits(
    value,
) {
    if (
        typeof value !== 'number'

        && typeof value !== 'string'
    ) {
        throw new CouponControllerError(
            'The coupon response contains an invalid monetary value.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_MONETARY_RESPONSE,
        );
    }

    const normalized =
        String(value);

    if (
        !/^\d{1,10}(?:\.\d{1,2})?$/.test(
            normalized,
        )
    ) {
        throw new CouponControllerError(
            'The coupon response contains an invalid monetary value.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_MONETARY_RESPONSE,
        );
    }

    const [
        whole,

        fraction = '',
    ] = normalized.split('.');

    const minorUnits =
        Number(whole) * 100

        + Number(
            fraction.padEnd(2, '0'),
        );

    if (
        !Number.isSafeInteger(minorUnits)

        || minorUnits < 0

        || minorUnits > MAX_MONEY_MINOR_UNITS
    ) {
        throw new CouponControllerError(
            'The coupon monetary value is outside the supported range.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_MONETARY_RESPONSE,
        );
    }

    return minorUnits;
}

function toPublicMoney(
    minorUnits,
) {
    return minorUnits / 100;
}

/* =========================================================
   15. CURRENCY RESPONSE NORMALIZATION
========================================================= */

function serializeCurrency(
    value,
) {
    if (
        typeof value !== 'string'

        || !/^[A-Z]{3}$/.test(value)
    ) {
        throw new CouponControllerError(
            'The coupon response contains an invalid currency.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_CURRENCY_RESPONSE,
        );
    }

    return value;
}

/* =========================================================
   16. OPTIONAL RESPONSE DATE
========================================================= */

function serializeOptionalDate(
    value,
) {
    if (
        value === undefined

        || value === null
    ) {
        return null;
    }

    if (
        typeof value !== 'string'

        && !(value instanceof Date)
    ) {
        throw new CouponControllerError(
            'The coupon response contains an invalid date.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,
        );
    }

    const date =
        new Date(value);

    if (
        Number.isNaN(
            date.getTime(),
        )
    ) {
        throw new CouponControllerError(
            'The coupon response contains an invalid date.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_SERVICE_RESPONSE,
        );
    }

    return date.toISOString();
}

/* =========================================================
   17. COUPON MUTATION PROTECTION

   Cart coupon selection is permitted.

   Redemption, usage reservation and reversal
   are not permitted through these handlers.
========================================================= */

function assertNoRedemptionMutation(
    result,
) {
    const forbiddenFlags = [
        'redeemed',

        'usageReserved',

        'usageCountChanged',

        'redemptionExecuted',

        'reversalExecuted',

        'orderCreated',
    ];

    for (const field of forbiddenFlags) {
        if (
            result[field] !== undefined

            && result[field] !== false
        ) {
            throw new CouponControllerError(
                'The coupon service returned an unexpected mutation result.',

                COUPON_CONTROLLER_ERROR_CODES
                    .UNEXPECTED_MUTATION_RESPONSE,
            );
        }
    }
}

/* =========================================================
   18. CART MUTATION RESPONSE SERIALIZATION

   Preserve the existing frontend-compatible
   Cart DTO and mutation response envelope.

   Do not reconstruct cart items, totals,
   inventory issues or checkout eligibility.
========================================================= */

export function serializeCouponCartMutation(
    result,
) {
    requireObject(
        result,

        COUPON_CONTROLLER_ERROR_CODES
            .INVALID_CART_RESPONSE,
    );

    const cart =
        requireObject(
            result.cart,

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_CART_RESPONSE,
        );

    assertNoRedemptionMutation(
        result,
    );

    assertNoRedemptionMutation(
        cart,
    );

    const message =
        requireString(
            result.message,

            {
                maximumLength: 1000,
            },
        );

    const warnings =
        result.warnings ?? [];

    if (!Array.isArray(warnings)) {
        throw new CouponControllerError(
            'The coupon service returned invalid cart warnings.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_CART_RESPONSE,
        );
    }

    const response = {
        cart,

        message,

        warnings,
    };

    /*
     * Cart is an existing public DTO.
     *
     * The recursive inspection is an additional
     * defense against accidental ownership
     * credential exposure.
     */

    assertNoPrivateResponseData(
        response,
    );

    return response;
}

/* =========================================================
   19. SAFE COUPON REJECTION MESSAGES

   Do not expose arbitrary database errors
   or internal repository messages.
========================================================= */

const PUBLIC_COUPON_REJECTIONS =
    Object.freeze({
        COUPON_UNAVAILABLE:
            'This coupon is unavailable.',

        COUPON_NOT_FOUND:
            'This coupon is unavailable.',

        COUPON_INACTIVE:
            'This coupon is unavailable.',

        COUPON_NOT_STARTED:
            'This coupon is not currently available.',

        COUPON_EXPIRED:
            'This coupon has expired.',

        COUPON_MINIMUM_NOT_MET:
            'Your shopping cart does not meet the minimum purchase requirement.',

        COUPON_USAGE_LIMIT_REACHED:
            'This coupon has reached its usage limit.',

        COUPON_CURRENCY_MISMATCH:
            'This coupon cannot be used with the shopping cart currency.',

        CART_EMPTY:
            'Add eligible items to your shopping cart before using a coupon.',
    });

function normalizePublicRejectionReason(
    reason,
) {
    if (
        typeof reason !== 'string'

        || !Object.prototype.hasOwnProperty.call(
            PUBLIC_COUPON_REJECTIONS,

            reason,
        )
    ) {
        throw new CouponControllerError(
            'The coupon service returned an unsupported rejection reason.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_ELIGIBILITY_RESPONSE,
        );
    }

    if (
        [
            'COUPON_NOT_FOUND',

            'COUPON_INACTIVE',

            'COUPON_NOT_STARTED',
        ].includes(reason)
    ) {
        return 'COUPON_UNAVAILABLE';
    }

    return reason;
}

/* =========================================================
   20. CHECKOUT ELIGIBILITY SERIALIZATION

   Only approved public fields are returned.

   Eligibility validation never:
   - Applies a coupon
   - Reserves coupon usage
   - Redeems a coupon
   - Creates an order
   - Verifies final order pricing
========================================================= */

export function serializeCheckoutCouponValidation(
    result,

    requestedCode,
) {
    requireObject(
        result,

        COUPON_CONTROLLER_ERROR_CODES
            .INVALID_ELIGIBILITY_RESPONSE,
    );

    assertNoRedemptionMutation(
        result,
    );

    if (
        result.applied !== false

        || result.redeemed !== false

        || result.usageReserved !== false

        || result.isPreview !== true

        || result.finalOrderPricingVerified !== false

        || result.isMock !== false
    ) {
        throw new CouponControllerError(
            'Coupon validation returned an unexpected operation result.',

            COUPON_CONTROLLER_ERROR_CODES
                .UNEXPECTED_MUTATION_RESPONSE,
        );
    }

    const code =
        couponsService.normalizeCouponCode(
            result.code,
        );

    const expectedCode =
        couponsService.normalizeCouponCode(
            requestedCode,
        );

    if (code !== expectedCode) {
        throw new CouponControllerError(
            'The coupon response does not match the requested code.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_ELIGIBILITY_RESPONSE,
        );
    }

    const valid =
        requireBoolean(
            result.valid,
        );

    if (result.eligible !== valid) {
        throw new CouponControllerError(
            'The coupon eligibility response is inconsistent.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_ELIGIBILITY_RESPONSE,
        );
    }

    const currency =
        serializeCurrency(
            result.currency,
        );

    const discountMinorUnits =
        toResponseMinorUnits(
            result.discount,
        );

    const discountAmountMinorUnits =
        toResponseMinorUnits(
            result.discountAmount,
        );

    if (
        discountMinorUnits
        !== discountAmountMinorUnits
    ) {
        throw new CouponControllerError(
            'The coupon discount response is inconsistent.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_MONETARY_RESPONSE,
        );
    }

    /*
     * Recognized eligibility rejection.
     *
     * Return HTTP 200 with valid:false.
     * Authentication, validation and system
     * errors remain ordinary API errors.
     */

    if (!valid) {
        if (discountMinorUnits !== 0) {
            throw new CouponControllerError(
                'An ineligible coupon cannot return a discount.',

                COUPON_CONTROLLER_ERROR_CODES
                    .INVALID_MONETARY_RESPONSE,
            );
        }

        const reason =
            normalizePublicRejectionReason(
                result.reason,
            );

        return {
            code,

            valid: false,

            eligible: false,

            discount: 0,

            discountAmount: 0,

            currency,

            reason,

            message:
                PUBLIC_COUPON_REJECTIONS[
                    reason
                ],

            applied: false,

            redeemed: false,

            usageReserved: false,

            isPreview: true,

            finalOrderPricingVerified: false,

            isMock: false,
        };
    }

    /*
     * Eligible coupon.
     *
     * Verify the service's authoritative
     * monetary result without recalculating
     * the coupon discount.
     */

    if (
        result.authoritativePricingVerified
        !== true
    ) {
        throw new CouponControllerError(
            'Authoritative coupon pricing has not been verified.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_ELIGIBILITY_RESPONSE,
        );
    }

    if (
        result.reason !== null

        && result.reason !== undefined
    ) {
        throw new CouponControllerError(
            'An eligible coupon cannot contain a rejection reason.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_ELIGIBILITY_RESPONSE,
        );
    }

    const subtotalMinorUnits =
        toResponseMinorUnits(
            result.subtotal,
        );

    const discountedSubtotalMinorUnits =
        toResponseMinorUnits(
            result.discountedSubtotal,
        );

    if (
        subtotalMinorUnits === 0

        || discountMinorUnits > subtotalMinorUnits

        || discountedSubtotalMinorUnits
        !== (
            subtotalMinorUnits
            - discountMinorUnits
        )
    ) {
        throw new CouponControllerError(
            'The authoritative coupon totals are inconsistent.',

            COUPON_CONTROLLER_ERROR_CODES
                .INVALID_MONETARY_RESPONSE,
        );
    }

    const validatedAt =
        serializeOptionalDate(
            result.validatedAt,
        );

    const response = {
        code,

        valid: true,

        eligible: true,

        discount:
            toPublicMoney(
                discountMinorUnits,
            ),

        discountAmount:
            toPublicMoney(
                discountMinorUnits,
            ),

        subtotal:
            toPublicMoney(
                subtotalMinorUnits,
            ),

        discountedSubtotal:
            toPublicMoney(
                discountedSubtotalMinorUnits,
            ),

        currency,

        reason: null,

        message:
            'The coupon is eligible for this shopping cart.',

        applied: false,

        redeemed: false,

        usageReserved: false,

        authoritativePricingVerified: true,

        finalOrderPricingVerified: false,

        isPreview: true,

        isMock: false,
    };

    if (validatedAt !== null) {
        response.validatedAt =
            validatedAt;
    }

    return response;
}

/* =========================================================
   21. SERVICE CONTRACT RESOLUTION

   Missing service functions must fail closed.
========================================================= */

function requireCouponServiceFunction(
    functionName,
) {
    const handler =
        couponsService[functionName];

    if (typeof handler !== 'function') {
        throw new CouponControllerError(
            'The requested coupon service is unavailable.',

            COUPON_CONTROLLER_ERROR_CODES
                .VALIDATION_CONTRACT_UNAVAILABLE,

            503,
        );
    }

    return handler;
}

/* =========================================================
   22. APPLY COUPON CONTROLLER

   POST /cart/coupon

   Ownership:
   Existing Cart service resolves the
   authenticated customer or guest session.

   Returns:
   HTTP 200 with the updated cart.

   Does not consume coupon usage.
========================================================= */

export async function applyCartCouponController(
    req,

    res,

    next,
) {
    try {
        applyCouponResponseHeaders(
            res,
        );

        const body =
            getValidatedApplyCouponBody(
                req,
            );

        const applyCoupon =
            requireCouponServiceFunction(
                'applyCartCoupon',
            );

        const result =
            await applyCoupon(
                req,

                body,
            );

        const response =
            serializeCouponCartMutation(
                result,
            );

        return sendOk(
            res,

            response,
        );
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   23. REMOVE COUPON CONTROLLER

   DELETE /cart/coupon

   Ownership:
   Existing Cart service resolves the
   authenticated customer or guest session.

   Returns:
   HTTP 200 with the updated cart.

   Important:
   Do not enforce couponsConfig.enabled here.

   A previously selected coupon must remain
   removable when coupons are disabled.
========================================================= */

export async function removeCartCouponController(
    req,

    res,

    next,
) {
    try {
        applyCouponResponseHeaders(
            res,
        );

        const body =
            getValidatedRemoveCouponBody(
                req,
            );

        const removeCoupon =
            requireCouponServiceFunction(
                'removeCartCoupon',
            );

        const result =
            await removeCoupon(
                req,

                body,
            );

        const response =
            serializeCouponCartMutation(
                result,
            );

        return sendOk(
            res,

            response,
        );
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   24. CHECKOUT COUPON VALIDATION CONTROLLER

   POST /checkout/coupons/validate

   Ownership:
   Existing Checkout service resolves the
   customer or guest cart and verifies access.

   Returns:
   HTTP 200 with valid:true or valid:false.

   No cart mutation.
   No coupon redemption.
   No usage reservation.
========================================================= */

export async function validateCheckoutCouponController(
    req,

    res,

    next,
) {
    try {
        applyCouponResponseHeaders(
            res,
        );

        const body =
            getValidatedCheckoutCouponBody(
                req,
            );

        const validateCoupon =
            requireCouponServiceFunction(
                'validateCoupon',
            );

        const result =
            await validateCoupon(
                req,

                body,
            );

        const response =
            serializeCheckoutCouponValidation(
                result,

                body.code,
            );

        assertNoPrivateResponseData(
            response,
        );

        return sendOk(
            res,

            response,
        );
    } catch (error) {
        return next(error);
    }
}

/* =========================================================
   25. CONTROLLER ALIASES

   Compatibility names for future route integration.

   These aliases do not register endpoints.
========================================================= */

export const applyCouponController =
    applyCartCouponController;

export const removeCouponController =
    removeCartCouponController;

export const validateCouponController =
    validateCheckoutCouponController;

/* =========================================================
   26. DEFAULT CONTROLLER EXPORT

   Only the existing supported HTTP operations
   are included.

   Intentionally excluded:
   - Public coupon lookup
   - Public coupon listing
   - Coupon administration
   - Arbitrary discount calculation
   - Transaction preparation
   - Redemption
   - Reversal
   - Payment-driven coupon mutations
========================================================= */

const couponsController =
    Object.freeze({
        COUPON_CONTROLLER_OPERATIONS,

        COUPON_CONTROLLER_ERROR_CODES,

        couponResponseHeaders,

        assertCouponControllerCompatibility,

        applyCartCouponController,

        removeCartCouponController,

        validateCheckoutCouponController,

        applyCouponController,

        removeCouponController,

        validateCouponController,
    });

export default couponsController;
