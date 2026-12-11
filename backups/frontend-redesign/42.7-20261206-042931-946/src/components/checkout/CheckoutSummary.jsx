import {
    useEffect,
    useId,
    useState,
} from 'react'

import {
    BookOpen,
    ChevronDown,
    ChevronUp,
    CircleAlert,
    Clock3,
    Info,
    LoaderCircle,
    RefreshCw,
    ShoppingBag,
    Tag,
    Truck,
    X,
} from 'lucide-react'

import { Link } from 'react-router-dom'

import './CheckoutSummary.css'
import './EditorialCommerce.css'

/* =========================================================
   SUE — CHECKOUT SUMMARY
   ========================================================= */

const DEFAULT_SETTINGS = Object.freeze({
    heading: 'Order summary',

    showImages: true,
    showAuthors: true,
    showFormats: true,
    showQuantities: true,
    showEditCart: true,
    showCoupon: true,
    showDiscount: true,
    showTax: true,
    showDelivery: true,
    showPricingNotice: true,
    showRefresh: true,

    collapsible: true,
    defaultExpanded: true,

    editCartPath: '/cart',

    couponPlaceholder: 'Enter promotional code',
    couponButtonLabel: 'Apply',

    currency: 'KES',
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

function normalizeText(value, fallback = '') {
    return typeof value === 'string' &&
        value.trim()
        ? value.trim()
        : fallback
}

function normalizeMoney(value) {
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

function normalizeCurrency(value) {
    const currency =
        normalizeText(value).toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : null
}

function formatMoney(value, currency = 'KES') {
    const amount = normalizeMoney(value)

    if (amount === null) {
        return 'Not calculated'
    }

    return new Intl.NumberFormat('en-KE', {
        style: 'currency',
        currency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    }).format(amount)
}

function normalizeImage(value) {
    const image = normalizeText(value)

    if (!image) {
        return ''
    }

    try {
        const url = new URL(
            image,
            window.location.origin
        )

        if (
            url.origin === window.location.origin &&
            ['http:', 'https:'].includes(url.protocol)
        ) {
            return url.href
        }

        if (url.protocol === 'https:') {
            return url.href
        }
    } catch {
        return ''
    }

    return ''
}

function normalizeSettings(settings) {
    return {
        ...DEFAULT_SETTINGS,

        ...(
            isObject(settings)
                ? settings
                : {}
        ),
    }
}

function getErrorMessage(error) {
    if (typeof error === 'string') {
        return error.trim()
    }

    return normalizeText(error?.message)
}

function normalizeCouponCode(value) {
    const code =
        normalizeText(value).toUpperCase()

    return /^[A-Z0-9_-]{1,64}$/.test(code)
        ? code
        : ''
}

/* =========================================================
   CART ITEM NORMALIZATION
   ========================================================= */

function normalizeCartItem(
    item,
    index,
    currency
) {
    if (!isObject(item)) {
        return null
    }

    const book =
        item.book ??
        item.product ??
        {}

    const quantity =
        normalizeMoney(item.quantity)

    const unitPrice =
        normalizeMoney(
            item.unitPrice ??
            item.price ??
            book.price
        )

    const itemCurrency =
        normalizeCurrency(
            item.currency ??
            book.currency ??
            currency
        )

    const valid =
        Number.isInteger(quantity) &&
        quantity >= 1 &&
        quantity <= 99 &&
        unitPrice !== null &&
        itemCurrency === currency &&
        item.isAvailable !== false &&
        item.inStock !== false &&
        item.hasInvalidQuantity !== true

    const lineTotal =
        valid
            ? Math.round(
                unitPrice * quantity * 100
            ) / 100
            : null

    return {
        id: String(
            item.cartItemId ??
            item.id ??
            item.bookId ??
            `item-${index}`
        ),

        bookId: String(
            item.bookId ??
            book.id ??
            ''
        ),

        title: normalizeText(
            item.title ??
            book.title,
            'Book'
        ),

        author: normalizeText(
            item.author ??
            book.author
        ),

        format: normalizeText(
            item.format ??
            book.format
        ),

        image: normalizeImage(
            item.image ??
            item.coverImage ??
            book.image ??
            book.coverImage
        ),

        quantity,

        unitPrice,

        lineTotal,

        currency: itemCurrency,

        valid,
    }
}

/* =========================================================
   CART NORMALIZATION
   ========================================================= */

function normalizeCart(
    cart,
    providedItems,
    currency
) {
    const source =
        providedItems ??
        cart?.items ??
        cart?.cartItems ??
        cart?.cart?.items ??
        []

    const rawItems =
        Array.isArray(source)
            ? source
            : []

    const items = rawItems
        .map(
            (item, index) =>
                normalizeCartItem(
                    item,
                    index,
                    currency
                )
        )
        .filter(Boolean)

    const hasInvalidItems =
        !Array.isArray(source) ||
        rawItems.length !== items.length ||
        items.some(
            (item) => !item.valid
        ) ||
        cart?.hasInvalidItems === true ||
        cart?.hasUnavailableItems === true ||
        cart?.hasInvalidQuantities === true

    const subtotal =
        hasInvalidItems
            ? null
            : Math.round(
                items.reduce(
                    (sum, item) =>
                        sum + item.lineTotal,
                    0
                ) * 100
            ) / 100

    const itemCount =
        items.reduce(
            (sum, item) =>
                sum + (
                    Number.isInteger(item.quantity)
                        ? item.quantity
                        : 0
                ),
            0
        )

    return {
        items,
        subtotal,
        itemCount,
        currency,
        hasInvalidItems,
        isEmpty: items.length === 0,
    }
}

/* =========================================================
   PREVIEW QUOTE NORMALIZATION
   ========================================================= */

function normalizeQuote(
    quote,
    currency
) {
    if (
        !isObject(quote) ||
        !isObject(quote.totals)
    ) {
        return null
    }

    const totals = quote.totals

    const quoteCurrency =
        normalizeCurrency(
            totals.currency ??
            quote.currency
        )

    const subtotal =
        normalizeMoney(totals.subtotal)

    const deliveryFee =
        normalizeMoney(
            totals.deliveryFee ??
            totals.shippingFee
        )

    const discount =
        normalizeMoney(
            totals.discount ??
            totals.discountTotal
        )

    const tax =
        normalizeMoney(
            totals.tax ??
            totals.taxTotal
        )

    const total =
        normalizeMoney(
            totals.total ??
            totals.grandTotal
        )

    const expiresAt =
        Date.parse(quote.expiresAt)

    const id =
        normalizeText(
            quote.id ??
            quote.quoteId
        )

    if (
        !id ||
        quoteCurrency !== currency ||
        subtotal === null ||
        deliveryFee === null ||
        discount === null ||
        tax === null ||
        total === null ||
        !Number.isFinite(expiresAt)
    ) {
        return null
    }

    const minorAmounts = [
        subtotal,
        deliveryFee,
        discount,
        tax,
        total,
    ].map(
        (amount) => Math.round(amount * 100)
    )

    const [
        subtotalMinor,
        deliveryMinor,
        discountMinor,
        taxMinor,
        totalMinor,
    ] = minorAmounts

    const calculatedTotal =
        subtotalMinor +
        deliveryMinor +
        taxMinor -
        discountMinor

    const arithmeticValid =
        minorAmounts.every(Number.isSafeInteger) &&
        Number.isSafeInteger(calculatedTotal) &&
        calculatedTotal === totalMinor

    const coupon =
        quote.coupon?.applied === true
            ? {
                code: normalizeCouponCode(
                    quote.coupon.code
                ),

                applied: true,

                discount: normalizeMoney(
                    quote.coupon.discount
                ),
            }
            : null

    return {
        id,

        currency: quoteCurrency,

        subtotal,

        deliveryFee,

        discount,

        tax,

        total,

        coupon,

        deliveryMethodName: normalizeText(
            quote.deliveryMethod?.name
        ),

        valid:
            quote.valid === true &&
            arithmeticValid,

        isPreview:
            quote.isPreview === true &&
            quote.isMock === true &&
            quote.isAuthoritative === false,

        expiresAt,

        issues:
            Array.isArray(quote.issues)
                ? quote.issues
                : [],
    }
}

/* =========================================================
   QUOTE EXPIRATION
   ========================================================= */

function useQuoteExpiration(expiresAt) {
    const [now, setNow] = useState(
        () => Date.now()
    )

    useEffect(() => {
        if (!Number.isFinite(expiresAt)) {
            return undefined
        }

        const timer = setInterval(
            () => setNow(Date.now()),
            1000
        )

        return () => clearInterval(timer)
    }, [expiresAt])

    const remainingSeconds =
        Number.isFinite(expiresAt)
            ? Math.max(
                0,
                Math.ceil(
                    (
                        expiresAt -
                        now
                    ) / 1000
                )
            )
            : 0

    return {
        remainingSeconds,

        expired:
            Number.isFinite(expiresAt) &&
            remainingSeconds === 0,
    }
}

function formatRemainingTime(seconds) {
    const minutes =
        Math.floor(seconds / 60)

    const remainder =
        seconds % 60

    return `${minutes}:${String(remainder).padStart(2, '0')}`
}

/* =========================================================
   SUMMARY ITEM
   ========================================================= */

function SummaryItem({
    item,
    currency,
    settings,
}) {
    const [
        failedImage,
        setFailedImage,
    ] = useState('')

    const showImage =
        item.image &&
        failedImage !== item.image

    return (
        <li className="sue-summary-item">
            {settings.showImages && (
                <div className="sue-summary-item-image">
                    {showImage ? (
                        <img
                            src={item.image}
                            alt=""
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() =>
                                setFailedImage(item.image)
                            }
                        />
                    ) : (
                        <BookOpen
                            size={23}
                            aria-hidden="true"
                        />
                    )}

                    {settings.showQuantities &&
                        item.quantity > 0 && (
                            <span className="sue-summary-item-quantity">
                                {item.quantity}
                            </span>
                        )}
                </div>
            )}

            <div className="sue-summary-item-content">
                <h3>{item.title}</h3>

                {settings.showAuthors &&
                    item.author && (
                        <p>{item.author}</p>
                    )}

                {settings.showFormats &&
                    item.format && (
                        <span className="sue-summary-item-format">
                            {item.format}
                        </span>
                    )}

                {settings.showQuantities && (
                    <span className="sue-summary-item-unit-price">
                        Qty: {item.quantity ?? '—'}

                        {item.unitPrice !== null &&
                            ` × ${formatMoney(
                                item.unitPrice,
                                currency
                            )}`}
                    </span>
                )}

                {!item.valid && (
                    <span className="sue-summary-item-error">
                        Requires cart review
                    </span>
                )}
            </div>

            <strong className="sue-summary-item-price">
                {formatMoney(
                    item.lineTotal,
                    currency
                )}
            </strong>
        </li>
    )
}

/* =========================================================
   LOADING SKELETON
   ========================================================= */

function SummarySkeleton() {
    return (
        <div
            className="sue-summary-skeleton"
            role="status"
            aria-label="Loading order summary"
        >
            {[0, 1, 2].map((index) => (
                <div
                    key={index}
                    className="sue-summary-skeleton-row"
                    aria-hidden="true"
                >
                    <span className="sue-summary-skeleton-image" />

                    <span className="sue-summary-skeleton-text">
                        <span />
                        <span />
                    </span>

                    <span className="sue-summary-skeleton-price" />
                </div>
            ))}
        </div>
    )
}

/* =========================================================
   EMPTY SUMMARY
   ========================================================= */

function EmptySummary() {
    return (
        <div className="sue-summary-empty">
            <ShoppingBag
                size={34}
                strokeWidth={1.5}
                aria-hidden="true"
            />

            <h3>Your cart is empty</h3>

            <p>
                Add books to your cart to view
                your order summary.
            </p>

            <Link to="/books">
                Browse books
            </Link>
        </div>
    )
}

/* =========================================================
   COUPON FORM
   ========================================================= */

function CouponForm({
    appliedCoupon,
    settings,
    disabled,
    busy,
    error,
    onApply,
    onRemove,
}) {
    const inputId = useId()

    const [
        code,
        setCode,
    ] = useState('')

    const [
        localError,
        setLocalError,
    ] = useState('')

    const [
        submitting,
        setSubmitting,
    ] = useState(false)

    const isBusy =
        busy || submitting

    const errorMessage =
        localError ||
        getErrorMessage(error)

    async function handleSubmit(event) {
        event.preventDefault()

        if (
            disabled ||
            isBusy ||
            typeof onApply !== 'function'
        ) {
            return
        }

        const normalizedCode =
            normalizeCouponCode(code)

        if (!normalizedCode) {
            setLocalError(
                'Enter a valid promotional code.'
            )

            return
        }

        setLocalError('')
        setSubmitting(true)

        try {
            const result =
                await onApply(normalizedCode)

            if (result?.success === false) {
                setLocalError(
                    result.message ||
                    'Unable to apply this code.'
                )

                return
            }

            setCode('')
        } catch {
            setLocalError(
                'Unable to apply this code. Please try again.'
            )
        } finally {
            setSubmitting(false)
        }
    }

    async function handleRemove() {
        if (
            disabled ||
            isBusy ||
            typeof onRemove !== 'function'
        ) {
            return
        }

        setSubmitting(true)
        setLocalError('')

        try {
            const result =
                await onRemove()

            if (result?.success === false) {
                setLocalError(
                    result.message ||
                    'Unable to remove this code.'
                )
            }
        } catch {
            setLocalError(
                'Unable to remove this code.'
            )
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <div className="sue-summary-coupon">
            <label
                htmlFor={inputId}
                className="sue-summary-coupon-label"
            >
                <Tag
                    size={16}
                    aria-hidden="true"
                />

                Promotional code
            </label>

            {appliedCoupon?.code ? (
                <div className="sue-summary-coupon-applied">
                    <Tag
                        size={16}
                        aria-hidden="true"
                    />

                    <span>
                        {appliedCoupon.code}
                        {' — Preview applied'}
                    </span>

                    <button
                        type="button"
                        aria-label="Remove promotional code"
                        disabled={
                            disabled ||
                            isBusy ||
                            typeof onRemove !== 'function'
                        }
                        onClick={handleRemove}
                    >
                        <X
                            size={16}
                            aria-hidden="true"
                        />
                    </button>
                </div>
            ) : (
                <form
                    className="sue-summary-coupon-form"
                    onSubmit={handleSubmit}
                >
                    <input
                        id={inputId}
                        type="text"
                        value={code}
                        maxLength={64}
                        autoComplete="off"
                        placeholder={
                            settings.couponPlaceholder
                        }
                        disabled={
                            disabled ||
                            isBusy ||
                            typeof onApply !== 'function'
                        }
                        onChange={(event) => {
                            setCode(event.target.value)
                            setLocalError('')
                        }}
                    />

                    <button
                        type="submit"
                        disabled={
                            disabled ||
                            isBusy ||
                            !code.trim() ||
                            typeof onApply !== 'function'
                        }
                    >
                        {isBusy ? (
                            <LoaderCircle
                                size={17}
                                className="sue-summary-spinner"
                                aria-label="Applying code"
                            />
                        ) : (
                            settings.couponButtonLabel
                        )}
                    </button>
                </form>
            )}

            {errorMessage && (
                <p
                    className="sue-summary-coupon-error"
                    role="alert"
                >
                    {errorMessage}
                </p>
            )}
        </div>
    )
}

/* =========================================================
   PRICE ROW
   ========================================================= */

function PriceRow({
    label,
    amount,
    currency,
    description,
    discount = false,
}) {
    return (
        <div
            className={[
                'sue-summary-price-row',

                discount &&
                'sue-summary-price-row--discount',
            ]
                .filter(Boolean)
                .join(' ')}
        >
            <div>
                <dt>{label}</dt>

                {description && (
                    <span>{description}</span>
                )}
            </div>

            <dd>
                {amount === null ||
                    amount === undefined
                    ? 'Not calculated'
                    : `${discount && amount > 0
                        ? '−'
                        : ''
                    }${formatMoney(
                        amount,
                        currency
                    )}`}
            </dd>
        </div>
    )
}

/* =========================================================
   PRICING BREAKDOWN
   ========================================================= */

function PricingBreakdown({
    cart,
    quote,
    currency,
    settings,
    hasValidPreviewQuote,
    isRefreshing,
    estimatedDeliveryFee,
}) {
    const subtotal =
        hasValidPreviewQuote
            ? quote.subtotal
            : cart.subtotal

    const deliveryFee =
        hasValidPreviewQuote
            ? quote.deliveryFee
            : estimatedDeliveryFee

    const discount =
        hasValidPreviewQuote
            ? quote.discount
            : null

    const tax =
        hasValidPreviewQuote
            ? quote.tax
            : null

    const total =
        hasValidPreviewQuote
            ? quote.total
            : null

    return (
        <div
            className="sue-summary-pricing"
            aria-busy={isRefreshing}
        >
            <dl className="sue-summary-price-list">
                <PriceRow
                    label="Subtotal"
                    amount={subtotal}
                    currency={currency}
                    description={
                        hasValidPreviewQuote
                            ? ''
                            : 'Cart estimate'
                    }
                />

                {settings.showDelivery && (
                    <PriceRow
                        label="Delivery"
                        amount={deliveryFee}
                        currency={currency}
                        description={
                            hasValidPreviewQuote
                                ? quote.deliveryMethodName
                                : deliveryFee !== null
                                    ? 'Estimated delivery fee'
                                    : 'Select a delivery method'
                        }
                    />
                )}

                {settings.showDiscount && (
                    <PriceRow
                        label="Discount"
                        amount={discount}
                        currency={currency}
                        discount
                    />
                )}

                {settings.showTax && (
                    <PriceRow
                        label="Tax"
                        amount={tax}
                        currency={currency}
                    />
                )}
            </dl>

            <div className="sue-summary-total">
                <div>
                    <span className="sue-summary-total-label">
                        {hasValidPreviewQuote
                            ? 'Preview total'
                            : 'Order total'}
                    </span>

                    <span className="sue-summary-total-currency">
                        {currency}
                    </span>
                </div>

                <strong>
                    {isRefreshing ? (
                        <LoaderCircle
                            size={23}
                            className="sue-summary-spinner"
                            aria-label="Updating total"
                        />
                    ) : total !== null ? (
                        formatMoney(total, currency)
                    ) : (
                        'Pending'
                    )}
                </strong>
            </div>
        </div>
    )
}

/* =========================================================
   QUOTE STATUS
   ========================================================= */

function QuoteStatus({
    quote,
    status,
    expired,
    remainingSeconds,
    hasValidPreviewQuote,
    isRefreshing,
    disabled,
    error,
    message,
    onRefresh,
    settings,
}) {
    const errorMessage =
        getErrorMessage(error)

    let title = 'Pricing pending'

    let description =
        message ||
        'Complete delivery selection to calculate pricing.'

    let Icon = Info

    let variant = 'neutral'

    if (isRefreshing) {
        title = 'Updating pricing'

        description =
            'Calculating the latest preview totals.'

        Icon = LoaderCircle
    } else if (errorMessage) {
        title = 'Pricing unavailable'

        description = errorMessage

        Icon = CircleAlert

        variant = 'error'
    } else if (expired) {
        title = 'Pricing preview expired'

        description =
            'Refresh the preview to obtain updated totals.'

        Icon = Clock3

        variant = 'warning'
    } else if (hasValidPreviewQuote) {
        title = 'Preview pricing ready'

        description =
            'Development preview only. No payment is due.'

        Icon = Clock3
    } else if (
        status === 'invalid' ||
        (quote && !quote.valid)
    ) {
        title = 'Pricing requires review'

        description =
            message ||
            'The current quote could not be validated.'

        Icon = CircleAlert

        variant = 'warning'
    }

    return (
        <div
            className={`sue-summary-quote-status sue-summary-quote-status--${variant}`}
            role={
                errorMessage
                    ? 'alert'
                    : 'status'
            }
        >
            <Icon
                size={19}
                aria-hidden="true"
                className={
                    isRefreshing
                        ? 'sue-summary-spinner'
                        : undefined
                }
            />

            <div className="sue-summary-quote-content">
                <strong>{title}</strong>

                <p>{description}</p>

                {hasValidPreviewQuote && (
                    <span className="sue-summary-quote-expiration">
                        Expires in{' '}
                        {formatRemainingTime(
                            remainingSeconds
                        )}
                    </span>
                )}

                {settings.showRefresh &&
                    typeof onRefresh === 'function' && (
                        <button
                            type="button"
                            className="sue-summary-refresh"
                            disabled={
                                disabled ||
                                isRefreshing
                            }
                            onClick={onRefresh}
                        >
                            <RefreshCw
                                size={14}
                                aria-hidden="true"
                            />

                            Refresh pricing
                        </button>
                    )}
            </div>
        </div>
    )
}

/* =========================================================
   QUOTE VALIDATION ISSUES
   ========================================================= */

function QuoteIssues({ issues }) {
    const messages =
        Array.isArray(issues)
            ? issues
                .map((issue) =>
                    typeof issue === 'string'
                        ? issue
                        : normalizeText(issue?.message)
                )
                .filter(Boolean)
                .slice(0, 10)
            : []

    if (!messages.length) {
        return null
    }

    return (
        <div
            className="sue-summary-issues"
            role="alert"
        >
            <strong>Pricing review required</strong>

            <ul>
                {messages.map((message, index) => (
                    <li key={`${index}-${message}`}>
                        {message}
                    </li>
                ))}
            </ul>
        </div>
    )
}

/* =========================================================
   CHECKOUT SUMMARY COMPONENT
   ========================================================= */

export default function CheckoutSummary({
    cart,

    items,

    checkout,

    quote: providedQuote,

    quoteState = null,

    currency: providedCurrency,

    settings: providedSettings,

    estimatedDeliveryFee:
    providedDeliveryFee = null,

    isLoading = false,

    isRefreshing = false,

    isApplyingCoupon = false,

    disabled = false,

    busy = false,

    error = null,

    couponError = null,

    onApplyCoupon,

    onRemoveCoupon,

    onRefreshQuote,

    className = '',
}) {
    const contentId = useId()

    /* =====================================================
       SETTINGS
       ===================================================== */

    const settings =
        normalizeSettings(providedSettings)

    const [
        expanded,
        setExpanded,
    ] = useState(
        settings.defaultExpanded !== false
    )

    const currency =
        normalizeCurrency(
            providedCurrency ??
            cart?.currency ??
            cart?.totals?.currency ??
            settings.currency
        ) ?? 'KES'

    /* =====================================================
       CART INFORMATION
       ===================================================== */

    const normalizedCart =
        normalizeCart(
            cart,
            items,
            currency
        )

    /* =====================================================
       QUOTE INFORMATION

       A supplied quote alone is not sufficient.
       The parent quote hook must validate it.
       ===================================================== */

    const quoteSource =
        quoteState
            ? quoteState.quote
            : providedQuote ??
            checkout?.quote ??
            null

    const quote =
        normalizeQuote(
            quoteSource,
            currency
        )

    const expiration =
        useQuoteExpiration(
            quote?.expiresAt
        )

    const quoteLoading =
        quoteState?.isLoading === true ||
        quoteState?.isRefreshing === true ||
        isRefreshing

    const quoteError =
        quoteState?.errorMessage ||
        quoteState?.error ||
        error

    const hasValidPreviewQuote =
        Boolean(quote) &&
        quote.valid === true &&
        quote.isPreview === true &&
        quoteState?.hasValidPreviewQuote === true &&
        quoteState?.quote?.id === quote.id &&
        !expiration.expired &&
        !quoteLoading &&
        !quoteError &&
        !normalizedCart.hasInvalidItems &&
        !normalizedCart.isEmpty

    /* =====================================================
       DELIVERY ESTIMATE
       ===================================================== */

    const estimatedDeliveryFee =
        normalizeMoney(providedDeliveryFee)

    /* =====================================================
       COUPON OPERATIONS
       ===================================================== */

    const applyCoupon =
        onApplyCoupon ??
        quoteState?.applyCoupon

    const removeCoupon =
        onRemoveCoupon ??
        quoteState?.removeCoupon

    const refreshQuote =
        onRefreshQuote ??
        quoteState?.refreshQuote ??
        quoteState?.refresh

    const couponBusy =
        isApplyingCoupon ||
        quoteState?.isApplyingCoupon === true

    const resolvedCouponError =
        couponError ??
        quoteState?.couponError

    const appliedCoupon =
        hasValidPreviewQuote
            ? quote.coupon
            : null

    /* =====================================================
       COMPONENT STATUS
       ===================================================== */

    const cartLoading =
        isLoading ||
        cart?.isLoading === true

    const isBusy =
        busy ||
        quoteLoading ||
        cartLoading

    const controlsDisabled =
        disabled ||
        isBusy ||
        normalizedCart.isEmpty ||
        normalizedCart.hasInvalidItems ||
        quoteState?.canFetch !== true

    const showContent =
        !settings.collapsible ||
        expanded

    const rootClassName = [
        'sue-summary sue-v2-commerce sue-v2-summary',
        className,
    ]
        .filter(Boolean)
        .join(' ')

    /* =====================================================
       COMPONENT RENDER
       ===================================================== */

    return (
        <aside
            className={rootClassName}
            aria-label={settings.heading}
            aria-busy={isBusy}
        >
            <header className="sue-summary-header">
                <div className="sue-summary-header-main">
                    <span className="sue-summary-header-icon">
                        <ShoppingBag
                            size={21}
                            aria-hidden="true"
                        />
                    </span>

                    <div>
                        <h2>{settings.heading}</h2>

                        <p>
                            {normalizedCart.itemCount}{' '}

                            {normalizedCart.itemCount === 1
                                ? 'item'
                                : 'items'}
                        </p>
                    </div>
                </div>

                {settings.collapsible && (
                    <button
                        type="button"
                        className="sue-summary-toggle"
                        aria-expanded={expanded}
                        aria-controls={contentId}
                        aria-label={
                            expanded
                                ? 'Collapse order summary'
                                : 'Expand order summary'
                        }
                        onClick={() =>
                            setExpanded(
                                (previous) => !previous
                            )
                        }
                    >
                        <span className="sue-v2-summary-toggle-label">{expanded ? 'Hide details' : 'Show details'}</span>
                        {expanded ? (
                            <ChevronUp size={20} />
                        ) : (
                            <ChevronDown size={20} />
                        )}
                    </button>
                )}
            </header>

            {!showContent && (
                <div className="sue-summary-collapsed">
                    <span>
                        {hasValidPreviewQuote
                            ? 'Preview total'
                            : 'Estimated subtotal'}
                    </span>

                    <strong>
                        {formatMoney(
                            hasValidPreviewQuote
                                ? quote.total
                                : normalizedCart.subtotal,
                            currency
                        )}
                    </strong>
                </div>
            )}

            <div
                id={contentId}
                className="sue-summary-content"
                hidden={!showContent}
            >
                {cartLoading ? (
                    <SummarySkeleton />
                ) : normalizedCart.isEmpty ? (
                    <EmptySummary />
                ) : (
                    <>
                        <section className="sue-summary-products">
                            <div className="sue-summary-section-heading">
                                <h3>Your books</h3>

                                {settings.showEditCart &&
                                    !busy && (
                                        <Link
                                            to={settings.editCartPath}
                                            className="sue-summary-edit-link"
                                        >
                                            Edit cart
                                        </Link>
                                    )}
                            </div>

                            <ul className="sue-summary-items">
                                {normalizedCart.items.map(
                                    (item, index) => (
                                        <SummaryItem
                                            key={`${item.id}-${index}`}
                                            item={item}
                                            currency={currency}
                                            settings={settings}
                                        />
                                    )
                                )}
                            </ul>
                        </section>

                        {normalizedCart.hasInvalidItems && (
                            <div
                                className="sue-summary-issues"
                                role="alert"
                            >
                                <strong>
                                    Review your shopping cart
                                </strong>

                                <p>
                                    Some books have unavailable
                                    prices, invalid quantities
                                    or stock restrictions.
                                </p>

                                <Link to="/cart">
                                    Return to cart
                                </Link>
                            </div>
                        )}

                        {settings.showCoupon && (
                            <CouponForm
                                appliedCoupon={appliedCoupon}
                                settings={settings}
                                disabled={controlsDisabled}
                                busy={couponBusy}
                                error={resolvedCouponError}
                                onApply={applyCoupon}
                                onRemove={removeCoupon}
                            />
                        )}

                        <PricingBreakdown
                            cart={normalizedCart}
                            quote={quote}
                            currency={currency}
                            settings={settings}
                            hasValidPreviewQuote={
                                hasValidPreviewQuote
                            }
                            isRefreshing={quoteLoading}
                            estimatedDeliveryFee={
                                estimatedDeliveryFee
                            }
                        />

                        <QuoteStatus
                            quote={quote}
                            status={quoteState?.status}
                            expired={expiration.expired}
                            remainingSeconds={
                                expiration.remainingSeconds
                            }
                            hasValidPreviewQuote={
                                hasValidPreviewQuote
                            }
                            isRefreshing={quoteLoading}
                            disabled={controlsDisabled}
                            error={quoteError}
                            message={quoteState?.message}
                            onRefresh={refreshQuote}
                            settings={settings}
                        />

                        {!hasValidPreviewQuote &&
                            !quoteLoading && (
                                <QuoteIssues
                                    issues={
                                        quoteState?.validationIssues
                                    }
                                />
                            )}

                        {settings.showPricingNotice && (
                            <div className="sue-summary-pricing-notice">
                                <Truck
                                    size={17}
                                    aria-hidden="true"
                                />

                                <p>
                                    Prices and delivery charges
                                    are estimates until validated
                                    by the backend. Preview totals
                                    cannot be used to place orders
                                    or initiate payments.
                                </p>
                            </div>
                        )}
                    </>
                )}
            </div>
        </aside>
    )
}