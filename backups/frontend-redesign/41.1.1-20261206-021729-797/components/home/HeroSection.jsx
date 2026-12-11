
/* =========================================================
   SUE — Books, Wellness & Growth
   Dynamic Homepage Hero Section
   File: src/components/home/HeroSection.jsx
   ========================================================= */

import {
    useEffect,
    useId,
    useState,
} from 'react'

import { Link } from 'react-router-dom'

import {
    ArrowRight,
    BookOpen,
    Leaf,
    RefreshCw,
    CircleAlert,
} from 'lucide-react'

import {
    getSectionContent,
} from '../../services/content.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './HeroSection.css'

/* =========================================================
   DEFAULT PRESENTATION SETTINGS
   ========================================================= */

const DEFAULT_SETTINGS = {
    enabled: true,

    imagePosition: 'center',

    imageAlignment: 'right',

    showImage: true,

    showOverlay: true,

    showEyebrow: false,

    showDescription: true,

    showPrimaryAction: true,

    showSecondaryAction: true,
}

/* =========================================================
   ALLOWED IMAGE POSITIONS
   ========================================================= */

const IMAGE_POSITIONS = [
    'center',
    'top',
    'bottom',
    'left',
    'right',
    'center top',
    'center bottom',
    'left center',
    'right center',
    'left top',
    'right top',
    'left bottom',
    'right bottom',
]

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : ''
}

function isEnabled(value, fallback = true) {
    if (
        value === false ||
        value === 0 ||
        value === '0' ||
        value === 'false'
    ) {
        return false
    }

    if (
        value === true ||
        value === 1 ||
        value === '1' ||
        value === 'true'
    ) {
        return true
    }

    return fallback
}

function isContentObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

/* =========================================================
   IMAGE POSITION
   ========================================================= */

function getImagePosition(position) {
    return IMAGE_POSITIONS.includes(position)
        ? position
        : 'center'
}

/* =========================================================
   IMAGE URL VALIDATION
   ========================================================= */

function getImageSource(value) {
    const source = normalizeText(value)

    if (
        source.startsWith('/') &&
        !source.startsWith('//') &&
        !source.includes('\\')
    ) {
        return source
    }

    try {
        const url = new URL(source)

        if (
            url.protocol === 'https:' &&
            !url.username &&
            !url.password
        ) {
            return url.href
        }
    } catch {
        return ''
    }

    return ''
}

/* =========================================================
   INTERNAL ACTION PATH VALIDATION
   ========================================================= */

function getActionPath(value) {
    const path = normalizeText(value)

    if (
        path.startsWith('/') &&
        !path.startsWith('//') &&
        !path.includes('\\') &&
        !/[\u0000-\u001f\u007f]/u.test(path)
    ) {
        return path
    }

    return null
}

/* =========================================================
   NORMALIZE CALL-TO-ACTION
   ========================================================= */

function normalizeAction(
    action,
    defaultShowIcon = false
) {
    if (!isContentObject(action)) {
        return null
    }

    if (!isEnabled(action.enabled)) {
        return null
    }

    const label = normalizeText(action.label)

    const path = getActionPath(
        action.path ?? action.url
    )

    if (!label || !path) {
        return null
    }

    return {
        label,

        path,

        showIcon: isEnabled(
            action.showIcon,
            defaultShowIcon
        ),
    }
}

/* =========================================================
   HERO IMAGE FALLBACK
   ========================================================= */

function HeroImageFallback() {
    return (
        <div
            className="sue-hero-image-fallback"
            aria-hidden="true"
        >
            <div
                className={[
                    'sue-hero-fallback-decoration',
                    'sue-hero-fallback-decoration--first',
                ].join(' ')}
            />

            <div
                className={[
                    'sue-hero-fallback-decoration',
                    'sue-hero-fallback-decoration--second',
                ].join(' ')}
            />

            <div className="sue-hero-fallback-content">

                <div className="sue-hero-fallback-icon">

                    <Leaf
                        className="sue-hero-fallback-leaf"
                    />

                    <BookOpen
                        className="sue-hero-fallback-book"
                    />

                </div>

                <span className="sue-hero-fallback-brand">
                    SUE.
                </span>

                <span className="sue-hero-fallback-tagline">
                    Books · Wellness · Growth
                </span>

            </div>
        </div>
    )
}

/* =========================================================
   HERO IMAGE COMPONENT

   Remounts when the image source changes so that a
   previously failed image does not affect a new image.
   ========================================================= */

function HeroImage({
    source,
    alt,
    position,
    showOverlay,
}) {
    const [imageFailed, setImageFailed] =
        useState(false)

    const canDisplayImage =
        Boolean(source) && !imageFailed

    return (
        <div className="sue-hero-visual">

            <div className="sue-hero-image-wrapper">

                {canDisplayImage ? (
                    <img
                        src={source}
                        alt={alt}
                        className="sue-hero-image"
                        loading="eager"
                        fetchPriority="high"
                        decoding="async"
                        width={1200}
                        height={800}
                        style={{
                            objectPosition: position,
                        }}
                        onError={() => {
                            setImageFailed(true)
                        }}
                    />
                ) : (
                    <HeroImageFallback />
                )}

                {showOverlay && canDisplayImage && (
                    <div
                        className="sue-hero-image-gradient"
                        aria-hidden="true"
                    />
                )}

            </div>
        </div>
    )
}

/* =========================================================
   HERO ACTION BUTTON
   ========================================================= */

function HeroAction({
    action,
    variant = 'primary',
}) {
    if (!action) {
        return null
    }

    return (
        <Link
            to={action.path}
            className={[
                'sue-hero-button',
                `sue-hero-button--${variant}`,
            ].join(' ')}
        >
            <span>
                {action.label}
            </span>

            {action.showIcon && (
                <ArrowRight aria-hidden="true" />
            )}
        </Link>
    )
}

/* =========================================================
   HERO LOADING STATE
   ========================================================= */

function HeroLoadingState() {
    return (
        <section
            className="sue-hero sue-hero--loading"
            aria-busy="true"
            aria-label="Loading homepage introduction"
        >
            <div className="sue-hero-container">

                <div
                    className="sue-hero-content"
                    aria-hidden="true"
                >
                    <div className="sue-hero-content-inner">

                        <div className="sue-hero-skeleton sue-hero-skeleton--heading" />

                        <div className="sue-hero-skeleton sue-hero-skeleton--heading-short" />

                        <div className="sue-hero-skeleton-description">

                            <div className="sue-hero-skeleton sue-hero-skeleton--text" />

                            <div className="sue-hero-skeleton sue-hero-skeleton--text" />

                            <div className="sue-hero-skeleton sue-hero-skeleton--text-short" />

                        </div>

                        <div className="sue-hero-actions">

                            <div className="sue-hero-skeleton sue-hero-skeleton--button" />

                            <div className="sue-hero-skeleton sue-hero-skeleton--button" />

                        </div>

                    </div>
                </div>

                <div
                    className="sue-hero-visual"
                    aria-hidden="true"
                >
                    <div className="sue-hero-skeleton sue-hero-skeleton--image" />
                </div>

            </div>
        </section>
    )
}

/* =========================================================
   HERO ERROR STATE
   ========================================================= */

function HeroErrorState({ onRetry }) {
    return (
        <section
            className="sue-hero sue-hero--error"
            aria-label="Homepage introduction unavailable"
        >
            <div className="sue-hero-error-container">

                <div className="sue-hero-error-icon">
                    <CircleAlert aria-hidden="true" />
                </div>

                <h2 className="sue-hero-error-heading">
                    Unable to load the introduction
                </h2>

                <p className="sue-hero-error-description">
                    Please try again to view the latest
                    homepage content.
                </p>

                <button
                    type="button"
                    className="sue-hero-button sue-hero-button--primary"
                    onClick={onRetry}
                >
                    <RefreshCw aria-hidden="true" />

                    <span>
                        Try Again
                    </span>
                </button>

            </div>
        </section>
    )
}

/* =========================================================
   HERO SECTION COMPONENT

   Usage:

   <HeroSection />
       Loads content independently through the service.

   <HeroSection content={heroContent} />
       Uses supplied content without another API request.

   <HeroSection content={null} />
       Does not display the section.
   ========================================================= */

function HeroSection({
    content,

    className = '',
}) {
    const headingId = useId()

    const hasProvidedContent =
        content !== undefined

    /* =====================================================
       REQUEST STATE
       ===================================================== */

    const [requestVersion, setRequestVersion] =
        useState(0)

    const [requestState, setRequestState] =
        useState({
            version: -1,

            status: 'idle',

            content: null,
        })

    /* =====================================================
       LOAD CONTENT INDEPENDENTLY

       The final HomePage component will supply content,
       preventing this additional request.
       ===================================================== */

    useEffect(() => {
        if (hasProvidedContent) {
            return undefined
        }

        const controller = new AbortController()

        let active = true

        async function loadContent() {
            try {
                const result =
                    await getSectionContent(
                        'home',
                        'hero',
                        {
                            signal: controller.signal,
                        }
                    )

                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                setRequestState({
                    version: requestVersion,

                    status: 'success',

                    content: result,
                })
            } catch (error) {
                if (
                    !active ||
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                if (error?.status === 404) {
                    setRequestState({
                        version: requestVersion,

                        status: 'success',

                        content: null,
                    })

                    return
                }

                setRequestState({
                    version: requestVersion,

                    status: 'error',

                    content: null,
                })
            }
        }

        void loadContent()

        return () => {
            active = false

            controller.abort()
        }
    }, [
        hasProvidedContent,

        requestVersion,
    ])

    /* =====================================================
       RESOLVE CONTENT
       ===================================================== */

    const resolvedContent = hasProvidedContent
        ? content
        : requestState.content

    const isCurrentRequest =
        requestState.version === requestVersion

    const isLoading =
        !hasProvidedContent &&
        (
            !isCurrentRequest ||
            requestState.status === 'idle'
        )

    const hasError =
        !hasProvidedContent &&
        isCurrentRequest &&
        requestState.status === 'error'

    /* =====================================================
       LOADING STATE
       ===================================================== */

    if (isLoading) {
        return <HeroLoadingState />
    }

    /* =====================================================
       ERROR STATE
       ===================================================== */

    if (hasError) {
        return (
            <HeroErrorState
                onRetry={() => {
                    setRequestVersion(
                        (previous) => previous + 1
                    )
                }}
            />
        )
    }

    /* =====================================================
       SECTION VISIBILITY
       ===================================================== */

    if (!isContentObject(resolvedContent)) {
        return null
    }

    const sectionContent = {
        ...DEFAULT_SETTINGS,

        ...resolvedContent,
    }

    if (!isEnabled(sectionContent.enabled)) {
        return null
    }

    /* =====================================================
       NORMALIZE TEXT CONTENT
       ===================================================== */

    const eyebrow = normalizeText(
        sectionContent.eyebrow
    )

    const headingFirstLine = normalizeText(
        sectionContent.headingFirstLine
    )

    const headingSecondLine = normalizeText(
        sectionContent.headingSecondLine
    )

    const heading = normalizeText(
        sectionContent.heading
    )

    const description = normalizeText(
        sectionContent.description
    )

    const hasHeading = Boolean(
        headingFirstLine ||
        headingSecondLine ||
        heading
    )

    const showEyebrow =
        isEnabled(
            sectionContent.showEyebrow,
            false
        ) &&
        Boolean(eyebrow)

    const showDescription =
        isEnabled(sectionContent.showDescription) &&
        Boolean(description)

    /* =====================================================
       NORMALIZE IMAGE SETTINGS
       ===================================================== */

    const imageSource = getImageSource(
        sectionContent.image ??
        sectionContent.imageUrl ??
        sectionContent.image_url
    )

    const imageAlt = normalizeText(
        sectionContent.imageAlt ??
        sectionContent.image_alt
    )

    const imagePosition = getImagePosition(
        sectionContent.imagePosition
    )

    const imageAlignment =
        sectionContent.imageAlignment === 'left'
            ? 'left'
            : 'right'

    const showImage = isEnabled(
        sectionContent.showImage
    )

    const showOverlay = isEnabled(
        sectionContent.showOverlay
    )

    /* =====================================================
       NORMALIZE ACTION BUTTONS
       ===================================================== */

    const primaryAction = isEnabled(
        sectionContent.showPrimaryAction
    )
        ? normalizeAction(
            sectionContent.primaryAction,
            true
        )
        : null

    const secondaryAction = isEnabled(
        sectionContent.showSecondaryAction
    )
        ? normalizeAction(
            sectionContent.secondaryAction,
            false
        )
        : null

    const hasActions = Boolean(
        primaryAction || secondaryAction
    )

    const hasTextContent = Boolean(
        showEyebrow ||
        hasHeading ||
        showDescription ||
        hasActions
    )

    if (!hasTextContent && !showImage) {
        return null
    }

    /* =====================================================
       SECTION CLASSES
       ===================================================== */

    const sectionClasses = [
        'sue-hero',

        `sue-hero--image-${imageAlignment}`,

        !showImage
            ? 'sue-hero--without-image'
            : '',

        !hasTextContent
            ? 'sue-hero--without-content'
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
            aria-labelledby={
                hasHeading
                    ? headingId
                    : undefined
            }
            aria-label={
                !hasHeading
                    ? 'Homepage introduction'
                    : undefined
            }
        >
            <div className="sue-hero-container">

                {/* ========================================
                    HERO TEXT CONTENT
                    ======================================== */}

                {hasTextContent && (
                    <div className="sue-hero-content">

                        <div className="sue-hero-content-inner">

                            {/* Optional eyebrow */}

                            {showEyebrow && (
                                <span className="sue-hero-eyebrow">
                                    {eyebrow}
                                </span>
                            )}

                            {/* Main heading */}

                            {hasHeading && (
                                <h1
                                    id={headingId}
                                    className="sue-hero-heading"
                                >
                                    {headingFirstLine ||
                                        headingSecondLine ? (
                                        <>
                                            {headingFirstLine && (
                                                <span className="sue-hero-heading-line">
                                                    {headingFirstLine}
                                                </span>
                                            )}

                                            {headingSecondLine && (
                                                <span className="sue-hero-heading-line">
                                                    {headingSecondLine}
                                                </span>
                                            )}
                                        </>
                                    ) : (
                                        heading
                                    )}
                                </h1>
                            )}

                            {/* Description */}

                            {showDescription && (
                                <p className="sue-hero-description">
                                    {description}
                                </p>
                            )}

                            {/* Call-to-action buttons */}

                            {hasActions && (
                                <div className="sue-hero-actions">

                                    <HeroAction
                                        action={primaryAction}
                                        variant="primary"
                                    />

                                    <HeroAction
                                        action={secondaryAction}
                                        variant="secondary"
                                    />

                                </div>
                            )}

                        </div>
                    </div>
                )}

                {/* ========================================
                    HERO IMAGE
                    ======================================== */}

                {showImage && (
                    <HeroImage
                        key={imageSource || 'fallback'}
                        source={imageSource}
                        alt={imageAlt}
                        position={imagePosition}
                        showOverlay={showOverlay}
                    />
                )}

            </div>
        </section>
    )
}

export default HeroSection
