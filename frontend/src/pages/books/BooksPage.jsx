import CinematicBookMotion from '../../components/books/CinematicBookMotion.jsx'

import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react'

import {
    Link,
    useSearchParams,
} from 'react-router-dom'

import {
    ArrowRight,
    AlertCircle,
    BookOpen,
    ChevronRight,
    RefreshCw,
    SlidersHorizontal,
    X,
} from 'lucide-react'

import BookFilters from '../../components/books/BookFilters.jsx'
import BookGrid from '../../components/books/BookGrid.jsx'

import { useCart } from '../../hooks/useCart.js'

import {
    getBooks,
    getBookCategories,
} from '../../services/books.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './BooksPage.css'
import '../../components/books/EditorialBooks.css'

/* =========================================================
   DEFAULT CONFIGURATION
   ========================================================= */

const PAGE_SIZE = 12

const EMPTY_WISHLIST = Object.freeze([])

const DEFAULT_CONTENT = {
    eyebrow: 'The SUE Bookstore',

    heading: 'Books to Inspire Your Journey',

    description:
        'Discover thoughtfully selected books for personal growth, mindfulness, emotional wellbeing and everyday inspiration.',

    showBreadcrumbs: true,
    showHero: true,
    showFilters: true,
    showResultSummary: true,
    showViewToggle: true,
    showWishlist: true,
    showCategory: true,
    showPrices: true,
    showAddToCart: true,

    columns: 3,
    pageSize: PAGE_SIZE,

    emptyHeading: 'No books found',

    emptyDescription:
        'Try adjusting your search or filters to discover more books.',
}

const SORT_OPTIONS = [
    {
        value: 'featured',
        label: 'Featured',
    },
    {
        value: 'newest',
        label: 'Newest Arrivals',
    },
    {
        value: 'bestselling',
        label: 'Best Sellers',
    },
    {
        value: 'price_asc',
        label: 'Price: Low to High',
    },
    {
        value: 'price_desc',
        label: 'Price: High to Low',
    },
    {
        value: 'title_asc',
        label: 'Title: A to Z',
    },
    {
        value: 'title_desc',
        label: 'Title: Z to A',
    },
]

const FILTER_KEYS = [
    'search',
    'category',
    'author',
    'format',
    'language',
    'minPrice',
    'maxPrice',
    'inStock',
    'featured',
    'bestseller',
    'newArrival',
]

const DEFAULT_FILTERS = {
    search: '',
    category: '',
    author: '',
    format: '',
    language: '',
    minPrice: '',
    maxPrice: '',
    inStock: '',
    featured: '',
    bestseller: '',
    newArrival: '',
}

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : ''
}

function normalizePage(value) {
    const page = Number(value)

    return Number.isSafeInteger(page) && page > 0
        ? page
        : 1
}

function normalizePageSize(value) {
    const size = Number(value)

    return Number.isInteger(size)
        ? Math.min(100, Math.max(1, size))
        : PAGE_SIZE
}

function normalizeColumns(value) {
    const columns = Number(value)

    return Number.isInteger(columns)
        ? Math.min(4, Math.max(2, columns))
        : 3
}

function normalizeSort(value) {
    return SORT_OPTIONS.some(
        (option) => option.value === value
    )
        ? value
        : 'featured'
}

function isEnabled(value) {
    return (
        value !== false &&
        value !== 0 &&
        value !== '0' &&
        value !== 'false'
    )
}

function normalizeBoolean(value) {
    if (
        value === true ||
        value === 'true' ||
        value === 1 ||
        value === '1'
    ) {
        return true
    }

    if (
        value === false ||
        value === 'false' ||
        value === 0 ||
        value === '0'
    ) {
        return false
    }

    return undefined
}

function normalizePrice(value) {
    if (
        value === '' ||
        value === null ||
        value === undefined
    ) {
        return undefined
    }

    const price = Number(value)

    return Number.isFinite(price) && price >= 0
        ? price
        : undefined
}

/* =========================================================
   URL QUERY HELPERS
   ========================================================= */

function readFilters(searchParams) {
    const filters = {
        ...DEFAULT_FILTERS,
    }

    FILTER_KEYS.forEach((key) => {
        filters[key] =
            searchParams.get(key) ?? ''
    })

    return filters
}

function serializeFilterValue(value) {
    if (
        value === undefined ||
        value === null ||
        value === ''
    ) {
        return null
    }

    if (typeof value === 'boolean') {
        return String(value)
    }

    return String(value).trim() || null
}

function createBookQuery({
    filters,
    page,
    limit,
    sort,
}) {
    return {
        page,
        limit,
        sort,

        search:
            normalizeText(filters.search) ||
            undefined,

        category:
            normalizeText(filters.category) ||
            undefined,

        author:
            normalizeText(filters.author) ||
            undefined,

        format:
            normalizeText(filters.format) ||
            undefined,

        language:
            normalizeText(filters.language) ||
            undefined,

        minPrice:
            normalizePrice(filters.minPrice),

        maxPrice:
            normalizePrice(filters.maxPrice),

        inStock:
            normalizeBoolean(filters.inStock),

        featured:
            normalizeBoolean(filters.featured),

        bestseller:
            normalizeBoolean(filters.bestseller),

        newArrival:
            normalizeBoolean(filters.newArrival),
    }
}

function countActiveFilters(filters) {
    return FILTER_KEYS.filter((key) => {
        const value = filters[key]

        return (
            value !== undefined &&
            value !== null &&
            value !== ''
        )
    }).length
}

/* =========================================================
   BREADCRUMBS
   ========================================================= */

function BooksBreadcrumbs() {
    return (
        <nav
            className="sue-books-breadcrumbs"
            aria-label="Breadcrumb"
        >
            <Link to="/">
                Home
            </Link>

            <ChevronRight
                size={14}
                aria-hidden="true"
            />

            <span aria-current="page">
                Books
            </span>
        </nav>
    )
}

/* =========================================================
   PAGE HERO
   ========================================================= */

function BooksHero({
    content,
}) {
    return (
        <section className="sue-v2-books-hero">

            <div className="sue-v2-books-hero-copy">

                <div className="sue-books-hero-icon">
                    <BookOpen
                        size={28}
                        strokeWidth={1.4}
                        aria-hidden="true"
                    />
                </div>

                {content.eyebrow && (
                    <span className="sue-books-eyebrow">
                        {content.eyebrow}
                    </span>
                )}

                <h1>
                    {content.heading}
                </h1>

                {content.description && (
                    <p>
                        {content.description}
                    </p>
                )}

            </div>
            <div className="sue-v2-books-hero-photo" aria-hidden="true" />

        </section>
    )
}

/* =========================================================
   ACTIVE FILTERS
   ========================================================= */

function ActiveFilters({
    filters,
    categories,
    onRemove,
    onClear,
}) {
    const activeFilters = FILTER_KEYS
        .filter((key) => (
            filters[key] !== '' &&
            filters[key] !== null &&
            filters[key] !== undefined
        ))
        .map((key) => {
            const value = filters[key]

            let label = String(value)

            switch (key) {
                case 'search':
                    label = `Search: ${value}`
                    break

                case 'category': {
                    const category = categories.find(
                        (item) =>
                            String(item.id) === String(value) ||
                            item.slug === value ||
                            item.name === value
                    )

                    label =
                        category?.name ||
                        String(value)

                    break
                }

                case 'author':
                    label = `Author: ${value}`
                    break

                case 'format':
                    label = `Format: ${value}`
                    break

                case 'language':
                    label = `Language: ${value}`
                    break

                case 'minPrice':
                    label = `From KSh ${value}`
                    break

                case 'maxPrice':
                    label = `Up to KSh ${value}`
                    break

                case 'inStock':
                    label =
                        normalizeBoolean(value)
                            ? 'In Stock'
                            : 'Out of Stock'
                    break

                case 'featured':
                    label =
                        normalizeBoolean(value)
                            ? 'Featured'
                            : 'Not Featured'
                    break

                case 'bestseller':
                    label =
                        normalizeBoolean(value)
                            ? 'Best Sellers'
                            : 'Other Books'
                    break

                case 'newArrival':
                    label =
                        normalizeBoolean(value)
                            ? 'New Arrivals'
                            : 'Previous Arrivals'
                    break

                default:
                    break
            }

            return {
                key,
                label,
            }
        })

    if (!activeFilters.length) {
        return null
    }

    return (
        <div
            className="sue-books-active-filters"
            aria-label="Active filters"
        >
            {activeFilters.map((filter) => (
                <button
                    key={filter.key}
                    type="button"
                    className="sue-books-filter-chip"
                    onClick={() =>
                        onRemove(filter.key)
                    }
                    aria-label={`Remove ${filter.label} filter`}
                >
                    <span>
                        {filter.label}
                    </span>

                    <X
                        size={14}
                        aria-hidden="true"
                    />
                </button>
            ))}

            <button
                type="button"
                className="sue-books-clear-filters"
                onClick={onClear}
            >
                Clear All
            </button>

        </div>
    )
}

/* =========================================================
   CATEGORY LOADING ERROR
   ========================================================= */

function CategoryError({
    onRetry,
}) {
    return (
        <div
            className="sue-books-category-error"
            role="status"
        >
            <AlertCircle
                size={18}
                aria-hidden="true"
            />

            <p>
                Book categories could not be loaded.
            </p>

            <button
                type="button"
                onClick={onRetry}
            >
                Retry
            </button>
        </div>
    )
}

/* =========================================================
   CATALOGUE ERROR
   ========================================================= */

function CatalogueError({
    error,
    onRetry,
}) {
    return (
        <section
            className="sue-books-state"
            role="alert"
        >
            <div className="
                sue-books-state-icon
                sue-books-state-icon--error
            ">
                <AlertCircle
                    size={34}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </div>

            <h2>
                Unable to load books
            </h2>

            <p>
                {error?.message ||
                    'Something went wrong while loading our bookstore.'}
            </p>

            <button
                type="button"
                className="sue-books-primary-button"
                onClick={onRetry}
            >
                <RefreshCw
                    size={17}
                    aria-hidden="true"
                />

                Try Again
            </button>

        </section>
    )
}

/* =========================================================
   EMPTY CATALOGUE
   ========================================================= */

function CatalogueEmpty({
    content,
    hasFilters,
    onClear,
}) {
    return (
        <section className="sue-books-state">

            <div className="sue-books-state-icon">
                <BookOpen
                    size={36}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </div>

            <h2>
                {content.emptyHeading}
            </h2>

            <p>
                {hasFilters
                    ? content.emptyDescription
                    : 'Our book collection is currently being updated. Please check back soon.'}
            </p>

            {hasFilters ? (
                <button
                    type="button"
                    className="sue-books-primary-button"
                    onClick={onClear}
                >
                    Clear Filters

                    <ArrowRight
                        size={17}
                        aria-hidden="true"
                    />
                </button>
            ) : (
                <Link
                    to="/"
                    className="sue-books-primary-button"
                >
                    Return Home

                    <ArrowRight
                        size={17}
                        aria-hidden="true"
                    />
                </Link>
            )}

        </section>
    )
}

/* =========================================================
   MOBILE FILTER DIALOG
   ========================================================= */

function MobileFilters({
    children,
    onClose,
}) {
    const [dialog, setDialog] = useState(null)

    useEffect(() => {
        if (!dialog) {
            return undefined
        }

        dialog.showModal()

        return () => {
            if (dialog.open) {
                dialog.close()
            }
        }
    }, [dialog])

    return (
        <dialog
            ref={setDialog}
            className="sue-books-mobile-filter-dialog"
            aria-labelledby="sue-mobile-filter-heading"
            onCancel={(event) => {
                event.preventDefault()
                onClose()
            }}
            onClick={(event) => {
                if (event.target === event.currentTarget) {
                    onClose()
                }
            }}
        >
            <div className="sue-books-mobile-filter-panel">

                <div className="sue-books-mobile-filter-header">

                    <h2 id="sue-mobile-filter-heading">
                        Filter Books
                    </h2>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close filters"
                    >
                        <X
                            size={23}
                            aria-hidden="true"
                        />
                    </button>

                </div>

                <div className="sue-books-mobile-filter-content">
                    {children}
                </div>

                <div className="sue-books-mobile-filter-footer">

                    <button
                        type="button"
                        className="sue-books-primary-button"
                        onClick={onClose}
                    >
                        View Books

                        <ArrowRight
                            size={18}
                            aria-hidden="true"
                        />
                    </button>

                </div>

            </div>
        </dialog>
    )
}

/* =========================================================
   MAIN BOOKS PAGE
   ========================================================= */

function BooksPage({
    content,
    onAddToCart,
    onToggleWishlist,
    wishlistIds = EMPTY_WISHLIST,
}) {
    const {
        addToCart,
    } = useCart()

    const [
        searchParams,
        setSearchParams,
    ] = useSearchParams()

    const settings = {
        ...DEFAULT_CONTENT,
        ...(content ?? {}),
    }

    const [mobileFiltersOpen, setMobileFiltersOpen] =
        useState(false)

    const [viewMode, setViewMode] =
        useState('grid')

    const [requestVersion, setRequestVersion] =
        useState(0)

    const [categoryVersion, setCategoryVersion] =
        useState(0)

    const [catalogue, setCatalogue] = useState({
        requestKey: null,
        items: [],
        pagination: null,
        error: null,
    })

    const [categoryState, setCategoryState] = useState({
        requestVersion: null,
        items: [],
        error: null,
    })

    /* =====================================================
       URL-DRIVEN FILTER STATE
       ===================================================== */

    const filters = useMemo(
        () => readFilters(searchParams),
        [searchParams]
    )

    const page = normalizePage(
        searchParams.get('page')
    )

    const sort = normalizeSort(
        searchParams.get('sort')
    )

    const limit = normalizePageSize(
        settings.pageSize
    )

    const columns = normalizeColumns(
        settings.columns
    )

    const activeFilterCount =
        countActiveFilters(filters)

    const query = useMemo(
        () => createBookQuery({
            filters,
            page,
            limit,
            sort,
        }),
        [
            filters,
            page,
            limit,
            sort,
        ]
    )

    const requestKey = JSON.stringify({
        query,
        requestVersion,
    })

    const isLoading =
        catalogue.requestKey !== requestKey

    const books = isLoading
        ? []
        : catalogue.items

    const pagination = isLoading
        ? null
        : catalogue.pagination

    const error = isLoading
        ? null
        : catalogue.error

    const categories = categoryState.items

    const isLoadingCategories =
        categoryState.requestVersion !==
        categoryVersion

    /* =====================================================
       LOAD BOOKS
       ===================================================== */

    useEffect(() => {
        const controller = new AbortController()

        let active = true

        async function loadBooks() {
            try {
                const response = await getBooks({
                    ...query,
                    signal: controller.signal,
                })

                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                setCatalogue({
                    requestKey,

                    items: Array.isArray(
                        response?.items
                    )
                        ? response.items
                        : [],

                    pagination:
                        response?.pagination ?? null,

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

                setCatalogue({
                    requestKey,
                    items: [],
                    pagination: null,
                    error: requestError,
                })
            }
        }

        loadBooks()

        return () => {
            active = false

            controller.abort()
        }
    }, [
        query,
        requestKey,
    ])

    /* =====================================================
       LOAD BOOK CATEGORIES
       ===================================================== */

    useEffect(() => {
        const controller = new AbortController()

        let active = true

        async function loadCategories() {
            try {
                const response =
                    await getBookCategories({
                        signal: controller.signal,
                    })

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

                setCategoryState({
                    requestVersion: categoryVersion,
                    items,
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

                setCategoryState((previous) => ({
                    ...previous,
                    requestVersion: categoryVersion,
                    error: requestError,
                }))
            }
        }

        loadCategories()

        return () => {
            active = false

            controller.abort()
        }
    }, [categoryVersion])

    /* =====================================================
       PAGE SEO
       ===================================================== */

    useEffect(() => {
        const previousTitle = document.title

        document.title = filters.search
            ? `Search: ${filters.search} | SUE`
            : 'Books | SUE'

        return () => {
            document.title = previousTitle
        }
    }, [filters.search])

    /* =====================================================
       GLOBAL CART INTEGRATION
       ===================================================== */

    const handleAddToCart = useCallback(
        async (book, quantity = 1) => {
            if (
                typeof onAddToCart === 'function'
            ) {
                return onAddToCart(
                    book,
                    quantity
                )
            }

            return addToCart(
                book,
                quantity
            )
        },
        [
            addToCart,
            onAddToCart,
        ]
    )

    /* =====================================================
       FILTER OPERATIONS
       ===================================================== */

    const handleFilterChange = useCallback(
        (keyOrFilters, value) => {
            const changes =
                typeof keyOrFilters === 'string'
                    ? {
                        [keyOrFilters]: value,
                    }
                    : keyOrFilters

            if (
                !changes ||
                typeof changes !== 'object'
            ) {
                return
            }

            setSearchParams((previous) => {
                const next =
                    new URLSearchParams(previous)

                FILTER_KEYS.forEach((key) => {
                    if (
                        !Object.hasOwn(changes, key)
                    ) {
                        return
                    }

                    const normalized =
                        serializeFilterValue(
                            changes[key]
                        )

                    if (normalized === null) {
                        next.delete(key)
                    } else {
                        next.set(key, normalized)
                    }
                })

                next.delete('page')

                return next
            }, {
                replace: true,
            })
        },
        [setSearchParams]
    )

    const handleRemoveFilter = useCallback(
        (key) => {
            handleFilterChange(key, '')
        },
        [handleFilterChange]
    )

    const handleClearFilters = useCallback(
        () => {
            setSearchParams((previous) => {
                const next =
                    new URLSearchParams(previous)

                FILTER_KEYS.forEach((key) => {
                    next.delete(key)
                })

                next.delete('page')

                return next
            }, {
                replace: true,
            })
        },
        [setSearchParams]
    )

    /* =====================================================
       SORTING
       ===================================================== */

    const handleSortChange = useCallback(
        (value) => {
            const nextSort =
                normalizeSort(value)

            setSearchParams((previous) => {
                const next =
                    new URLSearchParams(previous)

                if (nextSort === 'featured') {
                    next.delete('sort')
                } else {
                    next.set('sort', nextSort)
                }

                next.delete('page')

                return next
            }, {
                replace: true,
            })
        },
        [setSearchParams]
    )

    /* =====================================================
       PAGINATION
       ===================================================== */

    const handlePageChange = useCallback(
        (value) => {
            const nextPage =
                normalizePage(value)

            setSearchParams((previous) => {
                const next =
                    new URLSearchParams(previous)

                if (nextPage === 1) {
                    next.delete('page')
                } else {
                    next.set(
                        'page',
                        String(nextPage)
                    )
                }

                return next
            })

            document
                .getElementById('sue-books-results')
                ?.scrollIntoView({
                    behavior: 'auto',
                    block: 'start',
                })
        },
        [setSearchParams]
    )

    /* =====================================================
       VIEW MODE
       ===================================================== */

    const handleViewChange = useCallback(
        (value) => {
            setViewMode(
                value === 'list'
                    ? 'list'
                    : 'grid'
            )
        },
        []
    )

    /* =====================================================
       RETRY OPERATIONS
       ===================================================== */

    const retryBooks = useCallback(
        () => {
            setRequestVersion(
                (previous) => previous + 1
            )
        },
        []
    )

    const retryCategories = useCallback(
        () => {
            setCategoryVersion(
                (previous) => previous + 1
            )
        },
        []
    )

    /* =====================================================
       CORRECT OUT-OF-RANGE PAGES
       ===================================================== */

    useEffect(() => {
        if (
            isLoading ||
            error ||
            !pagination
        ) {
            return
        }

        const totalPages = Number(
            pagination.totalPages
        )

        if (
            Number.isInteger(totalPages) &&
            totalPages > 0 &&
            page > totalPages
        ) {
            setSearchParams((previous) => {
                const next =
                    new URLSearchParams(previous)

                if (totalPages === 1) {
                    next.delete('page')
                } else {
                    next.set(
                        'page',
                        String(totalPages)
                    )
                }

                return next
            }, {
                replace: true,
            })
        }
    }, [
        isLoading,
        error,
        pagination,
        page,
        setSearchParams,
    ])

    /* =====================================================
       FILTER COMPONENT CONFIGURATION
       ===================================================== */

    const filterProps = {
        filters,

        categories,

        isLoadingOptions: isLoadingCategories,

        onChange: handleFilterChange,

        onFilterChange: handleFilterChange,

        onClear: handleClearFilters,

        onReset: handleClearFilters,

        activeFilterCount,
    }

    const showFilters =
        isEnabled(settings.showFilters)

    const collectionOptions = Array.from(new Map(
        (Array.isArray(categories) ? categories : []).map((option) => {
            const value = typeof option === 'string'
                ? option.trim()
                : normalizeText(option?.value ?? option?.slug ?? option?.name ?? option?.id)
            const label = typeof option === 'string'
                ? value
                : normalizeText(option?.label ?? option?.name ?? option?.title ?? value)
            return [value, label]
        }).filter(([value, label]) => value && label)
    ))

    const totalBooks = Number(
        pagination?.total ?? books.length
    )

    /* =====================================================
       PAGE RENDER
       ===================================================== */

    return (
        <div className="sue-books-page sue-v2-books-page">

            {isEnabled(settings.showBreadcrumbs) && (
                <div className="
                    sue-books-breadcrumb-container
                ">
                    <BooksBreadcrumbs />
                </div>
            )}

            {isEnabled(settings.showHero) ? (
                <BooksHero content={settings} />
            ) : (
                <h1 className="sr-only">
                    Books
                </h1>
            )}

            {showFilters && collectionOptions.length > 0 && (
                <nav className="sue-v2-collection-nav" aria-label="Book categories">
                    <span className="sue-v2-collection-label">Explore the collection</span>
                    <div className="sue-v2-collection-options">
                        <button type="button" aria-pressed={!filters.category}
                            onClick={() => handleFilterChange('category', '')}>All books</button>
                        {collectionOptions.map(([value, label]) => (
                            <button key={value} type="button"
                                aria-pressed={filters.category === value}
                                onClick={() => handleFilterChange('category', value)}>{label}</button>
                        ))}
                    </div>
                </nav>
            )}

            <section className="sue-books-catalogue">

                <div
                    className={[
                        'sue-books-catalogue-container',
                        'sue-v2-catalogue-layout',

                        !showFilters
                            ? 'sue-books-catalogue--full-width'
                            : '',
                    ]
                        .filter(Boolean)
                        .join(' ')}
                >

                    {showFilters && (
                        <aside
                            className="sue-books-sidebar"
                            aria-label="Book filters"
                        >
                            <div className="
                                sue-books-sidebar-heading
                            ">
                                <SlidersHorizontal
                                    size={19}
                                    strokeWidth={1.7}
                                    aria-hidden="true"
                                />

                                <h2>
                                    Filters
                                </h2>

                                {activeFilterCount > 0 && (
                                    <span className="
                                        sue-books-filter-count
                                    ">
                                        {activeFilterCount}
                                    </span>
                                )}

                            </div>

                            {categoryState.error &&
                                !isLoadingCategories && (
                                    <CategoryError
                                        onRetry={
                                            retryCategories
                                        }
                                    />
                                )}

                            <BookFilters
                                {...filterProps}
                            />

                        </aside>
                    )}

                    <div
                        id="sue-books-results"
                        className="sue-books-results"
                    >

                        <div className="
                            sue-books-catalogue-toolbar
                        ">

                            {showFilters && (
                                <button
                                    type="button"
                                    className="
                                        sue-books-mobile-filter-button
                                    "
                                    onClick={() =>
                                        setMobileFiltersOpen(
                                            true
                                        )
                                    }
                                    aria-haspopup="dialog"
                                    aria-expanded={
                                        mobileFiltersOpen
                                    }
                                >
                                    <SlidersHorizontal
                                        size={18}
                                        aria-hidden="true"
                                    />

                                    Filters

                                    {activeFilterCount > 0 && (
                                        <span className="
                                            sue-books-filter-count
                                        ">
                                            {activeFilterCount}
                                        </span>
                                    )}

                                </button>
                            )}

                            {isEnabled(
                                settings.showResultSummary
                            ) && (
                                    <p
                                        className="
                                        sue-books-result-summary
                                    "
                                        aria-live="polite"
                                    >
                                        {isLoading
                                            ? 'Loading books...'
                                            : error
                                                ? 'Books unavailable'
                                                : `${totalBooks} ${totalBooks === 1
                                                    ? 'book'
                                                    : 'books'
                                                } found`}
                                    </p>
                                )}

                            <div className="
                                sue-books-sort-control
                            ">
                                <label
                                    htmlFor="sue-books-sort"
                                >
                                    Sort by:
                                </label>

                                <select
                                    id="sue-books-sort"
                                    value={sort}
                                    onChange={(event) =>
                                        handleSortChange(
                                            event.target.value
                                        )
                                    }
                                >
                                    {SORT_OPTIONS.map(
                                        (option) => (
                                            <option
                                                key={
                                                    option.value
                                                }
                                                value={
                                                    option.value
                                                }
                                            >
                                                {option.label}
                                            </option>
                                        )
                                    )}
                                </select>

                            </div>

                        </div>

                        <ActiveFilters
                            filters={filters}
                            categories={categories}
                            onRemove={handleRemoveFilter}
                            onClear={handleClearFilters}
                        />

                        {error ? (
                            <CatalogueError
                                error={error}
                                onRetry={retryBooks}
                            />
                        ) : !isLoading &&
                            books.length === 0 ? (
                            <CatalogueEmpty
                                content={settings}
                                hasFilters={
                                    activeFilterCount > 0
                                }
                                onClear={
                                    handleClearFilters
                                }
                            />
                        ) : (
                            <BookGrid
                                books={books}

                                isLoading={isLoading}

                                error={error}

                                pagination={pagination}

                                page={page}

                                view={viewMode}

                                onViewChange={
                                    handleViewChange
                                }

                                onPageChange={
                                    handlePageChange
                                }

                                onRetry={retryBooks}

                                onAddToCart={
                                    handleAddToCart
                                }

                                onToggleWishlist={
                                    onToggleWishlist
                                }

                                wishlistIds={wishlistIds}

                                settings={{
                                    columns,

                                    showCategory:
                                        isEnabled(
                                            settings.showCategory
                                        ),

                                    showWishlist:
                                        isEnabled(
                                            settings.showWishlist
                                        ) &&
                                        typeof onToggleWishlist ===
                                        'function',

                                    showPrices:
                                        isEnabled(
                                            settings.showPrices
                                        ),

                                    showAddToCart:
                                        isEnabled(
                                            settings.showAddToCart
                                        ),

                                    showPagination: true,

                                    showViewToggle:
                                        isEnabled(
                                            settings.showViewToggle
                                        ),

                                    showResultSummary: false,

                                    skeletonCount: limit,
                                }}
                            />
                        )}

                    </div>

                </div>

            </section>

            {showFilters && mobileFiltersOpen && (
                <MobileFilters
                    onClose={() =>
                        setMobileFiltersOpen(false)
                    }
                >
                    {categoryState.error &&
                        !isLoadingCategories && (
                            <CategoryError
                                onRetry={retryCategories}
                            />
                        )}

                    <BookFilters
                        {...filterProps}
                    />

                </MobileFilters>
            )}

        </div>
    )
}


export default function BooksPageCinematic(props) {
    return (
        <CinematicBookMotion variant="catalogue">
            <BooksPage {...props} />
        </CinematicBookMotion>
    )
}