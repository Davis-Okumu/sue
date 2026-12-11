
/* =========================================================
   SUE — Books, Wellness & Growth
   Homepage About Preview
   File: src/components/home/AboutPreview.jsx
   ========================================================= */

import {
    useEffect,
    useState,
} from 'react'

import { Link } from 'react-router-dom'

import {
    ArrowRight,
    Leaf,
    BookOpen,
    RefreshCw,
    CircleAlert,
} from 'lucide-react'

import {
    getAboutPreviewContent,
} from '../../services/content.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './AboutPreview.css'

/* =========================================================
   DEFAULT PRESENTATION SETTINGS
   ========================================================= */

const DEFAULT_SETTINGS = {
    enabled: true,

    showImage: true,

    showAction: true,

    imageAlignment: 'left',

    imagePosition: 'center',
}

/* =========================================================
   IMAGE POSITION VALIDATION
   ========================================================= */

const IMAGE_POSITIONS = [
    'center',
    'top',
    'bottom',
    'left',
    'right',
    'center top',
    'center bottom',
]

function getImagePosition(position) {
    return IMAGE_POSITIONS.includes(position)
        ? position
        : 'center'
}

/* =========================================================
   INTERNAL LINK VALIDATION
   ========================================================= */

function getActionPath(path) {
    if (
        typeof path === 'string' &&
        path.startsWith('/') &&
        !path.startsWith('//') &&
        !path.includes('\\')
    ) {
        return path
    }

    return '/about'
}

/* =========================================================
   PROFILE IMAGE FALLBACK
   ========================================================= */

function AboutImageFallback() {
    return (
        <div
            className="sue-about-preview-image-fallback"
            aria-hidden="true"
        >
            <div className="sue-about-preview-decoration sue-about-preview-decoration--first" />

            <div className="sue-about-preview-decoration sue-about-preview-decoration--second" />

            <div className="sue-about-preview-fallback-content">

                <div className="sue-about-preview-fallback-icon">

                    <Leaf className="sue-about-preview-fallback-leaf" />

                    <BookOpen className="sue-about-preview-fallback-book" />

                </div>

                <span className="sue-about-preview-fallback-brand">
                    SUE.
                </span>

                <span className="sue-about-preview-fallback-tagline">
                    Read. Reflect. Grow.
                </span>

            </div>
        </div>
    )
}

/* =========================================================
   PROFILE IMAGE
   ========================================================= */

function AboutImage({
    image,
    imageAlt,
    imagePosition,
}) {
    const [imageFailed, setImageFailed] =
        useState(false)

    if (!image || imageFailed) {
        return <AboutImageFallback />
    }

    return (
        <img
            src={image}
            alt={imageAlt || ''}
            className="sue-about-preview-image"
            width={600}
            height={700}
            loading="lazy"
            decoding="async"
            style={{
                objectPosition: getImagePosition(
                    imagePosition
                ),
            }}
            onError={() => setImageFailed(true)}
        />
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function AboutLoadingState() {
    return (
        <section
            className="sue-about-preview"
            aria-label="About SUE"
            aria-busy="true"
        >
            <div
                className="sue-about-preview-skeleton"
                role="status"
            >
                <span className="sr-only">
                    Loading information about SUE.
                </span>

                <div
                    className="sue-about-preview-skeleton-image"
                    aria-hidden="true"
                />

                <div
                    className="sue-about-preview-skeleton-content"
                    aria-hidden="true"
                >
                    <div className="sue-about-preview-skeleton-line sue-about-preview-skeleton-line--eyebrow" />

                    <div className="sue-about-preview-skeleton-line sue-about-preview-skeleton-line--heading" />

                    <div className="sue-about-preview-skeleton-line" />

                    <div className="sue-about-preview-skeleton-line" />

                    <div className="sue-about-preview-skeleton-line sue-about-preview-skeleton-line--short" />

                    <div className="sue-about-preview-skeleton-line sue-about-preview-skeleton-line--button" />

                </div>
            </div>
        </section>
    )
}

/* =========================================================
   ERROR STATE
   ========================================================= */

function AboutErrorState({ onRetry }) {
    return (
        <section
            className="sue-about-preview"
            aria-label="About SUE"
        >
            <div
                className="sue-about-preview-error"
                role="alert"
            >
                <CircleAlert aria-hidden="true" />

                <h3>
                    Unable to Load This Section
                </h3>

                <p>
                    Please try again to learn more about SUE.
                </p>

                <button
                    type="button"
                    className="sue-about-preview-retry"
                    onClick={onRetry}
                >
                    <RefreshCw aria-hidden="true" />

                    Try Again
                </button>

            </div>
        </section>
    )
}

/* =========================================================
   ABOUT PREVIEW COMPONENT
   ========================================================= */

function AboutPreview({
    content,
    className = '',
}) {
    const hasProvidedContent =
        content !== undefined

    const [requestVersion, setRequestVersion] =
        useState(0)

    const [requestState, setRequestState] =
        useState({
            status: 'idle',
            content: null,
            version: null,
        })

    /* =====================================================
       FETCH SECTION CONTENT
       ===================================================== */

    useEffect(() => {
        if (hasProvidedContent) {
            return
        }

        const controller = new AbortController()

        let active = true

        async function loadContent() {
            try {
                const result =
                    await getAboutPreviewContent({
                        signal: controller.signal,
                    })

                if (!active) {
                    return
                }

                setRequestState({
                    status: 'success',

                    content: result,

                    version: requestVersion,
                })
            } catch (error) {
                if (
                    !active ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                if (error?.status === 404) {
                    setRequestState({
                        status: 'success',

                        content: null,

                        version: requestVersion,
                    })

                    return
                }

                setRequestState({
                    status: 'error',

                    content: null,

                    version: requestVersion,
                })
            }
        }

        loadContent()

        return () => {
            active = false

            controller.abort()
        }
    }, [
        hasProvidedContent,
        requestVersion,
    ])

    /* =====================================================
       DERIVE DISPLAY STATE
       ===================================================== */

    const isLoading =
        !hasProvidedContent &&
        (
            requestState.status === 'idle' ||
            requestState.version !== requestVersion
        )

    const hasError =
        !hasProvidedContent &&
        !isLoading &&
        requestState.status === 'error'

    const resolvedContent = hasProvidedContent
        ? content
        : requestState.content

    function handleRetry() {
        setRequestVersion(
            (previous) => previous + 1
        )
    }

    /* =====================================================
       LOADING AND ERROR STATES
       ===================================================== */

    if (isLoading) {
        return <AboutLoadingState />
    }

    if (hasError) {
        return (
            <AboutErrorState
                onRetry={handleRetry}
            />
        )
    }

    /* =====================================================
       EMPTY OR DISABLED SECTION
       ===================================================== */

    if (
        !resolvedContent ||
        typeof resolvedContent !== 'object' ||
        Array.isArray(resolvedContent)
    ) {
        return null
    }

    const sectionContent = {
        ...DEFAULT_SETTINGS,
        ...resolvedContent,
    }

    if (
        sectionContent.enabled === false ||
        sectionContent.enabled === 0
    ) {
        return null
    }

    /* =====================================================
       NORMALIZE CONTENT
       ===================================================== */

    const heading =
        sectionContent.heading ||
        'About SUE'

    const image =
        sectionContent.image ||
        sectionContent.imageUrl ||
        sectionContent.image_url ||
        ''

    const imageAlt =
        sectionContent.imageAlt ||
        sectionContent.image_alt ||
        ''

    const paragraphs = Array.isArray(
        sectionContent.description
    )
        ? sectionContent.description.filter(
            (paragraph) =>
                typeof paragraph === 'string' &&
                paragraph.trim()
        )
        : String(sectionContent.description || '')
            .split(/\n+/)
            .map((paragraph) => paragraph.trim())
            .filter(Boolean)

    const showImage =
        sectionContent.showImage !== false &&
        sectionContent.showImage !== 0

    const showAction =
        sectionContent.showAction !== false &&
        sectionContent.showAction !== 0 &&
        Boolean(sectionContent.actionLabel)

    const imageAlignment =
        sectionContent.imageAlignment === 'right'
            ? 'right'
            : 'left'

    const sectionClasses = [
        'sue-about-preview',

        `sue-about-preview--image-${imageAlignment}`,

        !showImage
            ? 'sue-about-preview--without-image'
            : '',

        className,
    ]
        .filter(Boolean)
        .join(' ')

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <section
            className={sectionClasses}
            aria-labelledby="sue-about-preview-heading"
        >
            <div className="sue-about-preview-container">

                {/* ========================================
                    PROFILE IMAGE
                    ======================================== */}

                {showImage && (
                    <div className="sue-about-preview-visual">

                        <div className="sue-about-preview-image-wrapper">

                            <AboutImage
                                key={image}
                                image={image}
                                imageAlt={imageAlt}
                                imagePosition={
                                    sectionContent.imagePosition
                                }
                            />

                        </div>
                    </div>
                )}

                {/* ========================================
                    ABOUT CONTENT
                    ======================================== */}

                <div className="sue-about-preview-content">

                    {sectionContent.eyebrow && (
                        <span className="sue-about-preview-eyebrow">
                            {sectionContent.eyebrow}
                        </span>
                    )}

                    <h2
                        id="sue-about-preview-heading"
                        className="sue-about-preview-heading"
                    >
                        {heading}
                    </h2>

                    {sectionContent.subtitle && (
                        <p className="sue-about-preview-subtitle">
                            {sectionContent.subtitle}
                        </p>
                    )}

                    {paragraphs.length > 0 && (
                        <div className="sue-about-preview-description">

                            {paragraphs.map(
                                (paragraph, index) => (
                                    <p key={index}>
                                        {paragraph}
                                    </p>
                                )
                            )}

                        </div>
                    )}

                    {/* ====================================
                        ABOUT PAGE ACTION
                        ==================================== */}

                    {showAction && (
                        <Link
                            to={getActionPath(
                                sectionContent.actionPath
                            )}
                            className="sue-about-preview-action"
                        >
                            <span>
                                {sectionContent.actionLabel}
                            </span>

                            <ArrowRight aria-hidden="true" />

                        </Link>
                    )}

                </div>
            </div>
        </section>
    )
}

export default AboutPreview
