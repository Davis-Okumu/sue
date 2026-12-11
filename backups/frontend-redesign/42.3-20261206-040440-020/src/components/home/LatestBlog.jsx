
/* =========================================================
   SUE — Books, Wellness & Growth
   Homepage Latest Blog Section
   File: src/components/home/LatestBlog.jsx
   ========================================================= */

import {
    useEffect,
    useState,
} from 'react'

import { Link } from 'react-router-dom'

import {
    ArrowRight,
    BookOpen,
    CircleAlert,
    RefreshCw,
} from 'lucide-react'

import BlogCard from '../blog/BlogCard.jsx'

import {
    getLatestArticles,
} from '../../services/blog.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './LatestBlog.css'

/* =========================================================
   DEFAULT SECTION CONTENT
   ========================================================= */

const DEFAULT_CONTENT = {
    eyebrow: 'The SUE Journal',

    heading: 'From Our Blog',

    description:
        'Find inspiration, thoughtful reflections and ' +
        'practical ideas for reading, wellbeing and ' +
        'personal growth.',

    actionLabel: 'Read Our Blog',

    actionPath: '/blog',
}

/* =========================================================
   LOADING SKELETON
   ========================================================= */

function BlogSkeleton() {
    return (
        <div
            className="sue-latest-blog-skeleton"
            aria-hidden="true"
        >
            <div className="sue-latest-blog-skeleton-image" />

            <div className="sue-latest-blog-skeleton-content">

                <div className="sue-latest-blog-skeleton-line sue-latest-blog-skeleton-line--short" />

                <div className="sue-latest-blog-skeleton-line sue-latest-blog-skeleton-line--title" />

                <div className="sue-latest-blog-skeleton-line" />

                <div className="sue-latest-blog-skeleton-line sue-latest-blog-skeleton-line--medium" />

                <div className="sue-latest-blog-skeleton-line sue-latest-blog-skeleton-line--action" />

            </div>
        </div>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function BlogLoadingState({ count }) {
    return (
        <div
            className="sue-latest-blog-grid"
            role="status"
            aria-live="polite"
            aria-busy="true"
        >
            <span className="sr-only">
                Loading latest articles.
            </span>

            {Array.from({ length: count }).map(
                (_, index) => (
                    <BlogSkeleton key={index} />
                )
            )}
        </div>
    )
}

/* =========================================================
   ERROR STATE
   ========================================================= */

function BlogErrorState({ onRetry }) {
    return (
        <div
            className="sue-latest-blog-state"
            role="alert"
        >
            <div className="sue-latest-blog-state-icon">
                <CircleAlert aria-hidden="true" />
            </div>

            <h3>
                Unable to Load Articles
            </h3>

            <p>
                We could not retrieve our latest articles.
                Please try again.
            </p>

            <button
                type="button"
                className="sue-latest-blog-retry"
                onClick={onRetry}
            >
                <RefreshCw aria-hidden="true" />

                <span>Try Again</span>
            </button>

        </div>
    )
}

/* =========================================================
   EMPTY STATE
   ========================================================= */

function BlogEmptyState() {
    return (
        <div className="sue-latest-blog-state">

            <div className="sue-latest-blog-state-icon">
                <BookOpen aria-hidden="true" />
            </div>

            <h3>
                New Stories Coming Soon
            </h3>

            <p>
                We are preparing more thoughtful articles
                and inspiration for your reading and
                wellbeing journey.
            </p>

        </div>
    )
}

/* =========================================================
   LATEST BLOG COMPONENT
   ========================================================= */

function LatestBlog({
    articles,
    content,
    limit = 3,
}) {
    const sectionContent = {
        ...DEFAULT_CONTENT,
        ...content,
    }

    const requestedLimit = Number(limit)

    const articleLimit = Number.isFinite(requestedLimit)
        ? Math.min(
            Math.max(Math.floor(requestedLimit), 1),
            3
        )
        : 3

    const hasProvidedArticles =
        Array.isArray(articles)

    const [requestVersion, setRequestVersion] =
        useState(0)

    const [requestState, setRequestState] =
        useState({
            articles: [],
            status: 'idle',
            requestKey: null,
        })

    const requestKey =
        `${articleLimit}:${requestVersion}`

    /* =====================================================
       FETCH ARTICLES
       ===================================================== */

    useEffect(() => {
        if (hasProvidedArticles) {
            return
        }

        const controller = new AbortController()

        let active = true

        async function loadArticles() {
            try {
                const result = await getLatestArticles(
                    articleLimit,
                    {
                        signal: controller.signal,
                    }
                )

                if (!active) {
                    return
                }

                setRequestState({
                    articles: Array.isArray(result)
                        ? result
                        : [],

                    status: 'success',

                    requestKey,
                })
            } catch (error) {
                if (
                    !active ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setRequestState({
                    articles: [],

                    status: 'error',

                    requestKey,
                })
            }
        }

        loadArticles()

        return () => {
            active = false

            controller.abort()
        }
    }, [
        articleLimit,
        hasProvidedArticles,
        requestKey,
    ])

    /* =====================================================
       DERIVE DISPLAY STATE
       ===================================================== */

    const isLoading =
        !hasProvidedArticles &&
        (
            requestState.status === 'idle' ||
            requestState.requestKey !== requestKey
        )

    const hasError =
        !hasProvidedArticles &&
        !isLoading &&
        requestState.status === 'error'

    const visibleArticles = (
        hasProvidedArticles
            ? articles
            : requestState.articles
    )
        .filter(Boolean)
        .slice(0, articleLimit)

    function handleRetry() {
        setRequestVersion(
            (previous) => previous + 1
        )
    }

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <section
            className="sue-latest-blog"
            aria-labelledby="sue-latest-blog-heading"
        >
            <div className="sue-latest-blog-container">

                {/* ========================================
                    SECTION INTRODUCTION
                    ======================================== */}

                <div className="sue-latest-blog-intro">

                    {sectionContent.eyebrow && (
                        <span className="sue-latest-blog-eyebrow">
                            {sectionContent.eyebrow}
                        </span>
                    )}

                    <h2
                        id="sue-latest-blog-heading"
                        className="sue-latest-blog-heading"
                    >
                        {sectionContent.heading}
                    </h2>

                    {sectionContent.description && (
                        <p className="sue-latest-blog-description">
                            {sectionContent.description}
                        </p>
                    )}

                    <Link
                        to={sectionContent.actionPath}
                        className="sue-latest-blog-view-all"
                    >
                        <span>
                            {sectionContent.actionLabel}
                        </span>

                        <ArrowRight aria-hidden="true" />
                    </Link>

                </div>

                {/* ========================================
                    ARTICLE CONTENT
                    ======================================== */}

                <div className="sue-latest-blog-content">

                    {isLoading ? (
                        <BlogLoadingState
                            count={articleLimit}
                        />
                    ) : hasError ? (
                        <BlogErrorState
                            onRetry={handleRetry}
                        />
                    ) : visibleArticles.length > 0 ? (
                        <ul
                            className="sue-latest-blog-grid sue-v2-journal-grid"
                            aria-label="Latest blog articles"
                        >
                            {visibleArticles.map((article) => (
                                <li
                                    key={
                                        article.id ??
                                        article.slug
                                    }
                                    className="sue-latest-blog-grid-item"
                                >
                                    <BlogCard
                                        article={article}
                                        showCategory={true}
                                        showAuthor={false}
                                        showDate={false}
                                        showReadingTime={true}
                                        showExcerpt={true}
                                        showFeaturedBadge={false}
                                    />
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <BlogEmptyState />
                    )}

                </div>
            </div>
        </section>
    )
}

export default LatestBlog
