
/* =========================================================
   SUE — Books, Wellness & Growth
   Dynamic Book Filters
   File: src/components/books/BookFilters.jsx
   ========================================================= */

import {
    useEffect,
    useId,
    useRef,
    useState,
} from 'react'

import {
    Search,
    SlidersHorizontal,
    ChevronDown,
    X,
    RotateCcw,
    Check,
    CircleAlert,
} from 'lucide-react'

import './BookFilters.css'
import './EditorialBooks.css'

/* =========================================================
   DEFAULT FILTER CONFIGURATION
   ========================================================= */

export const DEFAULT_BOOK_FILTERS = Object.freeze({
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
    sort: 'featured',
})

export const BOOK_SORT_OPTIONS = Object.freeze([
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
        label: 'Best Selling',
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
])

const AVAILABILITY_OPTIONS = [
    {
        value: '',
        label: 'All Books',
    },
    {
        value: 'true',
        label: 'In Stock',
    },
    {
        value: 'false',
        label: 'Out of Stock',
    },
]

const DEFAULT_SETTINGS = {
    showSearch: true,
    showCategories: true,
    showAuthors: true,
    showPrice: true,
    showFormats: true,
    showLanguages: true,
    showAvailability: true,
    showCollections: true,
    showSort: true,
    showCounts: true,
    showActiveFilters: true,
}

const EMPTY_OPTIONS = Object.freeze([])

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeText(value) {
    return value == null
        ? ''
        : String(value).trim()
}

function normalizeBooleanFilter(value) {
    if (
        value === true ||
        value === 'true' ||
        value === 1 ||
        value === '1'
    ) {
        return 'true'
    }

    if (
        value === false ||
        value === 'false' ||
        value === 0 ||
        value === '0'
    ) {
        return 'false'
    }

    return ''
}

export function normalizeBookFilters(filters = {}) {
    const source = filters ?? {}

    const sort = normalizeText(source.sort)

    return {
        search: normalizeText(source.search),

        category: normalizeText(source.category),

        author: normalizeText(source.author),

        format: normalizeText(source.format),

        language: normalizeText(source.language),

        minPrice: normalizeText(source.minPrice),

        maxPrice: normalizeText(source.maxPrice),

        inStock: normalizeBooleanFilter(
            source.inStock
        ),

        featured: normalizeBooleanFilter(
            source.featured
        ),

        bestseller: normalizeBooleanFilter(
            source.bestseller
        ),

        newArrival: normalizeBooleanFilter(
            source.newArrival
        ),

        sort: BOOK_SORT_OPTIONS.some(
            (option) => option.value === sort
        )
            ? sort
            : DEFAULT_BOOK_FILTERS.sort,
    }
}

/* =========================================================
   NORMALIZE DYNAMIC FILTER OPTIONS

   Supports strings and backend objects:

   {
       id: 1,
       name: 'Personal Growth',
       slug: 'personal-growth',
       count: 12
   }
   ========================================================= */

function normalizeOptions(
    options,
    preferredField = 'slug'
) {
    if (!Array.isArray(options)) {
        return EMPTY_OPTIONS
    }

    const seen = new Set()

    return options
        .map((option) => {
            if (typeof option === 'string') {
                const value = option.trim()

                return {
                    value,
                    label: value,
                    count: null,
                }
            }

            if (
                !option ||
                typeof option !== 'object'
            ) {
                return null
            }

            const value = normalizeText(
                option.value ??
                option[preferredField] ??
                option.name ??
                option.id
            )

            const label = normalizeText(
                option.label ??
                option.name ??
                option.title ??
                value
            )

            const rawCount =
                option.count ??
                option.bookCount ??
                option.book_count

            const count = Number(rawCount)

            return {
                value,

                label,

                count:
                    rawCount != null &&
                        Number.isInteger(count) &&
                        count >= 0
                        ? count
                        : null,
            }
        })
        .filter((option) => {
            if (
                !option ||
                !option.value ||
                !option.label ||
                seen.has(option.value)
            ) {
                return false
            }

            seen.add(option.value)

            return true
        })
}

/* =========================================================
   PRICE VALIDATION
   ========================================================= */

export function validateBookPriceRange(
    minPrice,
    maxPrice
) {
    const hasMinimum =
        normalizeText(minPrice) !== ''

    const hasMaximum =
        normalizeText(maxPrice) !== ''

    const minimum = Number(minPrice)

    const maximum = Number(maxPrice)

    if (
        hasMinimum &&
        (
            !Number.isFinite(minimum) ||
            minimum < 0
        )
    ) {
        return 'Enter a valid minimum price.'
    }

    if (
        hasMaximum &&
        (
            !Number.isFinite(maximum) ||
            maximum < 0
        )
    ) {
        return 'Enter a valid maximum price.'
    }

    if (
        hasMinimum &&
        hasMaximum &&
        minimum > maximum
    ) {
        return 'Minimum price cannot exceed maximum price.'
    }

    return ''
}

/* =========================================================
   API QUERY CONVERSION

   Converts UI strings into the types expected by
   books.service.js.
   ========================================================= */

export function buildBookFilterQuery(filters) {
    const normalized = normalizeBookFilters(filters)

    const query = {
        sort: normalized.sort,
    }

    const textFields = [
        'search',
        'category',
        'author',
        'format',
        'language',
    ]

    for (const field of textFields) {
        if (normalized[field]) {
            query[field] = normalized[field]
        }
    }

    const priceError = validateBookPriceRange(
        normalized.minPrice,
        normalized.maxPrice
    )

    if (!priceError) {
        if (normalized.minPrice !== '') {
            query.minPrice = Number(
                normalized.minPrice
            )
        }

        if (normalized.maxPrice !== '') {
            query.maxPrice = Number(
                normalized.maxPrice
            )
        }
    }

    const booleanFields = [
        'inStock',
        'featured',
        'bestseller',
        'newArrival',
    ]

    for (const field of booleanFields) {
        if (normalized[field] !== '') {
            query[field] =
                normalized[field] === 'true'
        }
    }

    return query
}

/* =========================================================
   ACTIVE FILTER COUNT
   ========================================================= */

export function countActiveBookFilters(filters) {
    const normalized = normalizeBookFilters(filters)

    return Object.entries(normalized)
        .filter(([key, value]) => (
            key !== 'sort' &&
            value !== ''
        ))
        .length
}

/* =========================================================
   CURRENCY FORMATTING
   ========================================================= */

function formatPrice(value, currency) {
    try {
        return new Intl.NumberFormat('en-KE', {
            style: 'currency',
            currency,
            maximumFractionDigits: 2,
        }).format(Number(value))
    } catch {
        return `${currency} ${value}`
    }
}

/* =========================================================
   COLLAPSIBLE FILTER GROUP
   ========================================================= */

function FilterGroup({
    title,
    children,
    defaultOpen = true,
}) {
    const contentId = useId()

    const [isOpen, setIsOpen] =
        useState(defaultOpen)

    return (
        <div className="sue-book-filter-group sue-v2-filter-group">

            <button
                type="button"
                className="sue-book-filter-group-toggle"
                aria-expanded={isOpen}
                aria-controls={contentId}
                onClick={() => setIsOpen(
                    (previous) => !previous
                )}
            >
                <span>{title}</span>

                <ChevronDown
                    className={
                        isOpen
                            ? 'sue-book-filter-chevron sue-book-filter-chevron--open'
                            : 'sue-book-filter-chevron'
                    }
                    aria-hidden="true"
                />
            </button>

            <div
                id={contentId}
                className="sue-book-filter-group-content"
                hidden={!isOpen}
            >
                {children}
            </div>

        </div>
    )
}

/* =========================================================
   RADIO FILTER OPTIONS
   ========================================================= */

function FilterOptions({
    options,
    value,
    onChange,
    allLabel,
    showCounts = true,
    disabled = false,
    accessibleLabel,
}) {
    const groupName = useId()

    const resolvedOptions = allLabel
        ? [
            {
                value: '',
                label: allLabel,
                count: null,
            },
            ...options,
        ]
        : options

    return (
        <div
            className="sue-book-filter-options"
            role="radiogroup"
            aria-label={accessibleLabel}
        >
            {resolvedOptions.map((option) => {
                const selected =
                    value === option.value

                return (
                    <label
                        key={option.value}
                        className={[
                            'sue-book-filter-option',

                            selected
                                ? 'sue-book-filter-option--selected'
                                : '',
                        ].filter(Boolean).join(' ')}
                    >
                        <input
                            type="radio"
                            name={groupName}
                            value={option.value}
                            checked={selected}
                            disabled={disabled}
                            onChange={() => onChange(
                                option.value
                            )}
                        />

                        <span
                            className="sue-book-filter-radio"
                            aria-hidden="true"
                        >
                            {selected && <Check />}
                        </span>

                        <span className="sue-book-filter-option-label">
                            {option.label}
                        </span>

                        {showCounts &&
                            option.count !== null && (
                                <span className="sue-book-filter-option-count">
                                    {option.count}
                                </span>
                            )}

                    </label>
                )
            })}
        </div>
    )
}

/* =========================================================
   SEARCH FILTER
   ========================================================= */

function SearchFilter({
    value,
    onChange,
    disabled,
}) {
    const inputId = useId()

    const [draft, setDraft] =
        useState(value)

    const inputRef = useRef(null)

    /*
     * Synchronize when the parent changes the search,
     * including URL navigation and reset operations.
     */

    useEffect(() => {
        const input = inputRef.current

        if (
            input &&
            input !== document.activeElement
        ) {
            input.value = value
        }
    }, [value])

    function submitSearch(event) {
        event.preventDefault()

        onChange(
            normalizeText(
                inputRef.current?.value ?? draft
            )
        )
    }

    function clearSearch() {
        setDraft('')

        if (inputRef.current) {
            inputRef.current.value = ''
            inputRef.current.focus()
        }

        onChange('')
    }

    return (
        <form
            className="sue-book-filter-search"
            onSubmit={submitSearch}
            role="search"
        >
            <label
                htmlFor={inputId}
                className="sr-only"
            >
                Search books
            </label>

            <Search
                className="sue-book-filter-search-icon"
                aria-hidden="true"
            />

            <input
                ref={inputRef}
                id={inputId}
                type="search"
                defaultValue={value}
                placeholder="Search books..."
                maxLength={150}
                disabled={disabled}
                onChange={(event) => setDraft(
                    event.target.value
                )}
            />

            {(draft || value) && (
                <button
                    type="button"
                    className="sue-book-filter-search-clear"
                    aria-label="Clear search"
                    disabled={disabled}
                    onClick={clearSearch}
                >
                    <X aria-hidden="true" />
                </button>
            )}

            <button
                type="submit"
                className="sue-book-filter-search-submit"
                aria-label="Submit book search"
                disabled={disabled}
            >
                <Search aria-hidden="true" />
            </button>

        </form>
    )
}

/* =========================================================
   PRICE RANGE FILTER
   ========================================================= */

function PriceRangeFilter({
    minPrice,
    maxPrice,
    currency,
    priceBounds,
    onApply,
    disabled,
}) {
    const minimumId = useId()
    const maximumId = useId()
    const errorId = useId()

    const [minimum, setMinimum] =
        useState(minPrice)

    const [maximum, setMaximum] =
        useState(maxPrice)

    const [error, setError] =
        useState('')

    function applyPriceRange(event) {
        event.preventDefault()

        const validationError =
            validateBookPriceRange(
                minimum,
                maximum
            )

        setError(validationError)

        if (validationError) {
            return
        }

        onApply({
            minPrice: minimum,
            maxPrice: maximum,
        })
    }

    const lowerBound = priceBounds?.min

    const upperBound = priceBounds?.max

    const hasBounds =
        lowerBound != null &&
        upperBound != null &&
        Number.isFinite(Number(lowerBound)) &&
        Number.isFinite(Number(upperBound)) &&
        Number(lowerBound) >= 0 &&
        Number(upperBound) >= Number(lowerBound)

    return (
        <form
            className="sue-book-filter-price"
            onSubmit={applyPriceRange}
            noValidate
        >
            {hasBounds && (
                <p className="sue-book-filter-price-bounds">
                    {formatPrice(
                        lowerBound,
                        currency
                    )}

                    {' – '}

                    {formatPrice(
                        upperBound,
                        currency
                    )}
                </p>
            )}

            <div className="sue-book-filter-price-fields">

                <div className="sue-book-filter-price-field">

                    <label htmlFor={minimumId}>
                        Minimum
                    </label>

                    <div className="sue-book-filter-price-input">

                        <span>{currency}</span>

                        <input
                            id={minimumId}
                            type="number"
                            min="0"
                            step="0.01"
                            inputMode="decimal"
                            placeholder="0"
                            value={minimum}
                            disabled={disabled}
                            aria-invalid={Boolean(error)}
                            aria-describedby={
                                error
                                    ? errorId
                                    : undefined
                            }
                            onChange={(event) => {
                                setMinimum(
                                    event.target.value
                                )

                                setError('')
                            }}
                        />

                    </div>
                </div>

                <span
                    className="sue-book-filter-price-divider"
                    aria-hidden="true"
                >
                    –
                </span>

                <div className="sue-book-filter-price-field">

                    <label htmlFor={maximumId}>
                        Maximum
                    </label>

                    <div className="sue-book-filter-price-input">

                        <span>{currency}</span>

                        <input
                            id={maximumId}
                            type="number"
                            min="0"
                            step="0.01"
                            inputMode="decimal"
                            placeholder="Any"
                            value={maximum}
                            disabled={disabled}
                            aria-invalid={Boolean(error)}
                            aria-describedby={
                                error
                                    ? errorId
                                    : undefined
                            }
                            onChange={(event) => {
                                setMaximum(
                                    event.target.value
                                )

                                setError('')
                            }}
                        />

                    </div>
                </div>

            </div>

            {error && (
                <p
                    id={errorId}
                    className="sue-book-filter-error"
                    role="alert"
                >
                    <CircleAlert aria-hidden="true" />

                    {error}
                </p>
            )}

            <button
                type="submit"
                className="sue-book-filter-apply"
                disabled={disabled}
            >
                Apply Price
            </button>

        </form>
    )
}

/* =========================================================
   SELECT FILTER
   ========================================================= */

function SelectFilter({
    label,
    options,
    value,
    onChange,
    allLabel,
    disabled,
}) {
    const selectId = useId()

    return (
        <div className="sue-book-filter-select-field">

            <label
                htmlFor={selectId}
                className="sr-only"
            >
                {label}
            </label>

            <div className="sue-book-filter-select-wrapper">

                <select
                    id={selectId}
                    value={value}
                    disabled={disabled}
                    onChange={(event) => onChange(
                        event.target.value
                    )}
                >
                    <option value="">
                        {allLabel}
                    </option>

                    {value &&
                        !options.some(
                            (option) =>
                                option.value === value
                        ) && (
                            <option value={value}>
                                {value}
                            </option>
                        )}

                    {options.map((option) => (
                        <option
                            key={option.value}
                            value={option.value}
                        >
                            {option.label}
                        </option>
                    ))}
                </select>

                <ChevronDown aria-hidden="true" />

            </div>
        </div>
    )
}

/* =========================================================
   COLLECTION CHECKBOX
   ========================================================= */

function CollectionCheckbox({
    label,
    checked,
    onChange,
    disabled,
}) {
    return (
        <label className="sue-book-filter-checkbox-option">

            <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={(event) => onChange(
                    event.target.checked
                )}
            />

            <span
                className="sue-book-filter-checkbox"
                aria-hidden="true"
            >
                {checked && <Check />}
            </span>

            <span>{label}</span>

        </label>
    )
}

/* =========================================================
   ACTIVE FILTER CHIPS
   ========================================================= */

function getOptionLabel(options, value) {
    return options.find(
        (option) => option.value === value
    )?.label ?? value
}

export function ActiveBookFilters({
    filters,
    categories = EMPTY_OPTIONS,
    authors = EMPTY_OPTIONS,
    formats = EMPTY_OPTIONS,
    languages = EMPTY_OPTIONS,
    currency = 'KES',
    onChange,
    onReset,
    disabled = false,
}) {
    const normalized =
        normalizeBookFilters(filters)

    const categoryOptions =
        normalizeOptions(categories)

    const authorOptions =
        normalizeOptions(authors, 'name')

    const formatOptions =
        normalizeOptions(formats, 'name')

    const languageOptions =
        normalizeOptions(languages, 'name')

    const chips = []

    function addChip(key, label) {
        if (normalized[key] !== '') {
            chips.push({
                key,
                label,
            })
        }
    }

    addChip(
        'search',
        `Search: ${normalized.search}`
    )

    addChip(
        'category',
        getOptionLabel(
            categoryOptions,
            normalized.category
        )
    )

    addChip(
        'author',
        getOptionLabel(
            authorOptions,
            normalized.author
        )
    )

    addChip(
        'format',
        getOptionLabel(
            formatOptions,
            normalized.format
        )
    )

    addChip(
        'language',
        getOptionLabel(
            languageOptions,
            normalized.language
        )
    )

    addChip(
        'minPrice',
        `From ${formatPrice(
            normalized.minPrice,
            currency
        )}`
    )

    addChip(
        'maxPrice',
        `Up to ${formatPrice(
            normalized.maxPrice,
            currency
        )}`
    )

    addChip(
        'inStock',
        normalized.inStock === 'true'
            ? 'In Stock'
            : 'Out of Stock'
    )

    addChip(
        'featured',
        normalized.featured === 'true'
            ? 'Featured'
            : 'Not Featured'
    )

    addChip(
        'bestseller',
        normalized.bestseller === 'true'
            ? 'Best Sellers'
            : 'Not Best Sellers'
    )

    addChip(
        'newArrival',
        normalized.newArrival === 'true'
            ? 'New Arrivals'
            : 'Not New Arrivals'
    )

    if (chips.length === 0) {
        return null
    }

    return (
        <div
            className="sue-book-active-filters"
            aria-label="Active book filters"
        >
            {chips.map((chip) => (
                <button
                    key={chip.key}
                    type="button"
                    className="sue-book-filter-chip"
                    disabled={disabled}
                    aria-label={`Remove filter: ${chip.label}`}
                    onClick={() => onChange?.({
                        ...normalized,
                        [chip.key]: '',
                    })}
                >
                    <span>{chip.label}</span>

                    <X aria-hidden="true" />

                </button>
            ))}

            <button
                type="button"
                className="sue-book-filter-clear-all"
                disabled={disabled}
                onClick={() => {
                    if (onReset) {
                        onReset()
                    } else {
                        onChange?.({
                            ...DEFAULT_BOOK_FILTERS,
                        })
                    }
                }}
            >
                Clear All
            </button>

        </div>
    )
}

/* =========================================================
   CATALOGUE TOOLBAR

   Rendered above BookGrid by BooksPage.
   ========================================================= */

export function BookFiltersToolbar({
    sort = 'featured',
    total = null,
    isLoading = false,
    activeFilterCount = 0,
    sortOptions = BOOK_SORT_OPTIONS,
    showSort = true,
    onSortChange,
    onOpenFilters,
    disabled = false,
}) {
    const sortId = useId()

    const options =
        normalizeOptions(sortOptions)

    const hasTotal =
        total != null &&
        Number.isFinite(Number(total)) &&
        Number(total) >= 0

    const resultCount = hasTotal
        ? new Intl.NumberFormat('en-KE')
            .format(Number(total))
        : ''

    return (
        <div className="sue-book-filters-toolbar">

            <div className="sue-book-filters-toolbar-left">

                {typeof onOpenFilters === 'function' && (
                    <button
                        type="button"
                        className="sue-book-filters-mobile-trigger"
                        onClick={onOpenFilters}
                        disabled={disabled}
                    >
                        <SlidersHorizontal
                            aria-hidden="true"
                        />

                        <span>Filters</span>

                        {activeFilterCount > 0 && (
                            <span className="sue-book-filter-count-badge">
                                {activeFilterCount}
                            </span>
                        )}

                    </button>
                )}

                <p
                    className="sue-book-filters-results"
                    role="status"
                >
                    {isLoading
                        ? 'Loading books...'
                        : hasTotal
                            ? `${resultCount} ${Number(total) === 1
                                ? 'book'
                                : 'books'
                            } found`
                            : 'Explore our books'}
                </p>

            </div>

            {showSort && (
                <div className="sue-book-filters-sort">

                    <label htmlFor={sortId}>
                        Sort by:
                    </label>

                    <div className="sue-book-filter-select-wrapper">

                        <select
                            id={sortId}
                            value={sort}
                            disabled={disabled}
                            onChange={(event) =>
                                onSortChange?.(
                                    event.target.value
                                )
                            }
                        >
                            {options.map((option) => (
                                <option
                                    key={option.value}
                                    value={option.value}
                                >
                                    {option.label}
                                </option>
                            ))}
                        </select>

                        <ChevronDown aria-hidden="true" />

                    </div>
                </div>
            )}

        </div>
    )
}

/* =========================================================
   FILTER PANEL CONTENT
   ========================================================= */

function FilterPanel({
    filters,
    settings,
    categories,
    authors,
    formats,
    languages,
    currency,
    priceBounds,
    disabled,
    isLoadingOptions,
    optionsError,
    onRetryOptions,
    onChange,
    onReset,
    onClose,
    mobile = false,
}) {
    const headingId = useId()

    const activeCount =
        countActiveBookFilters(filters)

    function updateFilter(key, value) {
        onChange?.({
            ...filters,
            [key]: value,
        })
    }

    function updateFilters(values) {
        onChange?.({
            ...filters,
            ...values,
        })
    }

    return (
        <div
            className="sue-book-filter-panel sue-v2-filter-panel"
            aria-labelledby={headingId}
        >
            <div className="sue-book-filter-header">

                <div className="sue-book-filter-heading">

                    <SlidersHorizontal
                        aria-hidden="true"
                    />

                    <h2 id={headingId}>
                        Filters
                    </h2>

                    {activeCount > 0 && (
                        <span className="sue-book-filter-count-badge">
                            {activeCount}
                        </span>
                    )}

                </div>

                <div className="sue-book-filter-header-actions">

                    <button
                        type="button"
                        className="sue-book-filter-reset"
                        disabled={
                            disabled ||
                            activeCount === 0
                        }
                        onClick={onReset}
                    >
                        <RotateCcw aria-hidden="true" />

                        <span>Reset</span>

                    </button>

                    {mobile && (
                        <button
                            type="button"
                            className="sue-book-filter-close"
                            aria-label="Close filters"
                            onClick={onClose}
                        >
                            <X aria-hidden="true" />
                        </button>
                    )}

                </div>
            </div>

            <div className="sue-book-filter-body">

                {settings.showSearch && (
                    <FilterGroup title="Search">

                        <SearchFilter
                            key={filters.search}
                            value={filters.search}
                            disabled={disabled}
                            onChange={(value) =>
                                updateFilter(
                                    'search',
                                    value
                                )
                            }
                        />

                    </FilterGroup>
                )}

                {isLoadingOptions && (
                    <p
                        className="sue-book-filter-loading"
                        role="status"
                    >
                        Loading filter options...
                    </p>
                )}

                {optionsError && (
                    <div
                        className="sue-book-filter-options-error"
                        role="status"
                    >
                        <CircleAlert aria-hidden="true" />

                        <p>
                            Some filter options could not
                            be loaded.
                        </p>

                        {onRetryOptions && (
                            <button
                                type="button"
                                onClick={onRetryOptions}
                            >
                                Try Again
                            </button>
                        )}
                    </div>
                )}

                {settings.showCategories &&
                    categories.length > 0 && (
                        <FilterGroup title="Categories">

                            <FilterOptions
                                options={categories}
                                value={filters.category}
                                allLabel="All Categories"
                                accessibleLabel="Book categories"
                                showCounts={
                                    settings.showCounts
                                }
                                disabled={disabled}
                                onChange={(value) =>
                                    updateFilter(
                                        'category',
                                        value
                                    )
                                }
                            />

                        </FilterGroup>
                    )}

                {settings.showPrice && (
                    <FilterGroup title="Price Range">

                        <PriceRangeFilter
                            key={`${filters.minPrice}:${filters.maxPrice}`}
                            minPrice={filters.minPrice}
                            maxPrice={filters.maxPrice}
                            currency={currency}
                            priceBounds={priceBounds}
                            disabled={disabled}
                            onApply={updateFilters}
                        />

                    </FilterGroup>
                )}

                {settings.showAuthors &&
                    authors.length > 0 && (
                        <FilterGroup
                            title="Authors"
                            defaultOpen={false}
                        >
                            <SelectFilter
                                label="Filter by author"
                                options={authors}
                                value={filters.author}
                                allLabel="All Authors"
                                disabled={disabled}
                                onChange={(value) =>
                                    updateFilter(
                                        'author',
                                        value
                                    )
                                }
                            />
                        </FilterGroup>
                    )}

                {settings.showFormats &&
                    formats.length > 0 && (
                        <FilterGroup
                            title="Book Format"
                            defaultOpen={false}
                        >
                            <FilterOptions
                                options={formats}
                                value={filters.format}
                                allLabel="All Formats"
                                accessibleLabel="Book formats"
                                showCounts={
                                    settings.showCounts
                                }
                                disabled={disabled}
                                onChange={(value) =>
                                    updateFilter(
                                        'format',
                                        value
                                    )
                                }
                            />
                        </FilterGroup>
                    )}

                {settings.showLanguages &&
                    languages.length > 0 && (
                        <FilterGroup
                            title="Language"
                            defaultOpen={false}
                        >
                            <FilterOptions
                                options={languages}
                                value={filters.language}
                                allLabel="All Languages"
                                accessibleLabel="Book languages"
                                showCounts={
                                    settings.showCounts
                                }
                                disabled={disabled}
                                onChange={(value) =>
                                    updateFilter(
                                        'language',
                                        value
                                    )
                                }
                            />
                        </FilterGroup>
                    )}

                {settings.showAvailability && (
                    <FilterGroup title="Availability">

                        <FilterOptions
                            options={AVAILABILITY_OPTIONS.map(
                                (option) => ({
                                    ...option,
                                    count: null,
                                })
                            )}
                            value={filters.inStock}
                            accessibleLabel="Book availability"
                            showCounts={false}
                            disabled={disabled}
                            onChange={(value) =>
                                updateFilter(
                                    'inStock',
                                    value
                                )
                            }
                        />

                    </FilterGroup>
                )}

                {settings.showCollections && (
                    <FilterGroup title="Collections">

                        <div className="sue-book-filter-checkboxes">

                            <CollectionCheckbox
                                label="Featured Books"
                                checked={
                                    filters.featured ===
                                    'true'
                                }
                                disabled={disabled}
                                onChange={(checked) =>
                                    updateFilter(
                                        'featured',
                                        checked
                                            ? 'true'
                                            : ''
                                    )
                                }
                            />

                            <CollectionCheckbox
                                label="Best Sellers"
                                checked={
                                    filters.bestseller ===
                                    'true'
                                }
                                disabled={disabled}
                                onChange={(checked) =>
                                    updateFilter(
                                        'bestseller',
                                        checked
                                            ? 'true'
                                            : ''
                                    )
                                }
                            />

                            <CollectionCheckbox
                                label="New Arrivals"
                                checked={
                                    filters.newArrival ===
                                    'true'
                                }
                                disabled={disabled}
                                onChange={(checked) =>
                                    updateFilter(
                                        'newArrival',
                                        checked
                                            ? 'true'
                                            : ''
                                    )
                                }
                            />

                        </div>

                    </FilterGroup>
                )}

            </div>

            {mobile && (
                <div className="sue-book-filter-mobile-footer">

                    <button
                        type="button"
                        className="sue-book-filter-apply"
                        onClick={onClose}
                    >
                        View Results
                    </button>

                </div>
            )}

        </div>
    )
}

/* =========================================================
   MAIN BOOK FILTERS COMPONENT

   Controlled by BooksPage.jsx.

   No direct API calls are made here.
   ========================================================= */

function BookFilters({
    filters = DEFAULT_BOOK_FILTERS,

    categories = EMPTY_OPTIONS,

    authors = EMPTY_OPTIONS,

    formats = EMPTY_OPTIONS,

    languages = EMPTY_OPTIONS,

    priceBounds = null,

    currency = 'KES',

    settings = {},

    isLoadingOptions = false,

    optionsError = false,

    disabled = false,

    mobileOpen = false,

    onChange,

    onReset,

    onRetryOptions,

    onMobileClose,

    className = '',
}) {
    const dialogRef = useRef(null)

    const normalizedFilters =
        normalizeBookFilters(filters)

    const resolvedSettings = {
        ...DEFAULT_SETTINGS,
        ...settings,
    }

    const normalizedCategories =
        normalizeOptions(categories)

    const normalizedAuthors =
        normalizeOptions(authors, 'name')

    const normalizedFormats =
        normalizeOptions(formats, 'name')

    const normalizedLanguages =
        normalizeOptions(languages, 'name')

    /* =====================================================
       MOBILE FILTER DIALOG

       Native dialog handles modal focus containment.
       ===================================================== */

    useEffect(() => {
        const dialog = dialogRef.current

        if (!dialog) {
            return undefined
        }

        if (mobileOpen && !dialog.open) {
            dialog.showModal()
        }

        if (!mobileOpen && dialog.open) {
            dialog.close()
        }

        if (!mobileOpen) {
            return undefined
        }

        const previousOverflow =
            document.body.style.overflow

        document.body.style.overflow = 'hidden'

        return () => {
            document.body.style.overflow =
                previousOverflow
        }
    }, [mobileOpen])

    /* =====================================================
       CLOSE MOBILE FILTERS ON DESKTOP RESIZE
       ===================================================== */

    useEffect(() => {
        if (!mobileOpen) {
            return undefined
        }

        const mediaQuery =
            window.matchMedia('(min-width: 1025px)')

        function handleResize(event) {
            if (event.matches) {
                onMobileClose?.()
            }
        }

        if (mediaQuery.matches) {
            onMobileClose?.()
        }

        mediaQuery.addEventListener(
            'change',
            handleResize
        )

        return () => {
            mediaQuery.removeEventListener(
                'change',
                handleResize
            )
        }
    }, [
        mobileOpen,
        onMobileClose,
    ])

    /* =====================================================
       RESET ALL FILTERS
       ===================================================== */

    function resetFilters() {
        if (typeof onReset === 'function') {
            onReset()

            return
        }

        onChange?.({
            ...DEFAULT_BOOK_FILTERS,
        })
    }

    /* =====================================================
       SHARED PANEL PROPERTIES
       ===================================================== */

    const panelProps = {
        filters: normalizedFilters,

        settings: resolvedSettings,

        categories: normalizedCategories,

        authors: normalizedAuthors,

        formats: normalizedFormats,

        languages: normalizedLanguages,

        currency,

        priceBounds,

        disabled,

        isLoadingOptions,

        optionsError,

        onRetryOptions,

        onChange,

        onReset: resetFilters,
    }

    return (
        <>
            {/* DESKTOP SIDEBAR */}

            <aside
                className={[
                    'sue-book-filters',
                    className,
                ].filter(Boolean).join(' ')}
                aria-label="Book catalogue filters"
            >
                <FilterPanel {...panelProps} />
            </aside>

            {/* MOBILE FILTER DRAWER */}

            <dialog
                ref={dialogRef}
                className="sue-book-filter-dialog"
                aria-label="Filter books"
                onCancel={(event) => {
                    event.preventDefault()

                    onMobileClose?.()
                }}
                onClick={(event) => {
                    if (
                        event.target ===
                        event.currentTarget
                    ) {
                        onMobileClose?.()
                    }
                }}
            >
                <div className="sue-book-filter-dialog-inner">

                    {mobileOpen && (
                        <FilterPanel
                            {...panelProps}
                            mobile
                            onClose={onMobileClose}
                        />
                    )}

                </div>
            </dialog>
        </>
    )
}

export default BookFilters
