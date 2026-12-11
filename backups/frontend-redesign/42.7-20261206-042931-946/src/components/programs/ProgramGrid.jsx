
import {
    useId,
    useState,
} from 'react'

import {
    ArrowLeft,
    ArrowRight,
    ChevronLeft,
    ChevronRight,
    CircleAlert,
    Grid2X2,
    LayoutList,
    Leaf,
    RefreshCw,
    SlidersHorizontal,
} from 'lucide-react'

import ProgramCard from './ProgramCard.jsx'

import './ProgramGrid.css'
import './EditorialPrograms.css'

/* =========================================================
   DEFAULT CONFIGURATION
   ========================================================= */

const EMPTY_ARRAY = Object.freeze([])

const DEFAULT_SETTINGS = {
    columns: 3,
    showToolbar: true,
    showResultSummary: true,
    showSorting: true,
    showViewToggle: true,
    showPagination: true,
    showMobileFilters: true,

    showPrice: true,
    showCategory: true,
    showDate: true,
    showAvailability: true,
    showRegistration: true,

    skeletonCount: 6,

    emptyHeading: 'No Programs Found',

    emptyDescription:
        'We could not find any programs matching your selection. Try adjusting your filters.',

    emptyActionLabel: 'Clear Filters',

    errorHeading: 'Unable to Load Programs',

    errorDescription:
        'Something went wrong while loading the available programs.',
}

const DEFAULT_SORT_OPTIONS = [
    {
        value: 'featured',
        label: 'Featured',
    },
    {
        value: 'newest',
        label: 'Newest First',
    },
    {
        value: 'upcoming',
        label: 'Upcoming Programs',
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
        label: 'Name: A–Z',
    },
    {
        value: 'title_desc',
        label: 'Name: Z–A',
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

function normalizeInteger(
    value,
    fallback,
    minimum = 0,
    maximum = Number.MAX_SAFE_INTEGER
) {
    if (
        value === null ||
        value === undefined ||
        value === '' ||
        typeof value === 'boolean'
    ) {
        return fallback
    }

    const number = Number(value)

    if (!Number.isFinite(number)) {
        return fallback
    }

    return Math.min(
        maximum,
        Math.max(
            minimum,
            Math.floor(number)
        )
    )
}

function isEnabled(value) {
    return ![
        false,
        0,
        '0',
        'false',
    ].includes(value)
}

function normalizeView(value) {
    return value === 'list'
        ? 'list'
        : 'grid'
}

/* =========================================================
   PROGRAM NORMALIZATION
   ========================================================= */

function normalizePrograms(programs) {
    if (!Array.isArray(programs)) {
        return []
    }

    const seen = new Set()

    return programs.filter((program) => {
        if (
            !program ||
            typeof program !== 'object'
        ) {
            return false
        }

        const identifier = normalizeText(
            program.id ??
            program.publicId ??
            program.public_id ??
            program.slug
        )

        const title = normalizeText(
            program.title ??
            program.name
        )

        if (
            !identifier ||
            !title ||
            seen.has(identifier)
        ) {
            return false
        }

        seen.add(identifier)

        return true
    })
}

function getProgramKey(program) {
    return normalizeText(
        program.id ??
        program.publicId ??
        program.public_id ??
        program.slug
    )
}

/* =========================================================
   SORT OPTIONS
   ========================================================= */

function normalizeSortOptions(options) {
    if (!Array.isArray(options)) {
        return DEFAULT_SORT_OPTIONS
    }

    const seen = new Set()

    const normalized = options
        .map((option) => ({
            value: normalizeText(
                option?.value
            ),

            label: normalizeText(
                option?.label
            ),
        }))
        .filter((option) => {
            if (
                !option.value ||
                !option.label ||
                seen.has(option.value)
            ) {
                return false
            }

            seen.add(option.value)

            return true
        })

    return normalized.length
        ? normalized
        : DEFAULT_SORT_OPTIONS
}

/* =========================================================
   PAGINATION NORMALIZATION
   ========================================================= */

function normalizePagination(
    pagination,
    itemCount
) {
    const limit = normalizeInteger(
        pagination?.limit ??
        pagination?.pageSize,
        itemCount || 9,
        1
    )

    const total = normalizeInteger(
        pagination?.total ??
        pagination?.totalItems,
        itemCount,
        0
    )

    const totalPages = normalizeInteger(
        pagination?.totalPages ??
        pagination?.total_pages,
        Math.ceil(total / limit),
        0
    )

    const page = normalizeInteger(
        pagination?.page ??
        pagination?.currentPage,
        1,
        1,
        Math.max(1, totalPages)
    )

    return {
        page,
        limit,
        total,
        totalPages,

        hasNextPage:
            page < totalPages,

        hasPreviousPage:
            page > 1,

        start:
            itemCount > 0
                ? (page - 1) * limit + 1
                : 0,

        end:
            itemCount > 0
                ? Math.min(
                    total,
                    (page - 1) * limit +
                    itemCount
                )
                : 0,
    }
}

/* =========================================================
   PAGINATION PAGE NUMBERS
   ========================================================= */

function getPaginationItems(
    currentPage,
    totalPages
) {
    if (totalPages <= 7) {
        return Array.from(
            { length: totalPages },
            (_, index) => index + 1
        )
    }

    const pages = new Set([
        1,
        totalPages,
        currentPage - 1,
        currentPage,
        currentPage + 1,
    ])

    if (currentPage <= 4) {
        pages.add(2)
        pages.add(3)
        pages.add(4)
        pages.add(5)
    }

    if (currentPage >= totalPages - 3) {
        pages.add(totalPages - 4)
        pages.add(totalPages - 3)
        pages.add(totalPages - 2)
        pages.add(totalPages - 1)
    }

    const sortedPages = [...pages]
        .filter((page) => (
            page >= 1 &&
            page <= totalPages
        ))
        .sort((first, second) =>
            first - second
        )

    const result = []

    sortedPages.forEach((page, index) => {
        const previous =
            sortedPages[index - 1]

        if (
            index > 0 &&
            page - previous > 1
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
   RESULT SUMMARY
   ========================================================= */

function ResultSummary({
    pagination,
    itemCount,
    isLoading,
    isRefreshing,
}) {
    if (isLoading) {
        return (
            <p
                className="sue-program-grid-result-summary"
                role="status"
            >
                Loading programs...
            </p>
        )
    }

    if (!pagination.total) {
        return (
            <p
                className="sue-program-grid-result-summary"
                role="status"
            >
                No programs found
            </p>
        )
    }

    if (!itemCount) {
        return (
            <p
                className="sue-program-grid-result-summary"
                role="status"
            >
                {pagination.total} programs found
            </p>
        )
    }

    return (
        <p
            className="sue-program-grid-result-summary"
            role="status"
        >
            Showing{' '}

            <strong>
                {pagination.start}
                {'–'}
                {pagination.end}
            </strong>

            {' '}of{' '}

            <strong>
                {pagination.total}
            </strong>

            {' '}

            {pagination.total === 1
                ? 'program'
                : 'programs'}

            {isRefreshing && (
                <span className="sue-program-grid-updating">
                    Updating...
                </span>
            )}
        </p>
    )
}

/* =========================================================
   SORT CONTROL
   ========================================================= */

function SortControl({
    value,
    options,
    disabled,
    onChange,
}) {
    const id = useId()

    return (
        <div className="sue-program-grid-sort">

            <label htmlFor={id}>
                Sort by:
            </label>

            <select
                id={id}
                value={value}
                disabled={disabled}
                onChange={(event) =>
                    onChange?.(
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

        </div>
    )
}

/* =========================================================
   GRID AND LIST VIEW TOGGLE
   ========================================================= */

function ViewToggle({
    value,
    onChange,
}) {
    return (
        <div
            className="sue-program-grid-view-toggle"
            role="group"
            aria-label="Program display layout"
        >
            <button
                type="button"
                className={
                    value === 'grid'
                        ? 'is-active'
                        : ''
                }
                aria-label="Grid view"
                aria-pressed={value === 'grid'}
                onClick={() =>
                    onChange('grid')
                }
            >
                <Grid2X2
                    size={18}
                    strokeWidth={1.7}
                    aria-hidden="true"
                />
            </button>

            <button
                type="button"
                className={
                    value === 'list'
                        ? 'is-active'
                        : ''
                }
                aria-label="List view"
                aria-pressed={value === 'list'}
                onClick={() =>
                    onChange('list')
                }
            >
                <LayoutList
                    size={19}
                    strokeWidth={1.7}
                    aria-hidden="true"
                />
            </button>

        </div>
    )
}

/* =========================================================
   PROGRAM GRID TOOLBAR
   ========================================================= */

function ProgramGridToolbar({
    settings,
    pagination,
    itemCount,
    sort,
    sortOptions,
    view,
    activeFilterCount,
    isLoading,
    isRefreshing,
    onSortChange,
    onViewChange,
    onOpenFilters,
}) {
    return (
        <div className="sue-program-grid-toolbar">

            <div className="sue-program-grid-toolbar-start">

                {isEnabled(
                    settings.showMobileFilters
                ) &&
                    typeof onOpenFilters ===
                    'function' && (
                        <button
                            type="button"
                            className="sue-program-grid-mobile-filters"
                            onClick={onOpenFilters}
                        >
                            <SlidersHorizontal
                                size={17}
                                aria-hidden="true"
                            />

                            Filters

                            {activeFilterCount > 0 && (
                                <span>
                                    {activeFilterCount}
                                </span>
                            )}

                        </button>
                    )}

                {isEnabled(
                    settings.showResultSummary
                ) && (
                        <ResultSummary
                            pagination={pagination}
                            itemCount={itemCount}
                            isLoading={isLoading}
                            isRefreshing={isRefreshing}
                        />
                    )}

            </div>

            <div className="sue-program-grid-toolbar-end">

                {isEnabled(
                    settings.showSorting
                ) &&
                    typeof onSortChange ===
                    'function' && (
                        <SortControl
                            value={sort}
                            options={sortOptions}
                            disabled={isLoading}
                            onChange={onSortChange}
                        />
                    )}

                {isEnabled(
                    settings.showViewToggle
                ) && (
                        <ViewToggle
                            value={view}
                            onChange={onViewChange}
                        />
                    )}

            </div>

        </div>
    )
}

/* =========================================================
   LOADING SKELETON
   ========================================================= */

function ProgramSkeleton() {
    return (
        <div
            className="sue-program-grid-skeleton-card"
            aria-hidden="true"
        >
            <div className="
                sue-program-grid-skeleton-block
                sue-program-grid-skeleton-image
            " />

            <div className="sue-program-grid-skeleton-content">

                <div className="
                    sue-program-grid-skeleton-block
                    sue-program-grid-skeleton-category
                " />

                <div className="
                    sue-program-grid-skeleton-block
                    sue-program-grid-skeleton-title
                " />

                <div className="
                    sue-program-grid-skeleton-block
                    sue-program-grid-skeleton-description
                " />

                <div className="
                    sue-program-grid-skeleton-block
                    sue-program-grid-skeleton-description
                    is-short
                " />

                <div className="sue-program-grid-skeleton-meta">

                    <div className="
                        sue-program-grid-skeleton-block
                        sue-program-grid-skeleton-meta-item
                    " />

                    <div className="
                        sue-program-grid-skeleton-block
                        sue-program-grid-skeleton-meta-item
                    " />

                </div>

                <div className="
                    sue-program-grid-skeleton-block
                    sue-program-grid-skeleton-price
                " />

                <div className="
                    sue-program-grid-skeleton-block
                    sue-program-grid-skeleton-button
                " />

            </div>

        </div>
    )
}

function ProgramGridSkeleton({
    count,
    columns,
    view,
}) {
    return (
        <div
            className={[
                'sue-program-grid-items',

                view === 'list'
                    ? 'is-list-view'
                    : 'is-grid-view',
            ].join(' ')}
            style={{
                '--program-grid-columns':
                    columns,
            }}
            aria-busy="true"
            aria-label="Loading wellness programs"
        >
            {Array.from(
                { length: count },
                (_, index) => (
                    <ProgramSkeleton
                        key={index}
                    />
                )
            )}
        </div>
    )
}

/* =========================================================
   EMPTY STATE
   ========================================================= */

function ProgramGridEmpty({
    settings,
    onClearFilters,
}) {
    return (
        <div className="sue-program-grid-state">

            <div className="sue-program-grid-state-icon">

                <Leaf
                    size={38}
                    strokeWidth={1.3}
                    aria-hidden="true"
                />

            </div>

            <h2>
                {settings.emptyHeading}
            </h2>

            <p>
                {settings.emptyDescription}
            </p>

            {typeof onClearFilters ===
                'function' && (
                    <button
                        type="button"
                        className="sue-program-grid-state-button"
                        onClick={onClearFilters}
                    >
                        <ArrowLeft
                            size={17}
                            aria-hidden="true"
                        />

                        {settings.emptyActionLabel}
                    </button>
                )}

        </div>
    )
}

/* =========================================================
   ERROR STATE
   ========================================================= */

function ProgramGridError({
    settings,
    error,
    onRetry,
    isRefreshing,
}) {
    const message =
        typeof error === 'string'
            ? error
            : error?.message

    return (
        <div
            className="
                sue-program-grid-state
                sue-program-grid-state--error
            "
            role="alert"
        >
            <div className="sue-program-grid-state-icon">

                <CircleAlert
                    size={38}
                    strokeWidth={1.4}
                    aria-hidden="true"
                />

            </div>

            <h2>
                {settings.errorHeading}
            </h2>

            <p>
                {message ||
                    settings.errorDescription}
            </p>

            {typeof onRetry === 'function' && (
                <button
                    type="button"
                    className="sue-program-grid-state-button"
                    disabled={isRefreshing}
                    onClick={onRetry}
                >
                    <RefreshCw
                        size={17}
                        className={
                            isRefreshing
                                ? 'sue-program-grid-spinning'
                                : ''
                        }
                        aria-hidden="true"
                    />

                    {isRefreshing
                        ? 'Retrying...'
                        : 'Try Again'}
                </button>
            )}

        </div>
    )
}

/* =========================================================
   PAGINATION
   ========================================================= */

function ProgramPagination({
    pagination,
    disabled,
    onPageChange,
}) {
    const {
        page,
        totalPages,
        hasNextPage,
        hasPreviousPage,
    } = pagination

    if (
        totalPages <= 1 ||
        typeof onPageChange !== 'function'
    ) {
        return null
    }

    const pageItems = getPaginationItems(
        page,
        totalPages
    )

    function changePage(nextPage) {
        if (
            disabled ||
            nextPage === page ||
            nextPage < 1 ||
            nextPage > totalPages
        ) {
            return
        }

        onPageChange(nextPage)
    }

    return (
        <nav
            className="sue-program-grid-pagination"
            aria-label="Program results pagination"
        >
            <button
                type="button"
                className="
                    sue-program-grid-page-button
                    sue-program-grid-page-direction
                "
                disabled={
                    disabled ||
                    !hasPreviousPage
                }
                onClick={() =>
                    changePage(page - 1)
                }
                aria-label="Previous page"
            >
                <ChevronLeft
                    size={18}
                    aria-hidden="true"
                />

                <span>Previous</span>

            </button>

            <div className="sue-program-grid-page-numbers">

                {pageItems.map((item) => {
                    if (typeof item === 'string') {
                        return (
                            <span
                                key={item}
                                className="sue-program-grid-page-ellipsis"
                                aria-hidden="true"
                            >
                                …
                            </span>
                        )
                    }

                    return (
                        <button
                            key={item}
                            type="button"
                            className={[
                                'sue-program-grid-page-button',

                                item === page
                                    ? 'is-current'
                                    : '',
                            ].filter(Boolean).join(' ')}
                            disabled={disabled}
                            aria-label={`Page ${item}`}
                            aria-current={
                                item === page
                                    ? 'page'
                                    : undefined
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
                className="
                    sue-program-grid-page-button
                    sue-program-grid-page-direction
                "
                disabled={
                    disabled ||
                    !hasNextPage
                }
                onClick={() =>
                    changePage(page + 1)
                }
                aria-label="Next page"
            >
                <span>Next</span>

                <ChevronRight
                    size={18}
                    aria-hidden="true"
                />

            </button>

        </nav>
    )
}

/* =========================================================
   REFRESH ERROR
   ========================================================= */

function RefreshError({
    error,
    onRetry,
    isRefreshing,
}) {
    return (
        <div
            className="sue-program-grid-refresh-error"
            role="alert"
        >
            <CircleAlert
                size={19}
                aria-hidden="true"
            />

            <p>
                {typeof error === 'string'
                    ? error
                    : error?.message ||
                    'Unable to refresh programs.'}
            </p>

            {typeof onRetry === 'function' && (
                <button
                    type="button"
                    disabled={isRefreshing}
                    onClick={onRetry}
                >
                    <RefreshCw
                        size={15}
                        className={
                            isRefreshing
                                ? 'sue-program-grid-spinning'
                                : ''
                        }
                        aria-hidden="true"
                    />

                    Retry
                </button>
            )}

        </div>
    )
}

/* =========================================================
   MAIN PROGRAM GRID
   ========================================================= */

export default function ProgramGrid({
    programs = EMPTY_ARRAY,

    pagination,

    settings: providedSettings,

    sort = 'featured',

    sortOptions: providedSortOptions,

    view: providedView,

    defaultView = 'grid',

    activeFilterCount = 0,

    isLoading = false,

    isRefreshing = false,

    error = null,

    onSortChange,

    onViewChange,

    onPageChange,

    onOpenFilters,

    onClearFilters,

    onRetry,

    onLoadMore,

    hasMore = false,

    isLoadingMore = false,

    className = '',
}) {
    const [internalView, setInternalView] =
        useState(
            normalizeView(defaultView)
        )

    const settings = {
        ...DEFAULT_SETTINGS,
        ...(providedSettings ?? {}),
    }

    const items = normalizePrograms(
        programs
    )

    const columns = normalizeInteger(
        settings.columns,
        3,
        1,
        4
    )

    const skeletonCount = normalizeInteger(
        settings.skeletonCount,
        6,
        1,
        24
    )

    const view = normalizeView(
        providedView ?? internalView
    )

    const sortOptions = normalizeSortOptions(
        providedSortOptions
    )

    const selectedSort = sortOptions.some(
        (option) => option.value === sort
    )
        ? sort
        : sortOptions[0].value

    const paginationState =
        normalizePagination(
            pagination,
            items.length
        )

    const filterCount = normalizeInteger(
        activeFilterCount,
        0,
        0
    )

    const showToolbar = isEnabled(
        settings.showToolbar
    )

    const showPagination = isEnabled(
        settings.showPagination
    )

    const showInitialLoading =
        isLoading &&
        items.length === 0

    const showFullError =
        Boolean(error) &&
        items.length === 0 &&
        !showInitialLoading

    const showEmpty =
        !showInitialLoading &&
        !showFullError &&
        items.length === 0

    const showPrograms =
        !showInitialLoading &&
        !showFullError &&
        items.length > 0

    const showRefreshError =
        Boolean(error) &&
        items.length > 0

    const showLoadMore =
        hasMore &&
        typeof onLoadMore === 'function' &&
        showPrograms

    function handleViewChange(nextView) {
        const normalizedView =
            normalizeView(nextView)

        if (providedView === undefined) {
            setInternalView(normalizedView)
        }

        onViewChange?.(normalizedView)
    }

    return (
        <div
            className={[
                'sue-program-grid',
                'sue-v2-program-grid',

                isRefreshing
                    ? 'is-refreshing'
                    : '',

                className,
            ].filter(Boolean).join(' ')}
            aria-busy={
                isLoading ||
                isRefreshing ||
                isLoadingMore
            }
        >
            {showToolbar && (
                <ProgramGridToolbar
                    settings={settings}
                    pagination={paginationState}
                    itemCount={items.length}
                    sort={selectedSort}
                    sortOptions={sortOptions}
                    view={view}
                    activeFilterCount={filterCount}
                    isLoading={isLoading}
                    isRefreshing={isRefreshing}
                    onSortChange={onSortChange}
                    onViewChange={handleViewChange}
                    onOpenFilters={onOpenFilters}
                />
            )}

            {showRefreshError && (
                <RefreshError
                    error={error}
                    onRetry={onRetry}
                    isRefreshing={isRefreshing}
                />
            )}

            {showInitialLoading && (
                <ProgramGridSkeleton
                    count={skeletonCount}
                    columns={columns}
                    view={view}
                />
            )}

            {showFullError && (
                <ProgramGridError
                    settings={settings}
                    error={error}
                    onRetry={onRetry}
                    isRefreshing={isRefreshing}
                />
            )}

            {showEmpty && (
                <ProgramGridEmpty
                    settings={settings}
                    onClearFilters={onClearFilters}
                />
            )}

            {showPrograms && (
                <div
                    className={[
                        'sue-program-grid-items',

                        view === 'list'
                            ? 'is-list-view'
                            : 'is-grid-view',
                    ].join(' ')}
                    style={{
                        '--program-grid-columns':
                            columns,
                    }}
                >
                    {items.map((program) => (
                        <div
                            key={getProgramKey(program)}
                            className="sue-program-grid-item"
                        >
                            <ProgramCard
                                className={view === 'list' ? 'sue-v2-program-card-list' : ''}
                                program={program}
                                showPrice={
                                    isEnabled(
                                        settings.showPrice
                                    )
                                }
                                showCategory={
                                    isEnabled(
                                        settings.showCategory
                                    )
                                }
                                showDate={
                                    isEnabled(
                                        settings.showDate
                                    )
                                }
                                showAvailability={
                                    isEnabled(
                                        settings.showAvailability
                                    )
                                }
                                showRegistration={
                                    isEnabled(
                                        settings.showRegistration
                                    )
                                }
                            />
                        </div>
                    ))}
                </div>
            )}

            {showPrograms &&
                showPagination &&
                !showLoadMore && (
                    <ProgramPagination
                        pagination={paginationState}
                        disabled={
                            isLoading ||
                            isRefreshing
                        }
                        onPageChange={onPageChange}
                    />
                )}

            {showLoadMore && (
                <div className="sue-program-grid-load-more">

                    <button
                        type="button"
                        disabled={
                            isLoadingMore ||
                            isLoading ||
                            isRefreshing
                        }
                        onClick={() =>
                            onLoadMore()
                        }
                    >
                        {isLoadingMore ? (
                            <RefreshCw
                                size={17}
                                className="sue-program-grid-spinning"
                                aria-hidden="true"
                            />
                        ) : (
                            <ArrowRight
                                size={17}
                                aria-hidden="true"
                            />
                        )}

                        {isLoadingMore
                            ? 'Loading Programs...'
                            : 'Load More Programs'}
                    </button>

                </div>
            )}

        </div>
    )
}
