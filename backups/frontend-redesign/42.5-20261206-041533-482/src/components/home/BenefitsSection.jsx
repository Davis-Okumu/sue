
/* =========================================================
   SUE — Books, Wellness & Growth
   Dynamic Homepage Benefits Section
   File: src/components/home/BenefitsSection.jsx
   ========================================================= */

import {
    useEffect,
    useId,
    useState,
} from 'react'

import {
    Truck,
    ShieldCheck,
    Leaf,
    Users,
    BookOpen,
    Heart,
    Package,
    CreditCard,
    Lock,
    Globe,
    Clock,
    Award,
    Headphones,
    CircleCheck,
    ShoppingBag,
    Sparkles,
    Gift,
    MapPin,
    RefreshCw,
    CircleAlert,
} from 'lucide-react'

import {
    getSectionContent,
} from '../../services/content.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './BenefitsSection.css'

/* =========================================================
   DEFAULT PRESENTATION SETTINGS
   ========================================================= */

const DEFAULT_SETTINGS = {
    enabled: true,

    heading: 'Why Choose SUE',

    showHeading: false,

    showIcons: true,

    showDescriptions: true,

    columns: 4,

    iconStyle: 'plain',

    textAlignment: 'left',
}

/* =========================================================
   SUPPORTED BENEFIT ICONS

   The backend stores icon identifiers as strings.
   React resolves those identifiers into icon components.
   ========================================================= */

const BENEFIT_ICONS = new Map([
    ['truck', Truck],

    ['delivery', Truck],

    ['shieldcheck', ShieldCheck],

    ['shield', ShieldCheck],

    ['payments', ShieldCheck],

    ['leaf', Leaf],

    ['wellness', Leaf],

    ['users', Users],

    ['community', Users],

    ['bookopen', BookOpen],

    ['book', BookOpen],

    ['heart', Heart],

    ['package', Package],

    ['creditcard', CreditCard],

    ['lock', Lock],

    ['globe', Globe],

    ['clock', Clock],

    ['award', Award],

    ['headphones', Headphones],

    ['support', Headphones],

    ['circlecheck', CircleCheck],

    ['check', CircleCheck],

    ['shoppingbag', ShoppingBag],

    ['sparkles', Sparkles],

    ['gift', Gift],

    ['mappin', MapPin],

    ['location', MapPin],
])

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : ''
}

function isContentObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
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

/* =========================================================
   NORMALIZE ICON IDENTIFIER
   ========================================================= */

function normalizeIconName(value) {
    return normalizeText(value)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
}

/* =========================================================
   RESOLVE BENEFIT ICON
   ========================================================= */

function getBenefitIcon(iconName, benefitId) {
    const normalizedIcon = normalizeIconName(
        iconName
    )

    const normalizedId = normalizeIconName(
        benefitId
    )

    return (
        BENEFIT_ICONS.get(normalizedIcon) ||
        BENEFIT_ICONS.get(normalizedId) ||
        CircleCheck
    )
}

/* =========================================================
   NORMALIZE COLUMN COUNT
   ========================================================= */

function normalizeColumns(value) {
    const columns = Number(value)

    if (
        !Number.isFinite(columns) ||
        columns < 1
    ) {
        return DEFAULT_SETTINGS.columns
    }

    return Math.min(
        Math.floor(columns),
        6
    )
}

/* =========================================================
   NORMALIZE SORT ORDER
   ========================================================= */

function normalizeSortOrder(value, index) {
    if (
        value == null ||
        value === ''
    ) {
        return (index + 1) * 10
    }

    const number = Number(value)

    return Number.isFinite(number)
        ? number
        : (index + 1) * 10
}

/* =========================================================
   NORMALIZE INDIVIDUAL BENEFIT
   ========================================================= */

function normalizeBenefit(benefit, index) {
    if (!isContentObject(benefit)) {
        return null
    }

    if (!isEnabled(benefit.enabled)) {
        return null
    }

    const title = normalizeText(
        benefit.title ??
        benefit.heading ??
        benefit.name
    )

    if (!title) {
        return null
    }

    const id = String(
        benefit.id ??
        benefit.publicId ??
        benefit.public_id ??
        benefit.key ??
        `benefit-${index + 1}`
    )

    return {
        id,

        title,

        description: normalizeText(
            benefit.description ??
            benefit.subtitle
        ),

        icon: normalizeText(
            benefit.icon ??
            benefit.iconName ??
            benefit.icon_name
        ),

        sortOrder: normalizeSortOrder(
            benefit.sortOrder ??
            benefit.sort_order,
            index
        ),

        showIcon: isEnabled(
            benefit.showIcon
        ),

        showDescription: isEnabled(
            benefit.showDescription
        ),
    }
}

/* =========================================================
   NORMALIZE BENEFITS COLLECTION
   ========================================================= */

function normalizeBenefits(items) {
    if (!Array.isArray(items)) {
        return []
    }

    const seen = new Set()

    return items
        .map(normalizeBenefit)
        .filter(Boolean)
        .filter((benefit) => {
            if (seen.has(benefit.id)) {
                return false
            }

            seen.add(benefit.id)

            return true
        })
        .sort(
            (first, second) =>
                first.sortOrder -
                second.sortOrder
        )
}

/* =========================================================
   BENEFIT ITEM COMPONENT
   ========================================================= */

function BenefitItem({
    benefit,

    showIcons = true,

    showDescriptions = true,
}) {
    const Icon = getBenefitIcon(
        benefit.icon,
        benefit.id
    )

    const shouldShowIcon =
        showIcons &&
        benefit.showIcon

    const shouldShowDescription =
        showDescriptions &&
        benefit.showDescription &&
        Boolean(benefit.description)

    return (
        <li
            className={[
                'sue-benefit-item',

                !shouldShowIcon
                    ? 'sue-benefit-item--without-icon'
                    : '',
            ].filter(Boolean).join(' ')}
        >
            {shouldShowIcon && (
                <div
                    className="sue-benefit-icon"
                    aria-hidden="true"
                >
                    <Icon />
                </div>
            )}

            <div className="sue-benefit-content">

                <h3 className="sue-benefit-title">
                    {benefit.title}
                </h3>

                {shouldShowDescription && (
                    <p className="sue-benefit-description">
                        {benefit.description}
                    </p>
                )}

            </div>
        </li>
    )
}

/* =========================================================
   LOADING SKELETON ITEM
   ========================================================= */

function BenefitSkeleton() {
    return (
        <li
            className="sue-benefit-item sue-benefit-item--loading"
            aria-hidden="true"
        >
            <div className="sue-benefit-skeleton sue-benefit-skeleton--icon" />

            <div className="sue-benefit-content">

                <div className="sue-benefit-skeleton sue-benefit-skeleton--title" />

                <div className="sue-benefit-skeleton sue-benefit-skeleton--description" />

            </div>
        </li>
    )
}

/* =========================================================
   BENEFITS LOADING STATE
   ========================================================= */

function BenefitsLoadingState() {
    return (
        <section
            className="sue-benefits sue-benefits--loading"
            aria-busy="true"
            aria-label="Loading store benefits"
        >
            <div className="sue-benefits-container">

                <ul className="sue-benefits-grid sue-benefits-grid--columns-4">

                    {Array.from(
                        { length: 4 },
                        (_, index) => (
                            <BenefitSkeleton
                                key={`benefit-skeleton-${index}`}
                            />
                        )
                    )}

                </ul>

            </div>
        </section>
    )
}

/* =========================================================
   BENEFITS ERROR STATE
   ========================================================= */

function BenefitsErrorState({ onRetry }) {
    return (
        <section
            className="sue-benefits sue-benefits--error"
            aria-label="Store benefits unavailable"
        >
            <div className="sue-benefits-container">

                <div className="sue-benefits-error-content">

                    <CircleAlert
                        className="sue-benefits-error-icon"
                        aria-hidden="true"
                    />

                    <p className="sue-benefits-error-message">
                        Unable to load store benefits.
                    </p>

                    <button
                        type="button"
                        className="sue-benefits-retry-button"
                        onClick={onRetry}
                    >
                        <RefreshCw aria-hidden="true" />

                        <span>
                            Try Again
                        </span>
                    </button>

                </div>

            </div>
        </section>
    )
}

/* =========================================================
   MAIN BENEFITS SECTION

   Supported usage:

   <BenefitsSection />

       Loads content through content.service.js.

   <BenefitsSection content={section.content} />

       Uses content supplied by the homepage service.

   <BenefitsSection
       content={section.content}
       benefits={section.content.items}
   />

       Uses an explicitly supplied benefits collection.

   <BenefitsSection content={null} />

       Hides the section.
   ========================================================= */

function BenefitsSection({
    content,

    benefits,

    className = '',
}) {
    const headingId = useId()

    const hasProvidedContent =
        content !== undefined

    const hasProvidedBenefits =
        benefits !== undefined

    const shouldFetch =
        !hasProvidedContent &&
        !hasProvidedBenefits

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
       FETCH BENEFITS CONTENT

       Only runs when the parent has not supplied content
       or an explicit benefits collection.
       ===================================================== */

    useEffect(() => {
        if (!shouldFetch) {
            return undefined
        }

        const controller = new AbortController()

        let active = true

        async function loadContent() {
            try {
                const result =
                    await getSectionContent(
                        'home',
                        'benefits',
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
        shouldFetch,

        requestVersion,
    ])

    /* =====================================================
       RESOLVE REQUEST STATE
       ===================================================== */

    const isCurrentRequest =
        requestState.version === requestVersion

    const isLoading =
        shouldFetch &&
        (
            !isCurrentRequest ||
            requestState.status === 'idle'
        )

    const hasError =
        shouldFetch &&
        isCurrentRequest &&
        requestState.status === 'error'

    /* =====================================================
       LOADING STATE
       ===================================================== */

    if (isLoading) {
        return <BenefitsLoadingState />
    }

    /* =====================================================
       ERROR STATE
       ===================================================== */

    if (hasError) {
        return (
            <BenefitsErrorState
                onRetry={() => {
                    setRequestVersion(
                        (previous) => previous + 1
                    )
                }}
            />
        )
    }

    /* =====================================================
       RESOLVE CONTENT
       ===================================================== */

    const resolvedContent = hasProvidedContent
        ? content
        : hasProvidedBenefits
            ? {}
            : requestState.content

    if (!isContentObject(resolvedContent)) {
        return null
    }

    const sectionContent = {
        ...DEFAULT_SETTINGS,

        ...resolvedContent,
    }

    /* =====================================================
       SECTION VISIBILITY
       ===================================================== */

    if (!isEnabled(sectionContent.enabled)) {
        return null
    }

    /* =====================================================
       RESOLVE BENEFITS COLLECTION
       ===================================================== */

    const resolvedBenefits = normalizeBenefits(
        hasProvidedBenefits
            ? benefits
            : sectionContent.items
    )

    if (resolvedBenefits.length === 0) {
        return null
    }

    /* =====================================================
       SECTION PRESENTATION SETTINGS
       ===================================================== */

    const heading =
        normalizeText(sectionContent.heading) ||
        DEFAULT_SETTINGS.heading

    const description = normalizeText(
        sectionContent.description
    )

    const showHeading = isEnabled(
        sectionContent.showHeading,
        false
    )

    const showIcons = isEnabled(
        sectionContent.showIcons
    )

    const showDescriptions = isEnabled(
        sectionContent.showDescriptions
    )

    const columns = Math.min(
        normalizeColumns(sectionContent.columns),
        resolvedBenefits.length
    )

    const iconStyle = [
        'plain',
        'circle',
        'square',
    ].includes(sectionContent.iconStyle)
        ? sectionContent.iconStyle
        : 'plain'

    const textAlignment =
        sectionContent.textAlignment === 'center'
            ? 'center'
            : 'left'

    /* =====================================================
       SECTION CLASSES
       ===================================================== */

    const sectionClasses = [
        'sue-benefits',

        `sue-benefits--icon-${iconStyle}`,

        `sue-benefits--align-${textAlignment}`,

        className,
    ].filter(Boolean).join(' ')

    const gridClasses = [
        'sue-benefits-grid',

        `sue-benefits-grid--columns-${columns}`,
    ].join(' ')

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <section
            className={sectionClasses}
            aria-labelledby={headingId}
        >
            <div className="sue-benefits-container">

                {/* ========================================
                    SECTION HEADING
                    ======================================== */}

                <div
                    className={
                        showHeading
                            ? 'sue-benefits-heading-wrapper'
                            : 'sr-only'
                    }
                >
                    <h2
                        id={headingId}
                        className="sue-benefits-heading"
                    >
                        {heading}
                    </h2>

                    {showHeading && description && (
                        <p className="sue-benefits-section-description">
                            {description}
                        </p>
                    )}
                </div>

                {/* ========================================
                    BENEFITS GRID
                    ======================================== */}

                <ul className={gridClasses}>

                    {resolvedBenefits.map((benefit) => (
                        <BenefitItem
                            key={benefit.id}
                            benefit={benefit}
                            showIcons={showIcons}
                            showDescriptions={showDescriptions}
                        />
                    ))}

                </ul>

            </div>
        </section>
    )
}

export default BenefitsSection
