
/* =========================================================
   SUE — Books, Wellness & Growth
   Dynamic Book Grid
   File: src/components/books/BookGrid.jsx
   ========================================================= */

import {
    useId,
    useState,
} from 'react'

import { Link } from 'react-router-dom'

import {
    BookOpen,
    Search,
    CircleAlert,
    RefreshCw,
    ChevronLeft,
    ChevronRight,
    LayoutGrid,
    LayoutList,
    ArrowRight,
} from 'lucide-react'

import BookCard from './BookCard.jsx'

import './BookGrid.css'
import './EditorialBooks.css'

/* =========================================================
   DEFAULT CONFIGURATION
   ========================================================= */

const EMPTY_ARRAY = Object.freeze([])

const DEFAULT_SETTINGS = Object.freeze({
    columns: 4,
    showWishlist: true,
    showCategory: true,
    showPrices: true,
    showAddToCart: true,
    showPagination: true,
    showViewToggle: true,
    showResultSummary: true,
    skeletonCount: 8,
})

const DEFAULT_EMPTY_CONTENT = Object.freeze({
    heading: 'No Books Found',
    description:
        'We could not find any books matching your selection. ' +
        'Try adjusting your filters or exploring our collection.',
    actionLabel: 'Clear Filters',
    browseLabel: 'Browse All Books',
})

const DEFAULT_ERROR_CONTENT = Object.freeze({
    heading: 'Unable to Load Books',
    description:
        'We could not load our book collection right now. ' +
        'Please try again.',
    actionLabel: 'Try Again',
})

export const BOOK_GRID_VIEWS = Object.freeze({
    GRID: 'grid',
    LIST: 'list',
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

function normalizeText(value) {
    return value == null
        ? ''
        : String(value).trim()
}

function normalizeInteger(
    value,
    fallback,
    minimum = 1,
    maximum = Number.MAX_SAFE_INTEGER
) {
    const number = Number(value)

    if (
        value == null ||
        value === '' ||
        !Number.isSafeInteger(number)
    ) {
        return fallback
    }

    return Math.min(
        maximum,
        Math.max(minimum, number)
    )
}

function normalizeView(view) {
    return view === BOOK_GRID_VIEWS.LIST
        ? BOOK_GRID_VIEWS.LIST
        : BOOK_GRID_VIEWS.GRID
}

function isEnabled(value) {
    return ![
        false,
        0,
        '0',
        'false',
    ].includes(value)
}

/* =========================================================
   BOOK IDENTIFIERS
   ========================================================= */

function getBookIdentifier(book) {
    return normalizeText(
        book?.id ??
        book?.publicId ??
        book?.public_id ??
        book?.slug
    )
}

function normalizeBooks(books) {
    if (!Array.isArray(books)) {
        return []
    }

    const seen = new Set()

    return books.filter((book) => {
        if (!isObject(book)) {
            return false
        }

        const identifier =
            getBookIdentifier(book)

        if (
            !identifier ||
            seen.has(identifier)
        ) {
            return false
        }

        seen.add(identifier)

        return true
    })
}

function normalizeWishlistIds(ids) {
    if (!Array.isArray(ids)) {
        return new Set()
    }

    return new Set(
        ids
            .map((item) =>
                isObject(item)
                    ? getBookIdentifier(item)
                    : normalizeText(item)
            )
            .filter(Boolean)
    )
}

/* =========================================================
   PAGINATION NORMALIZATION

   Supports camelCase and snake_case API responses.
   ========================================================= */

export function normalizeBookPagination(
    pagination
) {
    if (!isObject(pagination)) {
        return null
    }

    const page = normalizeInteger(
        pagination.page ??
        pagination.currentPage ??
        pagination.current_page,
        1
    )

    const limit = normalizeInteger(
        pagination.limit ??
        pagination.perPage ??
        pagination.per_page,
        12,
        1,
        100
    )

    const rawTotal =
        pagination.total ??
        pagination.totalItems ??
        pagination.total_items

    const total =
        rawTotal == null
            ? null
            : normalizeInteger(
                rawTotal,
                null,
                0
            )

    const rawTotalPages =
        pagination.totalPages ??
        pagination.total_pages ??
        pagination.lastPage ??
        pagination.last_page

    const totalPages =
        rawTotalPages != null
            ? normalizeInteger(
                rawTotalPages,
                1,
                0
            )
            : total !== null
                ? Math.ceil(total / limit)
                : null

    const hasNextPage =
        pagination.hasNextPage ??
        pagination.has_next_page ??
        (
            totalPages !== null
                ? page < totalPages
                : false
        )

    const hasPreviousPage =
        pagination.hasPreviousPage ??
        pagination.has_previous_page ??
        page > 1

    return {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: isEnabled(hasNextPage),
        hasPreviousPage: isEnabled(
            hasPreviousPage
        ),
    }
}

/* =========================================================
   PAGINATION NUMBER GENERATOR

   Example:
   1 ... 4 5 6 ... 12
   ========================================================= */

export function buildBookPaginationItems(
    currentPage,
    totalPages,
    siblingCount = 1
) {
    if (
        !Number.isSafeInteger(totalPages) ||
        totalPages < 1
    ) {
        return []
    }

    const current = normalizeInteger(
        currentPage,
        1,
        1,
        totalPages
    )

    const siblings = normalizeInteger(
        siblingCount,
        1,
        0,
        3
    )

    if (totalPages <= 7) {
        return Array.from(
            { length: totalPages },
            (_, index) => index + 1
        )
    }

    const pages = new Set([
        1,
        totalPages,
    ])

    const start = Math.max(
        2,
        current - siblings
    )

    const end = Math.min(
        totalPages - 1,
        current + siblings
    )

    for (
        let page = start;
        page <= end;
        page += 1
    ) {
        pages.add(page)
    }

    if (current <= 3) {
        pages.add(2)
        pages.add(3)
        pages.add(4)
    }

    if (current >= totalPages - 2) {
        pages.add(totalPages - 3)
        pages.add(totalPages - 2)
        pages.add(totalPages - 1)
    }

    const sorted = [...pages].sort(
        (first, second) => first - second
    )

    const result = []

    sorted.forEach((page, index) => {
        const previous = sorted[index - 1]

        if (
            index > 0 &&
            page - previous === 2
        ) {
            result.push(previous + 1)
        } else if (
            index > 0 &&
            page - previous > 2
        ) {
            result.push(
                `ellipsis-${previous}-${page}`
            )
        }

        result.push(page)
    })

    return result
}

/* =========================================================
   GRID AND LIST VIEW SWITCHER
   ========================================================= */

export function BookGridViewToggle({
    view = BOOK_GRID_VIEWS.GRID,
    onChange,
    disabled = false,
}) {
    return (
        <div
            className="sue-book-grid-view-toggle"
            role="group"
            aria-label="Book display layout"
        >
            <button
                type="button"
                className={[
                    'sue-book-grid-view-button',
                    view === BOOK_GRID_VIEWS.GRID
                        ? 'sue-book-grid-view-button--active'
                        : '',
                ].filter(Boolean).join(' ')}
                aria-label="Grid view"
                aria-pressed={
                    view === BOOK_GRID_VIEWS.GRID
                }
                title="Grid view"
                disabled={disabled}
                onClick={() =>
                    onChange?.(
                        BOOK_GRID_VIEWS.GRID
                    )
                }
            >
                <LayoutGrid aria-hidden="true" />
            </button>

            <button
                type="button"
                className={[
                    'sue-book-grid-view-button',
                    view === BOOK_GRID_VIEWS.LIST
                        ? 'sue-book-grid-view-button--active'
                        : '',
                ].filter(Boolean).join(' ')}
                aria-label="List view"
                aria-pressed={
                    view === BOOK_GRID_VIEWS.LIST
                }
                title="List view"
                disabled={disabled}
                onClick={() =>
                    onChange?.(
                        BOOK_GRID_VIEWS.LIST
                    )
                }
            >
                <LayoutList aria-hidden="true" />
            </button>
        </div>
    )
}

/* =========================================================
   LOADING SKELETON CARD
   ========================================================= */

function BookGridSkeletonCard() {
    return (
        <div
            className="sue-book-grid-skeleton-card"
            aria-hidden="true"
        >
            <div className="sue-book-grid-skeleton-media">

                <div className="sue-book-grid-skeleton sue-book-grid-skeleton--cover" />

            </div>

            <div className="sue-book-grid-skeleton-content">

                <div className="sue-book-grid-skeleton sue-book-grid-skeleton--category" />

                <div className="sue-book-grid-skeleton sue-book-grid-skeleton--title" />

                <div className="sue-book-grid-skeleton sue-book-grid-skeleton--author" />

                <div className="sue-book-grid-skeleton sue-book-grid-skeleton--price" />

                <div className="sue-book-grid-skeleton sue-book-grid-skeleton--button" />

            </div>
        </div>
    )
}

/* =========================================================
   LOADING GRID
   ========================================================= */

export function BookGridLoading({
    count = 8,
    columns = 4,
    view = BOOK_GRID_VIEWS.GRID,
}) {
    const skeletonCount = normalizeInteger(
        count,
        8,
        1,
        24
    )

    return (
        <div
            className="sue-book-grid-loading"
            role="status"
            aria-label="Loading books"
        >
            <span className="sr-only">
                Loading book collection
            </span>

            <div
                className={[
                    'sue-book-grid-items',
                    `sue-book-grid-items--${normalizeView(view)}`,
                ].join(' ')}
                style={{
                    '--book-grid-columns':
                        normalizeInteger(
                            columns,
                            4,
                            1,
                            6
                        ),
                }}
            >
                {Array.from(
                    { length: skeletonCount },
                    (_, index) => (
                        <BookGridSkeletonCard
                            key={`skeleton-${index}`}
                        />
                    )
                )}
            </div>
        </div>
    )
}

/* =========================================================
   EMPTY STATE
   ========================================================= */

export function BookGridEmpty({
    content,
    hasActiveFilters = false,
    onResetFilters,
}) {
    const resolvedContent = {
        ...DEFAULT_EMPTY_CONTENT,
        ...(isObject(content) ? content : {}),
    }

    const EmptyIcon = hasActiveFilters
        ? Search
        : BookOpen

    return (
        <div className="sue-book-grid-state">

            <div className="sue-book-grid-state-icon">

                <EmptyIcon aria-hidden="true" />

            </div>

            <h2 className="sue-book-grid-state-heading">
                {resolvedContent.heading}
            </h2>

            <p className="sue-book-grid-state-description">
                {resolvedContent.description}
            </p>

            <div className="sue-book-grid-state-actions">

                {hasActiveFilters &&
                    typeof onResetFilters === 'function' && (
                        <button
                            type="button"
                            className="sue-book-grid-button sue-book-grid-button--primary"
                            onClick={onResetFilters}
                        >
                            <RefreshCw aria-hidden="true" />

                            {resolvedContent.actionLabel}

                        </button>
                    )}

                {(!hasActiveFilters ||
                    typeof onResetFilters !== 'function') && (
                        <Link
                            to="/"
                            className="sue-book-grid-button sue-book-grid-button--primary"
                        >
                            Return Home

                            <ArrowRight aria-hidden="true" />
                        </Link>
                    )}

                {hasActiveFilters &&
                    typeof onResetFilters !== 'function' && (
                        <Link
                            to="/books"
                            className="sue-book-grid-button sue-book-grid-button--secondary"
                        >
                            {resolvedContent.browseLabel}
                        </Link>
                    )}

            </div>
        </div>
    )
}

/* =========================================================
   ERROR STATE
   ========================================================= */

export function BookGridError({
    content,
    onRetry,
    isRetrying = false,
}) {
    const resolvedContent = {
        ...DEFAULT_ERROR_CONTENT,
        ...(isObject(content) ? content : {}),
    }

    return (
        <div
            className="sue-book-grid-state"
            role="alert"
        >
            <div className="sue-book-grid-state-icon sue-book-grid-state-icon--error">

                <CircleAlert aria-hidden="true" />

            </div>

            <h2 className="sue-book-grid-state-heading">
                {resolvedContent.heading}
            </h2>

            <p className="sue-book-grid-state-description">
                {resolvedContent.description}
            </p>

            {typeof onRetry === 'function' && (
                <button
                    type="button"
                    className="sue-book-grid-button sue-book-grid-button--primary"
                    disabled={isRetrying}
                    onClick={onRetry}
                >
                    <RefreshCw
                        className={
                            isRetrying
                                ? 'sue-book-grid-spinner'
                                : undefined
                        }
                        aria-hidden="true"
                    />

                    {isRetrying
                        ? 'Loading...'
                        : resolvedContent.actionLabel}

                </button>
            )}

        </div>
    )
}

/* =========================================================
   RESULT SUMMARY
   ========================================================= */

function BookGridResultSummary({
    pagination,
    itemCount,
}) {
    if (
        !pagination ||
        pagination.total === null ||
        itemCount === 0
    ) {
        return null
    }

    const {
        page,
        limit,
        total,
    } = pagination

    const first =
        (page - 1) * limit + 1

    const last = Math.min(
        first + itemCount - 1,
        total
    )

    if (
        total === 0 ||
        first > total
    ) {
        return null
    }

    const formatter =
        new Intl.NumberFormat('en-KE')

    return (
        <p className="sue-book-grid-result-summary">

            Showing{' '}

            <strong>
                {formatter.format(first)}
                {'–'}
                {formatter.format(last)}
            </strong>

            {' of '}

            <strong>
                {formatter.format(total)}
            </strong>

            {' books'}

        </p>
    )
}

/* =========================================================
   PAGINATION COMPONENT

   The parent is responsible for requesting the next page.
   No local slicing of server-paginated records.
   ========================================================= */

export function BookGridPagination({
    pagination,
    onPageChange,
    disabled = false,
    siblingCount = 1,
}) {
    const normalized =
        normalizeBookPagination(pagination)

    if (
        !normalized ||
        typeof onPageChange !== 'function'
    ) {
        return null
    }

    const {
        page,
        totalPages,
        hasNextPage,
        hasPreviousPage,
    } = normalized

    if (
        totalPages !== null &&
        totalPages <= 1
    ) {
        return null
    }

    if (
        totalPages === null &&
        !hasNextPage &&
        !hasPreviousPage
    ) {
        return null
    }

    const pageItems =
        totalPages !== null
            ? buildBookPaginationItems(
                page,
                totalPages,
                siblingCount
            )
            : [page]

    function changePage(nextPage) {
        if (
            disabled ||
            !Number.isSafeInteger(nextPage) ||
            nextPage < 1 ||
            nextPage === page ||
            (
                totalPages !== null &&
                nextPage > totalPages
            )
        ) {
            return
        }

        onPageChange(nextPage)
    }

    return (
        <nav
            className="sue-book-grid-pagination"
            aria-label="Book catalogue pagination"
        >
            <button
                type="button"
                className="sue-book-grid-page-button sue-book-grid-page-button--direction"
                aria-label="Previous page"
                disabled={
                    disabled ||
                    !hasPreviousPage ||
                    page <= 1
                }
                onClick={() =>
                    changePage(page - 1)
                }
            >
                <ChevronLeft aria-hidden="true" />

                <span>Previous</span>

            </button>

            <div className="sue-book-grid-page-numbers">

                {pageItems.map((item) => {
                    if (typeof item !== 'number') {
                        return (
                            <span
                                key={item}
                                className="sue-book-grid-page-ellipsis"
                                aria-hidden="true"
                            >
                                …
                            </span>
                        )
                    }

                    const isCurrent =
                        item === page

                    return (
                        <button
                            key={item}
                            type="button"
                            className={[
                                'sue-book-grid-page-button',
                                isCurrent
                                    ? 'sue-book-grid-page-button--active'
                                    : '',
                            ].filter(Boolean).join(' ')}
                            aria-label={`Page ${item}`}
                            aria-current={
                                isCurrent
                                    ? 'page'
                                    : undefined
                            }
                            disabled={
                                disabled ||
                                isCurrent
                            }
                            onClick={() =>
                                changePage(item)
                            }
                        >
                            {item}
                        </button>
                    )
                })}

            </div>

            <button
                type="button"
                className="sue-book-grid-page-button sue-book-grid-page-button--direction"
                aria-label="Next page"
                disabled={
                    disabled ||
                    !hasNextPage
                }
                onClick={() =>
                    changePage(page + 1)
                }
            >
                <span>Next</span>

                <ChevronRight aria-hidden="true" />

            </button>

        </nav>
    )
}

/* =========================================================
   NON-BLOCKING REFRESH ERROR
   ========================================================= */

function BookGridRefreshError({
    onRetry,
    isRefreshing,
}) {
    return (
        <div
            className="sue-book-grid-refresh-error"
            role="status"
        >
            <CircleAlert aria-hidden="true" />

            <p>
                We could not update the collection.
                Previously loaded books are still displayed.
            </p>

            {typeof onRetry === 'function' && (
                <button
                    type="button"
                    disabled={isRefreshing}
                    onClick={onRetry}
                >
                    Try Again
                </button>
            )}

        </div>
    )
}

/* =========================================================
   MAIN BOOK GRID COMPONENT

   Data and request state are controlled by BooksPage.
   ========================================================= */

function BookGrid({
    books = EMPTY_ARRAY,

    pagination = null,

    settings = {},

    view,

    defaultView = BOOK_GRID_VIEWS.GRID,

    heading = '',

    description = '',

    isLoading = false,

    isRefreshing = false,

    error = null,

    hasActiveFilters = false,

    wishlistIds = EMPTY_ARRAY,

    emptyContent,

    errorContent,

    onAddToCart,

    onToggleWishlist,

    onPageChange,

    onViewChange,

    onResetFilters,

    onRetry,

    className = '',
}) {
    const headingId = useId()

    const [internalView, setInternalView] =
        useState(() =>
            normalizeView(defaultView)
        )

    const resolvedSettings = {
        ...DEFAULT_SETTINGS,
        ...settings,
    }

    const resolvedView = normalizeView(
        view ?? internalView
    )

    const normalizedBooks =
        normalizeBooks(books)

    const normalizedPagination =
        normalizeBookPagination(
            pagination
        )

    const wishlistSet =
        normalizeWishlistIds(
            wishlistIds
        )

    const columns = normalizeInteger(
        resolvedSettings.columns,
        4,
        1,
        6
    )

    const hasBooks =
        normalizedBooks.length > 0

    const isFetching =
        isLoading || isRefreshing

    const showInitialLoading =
        isLoading && !hasBooks

    const showFatalError =
        Boolean(error) &&
        !hasBooks &&
        !isFetching

    const showEmptyState =
        !hasBooks &&
        !isFetching &&
        !error

    const showRefreshError =
        Boolean(error) &&
        hasBooks &&
        !isFetching

    const showHeader =
        Boolean(heading || description) ||
        (
            isEnabled(
                resolvedSettings.showViewToggle
            ) &&
            hasBooks
        )

    function changeView(nextView) {
        const normalized =
            normalizeView(nextView)

        if (view === undefined) {
            setInternalView(normalized)
        }

        onViewChange?.(normalized)
    }

    return (
        <section
            className={[
                'sue-book-grid',
                'sue-v2-book-grid',
                `sue-book-grid--${resolvedView}`,
                className,
            ].filter(Boolean).join(' ')}
            aria-labelledby={
                heading
                    ? headingId
                    : undefined
            }
            aria-label={
                heading
                    ? undefined
                    : 'Book collection'
            }
            aria-busy={isFetching}
        >
            {/* OPTIONAL GRID HEADER */}

            {showHeader && (
                <div className="sue-book-grid-header">

                    <div className="sue-book-grid-header-content">

                        {heading && (
                            <h2
                                id={headingId}
                                className="sue-book-grid-heading"
                            >
                                {heading}
                            </h2>
                        )}

                        {description && (
                            <p className="sue-book-grid-description">
                                {description}
                            </p>
                        )}

                    </div>

                    {isEnabled(
                        resolvedSettings.showViewToggle
                    ) && hasBooks && (
                            <BookGridViewToggle
                                view={resolvedView}
                                onChange={changeView}
                            />
                        )}

                </div>
            )}

            {/* INITIAL LOADING */}

            {showInitialLoading && (
                <BookGridLoading
                    count={
                        resolvedSettings.skeletonCount
                    }
                    columns={columns}
                    view={resolvedView}
                />
            )}

            {/* INITIAL ERROR */}

            {showFatalError && (
                <BookGridError
                    content={errorContent}
                    onRetry={onRetry}
                    isRetrying={isFetching}
                />
            )}

            {/* EMPTY COLLECTION */}

            {showEmptyState && (
                <BookGridEmpty
                    content={emptyContent}
                    hasActiveFilters={
                        hasActiveFilters
                    }
                    onResetFilters={
                        onResetFilters
                    }
                />
            )}

            {/* EXISTING COLLECTION */}

            {hasBooks && (
                <>
                    {isFetching && (
                        <div
                            className="sue-book-grid-refresh-status"
                            role="status"
                        >
                            <RefreshCw
                                className="sue-book-grid-spinner"
                                aria-hidden="true"
                            />

                            Updating books...

                        </div>
                    )}

                    {showRefreshError && (
                        <BookGridRefreshError
                            onRetry={onRetry}
                            isRefreshing={
                                isRefreshing
                            }
                        />
                    )}

                    <ul
                        className={[
                            'sue-book-grid-items',
                            'sue-v2-book-grid-items',
                            `sue-book-grid-items--${resolvedView}`,
                        ].join(' ')}
                        style={{
                            '--book-grid-columns':
                                columns,
                        }}
                    >
                        {normalizedBooks.map((book) => {
                            const identifier =
                                getBookIdentifier(book)

                            const isWishlisted =
                                wishlistSet.has(
                                    identifier
                                )

                            return (
                                <li
                                    key={identifier}
                                    className="sue-book-grid-item"
                                >
                                    <BookCard
                                        book={book}

                                        className={[
                                            'sue-book-grid-card',
                                            `sue-book-grid-card--${resolvedView}`,
                                        ].join(' ')}

                                        showWishlist={
                                            isEnabled(
                                                resolvedSettings.showWishlist
                                            )
                                        }

                                        showCategory={
                                            isEnabled(
                                                resolvedSettings.showCategory
                                            )
                                        }

                                        showPrice={
                                            isEnabled(
                                                resolvedSettings.showPrices
                                            )
                                        }

                                        showAddToCart={
                                            isEnabled(
                                                resolvedSettings.showAddToCart
                                            )
                                        }

                                        isWishlisted={
                                            isWishlisted
                                        }

                                        onAddToCart={
                                            isEnabled(
                                                resolvedSettings.showAddToCart
                                            )
                                                ? onAddToCart
                                                : undefined
                                        }

                                        onToggleWishlist={
                                            onToggleWishlist
                                        }
                                    />
                                </li>
                            )
                        })}
                    </ul>

                    {/* PAGINATION FOOTER */}

                    {normalizedPagination && (
                        <div className="sue-book-grid-footer">

                            {isEnabled(
                                resolvedSettings.showResultSummary
                            ) && (
                                    <BookGridResultSummary
                                        pagination={
                                            normalizedPagination
                                        }
                                        itemCount={
                                            normalizedBooks.length
                                        }
                                    />
                                )}

                            {isEnabled(
                                resolvedSettings.showPagination
                            ) && (
                                    <BookGridPagination
                                        pagination={
                                            normalizedPagination
                                        }
                                        onPageChange={
                                            onPageChange
                                        }
                                        disabled={
                                            isFetching
                                        }
                                    />
                                )}

                        </div>
                    )}

                </>
            )}

        </section>
    )
}

export default BookGrid
