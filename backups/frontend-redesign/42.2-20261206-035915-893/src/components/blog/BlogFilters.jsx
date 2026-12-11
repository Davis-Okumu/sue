
import {
    useEffect,
    useId,
    useMemo,
    useState,
} from 'react'

import {
    Search,
    X,
    ChevronDown,
    SlidersHorizontal,
    RotateCcw,
} from 'lucide-react'

import './BlogFilters.css'
import './EditorialJournal.css'

/* =========================================================
   DEFAULT CONFIGURATION
   ========================================================= */

const DEFAULT_FILTERS = {
    search: '',
    category: '',
    author: '',
    publishedWithin: '',
    featured: '',
    minReadingTime: '',
    maxReadingTime: '',
}

const DEFAULT_SETTINGS = {
    showHeading: true,
    showSearch: true,
    showCategories: true,
    showAuthors: true,
    showPublicationPeriod: true,
    showFeatured: true,
    showReadingTime: true,
    showReset: true,
    showCounts: true,

    heading: 'Filter Articles',

    searchPlaceholder: 'Search articles...',
    searchDelay: 350,
}

const DEFAULT_PUBLICATION_PERIODS = [
    {
        value: '',
        label: 'Any time',
    },
    {
        value: '7',
        label: 'Last 7 days',
    },
    {
        value: '30',
        label: 'Last 30 days',
    },
    {
        value: '90',
        label: 'Last 3 months',
    },
    {
        value: '365',
        label: 'Last year',
    },
]

const FEATURED_OPTIONS = [
    {
        value: '',
        label: 'All articles',
    },
    {
        value: 'true',
        label: 'Featured articles',
    },
]

const DEFAULT_READING_TIME_OPTIONS = [
    {
        value: '',
        label: 'Any reading time',
        min: '',
        max: '',
    },
    {
        value: 'short',
        label: 'Under 5 minutes',
        min: '',
        max: '4',
    },
    {
        value: 'medium',
        label: '5–10 minutes',
        min: '5',
        max: '10',
    },
    {
        value: 'long',
        label: 'Over 10 minutes',
        min: '11',
        max: '',
    },
]

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeText(value) {
    if (
        value === null ||
        value === undefined
    ) {
        return ''
    }

    return String(value).trim()
}

function normalizeCount(value) {
    if (
        value === null ||
        value === undefined ||
        value === ''
    ) {
        return null
    }

    const count = Number(value)

    return Number.isInteger(count) && count >= 0
        ? count
        : null
}

function normalizeOptions(options) {
    if (!Array.isArray(options)) {
        return []
    }

    const seen = new Set()

    return options.reduce((result, option) => {
        let value
        let label
        let count = null

        if (typeof option === 'string') {
            value = normalizeText(option)
            label = value
        } else if (
            option &&
            typeof option === 'object'
        ) {
            value = normalizeText(
                option.value ??
                option.slug ??
                option.id ??
                option.publicId
            )

            label = normalizeText(
                option.label ??
                option.name ??
                option.title ??
                option.fullName
            )

            count = normalizeCount(
                option.count ??
                option.articleCount ??
                option.article_count ??
                option.totalArticles
            )
        }

        if (
            !value ||
            !label ||
            seen.has(value)
        ) {
            return result
        }

        seen.add(value)

        result.push({
            value,
            label,
            count,
        })

        return result
    }, [])
}

function normalizeReadingTime(value) {
    if (
        value === '' ||
        value === null ||
        value === undefined
    ) {
        return ''
    }

    const minutes = Number(value)

    return Number.isInteger(minutes) && minutes >= 0
        ? String(minutes)
        : ''
}

function normalizeFilters(filters) {
    const source = filters ?? {}

    return {
        search: normalizeText(source.search),

        category: normalizeText(source.category),

        author: normalizeText(source.author),

        publishedWithin: normalizeText(
            source.publishedWithin
        ),

        featured:
            source.featured === true ||
                source.featured === 'true'
                ? 'true'
                : '',

        minReadingTime: normalizeReadingTime(
            source.minReadingTime
        ),

        maxReadingTime: normalizeReadingTime(
            source.maxReadingTime
        ),
    }
}

function countActiveFilters(filters) {
    return [
        Boolean(filters.search),
        Boolean(filters.category),
        Boolean(filters.author),
        Boolean(filters.publishedWithin),
        Boolean(filters.featured),

        Boolean(
            filters.minReadingTime ||
            filters.maxReadingTime
        ),
    ].filter(Boolean).length
}

/* =========================================================
   FILTER SECTION
   ========================================================= */

function FilterSection({
    title,
    children,
    defaultOpen = true,
    active = false,
}) {
    const sectionId = useId()

    const [isOpen, setIsOpen] =
        useState(defaultOpen)

    return (
        <section className="sue-blog-filter-section sue-v2-journal-filter-section">
            <button
                type="button"
                className="sue-blog-filter-section-heading"
                aria-expanded={isOpen}
                aria-controls={sectionId}
                onClick={() =>
                    setIsOpen((previous) => !previous)
                }
            >
                <span className="sue-blog-filter-section-title">
                    {title}

                    {active && (
                        <span
                            className="sue-blog-filter-active-dot"
                            aria-label="Filter active"
                        />
                    )}
                </span>

                <ChevronDown
                    size={17}
                    strokeWidth={1.8}
                    aria-hidden="true"
                    className={
                        isOpen
                            ? 'is-expanded'
                            : undefined
                    }
                />
            </button>

            <div
                id={sectionId}
                className="sue-blog-filter-section-content"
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
    const inputId = useId()

    const [draft, setDraft] = useState(value)

    const [previousValue, setPreviousValue] =
        useState(value)

    /*
     * Synchronize external changes without remounting
     * the input or losing keyboard focus.
     */

    if (previousValue !== value) {
        setPreviousValue(value)

        if (draft.trim() !== value) {
            setDraft(value)
        }
    }

    const debounceDelay = Number.isFinite(Number(delay))
        ? Math.min(
            2000,
            Math.max(0, Number(delay))
        )
        : 350

    useEffect(() => {
        const nextValue = draft.trim()

        if (nextValue === value) {
            return undefined
        }

        const timeout = window.setTimeout(() => {
            onChange(nextValue)
        }, debounceDelay)

        return () => {
            window.clearTimeout(timeout)
        }
    }, [
        draft,
        value,
        debounceDelay,
        onChange,
    ])

    function handleClear() {
        setDraft('')
        onChange('')
    }

    return (
        <div className="sue-blog-filter-search">
            <label
                htmlFor={inputId}
                className="sue-blog-filter-visually-hidden"
            >
                Search articles
            </label>

            <Search
                size={18}
                strokeWidth={1.7}
                aria-hidden="true"
            />

            <input
                id={inputId}
                type="search"
                value={draft}
                placeholder={placeholder}
                maxLength={150}
                autoComplete="off"
                onChange={(event) =>
                    setDraft(event.target.value)
                }
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        event.preventDefault()
                        onChange(draft.trim())
                    }
                }}
            />

            {draft && (
                <button
                    type="button"
                    aria-label="Clear article search"
                    onClick={handleClear}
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
   RADIO OPTIONS
   ========================================================= */

function RadioOptions({
    options,
    value,
    onChange,
    showCounts = true,
    label,
}) {
    const groupName = useId()

    return (
        <div
            className="sue-blog-filter-options"
            role="group"
            aria-label={label}
        >
            {options.map((option) => (
                <label
                    key={option.value}
                    className={[
                        'sue-blog-filter-option',
                        value === option.value
                            ? 'is-selected'
                            : '',
                    ].filter(Boolean).join(' ')}
                >
                    <input
                        type="radio"
                        name={groupName}
                        value={option.value}
                        checked={value === option.value}
                        onChange={() =>
                            onChange(option.value)
                        }
                    />

                    <span className="sue-blog-filter-option-label">
                        {option.label}
                    </span>

                    {showCounts &&
                        option.count !== null &&
                        option.count !== undefined && (
                            <span className="sue-blog-filter-count">
                                {option.count}
                            </span>
                        )}
                </label>
            ))}
        </div>
    )
}

/* =========================================================
   LOOKUP LOADING STATE
   ========================================================= */

function FilterOptionsSkeleton() {
    return (
        <div
            className="sue-blog-filter-skeleton"
            role="status"
            aria-label="Loading filter options"
        >
            {Array.from(
                { length: 4 },
                (_, index) => (
                    <div
                        key={index}
                        className="sue-blog-filter-skeleton-row"
                        aria-hidden="true"
                    >
                        <span />
                        <span />
                    </div>
                )
            )}
        </div>
    )
}

/* =========================================================
   DYNAMIC LOOKUP FILTER
   ========================================================= */

function LookupFilter({
    options,
    value,
    onChange,
    allLabel,
    emptyLabel,
    isLoading,
    showCounts,
    label,
}) {
    if (isLoading && options.length === 0) {
        return <FilterOptionsSkeleton />
    }

    const availableOptions = [
        {
            value: '',
            label: allLabel,
            count: null,
        },
        ...options,
    ]

    /*
     * Preserve an active URL filter even if the
     * corresponding lookup is temporarily unavailable.
     */

    if (
        value &&
        !availableOptions.some(
            (option) => option.value === value
        )
    ) {
        availableOptions.push({
            value,
            label: value,
            count: null,
        })
    }

    return (
        <>
            <RadioOptions
                options={availableOptions}
                value={value}
                onChange={onChange}
                showCounts={showCounts}
                label={label}
            />

            {!isLoading &&
                options.length === 0 && (
                    <p className="sue-blog-filter-empty-message">
                        {emptyLabel}
                    </p>
                )}
        </>
    )
}

/* =========================================================
   READING TIME FILTER
   ========================================================= */

function ReadingTimeFilter({
    minimum,
    maximum,
    onChange,
}) {
    const selectedOption =
        DEFAULT_READING_TIME_OPTIONS.find(
            (option) =>
                option.min === minimum &&
                option.max === maximum
        )

    const options = DEFAULT_READING_TIME_OPTIONS.map(
        ({ value, label }) => ({
            value,
            label,
        })
    )

    if (!selectedOption) {
        options.push({
            value: 'custom',
            label: 'Custom reading duration',
        })
    }

    function handleChange(value) {
        const option =
            DEFAULT_READING_TIME_OPTIONS.find(
                (item) => item.value === value
            )

        if (!option) {
            return
        }

        onChange({
            minReadingTime: option.min,
            maxReadingTime: option.max,
        })
    }

    return (
        <RadioOptions
            options={options}
            value={selectedOption?.value ?? 'custom'}
            onChange={handleChange}
            showCounts={false}
            label="Article reading duration"
        />
    )
}

/* =========================================================
   MAIN BLOG FILTERS
   ========================================================= */

export default function BlogFilters({
    filters = DEFAULT_FILTERS,

    categories = [],
    authors = [],

    publicationPeriods,

    settings: providedSettings,

    isLoading = false,
    isLoadingCategories,
    isLoadingAuthors,

    onChange,
    onFilterChange,
    onReset,
    onClear,

    className = '',
}) {
    const settings = {
        ...DEFAULT_SETTINGS,
        ...(providedSettings ?? {}),
    }

    const values = normalizeFilters(filters)

    const normalizedCategories = useMemo(
        () => normalizeOptions(categories),
        [categories]
    )

    const normalizedAuthors = useMemo(
        () => normalizeOptions(authors),
        [authors]
    )

    const normalizedPublicationPeriods = useMemo(
        () => {
            if (!Array.isArray(publicationPeriods)) {
                return DEFAULT_PUBLICATION_PERIODS
            }

            return [
                {
                    value: '',
                    label: 'Any time',
                },
                ...normalizeOptions(publicationPeriods),
            ]
        },
        [publicationPeriods]
    )

    const activeFilterCount =
        countActiveFilters(values)

    const changeHandler =
        onFilterChange ?? onChange

    const resetHandler =
        onReset ?? onClear

    function updateFilters(changes) {
        if (typeof changeHandler === 'function') {
            changeHandler(changes)
        }
    }

    function updateFilter(key, value) {
        updateFilters({
            [key]: value,
        })
    }

    function handleReset() {
        if (typeof resetHandler === 'function') {
            resetHandler()
            return
        }

        updateFilters({
            ...DEFAULT_FILTERS,
        })
    }

    const classes = [
        'sue-blog-filters',
        'sue-v2-journal-filters',
        className,
    ].filter(Boolean).join(' ')

    return (
        <aside
            className={classes}
            aria-label="Blog article filters"
        >
            {settings.showHeading !== false && (
                <div className="sue-blog-filters-header">
                    <div className="sue-blog-filters-heading">
                        <SlidersHorizontal
                            size={19}
                            strokeWidth={1.7}
                            aria-hidden="true"
                        />

                        <h2>{settings.heading}</h2>

                        {activeFilterCount > 0 && (
                            <span
                                className="sue-blog-filter-active-count"
                                aria-label={`${activeFilterCount} active filters`}
                            >
                                {activeFilterCount}
                            </span>
                        )}
                    </div>

                    {settings.showReset !== false &&
                        activeFilterCount > 0 && (
                            <button
                                type="button"
                                className="sue-blog-filter-reset-link"
                                onClick={handleReset}
                            >
                                Reset
                            </button>
                        )}
                </div>
            )}

            {settings.showSearch !== false && (
                <div className="sue-blog-filter-search-section">
                    <SearchFilter
                        value={values.search}
                        placeholder={
                            settings.searchPlaceholder
                        }
                        delay={settings.searchDelay}
                        onChange={(value) =>
                            updateFilter('search', value)
                        }
                    />
                </div>
            )}

            {settings.showCategories !== false && (
                <FilterSection
                    title="Categories"
                    active={Boolean(values.category)}
                >
                    <LookupFilter
                        options={normalizedCategories}
                        value={values.category}
                        onChange={(value) =>
                            updateFilter('category', value)
                        }
                        allLabel="All categories"
                        emptyLabel="No categories available."
                        isLoading={
                            isLoadingCategories ??
                            isLoading
                        }
                        showCounts={settings.showCounts}
                        label="Article categories"
                    />
                </FilterSection>
            )}

            {settings.showAuthors !== false && (
                <FilterSection
                    title="Authors"
                    active={Boolean(values.author)}
                    defaultOpen={false}
                >
                    <LookupFilter
                        options={normalizedAuthors}
                        value={values.author}
                        onChange={(value) =>
                            updateFilter('author', value)
                        }
                        allLabel="All authors"
                        emptyLabel="No authors available."
                        isLoading={
                            isLoadingAuthors ??
                            isLoading
                        }
                        showCounts={settings.showCounts}
                        label="Article authors"
                    />
                </FilterSection>
            )}

            {settings.showPublicationPeriod !== false && (
                <FilterSection
                    title="Publication Date"
                    active={
                        Boolean(values.publishedWithin)
                    }
                >
                    <RadioOptions
                        options={
                            normalizedPublicationPeriods
                        }
                        value={values.publishedWithin}
                        onChange={(value) =>
                            updateFilter(
                                'publishedWithin',
                                value
                            )
                        }
                        showCounts={false}
                        label="Publication period"
                    />
                </FilterSection>
            )}

            {settings.showReadingTime !== false && (
                <FilterSection
                    title="Reading Time"
                    active={
                        Boolean(
                            values.minReadingTime ||
                            values.maxReadingTime
                        )
                    }
                    defaultOpen={false}
                >
                    <ReadingTimeFilter
                        minimum={values.minReadingTime}
                        maximum={values.maxReadingTime}
                        onChange={updateFilters}
                    />
                </FilterSection>
            )}

            {settings.showFeatured !== false && (
                <FilterSection
                    title="Article Type"
                    active={Boolean(values.featured)}
                >
                    <RadioOptions
                        options={FEATURED_OPTIONS}
                        value={values.featured}
                        onChange={(value) =>
                            updateFilter('featured', value)
                        }
                        showCounts={false}
                        label="Article type"
                    />
                </FilterSection>
            )}

            {settings.showReset !== false && (
                <div className="sue-blog-filter-footer">
                    <button
                        type="button"
                        className="sue-blog-filter-reset-button"
                        disabled={activeFilterCount === 0}
                        onClick={handleReset}
                    >
                        <RotateCcw
                            size={16}
                            strokeWidth={1.7}
                            aria-hidden="true"
                        />

                        Clear All Filters
                    </button>
                </div>
            )}
        </aside>
    )
}
