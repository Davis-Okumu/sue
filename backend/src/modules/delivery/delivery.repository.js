import {
    queryOne,
    queryMany,
} from '../../config/database.js';

import {
    shippingConfig,
    ordersConfig,
} from '../../config/env.js';

/* =========================================================
   SUE — DELIVERY REPOSITORY

   File:
   src/modules/delivery/delivery.repository.js

   Responsibilities:
   - Delivery method database access
   - Active delivery method retrieval
   - Currency compatibility
   - Destination normalization
   - Pickup availability
   - Authoritative base delivery pricing
   - Provisional delivery quotations
   - Transactional delivery method locking
   - Authorized order delivery information
   - Order tracking information

   Existing database tables:
   - delivery_methods
   - orders

   Important:
   No unsupported database tables are assumed.

   A configured delivery price does not establish
   destination coverage or guaranteed fulfillment.
========================================================= */

/* =========================================================
   REPOSITORY LIMITS
========================================================= */

export const DELIVERY_REPOSITORY_LIMITS =
    Object.freeze({
        DEFAULT_CURRENCY: 'KES',

        DEFAULT_COUNTRY: 'KE',

        MAX_UNSIGNED_BIGINT:
            '18446744073709551615',

        MAX_MONEY_MINOR_UNITS:
            999999999999,

        MAX_METHOD_NAME_LENGTH:
            150,

        MAX_METHOD_CODE_LENGTH:
            50,

        MAX_DESCRIPTION_LENGTH:
            1000,

        MAX_ESTIMATED_DELIVERY_LENGTH:
            150,

        MAX_ADDRESS_LENGTH:
            500,

        MAX_COUNTY_LENGTH:
            150,

        MAX_CITY_LENGTH:
            150,

        MAX_AREA_LENGTH:
            150,

        MAX_POSTAL_CODE_LENGTH:
            20,

        MAX_DELIVERY_NOTES_LENGTH:
            1000,

        MAX_ORDER_NUMBER_LENGTH:
            50,

        MAX_TRACKING_NUMBER_LENGTH:
            150,

        MAX_TRACKING_URL_LENGTH:
            1000,

        MAX_PAGE_SIZE:
            100,

        DEFAULT_PAGE_SIZE:
            25,

        MAX_OFFSET:
            100000,
    });

/* =========================================================
   REPOSITORY ERROR CODES
========================================================= */

export const DELIVERY_REPOSITORY_ERROR_CODES =
    Object.freeze({
        DELIVERY_DISABLED:
            'DELIVERY_DISABLED',

        DELIVERY_ESTIMATES_DISABLED:
            'DELIVERY_ESTIMATES_DISABLED',

        PICKUP_DISABLED:
            'PICKUP_DISABLED',

        PICKUP_LOCATION_UNAVAILABLE:
            'PICKUP_LOCATION_UNAVAILABLE',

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

        INVALID_DELIVERY_IDENTIFIER:
            'INVALID_DELIVERY_IDENTIFIER',

        INVALID_DELIVERY_SELECTION:
            'INVALID_DELIVERY_SELECTION',

        INVALID_DELIVERY_DATA:
            'INVALID_DELIVERY_DATA',

        INVALID_DELIVERY_PRICE:
            'INVALID_DELIVERY_PRICE',

        INVALID_DELIVERY_CURRENCY:
            'INVALID_DELIVERY_CURRENCY',

        INVALID_DELIVERY_DESTINATION:
            'INVALID_DELIVERY_DESTINATION',

        INVALID_DELIVERY_PAGINATION:
            'INVALID_DELIVERY_PAGINATION',

        DELIVERY_TRANSACTION_REQUIRED:
            'DELIVERY_TRANSACTION_REQUIRED',

        DELIVERY_PRICE_CHANGED:
            'DELIVERY_PRICE_CHANGED',

        ORDERS_DISABLED:
            'ORDERS_DISABLED',

        ORDER_NOT_FOUND:
            'ORDER_NOT_FOUND',

        CUSTOMER_AUTH_REQUIRED:
            'CUSTOMER_AUTH_REQUIRED',

        GUEST_ORDER_VERIFICATION_REQUIRED:
            'GUEST_ORDER_VERIFICATION_REQUIRED',

        SAVED_ADDRESS_VERIFICATION_REQUIRED:
            'SAVED_ADDRESS_VERIFICATION_REQUIRED',

        PICKUP_POINT_UNSUPPORTED:
            'PICKUP_POINT_UNSUPPORTED',

        DELIVERY_INTEGRATION_INCOMPLETE:
            'DELIVERY_INTEGRATION_INCOMPLETE',
    });

/* =========================================================
   REPOSITORY ERROR
========================================================= */

export class DeliveryRepositoryError extends Error {
    constructor(
        message,
        code = 'DELIVERY_REPOSITORY_ERROR',
        statusCode = 500,
        details = null,
    ) {
        super(message);

        this.name =
            'DeliveryRepositoryError';

        this.code =
            code;

        this.statusCode =
            statusCode;

        this.details =
            details;

        this.isOperational =
            statusCode < 500
            || statusCode === 503;

        Error.captureStackTrace?.(
            this,
            DeliveryRepositoryError,
        );
    }
}

/* =========================================================
   INTEGRATION CAPABILITIES

   These indicators describe what the current
   database schema and repository actually support.

   Do not enable unsupported capabilities simply
   because a corresponding frontend feature exists.
========================================================= */

export const DELIVERY_INTEGRATION_CAPABILITIES =
    Object.freeze({
        databaseDeliveryMethods:
            true,

        activeMethodFiltering:
            true,

        currencyCompatibility:
            true,

        authoritativeBasePricing:
            true,

        transactionalMethodLocking:
            true,

        configuredPickupLocation:
            true,

        orderDeliverySnapshots:
            true,

        customerScopedOrderLookup:
            true,

        orderTrackingFields:
            true,

        destinationCoverageVerification:
            false,

        destinationSpecificPricing:
            false,

        deliveryZones:
            false,

        multiplePickupPoints:
            false,

        carrierRateIntegration:
            false,

        carrierTrackingIntegration:
            false,

        deliveryCapacityManagement:
            false,

        deliveryTimeSlots:
            false,

        shipmentLifecycle:
            false,

        trackingEventHistory:
            false,

        persistentDeliveryQuotes:
            false,

        guestOrderAccessVerification:
            false,

        savedAddressOwnershipIntegration:
            false,
    });

/* =========================================================
   FEATURE GUARDS
========================================================= */

export function assertDeliveryEnabled() {
    if (!shippingConfig.enabled) {
        throw new DeliveryRepositoryError(
            'Delivery services are currently unavailable.',
            'DELIVERY_DISABLED',
            503,
        );
    }
}

export function assertDeliveryEstimatesEnabled() {
    assertDeliveryEnabled();

    if (!shippingConfig.estimatesEnabled) {
        throw new DeliveryRepositoryError(
            'Delivery estimates are currently unavailable.',
            'DELIVERY_ESTIMATES_DISABLED',
            503,
        );
    }
}

export function assertPickupEnabled() {
    assertDeliveryEnabled();

    if (!shippingConfig.pickupEnabled) {
        throw new DeliveryRepositoryError(
            'Customer pickup is currently unavailable.',
            'PICKUP_DISABLED',
            503,
        );
    }

    if (
        typeof shippingConfig.pickupLocation
        !== 'string'

        || !shippingConfig.pickupLocation.trim()
    ) {
        throw new DeliveryRepositoryError(
            'A customer pickup location has not been configured.',
            'PICKUP_LOCATION_UNAVAILABLE',
            503,
        );
    }
}

export function assertDeliveryOrdersEnabled() {
    if (!ordersConfig.enabled) {
        throw new DeliveryRepositoryError(
            'Order services are currently unavailable.',
            'ORDERS_DISABLED',
            503,
        );
    }
}

/* =========================================================
   OBJECT VALIDATION
========================================================= */

function requireObject(
    value,
    field,
) {
    if (
        !value
        || typeof value !== 'object'
        || Array.isArray(value)
    ) {
        throw new DeliveryRepositoryError(
            `${field} must be an object.`,
            'INVALID_DELIVERY_DATA',
            422,
            { field },
        );
    }

    return value;
}

/* =========================================================
   IDENTIFIER NORMALIZATION

   BIGINT identifiers remain strings to avoid
   JavaScript integer precision loss.
========================================================= */

export function normalizeDeliveryIdentifier(
    value,
    field = 'id',
) {
    if (
        typeof value !== 'string'
        && typeof value !== 'number'
        && typeof value !== 'bigint'
    ) {
        throw new DeliveryRepositoryError(
            `${field} is invalid.`,
            'INVALID_DELIVERY_IDENTIFIER',
            422,
            { field },
        );
    }

    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        throw new DeliveryRepositoryError(
            `${field} is invalid.`,
            'INVALID_DELIVERY_IDENTIFIER',
            422,
            { field },
        );
    }

    const id =
        String(value).trim();

    if (
        !/^[1-9]\d{0,19}$/.test(id)

        || BigInt(id) >
        BigInt(
            DELIVERY_REPOSITORY_LIMITS
                .MAX_UNSIGNED_BIGINT,
        )
    ) {
        throw new DeliveryRepositoryError(
            `${field} is invalid.`,
            'INVALID_DELIVERY_IDENTIFIER',
            422,
            { field },
        );
    }

    return id;
}

function normalizeOptionalIdentifier(
    value,
    field,
) {
    if (
        value === null
        || value === undefined
        || value === ''
    ) {
        return null;
    }

    return normalizeDeliveryIdentifier(
        value,
        field,
    );
}

/* =========================================================
   TEXT NORMALIZATION
========================================================= */

function normalizeText(
    value,
    field,
    maxLength,
    {
        required = false,
    } = {},
) {
    if (
        value != null
        && typeof value !== 'string'
    ) {
        throw new DeliveryRepositoryError(
            `${field} must be text.`,
            'INVALID_DELIVERY_DATA',
            422,
            { field },
        );
    }

    const text =
        String(value ?? '').trim();

    if (
        (required && !text)

        || text.length > maxLength

        || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/
            .test(text)
    ) {
        throw new DeliveryRepositoryError(
            `${field} is invalid.`,
            'INVALID_DELIVERY_DATA',
            422,
            {
                field,
                maxLength,
            },
        );
    }

    return text || null;
}

/* =========================================================
   DELIVERY METHOD CODE
========================================================= */

export function normalizeDeliveryMethodCode(
    value,
) {
    const code = normalizeText(
        value,

        'deliveryMethodCode',

        DELIVERY_REPOSITORY_LIMITS
            .MAX_METHOD_CODE_LENGTH,

        {
            required: true,
        },
    );

    if (
        !/^[A-Za-z0-9_-]+$/.test(code)
    ) {
        throw new DeliveryRepositoryError(
            'The delivery method code is invalid.',
            'INVALID_DELIVERY_SELECTION',
            422,
        );
    }

    /*
     * Preserve the original code.
     * Database collation controls case sensitivity.
     */

    return code;
}

/* =========================================================
   CURRENCY NORMALIZATION
========================================================= */

export function normalizeDeliveryCurrency(
    value =
    shippingConfig.currency,
) {
    if (typeof value !== 'string') {
        throw new DeliveryRepositoryError(
            'The delivery currency is invalid.',
            'INVALID_DELIVERY_CURRENCY',
            422,
        );
    }

    const currency =
        value.trim().toUpperCase();

    if (!/^[A-Z]{3}$/.test(currency)) {
        throw new DeliveryRepositoryError(
            'The delivery currency is invalid.',
            'INVALID_DELIVERY_CURRENCY',
            422,
        );
    }

    return currency;
}

export function assertDeliveryCurrencySupported(
    value,
) {
    const currency =
        normalizeDeliveryCurrency(value);

    if (
        currency !== shippingConfig.currency
    ) {
        throw new DeliveryRepositoryError(
            'Delivery pricing is unavailable in the selected currency.',
            'DELIVERY_CURRENCY_MISMATCH',
            422,
            {
                currency,

                supportedCurrency:
                    shippingConfig.currency,
            },
        );
    }

    return currency;
}

/* =========================================================
   MONEY CONVERSION

   Database monetary values use DECIMAL(12,2).

   All monetary comparisons are performed using
   integer minor units.
========================================================= */

export function deliveryMoneyToMinorUnits(
    value,
) {
    const text =
        String(value ?? '');

    if (
        !/^\d{1,10}(?:\.\d{1,2})?$/
            .test(text)
    ) {
        throw new DeliveryRepositoryError(
            'An invalid delivery price was encountered.',
            'INVALID_DELIVERY_PRICE',
            500,
        );
    }

    const [
        whole,
        fraction = '',
    ] = text.split('.');

    const minorUnits =
        BigInt(whole) * 100n
        + BigInt(
            fraction.padEnd(2, '0'),
        );

    if (
        minorUnits >
        BigInt(
            DELIVERY_REPOSITORY_LIMITS
                .MAX_MONEY_MINOR_UNITS,
        )
    ) {
        throw new DeliveryRepositoryError(
            'The delivery price exceeds supported limits.',
            'INVALID_DELIVERY_PRICE',
            500,
        );
    }

    return Number(minorUnits);
}

export function deliveryMinorUnitsToMoney(
    value,
) {
    if (
        !Number.isSafeInteger(value)

        || value < 0

        || value >
        DELIVERY_REPOSITORY_LIMITS
            .MAX_MONEY_MINOR_UNITS
    ) {
        throw new DeliveryRepositoryError(
            'The delivery monetary amount is invalid.',
            'INVALID_DELIVERY_PRICE',
            500,
        );
    }

    return (
        `${Math.floor(value / 100)}.`

        + String(value % 100)
            .padStart(2, '0')
    );
}

/* =========================================================
   DATABASE BOOLEAN NORMALIZATION
========================================================= */

function normalizeDatabaseBoolean(value) {
    if (
        value === true
        || value === 1
        || value === '1'
    ) {
        return true;
    }

    if (
        value === false
        || value === 0
        || value === '0'
    ) {
        return false;
    }

    throw new DeliveryRepositoryError(
        'An invalid delivery availability value was encountered.',
        'INVALID_DELIVERY_DATA',
        500,
    );
}

/* =========================================================
   DATE SERIALIZATION
========================================================= */

function serializeDate(value) {
    if (value == null) {
        return null;
    }

    const date =
        value instanceof Date
            ? value
            : new Date(value);

    if (
        Number.isNaN(date.getTime())
    ) {
        throw new DeliveryRepositoryError(
            'An invalid delivery date was encountered.',
            'INVALID_DELIVERY_DATA',
            500,
        );
    }

    return date.toISOString();
}

/* =========================================================
   PAGINATION
========================================================= */

function normalizePagination({
    limit =
    DELIVERY_REPOSITORY_LIMITS
        .DEFAULT_PAGE_SIZE,

    offset = 0,
} = {}) {
    const normalizedLimit =
        Number(limit);

    const normalizedOffset =
        Number(offset);

    if (
        !Number.isSafeInteger(normalizedLimit)

        || normalizedLimit < 1

        || normalizedLimit >
        DELIVERY_REPOSITORY_LIMITS
            .MAX_PAGE_SIZE

        || !Number.isSafeInteger(normalizedOffset)

        || normalizedOffset < 0

        || normalizedOffset >
        DELIVERY_REPOSITORY_LIMITS
            .MAX_OFFSET
    ) {
        throw new DeliveryRepositoryError(
            'The delivery pagination parameters are invalid.',
            'INVALID_DELIVERY_PAGINATION',
            422,
        );
    }

    return {
        limit:
            normalizedLimit,

        offset:
            normalizedOffset,
    };
}

/* =========================================================
   DELIVERY METHOD SELECT

   Matches migration:
   007_delivery.sql
========================================================= */

const DELIVERY_METHOD_SELECT = `
    SELECT
        dm.id,
        dm.name,
        dm.code,
        dm.description,
        dm.price,
        dm.currency,
        dm.estimated_delivery,
        dm.is_pickup,
        dm.is_active,
        dm.sort_order,
        dm.created_at,
        dm.updated_at

    FROM delivery_methods AS dm
`;

/* =========================================================
   DELIVERY METHOD MAPPER
========================================================= */

export function mapDeliveryMethod(row) {
    if (!row) {
        return null;
    }

    const priceMinorUnits =
        deliveryMoneyToMinorUnits(
            row.price,
        );

    const isPickup =
        normalizeDatabaseBoolean(
            row.is_pickup,
        );

    return {
        id:
            normalizeDeliveryIdentifier(
                row.id,
                'deliveryMethodId',
            ),

        name:
            row.name,

        code:
            row.code,

        description:
            row.description ?? null,

        price:
            deliveryMinorUnitsToMoney(
                priceMinorUnits,
            ),

        priceMinorUnits,

        currency:
            normalizeDeliveryCurrency(
                row.currency,
            ),

        estimatedDelivery:
            row.estimated_delivery ?? null,

        isPickup,

        type:
            isPickup
                ? 'pickup'
                : 'delivery',

        isActive:
            normalizeDatabaseBoolean(
                row.is_active,
            ),

        sortOrder:
            Number(row.sort_order),

        createdAt:
            serializeDate(
                row.created_at,
            ),

        updatedAt:
            serializeDate(
                row.updated_at,
            ),
    };
}

/* =========================================================
   DELIVERY METHOD SELECTION

   Exactly one identifier must be supplied.

   No ambiguous ID/code combinations are allowed.
========================================================= */

export function normalizeDeliveryMethodSelection({
    deliveryMethodId = null,

    deliveryMethodCode = null,
} = {}) {
    const id =
        normalizeOptionalIdentifier(
            deliveryMethodId,
            'deliveryMethodId',
        );

    const code =
        deliveryMethodCode == null
            || deliveryMethodCode === ''
            ? null
            : normalizeDeliveryMethodCode(
                deliveryMethodCode,
            );

    if (
        (id === null)
        === (code === null)
    ) {
        throw new DeliveryRepositoryError(
            'Provide exactly one delivery method identifier.',
            'INVALID_DELIVERY_SELECTION',
            422,
        );
    }

    return {
        deliveryMethodId:
            id,

        deliveryMethodCode:
            code,
    };
}

/* =========================================================
   DELIVERY METHOD LOOKUP QUERY
========================================================= */

function buildDeliveryMethodLookup(
    selection,
    {
        lock = false,
    } = {},
) {
    const normalized =
        normalizeDeliveryMethodSelection(
            selection,
        );

    const byId =
        normalized.deliveryMethodId !== null;

    const condition =
        byId
            ? 'dm.id = ?'
            : 'dm.code = ?';

    return {
        sql: `
            ${DELIVERY_METHOD_SELECT}

            WHERE ${condition}

            LIMIT 1

            ${lock ? 'FOR UPDATE' : ''}
        `,

        params: [
            byId
                ? normalized.deliveryMethodId
                : normalized.deliveryMethodCode,
        ],
    };
}

/* =========================================================
   FIND DELIVERY METHOD

   Internal lookup includes inactive methods.

   Public availability must be established using
   assertDeliveryMethodAvailable().
========================================================= */

export async function findDeliveryMethod(
    selection,
) {
    const lookup =
        buildDeliveryMethodLookup(
            selection,
        );

    const row =
        await queryOne(
            lookup.sql,
            lookup.params,
        );

    return mapDeliveryMethod(row);
}

export async function findDeliveryMethodById(
    deliveryMethodId,
) {
    return findDeliveryMethod({
        deliveryMethodId,
    });
}

export async function findDeliveryMethodByCode(
    deliveryMethodCode,
) {
    return findDeliveryMethod({
        deliveryMethodCode,
    });
}

/* =========================================================
   REQUIRE EXISTING DELIVERY METHOD
========================================================= */

export async function requireDeliveryMethod(
    selection,
) {
    const method =
        await findDeliveryMethod(
            selection,
        );

    if (!method) {
        throw new DeliveryRepositoryError(
            'The selected delivery method could not be found.',
            'DELIVERY_METHOD_NOT_FOUND',
            404,
        );
    }

    return method;
}

/* =========================================================
   DELIVERY METHOD AVAILABILITY
========================================================= */

export function assertDeliveryMethodAvailable(
    method,
    {
        currency =
        shippingConfig.currency,
    } = {},
) {
    assertDeliveryEnabled();

    if (!method) {
        throw new DeliveryRepositoryError(
            'The selected delivery method could not be found.',
            'DELIVERY_METHOD_NOT_FOUND',
            404,
        );
    }

    if (method.isActive !== true) {
        throw new DeliveryRepositoryError(
            'The selected delivery method is no longer available.',
            'DELIVERY_METHOD_INACTIVE',
            409,
        );
    }

    const expectedCurrency =
        assertDeliveryCurrencySupported(
            currency,
        );

    if (
        method.currency !== expectedCurrency
    ) {
        throw new DeliveryRepositoryError(
            'The delivery method currency does not match the checkout currency.',
            'DELIVERY_CURRENCY_MISMATCH',
            422,
        );
    }

    if (method.isPickup === true) {
        assertPickupEnabled();
    }

    return method;
}

/* =========================================================
   FIND AVAILABLE DELIVERY METHOD
========================================================= */

export async function findAvailableDeliveryMethod(
    selection,
    options = {},
) {
    assertDeliveryEnabled();

    const method =
        await requireDeliveryMethod(
            selection,
        );

    return assertDeliveryMethodAvailable(
        method,
        options,
    );
}

/* =========================================================
   LIST ACTIVE DELIVERY METHODS

   Database-level filters:
   - Active methods only
   - Compatible currency
   - Optional pickup or delivery selection

   Destination coverage is not inferred.
========================================================= */

export async function listActiveDeliveryMethods({
    currency =
    shippingConfig.currency,

    isPickup = null,
} = {}) {
    assertDeliveryEnabled();

    const resolvedCurrency =
        assertDeliveryCurrencySupported(
            currency,
        );

    if (
        isPickup !== null
        && typeof isPickup !== 'boolean'
    ) {
        throw new DeliveryRepositoryError(
            'The delivery method filter is invalid.',
            'INVALID_DELIVERY_DATA',
            422,
        );
    }

    const conditions = [
        'dm.is_active = TRUE',

        'dm.currency = ?',
    ];

    const params = [
        resolvedCurrency,
    ];

    if (isPickup !== null) {
        conditions.push(
            'dm.is_pickup = ?',
        );

        params.push(
            isPickup ? 1 : 0,
        );
    }

    const pickupAvailable =
        shippingConfig.pickupEnabled

        && typeof shippingConfig.pickupLocation
        === 'string'

        && Boolean(
            shippingConfig.pickupLocation.trim(),
        );

    if (!pickupAvailable) {
        conditions.push(
            'dm.is_pickup = FALSE',
        );
    }

    const rows =
        await queryMany(
            `
                ${DELIVERY_METHOD_SELECT}

                WHERE ${conditions.join(' AND ')}

                ORDER BY
                    dm.sort_order ASC,
                    dm.name ASC,
                    dm.id ASC
            `,

            params,
        );

    return rows.map(
        mapDeliveryMethod,
    );
}

/* =========================================================
   LIST DELIVERY METHODS — INTERNAL PAGINATION

   Includes inactive methods when explicitly requested.

   This function is not a public customer endpoint.
========================================================= */

export async function listDeliveryMethods({
    currency = null,

    includeInactive = false,

    isPickup = null,

    limit =
    DELIVERY_REPOSITORY_LIMITS
        .DEFAULT_PAGE_SIZE,

    offset = 0,
} = {}) {
    if (
        typeof includeInactive !== 'boolean'

        || (
            isPickup !== null
            && typeof isPickup !== 'boolean'
        )
    ) {
        throw new DeliveryRepositoryError(
            'The delivery method filters are invalid.',
            'INVALID_DELIVERY_DATA',
            422,
        );
    }

    const pagination =
        normalizePagination({
            limit,
            offset,
        });

    const conditions = [];

    const params = [];

    if (!includeInactive) {
        conditions.push(
            'dm.is_active = TRUE',
        );
    }

    if (currency !== null) {
        conditions.push(
            'dm.currency = ?',
        );

        params.push(
            normalizeDeliveryCurrency(
                currency,
            ),
        );
    }

    if (isPickup !== null) {
        conditions.push(
            'dm.is_pickup = ?',
        );

        params.push(
            isPickup ? 1 : 0,
        );
    }

    const where =
        conditions.length > 0
            ? `WHERE ${conditions.join(' AND ')}`
            : '';

    const rows =
        await queryMany(
            `
                ${DELIVERY_METHOD_SELECT}

                ${where}

                ORDER BY
                    dm.sort_order ASC,
                    dm.name ASC,
                    dm.id ASC

                LIMIT ?

                OFFSET ?
            `,

            [
                ...params,

                pagination.limit + 1,

                pagination.offset,
            ],
        );

    const hasMore =
        rows.length > pagination.limit;

    return {
        items:
            rows
                .slice(
                    0,
                    pagination.limit,
                )
                .map(mapDeliveryMethod),

        limit:
            pagination.limit,

        offset:
            pagination.offset,

        hasMore,
    };
}

/* =========================================================
   DELIVERY DESTINATION NORMALIZATION

   Country compatibility is supported by configuration.

   County, city and area values are normalized but
   are not treated as verified delivery zones.
========================================================= */

export function normalizeDeliveryDestination(
    input = {},
) {
    requireObject(
        input,
        'destination',
    );

    if (
        input.country != null

        && input.countryCode != null

        && String(input.country)
            .trim().toUpperCase()

        !== String(input.countryCode)
            .trim().toUpperCase()
    ) {
        throw new DeliveryRepositoryError(
            'Conflicting delivery countries were provided.',
            'INVALID_DELIVERY_DESTINATION',
            422,
        );
    }

    const country =
        normalizeText(
            input.country
            ?? input.countryCode
            ?? shippingConfig.country,

            'country',

            2,

            {
                required: true,
            },
        ).toUpperCase();

    if (!/^[A-Z]{2}$/.test(country)) {
        throw new DeliveryRepositoryError(
            'The delivery country is invalid.',
            'INVALID_DELIVERY_DESTINATION',
            422,
        );
    }

    return {
        country,

        county:
            normalizeText(
                input.county,

                'county',

                DELIVERY_REPOSITORY_LIMITS
                    .MAX_COUNTY_LENGTH,
            ),

        city:
            normalizeText(
                input.city,

                'city',

                DELIVERY_REPOSITORY_LIMITS
                    .MAX_CITY_LENGTH,
            ),

        area:
            normalizeText(
                input.area,

                'area',

                DELIVERY_REPOSITORY_LIMITS
                    .MAX_AREA_LENGTH,
            ),

        postalCode:
            normalizeText(
                input.postalCode,

                'postalCode',

                DELIVERY_REPOSITORY_LIMITS
                    .MAX_POSTAL_CODE_LENGTH,
            ),
    };
}

/* =========================================================
   COUNTRY COMPATIBILITY
========================================================= */

export function assertDeliveryCountrySupported(
    destination,
) {
    const normalized =
        normalizeDeliveryDestination(
            destination,
        );

    if (
        normalized.country
        !== shippingConfig.country
    ) {
        throw new DeliveryRepositoryError(
            'Delivery is unavailable in the selected country.',
            'DELIVERY_DESTINATION_UNSUPPORTED',
            422,
            {
                country:
                    normalized.country,

                supportedCountry:
                    shippingConfig.country,
            },
        );
    }

    return normalized;
}

/* =========================================================
   SAVED ADDRESS REFERENCE GUARD

   Do not trust a customer-supplied saved address ID
   without verifying ownership through the Customers
   module.

   A verified customer address may be normalized
   after its ownership has been established.
========================================================= */

export function assertNoUnverifiedAddressReference(
    input = {},
) {
    requireObject(
        input,
        'deliveryAddress',
    );

    const referenceFields = [
        'id',

        'addressId',

        'savedAddressId',

        'customerAddressId',

        'deliveryAddressId',
    ];

    for (const field of referenceFields) {
        if (input[field] != null) {
            throw new DeliveryRepositoryError(
                'Saved delivery address ownership must be verified before use.',
                'SAVED_ADDRESS_VERIFICATION_REQUIRED',
                422,
                { field },
            );
        }
    }
}

/* =========================================================
   DELIVERY ADDRESS NORMALIZATION

   This does not establish address ownership or
   destination coverage.
========================================================= */

export function normalizeDeliveryAddress(
    input,
    {
        required = true,
    } = {},
) {
    if (input == null && !required) {
        return null;
    }

    requireObject(
        input,
        'deliveryAddress',
    );

    assertNoUnverifiedAddressReference(
        input,
    );

    const destination =
        assertDeliveryCountrySupported(
            input,
        );

    const addressLine1 =
        normalizeText(
            input.addressLine1
            ?? input.address,

            'addressLine1',

            DELIVERY_REPOSITORY_LIMITS
                .MAX_ADDRESS_LENGTH,

            { required },
        );

    const addressLine2 =
        normalizeText(
            input.addressLine2,

            'addressLine2',

            DELIVERY_REPOSITORY_LIMITS
                .MAX_ADDRESS_LENGTH,
        );

    const address = [
        addressLine1,
        addressLine2,
        destination.area,
        destination.postalCode,
    ]
        .filter(Boolean)
        .join(', ');

    if (
        address.length >
        DELIVERY_REPOSITORY_LIMITS
            .MAX_ADDRESS_LENGTH
    ) {
        throw new DeliveryRepositoryError(
            'The combined delivery address is too long.',
            'INVALID_DELIVERY_DESTINATION',
            422,
        );
    }

    if (
        required

        && (
            !destination.county
            || !destination.city
        )
    ) {
        throw new DeliveryRepositoryError(
            'A delivery county and city are required.',
            'INVALID_DELIVERY_DESTINATION',
            422,
        );
    }

    const notes =
        normalizeText(
            input.notes
            ?? input.deliveryNotes,

            'deliveryNotes',

            DELIVERY_REPOSITORY_LIMITS
                .MAX_DELIVERY_NOTES_LENGTH,
        );

    return {
        address:
            address || null,

        addressLine1,

        addressLine2,

        ...destination,

        notes,

        destinationVerified:
            false,
    };
}

/* =========================================================
   DESTINATION COVERAGE EVALUATION

   Supported:
   - Country compatibility.
   - Presence of destination information.

   Unsupported:
   - County-specific coverage.
   - City-specific coverage.
   - Postal-code coverage.
   - Distance-based delivery.
   - Carrier serviceability.

   Never convert country compatibility into
   verified delivery coverage.
========================================================= */

export function evaluateDeliveryCoverage({
    destination = {},

    deliveryMethod = null,
} = {}) {
    assertDeliveryEnabled();

    const normalized =
        normalizeDeliveryDestination(
            destination,
        );

    const countrySupported =
        normalized.country
        === shippingConfig.country;

    if (!countrySupported) {
        return {
            destination:
                normalized,

            countrySupported:
                false,

            covered:
                false,

            destinationVerified:
                false,

            coverageStatus:
                'unsupported',

            requiresDestinationVerification:
                true,

            reason:
                'DELIVERY_DESTINATION_UNSUPPORTED',
        };
    }

    if (deliveryMethod) {
        assertDeliveryMethodAvailable(
            deliveryMethod,
        );
    }

    if (deliveryMethod?.isPickup === true) {
        assertPickupEnabled();

        return {
            destination:
                normalized,

            countrySupported:
                true,

            covered:
                null,

            destinationVerified:
                false,

            destinationVerificationRequired:
                false,

            pickupLocationConfigured:
                true,

            coverageStatus:
                'pickup_location_configured',

            requiresDestinationVerification:
                false,

            reason:
                null,
        };
    }

    return {
        destination:
            normalized,

        countrySupported:
            true,

        covered:
            null,

        destinationVerified:
            false,

        destinationVerificationRequired:
            true,

        coverageStatus:
            'unverified',

        requiresDestinationVerification:
            true,

        reason:
            'DELIVERY_DESTINATION_UNVERIFIED',
    };
}

/* =========================================================
   REQUIRE VERIFIED DESTINATION COVERAGE

   Physical delivery remains fail-closed until
   a supported coverage mechanism exists.

   Pickup does not require verification of a
   customer's shipping destination.
========================================================= */

export function assertDeliveryCoverageVerified(
    coverage,
) {
    requireObject(
        coverage,
        'deliveryCoverage',
    );

    if (
        coverage.countrySupported !== true
    ) {
        throw new DeliveryRepositoryError(
            'The selected delivery country is unsupported.',
            'DELIVERY_DESTINATION_UNSUPPORTED',
            422,
        );
    }

    if (
        coverage.coverageStatus
        === 'pickup_location_configured'

        && coverage.pickupLocationConfigured
        === true
    ) {
        assertPickupEnabled();

        return coverage;
    }

    if (
        coverage.covered !== true

        || coverage.destinationVerified !== true
    ) {
        throw new DeliveryRepositoryError(
            'Delivery coverage has not been verified.',
            'DELIVERY_DESTINATION_UNVERIFIED',
            503,
        );
    }

    return coverage;
}

/* =========================================================
   CONFIGURED PICKUP LOCATION

   The location originates from server configuration.

   No artificial pickup-point database ID is created.
========================================================= */

export function getConfiguredPickupLocation() {
    assertPickupEnabled();

    return {
        name:
            shippingConfig.pickupLocation.trim(),

        location:
            shippingConfig.pickupLocation.trim(),

        country:
            shippingConfig.country,

        source:
            'configuration',

        pickupPointId:
            null,

        multiplePickupPointsSupported:
            false,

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
   PICKUP POINT SELECTION GUARD
========================================================= */

export function assertSupportedPickupPoint(
    pickupPointId,
) {
    if (
        pickupPointId !== null
        && pickupPointId !== undefined
        && pickupPointId !== ''
    ) {
        throw new DeliveryRepositoryError(
            'Individual pickup point selection is not currently supported.',
            'PICKUP_POINT_UNSUPPORTED',
            422,
        );
    }
}

/* =========================================================
   LIST AVAILABLE PICKUP METHODS
========================================================= */

export async function listPickupMethods({
    currency =
    shippingConfig.currency,
} = {}) {
    assertPickupEnabled();

    const location =
        getConfiguredPickupLocation();

    const methods =
        await listActiveDeliveryMethods({
            currency,

            isPickup: true,
        });

    return methods.map(
        (method) => ({
            ...method,

            pickupLocation:
                location.location,

            pickupPointId:
                null,

            locationConfigured:
                true,

            capacityVerified:
                false,
        }),
    );
}

/* =========================================================
   AVAILABLE DELIVERY METHODS FOR A DESTINATION

   Methods are returned with explicit coverage status.

   Unverified methods are not represented as
   guaranteed delivery options.
========================================================= */

export async function listDeliveryMethodsForDestination({
    destination = {},

    currency =
    shippingConfig.currency,

    includePickup = true,

    includeDelivery = true,
} = {}) {
    assertDeliveryEnabled();

    if (
        typeof includePickup !== 'boolean'

        || typeof includeDelivery !== 'boolean'
    ) {
        throw new DeliveryRepositoryError(
            'The delivery method filters are invalid.',
            'INVALID_DELIVERY_DATA',
            422,
        );
    }

    const normalizedDestination =
        assertDeliveryCountrySupported(
            destination,
        );

    const methods =
        await listActiveDeliveryMethods({
            currency,
        });

    const items = methods
        .filter(
            (method) => {
                if (method.isPickup) {
                    return includePickup;
                }

                return (
                    includeDelivery

                    && shippingConfig.estimatesEnabled
                );
            },
        )
        .map(
            (method) => {
                const coverage =
                    evaluateDeliveryCoverage({
                        destination:
                            normalizedDestination,

                        deliveryMethod:
                            method,
                    });

                return {
                    ...method,

                    pickupLocation:
                        method.isPickup
                            ? shippingConfig.pickupLocation
                            : null,

                    coverage,

                    destinationVerified:
                        coverage.destinationVerified,

                    isEstimate:
                        true,

                    isGuaranteed:
                        false,

                    canFinalizeDelivery:
                        false,
                };
            },
        );

    return {
        items,

        currency:
            assertDeliveryCurrencySupported(
                currency,
            ),

        destination:
            normalizedDestination,

        destinationCoverageVerified:
            false,

        estimatesOnly:
            true,
    };
}

/* =========================================================
   AUTHORITATIVE BASE DELIVERY PRICING

   Prices originate exclusively from the selected
   delivery method database record.

   No client-provided shipping price is accepted.

   The base price is not a guaranteed destination
   specific carrier quotation.
========================================================= */

function buildDeliveryPricing(
    method,
) {
    const minorUnits =
        deliveryMoneyToMinorUnits(
            method.price,
        );

    if (
        method.priceMinorUnits
        !== minorUnits
    ) {
        throw new DeliveryRepositoryError(
            'The delivery price is inconsistent.',
            'INVALID_DELIVERY_PRICE',
            500,
        );
    }

    const amount =
        deliveryMinorUnitsToMoney(
            minorUnits,
        );

    return {
        deliveryMethodId:
            method.id,

        deliveryMethodCode:
            method.code,

        currency:
            method.currency,

        basePrice:
            amount,

        basePriceMinorUnits:
            minorUnits,

        deliveryAmount:
            amount,

        deliveryMinorUnits:
            minorUnits,

        priceSource:
            'delivery_methods',

        authoritativeBasePrice:
            true,

        destinationSpecificPrice:
            false,

        additionalChargesVerified:
            false,

        taxCalculated:
            false,

        isFinal:
            false,
    };
}

export async function getAuthoritativeDeliveryPricing({
    deliveryMethodId = null,

    deliveryMethodCode = null,

    currency =
    shippingConfig.currency,
} = {}) {
    const method =
        await findAvailableDeliveryMethod(
            {
                deliveryMethodId,

                deliveryMethodCode,
            },

            {
                currency,
            },
        );

    return {
        deliveryMethod:
            method,

        pricing:
            buildDeliveryPricing(
                method,
            ),
    };
}

/* =========================================================
   DELIVERY ESTIMATE EXPIRATION
========================================================= */

function getDeliveryEstimateExpiry() {
    const minutes =
        shippingConfig.quoteExpiryMinutes;

    if (
        !Number.isSafeInteger(minutes)
        || minutes < 1
    ) {
        throw new DeliveryRepositoryError(
            'Delivery quotation expiry is not configured correctly.',
            'DELIVERY_INTEGRATION_INCOMPLETE',
            503,
        );
    }

    const estimatedAt =
        new Date();

    const expiresAt =
        new Date(
            estimatedAt.getTime()
            + minutes * 60 * 1000,
        );

    return {
        estimatedAt:
            estimatedAt.toISOString(),

        expiresAt:
            expiresAt.toISOString(),
    };
}

/* =========================================================
   BUILD DELIVERY ESTIMATE

   This is an estimate, not a signed or persistent
   quotation.

   The Checkout service remains responsible for
   signed checkout quotation identifiers.
========================================================= */

function buildDeliveryEstimate({
    method,

    destination,

    pickupPointId = null,
}) {
    assertSupportedPickupPoint(
        pickupPointId,
    );

    if (!method.isPickup) {
        assertDeliveryEstimatesEnabled();
    }

    const coverage =
        evaluateDeliveryCoverage({
            destination,

            deliveryMethod:
                method,
        });

    if (
        coverage.countrySupported !== true
    ) {
        throw new DeliveryRepositoryError(
            'The delivery destination is unsupported.',
            'DELIVERY_DESTINATION_UNSUPPORTED',
            422,
        );
    }

    const pricing =
        buildDeliveryPricing(
            method,
        );

    const expiry =
        getDeliveryEstimateExpiry();

    return {
        quoteId:
            null,

        deliveryMethodId:
            method.id,

        deliveryMethodCode:
            method.code,

        deliveryMethod:
            method,

        destination:
            coverage.destination,

        currency:
            method.currency,

        amount:
            pricing.deliveryAmount,

        price:
            pricing.deliveryAmount,

        deliveryAmount:
            pricing.deliveryAmount,

        deliveryMinorUnits:
            pricing.deliveryMinorUnits,

        estimatedDelivery:
            method.estimatedDelivery,

        isPickup:
            method.isPickup,

        pickupLocation:
            method.isPickup
                ? shippingConfig.pickupLocation
                : null,

        coverage,

        pricing,

        destinationVerified:
            coverage.destinationVerified,

        requiresDestinationVerification:
            coverage.requiresDestinationVerification,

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

        estimatedAt:
            expiry.estimatedAt,

        expiresAt:
            expiry.expiresAt,
    };
}

/* =========================================================
   CREATE DELIVERY ESTIMATE
========================================================= */

export async function createDeliveryEstimate({
    deliveryMethodId = null,

    deliveryMethodCode = null,

    destination = {},

    pickupPointId = null,

    currency =
    shippingConfig.currency,
} = {}) {
    assertDeliveryEnabled();

    assertSupportedPickupPoint(
        pickupPointId,
    );

    const normalizedDestination =
        assertDeliveryCountrySupported(
            destination,
        );

    const method =
        await findAvailableDeliveryMethod(
            {
                deliveryMethodId,

                deliveryMethodCode,
            },

            {
                currency,
            },
        );

    return buildDeliveryEstimate({
        method,

        destination:
            normalizedDestination,

        pickupPointId,
    });
}

/* =========================================================
   TRANSACTION VALIDATION

   The transaction object must originate from the
   existing database transaction utility.
========================================================= */

function assertDeliveryTransaction(
    transaction,
) {
    if (
        !transaction

        || typeof transaction.queryOne
        !== 'function'

        || typeof transaction.execute
        !== 'function'
    ) {
        throw new DeliveryRepositoryError(
            'An active database transaction is required.',
            'DELIVERY_TRANSACTION_REQUIRED',
            500,
        );
    }

    return transaction;
}

/* =========================================================
   LOCK DELIVERY METHOD

   Uses SELECT ... FOR UPDATE.

   The caller owns the transaction lifecycle.
   This function never commits or rolls back.
========================================================= */

export async function lockDeliveryMethod(
    transaction,

    selection,
) {
    assertDeliveryTransaction(
        transaction,
    );

    const lookup =
        buildDeliveryMethodLookup(
            selection,

            {
                lock: true,
            },
        );

    const row =
        await transaction.queryOne(
            lookup.sql,

            lookup.params,
        );

    return mapDeliveryMethod(row);
}

/* =========================================================
   LOCK AVAILABLE DELIVERY METHOD
========================================================= */

export async function lockAvailableDeliveryMethod(
    transaction,

    selection,

    {
        currency =
        shippingConfig.currency,
    } = {},
) {
    assertDeliveryEnabled();

    const method =
        await lockDeliveryMethod(
            transaction,

            selection,
        );

    return assertDeliveryMethodAvailable(
        method,

        {
            currency,
        },
    );
}

/* =========================================================
   EXPECTED DELIVERY PRICE VERIFICATION

   Expected prices are used only for comparison.

   The database remains authoritative.
========================================================= */

export function assertExpectedDeliveryPrice(
    pricing,

    expectedAmount,

    expectedCurrency,
) {
    requireObject(
        pricing,
        'deliveryPricing',
    );

    let expectedMinorUnits;

    try {
        expectedMinorUnits =
            deliveryMoneyToMinorUnits(
                expectedAmount,
            );
    } catch {
        throw new DeliveryRepositoryError(
            'The expected delivery price is invalid.',
            'INVALID_DELIVERY_PRICE',
            422,
        );
    }

    const currency =
        normalizeDeliveryCurrency(
            expectedCurrency,
        );

    if (
        pricing.currency !== currency

        || pricing.deliveryMinorUnits
        !== expectedMinorUnits
    ) {
        throw new DeliveryRepositoryError(
            'The delivery price has changed. Request a new quotation.',
            'DELIVERY_PRICE_CHANGED',
            409,
            {
                currency:
                    pricing.currency,

                currentAmount:
                    pricing.deliveryAmount,
            },
        );
    }

    return true;
}

/* =========================================================
   TRANSACTIONAL DELIVERY PREPARATION

   Intended for Cart, Checkout and Orders integration.

   This locks the selected method and recalculates
   its authoritative base price.

   It does not establish final destination coverage,
   reserve delivery capacity or create a shipment.
========================================================= */

export async function prepareLockedDelivery(
    transaction,

    {
        deliveryMethodId = null,

        deliveryMethodCode = null,

        destination = {},

        pickupPointId = null,

        currency =
        shippingConfig.currency,

        expectedAmount = undefined,

        expectedCurrency = undefined,
    } = {},
) {
    assertDeliveryTransaction(
        transaction,
    );

    assertSupportedPickupPoint(
        pickupPointId,
    );

    const normalizedDestination =
        assertDeliveryCountrySupported(
            destination,
        );

    const method =
        await lockAvailableDeliveryMethod(
            transaction,

            {
                deliveryMethodId,

                deliveryMethodCode,
            },

            {
                currency,
            },
        );

    const estimate =
        buildDeliveryEstimate({
            method,

            destination:
                normalizedDestination,

            pickupPointId,
        });

    const hasExpectedAmount =
        expectedAmount !== undefined;

    const hasExpectedCurrency =
        expectedCurrency !== undefined;

    if (
        hasExpectedAmount
        !== hasExpectedCurrency
    ) {
        throw new DeliveryRepositoryError(
            'Both expected delivery amount and currency are required.',
            'INVALID_DELIVERY_PRICE',
            422,
        );
    }

    if (hasExpectedAmount) {
        assertExpectedDeliveryPrice(
            estimate.pricing,

            expectedAmount,

            expectedCurrency,
        );
    }

    return {
        ...estimate,

        deliveryMethodLocked:
            true,

        priceRevalidated:
            true,

        expectedPriceVerified:
            hasExpectedAmount,

        deliveryCapacityReserved:
            false,

        shipmentCreated:
            false,

        finalDeliveryVerified:
            false,

        requiresFinalVerification:
            true,
    };
}

/* =========================================================
   FINAL DELIVERY INTEGRATION GUARD

   A locked price is not sufficient to guarantee
   fulfillment.

   This guard intentionally prevents incomplete
   delivery integrations from being treated as final.
========================================================= */

export function assertFinalDeliveryReady(
    preparedDelivery,
) {
    requireObject(
        preparedDelivery,
        'preparedDelivery',
    );

    const blockers = [];

    if (
        preparedDelivery.deliveryMethodLocked
        !== true
    ) {
        blockers.push(
            'DELIVERY_METHOD_LOCK_REQUIRED',
        );
    }

    if (
        preparedDelivery.priceRevalidated
        !== true
    ) {
        blockers.push(
            'DELIVERY_PRICE_REVALIDATION_REQUIRED',
        );
    }

    if (
        preparedDelivery.expectedPriceVerified
        !== true
    ) {
        blockers.push(
            'EXPECTED_DELIVERY_PRICE_REQUIRED',
        );
    }

    if (
        preparedDelivery.isPickup !== true

        && !DELIVERY_INTEGRATION_CAPABILITIES
            .destinationCoverageVerification
    ) {
        blockers.push(
            'DELIVERY_DESTINATION_UNVERIFIED',
        );
    }

    if (
        preparedDelivery.finalDeliveryVerified
        !== true
    ) {
        blockers.push(
            'FINAL_DELIVERY_VERIFICATION_REQUIRED',
        );
    }

    if (
        blockers.length > 0
    ) {
        throw new DeliveryRepositoryError(
            'Final delivery verification is not yet available.',
            'DELIVERY_INTEGRATION_INCOMPLETE',
            503,
            {
                blockers,
            },
        );
    }

    return preparedDelivery;
}

/* =========================================================
   ORDER DELIVERY SELECT

   Matches the existing orders migration.

   The stored delivery amount and address are
   historical order snapshots.

   Current delivery method metadata must not
   overwrite the original order delivery amount.
========================================================= */

const ORDER_DELIVERY_SELECT = `
    SELECT
        o.id,
        o.order_number,
        o.customer_id,
        o.delivery_method_id,
        o.delivery_address,
        o.delivery_city,
        o.delivery_county,
        o.delivery_country,
        o.delivery_notes,
        o.delivery_amount,
        o.currency,
        o.status,
        o.payment_status,
        o.tracking_number,
        o.tracking_url,
        o.created_at,
        o.updated_at,

        dm.id AS current_method_id,
        dm.name AS current_method_name,
        dm.code AS current_method_code,
        dm.estimated_delivery
            AS current_method_estimated_delivery,
        dm.is_pickup AS current_method_is_pickup,
        dm.is_active AS current_method_is_active

    FROM orders AS o

    LEFT JOIN delivery_methods AS dm
        ON dm.id = o.delivery_method_id
`;

/* =========================================================
   TRACKING URL NORMALIZATION
========================================================= */

function normalizeTrackingUrl(value) {
    if (
        typeof value !== 'string'

        || !value.trim()

        || value.length >
        DELIVERY_REPOSITORY_LIMITS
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
   ORDER DELIVERY RECORD MAPPER
========================================================= */

export function mapOrderDeliveryRecord(
    row,
) {
    if (!row) {
        return null;
    }

    const deliveryMinorUnits =
        deliveryMoneyToMinorUnits(
            row.delivery_amount,
        );

    const currentMethod =
        row.current_method_id == null
            ? null
            : {
                id:
                    String(
                        row.current_method_id,
                    ),

                name:
                    row.current_method_name,

                code:
                    row.current_method_code,

                estimatedDelivery:
                    row.current_method_estimated_delivery
                    ?? null,

                isPickup:
                    normalizeDatabaseBoolean(
                        row.current_method_is_pickup,
                    ),

                isActive:
                    normalizeDatabaseBoolean(
                        row.current_method_is_active,
                    ),

                historicalSnapshot:
                    false,
            };

    return {
        id:
            String(row.id),

        orderId:
            String(row.id),

        orderNumber:
            row.order_number,

        customerId:
            row.customer_id == null
                ? null
                : String(
                    row.customer_id,
                ),

        deliveryMethodId:
            row.delivery_method_id == null
                ? null
                : String(
                    row.delivery_method_id,
                ),

        currentDeliveryMethod:
            currentMethod,

        deliveryAddress: {
            address:
                row.delivery_address ?? null,

            city:
                row.delivery_city ?? null,

            county:
                row.delivery_county ?? null,

            country:
                row.delivery_country,

            notes:
                row.delivery_notes ?? null,
        },

        currency:
            normalizeDeliveryCurrency(
                row.currency,
            ),

        deliveryAmount:
            deliveryMinorUnitsToMoney(
                deliveryMinorUnits,
            ),

        deliveryMinorUnits,

        orderStatus:
            row.status,

        paymentStatus:
            row.payment_status,

        trackingNumber:
            row.tracking_number ?? null,

        trackingUrl:
            normalizeTrackingUrl(
                row.tracking_url,
            ),

        carrier:
            null,

        shipmentId:
            null,

        deliveryStatus:
            null,

        estimatedArrival:
            null,

        deliveredAt:
            null,

        createdAt:
            serializeDate(
                row.created_at,
            ),

        updatedAt:
            serializeDate(
                row.updated_at,
            ),

        historicalDeliveryAmount:
            true,

        historicalMethodSnapshotAvailable:
            false,

        liveTrackingAvailable:
            false,
    };
}

/* =========================================================
   ORDER IDENTIFIER NORMALIZATION
========================================================= */

function normalizeOrderSelection({
    orderId = null,

    orderNumber = null,
} = {}) {
    const id =
        normalizeOptionalIdentifier(
            orderId,
            'orderId',
        );

    const number =
        normalizeText(
            orderNumber,

            'orderNumber',

            DELIVERY_REPOSITORY_LIMITS
                .MAX_ORDER_NUMBER_LENGTH,
        );

    if (
        (id === null)
        === (number === null)
    ) {
        throw new DeliveryRepositoryError(
            'Provide exactly one order identifier.',
            'INVALID_DELIVERY_IDENTIFIER',
            422,
        );
    }

    return {
        orderId:
            id,

        orderNumber:
            number,
    };
}

/* =========================================================
   CUSTOMER-SCOPED ORDER DELIVERY LOOKUP

   Ownership is enforced directly in SQL.

   A customer cannot retrieve another customer's
   delivery information using an order number.
========================================================= */

export async function findCustomerOrderDelivery({
    customerId,

    orderId = null,

    orderNumber = null,
} = {}) {
    assertDeliveryOrdersEnabled();

    if (customerId == null) {
        throw new DeliveryRepositoryError(
            'Verified customer access is required.',
            'CUSTOMER_AUTH_REQUIRED',
            401,
        );
    }

    const verifiedCustomerId =
        normalizeDeliveryIdentifier(
            customerId,
            'customerId',
        );

    const selection =
        normalizeOrderSelection({
            orderId,

            orderNumber,
        });

    const byId =
        selection.orderId !== null;

    const condition =
        byId
            ? 'o.id = ?'
            : 'o.order_number = ?';

    const row =
        await queryOne(
            `
                ${ORDER_DELIVERY_SELECT}

                WHERE o.customer_id = ?

                AND ${condition}

                LIMIT 1
            `,

            [
                verifiedCustomerId,

                byId
                    ? selection.orderId
                    : selection.orderNumber,
            ],
        );

    return mapOrderDeliveryRecord(
        row,
    );
}

/* =========================================================
   REQUIRE CUSTOMER ORDER DELIVERY
========================================================= */

export async function requireCustomerOrderDelivery(
    input,
) {
    const order =
        await findCustomerOrderDelivery(
            input,
        );

    if (!order) {
        throw new DeliveryRepositoryError(
            'The requested order could not be found.',
            'ORDER_NOT_FOUND',
            404,
        );
    }

    return order;
}

/* =========================================================
   CUSTOMER ORDER DELIVERY HISTORY

   Historical records remain accessible even when
   new delivery estimates are disabled.
========================================================= */

export async function listCustomerOrderDeliveries({
    customerId,

    limit =
    DELIVERY_REPOSITORY_LIMITS
        .DEFAULT_PAGE_SIZE,

    offset = 0,
} = {}) {
    assertDeliveryOrdersEnabled();

    if (customerId == null) {
        throw new DeliveryRepositoryError(
            'Verified customer access is required.',
            'CUSTOMER_AUTH_REQUIRED',
            401,
        );
    }

    const verifiedCustomerId =
        normalizeDeliveryIdentifier(
            customerId,
            'customerId',
        );

    const pagination =
        normalizePagination({
            limit,

            offset,
        });

    const rows =
        await queryMany(
            `
                ${ORDER_DELIVERY_SELECT}

                WHERE o.customer_id = ?

                ORDER BY
                    o.created_at DESC,
                    o.id DESC

                LIMIT ?

                OFFSET ?
            `,

            [
                verifiedCustomerId,

                pagination.limit + 1,

                pagination.offset,
            ],
        );

    return {
        items:
            rows
                .slice(
                    0,
                    pagination.limit,
                )
                .map(
                    mapOrderDeliveryRecord,
                ),

        limit:
            pagination.limit,

        offset:
            pagination.offset,

        hasMore:
            rows.length > pagination.limit,
    };
}

/* =========================================================
   CUSTOMER ORDER TRACKING

   Existing schema supports a tracking number
   and tracking URL.

   It does not support carrier events, shipment
   records or real-time tracking history.
========================================================= */

export async function getCustomerOrderTracking(
    input,
) {
    const order =
        await requireCustomerOrderDelivery(
            input,
        );

    const trackingAvailable =
        Boolean(
            order.trackingNumber
            || order.trackingUrl,
        );

    return {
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

        deliveryStatus:
            null,

        deliveryMethodId:
            order.deliveryMethodId,

        deliveryMethod:
            order.currentDeliveryMethod,

        trackingNumber:
            order.trackingNumber,

        trackingUrl:
            order.trackingUrl,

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

        trackingHistoryAvailable:
            false,

        liveTrackingAvailable:
            false,

        updatedAt:
            order.updatedAt,
    };
}

/* =========================================================
   GUEST ORDER ACCESS GUARD

   Email, order number and tracking number alone
   are not sufficient proof of guest order ownership.
========================================================= */

export function assertGuestOrderDeliveryAccess() {
    throw new DeliveryRepositoryError(
        'Verified guest order access is not currently available.',
        'GUEST_ORDER_VERIFICATION_REQUIRED',
        401,
    );
}

/* =========================================================
   DELIVERY REPOSITORY CONFIGURATION
========================================================= */

export function getDeliveryRepositoryConfiguration() {
    const pickupLocationConfigured =
        typeof shippingConfig.pickupLocation
        === 'string'

        && Boolean(
            shippingConfig.pickupLocation.trim(),
        );

    return {
        enabled:
            shippingConfig.enabled,

        estimatesEnabled:
            shippingConfig.enabled

            && shippingConfig.estimatesEnabled,

        country:
            shippingConfig.country,

        currency:
            shippingConfig.currency,

        supportedCountries: [
            shippingConfig.country,
        ],

        pickupEnabled:
            shippingConfig.enabled

            && shippingConfig.pickupEnabled

            && pickupLocationConfigured,

        pickupLocation:
            shippingConfig.enabled

                && shippingConfig.pickupEnabled

                && pickupLocationConfigured

                ? shippingConfig.pickupLocation

                : null,

        pickupLocationConfigured,

        quoteExpiryMinutes:
            shippingConfig.quoteExpiryMinutes,

        ordersEnabled:
            ordersConfig.enabled,

        authoritativeBasePricing:
            true,

        finalDeliveryPricingReady:
            false,

        destinationCoverageVerified:
            false,

        carrierIntegrationEnabled:
            false,

        guestOrderTrackingEnabled:
            false,

        capabilities:
            DELIVERY_INTEGRATION_CAPABILITIES,
    };
}

/* =========================================================
   DEFAULT REPOSITORY EXPORT
========================================================= */

const deliveryRepository = Object.freeze({
    DELIVERY_REPOSITORY_LIMITS,

    DELIVERY_REPOSITORY_ERROR_CODES,

    DELIVERY_INTEGRATION_CAPABILITIES,

    /*
     * Feature guards.
     */

    assertDeliveryEnabled,

    assertDeliveryEstimatesEnabled,

    assertPickupEnabled,

    assertDeliveryOrdersEnabled,

    /*
     * Normalization.
     */

    normalizeDeliveryIdentifier,

    normalizeDeliveryMethodCode,

    normalizeDeliveryCurrency,

    assertDeliveryCurrencySupported,

    normalizeDeliveryMethodSelection,

    normalizeDeliveryDestination,

    normalizeDeliveryAddress,

    assertDeliveryCountrySupported,

    assertNoUnverifiedAddressReference,

    /*
     * Monetary utilities.
     */

    deliveryMoneyToMinorUnits,

    deliveryMinorUnitsToMoney,

    /*
     * Delivery methods.
     */

    mapDeliveryMethod,

    findDeliveryMethod,

    findDeliveryMethodById,

    findDeliveryMethodByCode,

    requireDeliveryMethod,

    assertDeliveryMethodAvailable,

    findAvailableDeliveryMethod,

    listActiveDeliveryMethods,

    listDeliveryMethods,

    listDeliveryMethodsForDestination,

    /*
     * Destination coverage.
     */

    evaluateDeliveryCoverage,

    assertDeliveryCoverageVerified,

    /*
     * Pickup.
     */

    getConfiguredPickupLocation,

    assertSupportedPickupPoint,

    listPickupMethods,

    /*
     * Pricing and estimates.
     */

    getAuthoritativeDeliveryPricing,

    createDeliveryEstimate,

    assertExpectedDeliveryPrice,

    /*
     * Transactional delivery preparation.
     */

    lockDeliveryMethod,

    lockAvailableDeliveryMethod,

    prepareLockedDelivery,

    assertFinalDeliveryReady,

    /*
     * Order delivery records.
     */

    mapOrderDeliveryRecord,

    findCustomerOrderDelivery,

    requireCustomerOrderDelivery,

    listCustomerOrderDeliveries,

    getCustomerOrderTracking,

    assertGuestOrderDeliveryAccess,

    /*
     * Repository configuration.
     */

    getDeliveryRepositoryConfiguration,
});

export default deliveryRepository;
