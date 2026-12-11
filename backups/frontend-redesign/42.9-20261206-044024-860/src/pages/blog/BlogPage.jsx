import {
    blogConfig,
} from '../../config/env.js'


import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react'

import {
    Link,
    useSearchParams,
} from 'react-router-dom'

import {
    ArrowRight,
    BookOpen,
    ChevronRight,
    CircleAlert,
    Leaf,
    RefreshCw,
    X,
} from 'lucide-react'

import BlogCard from '../../components/blog/BlogCard.jsx'
import BlogFilters from '../../components/blog/BlogFilters.jsx'
import BlogGrid from '../../components/blog/BlogGrid.jsx'

import * as blogService from '../../services/blog.service.js'

import {
    getPageContent,
} from '../../services/content.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './BlogPage.css'
import '../../components/blog/EditorialJournal.css'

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

const FILTER_KEYS = Object.keys(DEFAULT_FILTERS)

const DEFAULT_CONTENT = {
    hero: {
        enabled: true,
        eyebrow: 'THE SUE JOURNAL',

        heading:
            'Words to Inspire a More Mindful Life',

        description:
            'Explore thoughtful stories, meaningful reflections, book recommendations and practical insights for everyday wellbeing.',

        image: '',
        imageAlt: '',
    },

    featured: {
        enabled: true,
        eyebrow: 'EDITOR’S PICK',
        heading: 'Featured Article',
        description:
            'A thoughtful read selected for our community.',
    },

    catalogue: {
        eyebrow: 'READ, REFLECT & GROW',
        heading: 'Explore Our Journal',

        description:
            'Discover articles about books, personal growth, mindful living and emotional wellbeing.',

        columns: 3,
        pageSize: blogConfig.pageSize,

        showFilters: true,
        showCategories: true,
        showAuthors: true,
        showPublicationPeriod: true,
        showReadingTime: true,
        showFeaturedFilter: true,

        showAuthor: true,
        showDate: true,
        showCategory: true,
        showExcerpt: true,
        showReadingDuration: true,
        showFeaturedBadge: true,
        showSorting: true,
        showViewToggle: true,

        filterSettings: {},
    },

    community: {
        enabled: true,
        eyebrow: 'CONTINUE YOUR JOURNEY',
        heading: 'Make Space for Growth',

        description:
            'Discover carefully selected books and educational wellness programs that complement your journey of learning and reflection.',

        primaryLabel: 'Explore Our Books',
        primaryLink: '/books',

        secondaryLabel: 'Discover Programs',
        secondaryLink: '/programs',
    },

    notice: {
        enabled: true,

        text:
            'Our articles are provided for educational and informational purposes and are not a substitute for professional mental health advice, diagnosis or treatment.',
    },

    seo: {
        title: 'Journal & Blog | SUE',

        description:
            'Explore the SUE Journal for articles about books, mindful living, personal growth and everyday wellbeing.',
    },
}

const SORT_OPTIONS = [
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

function normalizePositiveInteger(
    value,
    fallback,
    maximum = 100
) {
    const number = Number(value)

    if (
        !Number.isSafeInteger(number) ||
        number < 1
    ) {
        return fallback
    }

    return Math.min(number, maximum)
}

function normalizeReadingTime(value) {
    if (
        value === null ||
        value === undefined ||
        value === ''
    ) {
        return ''
    }

    const number = Number(value)

    return Number.isSafeInteger(number) &&
        number >= 0
        ? String(number)
        : ''
}

function normalizeSort(value) {
    return SORT_OPTIONS.some(
        (option) => option.value === value
    )
        ? value
        : 'newest'
}

function normalizeView(value) {
    return value === 'list'
        ? 'list'
        : 'grid'
}

function normalizeImage(value) {
    const image = normalizeText(
        typeof value === 'object' && value !== null
            ? value.url ?? value.src
            : value
    )

    if (
        image.startsWith('https://') ||
        (
            image.startsWith('/') &&
            !image.startsWith('//')
        )
    ) {
        return image
    }

    return ''
}

function normalizeInternalLink(
    value,
    fallback
) {
    const link = normalizeText(value)

    return link.startsWith('/') &&
        !link.startsWith('//') &&
        !link.includes('\\')
        ? link
        : fallback
}

function normalizeCollection(value) {
    if (Array.isArray(value)) {
        return value
    }

    if (Array.isArray(value?.items)) {
        return value.items
    }

    if (Array.isArray(value?.articles)) {
        return value.articles
    }

    return []
}

function normalizeFilters(source = {}) {
    const minimum = normalizeReadingTime(
        source.minReadingTime
    )

    const maximum = normalizeReadingTime(
        source.maxReadingTime
    )

    const validRange =
        minimum === '' ||
        maximum === '' ||
        Number(minimum) <= Number(maximum)

    const publicationPeriod =
        normalizePositiveInteger(
            source.publishedWithin,
            null,
            3650
        )

    return {
        search: normalizeText(
            source.search
        ).slice(0, 150),

        category: normalizeText(
            source.category
        ).slice(0, 150),

        author: normalizeText(
            source.author
        ).slice(0, 150),

        publishedWithin:
            publicationPeriod === null
                ? ''
                : String(publicationPeriod),

        featured:
            source.featured === true ||
                source.featured === 'true'
                ? 'true'
                : '',

        minReadingTime:
            validRange ? minimum : '',

        maxReadingTime:
            validRange ? maximum : '',
    }
}

function readFilters(searchParams) {
    return normalizeFilters(
        Object.fromEntries(
            FILTER_KEYS.map((key) => [
                key,
                searchParams.get(key) ?? '',
            ])
        )
    )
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

function createArticleQuery({
    filters,
    page,
    limit,
    sort,
}) {
    const query = {
        page,
        limit,
        sort,
    }

    FILTER_KEYS.forEach((key) => {
        const value = filters[key]

        if (value === '') {
            return
        }

        if (key === 'featured') {
            query[key] = value === 'true'
            return
        }

        if (
            [
                'publishedWithin',
                'minReadingTime',
                'maxReadingTime',
            ].includes(key)
        ) {
            query[key] = Number(value)
            return
        }

        query[key] = value
    })

    return query
}

function mergeContent(providedContent) {
    const source =
        providedContent?.content ??
        providedContent ??
        {}

    return {
        hero: {
            ...DEFAULT_CONTENT.hero,
            ...source.hero,
        },

        featured: {
            ...DEFAULT_CONTENT.featured,
            ...source.featured,
        },

        catalogue: {
            ...DEFAULT_CONTENT.catalogue,
            ...source.catalogue,

            filterSettings: {
                ...DEFAULT_CONTENT.catalogue.filterSettings,
                ...source.catalogue?.filterSettings,
            },
        },

        community: {
            ...DEFAULT_CONTENT.community,
            ...source.community,
        },

        notice: {
            ...DEFAULT_CONTENT.notice,
            ...source.notice,
        },

        seo: {
            ...DEFAULT_CONTENT.seo,
            ...source.seo,
        },
    }
}

/* =========================================================
   DYNAMIC PAGE CONTENT
   ========================================================= */

function useBlogContent(providedContent) {
    const [remoteContent, setRemoteContent] =
        useState(null)

    useEffect(() => {
        if (providedContent !== undefined) {
            return undefined
        }

        const controller = new AbortController()

        let active = true

        async function loadContent() {
            try {
                const response =
                    await getPageContent(
                        'blog',
                        {
                            signal: controller.signal,
                        }
                    )

                if (active) {
                    setRemoteContent(response)
                }
            } catch (error) {
                if (
                    active &&
                    !isRequestCancelled(error)
                ) {
                    setRemoteContent(null)
                }
            }
        }

        loadContent()

        return () => {
            active = false
            controller.abort()
        }
    }, [providedContent])

    return useMemo(
        () => mergeContent(
            providedContent ?? remoteContent
        ),
        [
            providedContent,
            remoteContent,
        ]
    )
}

/* =========================================================
   BLOG LOOKUPS
   ========================================================= */

function useBlogLookups() {
    const [version, setVersion] = useState(0)

    const [state, setState] = useState({
        categories: [],
        authors: [],

        isLoadingCategories: true,
        isLoadingAuthors: true,

        categoryError: null,
        authorError: null,
    })

    const supportsAuthors =
        typeof blogService.getBlogAuthors ===
        'function'

    useEffect(() => {
        const controller = new AbortController()

        let active = true

        async function loadLookups() {
            setState((previous) => ({
                ...previous,

                isLoadingCategories: true,
                isLoadingAuthors: supportsAuthors,

                categoryError: null,
                authorError: null,
            }))

            const options = {
                signal: controller.signal,
            }

            const requests = [
                blogService.getBlogCategories(
                    options
                ),

                supportsAuthors
                    ? blogService.getBlogAuthors(
                        options
                    )
                    : Promise.resolve([]),
            ]

            const [
                categoriesResult,
                authorsResult,
            ] = await Promise.allSettled(
                requests
            )

            if (!active) {
                return
            }

            setState((previous) => ({
                categories:
                    categoriesResult.status ===
                        'fulfilled'
                        ? normalizeCollection(
                            categoriesResult.value
                        )
                        : previous.categories,

                authors:
                    authorsResult.status ===
                        'fulfilled'
                        ? normalizeCollection(
                            authorsResult.value
                        )
                        : previous.authors,

                categoryError:
                    categoriesResult.status ===
                        'rejected'
                        ? categoriesResult.reason
                        : null,

                authorError:
                    authorsResult.status ===
                        'rejected'
                        ? authorsResult.reason
                        : null,

                isLoadingCategories: false,
                isLoadingAuthors: false,
            }))
        }

        loadLookups()

        return () => {
            active = false
            controller.abort()
        }
    }, [
        version,
        supportsAuthors,
    ])

    const retry = useCallback(() => {
        setVersion((previous) => previous + 1)
    }, [])

    return {
        ...state,
        supportsAuthors,
        retry,
    }
}

/* =========================================================
   ARTICLE CATALOGUE
   ========================================================= */

function useArticleCatalogue(query) {
    const requestKey = JSON.stringify(query)

    const [version, setVersion] = useState(0)

    const [state, setState] = useState({
        requestKey: null,
        version: -1,

        articles: [],
        pagination: null,

        error: null,
    })

    useEffect(() => {
        const controller = new AbortController()

        let active = true

        async function loadArticles() {
            try {
                const response =
                    await blogService.getArticles({
                        ...JSON.parse(requestKey),
                        signal: controller.signal,
                    })

                if (!active) {
                    return
                }

                setState({
                    requestKey,
                    version,

                    articles:
                        normalizeCollection(response),

                    pagination:
                        response?.pagination ??
                        response?.meta?.pagination ??
                        null,

                    error: null,
                })
            } catch (error) {
                if (
                    !active ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setState((previous) => ({
                    requestKey,
                    version,

                    articles:
                        previous.requestKey === requestKey
                            ? previous.articles
                            : [],

                    pagination:
                        previous.requestKey === requestKey
                            ? previous.pagination
                            : null,

                    error,
                }))
            }
        }

        loadArticles()

        return () => {
            active = false
            controller.abort()
        }
    }, [
        requestKey,
        version,
    ])

    const sameQuery =
        state.requestKey === requestKey

    const isPending =
        !sameQuery ||
        state.version !== version

    const articles = sameQuery
        ? state.articles
        : []

    const retry = useCallback(() => {
        setVersion((previous) => previous + 1)
    }, [])

    return {
        articles,

        pagination:
            sameQuery
                ? state.pagination
                : null,

        error:
            sameQuery && !isPending
                ? state.error
                : null,

        isLoading:
            isPending && articles.length === 0,

        isRefreshing:
            isPending && articles.length > 0,

        retry,
    }
}

/* =========================================================
   FEATURED ARTICLE
   ========================================================= */

function useFeaturedArticle(enabled) {
    const [version, setVersion] = useState(0)

    const [state, setState] = useState({
        version: -1,
        article: null,
        error: null,
    })

    useEffect(() => {
        if (!enabled) {
            return undefined
        }

        const controller = new AbortController()

        let active = true

        async function loadFeaturedArticle() {
            try {
                const response =
                    await blogService.getFeaturedArticles(
                        1,
                        {
                            signal: controller.signal,
                        }
                    )

                if (!active) {
                    return
                }

                const articles =
                    normalizeCollection(response)

                setState({
                    version,
                    article: articles[0] ?? null,
                    error: null,
                })
            } catch (error) {
                if (
                    !active ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setState({
                    version,
                    article: null,
                    error,
                })
            }
        }

        loadFeaturedArticle()

        return () => {
            active = false
            controller.abort()
        }
    }, [
        enabled,
        version,
    ])

    return {
        article: enabled
            ? state.article
            : null,

        error: enabled
            ? state.error
            : null,

        isLoading:
            enabled &&
            state.version !== version,

        retry: () => {
            setVersion((previous) => previous + 1)
        },
    }
}

/* =========================================================
   SEO METADATA
   ========================================================= */

function useBlogSeo(seo, filters) {
    useEffect(() => {
        const previousTitle = document.title

        const title = filters.search
            ? `Search: ${filters.search} | SUE Journal`
            : seo.title

        document.title =
            title || 'Journal & Blog | SUE'

        let description = document.querySelector(
            'meta[name="description"]'
        )

        const created = !description

        if (!description) {
            description =
                document.createElement('meta')

            description.name = 'description'

            document.head.appendChild(
                description
            )
        }

        const previousDescription =
            description.getAttribute('content')

        description.setAttribute(
            'content',
            seo.description ?? ''
        )

        return () => {
            document.title = previousTitle

            if (created) {
                description.remove()
            } else if (
                previousDescription === null
            ) {
                description.removeAttribute(
                    'content'
                )
            } else {
                description.setAttribute(
                    'content',
                    previousDescription
                )
            }
        }
    }, [
        seo.title,
        seo.description,
        filters.search,
    ])
}

/* =========================================================
   BREADCRUMBS
   ========================================================= */

function BlogBreadcrumbs() {
    return (
        <nav
            className="sue-blog-page-breadcrumbs"
            aria-label="Breadcrumb"
        >
            <Link to="/">Home</Link>

            <ChevronRight
                size={14}
                aria-hidden="true"
            />

            <span aria-current="page">
                Blog
            </span>
        </nav>
    )
}

/* =========================================================
   BLOG HERO
   ========================================================= */

function BlogHero({ content }) {
    const [failedImage, setFailedImage] = useState('')
    const image = normalizeImage(
        content.image
    )

    if (content.enabled === false) {
        return null
    }

    return (
        <section
            className={[
                'sue-blog-page-hero',
                'sue-v2-journal-hero',
                'sue-blog-page-hero--with-image',
            ].filter(Boolean).join(' ')}
        >
            <div className="sue-blog-page-hero-inner">
                <div className="sue-blog-page-hero-content">
                    {content.eyebrow && (
                        <span className="sue-blog-page-eyebrow">
                            <Leaf
                                size={16}
                                strokeWidth={1.5}
                                aria-hidden="true"
                            />

                            {content.eyebrow}
                        </span>
                    )}

                    <h1>{content.heading}</h1>

                    {content.description && (
                        <p>
                            {content.description}
                        </p>
                    )}

                    <a
                        href="#blog-articles"
                        className="sue-blog-page-primary-button"
                    >
                        Explore Articles

                        <ArrowRight
                            size={18}
                            aria-hidden="true"
                        />
                    </a>
                </div>

                <div className="sue-blog-page-hero-media">
                    {image && image !== failedImage ? (
                        <img
                            src={image}
                            alt={content.imageAlt ?? ''}
                            fetchPriority="high"
                            decoding="async"
                            onError={() => setFailedImage(image)}
                        />
                    ) : <div className="sue-v2-journal-hero-fallback" aria-hidden="true" />}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   SECTION HEADING
   ========================================================= */

function SectionHeading({
    eyebrow,
    heading,
    description,
    headingId,
}) {
    return (
        <div className="sue-blog-page-section-heading">
            {eyebrow && (
                <span className="sue-blog-page-eyebrow">
                    {eyebrow}
                </span>
            )}

            <h2 id={headingId}>
                {heading}
            </h2>

            {description && (
                <p>{description}</p>
            )}
        </div>
    )
}

/* =========================================================
   FEATURED SECTION
   ========================================================= */

function FeaturedArticle({
    content,
    article,
    isLoading,
    error,
    onRetry,
}) {
    if (content.enabled === false) {
        return null
    }

    if (
        !article &&
        !isLoading &&
        !error
    ) {
        return null
    }

    return (
        <section
            className="sue-blog-page-featured"
            aria-labelledby="featured-blog-heading"
        >
            <div className="sue-blog-page-featured-inner">
                <SectionHeading
                    eyebrow={content.eyebrow}
                    heading={content.heading}
                    description={content.description}
                    headingId="featured-blog-heading"
                />

                {isLoading ? (
                    <div
                        className="sue-blog-page-featured-skeleton"
                        role="status"
                        aria-label="Loading featured article"
                    >
                        <span />
                        <span />
                    </div>
                ) : error ? (
                    <div
                        className="sue-blog-page-lookup-error"
                        role="alert"
                    >
                        <CircleAlert
                            size={19}
                            aria-hidden="true"
                        />

                        <span>
                            The featured article could not be loaded.
                        </span>

                        <button
                            type="button"
                            onClick={onRetry}
                        >
                            Retry
                        </button>
                    </div>
                ) : (
                    <BlogCard
                        article={article}
                        variant="featured"
                        className="sue-v2-featured-story"
                        priority
                        showAuthor
                        showDate
                        showCategory
                        showReadingTime
                        showExcerpt
                        showFeaturedBadge
                        settings={{
                            showAuthor: true,
                            showDate: true,
                            showCategory: true,
                            showReadingTime: true,
                            showExcerpt: true,
                            showFeaturedBadge: true,
                            excerptLength: 240,
                        }}
                    />
                )}
            </div>
        </section>
    )
}

/* =========================================================
   ACTIVE FILTER CHIPS
   ========================================================= */

function findLookupLabel(
    options,
    value
) {
    const match = options.find((option) => {
        if (typeof option === 'string') {
            return option === value
        }

        return [
            option?.value,
            option?.slug,
            option?.id,
            option?.publicId,
        ].some(
            (identifier) =>
                identifier !== undefined &&
                String(identifier) === value
        )
    })

    if (typeof match === 'string') {
        return match
    }

    return (
        match?.label ??
        match?.name ??
        match?.title ??
        match?.fullName ??
        value
    )
}

function createFilterChips(
    filters,
    categories,
    authors
) {
    const chips = []

    if (filters.search) {
        chips.push({
            key: 'search',
            label: `Search: ${filters.search}`,
            changes: {
                search: '',
            },
        })
    }

    if (filters.category) {
        chips.push({
            key: 'category',

            label: findLookupLabel(
                categories,
                filters.category
            ),

            changes: {
                category: '',
            },
        })
    }

    if (filters.author) {
        chips.push({
            key: 'author',

            label: findLookupLabel(
                authors,
                filters.author
            ),

            changes: {
                author: '',
            },
        })
    }

    if (filters.publishedWithin) {
        chips.push({
            key: 'publishedWithin',

            label:
                `Last ${filters.publishedWithin} days`,

            changes: {
                publishedWithin: '',
            },
        })
    }

    if (filters.featured) {
        chips.push({
            key: 'featured',
            label: 'Featured articles',

            changes: {
                featured: '',
            },
        })
    }

    if (
        filters.minReadingTime ||
        filters.maxReadingTime
    ) {
        let label

        if (
            filters.minReadingTime &&
            filters.maxReadingTime
        ) {
            label =
                `${filters.minReadingTime}–${filters.maxReadingTime} min`
        } else if (filters.minReadingTime) {
            label =
                `${filters.minReadingTime}+ min`
        } else {
            label =
                `Up to ${filters.maxReadingTime} min`
        }

        chips.push({
            key: 'readingTime',
            label,

            changes: {
                minReadingTime: '',
                maxReadingTime: '',
            },
        })
    }

    return chips
}

function ActiveFilters({
    filters,
    categories,
    authors,
    onChange,
    onClear,
}) {
    const chips = createFilterChips(
        filters,
        categories,
        authors
    )

    if (chips.length === 0) {
        return null
    }

    return (
        <div
            className="sue-blog-page-active-filters"
            aria-label="Active article filters"
        >
            <span className="sue-blog-page-active-label">
                Active filters:
            </span>

            {chips.map((chip) => (
                <button
                    key={chip.key}
                    type="button"
                    className="sue-blog-page-filter-chip"
                    aria-label={`Remove ${chip.label} filter`}
                    onClick={() =>
                        onChange(chip.changes)
                    }
                >
                    <span>{chip.label}</span>

                    <X
                        size={14}
                        aria-hidden="true"
                    />
                </button>
            ))}

            <button
                type="button"
                className="sue-blog-page-clear-filters"
                onClick={onClear}
            >
                Clear all
            </button>
        </div>
    )
}

/* =========================================================
   LOOKUP ERROR
   ========================================================= */

function LookupError({ onRetry }) {
    return (
        <div
            className="sue-blog-page-lookup-error"
            role="alert"
        >
            <CircleAlert
                size={18}
                aria-hidden="true"
            />

            <span>
                Some filter options are unavailable.
            </span>

            <button
                type="button"
                onClick={onRetry}
            >
                <RefreshCw
                    size={14}
                    aria-hidden="true"
                />

                Retry
            </button>
        </div>
    )
}

/* =========================================================
   MOBILE FILTER DRAWER
   ========================================================= */

function MobileFilterDrawer({
    isOpen,
    onClose,
    filterProps,
    activeFilterCount,
}) {
    const dialogRef = useRef(null)

    useEffect(() => {
        const dialog = dialogRef.current

        if (!dialog) {
            return undefined
        }

        if (isOpen && !dialog.open) {
            dialog.showModal()
        }

        if (!isOpen && dialog.open) {
            dialog.close()
        }

        if (!isOpen) {
            return undefined
        }

        const mediaQuery =
            window.matchMedia(
                '(min-width: 1025px)'
            )

        function handleResize(event) {
            if (event.matches) {
                onClose()
            }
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
        isOpen,
        onClose,
    ])

    useEffect(() => {
        if (!isOpen) {
            return undefined
        }

        const previousOverflow =
            document.body.style.overflow

        document.body.style.overflow =
            'hidden'

        return () => {
            document.body.style.overflow =
                previousOverflow
        }
    }, [isOpen])

    return (
        <dialog
            ref={dialogRef}
            className="sue-blog-page-filter-drawer"
            aria-labelledby="mobile-blog-filter-heading"
            onClose={onClose}
            onCancel={onClose}
            onClick={(event) => {
                if (
                    event.target ===
                    event.currentTarget
                ) {
                    onClose()
                }
            }}
        >
            <div className="sue-blog-page-drawer-inner">
                <header className="sue-blog-page-drawer-header">
                    <div>
                        <h2 id="mobile-blog-filter-heading">
                            Filter Articles
                        </h2>

                        <p>
                            {activeFilterCount} active filters
                        </p>
                    </div>

                    <button
                        type="button"
                        aria-label="Close article filters"
                        onClick={onClose}
                    >
                        <X
                            size={23}
                            aria-hidden="true"
                        />
                    </button>
                </header>

                <div className="sue-blog-page-drawer-content">
                    {isOpen && (
                        <BlogFilters
                            {...filterProps}
                            settings={{
                                ...filterProps.settings,
                                showHeading: false,
                            }}
                        />
                    )}
                </div>

                <footer className="sue-blog-page-drawer-footer">
                    <button
                        type="button"
                        className="sue-blog-page-primary-button"
                        onClick={onClose}
                    >
                        View Articles

                        <ArrowRight
                            size={18}
                            aria-hidden="true"
                        />
                    </button>
                </footer>
            </div>
        </dialog>
    )
}

/* =========================================================
   COMMUNITY CTA
   ========================================================= */

function CommunitySection({ content }) {
    if (content.enabled === false) {
        return null
    }

    return (
        <section className="sue-blog-page-community">
            <div className="sue-blog-page-community-inner">
                <div
                    className="sue-blog-page-community-icon"
                    aria-hidden="true"
                >
                    <BookOpen
                        size={42}
                        strokeWidth={1.2}
                    />

                    <Leaf
                        size={25}
                        strokeWidth={1.3}
                    />
                </div>

                <div className="sue-blog-page-community-content">
                    <span className="sue-blog-page-eyebrow">
                        {content.eyebrow}
                    </span>

                    <h2>{content.heading}</h2>

                    <p>{content.description}</p>

                    <div className="sue-blog-page-community-actions">
                        <Link
                            to={normalizeInternalLink(
                                content.primaryLink,
                                '/books'
                            )}
                            className="sue-blog-page-primary-button"
                        >
                            {content.primaryLabel}

                            <ArrowRight
                                size={17}
                                aria-hidden="true"
                            />
                        </Link>

                        <Link
                            to={normalizeInternalLink(
                                content.secondaryLink,
                                '/programs'
                            )}
                            className="sue-blog-page-secondary-button"
                        >
                            {content.secondaryLabel}
                        </Link>
                    </div>
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   MAIN BLOG PAGE
   ========================================================= */

export default function BlogPage({
    content: providedContent,
}) {
    const [
        searchParams,
        setSearchParams,
    ] = useSearchParams()

    const resultsRef = useRef(null)

    const [isFilterDrawerOpen, setIsFilterDrawerOpen] =
        useState(false)

    const content = useBlogContent(
        providedContent
    )

    const filters = useMemo(
        () => readFilters(searchParams),
        [searchParams]
    )

    const page = normalizePositiveInteger(
        searchParams.get('page'),
        1,
        Number.MAX_SAFE_INTEGER
    )

    const sort = normalizeSort(
        searchParams.get('sort')
    )

    const view = normalizeView(
        searchParams.get('view')
    )

    const limit = normalizePositiveInteger(
        content.catalogue.pageSize,
        normalizePositiveInteger(
            blogConfig.pageSize,
            9,
            48
        ),
        48
    )

    const columns = normalizePositiveInteger(
        content.catalogue.columns,
        3,
        4
    )

    const activeFilterCount =
        countActiveFilters(filters)

    const query = useMemo(
        () => createArticleQuery({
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

    const catalogue =
        useArticleCatalogue(query)

    const lookups = useBlogLookups()

    const featured = useFeaturedArticle(
        content.featured.enabled !== false &&
        activeFilterCount === 0 &&
        page === 1
    )

    useBlogSeo(
        content.seo,
        filters
    )

    const scrollToResults = useCallback(() => {
        resultsRef.current?.scrollIntoView({
            behavior: window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches
                ? 'instant'
                : 'smooth',

            block: 'start',
        })
    }, [])

    /* =====================================================
       FILTER HANDLERS
       ===================================================== */

    const handleFilterChange = useCallback(
        (changes) => {
            setSearchParams(
                (previous) => {
                    const next =
                        new URLSearchParams(previous)

                    const nextFilters =
                        normalizeFilters({
                            ...readFilters(previous),
                            ...changes,
                        })

                    FILTER_KEYS.forEach((key) => {
                        if (nextFilters[key]) {
                            next.set(
                                key,
                                nextFilters[key]
                            )
                        } else {
                            next.delete(key)
                        }
                    })

                    next.delete('page')

                    return next
                },
                {
                    replace:
                        Object.keys(changes).length === 1 &&
                        Object.hasOwn(changes, 'search'),
                }
            )
        },
        [setSearchParams]
    )

    const handleClearFilters = useCallback(() => {
        setSearchParams((previous) => {
            const next =
                new URLSearchParams(previous)

            FILTER_KEYS.forEach((key) => {
                next.delete(key)
            })

            next.delete('page')

            return next
        })
    }, [setSearchParams])

    /* =====================================================
       SORTING AND VIEW HANDLERS
       ===================================================== */

    function handleSortChange(value) {
        const nextSort =
            normalizeSort(value)

        setSearchParams((previous) => {
            const next =
                new URLSearchParams(previous)

            if (nextSort === 'newest') {
                next.delete('sort')
            } else {
                next.set('sort', nextSort)
            }

            next.delete('page')

            return next
        })
    }

    function handleViewChange(value) {
        const nextView =
            normalizeView(value)

        setSearchParams(
            (previous) => {
                const next =
                    new URLSearchParams(previous)

                if (nextView === 'grid') {
                    next.delete('view')
                } else {
                    next.set('view', nextView)
                }

                return next
            },
            {
                replace: true,
            }
        )
    }

    /* =====================================================
       PAGINATION HANDLER
       ===================================================== */

    function handlePageChange(value) {
        const nextPage =
            normalizePositiveInteger(
                value,
                1,
                Number.MAX_SAFE_INTEGER
            )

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

        scrollToResults()
    }

    /* =====================================================
       INVALID PAGE CORRECTION
       ===================================================== */

    useEffect(() => {
        if (
            catalogue.isLoading ||
            catalogue.isRefreshing ||
            catalogue.error ||
            !catalogue.pagination
        ) {
            return
        }

        const totalPages = Number(
            catalogue.pagination.totalPages ??
            catalogue.pagination.total_pages
        )

        if (
            !Number.isSafeInteger(totalPages) ||
            totalPages < 0 ||
            page <= Math.max(1, totalPages)
        ) {
            return
        }

        setSearchParams(
            (previous) => {
                const next =
                    new URLSearchParams(previous)

                if (totalPages <= 1) {
                    next.delete('page')
                } else {
                    next.set(
                        'page',
                        String(totalPages)
                    )
                }

                return next
            },
            {
                replace: true,
            }
        )
    }, [
        page,
        catalogue.pagination,
        catalogue.isLoading,
        catalogue.isRefreshing,
        catalogue.error,
        setSearchParams,
    ])

    const openFilters = useCallback(() => {
        setIsFilterDrawerOpen(true)
    }, [])

    const closeFilters = useCallback(() => {
        setIsFilterDrawerOpen(false)
    }, [])

    /* =====================================================
       COMPONENT CONFIGURATION
       ===================================================== */

    const showFilters =
        content.catalogue.showFilters !== false

    const filterProps = {
        filters,

        categories: lookups.categories,
        authors: lookups.authors,

        isLoadingCategories:
            lookups.isLoadingCategories,

        isLoadingAuthors:
            lookups.isLoadingAuthors,

        onFilterChange: handleFilterChange,
        onReset: handleClearFilters,

        settings: {
            showCategories:
                content.catalogue.showCategories !== false,

            showAuthors:
                content.catalogue.showAuthors !== false &&
                lookups.supportsAuthors,

            showPublicationPeriod:
                content.catalogue.showPublicationPeriod !== false,

            showReadingTime:
                content.catalogue.showReadingTime !== false,

            showFeatured:
                content.catalogue.showFeaturedFilter !== false,

            ...content.catalogue.filterSettings,
        },
    }

    const journalCategories = Array.from(new Map(
        lookups.categories.map((option) => {
            const value = typeof option === 'string' ? normalizeText(option) :
                String(option?.value ?? option?.slug ?? option?.id ?? option?.publicId ?? '').trim()
            const label = typeof option === 'string' ? value :
                String(option?.label ?? option?.name ?? option?.title ?? option?.fullName ?? '').trim()
            return [value, label]
        }).filter(([value, label]) => value && label)
    ))

    const gridSettings = {
        columns,

        showAuthor:
            content.catalogue.showAuthor !== false,

        showDate:
            content.catalogue.showDate !== false,

        showCategory:
            content.catalogue.showCategory !== false,

        showExcerpt:
            content.catalogue.showExcerpt !== false,

        showReadingTime:
            content.catalogue.showReadingDuration !== false,

        showFeaturedBadge:
            content.catalogue.showFeaturedBadge !== false,

        showSorting:
            content.catalogue.showSorting !== false,

        showViewToggle:
            content.catalogue.showViewToggle !== false,

        showMobileFilters: showFilters,

        skeletonCount: Math.min(limit, 12),
    }

    return (
        <div className="sue-blog-page sue-v2-journal-page">
            <div className="sue-blog-page-container">
                <BlogBreadcrumbs />
            </div>

            <BlogHero content={content.hero} />

            {content.hero.enabled === false && (
                <h1 className="sue-blog-page-visually-hidden">
                    {content.hero.heading}
                </h1>
            )}

            {activeFilterCount === 0 &&
                page === 1 && (
                    <FeaturedArticle
                        content={content.featured}
                        article={featured.article}
                        isLoading={featured.isLoading}
                        error={featured.error}
                        onRetry={featured.retry}
                    />
                )}

            <section
                id="blog-articles"
                ref={resultsRef}
                className="sue-blog-page-catalogue"
                aria-labelledby="blog-catalogue-heading"
            >
                <div className="sue-blog-page-container">
                    <SectionHeading
                        eyebrow={
                            content.catalogue.eyebrow
                        }
                        heading={
                            content.catalogue.heading
                        }
                        description={
                            content.catalogue.description
                        }
                        headingId="blog-catalogue-heading"
                    />

                    {showFilters && filterProps.settings.showCategories !== false &&
                        journalCategories.length > 0 && (
                            <nav className="sue-v2-journal-topics" aria-label="Journal topics">
                                <span>Explore by topic</span>
                                <div>
                                    <button type="button" aria-pressed={!filters.category}
                                        onClick={() => handleFilterChange({ category: '' })}>All articles</button>
                                    {journalCategories.map(([value, label]) => (
                                        <button key={value} type="button" aria-pressed={filters.category === value}
                                            onClick={() => handleFilterChange({ category: value })}>{label}</button>
                                    ))}
                                </div>
                            </nav>
                        )}

                    <div
                        className={[
                            'sue-blog-page-catalogue-layout',

                            !showFilters
                                ? 'sue-blog-page-catalogue-layout--full'
                                : '',
                        ].filter(Boolean).join(' ')}
                    >
                        {showFilters && (
                            <div className="sue-blog-page-sidebar">
                                <BlogFilters
                                    {...filterProps}
                                />
                            </div>
                        )}

                        <div className="sue-blog-page-results">
                            {(
                                lookups.categoryError ||
                                lookups.authorError
                            ) && showFilters && (
                                    <LookupError
                                        onRetry={lookups.retry}
                                    />
                                )}

                            <ActiveFilters
                                filters={filters}
                                categories={
                                    lookups.categories
                                }
                                authors={
                                    lookups.authors
                                }
                                onChange={
                                    handleFilterChange
                                }
                                onClear={
                                    handleClearFilters
                                }
                            />

                            <BlogGrid
                                articles={
                                    catalogue.articles
                                }
                                pagination={
                                    catalogue.pagination
                                }
                                sort={sort}
                                sortOptions={SORT_OPTIONS}
                                view={view}
                                activeFilterCount={
                                    activeFilterCount
                                }
                                isLoading={
                                    catalogue.isLoading
                                }
                                isRefreshing={
                                    catalogue.isRefreshing
                                }
                                error={catalogue.error}
                                onSortChange={
                                    handleSortChange
                                }
                                onViewChange={
                                    handleViewChange
                                }
                                onPageChange={
                                    handlePageChange
                                }
                                onOpenFilters={
                                    showFilters
                                        ? openFilters
                                        : undefined
                                }
                                onClearFilters={
                                    handleClearFilters
                                }
                                onRetry={catalogue.retry}
                                settings={gridSettings}
                            />
                        </div>
                    </div>
                </div>
            </section>

            <CommunitySection
                content={content.community}
            />

            {content.notice.enabled !== false &&
                content.notice.text && (
                    <div className="sue-blog-page-notice">
                        <Leaf
                            size={18}
                            strokeWidth={1.5}
                            aria-hidden="true"
                        />

                        <p>
                            {content.notice.text}
                        </p>
                    </div>
                )}

            {showFilters && (
                <MobileFilterDrawer
                    isOpen={isFilterDrawerOpen}
                    onClose={closeFilters}
                    filterProps={filterProps}
                    activeFilterCount={
                        activeFilterCount
                    }
                />
            )}
        </div>
    )
}
