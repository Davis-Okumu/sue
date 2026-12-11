import { z } from 'zod';

import {
    couponsConfig,
    cartConfig,
    checkoutConfig,
} from '../../config/env.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    parseInternalCartOwner,
} from '../cart/cart.validation.js';

import * as repository from './coupons.repository.js';

/* =========================================================
   SUE — COUPONS VALIDATION

   File:
   src/modules/coupons/coupons.validation.js

   Responsibilities:
   - Strict coupon request validation
   - Coupon code normalization
   - Identifier validation
   - Monetary amount validation
   - Currency normalization
   - Trusted cart ownership validation
   - Authoritative cart validation adapters
   - Internal eligibility calculation validation
   - Transaction preparation validation
   - Redemption integration guards
   - Reversal integration guards
   - Express validation middleware

   Security:
   Public requests must never supply authoritative
   discounts, coupon database records, ownership
   credentials, transaction objects or redemption
   instructions.

   Final coupon redemption remains exclusively
   within the Checkout order creation transaction.
========================================================= */

/* =========================================================
   1. VALIDATION LIMITS
========================================================= */

export const COUPON_VALIDATION_LIMITS =
    Object.freeze({
        MIN_CODE_LENGTH:
            repository.COUPON_REPOSITORY_LIMITS
                .MIN_CODE_LENGTH,

        MAX_CODE_LENGTH:
            repository.COUPON_REPOSITORY_LIMITS
                .MAX_CODE_LENGTH,

        DATABASE_MAX_CODE_LENGTH:
            repository.COUPON_REPOSITORY_LIMITS
                .DATABASE_MAX_CODE_LENGTH,

        MAX_UNSIGNED_BIGINT:
            repository.COUPON_REPOSITORY_LIMITS
                .MAX_UNSIGNED_BIGINT,

        MAX_UNSIGNED_INT:
            repository.COUPON_REPOSITORY_LIMITS
                .MAX_UNSIGNED_INT,

        MAX_MONEY_MINOR_UNITS:
            repository.COUPON_REPOSITORY_LIMITS
                .MAX_MONEY_MINOR_UNITS,

        MAX_DESCRIPTION_LENGTH:
            repository.COUPON_REPOSITORY_LIMITS
                .MAX_DESCRIPTION_LENGTH,

        MIN_PERCENTAGE_BASIS_POINTS:
            repository.COUPON_REPOSITORY_LIMITS
                .MIN_PERCENTAGE_BASIS_POINTS,

        MAX_PERCENTAGE_BASIS_POINTS:
            repository.COUPON_REPOSITORY_LIMITS
                .MAX_PERCENTAGE_BASIS_POINTS,

        DEFAULT_CURRENCY:
            repository.COUPON_REPOSITORY_LIMITS
                .DEFAULT_CURRENCY,
    });

/* =========================================================
   2. VALIDATION ERROR CODES
========================================================= */

export const COUPON_VALIDATION_ERROR_CODES =
    Object.freeze({
        VALIDATION_FAILED:
            'COUPON_VALIDATION_FAILED',

        INVALID_COUPON_CODE:
            'INVALID_COUPON_CODE',

        INVALID_IDENTIFIER:
            'INVALID_IDENTIFIER',

        INVALID_AMOUNT:
            'INVALID_COUPON_AMOUNT',

        INVALID_CURRENCY:
            'INVALID_COUPON_CURRENCY',

        INVALID_DISCOUNT:
            'INVALID_COUPON_DISCOUNT',

        INVALID_COUPON_RECORD:
            'INVALID_COUPON_RECORD',

        INVALID_CART_CONTEXT:
            'INVALID_COUPON_CART_CONTEXT',

        INVALID_TRANSACTION:
            'INVALID_COUPON_TRANSACTION',

        INVALID_REQUEST:
            'INVALID_COUPON_REQUEST',

        INVALID_VALIDATED_REQUEST:
            'INVALID_VALIDATED_COUPON_REQUEST',

        CART_NOT_FOUND:
            'CART_NOT_FOUND',

        CART_CONTEXT_REQUIRED:
            'COUPON_CART_CONTEXT_REQUIRED',

        CART_CONTEXT_MISMATCH:
            'COUPON_CART_CONTEXT_MISMATCH',

        COUPONS_DISABLED:
            'COUPONS_DISABLED',

        CART_DISABLED:
            'CART_DISABLED',

        CHECKOUT_DISABLED:
            'CHECKOUT_DISABLED',

        REDEMPTION_UNAVAILABLE:
            'COUPON_REDEMPTION_UNAVAILABLE',

        DIRECT_REDEMPTION_UNSUPPORTED:
            'COUPON_DIRECT_REDEMPTION_UNSUPPORTED',

        REVERSAL_UNAVAILABLE:
            'COUPON_REVERSAL_UNAVAILABLE',

        MAXIMUM_DISCOUNT_UNSUPPORTED:
            'COUPON_MAXIMUM_DISCOUNT_UNSUPPORTED',

        CUSTOMER_RESTRICTIONS_UNSUPPORTED:
            'COUPON_CUSTOMER_RESTRICTIONS_UNSUPPORTED',
    });

/* =========================================================
   3. VALIDATION OPERATIONS

   Public operations correspond to existing
   Cart and Checkout functionality.

   These identifiers do not establish
   additional public API routes.
========================================================= */

export const COUPON_VALIDATION_OPERATIONS =
    Object.freeze({
        CONFIG:
            'couponConfig',

        LOOKUP:
            'couponLookup',

        APPLY:
            'applyCartCoupon',

        REMOVE:
            'removeCartCoupon',

        VALIDATE:
            'validateCoupon',

        INTERNAL_ELIGIBILITY:
            'internalCouponEligibility',

        INTERNAL_DISCOUNT:
            'internalCouponDiscount',

        INTERNAL_PREVIEW:
            'internalCouponPreview',

        INTERNAL_LOCK:
            'internalCouponLock',

        INTERNAL_PREPARATION:
            'internalCouponPreparation',

        INTERNAL_REDEMPTION:
            'internalCouponRedemption',

        INTERNAL_REVERSAL:
            'internalCouponReversal',
    });

/* =========================================================
   4. VALIDATION ERROR CLASS
========================================================= */

export class CouponValidationError
    extends ApiError {
    constructor(
        message =
        'The coupon request is invalid.',

        code =
        COUPON_VALIDATION_ERROR_CODES
            .VALIDATION_FAILED,

        details = [],

        statusCode = 422,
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
            'CouponValidationError';
    }
}

/* =========================================================
   5. ERROR FACTORY
========================================================= */

function createValidationError(
    message,

    code,

    details = [],

    statusCode = 422,
) {
    return new CouponValidationError(
        message,

        code,

        details,

        statusCode,
    );
}

/* =========================================================
   6. GENERAL OBJECT HELPERS
========================================================= */

function isObject(value) {
    return (
        value !== null

        && typeof value === 'object'

        && !Array.isArray(value)
    );
}

function isPlainObject(value) {
    if (!isObject(value)) {
        return false;
    }

    const prototype =
        Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype

        || prototype === null
    );
}

/* =========================================================
   7. ZOD ISSUE SERIALIZATION

   Do not include submitted values.

   In particular, never expose guest
   ownership tokens or transaction data.
========================================================= */

function serializeValidationIssues(
    issues,

    location = null,
) {
    return issues.map((issue) => ({
        field:
            [
                location,

                ...issue.path.map(
                    (part) => String(part),
                ),
            ]
                .filter(Boolean)
                .join('.') || 'request',

        code:
            issue.code,

        message:
            issue.code === 'unrecognized_keys'

                ? 'Unexpected fields are not permitted.'

                : issue.message,
    }));
}

/* =========================================================
   8. CENTRAL SCHEMA PARSER
========================================================= */

export function parseCouponSchema(
    schema,

    value,

    {
        message =
        'The coupon request is invalid.',

        code =
        COUPON_VALIDATION_ERROR_CODES
            .VALIDATION_FAILED,

        location = null,

        statusCode = 422,
    } = {},
) {
    const result =
        schema.safeParse(value);

    if (!result.success) {
        throw createValidationError(
            message,

            code,

            serializeValidationIssues(
                result.error.issues,

                location,
            ),

            statusCode,
        );
    }

    return result.data;
}

/* =========================================================
   9. REPOSITORY NORMALIZATION ADAPTER

   Reuse repository normalization rules
   instead of maintaining duplicate
   monetary and identifier logic.
========================================================= */

function createRepositoryNormalizationSchema(
    normalizer,

    message,
) {
    return z.unknown().transform(
        (value, context) => {
            try {
                return normalizer(value);
            } catch (error) {
                if (
                    !(
                        error instanceof
                        repository.CouponRepositoryError
                    )
                ) {
                    throw error;
                }

                context.addIssue({
                    code: 'custom',

                    message,
                });

                return z.NEVER;
            }
        },
    );
}

/* =========================================================
   10. COUPON CODE SCHEMA

   Matches the existing frontend format:

   /^[A-Z0-9_-]{2,50}$/

   The repository additionally enforces
   the configured maximum length.
========================================================= */

export const couponCodeSchema =
    createRepositoryNormalizationSchema(
        repository.normalizeCouponCode,

        'Enter a valid coupon code.',
    );

/* =========================================================
   11. OPTIONAL COUPON CODE

   Undefined, null and blank strings
   normalize to null.

   Used only for optional internal
   Checkout coupon selections.
========================================================= */

export const optionalCouponCodeSchema =
    createRepositoryNormalizationSchema(
        repository.normalizeOptionalCouponCode,

        'The coupon code is invalid.',
    );

/* =========================================================
   12. IDENTIFIER SCHEMAS

   Preserve BIGINT values as strings.

   Reject unsafe JavaScript numbers,
   negative identifiers and zero.
========================================================= */

export const couponIdentifierSchema =
    createRepositoryNormalizationSchema(
        repository.normalizeCouponId,

        'A valid identifier is required.',
    );

export const couponIdSchema =
    couponIdentifierSchema;

export const couponCartIdSchema =
    couponIdentifierSchema;

export const couponOrderIdSchema =
    couponIdentifierSchema;

/* =========================================================
   13. CURRENCY SCHEMA
========================================================= */

export const couponCurrencySchema =
    createRepositoryNormalizationSchema(
        repository.normalizeCouponCurrency,

        'A valid three-letter currency code is required.',
    );

/* =========================================================
   14. INTEGER MINOR UNITS

   Monetary calculations use integer
   minor units.

   Numeric strings are not accepted here.

   Use couponMoneySchema when accepting
   a decimal monetary representation.
========================================================= */

export const couponMinorUnitsSchema =
    z.number()
        .int()
        .min(0)
        .max(
            COUPON_VALIDATION_LIMITS
                .MAX_MONEY_MINOR_UNITS,
        )
        .refine(
            Number.isSafeInteger,

            {
                message:
                    'The monetary amount exceeds the supported precision.',
            },
        );

/* =========================================================
   15. DECIMAL MONEY SCHEMA

   Input:
   "1250.50" or 1250.50

   Output:
   "1250.50"

   The repository performs exact
   conversion through integer minor units.
========================================================= */

export const couponMoneySchema =
    createRepositoryNormalizationSchema(
        (value) => {
            const minorUnits =
                repository.couponMoneyToMinorUnits(
                    value,
                );

            return repository
                .couponMinorUnitsToMoney(
                    minorUnits,
                );
        },

        'Enter a valid non-negative monetary amount with no more than two decimal places.',
    );

/* =========================================================
   16. POSITIVE MONEY SCHEMA
========================================================= */

export const positiveCouponMoneySchema =
    couponMoneySchema.refine(
        (value) =>
            repository.couponMoneyToMinorUnits(
                value,
            ) > 0,

        {
            message:
                'The discount must be greater than zero.',
        },
    );

/* =========================================================
   17. MONEY TO MINOR UNITS SCHEMA
========================================================= */

export const couponMoneyToMinorUnitsSchema =
    couponMoneySchema.transform(
        (value) =>
            repository.couponMoneyToMinorUnits(
                value,
            ),
    );

/* =========================================================
   18. PERCENTAGE DISCOUNT SCHEMA

   12.50 percent = 1250 basis points.

   The schema returns a normalized
   decimal string, not a fractional rate.
========================================================= */

export const couponPercentageSchema =
    positiveCouponMoneySchema.refine(
        (value) => {
            const basisPoints =
                repository.couponMoneyToMinorUnits(
                    value,
                );

            return (
                basisPoints >=
                COUPON_VALIDATION_LIMITS
                    .MIN_PERCENTAGE_BASIS_POINTS

                && basisPoints <=
                COUPON_VALIDATION_LIMITS
                    .MAX_PERCENTAGE_BASIS_POINTS
            );
        },

        {
            message:
                'Percentage discounts must be between 0.01 and 100.',
        },
    );

/* =========================================================
   19. DISCOUNT TYPE SCHEMA
========================================================= */

export const couponDiscountTypeSchema =
    z.enum(
        repository.COUPON_DISCOUNT_TYPE_VALUES,
    );

/* =========================================================
   20. DISCOUNT DEFINITION SCHEMA

   Internal validation only.

   No public coupon creation or
   administration endpoint is introduced.
========================================================= */

export const internalCouponDiscountDefinitionSchema =
    z.discriminatedUnion(
        'discountType',

        [
            z.object({
                discountType:
                    z.literal(
                        repository
                            .COUPON_DISCOUNT_TYPES
                            .PERCENTAGE,
                    ),

                discountValue:
                    couponPercentageSchema,
            }).strict(),

            z.object({
                discountType:
                    z.literal(
                        repository
                            .COUPON_DISCOUNT_TYPES
                            .FIXED,
                    ),

                discountValue:
                    positiveCouponMoneySchema,
            }).strict(),
        ],
    );

/* =========================================================
   21. USAGE LIMIT SCHEMAS
========================================================= */

export const couponUsageCountSchema =
    z.number()
        .int()
        .min(0)
        .max(
            COUPON_VALIDATION_LIMITS
                .MAX_UNSIGNED_INT,
        );

export const couponUsageLimitSchema =
    couponUsageCountSchema.nullable();

/* =========================================================
   22. DATE SCHEMA

   Accept Date objects or ISO timestamps
   with an explicit timezone.

   Avoid ambiguous local timestamps.
========================================================= */

export const couponDateSchema =
    z.union([
        z.date(),

        z.string().datetime({
            offset: true,
        }),
    ]).transform(
        (value, context) => {
            const date =
                value instanceof Date

                    ? value

                    : new Date(value);

            if (
                !Number.isFinite(
                    date.getTime(),
                )
            ) {
                context.addIssue({
                    code: 'custom',

                    message:
                        'A valid coupon timestamp is required.',
                });

                return z.NEVER;
            }

            return date.toISOString();
        },
    );

export const nullableCouponDateSchema =
    couponDateSchema.nullable();

/* =========================================================
   23. VALIDITY PERIOD SCHEMA
========================================================= */

export const internalCouponValidityPeriodSchema =
    z.object({
        startsAt:
            nullableCouponDateSchema,

        expiresAt:
            nullableCouponDateSchema,
    })
        .strict()
        .superRefine(
            (value, context) => {
                if (
                    value.startsAt !== null

                    && value.expiresAt !== null

                    && Date.parse(value.expiresAt)
                    <= Date.parse(value.startsAt)
                ) {
                    context.addIssue({
                        code: 'custom',

                        path: ['expiresAt'],

                        message:
                            'Coupon expiration must follow its start date.',
                    });
                }
            },
        );

/* =========================================================
   24. EMPTY REQUEST SCHEMAS
========================================================= */

export const emptyCouponParamsSchema =
    z.object({}).strict();

export const emptyCouponQuerySchema =
    z.object({}).strict();

export const emptyCouponBodySchema =
    z.object({}).strict();

/* =========================================================
   25. PUBLIC CART COUPON APPLICATION

   Existing endpoint:

   POST /cart/coupon

   Body:
   {
       code: "WELCOME10"
   }

   Cart identity is resolved from the
   authenticated customer or guest session.
========================================================= */

export const applyCouponBodySchema =
    z.object({
        code:
            couponCodeSchema,
    }).strict();

/* =========================================================
   26. PUBLIC CART COUPON REMOVAL

   Existing endpoint:

   DELETE /cart/coupon

   No coupon code or cart identifier
   is required.
========================================================= */

export const removeCouponBodySchema =
    emptyCouponBodySchema;

/* =========================================================
   27. PUBLIC CHECKOUT COUPON VALIDATION

   Existing endpoint:

   POST /checkout/coupons/validate

   Exact frontend request:
   {
       code: "WELCOME10",
       cartId: "123"
   }

   The supplied cart identifier is a
   selector only. It does not establish
   cart ownership.
========================================================= */

export const validateCouponBodySchema =
    z.object({
        code:
            couponCodeSchema,

        cartId:
            couponCartIdSchema,
    }).strict();

/* =========================================================
   28. COUPON CONFIGURATION QUERY

   Internal or future configuration use.

   No standalone frontend configuration
   endpoint is assumed.
========================================================= */

export const getCouponConfigQuerySchema =
    emptyCouponQuerySchema;

/* =========================================================
   29. INTERNAL COUPON LOOKUP

   Not a public coupon discovery endpoint.
========================================================= */

export const internalCouponLookupSchema =
    z.object({
        code:
            couponCodeSchema,
    }).strict();

/* =========================================================
   30. PUBLIC REQUEST SCHEMAS
========================================================= */

export const applyCouponRequestSchema =
    z.object({
        params:
            emptyCouponParamsSchema,

        query:
            emptyCouponQuerySchema,

        body:
            applyCouponBodySchema,
    }).strict();

export const removeCouponRequestSchema =
    z.object({
        params:
            emptyCouponParamsSchema,

        query:
            emptyCouponQuerySchema,

        body:
            removeCouponBodySchema,
    }).strict();

export const validateCouponRequestSchema =
    z.object({
        params:
            emptyCouponParamsSchema,

        query:
            emptyCouponQuerySchema,

        body:
            validateCouponBodySchema,
    }).strict();

/* =========================================================
   31. PUBLIC REQUEST EXTRACTION

   Do not parse the entire Express
   request object.

   Headers, cookies and session data
   remain outside the public body schema.
========================================================= */

function extractCouponRequest(request) {
    if (!isObject(request)) {
        throw createValidationError(
            'A valid coupon request is required.',

            COUPON_VALIDATION_ERROR_CODES
                .INVALID_REQUEST,
        );
    }

    return {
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
}

/* =========================================================
   32. REQUEST PARSER
========================================================= */

export function parseCouponRequest(
    schema,

    request,
) {
    return parseCouponSchema(
        schema,

        extractCouponRequest(
            request,
        ),

        {
            message:
                'The coupon request contains invalid or unsupported fields.',

            code:
                COUPON_VALIDATION_ERROR_CODES
                    .INVALID_REQUEST,
        },
    );
}

/* =========================================================
   33. INDIVIDUAL PUBLIC BODY PARSERS
========================================================= */

export function parseApplyCouponBody(
    body,
) {
    return parseCouponSchema(
        applyCouponBodySchema,

        body,

        {
            message:
                'Enter a valid coupon code.',

            code:
                COUPON_VALIDATION_ERROR_CODES
                    .INVALID_COUPON_CODE,

            location:
                'body',
        },
    );
}

export function parseRemoveCouponBody(
    body = {},
) {
    return parseCouponSchema(
        removeCouponBodySchema,

        body,

        {
            location:
                'body',
        },
    );
}

export function parseValidateCouponBody(
    body,
) {
    return parseCouponSchema(
        validateCouponBodySchema,

        body,

        {
            message:
                'A valid coupon code and shopping cart identifier are required.',

            location:
                'body',
        },
    );
}

/* =========================================================
   34. PUBLIC REQUEST PARSERS
========================================================= */

export function parseApplyCouponRequest(
    request,
) {
    return parseCouponRequest(
        applyCouponRequestSchema,

        request,
    );
}

export function parseRemoveCouponRequest(
    request,
) {
    return parseCouponRequest(
        removeCouponRequestSchema,

        request,
    );
}

export function parseValidateCouponRequest(
    request,
) {
    return parseCouponRequest(
        validateCouponRequestSchema,

        request,
    );
}

/* =========================================================
   35. CONFIGURATION AND LOOKUP PARSERS
========================================================= */

export function parseCouponConfigQuery(
    query = {},
) {
    return parseCouponSchema(
        getCouponConfigQuerySchema,

        query,

        {
            location:
                'query',
        },
    );
}

export function parseInternalCouponLookup(
    input,
) {
    return parseCouponSchema(
        internalCouponLookupSchema,

        input,
    );
}

/* =========================================================
   36. COUPON FEATURE GUARD
========================================================= */

export function assertCouponValidationEnabled() {
    return repository.assertCouponsEnabled();
}

/* =========================================================
   37. CART INTEGRATION GUARD
========================================================= */

export function assertCouponCartIntegrationEnabled() {
    if (
        cartConfig.enabled !== true

        || cartConfig.serverSyncEnabled !== true
    ) {
        throw createValidationError(
            'Server shopping cart operations are currently unavailable.',

            COUPON_VALIDATION_ERROR_CODES
                .CART_DISABLED,

            [],

            503,
        );
    }

    return true;
}

/* =========================================================
   38. CHECKOUT INTEGRATION GUARD
========================================================= */

export function assertCouponCheckoutIntegrationEnabled() {
    assertCouponValidationEnabled();

    assertCouponCartIntegrationEnabled();

    if (
        checkoutConfig.enabled !== true
    ) {
        throw createValidationError(
            'Checkout is currently unavailable.',

            COUPON_VALIDATION_ERROR_CODES
                .CHECKOUT_DISABLED,

            [],

            503,
        );
    }

    return true;
}

/* =========================================================
   39. TRUSTED CART OWNER VALIDATION

   Reuse the existing Cart validation
   implementation.

   This validates ownership structure,
   not authentication or authorization.

   The owner must originate from
   Cart service context resolution.

   Never pass req.body.owner here.
========================================================= */

export function validateTrustedCouponCartOwner(
    owner,
) {
    if (!isPlainObject(owner)) {
        throw createValidationError(
            'A trusted shopping cart ownership context is required.',

            COUPON_VALIDATION_ERROR_CODES
                .INVALID_CART_CONTEXT,

            [],

            401,
        );
    }

    try {
        return parseInternalCartOwner(
            owner,
        );
    } catch {
        throw createValidationError(
            'The shopping cart ownership context is invalid.',

            COUPON_VALIDATION_ERROR_CODES
                .INVALID_CART_CONTEXT,

            [],

            401,
        );
    }
}

/* =========================================================
   40. TRUSTED CART OWNER SCHEMA

   Internal use only.
========================================================= */

export const trustedCouponCartOwnerSchema =
    z.unknown().transform(
        (value, context) => {
            try {
                return validateTrustedCouponCartOwner(
                    value,
                );
            } catch (error) {
                if (
                    !(
                        error instanceof
                        CouponValidationError
                    )
                ) {
                    throw error;
                }

                context.addIssue({
                    code: 'custom',

                    message:
                        'The internal cart ownership context is invalid.',
                });

                return z.NEVER;
            }
        },
    );

/* =========================================================
   41. TRUSTED CART CONTEXT SCHEMA

   Exact normalized repository context:
   {
       cartId,
       owner
   }

   The schema cannot independently
   prove that the cart belongs to owner.

   Actual ownership remains enforced
   by Cart and Checkout database queries.
========================================================= */

export const trustedCouponCartContextSchema =
    z.object({
        cartId:
            couponCartIdSchema,

        owner:
            trustedCouponCartOwnerSchema,
    }).strict();

/* =========================================================
   42. TRUSTED CART CONTEXT PARSER
========================================================= */

export function parseTrustedCouponCartContext(
    input,
) {
    return parseCouponSchema(
        trustedCouponCartContextSchema,

        input,

        {
            message:
                'A valid internal shopping cart context is required.',

            code:
                COUPON_VALIDATION_ERROR_CODES
                    .INVALID_CART_CONTEXT,

            statusCode:
                500,
        },
    );
}

/* =========================================================
   43. CART SERVICE CONTEXT ADAPTER

   Existing Cart service context:
   {
       owner,
       cart,
       created
   }

   Extract only the fields required
   by the Coupons repository.

   Never serialize this internal result
   directly to the frontend.
========================================================= */

export function toTrustedCouponCartContext(
    cartServiceContext,
) {
    if (
        !isObject(cartServiceContext)

        || !isObject(
            cartServiceContext.cart,
        )

        || !isObject(
            cartServiceContext.owner,
        )
    ) {
        throw createValidationError(
            'The shopping cart could not be found.',

            COUPON_VALIDATION_ERROR_CODES
                .CART_NOT_FOUND,

            [],

            404,
        );
    }

    return parseTrustedCouponCartContext({
        cartId:
            cartServiceContext.cart.id,

        owner:
            cartServiceContext.owner,
    });
}

/* =========================================================
   44. REQUESTED CART OWNERSHIP COMPARISON

   A requested cart identifier must
   match the server-resolved cart.

   The database still performs final
   ownership enforcement.
========================================================= */

export function assertRequestedCouponCartMatches(
    requestedCartId,

    trustedContext,
) {
    const requested =
        parseCouponSchema(
            couponCartIdSchema,

            requestedCartId,

            {
                code:
                    COUPON_VALIDATION_ERROR_CODES
                        .INVALID_IDENTIFIER,
            },
        );

    const context =
        parseTrustedCouponCartContext(
            trustedContext,
        );

    if (
        requested !== context.cartId
    ) {
        /*
         * Return 404 instead of revealing
         * whether another customer's cart
         * actually exists.
         */

        throw createValidationError(
            'The shopping cart could not be found.',

            COUPON_VALIDATION_ERROR_CODES
                .CART_NOT_FOUND,

            [],

            404,
        );
    }

    return context;
}

/* =========================================================
   45. AUTHORITATIVE COUPON VALIDATION INPUT

   Exact repository signature:

   validateCouponForCart({
       cartId,
       owner,
       code
   })
========================================================= */

export const authoritativeCouponValidationInputSchema =
    z.object({
        cartId:
            couponCartIdSchema,

        owner:
            trustedCouponCartOwnerSchema,

        code:
            couponCodeSchema,
    }).strict();

/* =========================================================
   46. CHECKOUT VALIDATION REPOSITORY ADAPTER

   Public input:
   {
       code,
       cartId
   }

   Trusted input:
   {
       cartId,
       owner
   }

   Repository input:
   {
       cartId,
       owner,
       code
   }
========================================================= */

export function toCouponValidationRepositoryInput(
    body,

    trustedContext,
) {
    assertCouponCheckoutIntegrationEnabled();

    const input =
        parseValidateCouponBody(
            body,
        );

    const context =
        assertRequestedCouponCartMatches(
            input.cartId,

            trustedContext,
        );

    return parseCouponSchema(
        authoritativeCouponValidationInputSchema,

        {
            cartId:
                context.cartId,

            owner:
                context.owner,

            code:
                input.code,
        },

        {
            statusCode:
                500,
        },
    );
}

/* =========================================================
   47. CART APPLICATION REPOSITORY ADAPTER

   Existing Cart repository signature:

   applyCartCoupon({
       cartId,
       owner,
       code
   })

   This adapter does not apply or
   redeem the coupon.
========================================================= */

export function toCartCouponApplicationInput(
    body,

    trustedContext,
) {
    assertCouponValidationEnabled();

    assertCouponCartIntegrationEnabled();

    const input =
        parseApplyCouponBody(
            body,
        );

    const context =
        parseTrustedCouponCartContext(
            trustedContext,
        );

    return parseCouponSchema(
        authoritativeCouponValidationInputSchema,

        {
            cartId:
                context.cartId,

            owner:
                context.owner,

            code:
                input.code,
        },

        {
            statusCode:
                500,
        },
    );
}

/* =========================================================
   48. CART REMOVAL REPOSITORY ADAPTER

   Existing Cart repository signature:

   removeCartCoupon({
       cartId,
       owner
   })

   Coupon feature enforcement is
   intentionally omitted.

   Customers must be able to remove
   a previously applied coupon even
   when coupons have been disabled.
========================================================= */

export function toCartCouponRemovalInput(
    trustedContext,
) {
    assertCouponCartIntegrationEnabled();

    return parseTrustedCouponCartContext(
        trustedContext,
    );
}

/* =========================================================
   49. INTERNAL COUPON RECORD SCHEMA

   Accept only repository-normalized
   coupon records.

   Never expose this schema as a
   public request body schema.

   The source record must have been
   retrieved from the database.
========================================================= */

export const internalCouponRecordSchema =
    z.object({
        id:
            couponIdSchema,

        code:
            couponCodeSchema,

        description:
            z.string()
                .max(
                    COUPON_VALIDATION_LIMITS
                        .MAX_DESCRIPTION_LENGTH,
                )
                .nullable(),

        discountType:
            couponDiscountTypeSchema,

        discountValue:
            z.number().finite().positive(),

        discountValueDecimal:
            positiveCouponMoneySchema,

        discountValueMinorUnits:
            couponMinorUnitsSchema,

        percentageBasisPoints:
            couponMinorUnitsSchema.nullable(),

        fixedDiscountMinorUnits:
            couponMinorUnitsSchema.nullable(),

        minimumOrderAmount:
            couponMoneySchema,

        minimumOrderMinorUnits:
            couponMinorUnitsSchema,

        maximumDiscountAmount:
            z.null(),

        maximumDiscountSupported:
            z.literal(false),

        discountCappedAtSubtotal:
            z.literal(true),

        usageLimit:
            couponUsageLimitSchema,

        usedCount:
            couponUsageCountSchema,

        remainingUses:
            couponUsageCountSchema.nullable(),

        unlimitedUsage:
            z.boolean(),

        isActive:
            z.boolean(),

        isCurrentlyAvailable:
            z.boolean(),

        startsAt:
            nullableCouponDateSchema,

        expiresAt:
            nullableCouponDateSchema,

        createdAt:
            nullableCouponDateSchema,

        updatedAt:
            nullableCouponDateSchema,

        currency:
            couponCurrencySchema.nullable(),

        currencyStoredOnCoupon:
            z.literal(false),
    })
        .strict()
        .superRefine(
            (coupon, context) => {
                const discountMinorUnits =
                    repository
                        .couponMoneyToMinorUnits(
                            coupon.discountValueDecimal,
                        );

                const minimumMinorUnits =
                    repository
                        .couponMoneyToMinorUnits(
                            coupon.minimumOrderAmount,
                        );

                if (
                    discountMinorUnits
                    !== coupon.discountValueMinorUnits

                    || Number(
                        coupon.discountValueDecimal,
                    ) !== coupon.discountValue
                ) {
                    context.addIssue({
                        code: 'custom',

                        path: [
                            'discountValueMinorUnits',
                        ],

                        message:
                            'The coupon discount values are inconsistent.',
                    });
                }

                if (
                    minimumMinorUnits
                    !== coupon.minimumOrderMinorUnits
                ) {
                    context.addIssue({
                        code: 'custom',

                        path: [
                            'minimumOrderMinorUnits',
                        ],

                        message:
                            'The minimum order values are inconsistent.',
                    });
                }

                if (
                    coupon.discountType ===
                    repository.COUPON_DISCOUNT_TYPES
                        .PERCENTAGE
                ) {
                    if (
                        discountMinorUnits <
                        COUPON_VALIDATION_LIMITS
                            .MIN_PERCENTAGE_BASIS_POINTS

                        || discountMinorUnits >
                        COUPON_VALIDATION_LIMITS
                            .MAX_PERCENTAGE_BASIS_POINTS

                        || coupon.percentageBasisPoints
                        !== discountMinorUnits

                        || coupon.fixedDiscountMinorUnits
                        !== null

                        || coupon.currency !== null
                    ) {
                        context.addIssue({
                            code: 'custom',

                            path: [
                                'discountValue',
                            ],

                            message:
                                'The percentage coupon definition is inconsistent.',
                        });
                    }
                }

                if (
                    coupon.discountType ===
                    repository.COUPON_DISCOUNT_TYPES
                        .FIXED
                ) {
                    if (
                        coupon.fixedDiscountMinorUnits
                        !== discountMinorUnits

                        || coupon.percentageBasisPoints
                        !== null

                        || coupon.currency !==
                        COUPON_VALIDATION_LIMITS
                            .DEFAULT_CURRENCY
                    ) {
                        context.addIssue({
                            code: 'custom',

                            path: [
                                'discountValue',
                            ],

                            message:
                                'The fixed coupon definition is inconsistent.',
                        });
                    }
                }

                const expectedRemainingUses =
                    coupon.usageLimit === null

                        ? null

                        : Math.max(
                            coupon.usageLimit
                            - coupon.usedCount,

                            0,
                        );

                if (
                    coupon.remainingUses
                    !== expectedRemainingUses

                    || coupon.unlimitedUsage
                    !== (
                        coupon.usageLimit === null
                    )
                ) {
                    context.addIssue({
                        code: 'custom',

                        path: [
                            'remainingUses',
                        ],

                        message:
                            'The coupon usage information is inconsistent.',
                    });
                }

                if (
                    coupon.startsAt !== null

                    && coupon.expiresAt !== null

                    && Date.parse(coupon.expiresAt)
                    <= Date.parse(coupon.startsAt)
                ) {
                    context.addIssue({
                        code: 'custom',

                        path: [
                            'expiresAt',
                        ],

                        message:
                            'The coupon validity period is inconsistent.',
                    });
                }

                if (
                    coupon.isCurrentlyAvailable

                    && (
                        !coupon.isActive

                        || (
                            coupon.usageLimit !== null

                            && coupon.usedCount
                            >= coupon.usageLimit
                        )
                    )
                ) {
                    context.addIssue({
                        code: 'custom',

                        path: [
                            'isCurrentlyAvailable',
                        ],

                        message:
                            'The coupon availability information is inconsistent.',
                    });
                }
            },
        );

/* =========================================================
   50. INTERNAL COUPON RECORD PARSER

   Preserve the original normalized
   repository record after validation.

   This avoids changing its expected
   numeric minimumOrderAmount field
   into a decimal string.
========================================================= */

export function parseInternalCouponRecord(
    coupon,
) {
    parseCouponSchema(
        internalCouponRecordSchema,

        coupon,

        {
            message:
                'The internal coupon record is invalid.',

            code:
                COUPON_VALIDATION_ERROR_CODES
                    .INVALID_COUPON_RECORD,

            statusCode:
                500,
        },
    );

    return repository.normalizeCouponRecord(
        coupon,
    );
}

/* =========================================================
   51. INTERNAL ELIGIBILITY INPUT

   Exact repository signature:

   evaluateCouponEligibility({
       coupon,
       subtotalMinorUnits,
       currency
   })

   A missing coupon may be represented
   by null to produce an ineligible result.
========================================================= */

export const internalCouponEligibilityInputSchema =
    z.object({
        coupon:
            internalCouponRecordSchema.nullable(),

        subtotalMinorUnits:
            couponMinorUnitsSchema,

        currency:
            couponCurrencySchema,
    }).strict();

/* =========================================================
   52. INTERNAL ELIGIBILITY PARSER
========================================================= */

export function parseInternalCouponEligibility(
    input,
) {
    const parsed =
        parseCouponSchema(
            internalCouponEligibilityInputSchema,

            input,

            {
                statusCode:
                    500,
            },
        );

    return {
        coupon:
            parsed.coupon === null

                ? null

                : repository.normalizeCouponRecord(
                    parsed.coupon,
                ),

        subtotalMinorUnits:
            parsed.subtotalMinorUnits,

        currency:
            parsed.currency,
    };
}

/* =========================================================
   53. INTERNAL DISCOUNT INPUT

   Exact repository signature:

   calculateCouponDiscount({
       coupon,
       subtotalMinorUnits,
       currency
   })

   Unlike eligibility assessment,
   discount calculation requires an
   existing coupon record.
========================================================= */

export const internalCouponDiscountInputSchema =
    z.object({
        coupon:
            internalCouponRecordSchema,

        subtotalMinorUnits:
            couponMinorUnitsSchema,

        currency:
            couponCurrencySchema,
    }).strict();

/* =========================================================
   54. INTERNAL DISCOUNT PARSER
========================================================= */

export function parseInternalCouponDiscount(
    input,
) {
    assertCouponValidationEnabled();

    const parsed =
        parseCouponSchema(
            internalCouponDiscountInputSchema,

            input,

            {
                statusCode:
                    500,
            },
        );

    return {
        coupon:
            repository.normalizeCouponRecord(
                parsed.coupon,
            ),

        subtotalMinorUnits:
            parsed.subtotalMinorUnits,

        currency:
            parsed.currency,
    };
}

/* =========================================================
   55. INTERNAL DISCOUNT PREVIEW

   Exact repository signature:

   previewCouponDiscount({
       code,
       subtotalMinorUnits,
       currency
   })

   This operation is not authoritative.

   It must never be mounted as a public
   endpoint accepting arbitrary totals.
========================================================= */

export const internalCouponPreviewInputSchema =
    z.object({
        code:
            couponCodeSchema,

        subtotalMinorUnits:
            couponMinorUnitsSchema,

        currency:
            couponCurrencySchema,
    }).strict();

/* =========================================================
   56. INTERNAL DISCOUNT PREVIEW PARSER
========================================================= */

export function parseInternalCouponPreview(
    input,
) {
    assertCouponValidationEnabled();

    return parseCouponSchema(
        internalCouponPreviewInputSchema,

        input,

        {
            statusCode:
                500,
        },
    );
}

/* =========================================================
   57. MINIMUM PURCHASE INPUT

   Exact repository signature:

   evaluateCouponMinimumPurchase({
       coupon,
       subtotalMinorUnits
   })
========================================================= */

export const internalCouponMinimumPurchaseSchema =
    z.object({
        coupon:
            internalCouponRecordSchema,

        subtotalMinorUnits:
            couponMinorUnitsSchema,
    }).strict();

export function parseInternalCouponMinimumPurchase(
    input,
) {
    const parsed =
        parseCouponSchema(
            internalCouponMinimumPurchaseSchema,

            input,

            {
                statusCode:
                    500,
            },
        );

    return {
        coupon:
            repository.normalizeCouponRecord(
                parsed.coupon,
            ),

        subtotalMinorUnits:
            parsed.subtotalMinorUnits,
    };
}

/* =========================================================
   58. INTERNAL CURRENCY ASSESSMENT

   Exact repository signature:

   evaluateCouponCurrency({
       coupon,
       currency
   })
========================================================= */

export const internalCouponCurrencyAssessmentSchema =
    z.object({
        coupon:
            internalCouponRecordSchema,

        currency:
            couponCurrencySchema,
    }).strict();

export function parseInternalCouponCurrencyAssessment(
    input,
) {
    const parsed =
        parseCouponSchema(
            internalCouponCurrencyAssessmentSchema,

            input,

            {
                statusCode:
                    500,
            },
        );

    return {
        coupon:
            repository.normalizeCouponRecord(
                parsed.coupon,
            ),

        currency:
            parsed.currency,
    };
}

/* =========================================================
   59. DISCOUNT LIMIT INPUT

   Exact repository signature:

   evaluateCouponDiscountLimit({
       subtotalMinorUnits,
       discountMinorUnits
   })

   Only the merchandise subtotal cap
   is currently supported.

   No configurable maximum discount
   input is accepted.
========================================================= */

export const internalCouponDiscountLimitSchema =
    z.object({
        subtotalMinorUnits:
            couponMinorUnitsSchema,

        discountMinorUnits:
            couponMinorUnitsSchema,
    }).strict();

export function parseInternalCouponDiscountLimit(
    input,
) {
    return parseCouponSchema(
        internalCouponDiscountLimitSchema,

        input,

        {
            statusCode:
                500,
        },
    );
}

/* =========================================================
   60. AUTHORITATIVE PREVIEW RESULT VALIDATION

   Validates the successful result from:

   repository.validateCouponForCart()

   No final pricing, redemption or
   reservation may be asserted.
========================================================= */

export const authoritativeCouponPreviewResultSchema =
    z.object({
        coupon:
            internalCouponRecordSchema,

        couponId:
            couponIdSchema,

        code:
            couponCodeSchema,

        cartId:
            couponCartIdSchema,

        valid:
            z.literal(true),

        eligible:
            z.literal(true),

        currency:
            couponCurrencySchema,

        subtotal:
            couponMoneySchema,

        subtotalMinorUnits:
            couponMinorUnitsSchema,

        discount:
            couponMoneySchema,

        discountAmount:
            couponMoneySchema,

        discountMinorUnits:
            couponMinorUnitsSchema,

        discountedSubtotal:
            couponMoneySchema,

        discountedSubtotalMinorUnits:
            couponMinorUnitsSchema,

        message:
            z.string().min(1),

        authoritativePricingVerified:
            z.literal(true),

        finalOrderPricingVerified:
            z.literal(false),

        isPreview:
            z.literal(true),

        applied:
            z.literal(false),

        redeemed:
            z.literal(false),

        usageReserved:
            z.literal(false),

        validatedAt:
            couponDateSchema,
    })
        .strict()
        .superRefine(
            (value, context) => {
                const subtotal =
                    repository
                        .couponMoneyToMinorUnits(
                            value.subtotal,
                        );

                const discount =
                    repository
                        .couponMoneyToMinorUnits(
                            value.discountAmount,
                        );

                const discountedSubtotal =
                    repository
                        .couponMoneyToMinorUnits(
                            value.discountedSubtotal,
                        );

                if (
                    value.coupon.id
                    !== value.couponId

                    || value.coupon.code
                    !== value.code
                ) {
                    context.addIssue({
                        code: 'custom',

                        path: [
                            'couponId',
                        ],

                        message:
                            'The coupon result identifiers are inconsistent.',
                    });
                }

                if (
                    subtotal
                    !== value.subtotalMinorUnits

                    || discount
                    !== value.discountMinorUnits

                    || discountedSubtotal
                    !== value.discountedSubtotalMinorUnits

                    || value.discount
                    !== value.discountAmount

                    || discount > subtotal

                    || discountedSubtotal
                    !== subtotal - discount
                ) {
                    context.addIssue({
                        code: 'custom',

                        path: [
                            'discountAmount',
                        ],

                        message:
                            'The authoritative coupon totals are inconsistent.',
                    });
                }
            },
        );

/* =========================================================
   61. AUTHORITATIVE PREVIEW RESULT PARSER
========================================================= */

export function parseAuthoritativeCouponPreviewResult(
    result,
) {
    const parsed =
        parseCouponSchema(
            authoritativeCouponPreviewResultSchema,

            result,

            {
                message:
                    'The authoritative coupon validation result is invalid.',

                code:
                    COUPON_VALIDATION_ERROR_CODES
                        .INVALID_COUPON_RECORD,

                statusCode:
                    500,
            },
        );

    return {
        ...parsed,

        coupon:
            repository.normalizeCouponRecord(
                parsed.coupon,
            ),
    };
}

/* =========================================================
   62. EXPECTED DISCOUNT COMPARISON

   Expected discount values are
   comparisons only.

   They never determine the actual
   authoritative discount.

   Exact repository signature:

   assertExpectedCouponDiscount({
       calculation,
       expectedDiscount,
       expectedCurrency
   })
========================================================= */

export const internalCouponDiscountComparisonSchema =
    z.object({
        calculation:
            z.object({
                currency:
                    couponCurrencySchema,

                discountMinorUnits:
                    couponMinorUnitsSchema,
            }).strict(),

        expectedDiscount:
            couponMoneySchema,

        expectedCurrency:
            couponCurrencySchema,
    }).strict();

/* =========================================================
   63. EXPECTED DISCOUNT COMPARISON PARSER

   Extract the two calculation fields
   actually consumed by the repository.

   The full calculation must originate
   from the trusted repository.
========================================================= */

export function toExpectedCouponDiscountInput({
    calculation,

    expectedDiscount,

    expectedCurrency,
}) {
    if (!isObject(calculation)) {
        throw createValidationError(
            'An internal coupon calculation is required.',

            COUPON_VALIDATION_ERROR_CODES
                .INVALID_DISCOUNT,

            [],

            500,
        );
    }

    return parseCouponSchema(
        internalCouponDiscountComparisonSchema,

        {
            calculation: {
                currency:
                    calculation.currency,

                discountMinorUnits:
                    calculation.discountMinorUnits,
            },

            expectedDiscount,

            expectedCurrency,
        },

        {
            statusCode:
                500,
        },
    );
}

/* =========================================================
   64. TRANSACTION VALIDATION

   The repository checks the existing
   transaction interface.

   Structural validation does not
   establish that a transaction is active.

   Only trusted internal callers may
   supply the actual database transaction.
========================================================= */

export function validateCouponTransaction(
    transaction,
) {
    return repository.requireCouponTransaction(
        transaction,
    );
}

/* =========================================================
   65. INTERNAL TRANSACTION SCHEMA
========================================================= */

export const couponTransactionSchema =
    z.unknown().transform(
        (transaction, context) => {
            try {
                return validateCouponTransaction(
                    transaction,
                );
            } catch (error) {
                if (
                    !(
                        error instanceof
                        repository.CouponRepositoryError
                    )
                ) {
                    throw error;
                }

                context.addIssue({
                    code: 'custom',

                    message:
                        'An internal database transaction is required.',
                });

                return z.NEVER;
            }
        },
    );

/* =========================================================
   66. TRANSACTIONAL COUPON LOOKUP

   Exact repository signature:

   lockCouponByCode(transaction, code)

   The schema accepts an internal
   object which is converted into the
   positional repository arguments.
========================================================= */

export const internalCouponLockInputSchema =
    z.object({
        transaction:
            couponTransactionSchema,

        code:
            couponCodeSchema,
    }).strict();

export function parseInternalCouponLock(
    input,
) {
    assertCouponValidationEnabled();

    return parseCouponSchema(
        internalCouponLockInputSchema,

        input,

        {
            statusCode:
                500,
        },
    );
}

export function toCouponLockRepositoryArguments(
    input,
) {
    const parsed =
        parseInternalCouponLock(
            input,
        );

    return [
        parsed.transaction,

        parsed.code,
    ];
}

/* =========================================================
   67. TRANSACTIONAL COUPON PREPARATION

   Exact repository signature:

   prepareLockedCoupon({
       transaction,
       code,
       subtotalMinorUnits,
       currency
   })

   The caller must already follow
   the established Checkout lock order.

   This does not reserve or consume
   coupon usage.
========================================================= */

export const internalLockedCouponPreparationSchema =
    z.object({
        transaction:
            couponTransactionSchema,

        code:
            couponCodeSchema,

        subtotalMinorUnits:
            couponMinorUnitsSchema,

        currency:
            couponCurrencySchema,
    }).strict();

/* =========================================================
   68. TRANSACTIONAL PREPARATION PARSER
========================================================= */

export function parseInternalLockedCouponPreparation(
    input,
) {
    assertCouponCheckoutIntegrationEnabled();

    return parseCouponSchema(
        internalLockedCouponPreparationSchema,

        input,

        {
            statusCode:
                500,
        },
    );
}

/* =========================================================
   69. TRANSACTION PREPARATION ADAPTER
========================================================= */

export function toLockedCouponRepositoryInput(
    input,
) {
    return parseInternalLockedCouponPreparation(
        input,
    );
}

/* =========================================================
   70. INTERNAL REDEMPTION ASSESSMENT

   This schema does not represent
   a complete order creation request.

   Checkout and Orders remain
   responsible for validating:
   - Customer contact
   - Delivery address
   - Delivery method
   - Signed quotation
   - Consent
   - Payment method
   - Order idempotency
   - Inventory reservation
   - Final authoritative totals

   No separate coupon redemption
   request is introduced.
========================================================= */

export const internalCouponRedemptionAssessmentSchema =
    z.object({
        cartId:
            couponCartIdSchema,

        owner:
            trustedCouponCartOwnerSchema,

        couponCode:
            couponCodeSchema,

        expectedTotal:
            couponMoneySchema,

        expectedCurrency:
            couponCurrencySchema,
    }).strict();

/* =========================================================
   71. INTERNAL REDEMPTION ASSESSMENT PARSER
========================================================= */

export function parseInternalCouponRedemptionAssessment(
    input,
) {
    return parseCouponSchema(
        internalCouponRedemptionAssessmentSchema,

        input,

        {
            statusCode:
                500,
        },
    );
}

/* =========================================================
   72. REDEMPTION INTEGRATION GUARD

   Delegates to the repository's
   existing fail-closed readiness guard.

   Feature flags alone cannot enable
   final coupon redemption.
========================================================= */

export function assertCouponRedemptionValidationReady() {
    return repository.assertCouponRedemptionReady();
}

/* =========================================================
   73. DIRECT REDEMPTION GUARD

   Public coupon validation must never
   increment the coupon usage counter.
========================================================= */

export function assertDirectCouponRedemptionUnsupported() {
    throw createValidationError(
        'Coupons can only be redeemed through the authoritative Checkout order creation transaction.',

        COUPON_VALIDATION_ERROR_CODES
            .DIRECT_REDEMPTION_UNSUPPORTED,

        [],

        503,
    );
}

/* =========================================================
   74. INTERNAL REDEMPTION VALIDATION

   Intentionally fails closed.

   Do not return a partially validated
   order creation object that another
   service might mistakenly persist.
========================================================= */

export function validateInternalCouponRedemption(
    input,
) {
    parseInternalCouponRedemptionAssessment(
        input,
    );

    assertCouponRedemptionValidationReady();

    /*
     * Retain an independent validation
     * boundary until the full Orders
     * and Checkout contract is verified.
     */

    throw createValidationError(
        'The complete coupon redemption integration is not available.',

        COUPON_VALIDATION_ERROR_CODES
            .REDEMPTION_UNAVAILABLE,

        [],

        503,
    );
}

/* =========================================================
   75. INTERNAL REVERSAL ASSESSMENT

   Exact repository signature:

   evaluateCouponReversal({
       orderId,
       couponId
   })

   This is an assessment only.

   The order identifier and coupon
   identifier must originate from a
   trusted database-backed order.
========================================================= */

export const internalCouponReversalAssessmentSchema =
    z.object({
        orderId:
            couponOrderIdSchema,

        couponId:
            couponIdSchema
                .nullable()
                .default(null),
    }).strict();

/* =========================================================
   76. INTERNAL REVERSAL ASSESSMENT PARSER
========================================================= */

export function parseInternalCouponReversalAssessment(
    input,
) {
    return parseCouponSchema(
        internalCouponReversalAssessmentSchema,

        input,

        {
            statusCode:
                500,
        },
    );
}

/* =========================================================
   77. REVERSAL REPOSITORY ADAPTER
========================================================= */

export function toCouponReversalAssessmentInput(
    input,
) {
    return parseInternalCouponReversalAssessment(
        input,
    );
}

/* =========================================================
   78. REVERSAL INTEGRATION GUARD

   The existing database has no
   redemption ledger or persistent
   reversal idempotency.
========================================================= */

export function assertCouponReversalValidationReady() {
    return repository.assertCouponReversalReady();
}

/* =========================================================
   79. INTERNAL REVERSAL VALIDATION

   An order cancellation or refund
   does not independently authorize
   decrementing coupons.used_count.
========================================================= */

export function validateInternalCouponReversal(
    input,
) {
    parseInternalCouponReversalAssessment(
        input,
    );

    assertCouponReversalValidationReady();

    throw createValidationError(
        'Automatic coupon reversal is not currently available.',

        COUPON_VALIDATION_ERROR_CODES
            .REVERSAL_UNAVAILABLE,

        [],

        503,
    );
}

/* =========================================================
   80. UNSUPPORTED MAXIMUM DISCOUNT GUARD
========================================================= */

export function assertCouponMaximumDiscountSupported() {
    return repository
        .assertConfigurableMaximumDiscountSupported();
}

/* =========================================================
   81. UNSUPPORTED CUSTOMER RESTRICTIONS
========================================================= */

export function assertCouponCustomerRestrictionsSupported() {
    return repository
        .assertCustomerCouponRestrictionsSupported();
}

/* =========================================================
   82. PUBLIC REQUEST VALIDATOR REGISTRY

   Only existing Cart and Checkout
   coupon operations are included.

   Internal operations cannot be
   selected through this registry.
========================================================= */

export const PUBLIC_COUPON_REQUEST_VALIDATORS =
    Object.freeze({
        [
        COUPON_VALIDATION_OPERATIONS.APPLY
        ]:
            parseApplyCouponRequest,

        [
        COUPON_VALIDATION_OPERATIONS.REMOVE
        ]:
            parseRemoveCouponRequest,

        [
        COUPON_VALIDATION_OPERATIONS.VALIDATE
        ]:
            parseValidateCouponRequest,
    });

/* =========================================================
   83. VALIDATED REQUEST PROPERTY
========================================================= */

export const COUPON_VALIDATED_REQUEST_PROPERTY =
    'validatedCouponRequest';

/* =========================================================
   84. VALIDATED REQUEST ENVELOPE

   Freeze the normalized public input.

   No owner, database record or
   transaction object is attached here.
========================================================= */

function createValidatedCouponRequest(
    operation,

    parsed,
) {
    return Object.freeze({
        operation,

        params:
            Object.freeze({
                ...parsed.params,
            }),

        query:
            Object.freeze({
                ...parsed.query,
            }),

        body:
            Object.freeze({
                ...parsed.body,
            }),
    });
}

/* =========================================================
   85. EXPRESS VALIDATION MIDDLEWARE

   Do not overwrite req.body, req.params
   or req.query.

   Authentication, CSRF enforcement,
   rate limiting and ownership resolution
   remain separate concerns.
========================================================= */

export function createCouponValidationMiddleware({
    operation,
} = {}) {
    if (
        !Object.prototype.hasOwnProperty.call(
            PUBLIC_COUPON_REQUEST_VALIDATORS,

            operation,
        )
    ) {
        throw new TypeError(
            'A supported public coupon validation operation is required.',
        );
    }

    const parser =
        PUBLIC_COUPON_REQUEST_VALIDATORS[
            operation
        ];

    return function couponValidationMiddleware(
        req,

        _res,

        next,
    ) {
        try {
            const parsed =
                parser(req);

            req[
                COUPON_VALIDATED_REQUEST_PROPERTY
            ] =
                createValidatedCouponRequest(
                    operation,

                    parsed,
                );

            return next();
        } catch (error) {
            return next(error);
        }
    };
}

/* =========================================================
   86. REQUIRE VALIDATED COUPON REQUEST

   Controllers must retrieve the
   correct operation-specific envelope.

   Never silently fall back to an
   unvalidated request body.
========================================================= */

export function requireValidatedCouponRequest(
    req,

    expectedOperation,
) {
    if (
        !Object.prototype.hasOwnProperty.call(
            PUBLIC_COUPON_REQUEST_VALIDATORS,

            expectedOperation,
        )
    ) {
        throw createValidationError(
            'The coupon validation operation is unsupported.',

            COUPON_VALIDATION_ERROR_CODES
                .INVALID_VALIDATED_REQUEST,

            [],

            500,
        );
    }

    const validated =
        req?.[
            COUPON_VALIDATED_REQUEST_PROPERTY
        ];

    if (
        !isPlainObject(validated)

        || validated.operation
        !== expectedOperation

        || !isPlainObject(
            validated.params,
        )

        || !isPlainObject(
            validated.query,
        )

        || !isPlainObject(
            validated.body,
        )
    ) {
        throw createValidationError(
            'The coupon request has not been correctly validated.',

            COUPON_VALIDATION_ERROR_CODES
                .INVALID_VALIDATED_REQUEST,

            [],

            500,
        );
    }

    return validated;
}

/* =========================================================
   87. EXPRESS MIDDLEWARE EXPORTS

   These are reusable validation
   components for existing operations.

   They do not mount additional routes.
========================================================= */

export const validateCouponApplication =
    createCouponValidationMiddleware({
        operation:
            COUPON_VALIDATION_OPERATIONS
                .APPLY,
    });

export const validateCouponRemoval =
    createCouponValidationMiddleware({
        operation:
            COUPON_VALIDATION_OPERATIONS
                .REMOVE,
    });

export const validateCouponEligibility =
    createCouponValidationMiddleware({
        operation:
            COUPON_VALIDATION_OPERATIONS
                .VALIDATE,
    });

/* =========================================================
   88. VALIDATION CAPABILITIES
========================================================= */

export function getCouponValidationCapabilities() {
    return {
        enabled:
            couponsConfig.enabled === true,

        strictPublicRequestValidation:
            true,

        couponCodeNormalization:
            true,

        bigintIdentifierValidation:
            true,

        integerMinorUnitValidation:
            true,

        decimalMoneyNormalization:
            true,

        percentageDiscountValidation:
            true,

        fixedDiscountValidation:
            true,

        minimumPurchaseValidation:
            true,

        globalUsageLimitValidation:
            true,

        validityPeriodValidation:
            true,

        trustedCartContextValidation:
            true,

        cartOwnershipRequiresDatabaseVerification:
            true,

        authoritativeCartValidationAdapter:
            true,

        authoritativePreviewResultValidation:
            true,

        publicClientPricingAccepted:
            false,

        publicOwnershipCredentialsAccepted:
            false,

        publicTransactionObjectsAccepted:
            false,

        publicCouponRecordsAccepted:
            false,

        configurableMaximumDiscountSupported:
            false,

        perCustomerUsageLimitsSupported:
            false,

        independentRedemptionSupported:
            false,

        persistentRedemptionIdempotencySupported:
            false,

        finalRedemptionReady:
            false,

        automaticCouponReversalSupported:
            false,

        publicRedemptionEndpointSupported:
            false,

        publicReversalEndpointSupported:
            false,

        standaloneCouponDiscoverySupported:
            false,

        couponRemovalAllowedWhenDisabled:
            true,

        redemptionBlockers:
            repository.getCouponRedemptionBlockers(),
    };
}

/* =========================================================
   89. DEFAULT VALIDATION EXPORT
========================================================= */

const couponsValidation =
    Object.freeze({
        /*
         * Constants.
         */

        COUPON_VALIDATION_LIMITS,

        COUPON_VALIDATION_ERROR_CODES,

        COUPON_VALIDATION_OPERATIONS,

        COUPON_VALIDATED_REQUEST_PROPERTY,

        PUBLIC_COUPON_REQUEST_VALIDATORS,

        /*
         * General parsing.
         */

        parseCouponSchema,

        parseCouponRequest,

        /*
         * Core schemas.
         */

        couponCodeSchema,

        optionalCouponCodeSchema,

        couponIdentifierSchema,

        couponIdSchema,

        couponCartIdSchema,

        couponOrderIdSchema,

        couponCurrencySchema,

        couponMinorUnitsSchema,

        couponMoneySchema,

        positiveCouponMoneySchema,

        couponMoneyToMinorUnitsSchema,

        couponPercentageSchema,

        couponDiscountTypeSchema,

        couponUsageCountSchema,

        couponUsageLimitSchema,

        couponDateSchema,

        nullableCouponDateSchema,

        internalCouponDiscountDefinitionSchema,

        internalCouponValidityPeriodSchema,

        /*
         * Public schemas.
         */

        emptyCouponParamsSchema,

        emptyCouponQuerySchema,

        emptyCouponBodySchema,

        applyCouponBodySchema,

        removeCouponBodySchema,

        validateCouponBodySchema,

        getCouponConfigQuerySchema,

        applyCouponRequestSchema,

        removeCouponRequestSchema,

        validateCouponRequestSchema,

        /*
         * Public parsers.
         */

        parseApplyCouponBody,

        parseRemoveCouponBody,

        parseValidateCouponBody,

        parseApplyCouponRequest,

        parseRemoveCouponRequest,

        parseValidateCouponRequest,

        parseCouponConfigQuery,

        /*
         * Feature guards.
         */

        assertCouponValidationEnabled,

        assertCouponCartIntegrationEnabled,

        assertCouponCheckoutIntegrationEnabled,

        /*
         * Trusted ownership context.
         */

        trustedCouponCartOwnerSchema,

        trustedCouponCartContextSchema,

        validateTrustedCouponCartOwner,

        parseTrustedCouponCartContext,

        toTrustedCouponCartContext,

        assertRequestedCouponCartMatches,

        /*
         * Repository adapters.
         */

        authoritativeCouponValidationInputSchema,

        toCouponValidationRepositoryInput,

        toCartCouponApplicationInput,

        toCartCouponRemovalInput,

        /*
         * Internal coupon lookup.
         */

        internalCouponLookupSchema,

        parseInternalCouponLookup,

        /*
         * Internal records.
         */

        internalCouponRecordSchema,

        parseInternalCouponRecord,

        /*
         * Eligibility and calculation.
         */

        internalCouponEligibilityInputSchema,

        parseInternalCouponEligibility,

        internalCouponDiscountInputSchema,

        parseInternalCouponDiscount,

        internalCouponPreviewInputSchema,

        parseInternalCouponPreview,

        internalCouponMinimumPurchaseSchema,

        parseInternalCouponMinimumPurchase,

        internalCouponCurrencyAssessmentSchema,

        parseInternalCouponCurrencyAssessment,

        internalCouponDiscountLimitSchema,

        parseInternalCouponDiscountLimit,

        /*
         * Authoritative result validation.
         */

        authoritativeCouponPreviewResultSchema,

        parseAuthoritativeCouponPreviewResult,

        /*
         * Expected discount comparison.
         */

        internalCouponDiscountComparisonSchema,

        toExpectedCouponDiscountInput,

        /*
         * Transaction integration.
         */

        couponTransactionSchema,

        validateCouponTransaction,

        internalCouponLockInputSchema,

        parseInternalCouponLock,

        toCouponLockRepositoryArguments,

        internalLockedCouponPreparationSchema,

        parseInternalLockedCouponPreparation,

        toLockedCouponRepositoryInput,

        /*
         * Redemption.
         */

        internalCouponRedemptionAssessmentSchema,

        parseInternalCouponRedemptionAssessment,

        assertCouponRedemptionValidationReady,

        assertDirectCouponRedemptionUnsupported,

        validateInternalCouponRedemption,

        /*
         * Reversal.
         */

        internalCouponReversalAssessmentSchema,

        parseInternalCouponReversalAssessment,

        toCouponReversalAssessmentInput,

        assertCouponReversalValidationReady,

        validateInternalCouponReversal,

        /*
         * Unsupported features.
         */

        assertCouponMaximumDiscountSupported,

        assertCouponCustomerRestrictionsSupported,

        /*
         * Express middleware.
         */

        createCouponValidationMiddleware,

        requireValidatedCouponRequest,

        validateCouponApplication,

        validateCouponRemoval,

        validateCouponEligibility,

        /*
         * Capabilities.
         */

        getCouponValidationCapabilities,
    });

export default couponsValidation;
