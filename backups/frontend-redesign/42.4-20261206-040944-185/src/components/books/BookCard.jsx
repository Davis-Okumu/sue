
/* =========================================================
   SUE — Books, Wellness & Growth
   Reusable Book Card
   File: src/components/books/BookCard.jsx
   ========================================================= */

import { useState } from 'react'
import { Link } from 'react-router-dom'

import {
    BookOpen,
    Heart,
    ShoppingBag,
    Check,
    LoaderCircle,
} from 'lucide-react'

import './BookCard.css'
import './EditorialBooks.css'

/* =========================================================
   CURRENCY FORMATTING
   ========================================================= */

function formatBookPrice(value) {
    const amount = Number(value)

    if (!Number.isFinite(amount) || amount < 0) {
        return 'Price unavailable'
    }

    return `KSh ${new Intl.NumberFormat('en-KE', {
        maximumFractionDigits: 2,
    }).format(amount)}`
}

/* =========================================================
   BOOK IMAGE COMPONENT
   ========================================================= */

function BookCover({ image, title, author }) {
    const [imageFailed, setImageFailed] = useState(false)

    if (!image || imageFailed) {
        return (
            <div className="sue-book-cover-fallback">
                <BookOpen aria-hidden="true" />

                <span className="sue-book-fallback-title">
                    {title}
                </span>

                {author && (
                    <span className="sue-book-fallback-author">
                        {author}
                    </span>
                )}
            </div>
        )
    }

    return (
        <img
            src={image}
            alt={`Cover of ${title}`}
            className="sue-book-cover-image"
            loading="lazy"
            decoding="async"
            width={400}
            height={600}
            onError={() => setImageFailed(true)}
        />
    )
}

/* =========================================================
   BOOK CARD COMPONENT
   ========================================================= */

function BookCard({
    book,
    onAddToCart,
    onToggleWishlist,
    isWishlisted = false,
    showWishlist = true,
    showCategory = false,
    showPrice = true,
    className = '',
}) {
    const [isAdding, setIsAdding] = useState(false)
    const [isUpdatingWishlist, setIsUpdatingWishlist] =
        useState(false)

    const [addedToCart, setAddedToCart] = useState(false)
    const [actionError, setActionError] = useState('')

    if (!book) {
        return null
    }

    /* =====================================================
       NORMALIZE BOOK DATA
       ===================================================== */

    const id = book.id

    const title = book.title || book.name || 'Untitled Book'

    const author =
        typeof book.author === 'string'
            ? book.author
            : book.author?.name || ''

    const slug = book.slug || id

    const category =
        typeof book.category === 'string'
            ? book.category
            : book.category?.name || ''

    const image =
        book.coverImage ||
        book.cover_image ||
        book.image ||
        book.imageUrl ||
        book.images?.[0]?.url ||
        ''

    const price = Number(book.price ?? NaN)

    const originalPrice = Number(
        book.originalPrice ??
        book.original_price ??
        book.compareAtPrice ??
        0
    )

    const stockQuantity =
        book.stockQuantity ??
        book.stock_quantity ??
        book.stock

    const hasValidPrice =
        Number.isFinite(price) && price >= 0

    const hasDiscount =
        hasValidPrice &&
        Number.isFinite(originalPrice) &&
        originalPrice > price

    const discountPercentage = hasDiscount
        ? Math.round(
            ((originalPrice - price) / originalPrice) * 100
        )
        : 0

    const isAvailable =
        book.inStock !== false &&
        book.in_stock !== false &&
        book.isAvailable !== false &&
        book.status !== 'out_of_stock' &&
        book.status !== 'archived' &&
        book.status !== 'draft' &&
        (
            stockQuantity == null ||
            Number(stockQuantity) > 0
        )

    const isNew =
        book.isNew === true ||
        book.is_new === true

    const isBestseller =
        book.isBestseller === true ||
        book.is_bestseller === true

    const bookPath = slug != null
        ? `/books/${encodeURIComponent(String(slug))}`
        : '/books'

    const canAddToCart =
        isAvailable &&
        hasValidPrice &&
        typeof onAddToCart === 'function'

    const canToggleWishlist =
        typeof onToggleWishlist === 'function'

    /* =====================================================
       ADD TO CART
       ===================================================== */

    async function handleAddToCart() {
        if (!canAddToCart || isAdding) {
            return
        }

        setIsAdding(true)
        setAddedToCart(false)
        setActionError('')

        try {
            await onAddToCart(book, 1)

            setAddedToCart(true)
        } catch {
            setActionError(
                'Unable to add this book to your cart. Please try again.'
            )
        } finally {
            setIsAdding(false)
        }
    }

    /* =====================================================
       WISHLIST
       ===================================================== */

    async function handleToggleWishlist() {
        if (!canToggleWishlist || isUpdatingWishlist) {
            return
        }

        setIsUpdatingWishlist(true)
        setActionError('')

        try {
            await onToggleWishlist(book)
        } catch {
            setActionError(
                'Unable to update your wishlist. Please try again.'
            )
        } finally {
            setIsUpdatingWishlist(false)
        }
    }

    /* =====================================================
       BADGE CONFIGURATION
       ===================================================== */

    let badge = null

    if (!isAvailable) {
        badge = {
            label: 'Sold Out',
            type: 'sold-out',
        }
    } else if (hasDiscount) {
        badge = {
            label: `-${discountPercentage}%`,
            type: 'discount',
        }
    } else if (isNew) {
        badge = {
            label: 'New',
            type: 'new',
        }
    } else if (isBestseller) {
        badge = {
            label: 'Bestseller',
            type: 'bestseller',
        }
    }

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <article
            className={[
                'sue-book-card',
                'sue-v2-book-card',
                !isAvailable
                    ? 'sue-book-card--unavailable'
                    : '',
                className,
            ].filter(Boolean).join(' ')}
        >
            {/* Book cover */}

            <div className="sue-book-media">

                <Link
                    to={bookPath}
                    className="sue-book-image-link"
                    aria-label={`View ${title}`}
                >
                    <BookCover
                        key={image}
                        image={image}
                        title={title}
                        author={author}
                    />
                    <span className="sue-v2-book-preview" aria-hidden="true">View book <span>↗</span></span>
                </Link>

                {/* Product badge */}

                {badge && (
                    <span
                        className={[
                            'sue-book-badge',
                            `sue-book-badge--${badge.type}`,
                        ].join(' ')}
                    >
                        {badge.label}
                    </span>
                )}

                {/* Wishlist button */}

                {showWishlist && canToggleWishlist && (
                    <button
                        type="button"
                        className={[
                            'sue-book-wishlist',
                            isWishlisted
                                ? 'sue-book-wishlist--active'
                                : '',
                        ].filter(Boolean).join(' ')}
                        aria-label={
                            isWishlisted
                                ? `Remove ${title} from wishlist`
                                : `Add ${title} to wishlist`
                        }
                        aria-pressed={isWishlisted}
                        disabled={isUpdatingWishlist}
                        onClick={handleToggleWishlist}
                    >
                        {isUpdatingWishlist ? (
                            <LoaderCircle
                                className="sue-book-spinner"
                                aria-hidden="true"
                            />
                        ) : (
                            <Heart aria-hidden="true" />
                        )}
                    </button>
                )}
            </div>

            {/* Book information */}

            <div className="sue-book-information">

                {showCategory && category && (
                    <span className="sue-book-category">
                        {category}
                    </span>
                )}

                <h3 className="sue-book-title">
                    <Link to={bookPath}>
                        {title}
                    </Link>
                </h3>

                {author && (
                    <p className="sue-book-author">
                        {author}
                    </p>
                )}

                <div className="sue-v2-book-commerce">
                {/* Pricing */}

                {showPrice && <div className="sue-book-pricing">

                    <span
                        className={[
                            'sue-book-price',
                            hasDiscount
                                ? 'sue-book-price--discounted'
                                : '',
                        ].filter(Boolean).join(' ')}
                    >
                        {formatBookPrice(price)}
                    </span>

                    {hasDiscount && (
                        <del className="sue-book-original-price">
                            {formatBookPrice(originalPrice)}
                        </del>
                    )}
                </div>}

                {/* Add to Cart */}

                <div className="sue-book-actions">

                    {!isAvailable ? (
                        <button
                            type="button"
                            className="sue-book-cart-button"
                            disabled
                        >
                            Sold Out
                        </button>
                    ) : canAddToCart ? (
                        <button
                            type="button"
                            className={[
                                'sue-book-cart-button',
                                addedToCart
                                    ? 'sue-book-cart-button--added'
                                    : '',
                            ].filter(Boolean).join(' ')}
                            disabled={isAdding}
                            onClick={handleAddToCart}
                            aria-label={`Add ${title} to cart`}
                        >
                            {isAdding ? (
                                <>
                                    <LoaderCircle
                                        className="sue-book-spinner"
                                        aria-hidden="true"
                                    />
                                    <span>Adding...</span>
                                </>
                            ) : addedToCart ? (
                                <>
                                    <Check aria-hidden="true" />
                                    <span>Added to Cart</span>
                                </>
                            ) : (
                                <>
                                    <ShoppingBag aria-hidden="true" />
                                    <span>Add to Cart</span>
                                </>
                            )}
                        </button>
                    ) : (
                        <Link
                            to={bookPath}
                            className="sue-book-cart-button"
                        >
                            View Book
                        </Link>
                    )}
                </div>

                </div>

                {/* Action feedback */}

                <span
                    className="sr-only"
                    role="status"
                    aria-live="polite"
                >
                    {addedToCart
                        ? `${title} added to your cart.`
                        : ''}
                </span>

                {actionError && (
                    <p
                        className="sue-book-action-error"
                        role="alert"
                    >
                        {actionError}
                    </p>
                )}
            </div>
        </article>
    )
}

export default BookCard
