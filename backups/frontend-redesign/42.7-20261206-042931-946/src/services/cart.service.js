import { cartConfig } from '../config/env.js'

import {
    apiGet,
    apiPost,
    apiPatch,
    apiDelete,
    ApiError,
    USE_MOCK_DATA,
} from './api.js'

/* =========================================================
   SUE — SHOPPING CART API SERVICE
   ========================================================= */

const DEFAULT_CURRENCY = 'KES'
const MAX_ITEM_QUANTITY = cartConfig.maxItemQuantity
const MAX_CART_ITEMS = cartConfig.maxUniqueItems

/* =========================================================
   FEATURE FLAGS
   ========================================================= */

const CART_ENABLED =
    cartConfig.enabled

const SERVER_SYNC_ENABLED =
    cartConfig.serverSyncEnabled

const GUEST_MERGE_ENABLED =
    cartConfig.guestMergeEnabled

const SERVER_VALIDATION_ENABLED =
    cartConfig.serverValidationEnabled

const SERVER_MODE_ENABLED =
    CART_ENABLED &&
    SERVER_SYNC_ENABLED &&
    !USE_MOCK_DATA

/* =========================================================
   API ENDPOINTS
   ========================================================= */

export const CART_ENDPOINTS = Object.freeze({
    cart: '/cart',
    items: '/cart/items',

    item: (id) =>
        `/cart/items/${encodeURIComponent(id)}`,

    merge: '/cart/merge',
    validate: '/cart/validate',
    coupon: '/cart/coupon',
    shipping: '/cart/shipping',
    summary: '/cart/summary',
})

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : ''
}

function normalizeIdentifier(value) {
    if (
        typeof value !== 'string' &&
        typeof value !== 'number'
    ) {
        return ''
    }

    return String(value).trim()
}

function normalizeNumber(value, fallback = null) {
    if (
        value === null ||
        value === undefined ||
        value === ''
    ) {
        return fallback
    }

    if (
        typeof value !== 'number' &&
        typeof value !== 'string'
    ) {
        return fallback
    }

    if (
        typeof value === 'string' &&
        !value.trim()
    ) {
        return fallback
    }

    const number = Number(value)

    return Number.isFinite(number) &&
        number >= 0
        ? number
        : fallback
}

function normalizeBoolean(value) {
    return (
        value === true ||
        value === 1 ||
        value === '1' ||
        value === 'true'
    )
}

function normalizeCurrency(value) {
    const currency =
        normalizeText(value).toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : DEFAULT_CURRENCY
}

function roundMoney(value) {
    return Math.round(
        (value + Number.EPSILON) * 100
    ) / 100
}

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function getDisplayName(value) {
    if (typeof value === 'string') {
        return value.trim()
    }

    return normalizeText(
        value?.name ??
        value?.title ??
        value?.label
    )
}

/* =========================================================
   REQUEST VALIDATION
   ========================================================= */

function checkAborted(signal) {
    if (signal?.aborted) {
        throw new DOMException(
            'The request was cancelled.',
            'AbortError'
        )
    }
}

function requireIdentifier(
    value,
    label = 'Identifier'
) {
    const identifier =
        normalizeIdentifier(value)

    if (!identifier) {
        throw new ApiError(
            `${label} is required.`,
            {
                status: 400,
                code: 'INVALID_IDENTIFIER',
            }
        )
    }

    return identifier
}

function validateQuantity(value) {
    const quantity = normalizeNumber(value)

    if (
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > MAX_ITEM_QUANTITY
    ) {
        throw new ApiError(
            `Quantity must be between 1 and ${MAX_ITEM_QUANTITY}.`,
            {
                status: 400,
                code: 'INVALID_QUANTITY',
            }
        )
    }

    return quantity
}

/* =========================================================
   SERVER MODE PROTECTION
   ========================================================= */

function requireServerMode() {
    if (!CART_ENABLED) {
        throw new ApiError(
            'The shopping cart is currently disabled.',
            {
                status: 503,
                code: 'CART_DISABLED',
            }
        )
    }

    if (USE_MOCK_DATA) {
        throw new ApiError(
            'Server cart operations are unavailable in local development mode.',
            {
                status: 503,
                code: 'MOCK_CART_SERVER_DISABLED',
            }
        )
    }

    if (!SERVER_SYNC_ENABLED) {
        throw new ApiError(
            'Server cart synchronization is currently disabled.',
            {
                status: 503,
                code: 'CART_SERVER_SYNC_DISABLED',
            }
        )
    }
}

/* =========================================================
   REQUEST OPTIONS
   ========================================================= */

function getRequestOptions(options = {}) {
    checkAborted(options.signal)

    const headers = {
        ...options.headers,
    }

    const idempotencyKey = normalizeText(
        options.idempotencyKey
    )

    if (idempotencyKey) {
        if (
            !/^[A-Za-z0-9_-]{16,200}$/.test(
                idempotencyKey
            )
        ) {
            throw new ApiError(
                'Invalid cart request identifier.',
                {
                    status: 400,
                    code: 'INVALID_IDEMPOTENCY_KEY',
                }
            )
        }

        headers['Idempotency-Key'] =
            idempotencyKey
    }

    return {
        signal: options.signal,
        headers,
    }
}

/* =========================================================
   IDEMPOTENCY KEY GENERATION
   ========================================================= */

export function createCartIdempotencyKey() {
    if (
        typeof globalThis.crypto?.randomUUID !==
        'function'
    ) {
        throw new ApiError(
            'Unable to generate a secure request identifier.',
            {
                status: 503,
                code: 'REQUEST_IDENTIFIER_UNAVAILABLE',
            }
        )
    }

    return `sue-cart-${globalThis.crypto.randomUUID()}`
}

/* =========================================================
   CSRF PROTECTED REQUEST OPTIONS
   ========================================================= */

async function getMutationRequestOptions(
    options = {}
) {
    requireServerMode()

    const requestOptions =
        getRequestOptions(options)

    const response = await apiGet(
        '/auth/csrf',
        {
            signal: options.signal,

            headers: {
                'Cache-Control': 'no-cache',
            },
        }
    )

    checkAborted(options.signal)

    const csrfToken = normalizeText(
        response?.csrfToken ??
        response?.token
    )

    if (!csrfToken) {
        throw new ApiError(
            'Unable to establish a secure cart request.',
            {
                status: 503,
                code: 'CSRF_TOKEN_UNAVAILABLE',
            }
        )
    }

    return {
        ...requestOptions,

        headers: {
            ...requestOptions.headers,

            'X-CSRF-Token': csrfToken,
        },
    }
}

/* =========================================================
   IMAGE NORMALIZATION
   ========================================================= */

function normalizeImage(value) {
    const source = normalizeText(
        typeof value === 'string'
            ? value
            : value?.url ??
            value?.src ??
            value?.imageUrl ??
            value?.image_url
    )

    if (!source) {
        return ''
    }

    if (
        source.startsWith('/') &&
        !source.startsWith('//') &&
        !source.includes('\\')
    ) {
        return source
    }

    try {
        const url = new URL(source)

        if (
            url.protocol === 'https:' &&
            !url.username &&
            !url.password
        ) {
            return url.href
        }
    } catch {
        return ''
    }

    return ''
}

/* =========================================================
   CART ITEM NORMALIZATION
   ========================================================= */

export function normalizeCartItem(
    item,
    defaultCurrency = DEFAULT_CURRENCY
) {
    if (!isObject(item)) {
        return null
    }

    const book = isObject(item.book)
        ? item.book
        : isObject(item.product)
            ? item.product
            : {}

    const id = normalizeIdentifier(
        item.id ??
        item.cartItemId ??
        item.cart_item_id
    )

    const bookId = normalizeIdentifier(
        item.bookId ??
        item.book_id ??
        item.productId ??
        item.product_id ??
        book.id
    )

    const title = normalizeText(
        item.title ??
        item.name ??
        book.title ??
        book.name
    )

    const quantity = normalizeNumber(
        item.quantity
    )

    const price = normalizeNumber(
        item.unitPrice ??
        item.unit_price ??
        item.price ??
        book.price
    )

    if (
        !id ||
        !bookId ||
        !title ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        price === null
    ) {
        return null
    }

    const originalPrice = normalizeNumber(
        item.originalPrice ??
        item.original_price ??
        book.originalPrice ??
        book.original_price
    )

    const rawStockQuantity = normalizeNumber(
        item.stockQuantity ??
        item.stock_quantity ??
        item.availableQuantity ??
        item.available_quantity ??
        book.stockQuantity ??
        book.stock_quantity
    )

    const stockQuantity =
        rawStockQuantity === null
            ? null
            : Math.floor(rawStockQuantity)

    const status = normalizeText(
        item.status ??
        book.status
    ).toLowerCase() || 'active'

    const explicitAvailability =
        item.isAvailable ??
        item.is_available ??
        item.inStock ??
        item.in_stock ??
        book.inStock ??
        book.in_stock

    const unavailableStatuses = [
        'draft',
        'archived',
        'inactive',
        'deleted',
        'unavailable',
        'sold_out',
        'out_of_stock',
    ]

    const isAvailable =
        !unavailableStatuses.includes(status) &&
        (
            stockQuantity === null ||
            stockQuantity > 0
        ) &&
        (
            explicitAvailability == null
                ? stockQuantity !== null &&
                stockQuantity > 0
                : normalizeBoolean(
                    explicitAvailability
                )
        )

    const serverMaximum = normalizeNumber(
        item.maximumQuantity ??
        item.maximum_quantity,
        MAX_ITEM_QUANTITY
    )

    const maximumQuantity = Math.max(
        0,
        Math.floor(
            Math.min(
                MAX_ITEM_QUANTITY,
                serverMaximum,
                stockQuantity ??
                MAX_ITEM_QUANTITY
            )
        )
    )

    const image = normalizeImage(
        item.coverImage ??
        item.cover_image ??
        item.image ??
        book.coverImage ??
        book.cover_image ??
        book.image ??
        book.images?.[0]
    )

    const lineSubtotal = roundMoney(
        normalizeNumber(
            item.lineSubtotal ??
            item.line_subtotal,
            price * quantity
        )
    )

    const lineTotal = roundMoney(
        normalizeNumber(
            item.lineTotal ??
            item.line_total,
            lineSubtotal
        )
    )

    const lineSavings = roundMoney(
        normalizeNumber(
            item.lineSavings ??
            item.line_savings,
            Math.max(
                0,
                (
                    (originalPrice ?? price) -
                    price
                ) * quantity
            )
        )
    )

    return {
        id,

        cartItemId: id,

        bookId,

        slug: normalizeText(
            item.slug ??
            book.slug
        ),

        title,

        author: getDisplayName(
            item.author ??
            book.author
        ),

        category: getDisplayName(
            item.category ??
            book.category
        ),

        format: getDisplayName(
            item.format ??
            book.format
        ),

        language: getDisplayName(
            item.language ??
            book.language
        ),

        sku: normalizeText(
            item.sku ??
            book.sku
        ),

        image,

        coverImage: image,

        price: roundMoney(price),

        unitPrice: roundMoney(price),

        originalPrice:
            originalPrice !== null &&
                originalPrice > price
                ? roundMoney(originalPrice)
                : null,

        currency: normalizeCurrency(
            item.currency ??
            book.currency ??
            defaultCurrency
        ),

        quantity,

        stockQuantity,

        maximumQuantity,

        inStock: isAvailable,

        isAvailable,

        hasInvalidQuantity:
            quantity > maximumQuantity,

        lineSubtotal,

        lineTotal,

        lineSavings,

        status,

        addedAt:
            item.addedAt ??
            item.added_at ??
            null,

        updatedAt:
            item.updatedAt ??
            item.updated_at ??
            null,
    }
}

/* =========================================================
   CART COLLECTION NORMALIZATION
   ========================================================= */

function normalizeCartItems(
    items,
    currency
) {
    if (!Array.isArray(items)) {
        throw new ApiError(
            'The server returned invalid cart items.',
            {
                status: 502,
                code: 'INVALID_CART_ITEMS',
            }
        )
    }

    const normalizedItems = []
    const seen = new Set()

    for (const rawItem of items) {
        const item = normalizeCartItem(
            rawItem,
            currency
        )

        if (
            !item ||
            seen.has(item.id) ||
            item.currency !== currency
        ) {
            throw new ApiError(
                'The server returned inconsistent cart information.',
                {
                    status: 502,
                    code: 'INVALID_CART_ITEM',
                }
            )
        }

        seen.add(item.id)

        normalizedItems.push(item)
    }

    return normalizedItems
}

/* =========================================================
   COUPON NORMALIZATION
   ========================================================= */

function normalizeCoupon(coupon) {
    if (!isObject(coupon)) {
        return null
    }

    const code = normalizeText(
        coupon.code
    )

    if (!code) {
        return null
    }

    return {
        id: coupon.id ?? null,

        code,

        description: normalizeText(
            coupon.description
        ),

        type: normalizeText(
            coupon.type ??
            coupon.discountType ??
            coupon.discount_type
        ),

        value: normalizeNumber(
            coupon.value ??
            coupon.discountValue ??
            coupon.discount_value
        ),

        discountAmount: normalizeNumber(
            coupon.discountAmount ??
            coupon.discount_amount,
            0
        ),

        appliedAt:
            coupon.appliedAt ??
            coupon.applied_at ??
            null,

        expiresAt:
            coupon.expiresAt ??
            coupon.expires_at ??
            null,
    }
}

/* =========================================================
   CART TOTALS NORMALIZATION
   ========================================================= */

function normalizeTotals(
    totals,
    items,
    currency
) {
    const source = isObject(totals)
        ? totals
        : {}

    const itemCount = items.reduce(
        (sum, item) =>
            sum + item.quantity,
        0
    )

    const calculatedSubtotal = roundMoney(
        items.reduce(
            (sum, item) =>
                sum + item.lineSubtotal,
            0
        )
    )

    const calculatedOriginalSubtotal =
        roundMoney(
            items.reduce(
                (sum, item) =>
                    sum +
                    (
                        item.originalPrice ??
                        item.price
                    ) * item.quantity,
                0
            )
        )

    const subtotal = roundMoney(
        normalizeNumber(
            source.subtotal,
            calculatedSubtotal
        )
    )

    const originalSubtotal = roundMoney(
        normalizeNumber(
            source.originalSubtotal ??
            source.original_subtotal,
            calculatedOriginalSubtotal
        )
    )

    const savings = roundMoney(
        normalizeNumber(
            source.savings,
            Math.max(
                0,
                originalSubtotal - subtotal
            )
        )
    )

    const couponDiscount = roundMoney(
        normalizeNumber(
            source.couponDiscount ??
            source.coupon_discount,
            0
        )
    )

    const discountTotal = roundMoney(
        normalizeNumber(
            source.discountTotal ??
            source.discount_total,
            savings + couponDiscount
        )
    )

    const shippingFee = normalizeNumber(
        source.shippingFee ??
        source.shipping_fee
    )

    const taxTotal = normalizeNumber(
        source.taxTotal ??
        source.tax_total
    )

    const estimatedTotal = roundMoney(
        normalizeNumber(
            source.estimatedTotal ??
            source.estimated_total,
            Math.max(
                0,
                subtotal -
                couponDiscount +
                (shippingFee ?? 0) +
                (taxTotal ?? 0)
            )
        )
    )

    const total = normalizeNumber(
        source.total ??
        source.grandTotal ??
        source.grand_total
    )

    const unavailableItemCount =
        items.filter(
            (item) => !item.isAvailable
        ).length

    const invalidQuantityCount =
        items.filter(
            (item) =>
                item.hasInvalidQuantity
        ).length

    const locallyEligible =
        items.length > 0 &&
        unavailableItemCount === 0 &&
        invalidQuantityCount === 0

    const serverEligibility =
        source.canCheckout ??
        source.can_checkout

    return {
        currency,

        itemCount,

        uniqueItemCount:
            items.length,

        subtotal,

        originalSubtotal,

        savings,

        couponDiscount,

        discountTotal,

        shippingFee,

        taxTotal,

        estimatedTotal,

        total:
            total === null
                ? null
                : roundMoney(total),

        unavailableItemCount,

        invalidQuantityCount,

        hasUnavailableItems:
            unavailableItemCount > 0,

        hasInvalidQuantities:
            invalidQuantityCount > 0,

        canCheckout:
            locallyEligible &&
            normalizeBoolean(
                serverEligibility
            ),

        isEmpty:
            items.length === 0,
    }
}

/* =========================================================
   CART RESPONSE NORMALIZATION
   ========================================================= */

export function normalizeCartResponse(payload) {
    const cart = payload?.cart ?? payload

    if (
        !isObject(cart) ||
        !Array.isArray(cart.items)
    ) {
        throw new ApiError(
            'The server returned an invalid cart response.',
            {
                status: 502,
                code: 'INVALID_CART_RESPONSE',
            }
        )
    }

    const currency = normalizeCurrency(
        cart.currency ??
        cart.totals?.currency ??
        cart.items[0]?.currency
    )

    const items = normalizeCartItems(
        cart.items,
        currency
    )

    const totals = normalizeTotals(
        cart.totals ??
        cart.summary,
        items,
        currency
    )

    return {
        id: normalizeIdentifier(
            cart.id ??
            cart.cartId ??
            cart.cart_id
        ) || null,

        currency,

        items,

        totals,

        coupon: normalizeCoupon(
            cart.coupon ??
            cart.appliedCoupon ??
            cart.applied_coupon
        ),

        customerId:
            cart.customerId ??
            cart.customer_id ??
            null,

        isGuest:
            (
                cart.isGuest ??
                cart.is_guest
            ) == null
                ? (
                    cart.customerId ??
                    cart.customer_id
                ) == null
                : normalizeBoolean(
                    cart.isGuest ??
                    cart.is_guest
                ),

        status: normalizeText(
            cart.status
        ) || 'active',

        shipping:
            isObject(cart.shipping)
                ? cart.shipping
                : null,

        version:
            cart.version ?? null,

        expiresAt:
            cart.expiresAt ??
            cart.expires_at ??
            null,

        createdAt:
            cart.createdAt ??
            cart.created_at ??
            null,

        updatedAt:
            cart.updatedAt ??
            cart.updated_at ??
            null,

        warnings:
            Array.isArray(cart.warnings)
                ? cart.warnings
                : [],
    }
}

/* =========================================================
   CART MUTATION RESPONSE
   ========================================================= */

function normalizeMutationResponse(payload) {
    return {
        success: true,

        cart: normalizeCartResponse(
            payload
        ),

        message: normalizeText(
            payload?.message
        ),

        warnings:
            Array.isArray(payload?.warnings)
                ? payload.warnings
                : [],
    }
}

/* =========================================================
   GET CURRENT CART
   ========================================================= */

export async function getCart(
    options = {}
) {
    checkAborted(options.signal)

    requireServerMode()

    const payload = await apiGet(
        CART_ENDPOINTS.cart,
        getRequestOptions(options)
    )

    return normalizeCartResponse(payload)
}

/* =========================================================
   ADD BOOK TO CART
   ========================================================= */

export async function addCartItem(
    book,
    quantity = 1,
    options = {}
) {
    checkAborted(options.signal)

    const bookId = requireIdentifier(
        isObject(book)
            ? book.bookId ??
            book.book_id ??
            book.id ??
            book.publicId ??
            book.public_id
            : book,
        'Book identifier'
    )

    const resolvedQuantity =
        validateQuantity(quantity)

    requireServerMode()

    const payload = await apiPost(
        CART_ENDPOINTS.items,
        {
            bookId,

            quantity:
                resolvedQuantity,
        },
        await getMutationRequestOptions(
            options
        )
    )

    return normalizeMutationResponse(
        payload
    )
}

/* =========================================================
   UPDATE CART ITEM QUANTITY
   ========================================================= */

export async function updateCartItem(
    itemId,
    quantity,
    options = {}
) {
    checkAborted(options.signal)

    const identifier = requireIdentifier(
        itemId,
        'Cart item identifier'
    )

    const resolvedQuantity =
        validateQuantity(quantity)

    requireServerMode()

    const payload = await apiPatch(
        CART_ENDPOINTS.item(identifier),
        {
            quantity:
                resolvedQuantity,
        },
        await getMutationRequestOptions(
            options
        )
    )

    return normalizeMutationResponse(
        payload
    )
}

/* =========================================================
   REMOVE CART ITEM
   ========================================================= */

export async function removeCartItem(
    itemId,
    options = {}
) {
    checkAborted(options.signal)

    const identifier = requireIdentifier(
        itemId,
        'Cart item identifier'
    )

    requireServerMode()

    const payload = await apiDelete(
        CART_ENDPOINTS.item(identifier),
        await getMutationRequestOptions(
            options
        )
    )

    return normalizeMutationResponse(
        payload
    )
}

/* =========================================================
   CLEAR SHOPPING CART
   ========================================================= */

export async function clearCart(
    options = {}
) {
    checkAborted(options.signal)

    requireServerMode()

    const payload = await apiDelete(
        CART_ENDPOINTS.items,
        await getMutationRequestOptions(
            options
        )
    )

    return normalizeMutationResponse(
        payload
    )
}

/* =========================================================
   GUEST CART MERGE NORMALIZATION
   ========================================================= */

function normalizeMergeItems(items) {
    if (!Array.isArray(items)) {
        throw new ApiError(
            'Cart items must be provided as an array.',
            {
                status: 400,
                code: 'INVALID_MERGE_ITEMS',
            }
        )
    }

    const mergedItems = new Map()

    for (const item of items) {
        const bookId = requireIdentifier(
            item?.bookId ??
            item?.book_id ??
            item?.id,
            'Book identifier'
        )

        const quantity =
            validateQuantity(
                item?.quantity
            )

        const existingQuantity =
            mergedItems.get(bookId)
                ?.quantity ?? 0

        const combinedQuantity =
            validateQuantity(
                existingQuantity +
                quantity
            )

        mergedItems.set(bookId, {
            bookId,

            quantity:
                combinedQuantity,
        })

        if (
            mergedItems.size >
            MAX_CART_ITEMS
        ) {
            throw new ApiError(
                'The cart contains too many distinct books.',
                {
                    status: 400,
                    code: 'CART_LIMIT_REACHED',
                }
            )
        }
    }

    return Array.from(
        mergedItems.values()
    )
}

/* =========================================================
   MERGE GUEST AND CUSTOMER CARTS

   Authentication and ownership must be enforced
   by the backend session.

   The caller must reuse the same idempotency key
   when retrying the same merge operation.
   ========================================================= */

export async function mergeCart(
    guestCart,
    options = {}
) {
    checkAborted(options.signal)

    requireServerMode()

    if (!GUEST_MERGE_ENABLED) {
        throw new ApiError(
            'Guest cart merging is currently disabled.',
            {
                status: 503,
                code: 'CART_GUEST_MERGE_DISABLED',
            }
        )
    }

    if (
        !normalizeText(
            options.idempotencyKey
        )
    ) {
        throw new ApiError(
            'A request identifier is required to merge carts.',
            {
                status: 400,
                code: 'IDEMPOTENCY_KEY_REQUIRED',
            }
        )
    }

    const items = normalizeMergeItems(
        Array.isArray(guestCart)
            ? guestCart
            : guestCart?.items
    )

    const payload = await apiPost(
        CART_ENDPOINTS.merge,
        {
            items,
        },
        await getMutationRequestOptions(
            options
        )
    )

    return normalizeMutationResponse(
        payload
    )
}

/* =========================================================
   CART VALIDATION ISSUES
   ========================================================= */

function normalizeValidationIssue(issue) {
    if (!isObject(issue)) {
        return null
    }

    return {
        code:
            normalizeText(issue.code) ||
            'CART_VALIDATION_ISSUE',

        message:
            normalizeText(issue.message) ||
            'A cart item requires attention.',

        severity:
            normalizeText(issue.severity) ||
            'error',

        cartItemId:
            normalizeIdentifier(
                issue.cartItemId ??
                issue.cart_item_id
            ) || null,

        bookId:
            normalizeIdentifier(
                issue.bookId ??
                issue.book_id
            ) || null,

        requestedQuantity:
            normalizeNumber(
                issue.requestedQuantity ??
                issue.requested_quantity
            ),

        availableQuantity:
            normalizeNumber(
                issue.availableQuantity ??
                issue.available_quantity
            ),

        previousPrice:
            normalizeNumber(
                issue.previousPrice ??
                issue.previous_price
            ),

        currentPrice:
            normalizeNumber(
                issue.currentPrice ??
                issue.current_price
            ),
    }
}

/* =========================================================
   VALIDATE CURRENT CART
   ========================================================= */

export async function validateCart(
    options = {}
) {
    checkAborted(options.signal)

    requireServerMode()

    if (!SERVER_VALIDATION_ENABLED) {
        throw new ApiError(
            'Server cart validation is currently disabled.',
            {
                status: 503,
                code: 'CART_SERVER_VALIDATION_DISABLED',
            }
        )
    }

    const payload = await apiPost(
        CART_ENDPOINTS.validate,
        {},
        await getMutationRequestOptions(
            options
        )
    )

    if (
        !isObject(payload) ||
        typeof payload.valid !== 'boolean'
    ) {
        throw new ApiError(
            'The server returned an invalid cart validation response.',
            {
                status: 502,
                code: 'INVALID_VALIDATION_RESPONSE',
            }
        )
    }

    const cart = normalizeCartResponse(
        payload.cart
    )

    const issues = Array.isArray(
        payload.issues
    )
        ? payload.issues
            .map(normalizeValidationIssue)
            .filter(Boolean)
        : []

    return {
        valid:
            payload.valid &&
            cart.totals.canCheckout,

        cart,

        issues,

        requiresReview:
            normalizeBoolean(
                payload.requiresReview ??
                payload.requires_review
            ) ||
            issues.length > 0,

        validatedAt:
            payload.validatedAt ??
            payload.validated_at ??
            null,
    }
}

/* =========================================================
   COUPON CODE VALIDATION
   ========================================================= */

export function normalizeCouponCode(value) {
    return normalizeText(value)
        .toUpperCase()
}

export function isValidCouponCode(value) {
    const code =
        normalizeCouponCode(value)

    return /^[A-Z0-9_-]{2,50}$/.test(
        code
    )
}

/* =========================================================
   APPLY COUPON
   ========================================================= */

export async function applyCoupon(
    couponCode,
    options = {}
) {
    checkAborted(options.signal)

    const code =
        normalizeCouponCode(
            couponCode
        )

    if (!isValidCouponCode(code)) {
        throw new ApiError(
            'Please enter a valid coupon code.',
            {
                status: 400,
                code: 'INVALID_COUPON_CODE',
            }
        )
    }

    requireServerMode()

    const payload = await apiPost(
        CART_ENDPOINTS.coupon,
        {
            code,
        },
        await getMutationRequestOptions(
            options
        )
    )

    return normalizeMutationResponse(
        payload
    )
}

/* =========================================================
   REMOVE COUPON
   ========================================================= */

export async function removeCoupon(
    options = {}
) {
    checkAborted(options.signal)

    requireServerMode()

    const payload = await apiDelete(
        CART_ENDPOINTS.coupon,
        await getMutationRequestOptions(
            options
        )
    )

    return normalizeMutationResponse(
        payload
    )
}

/* =========================================================
   SHIPPING DESTINATION NORMALIZATION
   ========================================================= */

function normalizeShippingDestination(
    destination
) {
    if (!isObject(destination)) {
        throw new ApiError(
            'A delivery destination is required.',
            {
                status: 400,
                code: 'INVALID_DESTINATION',
            }
        )
    }

    const countryCode = (
        normalizeText(
            destination.countryCode ??
            destination.country_code ??
            destination.country
        ) || 'KE'
    ).toUpperCase()

    const county = normalizeText(
        destination.county ??
        destination.region
    )

    const city = normalizeText(
        destination.city ??
        destination.town
    )

    const postalCode = normalizeText(
        destination.postalCode ??
        destination.postal_code
    )

    if (
        !/^[A-Z]{2}$/.test(countryCode) ||
        !county ||
        !city
    ) {
        throw new ApiError(
            'Please provide a valid country, county and town.',
            {
                status: 400,
                code: 'INCOMPLETE_DESTINATION',
            }
        )
    }

    return {
        countryCode,

        county,

        city,

        postalCode:
            postalCode || null,
    }
}

/* =========================================================
   ESTIMATE SHIPPING
   ========================================================= */

export async function estimateShipping(
    destination,
    options = {}
) {
    checkAborted(options.signal)

    const resolvedDestination =
        normalizeShippingDestination(
            destination
        )

    requireServerMode()

    const payload = await apiPost(
        CART_ENDPOINTS.shipping,
        {
            destination:
                resolvedDestination,
        },
        await getMutationRequestOptions(
            options
        )
    )

    const methods =
        payload?.methods ??
        payload?.shippingMethods

    if (!Array.isArray(methods)) {
        throw new ApiError(
            'The server returned invalid shipping options.',
            {
                status: 502,
                code: 'INVALID_SHIPPING_RESPONSE',
            }
        )
    }

    return {
        destination:
            resolvedDestination,

        methods: methods
            .filter(isObject)
            .map((method) => ({
                id: normalizeIdentifier(
                    method.id ??
                    method.code
                ),

                name: normalizeText(
                    method.name ??
                    method.label
                ),

                description: normalizeText(
                    method.description
                ),

                provider: normalizeText(
                    method.provider
                ),

                price: normalizeNumber(
                    method.price ??
                    method.fee
                ),

                currency: normalizeCurrency(
                    method.currency
                ),

                estimatedDelivery:
                    method.estimatedDelivery ??
                    method.estimated_delivery ??
                    null,

                available:
                    method.available == null
                        ? false
                        : normalizeBoolean(
                            method.available
                        ),
            }))
            .filter(
                (method) =>
                    method.id &&
                    method.name &&
                    method.price !== null
            ),

        expiresAt:
            payload.expiresAt ??
            payload.expires_at ??
            null,
    }
}

/* =========================================================
   GET CART SUMMARY
   ========================================================= */

export async function getCartSummary(
    options = {}
) {
    checkAborted(options.signal)

    requireServerMode()

    const payload = await apiGet(
        CART_ENDPOINTS.summary,
        getRequestOptions(options)
    )

    const summary =
        payload?.summary ??
        payload?.totals ??
        payload

    if (!isObject(summary)) {
        throw new ApiError(
            'The server returned an invalid cart summary.',
            {
                status: 502,
                code: 'INVALID_CART_SUMMARY',
            }
        )
    }

    return {
        currency: normalizeCurrency(
            summary.currency
        ),

        itemCount: normalizeNumber(
            summary.itemCount ??
            summary.item_count,
            0
        ),

        uniqueItemCount: normalizeNumber(
            summary.uniqueItemCount ??
            summary.unique_item_count,
            0
        ),

        subtotal: normalizeNumber(
            summary.subtotal
        ),

        savings: normalizeNumber(
            summary.savings,
            0
        ),

        couponDiscount: normalizeNumber(
            summary.couponDiscount ??
            summary.coupon_discount,
            0
        ),

        shippingFee: normalizeNumber(
            summary.shippingFee ??
            summary.shipping_fee
        ),

        taxTotal: normalizeNumber(
            summary.taxTotal ??
            summary.tax_total
        ),

        estimatedTotal: normalizeNumber(
            summary.estimatedTotal ??
            summary.estimated_total
        ),

        total: normalizeNumber(
            summary.total ??
            summary.grandTotal ??
            summary.grand_total
        ),

        canCheckout: normalizeBoolean(
            summary.canCheckout ??
            summary.can_checkout
        ),
    }
}

/* =========================================================
   CART SERVICE STATUS
   ========================================================= */

export function getCartServiceStatus() {
    return {
        mode: !CART_ENABLED
            ? 'disabled'
            : SERVER_MODE_ENABLED
                ? 'server'
                : 'local',

        cartEnabled:
            CART_ENABLED,

        usesMockData:
            USE_MOCK_DATA,

        serverModeEnabled:
            SERVER_MODE_ENABLED,

        serverSyncEnabled:
            SERVER_MODE_ENABLED,

        guestMergeEnabled:
            SERVER_MODE_ENABLED &&
            GUEST_MERGE_ENABLED,

        serverValidationEnabled:
            SERVER_MODE_ENABLED &&
            SERVER_VALIDATION_ENABLED,

        requiresServerValidation:
            true,

        requiresCsrfProtection:
            true,

        requiresMergeIdempotency:
            true,

        supportsLocalCart:
            CART_ENABLED,

        supportsServerCart:
            SERVER_MODE_ENABLED,

        currency:
            DEFAULT_CURRENCY,

        maxItemQuantity:
            MAX_ITEM_QUANTITY,

        maxCartItems:
            MAX_CART_ITEMS,
    }
}

/* =========================================================
   PUBLIC SERVICE EXPORT
   ========================================================= */

const cartService = {
    /* Cart retrieval */

    getCart,

    getCartSummary,

    /* Cart operations */

    addCartItem,

    updateCartItem,

    removeCartItem,

    clearCart,

    mergeCart,

    /* Cart validation */

    validateCart,

    /* Coupon management */

    applyCoupon,

    removeCoupon,

    /* Shipping */

    estimateShipping,

    /* Service configuration */

    getCartServiceStatus,

    /* Request identifiers */

    createCartIdempotencyKey,

    /* Normalization utilities */

    normalizeCartItem,

    normalizeCartResponse,

    normalizeCouponCode,

    isValidCouponCode,
}

export default cartService