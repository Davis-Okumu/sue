import './CinematicHero.css'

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
    RefreshCw,
    CircleAlert,
} from 'lucide-react'

import {
    getSectionContent,
} from '../../services/content.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import editorialReading from '../../assets/images/editorial/home-reading.jpg'
import './HeroSection.css'
import './HeroV2.css'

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

    const useOriginal = Boolean(source) && !imageFailed

    return (
        <figure className="sue-v2-hero-media">
            <img
                src={useOriginal ? source : editorialReading}
                alt={useOriginal ? alt : ''}
                loading="eager"
                fetchPriority="high"
                decoding="async"
                width={1200}
                height={800}
                style={{ objectPosition: useOriginal ? position : 'center' }}
                onError={useOriginal ? () => setImageFailed(true) : undefined}
            />
            {showOverlay && <div className="sue-v2-hero-overlay" aria-hidden="true" />}
        </figure>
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
                'sue-v2-hero-action',
                `sue-v2-hero-action--${variant}`,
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
        'sue-v2-hero',
        imageAlignment === 'left' ? 'sue-v2-hero--left' : '',
        (!showImage || !hasTextContent) ? 'sue-v2-hero--single' : '',
        className,
    ].filter(Boolean).join(' ')

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <section className={sectionClasses}
            aria-labelledby={hasHeading ? headingId : undefined}
            aria-label={!hasHeading ? 'Homepage introduction' : undefined}>
            {hasTextContent && (
                <div className="sue-v2-hero-copy">
                    {showEyebrow && <span className="sue-v2-hero-eyebrow">{eyebrow}</span>}
                    {hasHeading && (
                        <h1 id={headingId} className="sue-v2-hero-title">
                            {headingFirstLine || headingSecondLine ? (
                                <>
                                    {headingFirstLine && <span>{headingFirstLine}</span>}
                                    {headingSecondLine && <span>{headingSecondLine}</span>}
                                </>
                            ) : heading}
                        </h1>
                    )}
                    {showDescription && <p className="sue-v2-hero-description">{description}</p>}
                    {hasActions && (
                        <div className="sue-v2-hero-actions">
                            <HeroAction action={primaryAction} variant="primary" />
                            <HeroAction action={secondaryAction} variant="secondary" />
                        </div>
                    )}
                </div>
            )}
            {showImage && (
                <HeroImage key={imageSource || 'fallback'} source={imageSource}
                    alt={imageAlt} position={imagePosition} showOverlay={showOverlay} />
            )}
        </section>
    )
}

export default HeroSection
