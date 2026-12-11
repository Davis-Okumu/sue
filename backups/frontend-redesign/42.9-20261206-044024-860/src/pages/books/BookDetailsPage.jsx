import CinematicBookMotion from '../../components/books/CinematicBookMotion.jsx'


import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react'

import {
    Link,
    useParams,
} from 'react-router-dom'

import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    Check,
    ChevronRight,
    CircleAlert,
    Heart,
    LoaderCircle,
    Minus,
    Plus,
    RefreshCw,
    ShoppingBag,
    Truck,
} from 'lucide-react'

import BookGrid from '../../components/books/BookGrid.jsx'

import { useCart } from '../../hooks/useCart.js'

import {
    getBookBySlug,
    getRelatedBooks,
} from '../../services/books.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './BookDetailsPage.css'
import '../../components/books/EditorialBooks.css'

/* =========================================================
   DEFAULT CONFIGURATION
   ========================================================= */

const EMPTY_WISHLIST = Object.freeze([])

const MAX_QUANTITY = 99

const DEFAULT_CONTENT = {
    showBreadcrumbs: true,
    showCategory: true,
    showAuthor: true,
    showPrice: true,
    showStock: true,
    showQuantity: true,
    showWishlist: true,
    showSpecifications: true,
    showDescription: true,
    showRelatedBooks: true,
    showDeliveryInformation: true,
    showSavings: true,
    relatedBooksLimit: 4,
    relatedBooksHeading: 'You May Also Like',
    relatedBooksDescription:
        'Discover more books to inspire your journey.',
    addToCartLabel: 'Add to Bag',
    deliveryMessage:
        'Delivery options and charges will be confirmed at checkout.',
}

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeText(value) {
    if (typeof value === 'string') {
        return value.trim()
    }

    if (typeof value === 'number') {
        return String(value)
    }

    return ''
}

function getDisplayName(value) {
    if (typeof value === 'string') {
        return value.trim()
    }

    return normalizeText(
        value?.name ??
        value?.title ??
        value?.fullName
    )
}

function normalizeNumber(value) {
    if (
        value === null ||
        value === undefined ||
        value === '' ||
        typeof value === 'boolean'
    ) {
        return null
    }

    const number = Number(value)

    return Number.isFinite(number) &&
        number >= 0
        ? number
        : null
}

function isEnabled(value) {
    return ![
        false,
        0,
        '0',
        'false',
    ].includes(value)
}

function normalizeImage(value) {
    const image = normalizeText(
        typeof value === 'string'
            ? value
            : value?.url ??
            value?.imageUrl ??
            value?.image_url
    )

    if (
        image.startsWith('/') &&
        !image.startsWith('//')
    ) {
        return image
    }

    try {
        const url = new URL(image)

        return url.protocol === 'https:'
            ? url.href
            : ''
    } catch {
        return ''
    }
}

function normalizeCurrency(value) {
    const currency =
        normalizeText(value).toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : 'KES'
}

function formatMoney(amount, currency = 'KES') {
    if (!Number.isFinite(amount)) {
        return 'Unavailable'
    }

    if (currency === 'KES') {
        return `KSh ${new Intl.NumberFormat(
            'en-KE',
            {
                minimumFractionDigits: 0,
                maximumFractionDigits: 2,
            }
        ).format(amount)}`
    }

    return new Intl.NumberFormat(
        'en-KE',
        {
            style: 'currency',
            currency,
        }
    ).format(amount)
}

/* =========================================================
   BOOK IMAGE NORMALIZATION
   ========================================================= */

function normalizeImages(book) {
    const images = []

    const seen = new Set()

    function addImage(value, alt) {
        const url = normalizeImage(value)

        if (!url || seen.has(url)) {
            return
        }

        seen.add(url)

        images.push({
            url,

            alt:
                normalizeText(alt) ||
                normalizeText(value?.alt) ||
                normalizeText(value?.altText) ||
                `${book.title ?? 'Book'} cover`,
        })
    }

    addImage(
        book.coverImage ??
        book.cover_image ??
        book.image ??
        book.imageUrl,
        book.imageAlt
    )

    if (Array.isArray(book.images)) {
        book.images.forEach((image) => {
            addImage(image)
        })
    }

    return images
}

/* =========================================================
   BOOK NORMALIZATION
   ========================================================= */

function normalizeBook(book) {
    if (
        !book ||
        typeof book !== 'object'
    ) {
        return null
    }

    const id = normalizeText(
        book.id ??
        book.publicId ??
        book.public_id ??
        book.slug
    )

    const title = normalizeText(
        book.title ?? book.name
    )

    if (!id || !title) {
        return null
    }

    const price = normalizeNumber(
        book.price ??
        book.unitPrice ??
        book.unit_price
    )

    const originalPrice = normalizeNumber(
        book.originalPrice ??
        book.original_price ??
        book.compareAtPrice
    )

    const rawStock = normalizeNumber(
        book.stockQuantity ??
        book.stock_quantity ??
        book.availableQuantity ??
        book.stock
    )

    const stockQuantity =
        rawStock === null
            ? null
            : Math.floor(rawStock)

    const status = normalizeText(
        book.status ?? 'active'
    ).toLowerCase()

    const availability =
        book.inStock ??
        book.in_stock ??
        book.isAvailable ??
        book.is_available

    const unavailableStatuses = [
        'draft',
        'archived',
        'inactive',
        'deleted',
        'unavailable',
        'sold_out',
        'out_of_stock',
    ]

    const inStock =
        !unavailableStatuses.includes(status) &&
        ![false, 0, '0', 'false'].includes(
            availability
        ) &&
        (
            stockQuantity !== null
                ? stockQuantity > 0
                : [true, 1, '1', 'true'].includes(
                    availability
                )
        )

    const maximumQuantity =
        stockQuantity === null
            ? MAX_QUANTITY
            : Math.min(
                MAX_QUANTITY,
                stockQuantity
            )

    return {
        id,

        slug: normalizeText(
            book.slug ?? id
        ),

        title,

        author: getDisplayName(book.author),

        category: getDisplayName(book.category),

        categorySlug: normalizeText(
            book.category?.slug ??
            book.categorySlug ??
            book.category_slug
        ),

        description: normalizeText(
            book.description ??
            book.fullDescription ??
            book.shortDescription
        ),

        price,

        originalPrice:
            originalPrice !== null &&
                price !== null &&
                originalPrice > price
                ? originalPrice
                : null,

        currency: normalizeCurrency(
            book.currency
        ),

        stockQuantity,

        maximumQuantity,

        inStock,

        status,

        images: normalizeImages(book),

        isbn: normalizeText(
            book.isbn ??
            book.isbn13 ??
            book.isbn10
        ),

        format: getDisplayName(book.format),

        language: getDisplayName(book.language),

        publisher: getDisplayName(book.publisher),

        pageCount: normalizeNumber(
            book.pageCount ??
            book.page_count ??
            book.pages
        ),

        edition: normalizeText(book.edition),

        sku: normalizeText(book.sku),

        isBestseller:
            book.isBestseller === true,

        isNew:
            book.isNew === true,

        raw: book,
    }
}

/* =========================================================
   BREADCRUMBS
   ========================================================= */

function BookBreadcrumbs({ book }) {
    return (
        <nav
            className="sue-book-details-breadcrumbs"
            aria-label="Breadcrumb"
        >
            <Link to="/">Home</Link>

            <ChevronRight
                size={14}
                aria-hidden="true"
            />

            <Link to="/books">Books</Link>

            {book?.category && (
                <>
                    <ChevronRight
                        size={14}
                        aria-hidden="true"
                    />

                    {book.categorySlug ? (
                        <Link
                            to={`/books?category=${encodeURIComponent(
                                book.categorySlug
                            )}`}
                        >
                            {book.category}
                        </Link>
                    ) : (
                        <span>{book.category}</span>
                    )}
                </>
            )}

            <ChevronRight
                size={14}
                aria-hidden="true"
            />

            <span aria-current="page">
                {book?.title || 'Book Details'}
            </span>
        </nav>
    )
}

/* =========================================================
   IMAGE COMPONENT
   ========================================================= */

function BookImage({
    image,
    title,
    className = '',
}) {
    const [failed, setFailed] =
        useState(false)

    if (!image?.url || failed) {
        return (
            <div
                className={[
                    'sue-book-details-image-fallback',
                    className,
                ].filter(Boolean).join(' ')}
                role="img"
                aria-label={`Cover unavailable for ${title}`}
            >
                <BookOpen
                    size={64}
                    strokeWidth={1.2}
                    aria-hidden="true"
                />

                <span>SUE.</span>
            </div>
        )
    }

    return (
        <img
            className={className}
            src={image.url}
            alt={image.alt || title}
            onError={() => setFailed(true)}
            draggable={false}
        />
    )
}

/* =========================================================
   BOOK GALLERY
   ========================================================= */

function BookGallery({ book }) {
    const [selectedIndex, setSelectedIndex] =
        useState(0)

    const selectedImage =
        book.images[selectedIndex] ??
        book.images[0]
    const [galleryOpen, setGalleryOpen] = useState(false)
    const dialogRef = useRef(null)

    useEffect(() => {
        const dialog = dialogRef.current
        if (!dialog) return
        if (galleryOpen && !dialog.open) dialog.showModal()
        if (!galleryOpen && dialog.open) dialog.close()
    }, [galleryOpen])

    const stepImage = (direction) => setSelectedIndex((index) =>
        (index + direction + book.images.length) % book.images.length)

    return (
        <div className="sue-book-details-gallery sue-v2-gallery">

            <div className="sue-book-details-main-image">

                <div className="sue-book-details-badges">

                    {book.isBestseller && (
                        <span>Best Seller</span>
                    )}

                    {book.isNew && (
                        <span>New Arrival</span>
                    )}

                </div>

                <BookImage
                    key={selectedImage?.url || 'fallback'}
                    image={selectedImage}
                    title={book.title}
                    className="sue-book-details-cover"
                />

                {selectedImage?.url && (
                    <button type="button" className="sue-v2-gallery-enlarge"
                        onClick={() => setGalleryOpen(true)}>View larger ↗</button>
                )}
            </div>

            {book.images.length > 1 && (
                <div className="sue-v2-gallery-toolbar">
                    <button type="button" aria-label="Previous book image" onClick={() => stepImage(-1)}><ArrowLeft size={18} /></button>
                    <span aria-live="polite">{selectedIndex + 1} / {book.images.length}</span>
                    <button type="button" aria-label="Next book image" onClick={() => stepImage(1)}><ArrowRight size={18} /></button>
                </div>
            )}

            <dialog ref={dialogRef} className="sue-v2-book-lightbox" aria-label={`Images of ${book.title}`}
                onCancel={(event) => { event.preventDefault(); setGalleryOpen(false) }}
                onClose={() => setGalleryOpen(false)}
                onClick={(event) => { if (event.target === event.currentTarget) setGalleryOpen(false) }}>
                <div className="sue-v2-lightbox-inner">
                    <button autoFocus type="button" className="sue-v2-lightbox-close"
                        onClick={() => setGalleryOpen(false)} aria-label="Close image viewer">×</button>
                    {galleryOpen && <BookImage key={selectedImage?.url} image={selectedImage} title={book.title} />}
                    {book.images.length > 1 && (
                        <div className="sue-v2-gallery-toolbar">
                            <button type="button" aria-label="Previous book image" onClick={() => stepImage(-1)}><ArrowLeft size={18} /></button>
                            <span aria-live="polite">{selectedIndex + 1} / {book.images.length}</span>
                            <button type="button" aria-label="Next book image" onClick={() => stepImage(1)}><ArrowRight size={18} /></button>
                        </div>
                    )}
                </div>
            </dialog>

            {book.images.length > 1 && (
                <div
                    className="sue-book-details-thumbnails"
                    aria-label="Book images"
                >
                    {book.images.map((image, index) => (
                        <button
                            key={image.url}
                            type="button"
                            className={[
                                'sue-book-details-thumbnail',

                                selectedIndex === index
                                    ? 'is-selected'
                                    : '',
                            ].filter(Boolean).join(' ')}
                            onClick={() =>
                                setSelectedIndex(index)
                            }
                            aria-label={`View book image ${index + 1}`}
                            aria-pressed={
                                selectedIndex === index
                            }
                        >
                            <BookImage
                                image={image}
                                title={book.title}
                            />
                        </button>
                    ))}
                </div>
            )}

        </div>
    )
}

/* =========================================================
   BOOK PRICE
   ========================================================= */

function BookPrice({
    book,
    showSavings,
}) {
    const savings =
        book.originalPrice !== null &&
            book.price !== null
            ? book.originalPrice - book.price
            : 0

    const discount =
        savings > 0
            ? Math.round(
                savings /
                book.originalPrice *
                100
            )
            : 0

    return (
        <div className="sue-book-details-price">

            <span className="sue-book-details-current-price">
                {formatMoney(
                    book.price,
                    book.currency
                )}
            </span>

            {book.originalPrice !== null && (
                <del className="sue-book-details-original-price">
                    {formatMoney(
                        book.originalPrice,
                        book.currency
                    )}
                </del>
            )}

            {showSavings && discount > 0 && (
                <span className="sue-book-details-discount">
                    Save {discount}%
                </span>
            )}

        </div>
    )
}

/* =========================================================
   STOCK STATUS
   ========================================================= */

function StockStatus({
    book,
    remainingQuantity,
    cartQuantity,
}) {
    if (!book.inStock) {
        return (
            <div className="
                sue-book-details-stock
                sue-book-details-stock--unavailable
            ">
                <CircleAlert
                    size={17}
                    aria-hidden="true"
                />

                Currently out of stock
            </div>
        )
    }

    if (
        remainingQuantity === 0 &&
        cartQuantity > 0
    ) {
        return (
            <div className="
                sue-book-details-stock
                sue-book-details-stock--low
            ">
                <CircleAlert
                    size={17}
                    aria-hidden="true"
                />

                Available quantity already in your bag
            </div>
        )
    }

    if (
        book.stockQuantity !== null &&
        remainingQuantity <= 5
    ) {
        return (
            <div className="
                sue-book-details-stock
                sue-book-details-stock--low
            ">
                <CircleAlert
                    size={17}
                    aria-hidden="true"
                />

                Only {remainingQuantity} available to add
            </div>
        )
    }

    return (
        <div className="sue-book-details-stock">
            <Check
                size={17}
                aria-hidden="true"
            />

            In Stock
        </div>
    )
}

/* =========================================================
   QUANTITY SELECTOR
   ========================================================= */

function QuantitySelector({
    quantity,
    maximum,
    disabled,
    onChange,
}) {
    return (
        <div className="sue-book-details-quantity-group">

            <span className="sue-book-details-field-label">
                Quantity
            </span>

            <div
                className="sue-book-details-quantity"
                role="group"
                aria-label="Book quantity"
            >
                <button
                    type="button"
                    disabled={
                        disabled ||
                        quantity <= 1
                    }
                    onClick={() =>
                        onChange(quantity - 1)
                    }
                    aria-label="Decrease quantity"
                >
                    <Minus
                        size={17}
                        aria-hidden="true"
                    />
                </button>

                <output aria-live="polite">
                    {quantity}
                </output>

                <button
                    type="button"
                    disabled={
                        disabled ||
                        quantity >= maximum
                    }
                    onClick={() =>
                        onChange(quantity + 1)
                    }
                    aria-label="Increase quantity"
                >
                    <Plus
                        size={17}
                        aria-hidden="true"
                    />
                </button>

            </div>

        </div>
    )
}

/* =========================================================
   BOOK PURCHASE PANEL
   ========================================================= */

function BookPurchasePanel({
    book,
    settings,
    cartQuantity,
    isWishlisted,
    onAddToCart,
    onToggleWishlist,
    onOpenCart,
}) {
    const [selectedQuantity, setSelectedQuantity] =
        useState(1)

    const [pendingAction, setPendingAction] =
        useState(null)

    const [error, setError] =
        useState(null)

    const [added, setAdded] =
        useState(false)

    const pendingRef = useRef(false)

    const remainingQuantity = Math.max(
        0,
        book.maximumQuantity - cartQuantity
    )

    const quantity = Math.max(
        1,
        Math.min(
            selectedQuantity,
            remainingQuantity
        )
    )

    const canAddToCart =
        book.inStock &&
        book.price !== null &&
        remainingQuantity > 0 &&
        typeof onAddToCart === 'function'

    const showWishlist =
        isEnabled(settings.showWishlist) &&
        typeof onToggleWishlist === 'function'

    const isAdding =
        pendingAction === 'cart'

    const isUpdatingWishlist =
        pendingAction === 'wishlist'

    function handleQuantityChange(value) {
        if (
            !Number.isInteger(value) ||
            value < 1 ||
            value > remainingQuantity
        ) {
            return
        }

        setSelectedQuantity(value)
        setAdded(false)
        setError(null)
    }

    async function handleAddToCart() {
        if (
            !canAddToCart ||
            pendingRef.current
        ) {
            return
        }

        pendingRef.current = true

        setPendingAction('cart')
        setError(null)
        setAdded(false)

        try {
            const result = await onAddToCart(
                book.raw,
                quantity
            )

            if (result?.success === false) {
                throw new Error(
                    result.message ||
                    'Unable to add this book.'
                )
            }

            setAdded(true)
            setSelectedQuantity(1)
        } catch (requestError) {
            setError(
                requestError?.message ||
                'Unable to add this book to your bag.'
            )
        } finally {
            pendingRef.current = false
            setPendingAction(null)
        }
    }

    async function handleWishlist() {
        if (
            !showWishlist ||
            pendingRef.current
        ) {
            return
        }

        pendingRef.current = true

        setPendingAction('wishlist')
        setError(null)

        try {
            await onToggleWishlist(book.raw)
        } catch (requestError) {
            setError(
                requestError?.message ||
                'Unable to update your wishlist.'
            )
        } finally {
            pendingRef.current = false
            setPendingAction(null)
        }
    }

    return (
        <div className="sue-book-details-purchase sue-v2-purchase-panel">

            {isEnabled(settings.showCategory) &&
                book.category && (
                    <span className="sue-book-details-category">
                        {book.category}
                    </span>
                )}

            <h1>{book.title}</h1>

            {isEnabled(settings.showAuthor) &&
                book.author && (
                    <p className="sue-book-details-author">
                        By {book.author}
                    </p>
                )}

            {book.format && (
                <span className="sue-book-details-format">
                    {book.format}
                </span>
            )}

            {isEnabled(settings.showPrice) && (
                <BookPrice
                    book={book}
                    showSavings={
                        isEnabled(settings.showSavings)
                    }
                />
            )}

            {isEnabled(settings.showStock) && (
                <StockStatus
                    book={book}
                    remainingQuantity={remainingQuantity}
                    cartQuantity={cartQuantity}
                />
            )}

            <div className="sue-book-details-purchase-controls">

                {isEnabled(settings.showQuantity) && (
                    <QuantitySelector
                        quantity={quantity}
                        maximum={remainingQuantity}
                        disabled={
                            !canAddToCart ||
                            Boolean(pendingAction)
                        }
                        onChange={handleQuantityChange}
                    />
                )}

                {cartQuantity > 0 && (
                    <div className="sue-book-details-cart-notice">

                        <ShoppingBag
                            size={17}
                            aria-hidden="true"
                        />

                        <span>
                            {cartQuantity} already in your bag
                        </span>

                        <button
                            type="button"
                            onClick={onOpenCart}
                        >
                            View Bag
                        </button>

                    </div>
                )}

                {isEnabled(settings.showPrice) &&
                    canAddToCart && (
                        <div className="sue-book-details-subtotal">
                            <span>Subtotal</span>

                            <strong>
                                {formatMoney(
                                    book.price * quantity,
                                    book.currency
                                )}
                            </strong>
                        </div>
                    )}

                <div className="sue-book-details-action-row">

                    <button
                        type="button"
                        className="sue-book-details-add-button"
                        disabled={
                            !canAddToCart ||
                            Boolean(pendingAction)
                        }
                        onClick={handleAddToCart}
                    >
                        {isAdding ? (
                            <LoaderCircle
                                size={20}
                                className="sue-book-details-spinning"
                                aria-hidden="true"
                            />
                        ) : (
                            <ShoppingBag
                                size={20}
                                aria-hidden="true"
                            />
                        )}

                        {isAdding
                            ? 'Adding to Bag...'
                            : !book.inStock
                                ? 'Out of Stock'
                                : remainingQuantity === 0
                                    ? 'Quantity Limit Reached'
                                    : book.price === null
                                        ? 'Price Unavailable'
                                        : settings.addToCartLabel}
                    </button>

                    {showWishlist && (
                        <button
                            type="button"
                            className={[
                                'sue-book-details-wishlist-button',

                                isWishlisted
                                    ? 'is-wishlisted'
                                    : '',
                            ].filter(Boolean).join(' ')}
                            disabled={
                                Boolean(pendingAction)
                            }
                            onClick={handleWishlist}
                            aria-label={
                                isWishlisted
                                    ? 'Remove from wishlist'
                                    : 'Add to wishlist'
                            }
                            aria-pressed={isWishlisted}
                        >
                            {isUpdatingWishlist ? (
                                <LoaderCircle
                                    size={21}
                                    className="sue-book-details-spinning"
                                    aria-hidden="true"
                                />
                            ) : (
                                <Heart
                                    size={21}
                                    fill={
                                        isWishlisted
                                            ? 'currentColor'
                                            : 'none'
                                    }
                                    aria-hidden="true"
                                />
                            )}
                        </button>
                    )}

                </div>

                {error && (
                    <div
                        className="sue-book-details-feedback is-error"
                        role="alert"
                    >
                        <CircleAlert
                            size={18}
                            aria-hidden="true"
                        />

                        {error}
                    </div>
                )}

                {added && !error && (
                    <div
                        className="sue-book-details-feedback is-success"
                        role="status"
                    >
                        <Check
                            size={18}
                            aria-hidden="true"
                        />

                        Book added to your shopping bag.
                    </div>
                )}

                {cartQuantity > 0 && (
                    <Link
                        to="/cart"
                        className="sue-book-details-view-cart"
                    >
                        View Shopping Bag

                        <ArrowRight
                            size={17}
                            aria-hidden="true"
                        />
                    </Link>
                )}

            </div>

            {isEnabled(
                settings.showDeliveryInformation
            ) && (
                    <div className="sue-book-details-delivery">

                        <Truck
                            size={24}
                            strokeWidth={1.5}
                            aria-hidden="true"
                        />

                        <div>
                            <strong>Delivery Information</strong>

                            <p>
                                {settings.deliveryMessage}
                            </p>

                            <Link to="/delivery-returns">
                                Delivery & Returns
                            </Link>
                        </div>

                    </div>
                )}

        </div>
    )
}

/* =========================================================
   BOOK SPECIFICATIONS
   ========================================================= */

function BookSpecifications({ book }) {
    const specifications = [
        ['Author', book.author],
        ['Category', book.category],
        ['Format', book.format],
        ['Language', book.language],
        ['Publisher', book.publisher],
        ['ISBN', book.isbn],
        ['Pages', book.pageCount],
        ['Edition', book.edition],
        ['SKU', book.sku],
    ].filter(([, value]) => (
        value !== null &&
        value !== undefined &&
        value !== ''
    ))

    if (!specifications.length) {
        return null
    }

    return (
        <section className="sue-book-details-specifications sue-v2-book-specs">

            <h2>Book Details</h2>

            <dl className="sue-book-details-specification-list">

                {specifications.map(([label, value]) => (
                    <div
                        key={label}
                        className="sue-book-details-specification"
                    >
                        <dt>{label}</dt>

                        <dd>{value}</dd>
                    </div>
                ))}

            </dl>

        </section>
    )
}

/* =========================================================
   RELATED BOOKS
   ========================================================= */

function RelatedBooks({
    books,
    settings,
    isLoading,
    error,
    onRetry,
    onAddToCart,
    onToggleWishlist,
    wishlistIds,
}) {
    if (
        !isLoading &&
        !error &&
        !books.length
    ) {
        return null
    }

    return (
        <section className="sue-book-details-related">

            <div className="sue-book-details-container">

                <div className="sue-book-details-related-heading">

                    <div>
                        <span className="sue-book-details-eyebrow">
                            Discover More
                        </span>

                        <h2>
                            {settings.relatedBooksHeading}
                        </h2>

                        <p>
                            {settings.relatedBooksDescription}
                        </p>
                    </div>

                    <Link
                        to="/books"
                        className="sue-book-details-text-link"
                    >
                        Explore All Books

                        <ArrowRight
                            size={17}
                            aria-hidden="true"
                        />
                    </Link>

                </div>

                <BookGrid
                    books={books}
                    isLoading={isLoading}
                    error={error}
                    onRetry={onRetry}
                    onAddToCart={onAddToCart}
                    onToggleWishlist={onToggleWishlist}
                    wishlistIds={wishlistIds}
                    settings={{
                        columns: 4,
                        showCategory: true,

                        showWishlist:
                            typeof onToggleWishlist ===
                            'function',

                        showPrices: true,
                        showAddToCart: true,
                        showPagination: false,
                        showViewToggle: false,
                        showResultSummary: false,
                        skeletonCount: 4,
                    }}
                />

            </div>

        </section>
    )
}

/* =========================================================
   LOADING SKELETON
   ========================================================= */

function BookDetailsSkeleton() {
    return (
        <div
            className="
                sue-book-details-container
                sue-book-details-skeleton
            "
            aria-busy="true"
            aria-label="Loading book details"
        >
            <div className="
                sue-book-details-skeleton-block
                sue-book-details-skeleton-cover
            " />

            <div className="sue-book-details-skeleton-content">

                {Array.from(
                    { length: 7 },
                    (_, index) => (
                        <div
                            key={index}
                            className={[
                                'sue-book-details-skeleton-block',

                                index === 1
                                    ? 'is-heading'
                                    : '',

                                index === 6
                                    ? 'is-button'
                                    : '',
                            ].filter(Boolean).join(' ')}
                        />
                    )
                )}

            </div>

        </div>
    )
}

/* =========================================================
   ERROR STATE
   ========================================================= */

function BookDetailsError({
    error,
    onRetry,
}) {
    const notFound =
        error?.status === 404 ||
        error?.code === 'BOOK_NOT_FOUND'

    return (
        <section
            className="sue-book-details-state"
            role="alert"
        >
            <div className="sue-book-details-state-icon">

                {notFound ? (
                    <BookOpen
                        size={38}
                        strokeWidth={1.4}
                        aria-hidden="true"
                    />
                ) : (
                    <CircleAlert
                        size={38}
                        strokeWidth={1.4}
                        aria-hidden="true"
                    />
                )}

            </div>

            <h1>
                {notFound
                    ? 'Book Not Found'
                    : 'Unable to Load Book'}
            </h1>

            <p>
                {notFound
                    ? 'This book may no longer be available in our collection.'
                    : error?.message ||
                    'Something went wrong while loading this book.'}
            </p>

            <div className="sue-book-details-state-actions">

                {!notFound && (
                    <button
                        type="button"
                        className="sue-book-details-add-button"
                        onClick={onRetry}
                    >
                        <RefreshCw
                            size={18}
                            aria-hidden="true"
                        />

                        Try Again
                    </button>
                )}

                <Link
                    to="/books"
                    className="sue-book-details-secondary-button"
                >
                    <ArrowLeft
                        size={17}
                        aria-hidden="true"
                    />

                    Back to Books
                </Link>

            </div>

        </section>
    )
}

/* =========================================================
   MAIN BOOK DETAILS PAGE
   ========================================================= */

function BookDetailsPage({
    content,
    onAddToCart,
    onToggleWishlist,
    wishlistIds = EMPTY_WISHLIST,
}) {
    const { slug } = useParams()

    const {
        addToCart,
        getItemQuantity,
        openCart,
    } = useCart()

    const settings = {
        ...DEFAULT_CONTENT,
        ...(content ?? {}),
    }

    const [requestVersion, setRequestVersion] =
        useState(0)

    const [relatedVersion, setRelatedVersion] =
        useState(0)

    const [bookState, setBookState] =
        useState({
            requestKey: null,
            book: null,
            error: null,
        })

    const [relatedState, setRelatedState] =
        useState({
            requestKey: null,
            items: [],
            error: null,
        })

    const requestKey = JSON.stringify([
        slug,
        requestVersion,
    ])

    const relatedLimit = Math.min(
        12,
        Math.max(
            1,
            Math.floor(
                Number(settings.relatedBooksLimit) || 4
            )
        )
    )

    const relatedRequestKey = JSON.stringify([
        slug,
        relatedLimit,
        relatedVersion,
    ])

    const isLoading =
        bookState.requestKey !== requestKey

    const book = useMemo(
        () => isLoading
            ? null
            : normalizeBook(bookState.book),
        [
            isLoading,
            bookState.book,
        ]
    )

    const error = isLoading
        ? null
        : bookState.error

    const isLoadingRelated =
        relatedState.requestKey !==
        relatedRequestKey

    const relatedBooks = isLoadingRelated
        ? []
        : relatedState.items

    const relatedError = isLoadingRelated
        ? null
        : relatedState.error

    const showRelatedBooks = isEnabled(
        settings.showRelatedBooks
    )

    /* =====================================================
       LOAD BOOK DETAILS
       ===================================================== */

    useEffect(() => {
        const controller = new AbortController()

        let active = true

        async function loadBook() {
            try {
                if (!slug) {
                    const missingBook = new Error(
                        'Book not found.'
                    )

                    missingBook.status = 404

                    throw missingBook
                }

                const response = await getBookBySlug(
                    slug,
                    {
                        signal: controller.signal,
                    }
                )

                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                if (!normalizeBook(response)) {
                    throw new Error(
                        'Invalid book information received.'
                    )
                }

                setBookState({
                    requestKey,
                    book: response,
                    error: null,
                })
            } catch (requestError) {
                if (
                    !active ||
                    controller.signal.aborted ||
                    isRequestCancelled(requestError)
                ) {
                    return
                }

                setBookState({
                    requestKey,
                    book: null,
                    error: requestError,
                })
            }
        }

        loadBook()

        return () => {
            active = false
            controller.abort()
        }
    }, [
        slug,
        requestKey,
    ])

    /* =====================================================
       LOAD RELATED BOOKS
       ===================================================== */

    useEffect(() => {
        if (!slug || !showRelatedBooks) {
            return undefined
        }

        const controller = new AbortController()

        let active = true

        async function loadRelatedBooks() {
            try {
                const response = await getRelatedBooks(
                    slug,
                    relatedLimit,
                    {
                        signal: controller.signal,
                    }
                )

                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                const items = Array.isArray(response)
                    ? response
                    : Array.isArray(response?.items)
                        ? response.items
                        : []

                setRelatedState({
                    requestKey: relatedRequestKey,

                    items: items.filter(
                        (item) =>
                            item &&
                            item.slug !== slug
                    ),

                    error: null,
                })
            } catch (requestError) {
                if (
                    !active ||
                    controller.signal.aborted ||
                    isRequestCancelled(requestError)
                ) {
                    return
                }

                setRelatedState({
                    requestKey: relatedRequestKey,
                    items: [],
                    error: requestError,
                })
            }
        }

        loadRelatedBooks()

        return () => {
            active = false
            controller.abort()
        }
    }, [
        slug,
        relatedLimit,
        relatedRequestKey,
        showRelatedBooks,
    ])

    /* =====================================================
       PAGE SEO
       ===================================================== */

    const pageTitle = book
        ? `${book.title} | SUE`
        : 'Book Details | SUE'

    useEffect(() => {
        const previousTitle = document.title

        document.title = pageTitle

        return () => {
            document.title = previousTitle
        }
    }, [pageTitle])

    /* =====================================================
       GLOBAL SHOPPING CART
       ===================================================== */

    const handleAddToCart = useCallback(
        async (selectedBook, quantity = 1) => {
            if (
                typeof onAddToCart === 'function'
            ) {
                return onAddToCart(
                    selectedBook,
                    quantity
                )
            }

            return addToCart(
                selectedBook,
                quantity
            )
        },
        [
            addToCart,
            onAddToCart,
        ]
    )

    const cartQuantity = book
        ? getItemQuantity(book.id)
        : 0

    const isWishlisted =
        Boolean(book) &&
        Array.isArray(wishlistIds) &&
        wishlistIds.some(
            (id) =>
                String(id) === book.id
        )

    /* =====================================================
       RETRY OPERATIONS
       ===================================================== */

    const retryBook = useCallback(
        () => {
            setRequestVersion(
                (previous) => previous + 1
            )
        },
        []
    )

    const retryRelatedBooks = useCallback(
        () => {
            setRelatedVersion(
                (previous) => previous + 1
            )
        },
        []
    )

    /* =====================================================
       LOADING STATE
       ===================================================== */

    if (isLoading) {
        return (
            <div className="sue-book-details-page">
                <BookDetailsSkeleton />
            </div>
        )
    }

    /* =====================================================
       ERROR STATE
       ===================================================== */

    if (error || !book) {
        return (
            <div className="sue-book-details-page">

                <BookDetailsError
                    error={error}
                    onRetry={retryBook}
                />

            </div>
        )
    }

    /* =====================================================
       PAGE RENDER
       ===================================================== */

    return (
        <div className="sue-book-details-page sue-v2-book-details">

            <div className="sue-book-details-container">

                {isEnabled(
                    settings.showBreadcrumbs
                ) && (
                        <BookBreadcrumbs book={book} />
                    )}

                <Link
                    to="/books"
                    className="sue-book-details-back-link"
                >
                    <ArrowLeft
                        size={17}
                        aria-hidden="true"
                    />

                    Back to Books
                </Link>

                <section className="sue-book-details-main">

                    <BookGallery
                        key={book.id}
                        book={book}
                    />

                    <BookPurchasePanel
                        key={book.id}
                        book={book}
                        settings={settings}
                        cartQuantity={cartQuantity}
                        isWishlisted={isWishlisted}
                        onAddToCart={handleAddToCart}
                        onToggleWishlist={onToggleWishlist}
                        onOpenCart={openCart}
                    />

                </section>

                {book.description && isEnabled(settings.showDescription) && (
                    <section className="sue-v2-book-story">
                        <div><span className="sue-v2-book-kicker">Inside the book</span><h2>About this book</h2></div>
                        <p className="sue-book-details-introduction">{book.description}</p>
                    </section>
                )}

                {isEnabled(
                    settings.showSpecifications
                ) && (
                        <BookSpecifications book={book} />
                    )}

            </div>

            {showRelatedBooks && (
                <RelatedBooks
                    books={relatedBooks}
                    settings={settings}
                    isLoading={isLoadingRelated}
                    error={relatedError}
                    onRetry={retryRelatedBooks}
                    onAddToCart={handleAddToCart}
                    onToggleWishlist={onToggleWishlist}
                    wishlistIds={wishlistIds}
                />
            )}

        </div>
    )
}


export default function BookDetailsPageCinematic(props) {
    return (
        <CinematicBookMotion variant="details">
            <BookDetailsPage {...props} />
        </CinematicBookMotion>
    )
}