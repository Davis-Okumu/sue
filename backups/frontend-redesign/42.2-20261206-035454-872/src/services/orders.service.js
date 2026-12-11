import { ordersConfig, checkoutConfig, shippingConfig } from '../config/env.js'

import {
    apiGet,
    apiPost,
    ApiError,
    USE_MOCK_DATA,
} from './api.js'

/* =========================================================
   SUE — ORDERS SERVICE
   ========================================================= */

const CHECKOUT_ENABLED =
    checkoutConfig.enabled

const ORDERS_ENABLED =
    ordersConfig.enabled

const SHIPPING_ENABLED =
    shippingConfig.enabled

const COUPONS_ENABLED =
    checkoutConfig.couponsEnabled

const GUEST_CHECKOUT_ENABLED =
    checkoutConfig.guestCheckoutEnabled

const DEFAULT_CURRENCY = 'KES'

const DEFAULT_PAGE_SIZE = 10

const MAX_PAGE_SIZE = 100

/* =========================================================
   API ENDPOINTS
   ========================================================= */

const ENDPOINTS = Object.freeze({
    checkoutConfig: '/checkout/config',

    deliveryMethods: '/checkout/delivery-methods',

    checkoutQuote: '/checkout/quote',

    validateCoupon: '/checkout/coupons/validate',

    createOrder: '/orders',

    customerOrders: '/account/orders',

    orderDetails: (id) =>
        `/account/orders/${encodeURIComponent(id)}`,

    orderTracking: (id) =>
        `/account/orders/${encodeURIComponent(id)}/tracking`,

    cancelOrder: (id) =>
        `/account/orders/${encodeURIComponent(id)}/cancel`,

    orderConfirmation: '/checkout/confirmation',

    csrf: '/auth/csrf',
})

/* =========================================================
   ORDER STATUSES
   ========================================================= */

export const ORDER_STATUSES = Object.freeze({
    PENDING_PAYMENT: 'pending_payment',
    CONFIRMED: 'confirmed',
    PROCESSING: 'processing',
    READY_FOR_PICKUP: 'ready_for_pickup',
    SHIPPED: 'shipped',
    DELIVERED: 'delivered',
    COMPLETED: 'completed',
    CANCELLED: 'cancelled',
    RETURNED: 'returned',
    REFUNDED: 'refunded',
})

export const PAYMENT_STATUSES = Object.freeze({
    UNPAID: 'unpaid',
    INITIATED: 'initiated',
    PENDING: 'pending',
    AUTHORIZED: 'authorized',
    PAID: 'paid',
    FAILED: 'failed',
    CANCELLED: 'cancelled',
    EXPIRED: 'expired',
    PARTIALLY_REFUNDED: 'partially_refunded',
    REFUNDED: 'refunded',
})

export const FULFILMENT_STATUSES = Object.freeze({
    UNFULFILLED: 'unfulfilled',
    PROCESSING: 'processing',
    READY_FOR_PICKUP: 'ready_for_pickup',
    PARTIALLY_FULFILLED: 'partially_fulfilled',
    SHIPPED: 'shipped',
    IN_TRANSIT: 'in_transit',
    DELIVERED: 'delivered',
    FAILED: 'failed',
    RETURNED: 'returned',
    CANCELLED: 'cancelled',
})

const ORDER_STATUS_LABELS = Object.freeze({
    pending_payment: 'Awaiting Payment',
    confirmed: 'Confirmed',
    processing: 'Processing',
    ready_for_pickup: 'Ready for Pickup',
    shipped: 'Shipped',
    delivered: 'Delivered',
    completed: 'Completed',
    cancelled: 'Cancelled',
    returned: 'Returned',
    refunded: 'Refunded',
})

const PAYMENT_STATUS_LABELS = Object.freeze({
    unpaid: 'Unpaid',
    initiated: 'Payment Initiated',
    pending: 'Payment Pending',
    authorized: 'Authorized',
    paid: 'Paid',
    failed: 'Payment Failed',
    cancelled: 'Payment Cancelled',
    expired: 'Payment Expired',
    partially_refunded: 'Partially Refunded',
    refunded: 'Refunded',
})

const FULFILMENT_STATUS_LABELS = Object.freeze({
    unfulfilled: 'Not Yet Fulfilled',
    processing: 'Preparing Order',
    ready_for_pickup: 'Ready for Pickup',
    partially_fulfilled: 'Partially Fulfilled',
    shipped: 'Shipped',
    in_transit: 'In Transit',
    delivered: 'Delivered',
    failed: 'Delivery Failed',
    returned: 'Returned',
    cancelled: 'Cancelled',
})

/* =========================================================
   ORDER SORT OPTIONS
   ========================================================= */

const ORDER_SORT_OPTIONS = [
    {
        value: 'newest',
        label: 'Newest Orders',
    },
    {
        value: 'oldest',
        label: 'Oldest Orders',
    },
    {
        value: 'total_desc',
        label: 'Highest Order Value',
    },
    {
        value: 'total_asc',
        label: 'Lowest Order Value',
    },
]

/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function createError(
    message,
    code,
    status = 400,
    details = null
) {
    return new ApiError(message, {
        status,
        code,
        details,
    })
}

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function normalizeText(value, fallback = '') {
    return typeof value === 'string'
        ? value.trim()
        : fallback
}

function normalizeId(value) {
    if (
        typeof value !== 'string' &&
        typeof value !== 'number'
    ) {
        return ''
    }

    const id = String(value).trim()

    if (
        !id ||
        id.length > 200 ||
        id === '.' ||
        id === '..' ||
        /[\\/\u0000-\u001f\u007f]/.test(id)
    ) {
        return ''
    }

    return id
}

function requireId(value, label = 'Identifier') {
    const id = normalizeId(value)

    if (!id) {
        throw createError(
            `${label} is required or invalid.`,
            'INVALID_IDENTIFIER'
        )
    }

    return id
}

function normalizeMoney(value) {
    if (
        value === null ||
        value === undefined ||
        value === '' ||
        typeof value === 'boolean'
    ) {
        return null
    }

    const amount = Number(value)

    return Number.isFinite(amount) &&
        amount >= 0
        ? amount
        : null
}

function normalizeInteger(
    value,
    fallback = 0,
    minimum = 0,
    maximum = Number.MAX_SAFE_INTEGER
) {
    const number = Number(value)

    if (!Number.isFinite(number)) {
        return fallback
    }

    return Math.min(
        maximum,
        Math.max(
            minimum,
            Math.floor(number)
        )
    )
}

function normalizeDate(value) {
    if (!value) {
        return null
    }

    const date = new Date(value)

    return Number.isNaN(date.getTime())
        ? null
        : date.toISOString()
}

function normalizeCurrency(value) {
    const currency =
        normalizeText(value).toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : DEFAULT_CURRENCY
}

function normalizeStatus(value, fallback = 'unknown') {
    return normalizeText(value)
        .toLowerCase()
        .replace(/[\s-]+/g, '_') || fallback
}

function normalizeImage(value) {
    const url = normalizeText(value)

    if (!url) {
        return ''
    }

    if (
        url.startsWith('/') &&
        !url.startsWith('//') &&
        !/[\\\u0000-\u0020\u007f]/.test(url)
    ) {
        return url
    }

    try {
        const parsed = new URL(url)

        return (
            parsed.protocol === 'https:' &&
            !parsed.username &&
            !parsed.password
        )
            ? parsed.href
            : ''
    } catch {
        return ''
    }
}

function requireObject(value) {
    if (!isObject(value)) {
        throw createError(
            'The server returned an invalid order response.',
            'INVALID_ORDER_RESPONSE',
            502
        )
    }

    return value
}

/* =========================================================
   FEATURE AVAILABILITY
   ========================================================= */

function ensureOrdersAvailable() {
    if (!ORDERS_ENABLED) {
        throw createError(
            'Order services are currently unavailable.',
            'ORDERS_DISABLED',
            503
        )
    }
}

function ensureLiveOrders() {
    ensureOrdersAvailable()

    if (USE_MOCK_DATA) {
        throw createError(
            'Live order operations are unavailable in preview mode.',
            'MOCK_ORDERS_UNAVAILABLE',
            503
        )
    }
}

function ensureCheckoutAvailable() {
    ensureLiveOrders()

    if (!CHECKOUT_ENABLED) {
        throw createError(
            'Checkout is currently unavailable.',
            'CHECKOUT_DISABLED',
            503
        )
    }
}

/* =========================================================
   REQUEST OPTIONS
   ========================================================= */

function getRequestOptions(options = {}) {
    return {
        signal: options.signal,
        headers: {
            ...(options.headers || {}),
        },
    }
}

async function getMutationOptions(
    options = {},
    idempotencyKey = null
) {
    const requestOptions =
        getRequestOptions(options)

    const response = await apiGet(
        ENDPOINTS.csrf,
        requestOptions
    )

    const csrfToken = normalizeText(
        response?.csrfToken ??
        response?.token
    )

    if (!csrfToken) {
        throw createError(
            'Unable to initialize a secure request.',
            'CSRF_TOKEN_UNAVAILABLE',
            503
        )
    }

    return {
        ...requestOptions,
        headers: {
            ...requestOptions.headers,

            'X-CSRF-Token': csrfToken,

            ...(idempotencyKey
                ? {
                    'Idempotency-Key':
                        idempotencyKey,
                }
                : {}),
        },
    }
}

/* =========================================================
   IDEMPOTENCY
   ========================================================= */

export function createOrderIdempotencyKey() {
    if (
        typeof globalThis.crypto?.randomUUID !==
        'function'
    ) {
        throw createError(
            'A secure checkout session could not be initialized.',
            'IDEMPOTENCY_UNAVAILABLE',
            503
        )
    }

    return `sue-order-${globalThis.crypto.randomUUID()}`
}

function requireIdempotencyKey(value) {
    const key = normalizeText(value)

    if (
        key.length < 16 ||
        key.length > 200 ||
        !/^[A-Za-z0-9_-]+$/.test(key)
    ) {
        throw createError(
            'A valid order request identifier is required.',
            'INVALID_IDEMPOTENCY_KEY'
        )
    }

    return key
}

/* =========================================================
   CUSTOMER NORMALIZATION
   ========================================================= */

function normalizeCustomer(customer) {
    if (!isObject(customer)) {
        return null
    }

    const firstName = normalizeText(
        customer.firstName ??
        customer.first_name
    )

    const lastName = normalizeText(
        customer.lastName ??
        customer.last_name
    )

    return {
        id: normalizeId(
            customer.publicId ??
            customer.public_id ??
            customer.id
        ) || null,

        firstName,

        lastName,

        fullName:
            normalizeText(
                customer.fullName ??
                customer.full_name ??
                customer.name
            ) ||
            [firstName, lastName]
                .filter(Boolean)
                .join(' '),

        email: normalizeText(customer.email),

        phone: normalizeText(
            customer.phone ??
            customer.phoneNumber
        ),
    }
}

/* =========================================================
   ADDRESS NORMALIZATION
   ========================================================= */

function normalizeAddress(address) {
    if (!isObject(address)) {
        return null
    }

    return {
        id: normalizeId(address.id) || null,

        firstName: normalizeText(
            address.firstName ??
            address.first_name
        ),

        lastName: normalizeText(
            address.lastName ??
            address.last_name
        ),

        phone: normalizeText(address.phone),

        country: normalizeText(
            address.country,
            'KE'
        ),

        county: normalizeText(
            address.county ??
            address.region ??
            address.state
        ),

        city: normalizeText(
            address.city ??
            address.town
        ),

        area: normalizeText(
            address.area ??
            address.neighbourhood
        ),

        addressLine1: normalizeText(
            address.addressLine1 ??
            address.address_line_1 ??
            address.address
        ),

        addressLine2: normalizeText(
            address.addressLine2 ??
            address.address_line_2
        ),

        postalCode: normalizeText(
            address.postalCode ??
            address.postal_code
        ),

        landmark: normalizeText(
            address.landmark
        ),
    }
}

/* =========================================================
   ORDER ITEM NORMALIZATION
   ========================================================= */

function normalizeOrderItem(item) {
    if (!isObject(item)) {
        throw createError(
            'An invalid order item was returned.',
            'INVALID_ORDER_ITEM',
            502
        )
    }

    const book = isObject(item.book)
        ? item.book
        : {}

    const quantity = Number(item.quantity)

    if (
        !Number.isSafeInteger(quantity) ||
        quantity < 1
    ) {
        throw createError(
            'An invalid order quantity was returned.',
            'INVALID_ORDER_ITEM',
            502
        )
    }

    return {
        id: normalizeId(
            item.publicId ??
            item.id
        ) || null,

        bookId: normalizeId(
            item.bookId ??
            item.book_id ??
            book.id
        ) || null,

        variantId: normalizeId(
            item.variantId ??
            item.variant_id
        ) || null,

        title: normalizeText(
            item.title ??
            item.bookTitle ??
            item.name ??
            book.title,
            'Book'
        ),

        author: normalizeText(
            item.author ??
            book.author
        ),

        slug: normalizeText(
            item.slug ??
            book.slug
        ),

        sku: normalizeText(item.sku),

        isbn: normalizeText(
            item.isbn ??
            book.isbn
        ),

        format: normalizeText(
            item.format ??
            book.format
        ),

        image: normalizeImage(
            item.image ??
            item.imageUrl ??
            book.image ??
            book.coverImage
        ),

        quantity,

        unitPrice: normalizeMoney(
            item.unitPrice ??
            item.unit_price ??
            item.price
        ),

        discount: normalizeMoney(
            item.discount ??
            item.discountAmount
        ),

        tax: normalizeMoney(
            item.tax ??
            item.taxAmount
        ),

        total: normalizeMoney(
            item.total ??
            item.lineTotal ??
            item.line_total
        ),

        currency: normalizeCurrency(
            item.currency
        ),
    }
}

/* =========================================================
   ORDER TOTALS
   ========================================================= */

function normalizeTotals(totals) {
    const source = requireObject(totals)

    const total = normalizeMoney(
        source.total ??
        source.grandTotal ??
        source.grand_total ??
        source.totalAmount
    )

    if (total === null) {
        throw createError(
            'The server did not provide a valid order total.',
            'INVALID_ORDER_TOTAL',
            502
        )
    }

    return {
        currency: normalizeCurrency(
            source.currency
        ),

        subtotal: normalizeMoney(
            source.subtotal ??
            source.subTotal
        ),

        discount: normalizeMoney(
            source.discount ??
            source.discountAmount
        ),

        deliveryFee: normalizeMoney(
            source.deliveryFee ??
            source.delivery_fee ??
            source.shippingFee
        ),

        tax: normalizeMoney(
            source.tax ??
            source.taxAmount
        ),

        total,

        grandTotal: total,
    }
}

/* =========================================================
   DELIVERY METHOD NORMALIZATION
   ========================================================= */

/* =========================================================
   DELIVERY NORMALIZATION HELPERS
   ========================================================= */

function normalizeDeliveryCurrency(
    value,
    fallback = null
) {
    const currency =
        normalizeText(value).toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : fallback
}

function normalizeDeliveryPrice(value) {
    if (
        typeof value !== 'number' &&
        typeof value !== 'string'
    ) {
        return null
    }

    if (
        typeof value === 'string' &&
        !value.trim()
    ) {
        return null
    }

    return normalizeMoney(value)
}

function normalizeDeliveryDays(value) {
    if (
        value === null ||
        value === undefined ||
        value === '' ||
        typeof value === 'boolean'
    ) {
        return null
    }

    const number = Number(value)

    return Number.isInteger(number) &&
        number >= 0
        ? number
        : null
}

function normalizeDeliveryCountry(value) {
    const country =
        normalizeText(value).toUpperCase()

    if (
        country === 'KENYA' ||
        country === 'KEN'
    ) {
        return 'KE'
    }

    return /^[A-Z]{2}$/.test(country)
        ? country
        : ''
}

/* =========================================================
   DELIVERY METHOD TYPE NORMALIZATION
   ========================================================= */

function normalizeDeliveryMethodType(value) {
    const type = normalizeStatus(value)

    switch (type) {
        case 'doorstep':
        case 'door_to_door':
        case 'home':
        case 'home_delivery':
        case 'courier':
        case 'standard':
        case 'express':
        case 'delivery':
        case 'shipping':
            return 'doorstep'

        case 'pickup':
        case 'pickup_point':
        case 'collection':
        case 'collection_point':
            return 'pickup'

        case 'store':
        case 'store_pickup':
        case 'in_store':
        case 'click_and_collect':
            return 'store'

        case 'digital':
        case 'digital_delivery':
        case 'download':
            return 'digital'

        default:
            return 'unknown'
    }
}

/* =========================================================
   DELIVERY PICKUP POINT NORMALIZATION
   ========================================================= */

function normalizeDeliveryPickupPoint(
    pickupPoint,
    defaultCurrency
) {
    if (!isObject(pickupPoint)) {
        return null
    }

    const id = normalizeId(
        pickupPoint.publicId ??
        pickupPoint.public_id ??
        pickupPoint.id ??
        pickupPoint.code
    )

    const name = normalizeText(
        pickupPoint.name ??
        pickupPoint.label
    )

    if (!id || !name) {
        return null
    }

    const currency =
        normalizeDeliveryCurrency(
            pickupPoint.currency ??
            defaultCurrency
        )

    const rawFee =
        pickupPoint.fee ??
        pickupPoint.price ??
        pickupPoint.cost

    const fee =
        normalizeDeliveryPrice(rawFee)

    const enabled =
        pickupPoint.enabled !== false &&
        pickupPoint.isEnabled !== false &&
        pickupPoint.is_enabled !== false

    const explicitlyAvailable =
        (
            pickupPoint.available ??
            pickupPoint.isAvailable ??
            pickupPoint.is_available
        ) === true

    const hasValidFee =
        rawFee == null ||
        fee !== null

    const available =
        enabled &&
        explicitlyAvailable &&
        hasValidFee &&
        currency !== null &&
        currency === defaultCurrency

    return {
        id,

        code: normalizeText(
            pickupPoint.code
        ),

        name,

        description: normalizeText(
            pickupPoint.description
        ),

        provider: normalizeText(
            pickupPoint.provider
        ),

        address: normalizeText(
            pickupPoint.address ??
            pickupPoint.addressLine1 ??
            pickupPoint.address_line_1
        ),

        country: normalizeDeliveryCountry(
            pickupPoint.countryCode ??
            pickupPoint.country_code ??
            pickupPoint.country
        ),

        county: normalizeText(
            pickupPoint.county ??
            pickupPoint.region
        ),

        city: normalizeText(
            pickupPoint.city ??
            pickupPoint.town
        ),

        area: normalizeText(
            pickupPoint.area ??
            pickupPoint.suburb
        ),

        landmark: normalizeText(
            pickupPoint.landmark
        ),

        openingHours: normalizeText(
            pickupPoint.openingHours ??
            pickupPoint.opening_hours
        ),

        fee,

        price: fee,

        currency,

        enabled,

        available,

        unavailableReason: normalizeText(
            pickupPoint.unavailableReason ??
            pickupPoint.unavailable_reason
        ),

        sortOrder: normalizeInteger(
            pickupPoint.sortOrder ??
            pickupPoint.sort_order,
            0
        ),
    }
}

/* =========================================================
   DELIVERY PICKUP POINT COLLECTION
   ========================================================= */

function normalizeDeliveryPickupPoints(
    pickupPoints,
    currency
) {
    if (!Array.isArray(pickupPoints)) {
        return []
    }

    const normalizedPoints =
        new Map()

    for (const source of pickupPoints) {
        const pickupPoint =
            normalizeDeliveryPickupPoint(
                source,
                currency
            )

        if (
            !pickupPoint ||
            normalizedPoints.has(
                pickupPoint.id
            )
        ) {
            continue
        }

        normalizedPoints.set(
            pickupPoint.id,
            pickupPoint
        )

        if (
            normalizedPoints.size >= 500
        ) {
            break
        }
    }

    return Array.from(
        normalizedPoints.values()
    ).sort(
        (first, second) => {
            if (
                first.available !==
                second.available
            ) {
                return first.available
                    ? -1
                    : 1
            }

            return (
                first.sortOrder -
                second.sortOrder
            )
        }
    )
}

/* =========================================================
   DELIVERY COVERAGE NORMALIZATION
   ========================================================= */

function normalizeDeliveryCoverage(
    values,
    normalizer = normalizeText
) {
    if (!Array.isArray(values)) {
        return []
    }

    const normalizedValues =
        new Set()

    for (const value of values) {
        const source =
            typeof value === 'string'
                ? value
                : value?.code ??
                value?.name ??
                value?.label

        const normalized =
            normalizer(source)

        if (normalized) {
            normalizedValues.add(
                normalized
            )
        }
    }

    return Array.from(
        normalizedValues
    )
}

/* =========================================================
   DELIVERY METHOD NORMALIZATION
   ========================================================= */

function normalizeDeliveryMethod(method) {
    const source =
        requireObject(method)

    const id = requireId(
        source.publicId ??
        source.public_id ??
        source.id ??
        source.code,
        'Delivery method'
    )

    const code = normalizeText(
        source.code
    )

    const name = normalizeText(
        source.name ??
        source.label,
        'Delivery'
    )

    const type =
        normalizeDeliveryMethodType(
            source.type
        )

    const price =
        normalizeDeliveryPrice(
            source.price ??
            source.fee ??
            source.cost
        )

    const currency =
        normalizeDeliveryCurrency(
            source.currency
        )

    const minimumDays =
        normalizeDeliveryDays(
            source.minimumDays ??
            source.minimum_days ??
            source.minimumDeliveryDays ??
            source.minimum_delivery_days ??
            source.minDeliveryDays
        )

    const maximumDays =
        normalizeDeliveryDays(
            source.maximumDays ??
            source.maximum_days ??
            source.maximumDeliveryDays ??
            source.maximum_delivery_days ??
            source.maxDeliveryDays
        )

    const enabled =
        source.enabled !== false &&
        source.isEnabled !== false &&
        source.is_enabled !== false

    const explicitlyAvailable =
        (
            source.available ??
            source.isAvailable ??
            source.is_available
        ) === true

    /* =====================================================
       DELIVERY REQUIREMENTS
       ===================================================== */

    const requiresPickupPoint =
        source.requiresPickupPoint === true ||
        source.requires_pickup_point === true ||
        type === 'pickup' ||
        type === 'store'

    const explicitAddressRequirement =
        source.requiresAddress ??
        source.requires_address

    const requiresAddress =
        explicitAddressRequirement == null
            ? type === 'doorstep'
            : explicitAddressRequirement === true

    /* =====================================================
       DELIVERY PICKUP POINTS
       ===================================================== */

    const pickupPoints =
        normalizeDeliveryPickupPoints(
            source.pickupPoints ??
            source.pickup_points ??
            source.collectionPoints ??
            source.collection_points,
            currency
        )

    const availablePickupPoints =
        pickupPoints.filter(
            (point) =>
                point.available === true
        )

    /* =====================================================
       DELIVERY COVERAGE
       ===================================================== */

    const supportedCountries =
        normalizeDeliveryCoverage(
            source.supportedCountries ??
            source.supported_countries,
            normalizeDeliveryCountry
        )

    const supportedCounties =
        normalizeDeliveryCoverage(
            source.supportedCounties ??
            source.supported_counties
        )

    const supportedCities =
        normalizeDeliveryCoverage(
            source.supportedCities ??
            source.supported_cities
        )

    const supportedAreas =
        normalizeDeliveryCoverage(
            source.supportedAreas ??
            source.supported_areas
        )

    /* =====================================================
       DELIVERY AVAILABILITY
       ===================================================== */

    const hasValidDeliveryRange =
        minimumDays === null ||
        maximumDays === null ||
        maximumDays >= minimumDays

    const available =
        enabled &&
        explicitlyAvailable &&
        type !== 'unknown' &&
        price !== null &&
        currency !== null &&
        hasValidDeliveryRange &&
        (
            !requiresPickupPoint ||
            availablePickupPoints.length > 0
        )

    /* =====================================================
       UNAVAILABLE REASON
       ===================================================== */

    let unavailableReason =
        normalizeText(
            source.unavailableReason ??
            source.unavailable_reason
        )

    if (
        !available &&
        !unavailableReason
    ) {
        if (!enabled) {
            unavailableReason =
                'This delivery method is disabled.'
        } else if (type === 'unknown') {
            unavailableReason =
                'This delivery method is not supported.'
        } else if (price === null) {
            unavailableReason =
                'Delivery pricing is currently unavailable.'
        } else if (currency === null) {
            unavailableReason =
                'The delivery currency is unavailable.'
        } else if (
            !hasValidDeliveryRange
        ) {
            unavailableReason =
                'The estimated delivery period is invalid.'
        } else if (
            requiresPickupPoint &&
            availablePickupPoints.length === 0
        ) {
            unavailableReason =
                'No pickup points are currently available.'
        } else {
            unavailableReason =
                'This delivery method is unavailable for the selected destination.'
        }
    }

    /* =====================================================
       NORMALIZED DELIVERY METHOD
       ===================================================== */

    return {
        id,

        code,

        name,

        description: normalizeText(
            source.description
        ),

        type,

        provider: normalizeText(
            source.provider ??
            source.carrier
        ),

        providerCode: normalizeText(
            source.providerCode ??
            source.provider_code
        ),

        price,

        fee: price,

        currency,

        estimatedDelivery: normalizeText(
            source.estimatedDelivery ??
            source.estimated_delivery
        ),

        minimumDays,

        maximumDays,

        minimumDeliveryDays:
            minimumDays,

        maximumDeliveryDays:
            maximumDays,

        enabled,

        available,

        recommended:
            source.recommended === true ||
            source.isRecommended === true ||
            source.is_recommended === true,

        requiresAddress,

        requiresPickupPoint,

        pickupPoints,

        availablePickupPoints,

        pickupPointCount:
            pickupPoints.length,

        availablePickupPointCount:
            availablePickupPoints.length,

        supportedCountries,

        supportedCounties,

        supportedCities,

        supportedAreas,

        unavailableReason,

        sortOrder: normalizeInteger(
            source.sortOrder ??
            source.sort_order,
            0
        ),

        updatedAt: normalizeDate(
            source.updatedAt ??
            source.updated_at
        ),
    }
}

/* =========================================================
   SHIPMENT NORMALIZATION
   ========================================================= */

function normalizeShipment(shipment) {
    if (!isObject(shipment)) {
        return null
    }

    return {
        id: normalizeId(
            shipment.publicId ??
            shipment.id
        ) || null,

        provider: normalizeText(
            shipment.provider ??
            shipment.carrier
        ),

        trackingNumber: normalizeText(
            shipment.trackingNumber ??
            shipment.tracking_number
        ),

        status: normalizeStatus(
            shipment.status
        ),

        shippedAt: normalizeDate(
            shipment.shippedAt ??
            shipment.shipped_at
        ),

        deliveredAt: normalizeDate(
            shipment.deliveredAt ??
            shipment.delivered_at
        ),

        estimatedDeliveryAt: normalizeDate(
            shipment.estimatedDeliveryAt
        ),
    }
}

/* =========================================================
   ORDER NORMALIZATION
   ========================================================= */

function normalizeOrder(order) {
    const source = requireObject(order)

    const id = requireId(
        source.publicId ??
        source.public_id ??
        source.id,
        'Order identifier'
    )

    const status = normalizeStatus(
        source.status ??
        source.orderStatus
    )

    const paymentStatus = normalizeStatus(
        source.paymentStatus ??
        source.payment_status ??
        source.payment?.status
    )

    const fulfilmentStatus = normalizeStatus(
        source.fulfilmentStatus ??
        source.fulfillmentStatus ??
        source.fulfilment_status
    )

    const items = Array.isArray(source.items)
        ? source.items.map(normalizeOrderItem)
        : []

    return {
        id,

        orderNumber: normalizeText(
            source.orderNumber ??
            source.order_number ??
            source.reference
        ),

        status,

        statusLabel:
            getOrderStatusLabel(status),

        paymentStatus,

        paymentStatusLabel:
            getPaymentStatusLabel(paymentStatus),

        fulfilmentStatus,

        fulfilmentStatusLabel:
            getFulfilmentStatusLabel(
                fulfilmentStatus
            ),

        customer: normalizeCustomer(
            source.customer
        ),

        items,

        itemCount: normalizeInteger(
            source.itemCount ??
            items.reduce(
                (total, item) =>
                    total + item.quantity,
                0
            )
        ),

        totals: normalizeTotals(
            source.totals ??
            source.pricing ??
            source
        ),

        deliveryAddress: normalizeAddress(
            source.deliveryAddress ??
            source.shippingAddress
        ),

        billingAddress: normalizeAddress(
            source.billingAddress
        ),

        deliveryMethod:
            isObject(source.deliveryMethod)
                ? normalizeDeliveryMethod(
                    source.deliveryMethod
                )
                : null,

        paymentMethod: normalizeText(
            source.paymentMethod ??
            source.payment_method ??
            source.payment?.method
        ),

        shipments:
            Array.isArray(source.shipments)
                ? source.shipments
                    .map(normalizeShipment)
                    .filter(Boolean)
                : [],

        canCancel:
            source.canCancel === true,

        canTrack:
            source.canTrack === true,

        canPay:
            source.canPay === true,

        createdAt: normalizeDate(
            source.createdAt ??
            source.created_at
        ),

        updatedAt: normalizeDate(
            source.updatedAt ??
            source.updated_at
        ),

        paidAt: normalizeDate(
            source.paidAt ??
            source.paid_at
        ),

        cancelledAt: normalizeDate(
            source.cancelledAt ??
            source.cancelled_at
        ),

        deliveredAt: normalizeDate(
            source.deliveredAt ??
            source.delivered_at
        ),

        cancellationReason: normalizeText(
            source.cancellationReason
        ),
    }
}

/* =========================================================
   PAGINATION
   ========================================================= */

function normalizePagination(
    pagination,
    page,
    limit,
    itemCount
) {
    const source = isObject(pagination)
        ? pagination
        : {}

    const currentPage = normalizeInteger(
        source.currentPage ??
        source.page,
        page,
        1
    )

    const pageSize = normalizeInteger(
        source.pageSize ??
        source.limit,
        limit,
        1,
        MAX_PAGE_SIZE
    )

    const totalValue =
        source.total ??
        source.totalItems

    const total =
        totalValue === undefined ||
            totalValue === null
            ? null
            : normalizeInteger(totalValue)

    const totalPages =
        total === null
            ? null
            : Math.ceil(total / pageSize)

    return {
        page: currentPage,

        currentPage,

        limit: pageSize,

        pageSize,

        total,

        totalItems: total,

        totalPages,

        hasNextPage:
            typeof source.hasNextPage === 'boolean'
                ? source.hasNextPage
                : totalPages === null
                    ? itemCount === pageSize
                    : currentPage < totalPages,

        hasPreviousPage:
            currentPage > 1,
    }
}

/* =========================================================
   ORDER QUERY PARAMETERS
   ========================================================= */

function normalizeOrderQuery(query = {}) {
    const params = {
        page: normalizeInteger(
            query.page,
            1,
            1
        ),

        limit: normalizeInteger(
            query.limit ??
            query.pageSize,
            DEFAULT_PAGE_SIZE,
            1,
            MAX_PAGE_SIZE
        ),
    }

    const search = normalizeText(
        query.search
    ).slice(0, 200)

    if (search) {
        params.search = search
    }

    const status = normalizeStatus(
        query.status,
        ''
    )

    if (
        Object.values(ORDER_STATUSES)
            .includes(status)
    ) {
        params.status = status
    }

    const paymentStatus = normalizeStatus(
        query.paymentStatus,
        ''
    )

    if (
        Object.values(PAYMENT_STATUSES)
            .includes(paymentStatus)
    ) {
        params.paymentStatus = paymentStatus
    }

    const fulfilmentStatus = normalizeStatus(
        query.fulfilmentStatus,
        ''
    )

    if (
        Object.values(FULFILMENT_STATUSES)
            .includes(fulfilmentStatus)
    ) {
        params.fulfilmentStatus =
            fulfilmentStatus
    }

    const sort = normalizeText(
        query.sort,
        'newest'
    )

    params.sort =
        ORDER_SORT_OPTIONS.some(
            (option) => option.value === sort
        )
            ? sort
            : 'newest'

    const from = normalizeDate(
        query.createdFrom
    )

    const to = normalizeDate(
        query.createdTo
    )

    if (from && to && from > to) {
        throw createError(
            'The selected order date range is invalid.',
            'INVALID_DATE_RANGE'
        )
    }

    if (from) {
        params.createdFrom = from
    }

    if (to) {
        params.createdTo = to
    }

    return params
}

/* =========================================================
   CHECKOUT CUSTOMER VALIDATION
   ========================================================= */

function validateCheckoutCustomer(customer) {
    if (!isObject(customer)) {
        throw createError(
            'Customer information is required.',
            'CUSTOMER_REQUIRED'
        )
    }

    const firstName = normalizeText(
        customer.firstName
    )

    const lastName = normalizeText(
        customer.lastName
    )

    const email = normalizeText(
        customer.email
    ).toLowerCase()

    const phone = normalizeText(
        customer.phone
    ).replace(/[\s()-]/g, '')

    const fields = {}

    if (!firstName || firstName.length > 100) {
        fields.firstName =
            'Enter a valid first name.'
    }

    if (!lastName || lastName.length > 100) {
        fields.lastName =
            'Enter a valid last name.'
    }

    if (
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
        fields.email =
            'Enter a valid email address.'
    }

    if (
        phone &&
        !/^\+?[0-9]{7,15}$/.test(phone)
    ) {
        fields.phone =
            'Enter a valid phone number.'
    }

    if (Object.keys(fields).length) {
        throw createError(
            'Please review your customer information.',
            'VALIDATION_ERROR',
            422,
            { fields }
        )
    }

    return {
        firstName,
        lastName,
        email,
        phone,
    }
}

/* =========================================================
   CHECKOUT ADDRESS VALIDATION
   ========================================================= */

function validateCheckoutAddress(address) {
    if (!isObject(address)) {
        throw createError(
            'A delivery address is required.',
            'DELIVERY_ADDRESS_REQUIRED'
        )
    }

    const normalized =
        normalizeAddress(address)

    const fields = {}

    if (
        !normalized.county ||
        normalized.county.length > 100
    ) {
        fields.county =
            'Enter a valid county.'
    }

    if (
        !normalized.city ||
        normalized.city.length > 100
    ) {
        fields.city =
            'Enter a valid town or city.'
    }

    if (
        !normalized.addressLine1 ||
        normalized.addressLine1.length > 250
    ) {
        fields.addressLine1 =
            'Enter a valid delivery address.'
    }

    if (normalized.country !== 'KE') {
        fields.country =
            'This checkout currently supports Kenya.'
    }

    if (normalized.area.length > 150) {
        fields.area =
            'The area name is too long.'
    }

    if (normalized.addressLine2.length > 250) {
        fields.addressLine2 =
            'The additional address is too long.'
    }

    if (normalized.landmark.length > 250) {
        fields.landmark =
            'The landmark is too long.'
    }

    if (normalized.postalCode.length > 20) {
        fields.postalCode =
            'Enter a valid postal code.'
    }

    if (
        normalized.phone &&
        !/^\+?[0-9]{7,15}$/.test(
            normalized.phone
                .replace(/[\s()-]/g, '')
        )
    ) {
        fields.phone =
            'Enter a valid delivery phone number.'
    }

    if (Object.keys(fields).length) {
        throw createError(
            'Please review your delivery address.',
            'VALIDATION_ERROR',
            422,
            { fields }
        )
    }

    return normalized
}

/* =========================================================
   COUPON VALIDATION
   ========================================================= */

function normalizeCouponCode(value) {
    const code = normalizeText(value)
        .toUpperCase()

    if (!code) {
        return ''
    }

    if (
        code.length > 64 ||
        !/^[A-Z0-9_-]+$/.test(code)
    ) {
        throw createError(
            'Enter a valid coupon code.',
            'INVALID_COUPON_CODE'
        )
    }

    return code
}

/* =========================================================
   CHECKOUT CONFIGURATION
   ========================================================= */

export async function getCheckoutConfig(
    options = {}
) {
    ensureOrdersAvailable()

    if (
        USE_MOCK_DATA ||
        !CHECKOUT_ENABLED
    ) {
        return {
            enabled: false,

            isMock: USE_MOCK_DATA,

            currency: DEFAULT_CURRENCY,

            guestCheckoutEnabled: false,

            shippingEnabled: false,

            couponsEnabled: false,

            paymentMethods: [],

            supportedCountries: ['KE'],

            message:
                'Checkout is currently unavailable.',
        }
    }

    const response = await apiGet(
        ENDPOINTS.checkoutConfig,
        getRequestOptions(options)
    )

    const config = requireObject(
        response?.config ?? response
    )

    return {
        enabled:
            config.enabled === true,

        isMock: false,

        currency: normalizeCurrency(
            config.currency
        ),

        guestCheckoutEnabled:
            GUEST_CHECKOUT_ENABLED &&
            config.guestCheckoutEnabled === true,

        shippingEnabled:
            SHIPPING_ENABLED &&
            config.shippingEnabled === true,

        couponsEnabled:
            COUPONS_ENABLED &&
            config.couponsEnabled === true,

        paymentMethods:
            Array.isArray(config.paymentMethods)
                ? config.paymentMethods
                : [],

        supportedCountries:
            Array.isArray(config.supportedCountries)
                ? config.supportedCountries
                : ['KE'],

        message: normalizeText(
            config.message
        ),
    }
}

/* =========================================================
   DELIVERY METHODS
   ========================================================= */

export async function getDeliveryMethods(
    query = {},
    options = {}
) {
    ensureOrdersAvailable()

    if (
        USE_MOCK_DATA ||
        !CHECKOUT_ENABLED ||
        !SHIPPING_ENABLED
    ) {
        return []
    }

    const params = {
        country: normalizeText(
            query.country,
            'KE'
        ),

        county: normalizeText(
            query.county
        ),

        city: normalizeText(
            query.city
        ),

        area: normalizeText(
            query.area
        ),
    }

    const response = await apiGet(
        ENDPOINTS.deliveryMethods,
        {
            ...getRequestOptions(options),
            params,
        }
    )

    const methods =
        Array.isArray(response)
            ? response
            : response?.items ??
            response?.methods

    if (!Array.isArray(methods)) {
        throw createError(
            'Invalid delivery methods response.',
            'INVALID_DELIVERY_RESPONSE',
            502
        )
    }

    return methods.map(
        normalizeDeliveryMethod
    )
}

/* =========================================================
   CHECKOUT QUOTATION
   ========================================================= */

export async function getCheckoutQuote(
    payload = {},
    options = {}
) {
    ensureCheckoutAvailable()

    const request = {
        cartId: requireId(
            payload.cartId,
            'Shopping cart'
        ),
    }

    if (payload.deliveryMethodId) {
        request.deliveryMethodId =
            requireId(
                payload.deliveryMethodId,
                'Delivery method'
            )
    }

    if (payload.deliveryAddress) {
        request.deliveryAddress =
            validateCheckoutAddress(
                payload.deliveryAddress
            )
    }

    if (payload.pickupPointId) {
        request.pickupPointId =
            requireId(
                payload.pickupPointId,
                'Pickup point'
            )
    }

    if (payload.couponCode) {
        if (!COUPONS_ENABLED) {
            throw createError(
                'Coupons are currently unavailable.',
                'COUPONS_DISABLED'
            )
        }

        request.couponCode =
            normalizeCouponCode(
                payload.couponCode
            )
    }

    const response = await apiPost(
        ENDPOINTS.checkoutQuote,
        request,
        await getMutationOptions(options)
    )

    const quote = requireObject(
        response?.quote ?? response
    )

    return {
        id: requireId(
            quote.publicId ??
            quote.id ??
            quote.quoteId,
            'Checkout quotation'
        ),

        cartId: normalizeId(
            quote.cartId
        ) || request.cartId,

        valid: quote.valid === true,

        items:
            Array.isArray(quote.items)
                ? quote.items.map(
                    normalizeOrderItem
                )
                : [],

        totals: normalizeTotals(
            quote.totals ??
            quote.pricing
        ),

        deliveryMethod:
            isObject(quote.deliveryMethod)
                ? normalizeDeliveryMethod(
                    quote.deliveryMethod
                )
                : null,

        coupon: isObject(quote.coupon)
            ? {
                code: normalizeText(
                    quote.coupon.code
                ),

                discount: normalizeMoney(
                    quote.coupon.discount
                ),
            }
            : null,

        issues:
            Array.isArray(quote.issues)
                ? quote.issues
                : [],

        expiresAt: normalizeDate(
            quote.expiresAt
        ),

        createdAt: normalizeDate(
            quote.createdAt
        ),
    }
}

/* =========================================================
   VALIDATE COUPON
   ========================================================= */

export async function validateCoupon(
    couponCode,
    cartId,
    options = {}
) {
    ensureCheckoutAvailable()

    if (!COUPONS_ENABLED) {
        throw createError(
            'Coupons are currently unavailable.',
            'COUPONS_DISABLED'
        )
    }

    const code = normalizeCouponCode(
        couponCode
    )

    if (!code) {
        throw createError(
            'Enter a coupon code.',
            'COUPON_REQUIRED'
        )
    }

    const response = await apiPost(
        ENDPOINTS.validateCoupon,
        {
            code,

            cartId: requireId(
                cartId,
                'Shopping cart'
            ),
        },
        await getMutationOptions(options)
    )

    const coupon = requireObject(
        response?.coupon ?? response
    )

    return {
        code,

        valid: coupon.valid === true,

        discount: normalizeMoney(
            coupon.discount ??
            coupon.discountAmount
        ),

        message: normalizeText(
            coupon.message
        ),

        currency: normalizeCurrency(
            coupon.currency
        ),
    }
}

/* =========================================================
   CREATE ORDER
   ========================================================= */

export async function createOrder(
    payload = {},
    options = {}
) {
    ensureCheckoutAvailable()

    if (
        payload.guestCheckout === true &&
        !GUEST_CHECKOUT_ENABLED
    ) {
        throw createError(
            'Please sign in before placing an order.',
            'AUTHENTICATION_REQUIRED',
            401
        )
    }

    if (
        payload.acceptedTerms !== true ||
        payload.acceptedPrivacyPolicy !== true
    ) {
        throw createError(
            'The checkout terms and privacy policy must be accepted.',
            'CHECKOUT_CONSENT_REQUIRED',
            422
        )
    }

    const idempotencyKey =
        requireIdempotencyKey(
            options.idempotencyKey ??
            payload.idempotencyKey
        )

    const request = {
        cartId: requireId(
            payload.cartId,
            'Shopping cart'
        ),

        quoteId: requireId(
            payload.quoteId,
            'Checkout quotation'
        ),

        customer:
            validateCheckoutCustomer(
                payload.customer
            ),

        guestCheckout:
            payload.guestCheckout === true,

        deliveryMethodId: requireId(
            payload.deliveryMethodId,
            'Delivery method'
        ),

        acceptedTerms: true,

        acceptedPrivacyPolicy: true,
    }

    if (payload.deliveryAddress) {
        request.deliveryAddress =
            validateCheckoutAddress(
                payload.deliveryAddress
            )
    }

    if (payload.billingAddress) {
        request.billingAddress =
            validateCheckoutAddress(
                payload.billingAddress
            )
    }

    if (payload.pickupPointId) {
        request.pickupPointId =
            requireId(
                payload.pickupPointId,
                'Pickup point'
            )
    }

    const paymentMethod = normalizeText(
        payload.paymentMethod
    )

    if (
        !paymentMethod ||
        !/^[a-z0-9_-]{1,64}$/.test(paymentMethod)
    ) {
        throw createError(
            'Select a valid payment method.',
            'INVALID_PAYMENT_METHOD'
        )
    }

    request.paymentMethod = paymentMethod

    const notes = normalizeText(
        payload.notes
    )

    if (notes.length > 500) {
        throw createError(
            'Order notes must not exceed 500 characters.',
            'INVALID_ORDER_NOTES'
        )
    }

    if (notes) {
        request.notes = notes
    }

    if (payload.termsVersion) {
        request.termsVersion =
            requireId(
                payload.termsVersion,
                'Terms version'
            )
    }

    if (payload.privacyPolicyVersion) {
        request.privacyPolicyVersion =
            requireId(
                payload.privacyPolicyVersion,
                'Privacy policy version'
            )
    }

    const response = await apiPost(
        ENDPOINTS.createOrder,
        request,
        await getMutationOptions(
            options,
            idempotencyKey
        )
    )

    const result = requireObject(response)

    return {
        order: normalizeOrder(
            result.order ?? result
        ),

        requiresPayment:
            result.requiresPayment === true,

        idempotencyKey,
    }
}

/* =========================================================
   CUSTOMER ORDER HISTORY
   ========================================================= */

export async function getMyOrders(
    query = {},
    options = {}
) {
    ensureOrdersAvailable()

    const params =
        normalizeOrderQuery(query)

    if (USE_MOCK_DATA) {
        return {
            items: [],

            pagination:
                normalizePagination(
                    { total: 0 },
                    params.page,
                    params.limit,
                    0
                ),

            isMock: true,
        }
    }

    const response = await apiGet(
        ENDPOINTS.customerOrders,
        {
            ...getRequestOptions(options),
            params,
        }
    )

    const items =
        Array.isArray(response)
            ? response
            : response?.items ??
            response?.orders

    if (!Array.isArray(items)) {
        throw createError(
            'Invalid order history response.',
            'INVALID_ORDERS_RESPONSE',
            502
        )
    }

    return {
        items: items.map(normalizeOrder),

        pagination:
            normalizePagination(
                response?.pagination,
                params.page,
                params.limit,
                items.length
            ),

        isMock: false,
    }
}

/* =========================================================
   GET ORDER DETAILS
   ========================================================= */

export async function getOrderById(
    orderId,
    options = {}
) {
    ensureLiveOrders()

    const id = requireId(
        orderId,
        'Order identifier'
    )

    const response = await apiGet(
        ENDPOINTS.orderDetails(id),
        getRequestOptions(options)
    )

    return normalizeOrder(
        response?.order ?? response
    )
}

/* =========================================================
   ORDER CONFIRMATION
   ========================================================= */

export async function getOrderConfirmation(
    orderId,
    options = {}
) {
    ensureLiveOrders()

    const id = requireId(
        orderId,
        'Order identifier'
    )

    const response = await apiPost(
        ENDPOINTS.orderConfirmation,
        {
            orderId: id,
        },
        await getMutationOptions(options)
    )

    return normalizeOrder(
        response?.order ?? response
    )
}

/* =========================================================
   ORDER TRACKING
   ========================================================= */

export async function getOrderTracking(
    orderId,
    options = {}
) {
    ensureLiveOrders()

    const id = requireId(
        orderId,
        'Order identifier'
    )

    const response = await apiGet(
        ENDPOINTS.orderTracking(id),
        getRequestOptions(options)
    )

    const tracking = requireObject(
        response?.tracking ?? response
    )

    const events =
        Array.isArray(tracking.events)
            ? tracking.events
                .filter(isObject)
                .map((event) => ({
                    id: normalizeId(
                        event.id
                    ) || null,

                    status: normalizeStatus(
                        event.status
                    ),

                    title: normalizeText(
                        event.title
                    ),

                    description: normalizeText(
                        event.description
                    ),

                    location: normalizeText(
                        event.location
                    ),

                    occurredAt: normalizeDate(
                        event.occurredAt ??
                        event.createdAt
                    ),
                }))
            : []

    return {
        orderId: id,

        status: normalizeStatus(
            tracking.status
        ),

        provider: normalizeText(
            tracking.provider
        ),

        trackingNumber: normalizeText(
            tracking.trackingNumber
        ),

        estimatedDeliveryAt: normalizeDate(
            tracking.estimatedDeliveryAt
        ),

        shipments:
            Array.isArray(tracking.shipments)
                ? tracking.shipments
                    .map(normalizeShipment)
                    .filter(Boolean)
                : [],

        events,

        updatedAt: normalizeDate(
            tracking.updatedAt
        ),
    }
}

/* =========================================================
   ORDER CANCELLATION
   ========================================================= */

export async function cancelOrder(
    orderId,
    payload = {},
    options = {}
) {
    ensureLiveOrders()

    const id = requireId(
        orderId,
        'Order identifier'
    )

    const reason = normalizeText(
        payload.reason
    )

    if (reason.length > 500) {
        throw createError(
            'Cancellation reason must not exceed 500 characters.',
            'INVALID_CANCELLATION_REASON'
        )
    }

    const idempotencyKey =
        requireIdempotencyKey(
            options.idempotencyKey ??
            payload.idempotencyKey
        )

    const response = await apiPost(
        ENDPOINTS.cancelOrder(id),
        {
            reason,
        },
        await getMutationOptions(
            options,
            idempotencyKey
        )
    )

    const result = requireObject(response)

    return {
        order: normalizeOrder(
            result.order ?? result
        ),

        cancellationRequested:
            result.cancellationRequested === true,

        message: normalizeText(
            result.message
        ),
    }
}

/* =========================================================
   ORDER STATUS HELPERS
   ========================================================= */

export function getOrderStatusLabel(status) {
    return (
        ORDER_STATUS_LABELS[
        normalizeStatus(status)
        ] ?? 'Unknown Status'
    )
}

export function getPaymentStatusLabel(status) {
    return (
        PAYMENT_STATUS_LABELS[
        normalizeStatus(status)
        ] ?? 'Unknown Payment Status'
    )
}

export function getFulfilmentStatusLabel(status) {
    return (
        FULFILMENT_STATUS_LABELS[
        normalizeStatus(status)
        ] ?? 'Unknown Delivery Status'
    )
}

export function isOrderPaid(order) {
    return (
        normalizeStatus(
            order?.paymentStatus
        ) === PAYMENT_STATUSES.PAID
    )
}

export function isOrderCompleted(order) {
    return [
        ORDER_STATUSES.DELIVERED,
        ORDER_STATUSES.COMPLETED,
    ].includes(
        normalizeStatus(order?.status)
    )
}

export function isOrderCancelled(order) {
    return (
        normalizeStatus(order?.status) ===
        ORDER_STATUSES.CANCELLED
    )
}

export function canCancelOrder(order) {
    return order?.canCancel === true
}

export function canTrackOrder(order) {
    return order?.canTrack === true
}

export function canPayForOrder(order) {
    return (
        order?.canPay === true &&
        !isOrderPaid(order) &&
        !isOrderCancelled(order)
    )
}

/* =========================================================
   ORDER FILTER OPTIONS
   ========================================================= */

export function getOrderStatusOptions() {
    return Object.entries(
        ORDER_STATUS_LABELS
    ).map(([value, label]) => ({
        value,
        label,
    }))
}

export function getPaymentStatusOptions() {
    return Object.entries(
        PAYMENT_STATUS_LABELS
    ).map(([value, label]) => ({
        value,
        label,
    }))
}

export function getFulfilmentStatusOptions() {
    return Object.entries(
        FULFILMENT_STATUS_LABELS
    ).map(([value, label]) => ({
        value,
        label,
    }))
}

export function getOrderSortOptions() {
    return ORDER_SORT_OPTIONS.map(
        (option) => ({ ...option })
    )
}

/* =========================================================
   SERVICE STATUS
   ========================================================= */

export function getOrdersServiceStatus() {
    return {
        mode: USE_MOCK_DATA
            ? 'mock'
            : 'api',

        isMock: USE_MOCK_DATA,

        ordersEnabled:
            ORDERS_ENABLED,

        checkoutEnabled:
            ORDERS_ENABLED &&
            CHECKOUT_ENABLED &&
            !USE_MOCK_DATA,

        shippingEnabled:
            ORDERS_ENABLED &&
            CHECKOUT_ENABLED &&
            SHIPPING_ENABLED &&
            !USE_MOCK_DATA,

        couponsEnabled:
            ORDERS_ENABLED &&
            CHECKOUT_ENABLED &&
            COUPONS_ENABLED &&
            !USE_MOCK_DATA,

        guestCheckoutEnabled:
            ORDERS_ENABLED &&
            CHECKOUT_ENABLED &&
            GUEST_CHECKOUT_ENABLED &&
            !USE_MOCK_DATA,

        currency: DEFAULT_CURRENCY,
    }
}

/* =========================================================
   ERROR MESSAGE HELPERS
   ========================================================= */

export function getOrderErrorMessage(error) {
    const code = error?.code

    const status = Number(
        error?.status ??
        error?.response?.status
    )

    switch (code) {
        case 'CHECKOUT_DISABLED':
        case 'ORDERS_DISABLED':
            return 'Checkout is currently unavailable.'

        case 'MOCK_ORDERS_UNAVAILABLE':
            return 'Order placement is unavailable in preview mode.'

        case 'CART_EMPTY':
            return 'Your shopping cart is empty.'

        case 'CART_CHANGED':
            return 'Your cart has changed. Please review your items.'

        case 'QUOTE_EXPIRED':
        case 'INVALID_QUOTE':
            return 'Your checkout quotation has expired. Please refresh it.'

        case 'PRICE_CHANGED':
            return 'One or more prices have changed. Please review your order.'

        case 'INSUFFICIENT_STOCK':
        case 'OUT_OF_STOCK':
            return 'Some items are no longer available in the requested quantities.'

        case 'INVALID_COUPON':
        case 'COUPON_EXPIRED':
            return 'This coupon is invalid or has expired.'

        case 'DELIVERY_UNAVAILABLE':
            return 'Delivery is unavailable for the selected location.'

        case 'ORDER_NOT_FOUND':
            return 'The requested order could not be found.'

        case 'ORDER_NOT_CANCELLABLE':
            return 'This order is no longer eligible for cancellation.'

        case 'IDEMPOTENCY_CONFLICT':
            return 'This order request conflicts with an earlier request. Please review your checkout.'

        case 'VALIDATION_ERROR':
            return 'Please review the information you entered.'

        default:
            break
    }

    if (status === 401) {
        return 'Please sign in to continue.'
    }

    if (status === 403) {
        return 'You do not have permission to access this order.'
    }

    if (status === 404) {
        return 'The requested order information could not be found.'
    }

    if (status === 429) {
        return 'Too many requests. Please try again shortly.'
    }

    return 'Unable to complete your request. Please try again.'
}

/* =========================================================
   COMPATIBILITY ALIASES
   ========================================================= */

export const getOrders =
    getMyOrders

export const getCustomerOrders =
    getMyOrders

export const getOrder =
    getOrderById

export const getOrderDetails =
    getOrderById

export const placeOrder =
    createOrder

export const calculateCheckout =
    getCheckoutQuote

export const trackOrder =
    getOrderTracking

/* =========================================================
   DEFAULT EXPORT
   ========================================================= */

const ordersService = {
    ORDER_STATUSES,

    PAYMENT_STATUSES,

    FULFILMENT_STATUSES,

    getCheckoutConfig,

    getDeliveryMethods,

    getCheckoutQuote,

    calculateCheckout,

    validateCoupon,

    createOrder,

    placeOrder,

    getMyOrders,

    getOrders,

    getCustomerOrders,

    getOrderById,

    getOrder,

    getOrderDetails,

    getOrderConfirmation,

    getOrderTracking,

    trackOrder,

    cancelOrder,

    createOrderIdempotencyKey,

    getOrderStatusLabel,

    getPaymentStatusLabel,

    getFulfilmentStatusLabel,

    isOrderPaid,

    isOrderCompleted,

    isOrderCancelled,

    canCancelOrder,

    canTrackOrder,

    canPayForOrder,

    getOrderStatusOptions,

    getPaymentStatusOptions,

    getFulfilmentStatusOptions,

    getOrderSortOptions,

    getOrdersServiceStatus,

    getOrderErrorMessage,
}

export default ordersService