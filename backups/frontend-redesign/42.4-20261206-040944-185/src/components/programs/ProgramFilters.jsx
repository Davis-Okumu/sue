
import {
    useEffect,
    useId,
    useState,
} from 'react'

import {
    Search,
    X,
    ChevronDown,
    SlidersHorizontal,
    RotateCcw,
} from 'lucide-react'

import './ProgramFilters.css'
import './EditorialPrograms.css'

const EMPTY_ARRAY = Object.freeze([])

const DEFAULT_FILTERS = {
    search: '',
    category: '',
    deliveryFormat: '',
    registrationOpen: '',
    free: '',
    upcoming: '',
    minPrice: '',
    maxPrice: '',
}

const DEFAULT_SETTINGS = {
    showSearch: true,
    showCategories: true,
    showDeliveryFormats: true,
    showRegistrationStatus: true,
    showPricing: true,
    showPriceRange: true,
    showUpcoming: true,
    showReset: true,
    searchPlaceholder: 'Search programs...',
    searchDelay: 350,
}

const REGISTRATION_OPTIONS = [
    {
        value: '',
        label: 'All programs',
    },
    {
        value: 'true',
        label: 'Registration open',
    },
    {
        value: 'false',
        label: 'Registration closed',
    },
]

const PRICE_OPTIONS = [
    {
        value: '',
        label: 'All programs',
    },
    {
        value: 'true',
        label: 'Free programs',
    },
    {
        value: 'false',
        label: 'Paid programs',
    },
]

function normalizeText(value) {
    if (
        value === null ||
        value === undefined
    ) {
        return ''
    }

    return String(value).trim()
}

function normalizeOptions(items) {
    if (!Array.isArray(items)) {
        return []
    }

    const seen = new Set()

    return items
        .map((item) => {
            if (typeof item === 'string') {
                return {
                    value: item,
                    label: item,
                }
            }

            return {
                value: normalizeText(
                    item?.value ??
                    item?.slug ??
                    item?.id
                ),

                label: normalizeText(
                    item?.label ??
                    item?.name ??
                    item?.title
                ),

                count: item?.count ??
                    item?.programCount ??
                    null,
            }
        })
        .filter((item) => {
            if (
                !item.value ||
                !item.label ||
                seen.has(item.value)
            ) {
                return false
            }

            seen.add(item.value)

            return true
        })
}

function isEnabled(value) {
    return ![
        false,
        0,
        '0',
        'false',
    ].includes(value)
}

function countActiveFilters(filters) {
    return Object.keys(DEFAULT_FILTERS)
        .filter((key) => (
            filters[key] !== '' &&
            filters[key] !== null &&
            filters[key] !== undefined
        ))
        .length
}

/* =========================================================
   COLLAPSIBLE FILTER SECTION
   ========================================================= */

function FilterSection({
    title,
    children,
    defaultOpen = true,
}) {
    const id = useId()

    const [isOpen, setIsOpen] =
        useState(defaultOpen)

    return (
        <section className="sue-program-filter-section sue-v2-program-filter-section">

            <button
                type="button"
                className="sue-program-filter-section-heading"
                aria-expanded={isOpen}
                aria-controls={id}
                onClick={() =>
                    setIsOpen((previous) => !previous)
                }
            >
                <span>{title}</span>

                <ChevronDown
                    size={17}
                    className={
                        isOpen
                            ? 'is-expanded'
                            : ''
                    }
                    aria-hidden="true"
                />
            </button>

            <div
                id={id}
                className="sue-program-filter-section-content"
                hidden={!isOpen}
            >
                {children}
            </div>

        </section>
    )
}

/* =========================================================
   SEARCH FILTER
   ========================================================= */

function SearchFilter({
    value,
    placeholder,
    delay,
    onChange,
}) {
    const id = useId()

    const [draft, setDraft] =
        useState(value)

    useEffect(() => {
        if (draft === value) {
            return undefined
        }

        const timeout = setTimeout(() => {
            onChange(draft.trim())
        }, delay)

        return () => {
            clearTimeout(timeout)
        }
    }, [
        draft,
        value,
        delay,
        onChange,
    ])

    return (
        <div className="sue-program-filter-search">

            <label
                htmlFor={id}
                className="sr-only"
            >
                Search wellness programs
            </label>

            <Search
                size={18}
                aria-hidden="true"
            />

            <input
                id={id}
                type="search"
                value={draft}
                placeholder={placeholder}
                onChange={(event) =>
                    setDraft(event.target.value)
                }
                autoComplete="off"
            />

            {draft && (
                <button
                    type="button"
                    onClick={() => {
                        setDraft('')
                        onChange('')
                    }}
                    aria-label="Clear program search"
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
   RADIO FILTER OPTIONS
   ========================================================= */

function RadioOptions({
    name,
    options,
    value,
    onChange,
    disabled = false,
}) {
    const groupId = useId()

    return (
        <div className="sue-program-filter-options">

            {options.map((option, index) => {
                const id = `${groupId}-${index}`

                return (
                    <label
                        key={option.value}
                        htmlFor={id}
                        className="sue-program-filter-option"
                    >
                        <input
                            id={id}
                            type="radio"
                            name={`${groupId}-${name}`}
                            value={option.value}
                            checked={
                                String(value ?? '') ===
                                option.value
                            }
                            disabled={disabled}
                            onChange={() =>
                                onChange(option.value)
                            }
                        />

                        <span className="sue-program-filter-option-label">
                            {option.label}
                        </span>

                        {option.count !== null &&
                            option.count !== undefined && (
                                <span className="sue-program-filter-option-count">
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
   PRICE RANGE
   ========================================================= */

function PriceRange({
    minPrice,
    maxPrice,
    currency,
    onChange,
}) {
    const minId = useId()
    const maxId = useId()

    const [minimum, setMinimum] =
        useState(minPrice ?? '')

    const [maximum, setMaximum] =
        useState(maxPrice ?? '')

    const [error, setError] =
        useState('')

    function handleSubmit(event) {
        event.preventDefault()

        const min = minimum === ''
            ? null
            : Number(minimum)

        const max = maximum === ''
            ? null
            : Number(maximum)

        if (
            (min !== null &&
                (!Number.isFinite(min) || min < 0)) ||
            (max !== null &&
                (!Number.isFinite(max) || max < 0))
        ) {
            setError('Enter a valid price range.')
            return
        }

        if (
            min !== null &&
            max !== null &&
            min > max
        ) {
            setError(
                'Minimum price cannot exceed maximum price.'
            )

            return
        }

        setError('')

        onChange({
            minPrice: minimum,
            maxPrice: maximum,
        })
    }

    return (
        <form
            className="sue-program-filter-price-form"
            onSubmit={handleSubmit}
        >
            <div className="sue-program-filter-price-grid">

                <div className="sue-program-filter-field">

                    <label htmlFor={minId}>
                        Minimum
                    </label>

                    <div className="sue-program-filter-price-input">

                        <span>{currency}</span>

                        <input
                            id={minId}
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="0"
                            value={minimum}
                            onChange={(event) => {
                                setMinimum(
                                    event.target.value
                                )

                                setError('')
                            }}
                        />

                    </div>

                </div>

                <div className="sue-program-filter-field">

                    <label htmlFor={maxId}>
                        Maximum
                    </label>

                    <div className="sue-program-filter-price-input">

                        <span>{currency}</span>

                        <input
                            id={maxId}
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="Any"
                            value={maximum}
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
                    className="sue-program-filter-error"
                    role="alert"
                >
                    {error}
                </p>
            )}

            <button
                type="submit"
                className="sue-program-filter-apply"
            >
                Apply Price Range
            </button>

        </form>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function FilterSkeleton() {
    return (
        <div
            className="sue-program-filter-skeleton"
            aria-busy="true"
            aria-label="Loading filter options"
        >
            {Array.from(
                { length: 4 },
                (_, index) => (
                    <div key={index}>
                        <span />
                        <span />
                    </div>
                )
            )}
        </div>
    )
}

/* =========================================================
   MAIN PROGRAM FILTERS
   ========================================================= */

export default function ProgramFilters({
    filters = DEFAULT_FILTERS,
    categories = EMPTY_ARRAY,
    deliveryFormats = EMPTY_ARRAY,
    settings: providedSettings,
    currency = 'KSh',
    isLoading = false,
    onChange,
    onFilterChange,
    onReset,
    onClear,
    className = '',
}) {
    const upcomingId = useId()

    const settings = {
        ...DEFAULT_SETTINGS,
        ...(providedSettings ?? {}),
    }

    const values = {
        ...DEFAULT_FILTERS,
        ...filters,
    }

    const categoryOptions = [
        {
            value: '',
            label: 'All categories',
        },
        ...normalizeOptions(categories),
    ]

    const formatOptions = [
        {
            value: '',
            label: 'All formats',
        },
        ...normalizeOptions(deliveryFormats),
    ]

    const activeCount =
        countActiveFilters(values)

    const searchDelay = Math.min(
        2000,
        Math.max(
            0,
            Number(settings.searchDelay) || 0
        )
    )

    const changeHandler =
        onFilterChange ?? onChange

    function updateFilter(key, value) {
        if (
            typeof changeHandler === 'function'
        ) {
            changeHandler({
                [key]: value,
            })
        }
    }

    function updateFilters(changes) {
        if (
            typeof changeHandler === 'function'
        ) {
            changeHandler(changes)
        }
    }

    function resetFilters() {
        const resetHandler =
            onReset ?? onClear

        if (
            typeof resetHandler === 'function'
        ) {
            resetHandler()
            return
        }

        updateFilters({
            ...DEFAULT_FILTERS,
        })
    }

    return (
        <div
            className={[
                'sue-program-filters',
                'sue-v2-program-filters',
                className,
            ].filter(Boolean).join(' ')}
        >
            <div className="sue-program-filter-header">

                <div className="sue-program-filter-title">

                    <SlidersHorizontal
                        size={19}
                        strokeWidth={1.7}
                        aria-hidden="true"
                    />

                    <h2>Filters</h2>

                    {activeCount > 0 && (
                        <span className="sue-program-filter-count">
                            {activeCount}
                        </span>
                    )}

                </div>

                {isEnabled(settings.showReset) &&
                    activeCount > 0 && (
                        <button
                            type="button"
                            className="sue-program-filter-reset"
                            onClick={resetFilters}
                        >
                            <RotateCcw
                                size={13}
                                aria-hidden="true"
                            />

                            Reset
                        </button>
                    )}

            </div>

            {isEnabled(settings.showSearch) && (
                <SearchFilter
                    key={String(values.search)}
                    value={String(values.search ?? '')}
                    placeholder={
                        settings.searchPlaceholder
                    }
                    delay={searchDelay}
                    onChange={(value) =>
                        updateFilter('search', value)
                    }
                />
            )}

            {isEnabled(settings.showCategories) && (
                <FilterSection title="Categories">

                    {isLoading ? (
                        <FilterSkeleton />
                    ) : (
                        <RadioOptions
                            name="category"
                            options={categoryOptions}
                            value={values.category}
                            onChange={(value) =>
                                updateFilter(
                                    'category',
                                    value
                                )
                            }
                        />
                    )}

                </FilterSection>
            )}

            {isEnabled(settings.showDeliveryFormats) && (
                <FilterSection title="Delivery Format">

                    {isLoading ? (
                        <FilterSkeleton />
                    ) : (
                        <RadioOptions
                            name="deliveryFormat"
                            options={formatOptions}
                            value={values.deliveryFormat}
                            onChange={(value) =>
                                updateFilter(
                                    'deliveryFormat',
                                    value
                                )
                            }
                        />
                    )}

                </FilterSection>
            )}

            {isEnabled(
                settings.showRegistrationStatus
            ) && (
                    <FilterSection title="Registration">

                        <RadioOptions
                            name="registrationOpen"
                            options={REGISTRATION_OPTIONS}
                            value={values.registrationOpen}
                            onChange={(value) =>
                                updateFilter(
                                    'registrationOpen',
                                    value
                                )
                            }
                        />

                    </FilterSection>
                )}

            {isEnabled(settings.showPricing) && (
                <FilterSection title="Pricing">

                    <RadioOptions
                        name="free"
                        options={PRICE_OPTIONS}
                        value={values.free}
                        onChange={(value) =>
                            updateFilter('free', value)
                        }
                    />

                </FilterSection>
            )}

            {isEnabled(settings.showPriceRange) && (
                <FilterSection
                    title="Price Range"
                    defaultOpen={false}
                >
                    <PriceRange
                        key={`${values.minPrice}-${values.maxPrice}`}
                        minPrice={values.minPrice}
                        maxPrice={values.maxPrice}
                        currency={currency}
                        onChange={updateFilters}
                    />

                </FilterSection>
            )}

            {isEnabled(settings.showUpcoming) && (
                <FilterSection title="Schedule">

                    <label
                        htmlFor={upcomingId}
                        className="sue-program-filter-option"
                    >
                        <input
                            id={upcomingId}
                            type="checkbox"
                            checked={
                                String(values.upcoming) ===
                                'true'
                            }
                            onChange={(event) =>
                                updateFilter(
                                    'upcoming',
                                    event.target.checked
                                        ? 'true'
                                        : ''
                                )
                            }
                        />

                        <span className="sue-program-filter-option-label">
                            Upcoming programs only
                        </span>

                    </label>

                </FilterSection>
            )}

        </div>
    )
}
