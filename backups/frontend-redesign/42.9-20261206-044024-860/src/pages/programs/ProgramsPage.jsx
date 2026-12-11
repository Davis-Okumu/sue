import CinematicWellness from '../../components/programs/CinematicWellness.jsx'
import {
    programsConfig,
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
    ChevronRight,
    CircleAlert,
    Leaf,
    RefreshCw,
    X,
} from 'lucide-react'

import ProgramFilters from '../../components/programs/ProgramFilters.jsx'
import ProgramGrid from '../../components/programs/ProgramGrid.jsx'

import {
    getPrograms,
    getProgramCategories,
    getProgramDeliveryFormats,
} from '../../services/programs.service.js'

import {
    getPageContent,
} from '../../services/content.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './ProgramsPage.css'
import '../../components/programs/EditorialPrograms.css'

/* =========================================================
   DEFAULT CONFIGURATION
   ========================================================= */

const DEFAULT_PAGE_SIZE = 9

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

const FILTER_KEYS = Object.keys(
    DEFAULT_FILTERS
)

const BOOLEAN_FILTER_KEYS = [
    'registrationOpen',
    'free',
    'upcoming',
]

const SORT_OPTIONS = [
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

const DEFAULT_CONTENT = {
    hero: {
        enabled: true,

        eyebrow: 'SUE WELLNESS',

        heading: 'Make Space for Your Wellbeing',

        description:
            'Explore meaningful programs designed to encourage reflection, everyday wellbeing and personal growth.',

        image: null,

        imageAlt:
            'A peaceful and welcoming wellness space',

        showImage: true,

        showEyebrow: true,

        showBreadcrumbs: true,
    },

    catalogue: {
        heading: 'Explore Our Programs',

        description:
            'Discover learning experiences that suit your interests, schedule and personal goals.',

        pageSize: DEFAULT_PAGE_SIZE,

        columns: 3,

        showFilters: true,

        showActiveFilters: true,

        showHeading: true,

        showDescription: true,

        showSorting: true,

        showViewToggle: true,

        showPrice: true,

        showCategory: true,

        showDate: true,

        showAvailability: true,

        showRegistration: true,

        filterSettings: {},
    },

    contact: {
        enabled: true,

        eyebrow: 'WE ARE HERE TO HELP',

        heading: 'Not Sure Where to Begin?',

        description:
            'Have questions about our programs, schedules or participation requirements? Get in touch to learn more.',

        actionLabel: 'Contact Us',

        actionPath: '/contact',
    },

    notice: {
        enabled: true,

        text:
            'Our wellness programs are intended for education and personal development. They are not a substitute for professional medical or mental health care.',
    },

    seo: {
        title:
            'Wellness Programs | SUE',

        description:
            'Explore wellness programs, mindfulness workshops and personal development experiences at SUE.',
    },
}

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeText(value) {
    return value === null ||
        value === undefined
        ? ''
        : String(value).trim()
}

function isEnabled(value) {
    return ![
        false,
        0,
        '0',
        'false',
    ].includes(value)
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

function normalizeBooleanFilter(value) {
    const normalized = normalizeText(
        value
    ).toLowerCase()

    return ['true', 'false'].includes(
        normalized
    )
        ? normalized
        : ''
}

function normalizePrice(value) {
    const text = normalizeText(value)

    if (!text) {
        return ''
    }

    const number = Number(text)

    return Number.isFinite(number) &&
        number >= 0
        ? String(number)
        : ''
}

function normalizeSort(value) {
    return SORT_OPTIONS.some(
        (option) => option.value === value
    )
        ? value
        : 'featured'
}

function normalizeView(value) {
    return value === 'list'
        ? 'list'
        : 'grid'
}

function normalizeImage(value) {
    const image = normalizeText(value)

    if (
        image.startsWith('/') &&
        !image.startsWith('//') &&
        !image.includes('\\')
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

function normalizeInternalPath(
    value,
    fallback = '/contact'
) {
    const path = normalizeText(value)

    return path.startsWith('/') &&
        !path.startsWith('//') &&
        !path.includes('\\')
        ? path
        : fallback
}

/* =========================================================
   CONTENT CONFIGURATION
   ========================================================= */

function normalizeContent(content) {
    const source =
        content &&
            typeof content === 'object'
            ? content
            : {}

    return {
        hero: {
            ...DEFAULT_CONTENT.hero,
            ...(source.hero ?? {}),
        },

        catalogue: {
            ...DEFAULT_CONTENT.catalogue,
            ...(source.catalogue ?? {}),
        },

        contact: {
            ...DEFAULT_CONTENT.contact,
            ...(source.contact ?? {}),
        },

        notice: {
            ...DEFAULT_CONTENT.notice,
            ...(source.notice ?? {}),
        },

        seo: {
            ...DEFAULT_CONTENT.seo,
            ...(source.seo ?? {}),
        },
    }
}

/* =========================================================
   URL FILTERS
   ========================================================= */

function readFilters(searchParams) {
    const filters = {
        ...DEFAULT_FILTERS,
    }

    FILTER_KEYS.forEach((key) => {
        const value = searchParams.get(key)

        if (
            BOOLEAN_FILTER_KEYS.includes(key)
        ) {
            filters[key] =
                normalizeBooleanFilter(value)

            return
        }

        if (
            key === 'minPrice' ||
            key === 'maxPrice'
        ) {
            filters[key] =
                normalizePrice(value)

            return
        }

        filters[key] = normalizeText(
            value
        ).slice(0, 200)
    })

    if (
        filters.minPrice !== '' &&
        filters.maxPrice !== '' &&
        Number(filters.minPrice) >
        Number(filters.maxPrice)
    ) {
        filters.minPrice = ''
        filters.maxPrice = ''
    }

    return filters
}

function createProgramQuery(
    filters,
    page,
    limit,
    sort
) {
    const query = {
        page,
        limit,
        sort,
    }

    FILTER_KEYS.forEach((key) => {
        const value = filters[key]

        if (
            value === '' ||
            value === null ||
            value === undefined
        ) {
            return
        }

        if (
            BOOLEAN_FILTER_KEYS.includes(key)
        ) {
            query[key] = value === 'true'

            return
        }

        if (
            key === 'minPrice' ||
            key === 'maxPrice'
        ) {
            query[key] = Number(value)

            return
        }

        query[key] = value
    })

    return query
}

function countActiveFilters(filters) {
    return FILTER_KEYS.filter(
        (key) => filters[key] !== ''
    ).length
}

/* =========================================================
   DYNAMIC FILTER LABELS
   ========================================================= */

function getOptionLabel(
    options,
    value
) {
    const option = options.find(
        (item) =>
            String(
                item?.value ??
                item?.slug ??
                item?.id ??
                item
            ) === String(value)
    )

    return normalizeText(
        option?.label ??
        option?.name ??
        option?.title ??
        option ??
        value
    )
}

function getActiveFilterItems(
    filters,
    categories,
    deliveryFormats
) {
    const items = []

    if (filters.search) {
        items.push({
            key: 'search',

            label:
                `Search: ${filters.search}`,
        })
    }

    if (filters.category) {
        items.push({
            key: 'category',

            label: getOptionLabel(
                categories,
                filters.category
            ),
        })
    }

    if (filters.deliveryFormat) {
        items.push({
            key: 'deliveryFormat',

            label: getOptionLabel(
                deliveryFormats,
                filters.deliveryFormat
            ),
        })
    }

    if (filters.registrationOpen) {
        items.push({
            key: 'registrationOpen',

            label:
                filters.registrationOpen === 'true'
                    ? 'Registration open'
                    : 'Registration closed',
        })
    }

    if (filters.free) {
        items.push({
            key: 'free',

            label:
                filters.free === 'true'
                    ? 'Free programs'
                    : 'Paid programs',
        })
    }

    if (filters.upcoming) {
        items.push({
            key: 'upcoming',

            label:
                filters.upcoming === 'true'
                    ? 'Upcoming programs'
                    : 'Non-upcoming programs',
        })
    }

    if (filters.minPrice !== '') {
        items.push({
            key: 'minPrice',

            label:
                `From KSh ${Number(
                    filters.minPrice
                ).toLocaleString('en-KE')}`,
        })
    }

    if (filters.maxPrice !== '') {
        items.push({
            key: 'maxPrice',

            label:
                `Up to KSh ${Number(
                    filters.maxPrice
                ).toLocaleString('en-KE')}`,
        })
    }

    return items
}

/* =========================================================
   PAGE CONTENT HOOK
   ========================================================= */

function useProgramsContent(
    providedContent
) {
    const [remoteContent, setRemoteContent] =
        useState(null)

    useEffect(() => {
        if (providedContent !== undefined) {
            return undefined
        }

        const controller =
            new AbortController()

        async function loadContent() {
            try {
                const response =
                    await getPageContent(
                        'programs',
                        {
                            signal:
                                controller.signal,
                        }
                    )

                if (!controller.signal.aborted) {
                    setRemoteContent(response)
                }
            } catch (error) {
                if (
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                // The catalogue remains available
                // using default presentation content.
            }
        }

        loadContent()

        return () => {
            controller.abort()
        }
    }, [providedContent])

    return useMemo(
        () => normalizeContent(
            providedContent ??
            remoteContent
        ),
        [
            providedContent,
            remoteContent,
        ]
    )
}

/* =========================================================
   PROGRAM LOOKUP DATA
   ========================================================= */

function useProgramLookups() {
    const [version, setVersion] =
        useState(0)

    const [state, setState] =
        useState({
            categories: [],
            deliveryFormats: [],
            isLoading: true,
            error: null,
        })

    useEffect(() => {
        const controller =
            new AbortController()

        async function loadLookups() {
            setState((previous) => ({
                ...previous,

                isLoading: true,

                error: null,
            }))

            const results =
                await Promise.allSettled([
                    getProgramCategories({
                        signal:
                            controller.signal,
                    }),

                    getProgramDeliveryFormats({
                        signal:
                            controller.signal,
                    }),
                ])

            if (controller.signal.aborted) {
                return
            }

            const [
                categoryResult,
                formatResult,
            ] = results

            const hasError = results.some(
                (result) =>
                    result.status === 'rejected'
            )

            setState((previous) => ({
                categories:
                    categoryResult.status ===
                        'fulfilled' &&
                        Array.isArray(
                            categoryResult.value
                        )
                        ? categoryResult.value
                        : previous.categories,

                deliveryFormats:
                    formatResult.status ===
                        'fulfilled' &&
                        Array.isArray(
                            formatResult.value
                        )
                        ? formatResult.value
                        : previous.deliveryFormats,

                isLoading: false,

                error: hasError
                    ? 'Some filter options could not be loaded.'
                    : null,
            }))
        }

        loadLookups()

        return () => {
            controller.abort()
        }
    }, [version])

    const retry = useCallback(() => {
        setVersion(
            (previous) => previous + 1
        )
    }, [])

    return {
        ...state,
        retry,
    }
}

/* =========================================================
   PROGRAM CATALOGUE HOOK
   ========================================================= */

function useProgramCatalogue(query) {
    const [version, setVersion] =
        useState(0)

    const requestKey = JSON.stringify(query)

    const [state, setState] =
        useState({
            requestKey: null,

            programs: [],

            pagination: null,

            isLoading: true,

            error: null,
        })

    useEffect(() => {
        const controller =
            new AbortController()

        const requestQuery =
            JSON.parse(requestKey)

        async function loadPrograms() {
            setState((previous) => ({
                requestKey,

                programs:
                    previous.requestKey ===
                        requestKey
                        ? previous.programs
                        : [],

                pagination:
                    previous.requestKey ===
                        requestKey
                        ? previous.pagination
                        : null,

                isLoading: true,

                error: null,
            }))

            try {
                const response =
                    await getPrograms({
                        ...requestQuery,

                        signal:
                            controller.signal,
                    })

                if (controller.signal.aborted) {
                    return
                }

                setState({
                    requestKey,

                    programs: Array.isArray(
                        response?.items
                    )
                        ? response.items
                        : [],

                    pagination:
                        response?.pagination ??
                        null,

                    isLoading: false,

                    error: null,
                })
            } catch (error) {
                if (
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setState((previous) => ({
                    ...previous,

                    requestKey,

                    isLoading: false,

                    error,
                }))
            }
        }

        loadPrograms()

        return () => {
            controller.abort()
        }
    }, [
        requestKey,
        version,
    ])

    const retry = useCallback(() => {
        setVersion(
            (previous) => previous + 1
        )
    }, [])

    const isCurrentRequest =
        state.requestKey === requestKey

    const programs = isCurrentRequest
        ? state.programs
        : []

    const isLoading =
        !isCurrentRequest ||
        state.isLoading

    return {
        programs,

        pagination: isCurrentRequest
            ? state.pagination
            : null,

        isLoading:
            isLoading &&
            programs.length === 0,

        isRefreshing:
            isLoading &&
            programs.length > 0,

        error: isCurrentRequest
            ? state.error
            : null,

        retry,
    }
}

/* =========================================================
   SEO
   ========================================================= */

function useProgramsSeo(seo) {
    useEffect(() => {
        const previousTitle =
            document.title

        let descriptionElement =
            document.querySelector(
                'meta[name="description"]'
            )

        const createdElement =
            !descriptionElement

        if (!descriptionElement) {
            descriptionElement =
                document.createElement('meta')

            descriptionElement.name =
                'description'

            document.head.appendChild(
                descriptionElement
            )
        }

        const previousDescription =
            descriptionElement.getAttribute(
                'content'
            )

        document.title =
            seo.title ||
            DEFAULT_CONTENT.seo.title

        descriptionElement.setAttribute(
            'content',

            seo.description ||
            DEFAULT_CONTENT.seo.description
        )

        return () => {
            document.title = previousTitle

            if (createdElement) {
                descriptionElement.remove()

                return
            }

            if (
                previousDescription === null
            ) {
                descriptionElement.removeAttribute(
                    'content'
                )
            } else {
                descriptionElement.setAttribute(
                    'content',
                    previousDescription
                )
            }
        }
    }, [
        seo.title,
        seo.description,
    ])
}

/* =========================================================
   BREADCRUMBS
   ========================================================= */

function ProgramsBreadcrumbs() {
    return (
        <nav
            className="sue-programs-breadcrumbs"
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
                Programs
            </span>
        </nav>
    )
}

/* =========================================================
   HERO IMAGE
   ========================================================= */

function ProgramsHeroImage({
    image,
    alt,
}) {
    const [hasError, setHasError] =
        useState(false)

    if (!image || hasError) {
        return (
            <div
                className="sue-programs-hero-image-fallback"
                aria-hidden="true"
            >
                <Leaf
                    size={76}
                    strokeWidth={0.8}
                />
            </div>
        )
    }

    return (
        <img
            src={image}
            alt={alt}
            width="900"
            height="650"
            fetchPriority="high"
            onError={() =>
                setHasError(true)
            }
        />
    )
}

/* =========================================================
   PAGE HERO
   ========================================================= */

function ProgramsHero({ content }) {
    if (!isEnabled(content.enabled)) {
        return null
    }

    const image = normalizeImage(
        content.image ??
        content.imageUrl
    )

    const showImage = isEnabled(content.showImage)

    return (
        <section
            className={[
                'sue-programs-hero',
                'sue-v2-programs-hero',

                showImage
                    ? 'has-image'
                    : '',
            ].filter(Boolean).join(' ')}
        >
            <div className="sue-programs-container">

                {isEnabled(
                    content.showBreadcrumbs
                ) && (
                        <ProgramsBreadcrumbs />
                    )}

                <div className="sue-programs-hero-layout">

                    <div className="sue-programs-hero-content">

                        {isEnabled(
                            content.showEyebrow
                        ) &&
                            content.eyebrow && (
                                <span className="sue-programs-eyebrow">

                                    <Leaf
                                        size={16}
                                        aria-hidden="true"
                                    />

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

                        <a className="sue-v2-programs-explore" href="#program-catalogue-heading">
                            Explore programs <ArrowRight size={18} aria-hidden="true" />
                        </a>
                    </div>

                    {showImage && (
                        <div className="sue-programs-hero-media">

                            <ProgramsHeroImage
                                key={image}
                                image={image}
                                alt={
                                    content.imageAlt ||
                                    ''
                                }
                            />

                        </div>
                    )}

                </div>

            </div>
        </section>
    )
}

/* =========================================================
   LOOKUP ERROR
   ========================================================= */

function LookupError({
    error,
    onRetry,
    isLoading,
}) {
    if (!error) {
        return null
    }

    return (
        <div
            className="sue-programs-lookup-error"
            role="alert"
        >
            <CircleAlert
                size={17}
                aria-hidden="true"
            />

            <div>

                <p>{error}</p>

                <button
                    type="button"
                    disabled={isLoading}
                    onClick={onRetry}
                >
                    <RefreshCw
                        size={13}
                        aria-hidden="true"
                    />

                    Retry
                </button>

            </div>

        </div>
    )
}

/* =========================================================
   FILTER SIDEBAR
   ========================================================= */

function ProgramsFilterPanel({
    filters,
    lookups,
    settings,
    onChange,
    onReset,
}) {
    return (
        <>
            <LookupError
                error={lookups.error}
                isLoading={lookups.isLoading}
                onRetry={lookups.retry}
            />

            <ProgramFilters
                filters={filters}
                categories={lookups.categories}
                deliveryFormats={
                    lookups.deliveryFormats
                }
                settings={settings}
                currency="KSh"
                isLoading={lookups.isLoading}
                onFilterChange={onChange}
                onReset={onReset}
            />
        </>
    )
}

/* =========================================================
   MOBILE FILTER DIALOG
   ========================================================= */

function MobileFilters({
    isOpen,
    onClose,
    filters,
    lookups,
    settings,
    onChange,
    onReset,
}) {
    const dialogRef = useRef(null)

    useEffect(() => {
        const dialog = dialogRef.current

        if (!dialog) {
            return
        }

        if (isOpen && !dialog.open) {
            dialog.showModal()
        }

        if (!isOpen && dialog.open) {
            dialog.close()
        }
    }, [isOpen])

    useEffect(() => {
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
    }, [onClose])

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
            className="sue-programs-mobile-dialog"
            aria-labelledby="program-mobile-filter-title"
            onClose={onClose}
            onCancel={(event) => {
                event.preventDefault()

                onClose()
            }}
            onClick={(event) => {
                if (
                    event.target ===
                    event.currentTarget
                ) {
                    onClose()
                }
            }}
        >
            <div className="sue-programs-mobile-panel">

                <header className="sue-programs-mobile-header">

                    <h2 id="program-mobile-filter-title">
                        Filter Programs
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

                </header>

                <div className="sue-programs-mobile-body">

                    {isOpen && (
                        <ProgramsFilterPanel
                            filters={filters}
                            lookups={lookups}
                            settings={settings}
                            onChange={onChange}
                            onReset={onReset}
                        />
                    )}

                </div>

                <footer className="sue-programs-mobile-footer">

                    <button
                        type="button"
                        className="sue-programs-mobile-reset"
                        onClick={onReset}
                    >
                        Reset Filters
                    </button>

                    <button
                        type="button"
                        className="sue-programs-mobile-results"
                        onClick={onClose}
                    >
                        View Programs

                        <ArrowRight
                            size={17}
                            aria-hidden="true"
                        />
                    </button>

                </footer>

            </div>
        </dialog>
    )
}

/* =========================================================
   ACTIVE FILTER CHIPS
   ========================================================= */

function ActiveFilters({
    items,
    onRemove,
    onClear,
}) {
    if (!items.length) {
        return null
    }

    return (
        <div
            className="sue-programs-active-filters"
            aria-label="Active program filters"
        >
            <span className="sue-programs-active-label">
                Active filters:
            </span>

            {items.map((item) => (
                <button
                    key={item.key}
                    type="button"
                    className="sue-programs-filter-chip"
                    onClick={() =>
                        onRemove(item.key)
                    }
                    aria-label={
                        `Remove filter: ${item.label}`
                    }
                >
                    <span>
                        {item.label}
                    </span>

                    <X
                        size={14}
                        aria-hidden="true"
                    />

                </button>
            ))}

            <button
                type="button"
                className="sue-programs-clear-filters"
                onClick={onClear}
            >
                Clear all
            </button>

        </div>
    )
}

/* =========================================================
   WELLNESS NOTICE
   ========================================================= */

function WellnessNotice({
    content,
}) {
    if (
        !isEnabled(content.enabled) ||
        !content.text
    ) {
        return null
    }

    return (
        <div className="sue-programs-notice">

            <CircleAlert
                size={19}
                strokeWidth={1.6}
                aria-hidden="true"
            />

            <p>
                {content.text}
            </p>

        </div>
    )
}

/* =========================================================
   CONTACT SECTION
   ========================================================= */

function ProgramsContact({
    content,
}) {
    if (!isEnabled(content.enabled)) {
        return null
    }

    return (
        <section className="sue-programs-contact">

            <div className="sue-programs-container">

                <div className="sue-programs-contact-inner">

                    <div className="sue-programs-contact-icon">

                        <Leaf
                            size={40}
                            strokeWidth={1.2}
                            aria-hidden="true"
                        />

                    </div>

                    <div className="sue-programs-contact-content">

                        {content.eyebrow && (
                            <span className="sue-programs-eyebrow">
                                {content.eyebrow}
                            </span>
                        )}

                        <h2>
                            {content.heading}
                        </h2>

                        {content.description && (
                            <p>
                                {content.description}
                            </p>
                        )}

                    </div>

                    {content.actionLabel && (
                        <Link
                            to={normalizeInternalPath(
                                content.actionPath
                            )}
                            className="sue-programs-contact-button"
                        >
                            {content.actionLabel}

                            <ArrowRight
                                size={18}
                                aria-hidden="true"
                            />

                        </Link>
                    )}

                </div>

            </div>

        </section>
    )
}

/* =========================================================
   MAIN PROGRAMS PAGE
   ========================================================= */

function ProgramsPage({
    content: providedContent,
}) {
    const [
        searchParams,
        setSearchParams,
    ] = useSearchParams()

    const [
        isMobileFiltersOpen,
        setIsMobileFiltersOpen,
    ] = useState(false)

    const resultsRef = useRef(null)

    const content =
        useProgramsContent(providedContent)

    const filters = useMemo(
        () => readFilters(searchParams),
        [searchParams]
    )

    const page = normalizePositiveInteger(
        searchParams.get('page'),
        1,
        Number.MAX_SAFE_INTEGER
    )

    const pageSize =
        normalizePositiveInteger(
            content.catalogue.pageSize ??
            programsConfig.pageSize,

            DEFAULT_PAGE_SIZE,

            100
        )

    const sort = normalizeSort(
        searchParams.get('sort')
    )

    const view = normalizeView(
        searchParams.get('view')
    )

    const query = useMemo(
        () => createProgramQuery(
            filters,
            page,
            pageSize,
            sort
        ),
        [
            filters,
            page,
            pageSize,
            sort,
        ]
    )

    const lookups = useProgramLookups()

    const catalogue =
        useProgramCatalogue(query)

    const activeFilterCount =
        countActiveFilters(filters)

    const activeFilterItems =
        getActiveFilterItems(
            filters,
            lookups.categories,
            lookups.deliveryFormats
        )

    const showFilters = isEnabled(
        content.catalogue.showFilters
    )

    useProgramsSeo(content.seo)

    /* -----------------------------------------------------
       URL UPDATE HANDLER
       ----------------------------------------------------- */

    const updateSearchParams = useCallback(
        (
            changes,
            {
                resetPage = false,
                replace = false,
            } = {}
        ) => {
            setSearchParams(
                (previous) => {
                    const next =
                        new URLSearchParams(
                            previous
                        )

                    Object.entries(
                        changes
                    ).forEach(([key, value]) => {
                        if (
                            value === '' ||
                            value === null ||
                            value === undefined
                        ) {
                            next.delete(key)

                            return
                        }

                        next.set(
                            key,
                            String(value)
                        )
                    })

                    if (resetPage) {
                        next.delete('page')
                    }

                    return next
                },
                { replace }
            )
        },
        [setSearchParams]
    )

    /* -----------------------------------------------------
       FILTER HANDLERS
       ----------------------------------------------------- */

    const handleFilterChange =
        useCallback(
            (changes) => {
                const allowedChanges = {}

                FILTER_KEYS.forEach((key) => {
                    if (
                        Object.hasOwn(
                            changes,
                            key
                        )
                    ) {
                        allowedChanges[key] =
                            changes[key]
                    }
                })

                updateSearchParams(
                    allowedChanges,
                    {
                        resetPage: true,

                        replace:
                            Object.hasOwn(
                                allowedChanges,
                                'search'
                            ),
                    }
                )
            },
            [updateSearchParams]
        )

    const resetFilters = useCallback(() => {
        updateSearchParams(
            DEFAULT_FILTERS,
            {
                resetPage: true,
            }
        )
    }, [updateSearchParams])

    const removeFilter = useCallback(
        (key) => {
            if (!FILTER_KEYS.includes(key)) {
                return
            }

            updateSearchParams(
                {
                    [key]: '',
                },
                {
                    resetPage: true,
                }
            )
        },
        [updateSearchParams]
    )

    /* -----------------------------------------------------
       SORTING AND PAGINATION
       ----------------------------------------------------- */

    const handleSortChange = useCallback(
        (nextSort) => {
            const normalized =
                normalizeSort(nextSort)

            updateSearchParams(
                {
                    sort:
                        normalized === 'featured'
                            ? ''
                            : normalized,
                },
                {
                    resetPage: true,
                }
            )
        },
        [updateSearchParams]
    )

    const handleViewChange = useCallback(
        (nextView) => {
            updateSearchParams(
                {
                    view:
                        nextView === 'list'
                            ? 'list'
                            : '',
                },
                {
                    replace: true,
                }
            )
        },
        [updateSearchParams]
    )

    const handlePageChange = useCallback(
        (nextPage) => {
            updateSearchParams({
                page:
                    nextPage === 1
                        ? ''
                        : nextPage,
            })

            resultsRef.current?.scrollIntoView({
                behavior:
                    window.matchMedia(
                        '(prefers-reduced-motion: reduce)'
                    ).matches
                        ? 'auto'
                        : 'smooth',

                block: 'start',
            })
        },
        [updateSearchParams]
    )

    /* -----------------------------------------------------
       INVALID PAGE RECOVERY
       ----------------------------------------------------- */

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
            !Number.isFinite(totalPages) ||
            totalPages < 0
        ) {
            return
        }

        const lastPage =
            Math.max(1, totalPages)

        if (page > lastPage) {
            updateSearchParams(
                {
                    page:
                        lastPage === 1
                            ? ''
                            : lastPage,
                },
                {
                    replace: true,
                }
            )
        }
    }, [
        page,
        catalogue.pagination,
        catalogue.isLoading,
        catalogue.isRefreshing,
        catalogue.error,
        updateSearchParams,
    ])

    /* -----------------------------------------------------
       MOBILE FILTER HANDLERS
       ----------------------------------------------------- */

    const openMobileFilters =
        useCallback(() => {
            setIsMobileFiltersOpen(true)
        }, [])

    const closeMobileFilters =
        useCallback(() => {
            setIsMobileFiltersOpen(false)
        }, [])

    /* -----------------------------------------------------
       GRID SETTINGS
       ----------------------------------------------------- */

    // Use the same option identifiers as the existing filter panel.
    const quickCategories = Array.from(new Map(
        lookups.categories.map((item) => {
            const value = typeof item === 'string'
                ? item
                : normalizeText(item?.value ?? item?.slug ?? item?.id)
            const label = typeof item === 'string'
                ? item
                : normalizeText(item?.label ?? item?.name ?? item?.title)
            return [value, label]
        }).filter(([value, label]) => value && label)
    ))

    const gridSettings = {
        columns:
            content.catalogue.columns,

        showToolbar: true,

        showResultSummary: true,

        showSorting:
            content.catalogue.showSorting,

        showViewToggle:
            content.catalogue.showViewToggle,

        showPagination: true,

        showMobileFilters:
            showFilters,

        showPrice:
            content.catalogue.showPrice,

        showCategory:
            content.catalogue.showCategory,

        showDate:
            content.catalogue.showDate,

        showAvailability:
            content.catalogue.showAvailability,

        showRegistration:
            content.catalogue.showRegistration,

        skeletonCount:
            Math.min(pageSize, 9),
    }

    return (
        <div className="sue-programs-page sue-v2-programs-page">

            <ProgramsHero
                content={content.hero}
            />

            <section
                className="sue-programs-catalogue"
                aria-labelledby="program-catalogue-heading"
            >
                <div className="sue-programs-container">

                    <div className="sue-programs-section-heading">

                        <h2
                            id="program-catalogue-heading"
                            className={
                                isEnabled(
                                    content.catalogue.showHeading
                                )
                                    ? ''
                                    : 'sr-only'
                            }
                        >
                            {content.catalogue.heading}
                        </h2>

                        {isEnabled(
                            content.catalogue.showDescription
                        ) &&
                            content.catalogue.description && (
                                <p>
                                    {content.catalogue.description}
                                </p>
                            )}

                    </div>

                    {showFilters &&
                        isEnabled(content.catalogue.filterSettings?.showCategories) &&
                        quickCategories.length > 0 && (
                            <nav className="sue-v2-program-category-rail" aria-label="Program categories">
                                <span>Discover by interest</span>
                                <div className="sue-v2-program-category-options">
                                    <button type="button" aria-pressed={!filters.category}
                                        onClick={() => handleFilterChange({ category: '' })}>All programs</button>
                                    {quickCategories.map(([value, label]) => (
                                        <button key={value} type="button" aria-pressed={filters.category === value}
                                            onClick={() => handleFilterChange({ category: value })}>{label}</button>
                                    ))}
                                </div>
                            </nav>
                        )}

                    <div
                        className={[
                            'sue-programs-catalogue-layout',

                            !showFilters
                                ? 'without-sidebar'
                                : '',
                        ].filter(Boolean).join(' ')}
                    >
                        {showFilters && (
                            <aside
                                className="sue-programs-sidebar"
                                aria-label="Filter wellness programs"
                            >
                                <ProgramsFilterPanel
                                    filters={filters}
                                    lookups={lookups}
                                    settings={
                                        content.catalogue.filterSettings
                                    }
                                    onChange={
                                        handleFilterChange
                                    }
                                    onReset={resetFilters}
                                />
                            </aside>
                        )}

                        <div
                            ref={resultsRef}
                            className="sue-programs-results"
                        >
                            {isEnabled(
                                content.catalogue.showActiveFilters
                            ) && (
                                    <ActiveFilters
                                        items={activeFilterItems}
                                        onRemove={removeFilter}
                                        onClear={resetFilters}
                                    />
                                )}

                            <ProgramGrid
                                programs={
                                    catalogue.programs
                                }
                                pagination={
                                    catalogue.pagination
                                }
                                settings={gridSettings}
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
                                error={
                                    catalogue.error
                                }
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
                                        ? openMobileFilters
                                        : undefined
                                }
                                onClearFilters={
                                    activeFilterCount > 0
                                        ? resetFilters
                                        : undefined
                                }
                                onRetry={
                                    catalogue.retry
                                }
                            />

                            <WellnessNotice
                                content={content.notice}
                            />

                        </div>

                    </div>

                </div>
            </section>

            <ProgramsContact
                content={content.contact}
            />

            {showFilters && (
                <MobileFilters
                    isOpen={isMobileFiltersOpen}
                    onClose={closeMobileFilters}
                    filters={filters}
                    lookups={lookups}
                    settings={
                        content.catalogue.filterSettings
                    }
                    onChange={handleFilterChange}
                    onReset={resetFilters}
                />
            )}

        </div>
    )
}


export default function ProgramsPageCinematic(props) {
    return (
        <CinematicWellness variant="catalogue">
            <ProgramsPage {...props} />
        </CinematicWellness>
    )
}