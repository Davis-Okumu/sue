
import {
    useCallback,
    useEffect,
    useMemo,
} from 'react'

import {
    AlertCircle,
    BookOpen,
    RefreshCw,
} from 'lucide-react'

import HeroSection from '../../components/home/HeroSection.jsx'
import BenefitsSection from '../../components/home/BenefitsSection.jsx'
import FeaturedBooks from '../../components/home/FeaturedBooks.jsx'
import WellnessPrograms from '../../components/home/WellnessPrograms.jsx'
import LatestBlog from '../../components/home/LatestBlog.jsx'
import AboutPreview from '../../components/home/AboutPreview.jsx'
import Newsletter from '../../components/home/Newsletter.jsx'

import { useHomePage } from '../../hooks/useHomePage.js'
import { useCart } from '../../hooks/useCart.js'

import {
    HOME_SECTION_KEYS,
} from '../../services/home.service.js'

import './HomePage.css'

/* =========================================================
   DEFAULT CONFIGURATION
   ========================================================= */

const DEFAULT_SEO = {
    title: 'SUE | Books, Wellness & Growth',

    description:
        'Discover inspiring books and meaningful wellness programs to nurture your mind, nourish your soul and enrich your life.',
}

const EMPTY_WISHLIST = Object.freeze([])

const SUPPORTED_SECTIONS = new Set(
    Object.values(HOME_SECTION_KEYS)
)

/* =========================================================
   SECTION NORMALIZATION
   ========================================================= */

function normalizeSections(sections) {
    if (!Array.isArray(sections)) {
        return []
    }

    const seenKeys = new Set()

    return sections
        .filter((section) => {
            if (
                !section ||
                !SUPPORTED_SECTIONS.has(section.key) ||
                section.enabled === false ||
                section.enabled === 0 ||
                seenKeys.has(section.key)
            ) {
                return false
            }

            seenKeys.add(section.key)

            return true
        })
        .sort(
            (first, second) =>
                Number(first.sortOrder ?? 0) -
                Number(second.sortOrder ?? 0)
        )
}

/* =========================================================
   COMMUNITY SECTION GROUPING
   ========================================================= */

function groupSections(sections) {
    const groups = []

    for (
        let index = 0;
        index < sections.length;
        index += 1
    ) {
        const current = sections[index]

        const next = sections[index + 1]

        const isCommunityPair =
            current.key === HOME_SECTION_KEYS.ABOUT_PREVIEW &&
            next?.key === HOME_SECTION_KEYS.NEWSLETTER

        const isReversedCommunityPair =
            current.key === HOME_SECTION_KEYS.NEWSLETTER &&
            next?.key === HOME_SECTION_KEYS.ABOUT_PREVIEW

        if (
            isCommunityPair ||
            isReversedCommunityPair
        ) {
            groups.push({
                key: 'community-section',
                type: 'community',
                sections: [current, next],
            })

            index += 1

            continue
        }

        groups.push({
            key: current.key,
            type: 'section',
            section: current,
        })
    }

    return groups
}

/* =========================================================
   SEO HELPERS
   ========================================================= */

function setMetaTag(attribute, name, value) {
    if (
        typeof value !== 'string' ||
        !value.trim()
    ) {
        return () => { }
    }

    const selector =
        `meta[${attribute}="${name}"]`

    let element =
        document.head.querySelector(selector)

    const existed = Boolean(element)

    const previousValue =
        element?.getAttribute('content')

    if (!element) {
        element = document.createElement('meta')

        element.setAttribute(attribute, name)

        document.head.appendChild(element)
    }

    element.setAttribute('content', value)

    return () => {
        if (!existed) {
            element.remove()

            return
        }

        if (previousValue === null) {
            element.removeAttribute('content')
        } else {
            element.setAttribute(
                'content',
                previousValue
            )
        }
    }
}

function setCanonicalUrl(value) {
    if (
        typeof value !== 'string' ||
        !value.trim()
    ) {
        return () => { }
    }

    let url

    try {
        url = new URL(
            value,
            window.location.origin
        )

        if (
            !['http:', 'https:'].includes(
                url.protocol
            )
        ) {
            return () => { }
        }
    } catch {
        return () => { }
    }

    let element = document.head.querySelector(
        'link[rel="canonical"]'
    )

    const existed = Boolean(element)

    const previousValue =
        element?.getAttribute('href')

    if (!element) {
        element = document.createElement('link')

        element.setAttribute(
            'rel',
            'canonical'
        )

        document.head.appendChild(element)
    }

    element.setAttribute(
        'href',
        url.href
    )

    return () => {
        if (!existed) {
            element.remove()

            return
        }

        if (previousValue === null) {
            element.removeAttribute('href')
        } else {
            element.setAttribute(
                'href',
                previousValue
            )
        }
    }
}

/* =========================================================
   HOMEPAGE SEO
   ========================================================= */

function useHomeSeo(seo) {
    const title =
        seo?.title || DEFAULT_SEO.title

    const description =
        seo?.description || DEFAULT_SEO.description

    const keywords = Array.isArray(seo?.keywords)
        ? seo.keywords.join(', ')
        : seo?.keywords

    const canonical =
        seo?.canonicalUrl ?? seo?.canonical

    const robots =
        seo?.robots || 'index, follow'

    const ogTitle =
        seo?.ogTitle || title

    const ogDescription =
        seo?.ogDescription || description

    const ogImage =
        seo?.ogImage ?? seo?.image

    useEffect(() => {
        const previousTitle = document.title

        document.title = title

        const cleanup = [
            setMetaTag(
                'name',
                'description',
                description
            ),

            setMetaTag(
                'name',
                'keywords',
                keywords
            ),

            setMetaTag(
                'name',
                'robots',
                robots
            ),

            setMetaTag(
                'property',
                'og:title',
                ogTitle
            ),

            setMetaTag(
                'property',
                'og:description',
                ogDescription
            ),

            setMetaTag(
                'property',
                'og:type',
                'website'
            ),

            setMetaTag(
                'property',
                'og:image',
                ogImage
            ),

            setMetaTag(
                'name',
                'twitter:card',
                'summary_large_image'
            ),

            setMetaTag(
                'name',
                'twitter:title',
                ogTitle
            ),

            setMetaTag(
                'name',
                'twitter:description',
                ogDescription
            ),

            setMetaTag(
                'name',
                'twitter:image',
                ogImage
            ),

            setCanonicalUrl(canonical),
        ]

        return () => {
            document.title = previousTitle

            cleanup.reverse().forEach(
                (restore) => restore()
            )
        }
    }, [
        title,
        description,
        keywords,
        robots,
        canonical,
        ogTitle,
        ogDescription,
        ogImage,
    ])
}

/* =========================================================
   LOADING SKELETON
   ========================================================= */

function HomePageSkeleton() {
    return (
        <div
            className="sue-home-skeleton"
            aria-busy="true"
            aria-label="Loading homepage"
        >
            <div className="sue-home-skeleton-hero">

                <div className="sue-home-skeleton-copy">

                    <div className="
                        sue-home-skeleton-block
                        sue-home-skeleton-eyebrow
                    " />

                    <div className="
                        sue-home-skeleton-block
                        sue-home-skeleton-heading
                    " />

                    <div className="
                        sue-home-skeleton-block
                        sue-home-skeleton-heading
                        sue-home-skeleton-heading--short
                    " />

                    <div className="
                        sue-home-skeleton-block
                        sue-home-skeleton-line
                    " />

                    <div className="
                        sue-home-skeleton-block
                        sue-home-skeleton-line
                        sue-home-skeleton-line--short
                    " />

                    <div className="sue-home-skeleton-actions">

                        <div className="
                            sue-home-skeleton-block
                            sue-home-skeleton-button
                        " />

                        <div className="
                            sue-home-skeleton-block
                            sue-home-skeleton-button
                        " />

                    </div>

                </div>

                <div className="
                    sue-home-skeleton-block
                    sue-home-skeleton-image
                " />

            </div>

            <div className="sue-home-skeleton-benefits">

                {Array.from(
                    { length: 4 },
                    (_, index) => (
                        <div
                            key={index}
                            className="
                                sue-home-skeleton-benefit
                            "
                        >
                            <div className="
                                sue-home-skeleton-block
                                sue-home-skeleton-icon
                            " />

                            <div className="
                                sue-home-skeleton-benefit-copy
                            ">
                                <div className="
                                    sue-home-skeleton-block
                                    sue-home-skeleton-line
                                " />

                                <div className="
                                    sue-home-skeleton-block
                                    sue-home-skeleton-line
                                    sue-home-skeleton-line--short
                                " />
                            </div>

                        </div>
                    )
                )}

            </div>

            <div className="sue-home-skeleton-books">

                {Array.from(
                    { length: 4 },
                    (_, index) => (
                        <div
                            key={index}
                            className="
                                sue-home-skeleton-book
                            "
                        >
                            <div className="
                                sue-home-skeleton-block
                                sue-home-skeleton-book-cover
                            " />

                            <div className="
                                sue-home-skeleton-block
                                sue-home-skeleton-line
                            " />

                            <div className="
                                sue-home-skeleton-block
                                sue-home-skeleton-line
                                sue-home-skeleton-line--short
                            " />

                        </div>
                    )
                )}

            </div>

        </div>
    )
}

/* =========================================================
   ERROR STATE
   ========================================================= */

function HomePageError({
    error,
    onRetry,
    isRetrying = false,
}) {
    return (
        <section
            className="sue-home-state"
            role="alert"
        >
            <div className="
                sue-home-state-icon
                sue-home-state-icon--error
            ">
                <AlertCircle
                    size={34}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </div>

            <h1>
                Unable to load the homepage
            </h1>

            <p>
                {error?.message ||
                    'Something went wrong while loading SUE. Please try again.'}
            </p>

            <button
                type="button"
                className="sue-home-retry-button"
                onClick={onRetry}
                disabled={
                    isRetrying ||
                    typeof onRetry !== 'function'
                }
            >
                <RefreshCw
                    size={18}
                    className={
                        isRetrying
                            ? 'sue-home-spinning'
                            : ''
                    }
                    aria-hidden="true"
                />

                {isRetrying
                    ? 'Loading...'
                    : 'Try Again'}
            </button>

        </section>
    )
}

/* =========================================================
   EMPTY STATE
   ========================================================= */

function HomePageEmpty({
    onRetry,
}) {
    return (
        <section className="sue-home-state">

            <div className="sue-home-state-icon">
                <BookOpen
                    size={36}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </div>

            <h1>
                Welcome to SUE
            </h1>

            <p>
                Our homepage content is currently
                unavailable. Please check back shortly.
            </p>

            {typeof onRetry === 'function' && (
                <button
                    type="button"
                    className="sue-home-retry-button"
                    onClick={onRetry}
                >
                    <RefreshCw
                        size={18}
                        aria-hidden="true"
                    />

                    Refresh Page
                </button>
            )}

        </section>
    )
}

/* =========================================================
   BACKGROUND REFRESH NOTICE
   ========================================================= */

function HomeRefreshNotice({
    error,
    isRefreshing,
    onRetry,
}) {
    if (!error && !isRefreshing) {
        return null
    }

    return (
        <div
            className={[
                'sue-home-refresh-notice',
                error
                    ? 'sue-home-refresh-notice--error'
                    : '',
            ]
                .filter(Boolean)
                .join(' ')}
            role="status"
        >
            {error ? (
                <AlertCircle
                    size={17}
                    aria-hidden="true"
                />
            ) : (
                <RefreshCw
                    size={17}
                    className="sue-home-spinning"
                    aria-hidden="true"
                />
            )}

            <span>
                {error
                    ? 'Unable to refresh content. Previously loaded content is being displayed.'
                    : 'Updating storefront content...'}
            </span>

            {error && (
                <button
                    type="button"
                    onClick={onRetry}
                    disabled={isRefreshing}
                >
                    Retry
                </button>
            )}

        </div>
    )
}

/* =========================================================
   DYNAMIC SECTION RENDERER
   ========================================================= */

function HomeSectionRenderer({
    section,
    onRetry,
    isRetrying,
    onAddToCart,
    onToggleWishlist,
    wishlistIds,
}) {
    if (!section) {
        return null
    }

    const {
        key,
        content,
        items,
        collectionError,
    } = section

    const sectionItems = Array.isArray(items)
        ? items
        : []

    switch (key) {
        case HOME_SECTION_KEYS.HERO:
            return (
                <HeroSection
                    content={content}
                />
            )

        case HOME_SECTION_KEYS.BENEFITS:
            return (
                <BenefitsSection
                    content={content}
                />
            )

        case HOME_SECTION_KEYS.FEATURED_BOOKS:
            return (
                <FeaturedBooks
                    content={content}
                    books={sectionItems}
                    collectionError={collectionError}
                    isRetrying={isRetrying}
                    onRetry={onRetry}
                    onAddToCart={onAddToCart}
                    onToggleWishlist={onToggleWishlist}
                    wishlistIds={wishlistIds}
                />
            )

        case HOME_SECTION_KEYS.WELLNESS_PROGRAMS:
            return (
                <WellnessPrograms
                    content={content}
                    programs={sectionItems}
                    collectionError={collectionError}
                    isRetrying={isRetrying}
                    onRetry={onRetry}
                />
            )

        case HOME_SECTION_KEYS.LATEST_BLOG:
            if (collectionError) {
                return (
                    <div
                        className="sue-home-collection-error"
                        role="status"
                    >
                        <AlertCircle
                            size={22}
                            aria-hidden="true"
                        />

                        <p>
                            Unable to load the latest articles.
                        </p>

                        <button
                            type="button"
                            onClick={onRetry}
                            disabled={isRetrying}
                        >
                            {isRetrying
                                ? 'Loading...'
                                : 'Try Again'}
                        </button>
                    </div>
                )
            }

            return (
                <LatestBlog
                    content={content}
                    articles={sectionItems}
                />
            )

        case HOME_SECTION_KEYS.ABOUT_PREVIEW:
            return (
                <AboutPreview
                    content={content}
                />
            )

        case HOME_SECTION_KEYS.NEWSLETTER:
            return (
                <Newsletter
                    content={content}
                    source="homepage"
                />
            )

        default:
            return null
    }
}

/* =========================================================
   COMMUNITY SECTION
   ========================================================= */

function CommunitySection({
    sections,
    rendererProps,
}) {
    return (
        <div className="sue-home-community">

            <div className="sue-home-community-container">

                {sections.map((section) => (
                    <div
                        key={section.key}
                        className={[
                            'sue-home-community-item',

                            section.key ===
                                HOME_SECTION_KEYS.ABOUT_PREVIEW
                                ? 'sue-home-community-about'
                                : 'sue-home-community-newsletter',
                        ].join(' ')}
                    >
                        <HomeSectionRenderer
                            {...rendererProps}
                            section={section}
                        />
                    </div>
                ))}

            </div>

        </div>
    )
}

/* =========================================================
   MAIN HOMEPAGE
   ========================================================= */

export default function HomePage({
    onAddToCart,
    onToggleWishlist,
    wishlistIds = EMPTY_WISHLIST,
}) {
    const {
        addToCart,
    } = useCart()

    const {
        seo,
        visibleSections,
        error,
        isLoading,
        isRefreshing,
        retry,
    } = useHomePage({
        enabled: true,
        includeDisabled: false,
        preserveDataOnError: true,
    })

    useHomeSeo(seo)

    /* =====================================================
       GLOBAL SHOPPING CART INTEGRATION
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
       DYNAMIC HOMEPAGE SECTIONS
       ===================================================== */

    const sections = useMemo(
        () => normalizeSections(
            visibleSections
        ),
        [visibleSections]
    )

    const sectionGroups = useMemo(
        () => groupSections(sections),
        [sections]
    )

    const hasContent = sections.length > 0

    const rendererProps = {
        onRetry: retry,

        isRetrying: isRefreshing,

        onAddToCart: handleAddToCart,

        onToggleWishlist,

        wishlistIds,
    }

    /* =====================================================
       INITIAL LOADING
       ===================================================== */

    if (isLoading && !hasContent) {
        return (
            <div className="sue-home-page">
                <HomePageSkeleton />
            </div>
        )
    }

    /* =====================================================
       INITIAL ERROR
       ===================================================== */

    if (error && !hasContent) {
        return (
            <div className="sue-home-page">

                <HomePageError
                    error={error}
                    onRetry={retry}
                    isRetrying={
                        isLoading ||
                        isRefreshing
                    }
                />

            </div>
        )
    }

    /* =====================================================
       EMPTY HOMEPAGE
       ===================================================== */

    if (!hasContent) {
        return (
            <div className="sue-home-page">

                <HomePageEmpty
                    onRetry={retry}
                />

            </div>
        )
    }

    /* =====================================================
       HOMEPAGE CONTENT
       ===================================================== */

    return (
        <div
            className="sue-home-page"
            aria-busy={isRefreshing}
        >
            <HomeRefreshNotice
                error={error}
                isRefreshing={isRefreshing}
                onRetry={retry}
            />

            {sectionGroups.map((group) => {
                if (group.type === 'community') {
                    return (
                        <CommunitySection
                            key={group.key}
                            sections={group.sections}
                            rendererProps={rendererProps}
                        />
                    )
                }

                return (
                    <HomeSectionRenderer
                        key={group.key}
                        {...rendererProps}
                        section={group.section}
                    />
                )
            })}

        </div>
    )
}
