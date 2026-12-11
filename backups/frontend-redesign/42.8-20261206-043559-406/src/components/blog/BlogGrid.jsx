
import {
    useId,
    useMemo,
    useState,
} from 'react'

import {
    ArrowRight,
    BookOpen,
    ChevronLeft,
    ChevronRight,
    CircleAlert,
    Grid2X2,
    LayoutList,
    RefreshCw,
    Search,
    SlidersHorizontal,
} from 'lucide-react'

import BlogCard, {
    BlogCardSkeleton,
} from './BlogCard.jsx'

import './BlogGrid.css'
import './EditorialJournal.css'

/* =========================================================
   DEFAULT CONFIGURATION
   ========================================================= */

const DEFAULT_SETTINGS = {
    columns: 3,

    showToolbar: true,
    showResultSummary: true,
    showSorting: true,
    showViewToggle: true,
    showMobileFilters: true,
    showPagination: true,

    showImage: true,
    showCategory: true,
    showAuthor: true,
    showDate: true,
    showReadingTime: true,
    showExcerpt: true,
    showFeaturedBadge: false,
    showReadMore: true,

    excerptLength: 160,
    skeletonCount: 6,

    readMoreLabel: 'Read More',

    emptyHeading: 'No articles found',

    emptyDescription:
        'Try adjusting your search or filters to discover more articles.',

    emptyActionLabel: 'Clear Filters',

    errorHeading: 'Unable to load articles',

    errorDescription:
        'Something went wrong while loading articles. Please try again.',

    loadMoreLabel: 'Load More Articles',
}

const DEFAULT_SORT_OPTIONS = [
    {
        value: 'newest',
        label: 'Newest first',
    },
    {
        value: 'oldest',
        label: 'Oldest first',
    },
    {
        value: 'featured',
        label: 'Featured first',
    },
    {
        value: 'title_asc',
        label: 'Title: A–Z',
    },
    {
        value: 'title_desc',
        label: 'Title: Z–A',
    },
    {
        value: 'reading_time_asc',
        label: 'Shortest read',
    },
    {
        value: 'reading_time_desc',
        label: 'Longest read',
    },
]

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : ''
}

function normalizeIdentifier(value) {
    if (
        typeof value === 'string' ||
        typeof value === 'number'
    ) {
        return String(value).trim()
    }

    return ''
}

function normalizeInteger(value, fallback = 0) {
    if (
        value === null ||
        value === undefined ||
        value === ''
    ) {
        return fallback
    }

    const number = Number(value)

    return Number.isSafeInteger(number) &&
        number >= 0
        ? number
        : fallback
}

function normalizeView(value) {
    return value === 'list'
        ? 'list'
        : 'grid'
}

function normalizeColumns(value) {
    return Math.min(
        4,
        Math.max(
            1,
            normalizeInteger(value, 3)
        )
    )
}

function normalizeArticles(articles) {
    if (!Array.isArray(articles)) {
        return []
    }

    const seen = new Set()

    return articles.reduce((result, article) => {
        if (
            !article ||
            typeof article !== 'object'
        ) {
            return result
        }

        const id = normalizeIdentifier(
            article.id ??
            article.publicId ??
            article.public_id ??
            article.slug
        )

        const slug = normalizeIdentifier(
            article.slug
        )

        const title =
            normalizeText(article.title) ||
            normalizeText(article.name)

        const status = normalizeText(
            article.status
        ).toLowerCase()

        const publishedAt =
            article.publishedAt ??
            article.published_at ??
            article.publicationDate ??
            article.date

        const publicationTime = publishedAt
            ? new Date(publishedAt).getTime()
            : null

        if (
            !id ||
            !slug ||
            !title ||
            seen.has(id) ||
            article.isPublished === false ||
            article.is_published === false ||
            article.isVisible === false ||
            article.is_visible === false ||
            [
                'draft',
                'archived',
                'deleted',
                'unpublished',
                'scheduled',
                'inactive',
                'private',
            ].includes(status) ||
            (
                Number.isFinite(publicationTime) &&
                publicationTime > Date.now()
            )
        ) {
            return result
        }

        seen.add(id)

        result.push({
            key: id,
            article,
        })

        return result
    }, [])
}

function normalizeSortOptions(options) {
    const source = Array.isArray(options)
        ? options
        : DEFAULT_SORT_OPTIONS

    const seen = new Set()

    return source.reduce((result, option) => {
        const value = normalizeText(option?.value)
        const label = normalizeText(option?.label)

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
        })

        return result
    }, [])
}

function normalizePagination(pagination) {
    if (
        !pagination ||
        typeof pagination !== 'object'
    ) {
        return null
    }

    const limit = Math.max(
        1,
        normalizeInteger(
            pagination.limit ??
            pagination.pageSize ??
            pagination.perPage,
            9
        )
    )

    const total = normalizeInteger(
        pagination.total ??
        pagination.totalItems ??
        pagination.totalArticles ??
        pagination.total_items,
        null
    )

    const calculatedPages = total === null
        ? 1
        : Math.max(
            1,
            Math.ceil(total / limit)
        )

    const totalPages = Math.max(
        1,
        normalizeInteger(
            pagination.totalPages ??
            pagination.total_pages,
            calculatedPages
        )
    )

    const page = Math.min(
        totalPages,
        Math.max(
            1,
            normalizeInteger(
                pagination.page ??
                pagination.currentPage ??
                pagination.current_page,
                1
            )
        )
    )

    return {
        page,
        limit,
        total,
        totalPages,
        hasPreviousPage: page > 1,
        hasNextPage: page < totalPages,
    }
}

function formatNumber(value) {
    return new Intl.NumberFormat('en-KE')
        .format(value)
}

/* =========================================================
   RESULT SUMMARY
   ========================================================= */

function ResultSummary({
    articleCount,
    pagination,
    isLoading,
    isRefreshing,
}) {
    if (isLoading && articleCount === 0) {
        return (
            <p
                className="sue-blog-grid-result-summary"
                role="status"
            >
                Loading articles...
            </p>
        )
    }

    const total = pagination?.total

    let message

    if (articleCount === 0) {
        message = 'No articles found'
    } else if (
        total !== null &&
        total !== undefined &&
        total > articleCount
    ) {
        const start =
            (pagination.page - 1) *
            pagination.limit + 1

        const end = Math.min(
            total,
            start + articleCount - 1
        )

        message = start <= end
            ? `Showing ${formatNumber(start)}–${formatNumber(end)} of ${formatNumber(total)} articles`
            : `Showing ${formatNumber(articleCount)} articles`
    } else {
        message = `${formatNumber(articleCount)} ${articleCount === 1
            ? 'article'
            : 'articles'
            }`
    }

    return (
        <div
            className="sue-blog-grid-result-summary"
            role="status"
            aria-live="polite"
        >
            <span>{message}</span>

            {isRefreshing && (
                <span className="sue-blog-grid-refreshing">
                    <RefreshCw
                        size={13}
                        aria-hidden="true"
                    />

                    Updating...
                </span>
            )}
        </div>
    )
}

/* =========================================================
   SORT CONTROL
   ========================================================= */

function SortControl({
    sort,
    options,
    onChange,
    disabled,
}) {
    const selectId = useId()

    if (
        options.length === 0 ||
        typeof onChange !== 'function'
    ) {
        return null
    }

    const selectedValue = options.some(
        (option) => option.value === sort
    )
        ? sort
        : ''

    return (
        <div className="sue-blog-grid-sort">
            <label htmlFor={selectId}>
                Sort by:
            </label>

            <select
                id={selectId}
                value={selectedValue}
                disabled={disabled}
                onChange={(event) =>
                    onChange(event.target.value)
                }
            >
                {!selectedValue && (
                    <option value="" disabled>
                        Select sorting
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
        </div>
    )
}

/* =========================================================
   VIEW TOGGLE
   ========================================================= */

function ViewToggle({
    view,
    onChange,
}) {
    return (
        <div
            className="sue-blog-grid-view-toggle"
            role="group"
            aria-label="Article display layout"
        >
            <button
                type="button"
                className={
                    view === 'grid'
                        ? 'is-active'
                        : undefined
                }
                aria-label="Grid view"
                aria-pressed={view === 'grid'}
                title="Grid view"
                onClick={() => onChange('grid')}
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
                    view === 'list'
                        ? 'is-active'
                        : undefined
                }
                aria-label="List view"
                aria-pressed={view === 'list'}
                title="List view"
                onClick={() => onChange('list')}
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
   MOBILE FILTER BUTTON
   ========================================================= */

function MobileFilterButton({
    activeFilterCount,
    onClick,
}) {
    if (typeof onClick !== 'function') {
        return null
    }

    return (
        <button
            type="button"
            className="sue-blog-grid-mobile-filters"
            onClick={onClick}
        >
            <SlidersHorizontal
                size={17}
                strokeWidth={1.7}
                aria-hidden="true"
            />

            <span>Filters</span>

            {activeFilterCount > 0 && (
                <span className="sue-blog-grid-filter-count">
                    {activeFilterCount}
                </span>
            )}
        </button>
    )
}

/* =========================================================
   GRID TOOLBAR
   ========================================================= */

function GridToolbar({
    settings,
    articleCount,
    pagination,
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
        <div className="sue-blog-grid-toolbar">
            <div className="sue-blog-grid-toolbar-start">
                {settings.showMobileFilters !== false && (
                    <MobileFilterButton
                        activeFilterCount={
                            activeFilterCount
                        }
                        onClick={onOpenFilters}
                    />
                )}

                {settings.showResultSummary !== false && (
                    <ResultSummary
                        articleCount={articleCount}
                        pagination={pagination}
                        isLoading={isLoading}
                        isRefreshing={isRefreshing}
                    />
                )}
            </div>

            <div className="sue-blog-grid-toolbar-end">
                {settings.showSorting !== false && (
                    <SortControl
                        sort={sort}
                        options={sortOptions}
                        onChange={onSortChange}
                        disabled={isLoading}
                    />
                )}

                {settings.showViewToggle !== false && (
                    <ViewToggle
                        view={view}
                        onChange={onViewChange}
                    />
                )}
            </div>
        </div>
    )
}

/* =========================================================
   PAGINATION HELPERS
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

    if (currentPage <= 3) {
        pages.add(2)
        pages.add(3)
        pages.add(4)
    }

    if (currentPage >= totalPages - 2) {
        pages.add(totalPages - 1)
        pages.add(totalPages - 2)
        pages.add(totalPages - 3)
    }

    const sortedPages = [...pages]
        .filter(
            (page) =>
                page >= 1 &&
                page <= totalPages
        )
        .sort((first, second) => first - second)

    const items = []

    sortedPages.forEach((page, index) => {
        const previous = sortedPages[index - 1]

        if (
            index > 0 &&
            page - previous > 1
        ) {
            if (page - previous === 2) {
                items.push(previous + 1)
            } else {
                items.push(`ellipsis-${previous}`)
            }
        }

        items.push(page)
    })

    return items
}

/* =========================================================
   PAGINATION
   ========================================================= */

function BlogPagination({
    pagination,
    onPageChange,
    disabled = false,
}) {
    if (
        !pagination ||
        pagination.totalPages <= 1 ||
        typeof onPageChange !== 'function'
    ) {
        return null
    }

    const {
        page,
        totalPages,
        hasPreviousPage,
        hasNextPage,
    } = pagination

    const items = getPaginationItems(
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
            className="sue-blog-grid-pagination"
            aria-label="Article pagination"
        >
            <button
                type="button"
                className="sue-blog-grid-page-navigation"
                disabled={
                    disabled ||
                    !hasPreviousPage
                }
                aria-label="Previous page"
                onClick={() =>
                    changePage(page - 1)
                }
            >
                <ChevronLeft
                    size={18}
                    aria-hidden="true"
                />

                <span>Previous</span>
            </button>

            <div className="sue-blog-grid-page-numbers">
                {items.map((item) => {
                    if (typeof item === 'string') {
                        return (
                            <span
                                key={item}
                                className="sue-blog-grid-page-ellipsis"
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
                                'sue-blog-grid-page-number',
                                item === page
                                    ? 'is-current'
                                    : '',
                            ].filter(Boolean).join(' ')}
                            aria-label={`Page ${item}`}
                            aria-current={
                                item === page
                                    ? 'page'
                                    : undefined
                            }
                            disabled={disabled}
                            onClick={() =>
                                changePage(item)
                            }
                        >
                            {item}
                        </button>
                    )
                })}
            </div>

            <span className="sue-blog-grid-mobile-page">
                Page {page} of {totalPages}
            </span>

            <button
                type="button"
                className="sue-blog-grid-page-navigation"
                disabled={
                    disabled ||
                    !hasNextPage
                }
                aria-label="Next page"
                onClick={() =>
                    changePage(page + 1)
                }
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
   EMPTY STATE
   ========================================================= */

function EmptyArticles({
    settings,
    activeFilterCount,
    onClearFilters,
}) {
    const hasFilters = activeFilterCount > 0

    const EmptyIcon = hasFilters
        ? Search
        : BookOpen

    return (
        <div className="sue-blog-grid-empty">
            <div className="sue-blog-grid-state-icon">
                <EmptyIcon
                    size={34}
                    strokeWidth={1.35}
                    aria-hidden="true"
                />
            </div>

            <h3>{settings.emptyHeading}</h3>

            <p>
                {hasFilters
                    ? settings.emptyDescription
                    : 'There are no articles available at the moment. Check back for new stories and insights.'}
            </p>

            {hasFilters &&
                typeof onClearFilters === 'function' && (
                    <button
                        type="button"
                        className="sue-blog-grid-primary-button"
                        onClick={onClearFilters}
                    >
                        {settings.emptyActionLabel}

                        <ArrowRight
                            size={17}
                            aria-hidden="true"
                        />
                    </button>
                )}
        </div>
    )
}

/* =========================================================
   ERROR STATE
   ========================================================= */

function ErrorState({
    settings,
    onRetry,
    isRefreshing,
}) {
    return (
        <div
            className="sue-blog-grid-error"
            role="alert"
        >
            <div className="sue-blog-grid-state-icon sue-blog-grid-state-icon--error">
                <CircleAlert
                    size={32}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </div>

            <h3>{settings.errorHeading}</h3>

            <p>{settings.errorDescription}</p>

            {typeof onRetry === 'function' && (
                <button
                    type="button"
                    className="sue-blog-grid-primary-button"
                    disabled={isRefreshing}
                    onClick={onRetry}
                >
                    <RefreshCw
                        size={17}
                        aria-hidden="true"
                        className={
                            isRefreshing
                                ? 'is-spinning'
                                : undefined
                        }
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
   NON-BLOCKING ERROR
   ========================================================= */

function RefreshError({
    onRetry,
    isRefreshing,
}) {
    return (
        <div
            className="sue-blog-grid-refresh-error"
            role="alert"
        >
            <CircleAlert
                size={19}
                aria-hidden="true"
            />

            <span>
                Articles could not be updated.
                Previously loaded results are shown.
            </span>

            {typeof onRetry === 'function' && (
                <button
                    type="button"
                    disabled={isRefreshing}
                    onClick={onRetry}
                >
                    Retry
                </button>
            )}
        </div>
    )
}

/* =========================================================
   LOADING GRID
   ========================================================= */

function LoadingGrid({
    settings,
    view,
}) {
    const count = Math.min(
        24,
        Math.max(
            1,
            normalizeInteger(
                settings.skeletonCount,
                6
            )
        )
    )

    return (
        <div
            className={[
                'sue-blog-grid-items',
                `sue-blog-grid-items--${view}`,
            ].join(' ')}
            aria-hidden="true"
        >
            {Array.from(
                { length: count },
                (_, index) => (
                    <BlogCardSkeleton
                        key={index}
                        variant={
                            view === 'list'
                                ? 'horizontal'
                                : 'default'
                        }
                        showImage={
                            settings.showImage !== false
                        }
                    />
                )
            )}
        </div>
    )
}

/* =========================================================
   LOAD MORE
   ========================================================= */

function LoadMore({
    label,
    onLoadMore,
    isLoading,
}) {
    return (
        <div className="sue-blog-grid-load-more">
            <button
                type="button"
                className="sue-blog-grid-secondary-button"
                disabled={isLoading}
                onClick={onLoadMore}
            >
                {isLoading ? (
                    <>
                        <RefreshCw
                            size={17}
                            className="is-spinning"
                            aria-hidden="true"
                        />

                        Loading articles...
                    </>
                ) : (
                    <>
                        {label}

                        <ArrowRight
                            size={17}
                            aria-hidden="true"
                        />
                    </>
                )}
            </button>
        </div>
    )
}

/* =========================================================
   MAIN BLOG GRID
   ========================================================= */

export default function BlogGrid({
    articles = [],
    pagination: providedPagination,

    settings: providedSettings,

    sort = 'newest',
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
    const settings = {
        ...DEFAULT_SETTINGS,
        ...(providedSettings ?? {}),
    }

    const [internalView, setInternalView] =
        useState(() =>
            normalizeView(defaultView)
        )

    const view = normalizeView(
        providedView ?? internalView
    )

    const normalizedArticles = useMemo(
        () => normalizeArticles(articles),
        [articles]
    )

    const pagination = useMemo(
        () => normalizePagination(
            providedPagination
        ),
        [providedPagination]
    )

    const sortOptions = useMemo(
        () => normalizeSortOptions(
            providedSortOptions
        ),
        [providedSortOptions]
    )

    const columns = normalizeColumns(
        settings.columns
    )

    const filterCount = normalizeInteger(
        activeFilterCount,
        0
    )

    const articleCount =
        normalizedArticles.length

    const hasArticles = articleCount > 0

    const initialLoading =
        isLoading && !hasArticles

    const refreshing =
        isRefreshing ||
        (isLoading && hasArticles)

    const blockingError =
        Boolean(error) &&
        !hasArticles &&
        !initialLoading

    const refreshError =
        Boolean(error) && hasArticles

    const empty =
        !hasArticles &&
        !initialLoading &&
        !blockingError

    const loadMoreMode =
        typeof onLoadMore === 'function'

    function handleViewChange(nextView) {
        const normalizedView =
            normalizeView(nextView)

        if (providedView === undefined) {
            setInternalView(normalizedView)
        }

        if (typeof onViewChange === 'function') {
            onViewChange(normalizedView)
        }
    }

    const classes = [
        'sue-blog-grid',
        'sue-v2-journal-grid',
        `sue-blog-grid--${view}`,
        refreshing
            ? 'sue-blog-grid--refreshing'
            : '',
        className,
    ].filter(Boolean).join(' ')

    const cardSettings = {
        showImage: settings.showImage !== false,
        showCategory: settings.showCategory !== false,
        showAuthor: settings.showAuthor !== false,
        showDate: settings.showDate !== false,
        showReadingTime:
            settings.showReadingTime !== false,
        showExcerpt: settings.showExcerpt !== false,
        showFeaturedBadge:
            settings.showFeaturedBadge === true,
        showReadMore: settings.showReadMore !== false,

        excerptLength: settings.excerptLength,
        readMoreLabel: settings.readMoreLabel,
    }

    return (
        <section
            className={classes}
            aria-label="Blog articles"
            style={{
                '--blog-grid-columns': columns,
            }}
        >
            {settings.showToolbar !== false && (
                <GridToolbar
                    settings={settings}
                    articleCount={articleCount}
                    pagination={
                        loadMoreMode
                            ? null
                            : pagination
                    }
                    sort={sort}
                    sortOptions={sortOptions}
                    view={view}
                    activeFilterCount={filterCount}
                    isLoading={initialLoading}
                    isRefreshing={refreshing}
                    onSortChange={onSortChange}
                    onViewChange={handleViewChange}
                    onOpenFilters={onOpenFilters}
                />
            )}

            {refreshError && (
                <RefreshError
                    onRetry={onRetry}
                    isRefreshing={refreshing}
                />
            )}

            <div
                className="sue-blog-grid-content"
                aria-busy={
                    initialLoading ||
                    refreshing ||
                    isLoadingMore
                }
            >
                {initialLoading && (
                    <LoadingGrid
                        settings={settings}
                        view={view}
                    />
                )}

                {blockingError && (
                    <ErrorState
                        settings={settings}
                        onRetry={onRetry}
                        isRefreshing={refreshing}
                    />
                )}

                {empty && (
                    <EmptyArticles
                        settings={settings}
                        activeFilterCount={filterCount}
                        onClearFilters={onClearFilters}
                    />
                )}

                {hasArticles && (
                    <div
                        className={[
                            'sue-blog-grid-items',
                            `sue-blog-grid-items--${view}`,
                        ].join(' ')}
                    >
                        {normalizedArticles.map(
                            ({ key, article }) => (
                                <BlogCard
                                    key={key}
                                    article={article}
                                    variant={
                                        view === 'list'
                                            ? 'horizontal'
                                            : 'default'
                                    }
                                    settings={cardSettings}
                                />
                            )
                        )}
                    </div>
                )}
            </div>

            {hasArticles &&
                !loadMoreMode &&
                settings.showPagination !== false && (
                    <BlogPagination
                        pagination={pagination}
                        onPageChange={onPageChange}
                        disabled={
                            isLoading ||
                            refreshing
                        }
                    />
                )}

            {hasArticles &&
                loadMoreMode &&
                hasMore && (
                    <LoadMore
                        label={settings.loadMoreLabel}
                        onLoadMore={onLoadMore}
                        isLoading={
                            isLoadingMore ||
                            refreshing
                        }
                    />
                )}
        </section>
    )
}
