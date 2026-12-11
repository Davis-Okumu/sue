

/* =========================================================
   SUE — Books, Wellness & Growth
   Dynamic Featured Books Section
   File: src/components/home/FeaturedBooks.jsx
   ========================================================= */

import {
    useCallback,
    useEffect,
    useId,
    useRef,
    useState,
} from 'react'

import { Link } from 'react-router-dom'

import {
    ArrowRight,
    ChevronLeft,
    ChevronRight,
    BookOpen,
    CircleAlert,
    RefreshCw,
} from 'lucide-react'

import BookCard from '../books/BookCard.jsx'

import {
    getHomeSection,
    HOME_SECTION_KEYS,
} from '../../services/home.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './FeaturedBooks.css'

/* =========================================================
   DEFAULT PRESENTATION SETTINGS
   ========================================================= */

const DEFAULT_SETTINGS = {
    enabled: true,

    eyebrow: 'The SUE Bookshelf',

    heading: 'Featured Books',

    description:
        'Carefully selected reads to inspire, empower ' +
        'and support your personal growth and wellbeing.',

    actionLabel: 'View All Books',

    actionPath: '/books',

    toolbarLabel: 'Discover your next read',

    limit: 8,

    columns: 4,

    showEyebrow: true,

    showDescription: true,

    showAction: true,

    showToolbar: true,

    showNavigation: true,

    showWishlist: true,

    showCategory: false,

    showEmptyState: true,
}

const EMPTY_BOOKS = Object.freeze([])

const EMPTY_WISHLIST = Object.freeze([])

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : ''
}

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function isEnabled(value, fallback = true) {
    if (
        value === false ||
        value === 0 ||
        value === '0' ||
        value === 'false'
    ) {
        return false
    }

    if (
        value === true ||
        value === 1 ||
        value === '1' ||
        value === 'true'
    ) {
        return true
    }

    return fallback
}

function normalizeInteger(
    value,
    fallback,
    maximum
) {
    const number = Number(value)

    if (
        !Number.isFinite(number) ||
        number < 1
    ) {
        return fallback
    }

    return Math.min(
        Math.floor(number),
        maximum
    )
}

/* =========================================================
   INTERNAL ACTION PATH
   ========================================================= */

function getActionPath(value) {
    const path = normalizeText(value)

    if (
        path.startsWith('/') &&
        !path.startsWith('//') &&
        !path.includes('\\') &&
        !/[\u0000-\u001f\u007f]/u.test(path)
    ) {
        return path
    }

    return '/books'
}

/* =========================================================
   BOOK IDENTIFIER
   ========================================================= */

function getBookIdentifier(book) {
    return (
        book?.id ??
        book?.publicId ??
        book?.public_id ??
        book?.slug ??
        null
    )
}

/* =========================================================
   NORMALIZE BOOK COLLECTION
   ========================================================= */

function normalizeBooks(books, limit) {
    if (!Array.isArray(books)) {
        return EMPTY_BOOKS
    }

    const seen = new Set()

    return books
        .filter((book) => {
            if (!isObject(book)) {
                return false
            }

            const identifier =
                getBookIdentifier(book)

            if (
                identifier == null ||
                identifier === ''
            ) {
                return false
            }

            if (
                !normalizeText(
                    book.title ?? book.name
                )
            ) {
                return false
            }

            const status = normalizeText(
                book.status
            ).toLowerCase()

            if (
                [
                    'draft',
                    'archived',
                    'inactive',
                    'deleted',
                    'unpublished',
                ].includes(status)
            ) {
                return false
            }

            const key = String(identifier)

            if (seen.has(key)) {
                return false
            }

            seen.add(key)

            return true
        })
        .slice(0, limit)
}

/* =========================================================
   WISHLIST LOOKUP
   ========================================================= */

function isBookWishlisted(book, wishlistIds) {
    if (!Array.isArray(wishlistIds)) {
        return false
    }

    const identifiers = [
        book.id,
        book.publicId,
        book.public_id,
        book.slug,
    ]
        .filter((value) => value != null)
        .map(String)

    return wishlistIds.some(
        (id) => identifiers.includes(String(id))
    )
}

/* =========================================================
   SECTION INTRODUCTION
   ========================================================= */

function FeaturedBooksIntro({
    settings,
    headingId,
}) {
    const eyebrow = normalizeText(
        settings.eyebrow
    )

    const heading =
        normalizeText(settings.heading) ||
        DEFAULT_SETTINGS.heading

    const description = normalizeText(
        settings.description
    )

    const actionLabel = normalizeText(
        settings.actionLabel
    )

    const actionPath = getActionPath(
        settings.actionPath
    )

    return (
        <div className="sue-featured-books-intro">

            {isEnabled(settings.showEyebrow) &&
                eyebrow && (
                    <span className="sue-featured-books-eyebrow">
                        {eyebrow}
                    </span>
                )}

            <h2
                id={headingId}
                className="sue-featured-books-heading"
            >
                {heading}
            </h2>

            {isEnabled(settings.showDescription) &&
                description && (
                    <p className="sue-featured-books-description">
                        {description}
                    </p>
                )}

            {isEnabled(settings.showAction) &&
                actionLabel && (
                    <Link
                        to={actionPath}
                        className="sue-featured-books-view-all"
                    >
                        <span>{actionLabel}</span>

                        <ArrowRight aria-hidden="true" />
                    </Link>
                )}

        </div>
    )
}

/* =========================================================
   BOOK LOADING SKELETON
   ========================================================= */

function BookSkeleton() {
    return (
        <li
            className="sue-featured-book-item sue-featured-book-item--loading"
            aria-hidden="true"
        >
            <div className="sue-featured-book-skeleton">

                <div className="sue-featured-skeleton sue-featured-skeleton--cover" />

                <div className="sue-featured-book-skeleton-body">

                    <div className="sue-featured-skeleton sue-featured-skeleton--title" />

                    <div className="sue-featured-skeleton sue-featured-skeleton--author" />

                    <div className="sue-featured-skeleton sue-featured-skeleton--price" />

                    <div className="sue-featured-skeleton sue-featured-skeleton--button" />

                </div>
            </div>
        </li>
    )
}

/* =========================================================
   COLLECTION LOADING STATE
   ========================================================= */

function FeaturedBooksLoading({
    columns = 4,
}) {
    return (
        <div
            className="sue-featured-books-loading"
            role="status"
            aria-label="Loading featured books"
        >
            <span className="sr-only">
                Loading featured books
            </span>

            <ul
                className={[
                    'sue-featured-books-carousel',
                    `sue-featured-books-carousel--columns-${columns}`,
                    'sue-featured-books-carousel--loading',
                ].join(' ')}
            >
                {Array.from(
                    { length: columns },
                    (_, index) => (
                        <BookSkeleton
                            key={`book-skeleton-${index}`}
                        />
                    )
                )}
            </ul>
        </div>
    )
}

/* =========================================================
   EMPTY COLLECTION STATE
   ========================================================= */

function FeaturedBooksEmpty() {
    return (
        <div className="sue-featured-books-state">

            <div className="sue-featured-books-state-icon">
                <BookOpen aria-hidden="true" />
            </div>

            <h3 className="sue-featured-books-state-heading">
                More inspiring reads are coming
            </h3>

            <p className="sue-featured-books-state-description">
                Explore our bookstore to discover
                your next read.
            </p>

            <Link
                to="/books"
                className="sue-featured-books-state-button"
            >
                <span>Browse Books</span>

                <ArrowRight aria-hidden="true" />
            </Link>

        </div>
    )
}

/* =========================================================
   COLLECTION ERROR STATE
   ========================================================= */

function FeaturedBooksError({
    onRetry,
    isRetrying = false,
}) {
    return (
        <div
            className="sue-featured-books-state sue-featured-books-state--error"
            role="status"
        >
            <div className="sue-featured-books-state-icon">
                <CircleAlert aria-hidden="true" />
            </div>

            <h3 className="sue-featured-books-state-heading">
                Unable to load featured books
            </h3>

            <p className="sue-featured-books-state-description">
                Please try again or visit our bookstore.
            </p>

            <div className="sue-featured-books-state-actions">

                {typeof onRetry === 'function' && (
                    <button
                        type="button"
                        className="sue-featured-books-state-button"
                        disabled={isRetrying}
                        onClick={onRetry}
                    >
                        <RefreshCw
                            className={
                                isRetrying
                                    ? 'sue-featured-books-spinner'
                                    : undefined
                            }
                            aria-hidden="true"
                        />

                        <span>
                            {isRetrying
                                ? 'Loading...'
                                : 'Try Again'}
                        </span>
                    </button>
                )}

                <Link
                    to="/books"
                    className="sue-featured-books-state-link"
                >
                    Browse Books
                </Link>

            </div>
        </div>
    )
}

/* =========================================================
   FEATURED BOOKS CAROUSEL
   ========================================================= */

function FeaturedBooksCarousel({
    books,
    settings,
    onAddToCart,
    onToggleWishlist,
    wishlistIds,
}) {
    const carouselId = useId()

    const carouselRef = useRef(null)

    const [scrollState, setScrollState] =
        useState({
            canScrollLeft: false,

            canScrollRight: false,
        })

    const columns = normalizeInteger(
        settings.columns,
        4,
        6
    )

    const showNavigation = isEnabled(
        settings.showNavigation
    )

    const showToolbar = isEnabled(
        settings.showToolbar
    )

    const toolbarLabel = normalizeText(
        settings.toolbarLabel
    )

    /* =====================================================
       UPDATE CAROUSEL NAVIGATION
       ===================================================== */

    const updateScrollState = useCallback(() => {
        const carousel = carouselRef.current

        if (!carousel) {
            return
        }

        const maximumScroll = Math.max(
            0,
            carousel.scrollWidth -
            carousel.clientWidth
        )

        const tolerance = 5

        const nextState = {
            canScrollLeft:
                carousel.scrollLeft > tolerance,

            canScrollRight:
                carousel.scrollLeft <
                maximumScroll - tolerance,
        }

        setScrollState((previous) => {
            if (
                previous.canScrollLeft ===
                nextState.canScrollLeft &&
                previous.canScrollRight ===
                nextState.canScrollRight
            ) {
                return previous
            }

            return nextState
        })
    }, [])

    /* =====================================================
       CAROUSEL OBSERVERS
       ===================================================== */

    useEffect(() => {
        const carousel = carouselRef.current

        if (!carousel) {
            return undefined
        }

        const frame = window.requestAnimationFrame(
            updateScrollState
        )

        carousel.addEventListener(
            'scroll',
            updateScrollState,
            { passive: true }
        )

        window.addEventListener(
            'resize',
            updateScrollState
        )

        let resizeObserver

        if (typeof ResizeObserver !== 'undefined') {
            resizeObserver = new ResizeObserver(
                updateScrollState
            )

            resizeObserver.observe(carousel)

            for (const item of carousel.children) {
                resizeObserver.observe(item)
            }
        }

        return () => {
            window.cancelAnimationFrame(frame)

            carousel.removeEventListener(
                'scroll',
                updateScrollState
            )

            window.removeEventListener(
                'resize',
                updateScrollState
            )

            resizeObserver?.disconnect()
        }
    }, [
        books.length,
        columns,
        updateScrollState,
    ])

    /* =====================================================
       SCROLL CAROUSEL
       ===================================================== */

    function scrollCarousel(direction) {
        const carousel = carouselRef.current

        if (!carousel) {
            return
        }

        const firstCard = carousel.querySelector(
            '.sue-featured-book-item'
        )

        if (!firstCard) {
            return
        }

        const styles = window.getComputedStyle(
            carousel
        )

        const gap =
            Number.parseFloat(styles.columnGap) || 0

        const cardWidth =
            firstCard.getBoundingClientRect().width

        const distance = cardWidth + gap

        const prefersReducedMotion =
            window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches

        carousel.scrollBy({
            left:
                direction === 'left'
                    ? -distance
                    : distance,

            behavior:
                prefersReducedMotion
                    ? 'instant'
                    : 'smooth',
        })
    }

    /* =====================================================
       KEYBOARD NAVIGATION
       ===================================================== */

    function handleCarouselKeyDown(event) {
        if (event.target !== event.currentTarget) {
            return
        }

        if (event.key === 'ArrowLeft') {
            event.preventDefault()

            scrollCarousel('left')
        }

        if (event.key === 'ArrowRight') {
            event.preventDefault()

            scrollCarousel('right')
        }
    }

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <>
            {(showToolbar || showNavigation) && (
                <div className="sue-featured-books-toolbar">

                    {showToolbar && toolbarLabel && (
                        <span className="sue-featured-books-count">
                            {toolbarLabel}
                        </span>
                    )}

                    {showNavigation && (
                        <div className="sue-featured-books-navigation">

                            <button
                                type="button"
                                className="sue-featured-books-arrow"
                                aria-label="Previous books"
                                aria-controls={carouselId}
                                disabled={!scrollState.canScrollLeft}
                                onClick={() => scrollCarousel('left')}
                            >
                                <ChevronLeft aria-hidden="true" />
                            </button>

                            <button
                                type="button"
                                className="sue-featured-books-arrow"
                                aria-label="Next books"
                                aria-controls={carouselId}
                                disabled={!scrollState.canScrollRight}
                                onClick={() => scrollCarousel('right')}
                            >
                                <ChevronRight aria-hidden="true" />
                            </button>

                        </div>
                    )}

                </div>
            )}

            <ul
                ref={carouselRef}
                id={carouselId}
                className={[
                    'sue-featured-books-carousel',
                    `sue-featured-books-carousel--columns-${columns}`,
                ].join(' ')}
                aria-label="Featured book collection"
                tabIndex={0}
                onKeyDown={handleCarouselKeyDown}
            >
                {books.map((book) => (
                    <li
                        key={String(
                            getBookIdentifier(book)
                        )}
                        className="sue-featured-book-item"
                    >
                        <BookCard
                            book={book}
                            onAddToCart={onAddToCart}
                            onToggleWishlist={onToggleWishlist}
                            isWishlisted={
                                isBookWishlisted(
                                    book,
                                    wishlistIds
                                )
                            }
                            showWishlist={
                                isEnabled(settings.showWishlist) &&
                                typeof onToggleWishlist === 'function'
                            }
                            showCategory={
                                isEnabled(
                                    settings.showCategory,
                                    false
                                )
                            }
                        />
                    </li>
                ))}
            </ul>
        </>
    )
}

/* =========================================================
   MAIN FEATURED BOOKS SECTION

   Independent mode:
       <FeaturedBooks />

   Homepage-controlled mode:
       <FeaturedBooks
           content={section.content}
           books={section.items}
           collectionError={section.collectionError}
           onRetry={retry}
       />
   ========================================================= */

function FeaturedBooks({
    content,

    books,

    collectionError = false,

    isLoading: externalLoading = false,

    isRetrying = false,

    onRetry,

    onAddToCart,

    onToggleWishlist,

    wishlistIds = EMPTY_WISHLIST,

    className = '',
}) {
    const headingId = useId()

    const hasProvidedContent =
        content !== undefined

    const hasProvidedBooks =
        books !== undefined

    const shouldFetch =
        !hasProvidedBooks &&
        content !== null &&
        !(
            isObject(content) &&
            !isEnabled(content.enabled)
        )

    /* =====================================================
       REQUEST STATE
       ===================================================== */

    const [requestVersion, setRequestVersion] =
        useState(0)

    const [requestState, setRequestState] =
        useState({
            version: -1,

            status: 'idle',

            section: null,
        })

    /* =====================================================
       FETCH SECTION INDEPENDENTLY

       The aggregated homepage renderer supplies both
       content and books, preventing this request.
       ===================================================== */

    useEffect(() => {
        if (!shouldFetch) {
            return undefined
        }

        const controller = new AbortController()

        let active = true

        async function loadSection() {
            try {
                const section = await getHomeSection(
                    HOME_SECTION_KEYS.FEATURED_BOOKS,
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

                setRequestState({
                    version: requestVersion,

                    status: 'success',

                    section,
                })
            } catch (error) {
                if (
                    !active ||
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setRequestState({
                    version: requestVersion,

                    status: 'error',

                    section: null,
                })
            }
        }

        void loadSection()

        return () => {
            active = false

            controller.abort()
        }
    }, [
        shouldFetch,
        requestVersion,
    ])

    /* =====================================================
       RESOLVE REQUEST STATUS
       ===================================================== */

    const isCurrentRequest =
        requestState.version === requestVersion

    const isLoading =
        externalLoading ||
        (
            shouldFetch &&
            (
                !isCurrentRequest ||
                requestState.status === 'idle'
            )
        )

    const hasError =
        collectionError ||
        (
            shouldFetch &&
            isCurrentRequest &&
            (
                requestState.status === 'error' ||
                requestState.section?.collectionError === true
            )
        )

    /* =====================================================
       RESOLVE SECTION CONTENT
       ===================================================== */

    const resolvedContent = hasProvidedContent
        ? content
        : requestState.section?.content

    const settings = {
        ...DEFAULT_SETTINGS,

        ...(isObject(resolvedContent)
            ? resolvedContent
            : {}),
    }

    /* =====================================================
       SECTION VISIBILITY
       ===================================================== */

    if (
        content === null ||
        !isEnabled(settings.enabled)
    ) {
        return null
    }

    if (
        shouldFetch &&
        isCurrentRequest &&
        requestState.status === 'success' &&
        !requestState.section &&
        !hasProvidedContent
    ) {
        return null
    }

    /* =====================================================
       RESOLVE BOOK COLLECTION
       ===================================================== */

    const limit = normalizeInteger(
        settings.limit,
        8,
        20
    )

    const columns = normalizeInteger(
        settings.columns,
        4,
        6
    )

    const featuredBooks = normalizeBooks(
        hasProvidedBooks
            ? books
            : requestState.section?.items,
        limit
    )

    if (
        !isLoading &&
        !hasError &&
        featuredBooks.length === 0 &&
        !isEnabled(settings.showEmptyState)
    ) {
        return null
    }

    /* =====================================================
       RETRY REQUEST
       ===================================================== */

    function retrySection() {
        if (typeof onRetry === 'function') {
            return onRetry()
        }

        if (shouldFetch) {
            setRequestVersion(
                (previous) => previous + 1
            )
        }

        return undefined
    }

    const canRetry =
        shouldFetch ||
        typeof onRetry === 'function'

    /* =====================================================
       SECTION CLASSES
       ===================================================== */

    const sectionClasses = [
        'sue-featured-books',

        isLoading
            ? 'sue-featured-books--loading'
            : '',

        hasError
            ? 'sue-featured-books--error'
            : '',

        className,
    ]
        .filter(Boolean)
        .join(' ')

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <section
            className={sectionClasses}
            aria-labelledby={headingId}
            aria-busy={isLoading}
        >
            <div className="sue-featured-books-container sue-v2-book-spread">
                <div className="sue-v2-book-editorial">
                    <FeaturedBooksIntro settings={settings} headingId={headingId} />
                </div>

                <div className="sue-featured-books-content">

                    {isLoading ? (
                        <FeaturedBooksLoading
                            columns={columns}
                        />
                    ) : hasError ? (
                        <FeaturedBooksError
                            onRetry={
                                canRetry
                                    ? retrySection
                                    : undefined
                            }
                            isRetrying={isRetrying}
                        />
                    ) : featuredBooks.length > 0 ? (
                        <FeaturedBooksCarousel
                            books={featuredBooks}
                            settings={settings}
                            onAddToCart={onAddToCart}
                            onToggleWishlist={onToggleWishlist}
                            wishlistIds={wishlistIds}
                        />
                    ) : (
                        <FeaturedBooksEmpty />
                    )}

                </div>
            </div>
        </section>
    )
}

export default FeaturedBooks
