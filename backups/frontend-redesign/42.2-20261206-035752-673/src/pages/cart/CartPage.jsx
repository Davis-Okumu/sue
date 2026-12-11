
import {
    useEffect,
    useId,
    useRef,
    useState,
} from 'react'

import { Link } from 'react-router-dom'

import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    ShoppingBag,
    ChevronRight,
    ShieldCheck,
    Truck,
    Tag,
    CircleAlert,
    CircleCheck,
    LoaderCircle,
    RefreshCw,
    Trash2,
    X,
    Package,
    Lock,
} from 'lucide-react'

import {
    useOptionalCart,
} from '../../hooks/useCart.js'

import {
    getFeaturedBooks,
} from '../../services/books.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import CartItem from '../../components/cart/CartItem.jsx'
import BookCard from '../../components/books/BookCard.jsx'

import './CartPage.css'
import '../../components/checkout/EditorialCommerce.css'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const EMPTY_ITEMS = []

const DEFAULT_CONTENT = {
    heading: 'Your Shopping Bag',

    description:
        'A thoughtful collection for your next chapter.',

    emptyHeading:
        'Your shopping bag is empty',

    emptyDescription:
        'Discover inspiring books to nurture your mind, nourish your soul and enrich your life.',

    checkoutLabel:
        'Proceed to Checkout',

    continueShoppingLabel:
        'Continue Shopping',

    summaryHeading:
        'Order Summary',

    recommendationsHeading:
        'You Might Also Enjoy',

    recommendationsDescription:
        'Discover more books for your reading journey.',

    deliveryMessage:
        'Delivery charges are calculated at checkout.',

    showRecommendations: true,

    showCoupon: true,

    showSavings: true,

    showDeliveryInformation: true,

    showSecurityInformation: true,

    showClearCart: true,

    recommendationsLimit: 4,
}

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : ''
}

function normalizeNumber(value, fallback = null) {
    if (
        value === null ||
        value === undefined ||
        value === ''
    ) {
        return fallback
    }

    const number = Number(value)

    return Number.isFinite(number) &&
        number >= 0
        ? number
        : fallback
}

function normalizeCurrency(value) {
    const currency =
        normalizeText(value).toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : 'KES'
}

function isEnabled(value) {
    return (
        value !== false &&
        value !== 0 &&
        value !== '0' &&
        value !== 'false'
    )
}

function formatCurrency(amount, currency = 'KES') {
    const value = normalizeNumber(amount)

    if (value === null) {
        return 'Not calculated'
    }

    const digits =
        Number.isInteger(value) ? 0 : 2

    if (currency === 'KES') {
        return `KSh ${new Intl.NumberFormat(
            'en-KE',
            {
                minimumFractionDigits: digits,
                maximumFractionDigits: 2,
            }
        ).format(value)}`
    }

    return new Intl.NumberFormat(
        'en-KE',
        {
            style: 'currency',
            currency,
            minimumFractionDigits: digits,
            maximumFractionDigits: 2,
        }
    ).format(value)
}

function getErrorMessage(
    error,
    fallback = 'Something went wrong. Please try again.'
) {
    if (typeof error === 'string') {
        return error
    }

    return error?.message || fallback
}

function getItemId(item) {
    return (
        item.cartItemId ??
        item.cart_item_id ??
        item.id ??
        item.bookId ??
        item.book_id
    )
}

function getBookIdentity(book) {
    const value =
        book?.bookId ??
        book?.book_id ??
        book?.book?.id ??
        book?.product?.id ??
        book?.id ??
        book?.slug

    return value == null
        ? ''
        : String(value)
}

function getBookSlug(book) {
    return normalizeText(
        book?.slug ??
        book?.book?.slug ??
        book?.product?.slug
    )
}

function getItemCount(items) {
    return items.reduce(
        (sum, item) =>
            sum +
            Math.max(
                0,
                Number(item.quantity) || 0
            ),
        0
    )
}

/* =========================================================
   CART VALIDATION
   ========================================================= */

function isExplicitlyUnavailable(value) {
    return (
        value === false ||
        value === 0 ||
        value === '0' ||
        value === 'false'
    )
}

function isUnavailableItem(item) {
    const book =
        item.book ??
        item.product ??
        {}

    const status = normalizeText(
        item.status ??
        book.status
    ).toLowerCase()

    const unavailableStatuses = [
        'draft',
        'archived',
        'inactive',
        'deleted',
        'unavailable',
        'sold_out',
        'out_of_stock',
    ]

    const stock = normalizeNumber(
        item.stockQuantity ??
        item.stock_quantity ??
        item.availableQuantity ??
        book.stockQuantity ??
        book.stock_quantity
    )

    return (
        isExplicitlyUnavailable(
            item.isAvailable ??
            item.is_available ??
            item.inStock ??
            item.in_stock ??
            book.inStock
        ) ||
        unavailableStatuses.includes(status) ||
        stock === 0
    )
}

function hasInvalidQuantity(item) {
    const quantity = Number(item.quantity)

    if (
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 99
    ) {
        return true
    }

    const stock = normalizeNumber(
        item.stockQuantity ??
        item.stock_quantity ??
        item.book?.stockQuantity
    )

    const maximum = normalizeNumber(
        item.maximumQuantity ??
        item.maximum_quantity
    )

    return (
        item.hasInvalidQuantity === true ||
        (stock !== null && quantity > stock) ||
        (maximum !== null && quantity > maximum)
    )
}

function normalizeTotals(totals = {}, items = []) {
    const calculatedSubtotal = items.reduce(
        (sum, item) => {
            const lineTotal = normalizeNumber(
                item.lineTotal ??
                item.line_total ??
                item.lineSubtotal
            )

            if (lineTotal !== null) {
                return sum + lineTotal
            }

            const price = normalizeNumber(
                item.unitPrice ??
                item.unit_price ??
                item.price ??
                item.book?.price,
                0
            )

            const quantity = normalizeNumber(
                item.quantity,
                0
            )

            return sum + price * quantity
        },
        0
    )

    const subtotal = normalizeNumber(
        totals.subtotal,
        calculatedSubtotal
    )

    const savings = normalizeNumber(
        totals.savings ??
        totals.totalSavings,
        0
    )

    const couponDiscount = normalizeNumber(
        totals.couponDiscount ??
        totals.coupon_discount,
        0
    )

    const shippingFee = normalizeNumber(
        totals.shippingFee ??
        totals.shipping_fee
    )

    const taxTotal = normalizeNumber(
        totals.taxTotal ??
        totals.tax_total
    )

    const total = normalizeNumber(
        totals.total ??
        totals.grandTotal ??
        totals.grand_total
    )

    const estimatedTotal = normalizeNumber(
        totals.estimatedTotal ??
        totals.estimated_total,
        Math.max(
            0,
            subtotal -
            couponDiscount +
            (shippingFee ?? 0) +
            (taxTotal ?? 0)
        )
    )

    return {
        currency: normalizeCurrency(
            totals.currency ??
            items[0]?.currency ??
            'KES'
        ),

        subtotal,

        savings,

        couponDiscount,

        shippingFee,

        taxTotal,

        total,

        estimatedTotal,
    }
}

/* =========================================================
   BREADCRUMBS
   ========================================================= */

function CartBreadcrumbs() {
    return (
        <nav
            className="sue-cart-breadcrumbs"
            aria-label="Breadcrumb"
        >
            <Link to="/">
                Home
            </Link>

            <ChevronRight
                size={14}
                aria-hidden="true"
            />

            <Link to="/books">
                Books
            </Link>

            <ChevronRight
                size={14}
                aria-hidden="true"
            />

            <span aria-current="page">
                Shopping Bag
            </span>
        </nav>
    )
}

/* =========================================================
   PAGE HEADER
   ========================================================= */

function CartPageHeader({
    content,
    itemCount,
}) {
    return (
        <header className="sue-cart-page-header">

            <CartBreadcrumbs />

            <div className="sue-v2-cart-hero">
            <div className="sue-cart-page-heading">

                <span className="sue-cart-page-eyebrow">
                    Your Reading Journey
                </span>

                <h1>
                    {content.heading}

                    {itemCount > 0 && (
                        <span className="sue-cart-page-count">
                            {itemCount}
                        </span>
                    )}
                </h1>

                {content.description && (
                    <p>
                        {content.description}
                    </p>
                )}

            </div>
            <div className="sue-v2-cart-hero-photo" aria-hidden="true" />
            </div>

        </header>
    )
}

/* =========================================================
   EMPTY CART
   ========================================================= */

function EmptyCart({
    content,
}) {
    return (
        <section className="sue-cart-empty">

            <div
                className="sue-cart-empty-icon"
                aria-hidden="true"
            >
                <ShoppingBag
                    size={54}
                    strokeWidth={1.2}
                />

                <span>
                    <BookOpen
                        size={24}
                        strokeWidth={1.5}
                    />
                </span>
            </div>

            <h2>
                {content.emptyHeading}
            </h2>

            <p>
                {content.emptyDescription}
            </p>

            <Link
                to="/books"
                className="
                    sue-cart-button
                    sue-cart-button--primary
                "
            >
                Explore Our Books

                <ArrowRight
                    size={18}
                    aria-hidden="true"
                />
            </Link>

            <Link
                to="/"
                className="sue-cart-text-link"
            >
                <ArrowLeft
                    size={16}
                    aria-hidden="true"
                />

                Return to Home
            </Link>

        </section>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function CartLoadingState() {
    return (
        <div
            className="sue-cart-layout"
            role="status"
            aria-label="Loading shopping bag"
            aria-busy="true"
        >
            <div className="sue-cart-items-panel">

                {[1, 2, 3].map((item) => (
                    <div
                        key={item}
                        className="sue-cart-skeleton-item"
                    >
                        <div className="
                            sue-cart-skeleton
                            sue-cart-skeleton-cover
                        " />

                        <div className="sue-cart-skeleton-details">

                            <div className="
                                sue-cart-skeleton
                                sue-cart-skeleton-title
                            " />

                            <div className="
                                sue-cart-skeleton
                                sue-cart-skeleton-text
                            " />

                            <div className="
                                sue-cart-skeleton
                                sue-cart-skeleton-price
                            " />

                        </div>
                    </div>
                ))}

            </div>

            <div className="sue-cart-summary-panel">

                <div className="
                    sue-cart-skeleton
                    sue-cart-skeleton-title
                " />

                {[1, 2, 3, 4].map((row) => (
                    <div
                        key={row}
                        className="
                            sue-cart-skeleton
                            sue-cart-skeleton-summary-row
                        "
                    />
                ))}

                <div className="
                    sue-cart-skeleton
                    sue-cart-skeleton-button
                " />

            </div>
        </div>
    )
}

/* =========================================================
   ERROR STATE
   ========================================================= */

function CartErrorState({
    error,
    onRetry,
}) {
    return (
        <section
            className="sue-cart-error-state"
            role="alert"
        >
            <CircleAlert
                size={42}
                strokeWidth={1.4}
                aria-hidden="true"
            />

            <h2>
                Unable to load your shopping bag
            </h2>

            <p>
                {getErrorMessage(error)}
            </p>

            {typeof onRetry === 'function' && (
                <button
                    type="button"
                    className="
                        sue-cart-button
                        sue-cart-button--primary
                    "
                    onClick={() => onRetry()}
                >
                    <RefreshCw
                        size={17}
                        aria-hidden="true"
                    />

                    Try Again
                </button>
            )}

            <Link
                to="/books"
                className="sue-cart-text-link"
            >
                Continue Shopping
            </Link>

        </section>
    )
}

/* =========================================================
   INLINE FEEDBACK
   ========================================================= */

function CartFeedback({
    message,
    type = 'error',
    onDismiss,
}) {
    if (!message) {
        return null
    }

    const Icon =
        type === 'success'
            ? CircleCheck
            : CircleAlert

    return (
        <div
            className={[
                'sue-cart-feedback',
                `sue-cart-feedback--${type}`,
            ].join(' ')}
            role={
                type === 'error'
                    ? 'alert'
                    : 'status'
            }
        >
            <Icon
                size={18}
                aria-hidden="true"
            />

            <span>
                {message}
            </span>

            {typeof onDismiss === 'function' && (
                <button
                    type="button"
                    onClick={onDismiss}
                    aria-label="Dismiss message"
                >
                    <X
                        size={16}
                        aria-hidden="true"
                    />
                </button>
            )}

        </div>
    )
}

/* =========================================================
   CLEAR CART CONFIRMATION
   ========================================================= */

function ClearCartDialog({
    onConfirm,
    isClearing,
    onCancel,
    error,
}) {
    const dialogRef = useRef(null)

    const headingId = useId()

    const descriptionId = useId()

    useEffect(() => {
        const dialog = dialogRef.current

        if (!dialog) {
            return undefined
        }

        dialog.showModal()

        return () => {
            if (dialog.open) {
                dialog.close()
            }
        }
    }, [])

    return (
        <dialog
            ref={dialogRef}
            className="sue-cart-clear-dialog"
            aria-labelledby={headingId}
            aria-describedby={descriptionId}
            onCancel={(event) => {
                event.preventDefault()

                if (!isClearing) {
                    onCancel()
                }
            }}
        >
            <div className="sue-cart-clear-dialog-content">

                <div className="sue-cart-clear-icon">
                    <Trash2
                        size={26}
                        strokeWidth={1.5}
                        aria-hidden="true"
                    />
                </div>

                <h2 id={headingId}>
                    Clear your shopping bag?
                </h2>

                <p id={descriptionId}>
                    All books will be removed from
                    your shopping bag.
                </p>

                <CartFeedback
                    message={error}
                />

                <div className="sue-cart-clear-actions">

                    <button
                        type="button"
                        className="
                            sue-cart-button
                            sue-cart-button--outline
                        "
                        disabled={isClearing}
                        onClick={onCancel}
                        autoFocus
                    >
                        Keep Books
                    </button>

                    <button
                        type="button"
                        className="
                            sue-cart-button
                            sue-cart-button--danger
                        "
                        disabled={isClearing}
                        onClick={onConfirm}
                    >
                        {isClearing && (
                            <LoaderCircle
                                size={16}
                                className="sue-cart-spinner"
                                aria-hidden="true"
                            />
                        )}

                        {isClearing
                            ? 'Clearing...'
                            : 'Clear Bag'}
                    </button>

                </div>

            </div>
        </dialog>
    )
}

/* =========================================================
   CART ITEMS PANEL
   ========================================================= */

function CartItemsPanel({
    items,
    itemCount,
    isLoading,
    content,
    onUpdateQuantity,
    onRemove,
    onClearCart,
}) {
    const [showClearDialog, setShowClearDialog] =
        useState(false)

    const [isClearing, setIsClearing] =
        useState(false)

    const [clearError, setClearError] =
        useState('')

    const clearingRef = useRef(false)

    async function handleClearCart() {
        if (
            clearingRef.current ||
            typeof onClearCart !== 'function'
        ) {
            return
        }

        clearingRef.current = true

        setClearError('')

        setIsClearing(true)

        try {
            await onClearCart()

            setShowClearDialog(false)
        } catch (error) {
            setClearError(
                getErrorMessage(
                    error,
                    'Unable to clear your shopping bag.'
                )
            )
        } finally {
            clearingRef.current = false

            setIsClearing(false)
        }
    }

    return (
        <section
            className="sue-cart-items-panel"
            aria-label="Shopping bag items"
            aria-busy={isLoading || isClearing}
        >

            <div className="sue-cart-items-heading">

                <div>
                    <h2>
                        Shopping Bag
                    </h2>

                    <p>
                        {itemCount}{' '}
                        {itemCount === 1
                            ? 'book'
                            : 'books'} in your bag
                    </p>
                </div>

                {isEnabled(content.showClearCart) &&
                    typeof onClearCart === 'function' && (
                        <button
                            type="button"
                            className="sue-cart-clear-button"
                            disabled={
                                isLoading ||
                                isClearing
                            }
                            onClick={() => {
                                setClearError('')

                                setShowClearDialog(true)
                            }}
                        >
                            <Trash2
                                size={15}
                                aria-hidden="true"
                            />

                            Clear Bag
                        </button>
                    )}

            </div>

            <a className="sue-v2-cart-summary-jump" href="#sue-cart-order-summary">
                View order summary <ArrowRight size={16} aria-hidden="true" />
            </a>

            <div
                className="sue-cart-table-heading"
                aria-hidden="true"
            >
                <span>
                    Book
                </span>

                <span>
                    Quantity
                </span>

                <span>
                    Total
                </span>
            </div>

            <ul className="sue-cart-items-list">

                {items.map((item) => (
                    <li key={getItemId(item)}>

                        <CartItem
                            item={item}
                            variant="default"
                            showAuthor
                            showFormat
                            showStock
                            showSavings={
                                isEnabled(
                                    content.showSavings
                                )
                            }
                            disabled={
                                isLoading ||
                                isClearing
                            }
                            onUpdateQuantity={
                                onUpdateQuantity
                            }
                            onRemove={onRemove}
                        />

                    </li>
                ))}

            </ul>

            <div className="sue-cart-items-footer">

                <Link
                    to="/books"
                    className="sue-cart-text-link"
                >
                    <ArrowLeft
                        size={17}
                        aria-hidden="true"
                    />

                    {content.continueShoppingLabel}
                </Link>

                {isLoading && (
                    <span
                        className="sue-cart-updating"
                        role="status"
                    >
                        <LoaderCircle
                            size={15}
                            className="sue-cart-spinner"
                            aria-hidden="true"
                        />

                        Updating bag...
                    </span>
                )}

            </div>

            {showClearDialog && (
                <ClearCartDialog
                    isClearing={isClearing}
                    error={clearError}
                    onConfirm={handleClearCart}
                    onCancel={() =>
                        setShowClearDialog(false)
                    }
                />
            )}

        </section>
    )
}

/* =========================================================
   COUPON FORM
   ========================================================= */

function CouponForm({
    coupon,
    onApplyCoupon,
    onRemoveCoupon,
    disabled,
}) {
    const inputId = useId()

    const errorId = useId()

    const inputRef = useRef(null)

    const pendingRef = useRef(false)

    const [code, setCode] =
        useState('')

    const [pendingAction, setPendingAction] =
        useState(null)

    const [error, setError] =
        useState('')

    const [message, setMessage] =
        useState('')

    const appliedCode = normalizeText(
        typeof coupon === 'string'
            ? coupon
            : coupon?.code ??
            coupon?.couponCode
    )

    const isBusy =
        pendingAction !== null

    async function handleApply(event) {
        event.preventDefault()

        if (
            disabled ||
            pendingRef.current ||
            typeof onApplyCoupon !== 'function'
        ) {
            return
        }

        const normalizedCode =
            code.trim().toUpperCase()

        if (!normalizedCode) {
            setError(
                'Please enter a coupon code.'
            )

            inputRef.current?.focus()

            return
        }

        if (
            normalizedCode.length > 50 ||
            !/^[A-Z0-9_-]+$/.test(
                normalizedCode
            )
        ) {
            setError(
                'Please enter a valid coupon code.'
            )

            inputRef.current?.focus()

            return
        }

        pendingRef.current = true

        setError('')

        setMessage('')

        setPendingAction('apply')

        try {
            const result =
                await onApplyCoupon(
                    normalizedCode
                )

            if (result?.success === false) {
                throw new Error(
                    result.message ||
                    'This coupon could not be applied.'
                )
            }

            setCode('')

            setMessage(
                'Coupon applied successfully.'
            )
        } catch (requestError) {
            setError(
                getErrorMessage(
                    requestError,
                    'Unable to apply this coupon.'
                )
            )
        } finally {
            pendingRef.current = false

            setPendingAction(null)
        }
    }

    async function handleRemove() {
        if (
            disabled ||
            pendingRef.current ||
            typeof onRemoveCoupon !== 'function'
        ) {
            return
        }

        pendingRef.current = true

        setError('')

        setMessage('')

        setPendingAction('remove')

        try {
            await onRemoveCoupon()

            setMessage(
                'Coupon removed.'
            )
        } catch (requestError) {
            setError(
                getErrorMessage(
                    requestError,
                    'Unable to remove this coupon.'
                )
            )
        } finally {
            pendingRef.current = false

            setPendingAction(null)
        }
    }

    return (
        <section className="sue-cart-coupon">

            <h3>
                <Tag
                    size={17}
                    strokeWidth={1.7}
                    aria-hidden="true"
                />

                Have a coupon?
            </h3>

            {appliedCode ? (
                <div className="sue-cart-applied-coupon">

                    <div>
                        <CircleCheck
                            size={18}
                            aria-hidden="true"
                        />

                        <strong>
                            {appliedCode}
                        </strong>
                    </div>

                    {typeof onRemoveCoupon === 'function' && (
                        <button
                            type="button"
                            disabled={
                                disabled ||
                                isBusy
                            }
                            onClick={handleRemove}
                            aria-label={`Remove coupon ${appliedCode}`}
                        >
                            {pendingAction === 'remove'
                                ? (
                                    <LoaderCircle
                                        size={16}
                                        className="sue-cart-spinner"
                                    />
                                )
                                : (
                                    <X
                                        size={17}
                                        aria-hidden="true"
                                    />
                                )}
                        </button>
                    )}

                </div>
            ) : (
                <form
                    className="sue-cart-coupon-form"
                    onSubmit={handleApply}
                    noValidate
                >

                    <label
                        htmlFor={inputId}
                        className="sr-only"
                    >
                        Coupon code
                    </label>

                    <div className="sue-cart-coupon-input-group">

                        <input
                            ref={inputRef}
                            id={inputId}
                            type="text"
                            value={code}
                            placeholder="Enter coupon code"
                            autoComplete="off"
                            maxLength={50}
                            spellCheck={false}
                            disabled={
                                disabled ||
                                isBusy
                            }
                            aria-invalid={
                                Boolean(error)
                            }
                            aria-describedby={
                                error
                                    ? errorId
                                    : undefined
                            }
                            onChange={(event) => {
                                setCode(
                                    event.target.value
                                )

                                setError('')

                                setMessage('')
                            }}
                        />

                        <button
                            type="submit"
                            disabled={
                                disabled ||
                                isBusy ||
                                !code.trim() ||
                                typeof onApplyCoupon !==
                                'function'
                            }
                        >
                            {pendingAction === 'apply'
                                ? (
                                    <LoaderCircle
                                        size={17}
                                        className="sue-cart-spinner"
                                        aria-label="Applying coupon"
                                    />
                                )
                                : 'Apply'}
                        </button>

                    </div>

                </form>
            )}

            {error && (
                <p
                    id={errorId}
                    className="sue-cart-coupon-error"
                    role="alert"
                >
                    {error}
                </p>
            )}

            {message && !error && (
                <p
                    className="sue-cart-coupon-success"
                    role="status"
                >
                    {message}
                </p>
            )}

        </section>
    )
}

/* =========================================================
   SUMMARY ROW
   ========================================================= */

function SummaryRow({
    label,
    value,
    discount = false,
}) {
    return (
        <div
            className={[
                'sue-cart-summary-row',
                discount
                    ? 'sue-cart-summary-row--discount'
                    : '',
            ].filter(Boolean).join(' ')}
        >
            <span>
                {label}
            </span>

            <strong>
                {value}
            </strong>
        </div>
    )
}

/* =========================================================
   ORDER SUMMARY
   ========================================================= */

function OrderSummary({
    totals,
    itemCount,
    coupon,
    content,
    canCheckout,
    isLoading,
    onApplyCoupon,
    onRemoveCoupon,
}) {
    const {
        currency,
        subtotal,
        savings,
        couponDiscount,
        shippingFee,
        taxTotal,
        total,
        estimatedTotal,
    } = totals

    const displayedTotal =
        total ?? estimatedTotal

    return (
        <aside
            id="sue-cart-order-summary"
            className="sue-cart-summary-panel"
            aria-label="Order summary"
        >

            <h2>
                {content.summaryHeading}
            </h2>

            <div className="sue-cart-summary-breakdown">

                <SummaryRow
                    label={`Subtotal (${itemCount} ${itemCount === 1
                        ? 'book'
                        : 'books'
                        })`}
                    value={formatCurrency(
                        subtotal,
                        currency
                    )}
                />

                {couponDiscount > 0 && (
                    <SummaryRow
                        label="Coupon discount"
                        value={`− ${formatCurrency(
                            couponDiscount,
                            currency
                        )}`}
                        discount
                    />
                )}

                <SummaryRow
                    label="Delivery"
                    value={
                        shippingFee === null
                            ? 'At checkout'
                            : shippingFee === 0
                                ? 'Free'
                                : formatCurrency(
                                    shippingFee,
                                    currency
                                )
                    }
                />

                {taxTotal !== null &&
                    taxTotal > 0 && (
                        <SummaryRow
                            label="Taxes"
                            value={formatCurrency(
                                taxTotal,
                                currency
                            )}
                        />
                    )}

            </div>

            {isEnabled(content.showCoupon) &&
                (
                    coupon ||
                    typeof onApplyCoupon === 'function'
                ) && (
                    <CouponForm
                        coupon={coupon}
                        onApplyCoupon={onApplyCoupon}
                        onRemoveCoupon={onRemoveCoupon}
                        disabled={isLoading}
                    />
                )}

            <div className="sue-cart-summary-total">

                <span>
                    {total === null
                        ? 'Estimated Total'
                        : 'Total'}
                </span>

                <strong>
                    {formatCurrency(
                        displayedTotal,
                        currency
                    )}
                </strong>

            </div>

            {isEnabled(content.showSavings) &&
                savings + couponDiscount > 0 && (
                    <div className="sue-cart-summary-savings">

                        <CircleCheck
                            size={17}
                            aria-hidden="true"
                        />

                        <span>
                            You are saving{' '}

                            <strong>
                                {formatCurrency(
                                    savings +
                                    couponDiscount,
                                    currency
                                )}
                            </strong>

                            {' '}on this order.
                        </span>

                    </div>
                )}

            {shippingFee === null && (
                <p className="sue-cart-summary-note">
                    {content.deliveryMessage}
                </p>
            )}

            {canCheckout && !isLoading ? (
                <Link
                    to="/checkout"
                    className="
                        sue-cart-button
                        sue-cart-button--primary
                        sue-cart-checkout-button
                    "
                >
                    {content.checkoutLabel}

                    <ArrowRight
                        size={19}
                        aria-hidden="true"
                    />
                </Link>
            ) : (
                <button
                    type="button"
                    className="
                        sue-cart-button
                        sue-cart-button--primary
                        sue-cart-checkout-button
                    "
                    disabled
                >
                    {isLoading
                        ? 'Updating shopping bag...'
                        : content.checkoutLabel}

                    {isLoading ? (
                        <LoaderCircle
                            size={18}
                            className="sue-cart-spinner"
                            aria-hidden="true"
                        />
                    ) : (
                        <ArrowRight
                            size={18}
                            aria-hidden="true"
                        />
                    )}
                </button>
            )}

            {isEnabled(
                content.showSecurityInformation
            ) && (
                    <div className="sue-cart-secure-checkout">

                        <Lock
                            size={15}
                            strokeWidth={1.7}
                            aria-hidden="true"
                        />

                        Checkout information

                    </div>
                )}

            <Link
                to="/books"
                className="
                    sue-cart-button
                    sue-cart-button--outline
                "
            >
                {content.continueShoppingLabel}
            </Link>

        </aside>
    )
}

/* =========================================================
   DELIVERY INFORMATION
   ========================================================= */

function DeliveryInformation({
    content,
}) {
    if (
        !isEnabled(
            content.showDeliveryInformation
        )
    ) {
        return null
    }

    const information = [
        {
            id: 'delivery',
            icon: Truck,
            title: 'Nationwide Delivery',
            description:
                'Delivery options across Kenya.',
            path: '/delivery-returns',
        },
        {
            id: 'payment',
            icon: ShieldCheck,
            title: 'Payment Options',
            description:
                'Available payment methods at checkout.',
            path: '/faq',
        },
        {
            id: 'returns',
            icon: Package,
            title: 'Delivery & Returns',
            description:
                'Learn about our delivery and return policies.',
            path: '/delivery-returns',
        },
    ]

    return (
        <section
            className="sue-cart-information"
            aria-label="Shopping information"
        >
            {information.map((item) => {
                const Icon = item.icon

                return (
                    <Link
                        key={item.id}
                        to={item.path}
                        className="sue-cart-information-card"
                    >
                        <div className="sue-cart-information-icon">

                            <Icon
                                size={25}
                                strokeWidth={1.5}
                                aria-hidden="true"
                            />

                        </div>

                        <div>

                            <h3>
                                {item.title}
                            </h3>

                            <p>
                                {item.description}
                            </p>

                        </div>

                    </Link>
                )
            })}
        </section>
    )
}

/* =========================================================
   RECOMMENDED BOOKS
   ========================================================= */

function RecommendedBooks({
    items,
    content,
    onAddToCart,
}) {
    const [requestVersion, setRequestVersion] =
        useState(0)

    const [state, setState] =
        useState({
            books: [],
            status: 'loading',
            error: null,
        })

    const limit = Math.max(
        1,
        Math.min(
            8,
            Math.floor(
                Number(
                    content.recommendationsLimit
                ) || 4
            )
        )
    )

    const enabled = isEnabled(
        content.showRecommendations
    )

    useEffect(() => {
        if (!enabled) {
            return undefined
        }

        const controller =
            new AbortController()

        let active = true

        async function loadBooks() {
            try {
                const books =
                    await getFeaturedBooks(
                        Math.min(limit + 12, 20),
                        {
                            signal:
                                controller.signal,
                        }
                    )

                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                setState({
                    books: Array.isArray(books)
                        ? books
                        : [],

                    status: 'success',

                    error: null,
                })
            } catch (error) {
                if (
                    !active ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setState({
                    books: [],
                    status: 'error',
                    error,
                })
            }
        }

        loadBooks()

        return () => {
            active = false

            controller.abort()
        }
    }, [
        enabled,
        limit,
        requestVersion,
    ])

    if (!enabled) {
        return null
    }

    const cartBookIds = new Set(
        items
            .map(getBookIdentity)
            .filter(Boolean)
    )

    const cartBookSlugs = new Set(
        items
            .map(getBookSlug)
            .filter(Boolean)
    )

    const recommendations = state.books
        .filter((book) => {
            const identity =
                getBookIdentity(book)

            const slug =
                getBookSlug(book)

            return (
                !cartBookIds.has(identity) &&
                !cartBookSlugs.has(slug) &&
                !isUnavailableItem(book)
            )
        })
        .slice(0, limit)

    if (
        state.status === 'success' &&
        recommendations.length === 0
    ) {
        return null
    }

    function handleRetry() {
        setState({
            books: [],
            status: 'loading',
            error: null,
        })

        setRequestVersion(
            (previous) => previous + 1
        )
    }

    return (
        <section
            className="sue-cart-recommendations"
            aria-label="Recommended books"
        >

            <div className="sue-cart-recommendations-header">

                <div>

                    <span className="sue-cart-page-eyebrow">
                        Discover More
                    </span>

                    <h2>
                        {content.recommendationsHeading}
                    </h2>

                    <p>
                        {content.recommendationsDescription}
                    </p>

                </div>

                <Link
                    to="/books"
                    className="sue-cart-text-link"
                >
                    Explore All Books

                    <ArrowRight
                        size={17}
                        aria-hidden="true"
                    />
                </Link>

            </div>

            {state.status === 'loading' ? (
                <div
                    className="sue-cart-recommendations-grid"
                    role="status"
                    aria-label="Loading recommended books"
                >
                    {Array.from(
                        { length: limit },
                        (_, index) => (
                            <div
                                key={index}
                                className="sue-cart-recommendation-skeleton"
                            >
                                <div className="
                                    sue-cart-skeleton
                                    sue-cart-recommendation-cover
                                " />

                                <div className="
                                    sue-cart-skeleton
                                    sue-cart-skeleton-title
                                " />

                                <div className="
                                    sue-cart-skeleton
                                    sue-cart-skeleton-text
                                " />
                            </div>
                        )
                    )}
                </div>
            ) : state.status === 'error' ? (
                <div className="sue-cart-recommendations-error">

                    <p>
                        Recommended books are
                        temporarily unavailable.
                    </p>

                    <button
                        type="button"
                        className="sue-cart-text-link"
                        onClick={handleRetry}
                    >
                        <RefreshCw
                            size={16}
                            aria-hidden="true"
                        />

                        Try Again
                    </button>

                </div>
            ) : (
                <div className="sue-cart-recommendations-grid">

                    {recommendations.map((book) => (
                        <BookCard
                            key={
                                book.id ??
                                book.slug
                            }
                            book={book}
                            showWishlist={false}
                            showCategory={false}
                            onAddToCart={
                                onAddToCart
                            }
                        />
                    ))}

                </div>
            )}

        </section>
    )
}

/* =========================================================
   MAIN CART PAGE
   ========================================================= */

export default function CartPage({
    content,

    items: providedItems,

    totals: providedTotals,

    coupon: providedCoupon,

    isLoading: providedLoading,

    error: providedError,

    canCheckout: providedCanCheckout,

    onUpdateQuantity,

    onRemove,

    onClearCart,

    onApplyCoupon,

    onRemoveCoupon,

    onAddToCart,

    onRefresh,

    onClearError,
}) {
    const cart = useOptionalCart()

    const resolvedContent = {
        ...DEFAULT_CONTENT,
        ...(content ?? {}),
    }

    const items =
        Array.isArray(providedItems)
            ? providedItems
            : Array.isArray(cart?.items)
                ? cart.items
                : EMPTY_ITEMS

    const totals = normalizeTotals(
        providedTotals ??
        cart?.totals ??
        {},
        items
    )

    const coupon =
        providedCoupon ??
        cart?.coupon ??
        cart?.appliedCoupon ??
        null

    const isLoading =
        providedLoading ??
        cart?.isLoading ??
        false

    const error =
        providedError ??
        cart?.error ??
        null

    const updateQuantity =
        onUpdateQuantity ??
        cart?.updateQuantity

    const removeItem =
        onRemove ??
        cart?.removeFromCart

    const clearCart =
        onClearCart ??
        cart?.clearCart

    const applyCoupon =
        onApplyCoupon ??
        cart?.applyCoupon

    const removeCoupon =
        onRemoveCoupon ??
        cart?.removeCoupon

    const addToCart =
        onAddToCart ??
        cart?.addToCart

    const refreshCart =
        onRefresh ??
        cart?.refreshCart

    const clearError =
        onClearError ??
        cart?.clearError

    const itemCount =
        getItemCount(items)

    const isEmpty =
        items.length === 0

    const hasUnavailableItems =
        items.some(isUnavailableItem) ||
        Boolean(cart?.hasUnavailableItems)

    const hasInvalidQuantities =
        items.some(hasInvalidQuantity) ||
        Boolean(cart?.hasInvalidQuantities)

    const canCheckout =
        !isEmpty &&
        !hasUnavailableItems &&
        !hasInvalidQuantities &&
        Boolean(
            providedCanCheckout ??
            cart?.canCheckout ??
            providedTotals?.canCheckout ??
            false
        )

    const isInitialLoading =
        isLoading && isEmpty

    const hasFatalError =
        Boolean(error) &&
        isEmpty &&
        !isLoading

    /* =====================================================
       PAGE RENDER
       ===================================================== */

    return (
        <div className="sue-cart-page sue-v2-commerce sue-v2-cart">

            <div className="sue-cart-page-container">

                <CartPageHeader
                    content={resolvedContent}
                    itemCount={itemCount}
                />

                {isInitialLoading ? (
                    <CartLoadingState />
                ) : hasFatalError ? (
                    <CartErrorState
                        error={error}
                        onRetry={refreshCart}
                    />
                ) : isEmpty ? (
                    <EmptyCart
                        content={resolvedContent}
                    />
                ) : (
                    <>

                        <CartFeedback
                            message={
                                error
                                    ? getErrorMessage(error)
                                    : ''
                            }
                            onDismiss={clearError}
                        />

                        {hasUnavailableItems && (
                            <CartFeedback
                                type="warning"
                                message="
                                    Some books are currently unavailable.
                                    Please remove them before checkout.
                                "
                            />
                        )}

                        {hasInvalidQuantities && (
                            <CartFeedback
                                type="warning"
                                message="
                                    Some quantities exceed the available
                                    stock. Please update your shopping bag.
                                "
                            />
                        )}

                        <div className="sue-cart-layout">

                            <div className="sue-cart-main-column">

                                <CartItemsPanel
                                    items={items}
                                    itemCount={itemCount}
                                    content={resolvedContent}
                                    isLoading={isLoading}
                                    onUpdateQuantity={
                                        updateQuantity
                                    }
                                    onRemove={removeItem}
                                    onClearCart={clearCart}
                                />

                            </div>

                            <div className="sue-cart-sidebar">

                                <OrderSummary
                                    totals={totals}
                                    itemCount={itemCount}
                                    coupon={coupon}
                                    content={resolvedContent}
                                    canCheckout={canCheckout}
                                    isLoading={isLoading}
                                    onApplyCoupon={
                                        applyCoupon
                                    }
                                    onRemoveCoupon={
                                        removeCoupon
                                    }
                                />

                            </div>

                        </div>

                    </>
                )}

                {!isInitialLoading &&
                    !hasFatalError && (
                        <>

                            <DeliveryInformation
                                content={resolvedContent}
                            />

                            <RecommendedBooks
                                items={items}
                                content={resolvedContent}
                                onAddToCart={addToCart}
                            />

                        </>
                    )}

            </div>

        </div>
    )
}
