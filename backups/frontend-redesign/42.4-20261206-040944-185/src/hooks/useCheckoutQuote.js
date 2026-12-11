import {
    appConfig,
    checkoutConfig,
} from '../config/env.js'

import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react'

/* =========================================================
   SUE — CHECKOUT QUOTE HOOK
   ========================================================= */

const DEFAULT_CURRENCY = appConfig.currency

const DEFAULT_DEBOUNCE_DELAY = 350

const MAX_DEBOUNCE_DELAY = 2000

const MAX_COUPON_LENGTH = 64

const MAX_ADDRESS_LENGTH = 250

/* =========================================================
   QUOTE STATUS
   ========================================================= */

export const QUOTE_STATUS = Object.freeze({
    DISABLED: 'disabled',
    UNAVAILABLE: 'unavailable',
    INCOMPLETE: 'incomplete',
    LOADING: 'loading',
    READY: 'ready',
    INVALID: 'invalid',
    EXPIRED: 'expired',
    ERROR: 'error',
})

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function normalizeText(
    value,
    maximumLength = MAX_ADDRESS_LENGTH
) {
    return typeof value === 'string'
        ? value.trim().slice(0, maximumLength)
        : ''
}

function normalizeId(value) {
    if (
        typeof value !== 'string' &&
        typeof value !== 'number'
    ) {
        return ''
    }

    const identifier =
        String(value).trim()

    return /^[A-Za-z0-9_-]{1,128}$/.test(
        identifier
    )
        ? identifier
        : ''
}

function normalizeCurrency(value) {
    const currency =
        normalizeText(value, 3)
            .toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : null
}

function normalizeAmount(value) {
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

    const amount = Number(value)

    return Number.isFinite(amount) &&
        amount >= 0
        ? amount
        : null
}

function normalizeInteger(value) {
    const number =
        normalizeAmount(value)

    return Number.isInteger(number)
        ? number
        : null
}

function normalizeDate(value) {
    if (
        typeof value !== 'string' ||
        !value.trim()
    ) {
        return null
    }

    const timestamp =
        Date.parse(value)

    return Number.isFinite(timestamp)
        ? new Date(timestamp).toISOString()
        : null
}

function normalizeCouponCode(value) {
    const code =
        normalizeText(
            value,
            MAX_COUPON_LENGTH
        ).toUpperCase()

    return /^[A-Z0-9_-]{1,64}$/.test(code)
        ? code
        : ''
}

/* =========================================================
   ADDRESS NORMALIZATION
   ========================================================= */

function normalizeCountry(value) {
    const country =
        normalizeText(value)
            .toUpperCase()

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

export function normalizeQuoteAddress(
    address
) {
    const source =
        isObject(address)
            ? address
            : {}

    return {
        country: normalizeCountry(
            source.countryCode ??
            source.country_code ??
            source.country
        ),

        county: normalizeText(
            source.county ??
            source.region ??
            source.state
        ),

        city: normalizeText(
            source.city ??
            source.town
        ),

        area: normalizeText(
            source.area ??
            source.suburb
        ),

        addressLine1: normalizeText(
            source.addressLine1 ??
            source.address_line_1
        ),

        addressLine2: normalizeText(
            source.addressLine2 ??
            source.address_line_2
        ),

        postalCode: normalizeText(
            source.postalCode ??
            source.postal_code,
            20
        ),
    }
}

/* =========================================================
   CART ITEM NORMALIZATION
   ========================================================= */

function normalizeQuoteCartItem(item) {
    if (!isObject(item)) {
        return null
    }

    const bookId = normalizeId(
        item.bookId ??
        item.book_id ??
        item.book?.id
    )

    const variantId = normalizeId(
        item.variantId ??
        item.variant_id
    )

    const quantity =
        normalizeInteger(
            item.quantity
        )

    if (
        !bookId ||
        quantity === null ||
        quantity < 1 ||
        quantity > 99
    ) {
        return null
    }

    return {
        bookId,

        variantId,

        quantity,
    }
}

/* =========================================================
   CART ITEM SIGNATURE
   ========================================================= */

export function createQuoteCartSignature(
    items
) {
    if (
        !Array.isArray(items) ||
        items.length === 0
    ) {
        return null
    }

    const normalizedItems = []

    const identifiers = new Set()

    for (const item of items) {
        const normalized =
            normalizeQuoteCartItem(item)

        if (!normalized) {
            return null
        }

        const identifier =
            JSON.stringify([
                normalized.bookId,
                normalized.variantId,
            ])

        if (
            identifiers.has(identifier)
        ) {
            return null
        }

        identifiers.add(identifier)

        normalizedItems.push(normalized)
    }

    normalizedItems.sort(
        (first, second) =>
            first.bookId.localeCompare(
                second.bookId
            ) ||
            first.variantId.localeCompare(
                second.variantId
            )
    )

    return JSON.stringify(
        normalizedItems
    )
}

/* =========================================================
   QUOTE TOTALS
   ========================================================= */

function normalizeQuoteTotals(
    totals,
    currency
) {
    if (!isObject(totals)) {
        return null
    }

    const resolvedCurrency =
        normalizeCurrency(
            totals.currency ??
            currency
        )

    const subtotal =
        normalizeAmount(
            totals.subtotal
        )

    const deliveryFee =
        normalizeAmount(
            totals.deliveryFee ??
            totals.delivery_fee ??
            totals.shippingFee ??
            totals.shipping_fee
        )

    const discount =
        normalizeAmount(
            totals.discount ??
            totals.discountTotal ??
            totals.discount_total
        )

    const tax =
        normalizeAmount(
            totals.tax ??
            totals.taxTotal ??
            totals.tax_total
        )

    const total =
        normalizeAmount(
            totals.total ??
            totals.grandTotal ??
            totals.grand_total
        )

    if (
        !resolvedCurrency ||
        subtotal === null ||
        deliveryFee === null ||
        discount === null ||
        tax === null ||
        total === null
    ) {
        return null
    }

    /*
     * SUE preview pricing contract:
     *
     * Total = subtotal + delivery + tax - discount.
     *
     * All amounts use two decimal places.
     */

    const amounts = [
        subtotal,
        deliveryFee,
        discount,
        tax,
        total,
    ].map(
        (amount) =>
            Math.round(amount * 100)
    )

    if (
        !amounts.every(
            Number.isSafeInteger
        )
    ) {
        return null
    }

    const [
        subtotalMinor,
        deliveryMinor,
        discountMinor,
        taxMinor,
        totalMinor,
    ] = amounts

    const calculatedTotal =
        subtotalMinor +
        deliveryMinor +
        taxMinor -
        discountMinor

    if (
        !Number.isSafeInteger(
            calculatedTotal
        ) ||
        calculatedTotal < 0 ||
        calculatedTotal !== totalMinor
    ) {
        return null
    }

    return {
        currency:
            resolvedCurrency,

        subtotal:
            subtotalMinor / 100,

        deliveryFee:
            deliveryMinor / 100,

        shippingFee:
            deliveryMinor / 100,

        discount:
            discountMinor / 100,

        discountTotal:
            discountMinor / 100,

        tax:
            taxMinor / 100,

        taxTotal:
            taxMinor / 100,

        total:
            totalMinor / 100,

        grandTotal:
            totalMinor / 100,
    }
}

/* =========================================================
   QUOTE COUPON
   ========================================================= */

function normalizeQuoteCoupon(coupon) {
    if (!isObject(coupon)) {
        return null
    }

    const code =
        normalizeCouponCode(
            coupon.code ??
            coupon.couponCode
        )

    if (!code) {
        return null
    }

    return {
        code,

        applied:
            coupon.applied === true,

        valid:
            coupon.valid === true,

        discount:
            normalizeAmount(
                coupon.discount ??
                coupon.discountAmount
            ),

        message:
            normalizeText(
                coupon.message
            ),
    }
}

/* =========================================================
   QUOTE ISSUES
   ========================================================= */

function normalizeQuoteIssues(issues) {
    if (!Array.isArray(issues)) {
        return []
    }

    return issues
        .slice(0, 100)
        .map((issue) => {
            if (
                typeof issue === 'string'
            ) {
                return {
                    code: 'QUOTE_ISSUE',

                    message:
                        normalizeText(issue),

                    blocking: true,
                }
            }

            if (!isObject(issue)) {
                return null
            }

            return {
                code:
                    normalizeText(
                        issue.code,
                        100
                    ) || 'QUOTE_ISSUE',

                message:
                    normalizeText(
                        issue.message
                    ),

                bookId:
                    normalizeId(
                        issue.bookId ??
                        issue.book_id
                    ),

                blocking:
                    issue.blocking !== false,
            }
        })
        .filter(Boolean)
}

/* =========================================================
   QUOTE RESPONSE NORMALIZATION
   ========================================================= */

export function normalizeCheckoutQuote(
    response
) {
    const source =
        response?.quote ??
        response

    if (!isObject(source)) {
        return null
    }

    const id =
        normalizeId(
            source.id ??
            source.quoteId ??
            source.quote_id
        )

    const cartId =
        normalizeId(
            source.cartId ??
            source.cart_id
        )

    const deliveryMethodId =
        normalizeId(
            source.deliveryMethodId ??
            source.delivery_method_id ??
            source.deliveryMethod?.id
        )

    const pickupPointId =
        normalizeId(
            source.pickupPointId ??
            source.pickup_point_id ??
            source.pickupPoint?.id
        )

    const totals =
        normalizeQuoteTotals(
            source.totals,
            source.currency
        )

    const expiresAt =
        normalizeDate(
            source.expiresAt ??
            source.expires_at
        )

    const items =
        Array.isArray(source.items)
            ? source.items
            : []

    const cartSignature =
        createQuoteCartSignature(
            items
        )

    const issues =
        normalizeQuoteIssues(
            source.issues
        )

    if (
        !id ||
        !cartId ||
        !deliveryMethodId ||
        !totals ||
        !expiresAt ||
        !cartSignature
    ) {
        return null
    }

    return {
        id,

        quoteId: id,

        cartId,

        cartVersion:
            normalizeText(
                String(
                    source.cartVersion ??
                    source.cart_version ??
                    ''
                ),
                128
            ),

        cartSignature,

        deliveryMethodId,

        pickupPointId,

        deliveryMethod:
            isObject(source.deliveryMethod)
                ? {
                    id: deliveryMethodId,

                    name:
                        normalizeText(
                            source.deliveryMethod.name
                        ),
                }
                : null,

        currency:
            totals.currency,

        totals,

        items,

        coupon:
            normalizeQuoteCoupon(
                source.coupon
            ),

        issues,

        valid:
            source.valid === true &&
            !issues.some(
                (issue) =>
                    issue.blocking
            ),

        /*
         * Every quote produced by this hook is a
         * development preview, never a payable quote.
         */

        isMock: true,

        isPreview: true,

        isAuthoritative: false,

        expiresAt,

        createdAt:
            normalizeDate(
                source.createdAt ??
                source.created_at
            ),
    }
}

/* =========================================================
   QUOTE CONSISTENCY VALIDATION
   ========================================================= */

export function validateCheckoutQuote(
    quote,
    expected,
    now = Date.now()
) {
    const issues = []

    if (!quote) {
        return {
            valid: false,

            expired: false,

            issues: [
                'The quote response is invalid.',
            ],
        }
    }

    if (
        quote.cartId !== expected.cartId
    ) {
        issues.push(
            'The quote does not match the current cart.'
        )
    }

    if (
        expected.cartVersion &&
        quote.cartVersion !==
            expected.cartVersion
    ) {
        issues.push(
            'The shopping cart version has changed.'
        )
    }

    if (
        quote.cartSignature !==
        expected.cartSignature
    ) {
        issues.push(
            'The quote items do not match the current cart.'
        )
    }

    if (
        quote.currency !==
        expected.currency
    ) {
        issues.push(
            'The quote currency does not match the cart.'
        )
    }

    if (
        quote.deliveryMethodId !==
        expected.deliveryMethodId
    ) {
        issues.push(
            'The selected delivery method has changed.'
        )
    }

    if (
        quote.pickupPointId !==
        expected.pickupPointId
    ) {
        issues.push(
            'The selected collection point has changed.'
        )
    }

    if (expected.couponCode) {
        if (
            quote.coupon?.code !==
                expected.couponCode ||
            quote.coupon?.applied !== true
        ) {
            issues.push(
                'The requested coupon was not applied.'
            )
        }
    } else if (
        quote.coupon?.applied === true
    ) {
        issues.push(
            'The quote contains an unexpected coupon.'
        )
    }

    const expirationTime =
        Date.parse(
            quote.expiresAt
        )

    const expired =
        !Number.isFinite(
            expirationTime
        ) ||
        expirationTime <= now

    if (expired) {
        issues.push(
            'The checkout quote has expired.'
        )
    }

    if (quote.valid !== true) {
        issues.push(
            'The checkout quote requires review.'
        )
    }

    return {
        valid:
            issues.length === 0,

        expired,

        issues,
    }
}

/* =========================================================
   INITIAL STATE
   ========================================================= */

function createInitialState() {
    return {
        requestKey: null,

        quote: null,

        error: null,

        fetchedAt: null,
    }
}

/* =========================================================
   CHECKOUT QUOTE HOOK
   ========================================================= */

export function useCheckoutQuote({
    enabled = false,

    previewMode = false,

    previewQuoteLoader = null,

    cart = null,

    checkout = null,

    currency = DEFAULT_CURRENCY,

    deliveryMethodId:
        providedDeliveryMethodId,

    pickupPointId:
        providedPickupPointId,

    couponCode:
        providedCouponCode,

    deliveryAddress:
        providedDeliveryAddress,

    requiresPickupPoint = false,

    requiresAddress = true,

    deliverySelectionValid = false,

    requestScope = 'checkout-preview',

    debounceDelay =
        DEFAULT_DEBOUNCE_DELAY,
} = {}) {
    const [state, setState] =
        useState(createInitialState)

    const [
        requestVersion,
        setRequestVersion,
    ] = useState(0)

    const [
        currentTime,
        setCurrentTime,
    ] = useState(
        () => Date.now()
    )

    const [
        couponOverride,
        setCouponOverride,
    ] = useState(null)

    /* =====================================================
       DEVELOPMENT PREVIEW AVAILABILITY
       ===================================================== */

    const serviceAvailable =
        checkoutConfig.previewEnabled &&
        previewMode === true &&
        typeof previewQuoteLoader ===
            'function'

    /* =====================================================
       CART INFORMATION
       ===================================================== */

    const cartId =
        normalizeId(
            cart?.cartId ??
            cart?.id
        )

    const cartVersion =
        normalizeText(
            String(
                cart?.cartVersion ??
                cart?.version ??
                ''
            ),
            128
        )

    const cartItems =
        cart?.items ??
        cart?.cartItems ??
        []

    const cartSignature =
        createQuoteCartSignature(
            cartItems
        )

    const resolvedCurrency =
        normalizeCurrency(
            cart?.currency ??
            cart?.totals?.currency ??
            currency
        )

    const hasInvalidCart =
        cart?.hasInvalidItems === true ||
        cart?.hasUnavailableItems === true ||
        cart?.hasInvalidQuantities === true

    const hasValidCart =
        Boolean(cartId) &&
        Boolean(cartSignature) &&
        Boolean(resolvedCurrency) &&
        !hasInvalidCart

    /* =====================================================
       DELIVERY INFORMATION
       ===================================================== */

    const deliveryMethodId =
        normalizeId(
            providedDeliveryMethodId ??
            checkout?.deliveryMethodId
        )

    const pickupPointId =
        requiresPickupPoint
            ? normalizeId(
                providedPickupPointId ??
                checkout?.pickupPointId
            )
            : ''

    const deliveryAddress =
        normalizeQuoteAddress(
            providedDeliveryAddress ??
            checkout?.deliveryAddress ??
            checkout?.shippingAddress ??
            checkout?.address
        )

    const hasValidAddress =
        !requiresAddress ||
        (
            Boolean(
                deliveryAddress.country
            ) &&
            Boolean(
                deliveryAddress.county
            ) &&
            Boolean(
                deliveryAddress.city
            ) &&
            Boolean(
                deliveryAddress.addressLine1
            )
        )

    const hasValidDelivery =
        deliverySelectionValid === true &&
        Boolean(deliveryMethodId) &&
        hasValidAddress &&
        (
            !requiresPickupPoint ||
            Boolean(pickupPointId)
        )

    /* =====================================================
       COUPON INFORMATION
       ===================================================== */

    const controlledCouponCode =
        normalizeCouponCode(
            providedCouponCode ??
            checkout?.couponCode
        )

    const couponCode =
        couponOverride ??
        controlledCouponCode

    /* =====================================================
       REQUEST PAYLOAD
       ===================================================== */

    const requestPayloadKey =
        JSON.stringify({
            cartId,

            cartVersion,

            deliveryMethodId,

            pickupPointId,

            deliveryAddress,

            couponCode,

            currency:
                resolvedCurrency,

            items:
                cartSignature
                    ? JSON.parse(
                        cartSignature
                    )
                    : [],
        })

    const requestPayload =
        useMemo(
            () =>
                JSON.parse(
                    requestPayloadKey
                ),
            [requestPayloadKey]
        )

    /* =====================================================
       REQUEST ELIGIBILITY
       ===================================================== */

    const canFetch =
        enabled === true &&
        serviceAvailable &&
        hasValidCart &&
        hasValidDelivery

    const resolvedDebounceDelay =
        Math.min(
            normalizeInteger(
                debounceDelay
            ) ??
            DEFAULT_DEBOUNCE_DELAY,

            MAX_DEBOUNCE_DELAY
        )

    const requestKey =
        JSON.stringify([
            requestScope,

            requestPayloadKey,

            canFetch,

            requestVersion,
        ])

    /* =====================================================
       EXPECTED QUOTE IDENTITY
       ===================================================== */

    const expectedQuote =
        useMemo(
            () => ({
                cartId,

                cartVersion,

                cartSignature,

                currency:
                    resolvedCurrency,

                deliveryMethodId,

                pickupPointId,

                couponCode,
            }),
            [
                cartId,
                cartVersion,
                cartSignature,
                resolvedCurrency,
                deliveryMethodId,
                pickupPointId,
                couponCode,
            ]
        )

    /* =====================================================
       QUOTE REFRESH
       ===================================================== */

    const refresh = useCallback(() => {
        if (!canFetch) {
            return false
        }

        setRequestVersion(
            (previous) =>
                previous + 1
        )

        return true
    }, [canFetch])

    /* =====================================================
       QUOTE INVALIDATION
       ===================================================== */

    const invalidateQuote =
        useCallback(() => {
            setState(
                createInitialState()
            )

            setRequestVersion(
                (previous) =>
                    previous + 1
            )
        }, [])

    /* =====================================================
       APPLY COUPON
       ===================================================== */

    const applyCoupon =
        useCallback(
            (value) => {
                if (!canFetch) {
                    return {
                        success: false,

                        message:
                            'Checkout pricing is unavailable.',
                    }
                }

                const code =
                    normalizeCouponCode(
                        value
                    )

                if (!code) {
                    return {
                        success: false,

                        message:
                            'Enter a valid coupon code.',
                    }
                }

                setCouponOverride(code)

                setRequestVersion(
                    (previous) =>
                        previous + 1
                )

                return {
                    success: true,

                    pending: true,

                    code,
                }
            },
            [canFetch]
        )

    /* =====================================================
       REMOVE COUPON
       ===================================================== */

    const removeCoupon =
        useCallback(() => {
            setCouponOverride('')

            setRequestVersion(
                (previous) =>
                    previous + 1
            )

            return {
                success: true,

                pending: true,
            }
        }, [])

    /* =====================================================
       RESET COUPON OVERRIDE
       ===================================================== */

    const resetCouponOverride =
        useCallback(() => {
            setCouponOverride(null)

            setRequestVersion(
                (previous) =>
                    previous + 1
            )
        }, [])

    /* =====================================================
       QUOTE RETRIEVAL
       ===================================================== */

    useEffect(() => {
        if (!canFetch) {
            return undefined
        }

        const controller =
            new AbortController()

        let active = true

        async function fetchQuote() {
            try {
                /*
                 * This loader must return synthetic,
                 * in-memory fixture data only.
                 *
                 * No real checkout API, payment
                 * endpoint or order creation call
                 * belongs in this preview hook.
                 */

                const response =
                    await previewQuoteLoader(
                        requestPayload,
                        {
                            signal:
                                controller.signal,

                            previewOnly: true,
                        }
                    )

                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                if (
                    response?.isMock !== true &&
                    response?.quote?.isMock !== true
                ) {
                    throw new Error(
                        'Only synthetic preview quotes are supported.'
                    )
                }

                const quote =
                    normalizeCheckoutQuote(
                        response
                    )

                if (!quote) {
                    throw new Error(
                        'The checkout quote response is invalid.'
                    )
                }

                const fetchedAt =
                    Date.now()

                setCurrentTime(
                    fetchedAt
                )

                setState({
                    requestKey,

                    quote,

                    error: null,

                    fetchedAt:
                        new Date(
                            fetchedAt
                        ).toISOString(),
                })
            } catch (error) {
                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                setState({
                    requestKey,

                    quote: null,

                    error:
                        error instanceof Error
                            ? error
                            : new Error(
                                'Unable to retrieve checkout pricing.'
                            ),

                    fetchedAt: null,
                })
            }
        }

        const timeoutId =
            setTimeout(
                fetchQuote,
                resolvedDebounceDelay
            )

        return () => {
            active = false

            clearTimeout(timeoutId)

            controller.abort()
        }
    }, [
        canFetch,
        requestKey,
        requestPayload,
        previewQuoteLoader,
        resolvedDebounceDelay,
    ])

    /* =====================================================
       CURRENT REQUEST STATE
       ===================================================== */

    const currentState =
        canFetch &&
        state.requestKey === requestKey
            ? state
            : null

    const quote =
        currentState?.quote ??
        null

    const error =
        currentState?.error ??
        null

    /* =====================================================
       QUOTE EXPIRATION TIMER
       ===================================================== */

    useEffect(() => {
        if (!quote?.expiresAt) {
            return undefined
        }

        const timerId =
            setInterval(
                () =>
                    setCurrentTime(
                        Date.now()
                    ),
                1000
            )

        return () => {
            clearInterval(timerId)
        }
    }, [quote?.expiresAt])

    /* =====================================================
       QUOTE VALIDATION
       ===================================================== */

    const validation =
        useMemo(
            () =>
                validateCheckoutQuote(
                    quote,
                    expectedQuote,
                    currentTime
                ),
            [
                quote,
                expectedQuote,
                currentTime,
            ]
        )

    const expiresAt =
        quote?.expiresAt ??
        null

    const expirationTime =
        expiresAt
            ? Date.parse(expiresAt)
            : null

    const remainingSeconds =
        Number.isFinite(
            expirationTime
        )
            ? Math.max(
                0,
                Math.ceil(
                    (
                        expirationTime -
                        currentTime
                    ) / 1000
                )
            )
            : 0

    const isExpired =
        Boolean(quote) &&
        validation.expired

    const hasValidPreviewQuote =
        Boolean(quote) &&
        validation.valid &&
        !error &&
        canFetch

    /* =====================================================
       QUOTE STATUS
       ===================================================== */

    const status =
        !enabled
            ? QUOTE_STATUS.DISABLED
            : !serviceAvailable
                ? QUOTE_STATUS.UNAVAILABLE
                : !hasValidCart ||
                  !hasValidDelivery
                    ? QUOTE_STATUS.INCOMPLETE
                    : !currentState
                        ? QUOTE_STATUS.LOADING
                        : error
                            ? QUOTE_STATUS.ERROR
                            : isExpired
                                ? QUOTE_STATUS.EXPIRED
                                : hasValidPreviewQuote
                                    ? QUOTE_STATUS.READY
                                    : QUOTE_STATUS.INVALID

    const isLoading =
        status === QUOTE_STATUS.LOADING

    const isReady =
        status === QUOTE_STATUS.READY

    const hasError =
        status === QUOTE_STATUS.ERROR

    const isUnavailable =
        status === QUOTE_STATUS.UNAVAILABLE

    const errorMessage =
        error?.message ??
        ''

    /* =====================================================
       STATUS MESSAGE
       ===================================================== */

    let message = ''

    switch (status) {
        case QUOTE_STATUS.DISABLED:
            message =
                'Checkout pricing is currently disabled.'
            break

        case QUOTE_STATUS.UNAVAILABLE:
            message =
                'Checkout pricing preview is unavailable.'
            break

        case QUOTE_STATUS.INCOMPLETE:
            message =
                'Complete the cart and delivery selection to calculate pricing.'
            break

        case QUOTE_STATUS.LOADING:
            message =
                'Calculating preview pricing...'
            break

        case QUOTE_STATUS.EXPIRED:
            message =
                'The pricing preview has expired. Refresh to continue.'
            break

        case QUOTE_STATUS.INVALID:
            message =
                validation.issues[0] ||
                'Checkout pricing requires review.'
            break

        case QUOTE_STATUS.ERROR:
            message =
                errorMessage ||
                'Unable to calculate checkout pricing.'
            break

        case QUOTE_STATUS.READY:
            message =
                'Preview pricing is ready.'
            break

        default:
            break
    }

    /* =====================================================
       PUBLIC HOOK VALUE
       ===================================================== */

    return {
        /* Configuration */

        enabled:
            enabled === true,

        serviceAvailable,

        previewMode:
            previewMode === true,

        canFetch,

        /* Cart */

        cartId,

        cartVersion,

        cartSignature,

        hasValidCart,

        currency:
            resolvedCurrency,

        /* Delivery */

        deliveryMethodId,

        pickupPointId,

        deliveryAddress,

        hasValidDelivery,

        /* Quote */

        quote,

        previewQuote:
            quote,

        quoteId:
            quote?.id ??
            null,

        totals:
            hasValidPreviewQuote
                ? quote.totals
                : null,

        items:
            quote?.items ??
            [],

        hasValidPreviewQuote,

        hasValidQuote:
            false,

        isAuthoritative:
            false,

        pricingSource:
            hasValidPreviewQuote
                ? 'preview'
                : 'estimate',

        requiresServerValidation:
            true,

        /* Coupon */

        couponCode,

        coupon:
            quote?.coupon ??
            null,

        isCouponApplied:
            hasValidPreviewQuote &&
            quote?.coupon?.applied === true,

        isApplyingCoupon:
            isLoading &&
            Boolean(couponCode),

        couponError:
            couponCode &&
            quote &&
            quote.coupon?.applied !== true
                ? 'The coupon could not be applied.'
                : null,

        /* Expiration */

        expiresAt,

        remainingSeconds,

        isExpired,

        isExpiringSoon:
            hasValidPreviewQuote &&
            remainingSeconds <= 60,

        /* Validation */

        validation,

        validationIssues:
            quote
                ? validation.issues
                : [],

        quoteIssues:
            quote?.issues ??
            [],

        canContinuePreview:
            hasValidPreviewQuote,

        canPlaceOrder:
            false,

        canInitiatePayment:
            false,

        /* Status */

        status,

        isLoading,

        isRefreshing:
            isLoading &&
            requestVersion > 0,

        isReady,

        isUnavailable,

        hasError,

        error,

        errorMessage,

        message,

        lastFetchedAt:
            currentState?.fetchedAt ??
            null,

        /* Operations */

        refresh,

        refreshQuote:
            refresh,

        retry:
            refresh,

        invalidateQuote,

        applyCoupon,

        removeCoupon,

        resetCouponOverride,
    }
}

/* =========================================================
   DEFAULT EXPORT
   ========================================================= */

export default useCheckoutQuote