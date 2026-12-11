
import {
    useId,
    useState,
} from 'react'

import { Link } from 'react-router-dom'

import {
    BookOpen,
    Minus,
    Plus,
    Trash2,
    LoaderCircle,
    CircleAlert,
} from 'lucide-react'

import {
    useOptionalCart,
} from '../../hooks/useCart.js'

import './CartItem.css'
import '../checkout/EditorialCommerce.css'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const DEFAULT_CURRENCY = 'KES'

const MAX_ITEM_QUANTITY = 99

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

function normalizeBoolean(value) {
    return (
        value === true ||
        value === 1 ||
        value === '1' ||
        value === 'true'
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

/* =========================================================
   CURRENCY FORMATTING
   ========================================================= */

function formatCurrency(
    amount,
    currency = DEFAULT_CURRENCY
) {
    const value =
        normalizeNumber(amount)

    if (value === null) {
        return 'Unavailable'
    }

    const fractionDigits =
        Number.isInteger(value) ? 0 : 2

    if (currency === 'KES') {
        return `KSh ${new Intl.NumberFormat(
            'en-KE',
            {
                minimumFractionDigits:
                    fractionDigits,

                maximumFractionDigits: 2,
            }
        ).format(value)}`
    }

    return new Intl.NumberFormat(
        'en-KE',
        {
            style: 'currency',

            currency,

            minimumFractionDigits:
                fractionDigits,

            maximumFractionDigits: 2,
        }
    ).format(value)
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

function normalizeCartItem(item) {
    if (
        !item ||
        typeof item !== 'object' ||
        Array.isArray(item)
    ) {
        return null
    }

    const book =
        item.book ??
        item.product ??
        {}

    const rawId =
        item.cartItemId ??
        item.cart_item_id ??
        item.id ??
        item.bookId ??
        item.book_id

    const id =
        rawId === null ||
            rawId === undefined
            ? ''
            : String(rawId).trim()

    const title = normalizeText(
        item.title ??
        item.name ??
        book.title ??
        book.name
    )

    if (!id || !title) {
        return null
    }

    const bookId =
        item.bookId ??
        item.book_id ??
        book.id ??
        item.id

    const slug = normalizeText(
        item.slug ??
        book.slug
    )

    const rawQuantity =
        Number(item.quantity)

    const quantity =
        Number.isInteger(rawQuantity) &&
            rawQuantity > 0
            ? rawQuantity
            : 1

    const price = normalizeNumber(
        item.unitPrice ??
        item.unit_price ??
        item.price ??
        book.price
    )

    const originalPrice =
        normalizeNumber(
            item.originalPrice ??
            item.original_price ??
            book.originalPrice ??
            book.original_price
        )

    const stockQuantity =
        normalizeNumber(
            item.stockQuantity ??
            item.stock_quantity ??
            item.availableQuantity ??
            item.available_quantity ??
            book.stockQuantity ??
            book.stock_quantity
        )

    const serverMaximum =
        normalizeNumber(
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

    const explicitAvailability =
        item.isAvailable ??
        item.is_available ??
        item.inStock ??
        item.in_stock ??
        book.inStock ??
        book.in_stock

    const isAvailable =
        !unavailableStatuses.includes(status) &&
        maximumQuantity > 0 &&
        (
            explicitAvailability == null
                ? stockQuantity !== null &&
                stockQuantity > 0
                : normalizeBoolean(
                    explicitAvailability
                )
        )

    const hasInvalidQuantity =
        quantity > maximumQuantity ||
        normalizeBoolean(
            item.hasInvalidQuantity
        )

    const image = normalizeImage(
        item.coverImage ??
        item.cover_image ??
        item.image ??
        item.imageUrl ??
        book.coverImage ??
        book.cover_image ??
        book.image ??
        book.images?.[0]
    )

    const calculatedLineTotal =
        price === null
            ? null
            : roundMoney(
                price * quantity
            )

    const lineTotal = normalizeNumber(
        item.lineTotal ??
        item.line_total ??
        item.lineSubtotal ??
        item.line_subtotal,
        calculatedLineTotal
    )

    const lineSavings = normalizeNumber(
        item.lineSavings ??
        item.line_savings,
        price !== null &&
            originalPrice !== null
            ? roundMoney(
                Math.max(
                    0,
                    (originalPrice - price) *
                    quantity
                )
            )
            : 0
    )

    return {
        id,

        bookId,

        slug,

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

        price,

        originalPrice:
            originalPrice !== null &&
                price !== null &&
                originalPrice > price
                ? originalPrice
                : null,

        currency: normalizeCurrency(
            item.currency ??
            book.currency
        ),

        quantity,

        stockQuantity,

        maximumQuantity,

        isAvailable,

        hasInvalidQuantity,

        lineTotal,

        lineSavings,

        status,
    }
}

/* =========================================================
   BOOK COVER
   ========================================================= */

function CartBookCover({
    image,
    title,
}) {
    const [hasError, setHasError] =
        useState(false)

    if (!image || hasError) {
        return (
            <div
                className="sue-cart-item-cover-fallback"
                aria-hidden="true"
            >
                <BookOpen
                    size={28}
                    strokeWidth={1.4}
                />

                <span>
                    SUE.
                </span>
            </div>
        )
    }

    return (
        <img
            className="sue-cart-item-cover-image"
            src={image}
            alt={`Cover of ${title}`}
            loading="lazy"
            decoding="async"
            width={160}
            height={240}
            onError={() => setHasError(true)}
        />
    )
}

/* =========================================================
   BOOK LINK
   ========================================================= */

function CartBookLink({
    book,
    className,
    children,
}) {
    if (!book.slug) {
        return (
            <div className={className}>
                {children}
            </div>
        )
    }

    return (
        <Link
            className={className}
            to={`/books/${encodeURIComponent(
                book.slug
            )}`}
        >
            {children}
        </Link>
    )
}

/* =========================================================
   QUANTITY CONTROLS
   ========================================================= */

function QuantityControl({
    quantity,
    maximumQuantity,
    isAvailable,
    disabled,
    isUpdating,
    onDecrease,
    onIncrease,
    title,
}) {
    const canDecrease =
        !disabled &&
        !isUpdating &&
        quantity > 1

    const canIncrease =
        !disabled &&
        !isUpdating &&
        isAvailable &&
        quantity < maximumQuantity

    return (
        <div
            className="sue-cart-item-quantity"
            role="group"
            aria-label={`Quantity for ${title}`}
            aria-busy={isUpdating}
        >
            <button
                type="button"
                className="sue-cart-item-quantity-button"
                disabled={!canDecrease}
                onClick={onDecrease}
                aria-label={`Decrease quantity of ${title}`}
            >
                <Minus
                    size={15}
                    strokeWidth={1.8}
                    aria-hidden="true"
                />
            </button>

            <span
                className="sue-cart-item-quantity-value"
                aria-live="polite"
                aria-atomic="true"
            >
                {isUpdating ? (
                    <LoaderCircle
                        size={15}
                        className="sue-cart-item-spinner"
                        aria-label="Updating quantity"
                    />
                ) : (
                    quantity
                )}
            </span>

            <button
                type="button"
                className="sue-cart-item-quantity-button"
                disabled={!canIncrease}
                onClick={onIncrease}
                aria-label={`Increase quantity of ${title}`}
            >
                <Plus
                    size={15}
                    strokeWidth={1.8}
                    aria-hidden="true"
                />
            </button>
        </div>
    )
}

/* =========================================================
   STOCK STATUS
   ========================================================= */

function StockStatus({
    book,
    showStock = true,
    lowStockThreshold = 5,
}) {
    if (!book.isAvailable) {
        return (
            <div
                className="
                    sue-cart-item-stock
                    sue-cart-item-stock--error
                "
                role="status"
            >
                <CircleAlert
                    size={14}
                    aria-hidden="true"
                />

                <span>
                    Currently unavailable
                </span>
            </div>
        )
    }

    if (book.hasInvalidQuantity) {
        return (
            <div
                className="
                    sue-cart-item-stock
                    sue-cart-item-stock--error
                "
                role="status"
            >
                <CircleAlert
                    size={14}
                    aria-hidden="true"
                />

                <span>
                    Only {book.maximumQuantity}{' '}
                    {book.maximumQuantity === 1
                        ? 'copy'
                        : 'copies'} available.
                    Please reduce the quantity.
                </span>
            </div>
        )
    }

    if (
        showStock &&
        book.stockQuantity !== null &&
        book.stockQuantity > 0 &&
        book.stockQuantity <= lowStockThreshold
    ) {
        return (
            <div
                className="
                    sue-cart-item-stock
                    sue-cart-item-stock--warning
                "
            >
                <CircleAlert
                    size={14}
                    aria-hidden="true"
                />

                <span>
                    Only {book.stockQuantity}{' '}
                    {book.stockQuantity === 1
                        ? 'copy'
                        : 'copies'} left
                </span>
            </div>
        )
    }

    return null
}

/* =========================================================
   CART ITEM COMPONENT
   ========================================================= */

export default function CartItem({
    item,

    variant = 'default',

    showAuthor = true,

    showFormat = true,

    showCategory = false,

    showLanguage = false,

    showSku = false,

    showStock = true,

    showSavings = true,

    showUnitPrice = true,

    showRemove = true,

    showQuantity = true,

    lowStockThreshold = 5,

    disabled = false,

    onUpdateQuantity,

    onRemove,

    className = '',
}) {
    const cart = useOptionalCart()

    const errorId = useId()

    const [pendingAction, setPendingAction] =
        useState(null)

    const [error, setError] =
        useState('')

    const book = normalizeCartItem(item)

    const updateQuantity =
        onUpdateQuantity ??
        cart?.updateQuantity

    const removeItem =
        onRemove ??
        cart?.removeFromCart

    if (!book) {
        return null
    }

    const resolvedVariant =
        variant === 'compact' ||
            variant === 'drawer'
            ? 'compact'
            : variant === 'readonly'
                ? 'readonly'
                : 'default'

    const isReadOnly =
        resolvedVariant === 'readonly'

    const isUpdating =
        pendingAction === 'quantity'

    const isRemoving =
        pendingAction === 'remove'

    const isBusy =
        pendingAction !== null

    const controlsDisabled =
        disabled ||
        isBusy ||
        Boolean(cart?.isLoading)

    const metadata = [
        showFormat
            ? book.format
            : null,

        showCategory
            ? book.category
            : null,

        showLanguage
            ? book.language
            : null,
    ].filter(Boolean)

    /* =====================================================
       QUANTITY UPDATE
       ===================================================== */

    async function handleQuantityChange(
        nextQuantity
    ) {
        if (
            controlsDisabled ||
            isReadOnly ||
            typeof updateQuantity !== 'function'
        ) {
            return
        }

        if (
            !Number.isInteger(nextQuantity) ||
            nextQuantity < 1 ||
            nextQuantity === book.quantity
        ) {
            return
        }

        if (
            nextQuantity > book.quantity &&
            (
                !book.isAvailable ||
                nextQuantity >
                book.maximumQuantity
            )
        ) {
            return
        }

        setError('')

        setPendingAction('quantity')

        try {
            await updateQuantity(
                book.id,
                nextQuantity
            )
        } catch (requestError) {
            setError(
                requestError?.message ||
                'Unable to update the quantity. Please try again.'
            )
        } finally {
            setPendingAction(null)
        }
    }

    /* =====================================================
       REMOVE ITEM
       ===================================================== */

    async function handleRemove() {
        if (
            controlsDisabled ||
            isReadOnly ||
            typeof removeItem !== 'function'
        ) {
            return
        }

        setError('')

        setPendingAction('remove')

        try {
            await removeItem(book.id)
        } catch (requestError) {
            setError(
                requestError?.message ||
                'Unable to remove this book. Please try again.'
            )
        } finally {
            setPendingAction(null)
        }
    }

    /* =====================================================
       COMPONENT CLASSES
       ===================================================== */

    const classes = [
        'sue-cart-item sue-v2-cart-item',

        `sue-cart-item--${resolvedVariant}`,

        !book.isAvailable
            ? 'sue-cart-item--unavailable'
            : '',

        book.hasInvalidQuantity
            ? 'sue-cart-item--invalid'
            : '',

        isRemoving
            ? 'sue-cart-item--removing'
            : '',

        className,
    ].filter(Boolean).join(' ')

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <article
            className={classes}
            aria-label={book.title}
            aria-busy={isBusy}
            aria-describedby={
                error ? errorId : undefined
            }
        >
            {/* Book cover */}

            <CartBookLink
                book={book}
                className="sue-cart-item-cover"
            >
                <CartBookCover
                    key={book.image}
                    image={book.image}
                    title={book.title}
                />
            </CartBookLink>

            {/* Book information */}

            <div className="sue-cart-item-details">

                <CartBookLink
                    book={book}
                    className="sue-cart-item-title-link"
                >
                    <h3 className="sue-cart-item-title">
                        {book.title}
                    </h3>
                </CartBookLink>

                {showAuthor && book.author && (
                    <p className="sue-cart-item-author">
                        {book.author}
                    </p>
                )}

                {metadata.length > 0 && (
                    <div className="sue-cart-item-metadata">
                        {metadata.map(
                            (value, index) => (
                                <span
                                    key={`${value}-${index}`}
                                    className="sue-cart-item-metadata-value"
                                >
                                    {value}
                                </span>
                            )
                        )}
                    </div>
                )}

                {showSku && book.sku && (
                    <p className="sue-cart-item-sku">
                        SKU: {book.sku}
                    </p>
                )}

                {/* Unit price */}

                {showUnitPrice && (
                    <div className="sue-cart-item-unit-pricing">

                        <span className="sue-cart-item-unit-price">
                            {formatCurrency(
                                book.price,
                                book.currency
                            )}
                        </span>

                        {book.originalPrice !== null && (
                            <del className="sue-cart-item-original-price">
                                {formatCurrency(
                                    book.originalPrice,
                                    book.currency
                                )}
                            </del>
                        )}

                        {book.quantity > 1 && (
                            <span className="sue-cart-item-price-label">
                                per copy
                            </span>
                        )}

                    </div>
                )}

                {/* Stock availability */}

                <StockStatus
                    book={book}
                    showStock={showStock}
                    lowStockThreshold={
                        lowStockThreshold
                    }
                />

            </div>

            {/* Item actions */}

            <div className="sue-cart-item-actions">

                {showQuantity && (
                    <span className="sue-v2-cart-qty-label">Quantity</span>
                )}

                {showQuantity && !isReadOnly && (
                    <QuantityControl
                        quantity={book.quantity}
                        maximumQuantity={
                            book.maximumQuantity
                        }
                        isAvailable={
                            book.isAvailable
                        }
                        disabled={
                            controlsDisabled ||
                            typeof updateQuantity !==
                            'function'
                        }
                        isUpdating={isUpdating}
                        title={book.title}
                        onDecrease={() =>
                            handleQuantityChange(
                                book.quantity - 1
                            )
                        }
                        onIncrease={() =>
                            handleQuantityChange(
                                book.quantity + 1
                            )
                        }
                    />
                )}

                {showQuantity && isReadOnly && (
                    <span className="sue-cart-item-readonly-quantity">
                        Qty: {book.quantity}
                    </span>
                )}

                {showRemove && !isReadOnly && (
                    <button
                        type="button"
                        className="sue-cart-item-remove"
                        onClick={handleRemove}
                        disabled={
                            controlsDisabled ||
                            typeof removeItem !==
                            'function'
                        }
                        aria-label={`Remove ${book.title} from shopping bag`}
                    >
                        {isRemoving ? (
                            <LoaderCircle
                                size={15}
                                className="sue-cart-item-spinner"
                                aria-hidden="true"
                            />
                        ) : (
                            <Trash2
                                size={15}
                                strokeWidth={1.7}
                                aria-hidden="true"
                            />
                        )}

                        <span>
                            {isRemoving
                                ? 'Removing...'
                                : 'Remove'}
                        </span>
                    </button>
                )}

            </div>

            {/* Line totals */}

            <div className="sue-cart-item-totals">

                <span className="sue-cart-item-total-label">
                    Item total
                </span>

                <strong className="sue-cart-item-line-total">
                    {formatCurrency(
                        book.lineTotal,
                        book.currency
                    )}
                </strong>

                {showSavings &&
                    book.lineSavings > 0 && (
                        <span className="sue-cart-item-savings">
                            Save{' '}
                            {formatCurrency(
                                book.lineSavings,
                                book.currency
                            )}
                        </span>
                    )}

            </div>

            {/* Error feedback */}

            {error && (
                <div
                    id={errorId}
                    className="sue-cart-item-error"
                    role="alert"
                >
                    <CircleAlert
                        size={15}
                        aria-hidden="true"
                    />

                    <span>
                        {error}
                    </span>
                </div>
            )}

        </article>
    )
}
