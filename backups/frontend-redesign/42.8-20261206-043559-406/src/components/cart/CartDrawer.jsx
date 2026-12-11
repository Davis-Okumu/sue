
import {
    useEffect,
    useId,
    useRef,
} from 'react'

import { createPortal } from 'react-dom'

import {
    Link,
    useLocation,
} from 'react-router-dom'

import {
    X,
    ShoppingBag,
    ArrowRight,
    ArrowLeft,
    ShieldCheck,
    Truck,
    CircleAlert,
    LoaderCircle,
    BookOpen,
} from 'lucide-react'

import {
    useOptionalCart,
} from '../../hooks/useCart.js'

import CartItem from './CartItem.jsx'

import './CartDrawer.css'
import '../checkout/EditorialCommerce.css'

/* =========================================================
   DEFAULT CONFIGURATION
   ========================================================= */

const EMPTY_ITEMS = []

const EMPTY_TOTALS = {
    currency: 'KES',
    subtotal: 0,
    savings: 0,
    couponDiscount: 0,
    shippingFee: null,
    taxTotal: null,
    estimatedTotal: 0,
    total: null,
}

const DEFAULT_CONTENT = {
    heading: 'Your Shopping Bag',

    emptyHeading: 'Your bag is empty',

    emptyDescription:
        'Discover inspiring books for your next chapter.',

    continueShoppingLabel:
        'Continue Shopping',

    checkoutLabel:
        'Proceed to Checkout',

    viewCartLabel:
        'View Shopping Bag',

    deliveryMessage:
        'Delivery charges are calculated at checkout.',

    securityMessage:
        'Safe and secure checkout',

    showSavings: true,

    showDeliveryMessage: true,

    showSecurityMessage: true,

    showViewCart: true,
}

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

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
        String(value ?? 'KES')
            .trim()
            .toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : 'KES'
}

function formatCurrency(
    amount,
    currency = 'KES'
) {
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

function isEnabled(value) {
    return (
        value !== false &&
        value !== 0 &&
        value !== '0' &&
        value !== 'false'
    )
}

/* =========================================================
   FOCUS MANAGEMENT
   ========================================================= */

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
].join(',')

function getFocusableElements(container) {
    if (!container) {
        return []
    }

    return Array.from(
        container.querySelectorAll(
            FOCUSABLE_SELECTOR
        )
    ).filter(
        (element) =>
            element.getClientRects().length > 0 &&
            !element.closest('[inert]')
    )
}

/* =========================================================
   EMPTY CART
   ========================================================= */

function EmptyCart({
    content,
    onClose,
}) {
    return (
        <div className="sue-cart-drawer-empty">

            <div
                className="sue-cart-drawer-empty-icon"
                aria-hidden="true"
            >
                <ShoppingBag
                    size={48}
                    strokeWidth={1.25}
                />

                <span className="sue-cart-drawer-empty-decoration">
                    <BookOpen
                        size={21}
                        strokeWidth={1.5}
                    />
                </span>
            </div>

            <h3>
                {content.emptyHeading}
            </h3>

            <p>
                {content.emptyDescription}
            </p>

            <Link
                to="/books"
                className="
                    sue-cart-drawer-button
                    sue-cart-drawer-button--primary
                "
                onClick={onClose}
            >
                {content.continueShoppingLabel}

                <ArrowRight
                    size={17}
                    aria-hidden="true"
                />
            </Link>

        </div>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function CartLoadingState() {
    return (
        <div
            className="sue-cart-drawer-loading"
            role="status"
            aria-live="polite"
        >
            <LoaderCircle
                size={28}
                className="sue-cart-drawer-spinner"
                aria-hidden="true"
            />

            <p>
                Loading your shopping bag...
            </p>
        </div>
    )
}

/* =========================================================
   ERROR FEEDBACK
   ========================================================= */

function CartError({
    error,
    onDismiss,
}) {
    if (!error) {
        return null
    }

    const message =
        typeof error === 'string'
            ? error
            : error.message ||
            'Something went wrong. Please try again.'

    return (
        <div
            className="sue-cart-drawer-error"
            role="alert"
        >
            <CircleAlert
                size={18}
                aria-hidden="true"
            />

            <span>
                {message}
            </span>

            {typeof onDismiss === 'function' && (
                <button
                    type="button"
                    className="sue-cart-drawer-error-dismiss"
                    onClick={onDismiss}
                    aria-label="Dismiss error"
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
   CART AVAILABILITY WARNING
   ========================================================= */

function CartAvailabilityWarning({
    hasUnavailableItems,
    hasInvalidQuantities,
}) {
    if (
        !hasUnavailableItems &&
        !hasInvalidQuantities
    ) {
        return null
    }

    return (
        <div
            className="sue-cart-drawer-warning"
            role="status"
        >
            <CircleAlert
                size={18}
                aria-hidden="true"
            />

            <div>
                <strong>
                    Your bag needs attention
                </strong>

                <p>
                    {hasUnavailableItems
                        ? 'Some books are currently unavailable. Please remove them before checkout.'
                        : 'Some quantities exceed the available stock. Please update your shopping bag.'}
                </p>
            </div>
        </div>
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
                'sue-cart-drawer-summary-row',
                discount
                    ? 'sue-cart-drawer-summary-row--discount'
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
   CART SUMMARY
   ========================================================= */

function CartSummary({
    totals,
    content,
    itemCount,
    canCheckout,
    isLoading,
    onClose,
}) {
    const currency = normalizeCurrency(
        totals.currency
    )

    const subtotal = normalizeNumber(
        totals.subtotal,
        0
    )

    const savings = normalizeNumber(
        totals.savings,
        0
    )

    const couponDiscount = normalizeNumber(
        totals.couponDiscount,
        0
    )

    const shippingFee = normalizeNumber(
        totals.shippingFee
    )

    const taxTotal = normalizeNumber(
        totals.taxTotal
    )

    const finalTotal = normalizeNumber(
        totals.total
    )

    const estimatedTotal = normalizeNumber(
        totals.estimatedTotal,
        Math.max(
            0,
            subtotal -
            couponDiscount +
            (shippingFee ?? 0) +
            (taxTotal ?? 0)
        )
    )

    const displayedTotal =
        finalTotal ?? estimatedTotal

    const checkoutEnabled =
        canCheckout && !isLoading

    return (
        <footer className="sue-cart-drawer-footer">

            {isEnabled(content.showSavings) &&
                savings + couponDiscount > 0 && (
                    <div className="sue-cart-drawer-savings">
                        You are saving{' '}
                        <strong>
                            {formatCurrency(
                                savings + couponDiscount,
                                currency
                            )}
                        </strong>
                        {' '}on this order.
                    </div>
                )}

            <div className="sue-cart-drawer-summary">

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

                <div className="sue-cart-drawer-total">

                    <span>
                        {finalTotal === null
                            ? 'Estimated total'
                            : 'Total'}
                    </span>

                    <strong>
                        {formatCurrency(
                            displayedTotal,
                            currency
                        )}
                    </strong>

                </div>

            </div>

            {isEnabled(
                content.showDeliveryMessage
            ) &&
                shippingFee === null && (
                    <div className="sue-cart-drawer-delivery-note">

                        <Truck
                            size={16}
                            strokeWidth={1.7}
                            aria-hidden="true"
                        />

                        <span>
                            {content.deliveryMessage}
                        </span>

                    </div>
                )}

            <div className="sue-cart-drawer-footer-actions">

                {checkoutEnabled ? (
                    <Link
                        to="/checkout"
                        className="
                            sue-cart-drawer-button
                            sue-cart-drawer-button--primary
                        "
                        onClick={onClose}
                    >
                        {content.checkoutLabel}

                        <ArrowRight
                            size={18}
                            aria-hidden="true"
                        />
                    </Link>
                ) : (
                    <button
                        type="button"
                        className="
                            sue-cart-drawer-button
                            sue-cart-drawer-button--primary
                        "
                        disabled
                    >
                        {isLoading
                            ? 'Updating shopping bag...'
                            : content.checkoutLabel}

                        {isLoading ? (
                            <LoaderCircle
                                size={18}
                                className="sue-cart-drawer-spinner"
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

                {isEnabled(content.showViewCart) && (
                    <Link
                        to="/cart"
                        className="
                            sue-cart-drawer-button
                            sue-cart-drawer-button--outline
                        "
                        onClick={onClose}
                    >
                        {content.viewCartLabel}
                    </Link>
                )}

                <button
                    type="button"
                    className="sue-cart-drawer-continue"
                    onClick={onClose}
                >
                    <ArrowLeft
                        size={15}
                        aria-hidden="true"
                    />

                    {content.continueShoppingLabel}
                </button>

            </div>

            {isEnabled(
                content.showSecurityMessage
            ) && (
                    <div className="sue-cart-drawer-security">

                        <ShieldCheck
                            size={16}
                            strokeWidth={1.7}
                            aria-hidden="true"
                        />

                        <span>
                            {content.securityMessage}
                        </span>

                    </div>
                )}

        </footer>
    )
}

/* =========================================================
   MAIN CART DRAWER
   ========================================================= */

export default function CartDrawer({
    isOpen,

    onClose,

    items: providedItems,

    totals: providedTotals,

    isLoading: providedLoading,

    error: providedError,

    canCheckout: providedCanCheckout,

    onUpdateQuantity,

    onRemove,

    onClearError,

    content,

    className = '',
}) {
    const cart = useOptionalCart()

    const location = useLocation()

    const headingId = useId()

    const drawerRef = useRef(null)

    const closeButtonRef = useRef(null)

    const closeHandlerRef = useRef(null)

    const previousLocationRef = useRef(
        location.key
    )

    /* =====================================================
       RESOLVED DATA
       ===================================================== */

    const resolvedContent = {
        ...DEFAULT_CONTENT,
        ...(content ?? {}),
    }

    const drawerOpen =
        isOpen ??
        cart?.isDrawerOpen ??
        false

    const closeDrawer =
        onClose ??
        cart?.closeCart

    const items =
        Array.isArray(providedItems)
            ? providedItems
            : Array.isArray(cart?.items)
                ? cart.items
                : EMPTY_ITEMS

    const totals = {
        ...EMPTY_TOTALS,
        ...(providedTotals ??
            cart?.totals ??
            {}),
    }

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

    const clearError =
        onClearError ??
        cart?.clearError

    const itemCount = items.reduce(
        (sum, item) =>
            sum +
            Math.max(
                0,
                Number(item.quantity) || 0
            ),
        0
    )

    const isEmpty =
        items.length === 0

    const hasUnavailableItems =
        items.some(
            (item) =>
                item.inStock === false ||
                item.isAvailable === false
        ) ||
        Boolean(
            cart?.hasUnavailableItems
        )

    const hasInvalidQuantities =
        items.some((item) => {
            if (
                item.hasInvalidQuantity === true
            ) {
                return true
            }

            const maximum = normalizeNumber(
                item.maximumQuantity ??
                item.stockQuantity
            )

            return (
                maximum !== null &&
                Number(item.quantity) > maximum
            )
        }) ||
        Boolean(
            cart?.hasInvalidQuantities
        )

    const canCheckout =
        !isEmpty &&
        !hasUnavailableItems &&
        !hasInvalidQuantities &&
        Boolean(
            providedCanCheckout ??
            cart?.canCheckout ??
            totals.canCheckout ??
            false
        )

    /* =====================================================
       CLOSE HANDLER REFERENCE
       ===================================================== */

    useEffect(() => {
        closeHandlerRef.current =
            closeDrawer
    }, [closeDrawer])

    /* =====================================================
       CLOSE ON ROUTE CHANGE
       ===================================================== */

    useEffect(() => {
        const locationChanged =
            previousLocationRef.current !==
            location.key

        previousLocationRef.current =
            location.key

        if (locationChanged && drawerOpen) {
            closeHandlerRef.current?.()
        }
    }, [
        location.key,
        drawerOpen,
    ])

    /* =====================================================
       MODAL ACCESSIBILITY

       - Escape closes the drawer
       - Tab remains inside the drawer
       - Background scrolling is disabled
       - Background content becomes inert
       - Focus is restored when the drawer closes
       ===================================================== */

    useEffect(() => {
        if (
            !drawerOpen ||
            typeof document === 'undefined'
        ) {
            return undefined
        }

        const previouslyFocused =
            document.activeElement

        const previousOverflow =
            document.body.style.overflow

        const previousPadding =
            document.body.style.paddingRight

        const scrollbarWidth =
            window.innerWidth -
            document.documentElement.clientWidth

        const existingPadding =
            Number.parseFloat(
                window.getComputedStyle(
                    document.body
                ).paddingRight
            ) || 0

        document.body.style.overflow =
            'hidden'

        if (scrollbarWidth > 0) {
            document.body.style.paddingRight =
                `${existingPadding + scrollbarWidth}px`
        }

        const appRoot =
            document.getElementById('root')

        const previousInert =
            appRoot?.inert ?? false

        if (appRoot) {
            appRoot.inert = true
        }

        const focusFrame =
            window.requestAnimationFrame(() => {
                closeButtonRef.current?.focus()
            })

        function handleKeyDown(event) {
            if (event.key === 'Escape') {
                event.preventDefault()

                closeHandlerRef.current?.()

                return
            }

            if (event.key !== 'Tab') {
                return
            }

            const focusable =
                getFocusableElements(
                    drawerRef.current
                )

            if (focusable.length === 0) {
                event.preventDefault()

                drawerRef.current?.focus()

                return
            }

            const first = focusable[0]

            const last =
                focusable[
                focusable.length - 1
                ]

            const active =
                document.activeElement

            const focusOutside =
                !drawerRef.current?.contains(
                    active
                )

            if (
                event.shiftKey &&
                (
                    active === first ||
                    focusOutside
                )
            ) {
                event.preventDefault()

                last.focus()
            } else if (
                !event.shiftKey &&
                (
                    active === last ||
                    focusOutside
                )
            ) {
                event.preventDefault()

                first.focus()
            }
        }

        function handleFocusIn(event) {
            if (
                drawerRef.current &&
                !drawerRef.current.contains(
                    event.target
                )
            ) {
                const focusable =
                    getFocusableElements(
                        drawerRef.current
                    )

                const target =
                    focusable[0] ??
                    drawerRef.current

                target.focus()
            }
        }

        document.addEventListener(
            'keydown',
            handleKeyDown
        )

        document.addEventListener(
            'focusin',
            handleFocusIn
        )

        return () => {
            window.cancelAnimationFrame(
                focusFrame
            )

            document.removeEventListener(
                'keydown',
                handleKeyDown
            )

            document.removeEventListener(
                'focusin',
                handleFocusIn
            )

            document.body.style.overflow =
                previousOverflow

            document.body.style.paddingRight =
                previousPadding

            if (appRoot) {
                appRoot.inert =
                    previousInert
            }

            if (
                previouslyFocused instanceof HTMLElement &&
                previouslyFocused.isConnected
            ) {
                previouslyFocused.focus()
            }
        }
    }, [drawerOpen])

    /* =====================================================
       CONDITIONAL RENDERING
       ===================================================== */

    if (
        !drawerOpen ||
        typeof document === 'undefined'
    ) {
        return null
    }

    function handleClose() {
        closeDrawer?.()
    }

    /* =====================================================
       DRAWER PORTAL
       ===================================================== */

    return createPortal(
        <div className="sue-cart-drawer-root">

            {/* Background overlay */}

            <div
                className="sue-cart-drawer-overlay"
                onClick={handleClose}
                aria-hidden="true"
            />

            {/* Drawer panel */}

            <aside
                ref={drawerRef}
                className={[
                    'sue-cart-drawer sue-v2-commerce sue-v2-cart-drawer',
                    className,
                ].filter(Boolean).join(' ')}
                role="dialog"
                aria-modal="true"
                aria-labelledby={headingId}
                tabIndex={-1}
            >

                {/* Header */}

                <header className="sue-cart-drawer-header">

                    <div className="sue-cart-drawer-heading-group">

                        <ShoppingBag
                            size={23}
                            strokeWidth={1.6}
                            aria-hidden="true"
                        />

                        <h2 id={headingId}>
                            {resolvedContent.heading}
                        </h2>

                        <span
                            className="sue-cart-drawer-count"
                            aria-label={`${itemCount} items`}
                            aria-live="polite"
                        >
                            {itemCount}
                        </span>

                    </div>

                    <button
                        ref={closeButtonRef}
                        type="button"
                        className="sue-cart-drawer-close"
                        onClick={handleClose}
                        aria-label="Close shopping bag"
                    >
                        <X
                            size={23}
                            strokeWidth={1.7}
                            aria-hidden="true"
                        />
                    </button>

                </header>

                <div className="sue-v2-drawer-caption">
                    <span>YOUR READING COLLECTION</span>
                </div>

                {/* Scrollable body */}

                <div
                    className="sue-cart-drawer-body"
                    aria-busy={isLoading}
                >

                    <CartError
                        error={error}
                        onDismiss={clearError}
                    />

                    {isLoading && isEmpty ? (
                        <CartLoadingState />
                    ) : isEmpty ? (
                        <EmptyCart
                            content={resolvedContent}
                            onClose={handleClose}
                        />
                    ) : (
                        <>
                            <CartAvailabilityWarning
                                hasUnavailableItems={
                                    hasUnavailableItems
                                }
                                hasInvalidQuantities={
                                    hasInvalidQuantities
                                }
                            />

                            <ul
                                className="sue-cart-drawer-items"
                                aria-label="Books in your shopping bag"
                            >
                                {items.map((item) => (
                                    <li
                                        key={
                                            item.cartItemId ??
                                            item.id ??
                                            item.bookId
                                        }
                                        className="sue-cart-drawer-list-item"
                                    >
                                        <CartItem
                                            item={item}
                                            variant="compact"
                                            showAuthor
                                            showFormat
                                            showStock
                                            showSavings={
                                                isEnabled(
                                                    resolvedContent.showSavings
                                                )
                                            }
                                            disabled={isLoading}
                                            onUpdateQuantity={
                                                updateQuantity
                                            }
                                            onRemove={
                                                removeItem
                                            }
                                        />
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}

                </div>

                {/* Fixed summary and checkout actions */}

                {!isEmpty && (
                    <CartSummary
                        totals={totals}
                        content={resolvedContent}
                        itemCount={itemCount}
                        canCheckout={canCheckout}
                        isLoading={isLoading}
                        onClose={handleClose}
                    />
                )}

            </aside>

        </div>,
        document.body
    )
}
