

/* =========================================================
   SUE — Books, Wellness & Growth
   Dynamic Wellness Programs Section
   File: src/components/home/WellnessPrograms.jsx
   ========================================================= */

import {
    useEffect,
    useId,
    useState,
} from 'react'

import { Link } from 'react-router-dom'

import {
    ArrowRight,
    Leaf,
    CircleAlert,
    RefreshCw,
} from 'lucide-react'

import ProgramCard from '../programs/ProgramCard.jsx'

import {
    getHomeSection,
    HOME_SECTION_KEYS,
} from '../../services/home.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './WellnessPrograms.css'

/* =========================================================
   DEFAULT PRESENTATION SETTINGS
   ========================================================= */

const DEFAULT_SETTINGS = {
    enabled: true,

    eyebrow: 'Nurture Your Wellbeing',

    heading: 'Wellness Programs',

    description:
        'Take meaningful steps towards a more mindful ' +
        'and balanced life through our thoughtfully ' +
        'designed wellness programs.',

    actionLabel: 'Explore All Programs',

    actionPath: '/programs',

    limit: 3,

    columns: 3,

    showEyebrow: true,

    showDescription: true,

    showAction: true,

    showPrice: false,

    showCategory: false,

    showDate: false,

    showAvailability: false,

    showRegistration: false,

    showEmptyState: true,

    layout: 'side-by-side',
}

const EMPTY_PROGRAMS = Object.freeze([])

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : ''
}

function isObject(value) {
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

function normalizeInteger(
    value,
    fallback,
    maximum
) {
    const number = Number(value)

    if (
        !Number.isFinite(number) ||
        number < 1
    ) {
        return fallback
    }

    return Math.min(
        Math.floor(number),
        maximum
    )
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

    return '/programs'
}

/* =========================================================
   PROGRAM IDENTIFIER
   ========================================================= */

function getProgramIdentifier(program) {
    return (
        program?.id ??
        program?.publicId ??
        program?.public_id ??
        program?.slug ??
        null
    )
}

/* =========================================================
   NORMALIZE PROGRAM COLLECTION

   Preserves the order supplied by the homepage service.
   ========================================================= */

function normalizePrograms(programs, limit) {
    if (!Array.isArray(programs)) {
        return EMPTY_PROGRAMS
    }

    const seen = new Set()

    const excludedStatuses = new Set([
        'draft',
        'archived',
        'inactive',
        'deleted',
        'unpublished',
        'cancelled',
        'canceled',
    ])

    return programs
        .filter((program) => {
            if (!isObject(program)) {
                return false
            }

            const identifier =
                getProgramIdentifier(program)

            if (
                identifier == null ||
                identifier === ''
            ) {
                return false
            }

            const title = normalizeText(
                program.title ?? program.name
            )

            if (!title) {
                return false
            }

            const status = normalizeText(
                program.status
            ).toLowerCase()

            if (excludedStatuses.has(status)) {
                return false
            }

            const key = String(identifier)

            if (seen.has(key)) {
                return false
            }

            seen.add(key)

            return true
        })
        .slice(0, limit)
}

/* =========================================================
   REGISTRATION AVAILABILITY

   This is a presentation-level check only.

   The backend must independently validate registration
   deadlines, capacity, eligibility and program status.
   ========================================================= */

function canDisplayRegistration(program) {
    const registrationOpen =
        program.registrationOpen ??
        program.registration_open

    if (!isEnabled(registrationOpen, false)) {
        return false
    }

    const status = normalizeText(
        program.status
    ).toLowerCase()

    if (
        status &&
        ![
            'active',
            'published',
            'open',
        ].includes(status)
    ) {
        return false
    }

    const remainingSlots =
        program.remainingSlots ??
        program.remaining_slots

    if (
        remainingSlots != null &&
        remainingSlots !== ''
    ) {
        const slots = Number(remainingSlots)

        if (
            !Number.isFinite(slots) ||
            slots <= 0
        ) {
            return false
        }
    }

    const deadline =
        program.registrationDeadline ??
        program.registration_deadline

    if (deadline) {
        const deadlineTime =
            new Date(deadline).getTime()

        if (
            !Number.isFinite(deadlineTime) ||
            deadlineTime <= Date.now()
        ) {
            return false
        }
    }

    return true
}

/* =========================================================
   SECTION INTRODUCTION
   ========================================================= */

function WellnessProgramsIntro({
    settings,
    headingId,
}) {
    const eyebrow = normalizeText(
        settings.eyebrow
    )

    const heading =
        normalizeText(settings.heading) ||
        DEFAULT_SETTINGS.heading

    const description = normalizeText(
        settings.description
    )

    const actionLabel = normalizeText(
        settings.actionLabel
    )

    const actionPath = getActionPath(
        settings.actionPath
    )

    return (
        <div className="sue-wellness-intro">

            {isEnabled(settings.showEyebrow) &&
                eyebrow && (
                    <span className="sue-wellness-eyebrow">
                        {eyebrow}
                    </span>
                )}

            <h2
                id={headingId}
                className="sue-wellness-heading"
            >
                {heading}
            </h2>

            {isEnabled(settings.showDescription) &&
                description && (
                    <p className="sue-wellness-description">
                        {description}
                    </p>
                )}

            {isEnabled(settings.showAction) &&
                actionLabel && (
                    <Link
                        to={actionPath}
                        className="sue-wellness-view-all"
                    >
                        <span>{actionLabel}</span>

                        <ArrowRight aria-hidden="true" />
                    </Link>
                )}

        </div>
    )
}

/* =========================================================
   PROGRAM SKELETON CARD
   ========================================================= */

function ProgramSkeleton() {
    return (
        <li
            className="sue-wellness-program-item sue-wellness-program-item--loading"
            aria-hidden="true"
        >
            <div className="sue-wellness-skeleton-card">

                <div className="sue-wellness-skeleton sue-wellness-skeleton--image" />

                <div className="sue-wellness-skeleton-body">

                    <div className="sue-wellness-skeleton sue-wellness-skeleton--title" />

                    <div className="sue-wellness-skeleton sue-wellness-skeleton--title-short" />

                    <div className="sue-wellness-skeleton sue-wellness-skeleton--text" />

                    <div className="sue-wellness-skeleton sue-wellness-skeleton--text-short" />

                    <div className="sue-wellness-skeleton-metadata">

                        <div className="sue-wellness-skeleton sue-wellness-skeleton--metadata" />

                        <div className="sue-wellness-skeleton sue-wellness-skeleton--metadata" />

                    </div>

                    <div className="sue-wellness-skeleton sue-wellness-skeleton--button" />

                </div>
            </div>
        </li>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function WellnessProgramsLoading({
    columns = 3,
}) {
    return (
        <div
            className="sue-wellness-loading"
            role="status"
        >
            <span className="sr-only">
                Loading wellness programs
            </span>

            <ul
                className={[
                    'sue-wellness-grid',

                    `sue-wellness-grid--columns-${columns}`,

                    'sue-wellness-grid--loading',
                ].join(' ')}
            >
                {Array.from(
                    { length: columns },
                    (_, index) => (
                        <ProgramSkeleton
                            key={`program-skeleton-${index}`}
                        />
                    )
                )}
            </ul>
        </div>
    )
}

/* =========================================================
   EMPTY COLLECTION STATE
   ========================================================= */

function WellnessProgramsEmpty() {
    return (
        <div className="sue-wellness-state">

            <div className="sue-wellness-state-icon">
                <Leaf aria-hidden="true" />
            </div>

            <h3 className="sue-wellness-state-heading">
                New programs are coming
            </h3>

            <p className="sue-wellness-state-description">
                Explore our wellness programs and
                check back for upcoming sessions.
            </p>

            <Link
                to="/programs"
                className="sue-wellness-state-button"
            >
                <span>Explore Programs</span>

                <ArrowRight aria-hidden="true" />
            </Link>

        </div>
    )
}

/* =========================================================
   COLLECTION ERROR STATE
   ========================================================= */

function WellnessProgramsError({
    onRetry,
    isRetrying = false,
}) {
    return (
        <div
            className="sue-wellness-state sue-wellness-state--error"
            role="status"
        >
            <div className="sue-wellness-state-icon">
                <CircleAlert aria-hidden="true" />
            </div>

            <h3 className="sue-wellness-state-heading">
                Unable to load wellness programs
            </h3>

            <p className="sue-wellness-state-description">
                Please try again or visit our
                wellness programs page.
            </p>

            <div className="sue-wellness-state-actions">

                {typeof onRetry === 'function' && (
                    <button
                        type="button"
                        className="sue-wellness-state-button"
                        disabled={isRetrying}
                        onClick={onRetry}
                    >
                        <RefreshCw
                            className={
                                isRetrying
                                    ? 'sue-wellness-spinner'
                                    : undefined
                            }
                            aria-hidden="true"
                        />

                        <span>
                            {isRetrying
                                ? 'Loading...'
                                : 'Try Again'}
                        </span>
                    </button>
                )}

                <Link
                    to="/programs"
                    className="sue-wellness-state-link"
                >
                    Explore Programs
                </Link>

            </div>
        </div>
    )
}

/* =========================================================
   WELLNESS PROGRAMS GRID
   ========================================================= */

function WellnessProgramsGrid({
    programs,
    settings,
    columns,
}) {
    return (
        <ul
            className={[
                'sue-wellness-grid',

                `sue-wellness-grid--columns-${columns}`,
            ].join(' ')}
            aria-label="Wellness program collection"
        >
            {programs.map((program) => {
                const registrationAvailable =
                    canDisplayRegistration(program)

                const showRegistration =
                    isEnabled(
                        settings.showRegistration,
                        false
                    ) &&
                    registrationAvailable

                return (
                    <li
                        key={String(
                            getProgramIdentifier(program)
                        )}
                        className="sue-wellness-program-item"
                    >
                        <ProgramCard
                            program={program}

                            showPrice={
                                isEnabled(
                                    settings.showPrice,
                                    false
                                )
                            }

                            showCategory={
                                isEnabled(
                                    settings.showCategory,
                                    false
                                )
                            }

                            showDate={
                                isEnabled(
                                    settings.showDate,
                                    false
                                )
                            }

                            showAvailability={
                                isEnabled(
                                    settings.showAvailability,
                                    false
                                )
                            }

                            showRegistration={
                                showRegistration
                            }
                        />
                    </li>
                )
            })}
        </ul>
    )
}

/* =========================================================
   MAIN WELLNESS PROGRAMS SECTION

   Independent mode:

       <WellnessPrograms />

   Homepage-controlled mode:

       <WellnessPrograms
           content={section.content}
           programs={section.items}
           collectionError={section.collectionError}
           onRetry={retry}
       />

   Hidden section:

       <WellnessPrograms content={null} />
   ========================================================= */

function WellnessPrograms({
    content,

    programs,

    collectionError = false,

    isLoading: externalLoading = false,

    isRetrying = false,

    onRetry,

    className = '',
}) {
    const headingId = useId()

    const hasProvidedContent =
        content !== undefined

    const hasProvidedPrograms =
        programs !== undefined

    const shouldFetch =
        !hasProvidedPrograms &&
        content !== null &&
        !(
            isObject(content) &&
            !isEnabled(content.enabled)
        )

    /* =====================================================
       REQUEST STATE
       ===================================================== */

    const [requestVersion, setRequestVersion] =
        useState(0)

    const [requestState, setRequestState] =
        useState({
            version: -1,

            status: 'idle',

            section: null,
        })

    /* =====================================================
       INDEPENDENT SECTION FETCH

       No additional request is made when the parent
       provides the programs collection.
       ===================================================== */

    useEffect(() => {
        if (!shouldFetch) {
            return undefined
        }

        const controller = new AbortController()

        let active = true

        async function loadSection() {
            try {
                const section = await getHomeSection(
                    HOME_SECTION_KEYS.WELLNESS_PROGRAMS,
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

                    section,
                })
            } catch (error) {
                if (
                    !active ||
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setRequestState({
                    version: requestVersion,

                    status:
                        error?.status === 404
                            ? 'success'
                            : 'error',

                    section: null,
                })
            }
        }

        void loadSection()

        return () => {
            active = false

            controller.abort()
        }
    }, [
        shouldFetch,
        requestVersion,
    ])

    /* =====================================================
       RESOLVE REQUEST STATUS
       ===================================================== */

    const isCurrentRequest =
        requestState.version === requestVersion

    const isLoading =
        externalLoading ||
        (
            shouldFetch &&
            (
                !isCurrentRequest ||
                requestState.status === 'idle'
            )
        )

    const hasError =
        Boolean(collectionError) ||
        (
            shouldFetch &&
            isCurrentRequest &&
            (
                requestState.status === 'error' ||
                Boolean(
                    requestState.section?.collectionError
                )
            )
        )

    /* =====================================================
       RESOLVE SECTION CONTENT
       ===================================================== */

    const resolvedContent = hasProvidedContent
        ? content
        : requestState.section?.content

    const settings = {
        ...DEFAULT_SETTINGS,

        ...(isObject(resolvedContent)
            ? resolvedContent
            : {}),
    }

    /* =====================================================
       SECTION VISIBILITY
       ===================================================== */

    if (
        content === null ||
        !isEnabled(settings.enabled)
    ) {
        return null
    }

    if (
        shouldFetch &&
        isCurrentRequest &&
        requestState.status === 'success' &&
        !hasProvidedContent &&
        (
            !requestState.section ||
            !isEnabled(
                requestState.section.enabled
            )
        )
    ) {
        return null
    }

    /* =====================================================
       NORMALIZE DISPLAY SETTINGS
       ===================================================== */

    const limit = normalizeInteger(
        settings.limit,
        3,
        12
    )

    const columns = normalizeInteger(
        settings.columns,
        3,
        4
    )

    const layout =
        settings.layout === 'stacked'
            ? 'stacked'
            : 'side-by-side'

    /* =====================================================
       RESOLVE PROGRAM COLLECTION
       ===================================================== */

    const featuredPrograms = normalizePrograms(
        hasProvidedPrograms
            ? programs
            : requestState.section?.items,
        limit
    )

    const visibleColumns = Math.min(
        columns,
        Math.max(1, featuredPrograms.length)
    )

    if (
        !isLoading &&
        !hasError &&
        featuredPrograms.length === 0 &&
        !isEnabled(settings.showEmptyState)
    ) {
        return null
    }

    /* =====================================================
       RETRY REQUEST
       ===================================================== */

    function retrySection() {
        if (typeof onRetry === 'function') {
            return onRetry()
        }

        if (shouldFetch) {
            setRequestVersion(
                (previous) => previous + 1
            )
        }

        return undefined
    }

    const canRetry =
        shouldFetch ||
        typeof onRetry === 'function'

    /* =====================================================
       SECTION CLASSES
       ===================================================== */

    const sectionClasses = [
        'sue-wellness',

        `sue-wellness--layout-${layout}`,

        isLoading
            ? 'sue-wellness--loading'
            : '',

        hasError
            ? 'sue-wellness--error'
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
            aria-labelledby={headingId}
            aria-busy={isLoading}
        >
            <div className="sue-wellness-container sue-v2-wellness-spread">
                <div className="sue-v2-wellness-stage">
                    <WellnessProgramsIntro settings={settings} headingId={headingId} />
                </div>

                {/* PROGRAM COLLECTION */}

                <div className="sue-wellness-content">

                    {isLoading ? (
                        <WellnessProgramsLoading
                            columns={columns}
                        />
                    ) : hasError ? (
                        <WellnessProgramsError
                            onRetry={
                                canRetry
                                    ? retrySection
                                    : undefined
                            }
                            isRetrying={isRetrying}
                        />
                    ) : featuredPrograms.length > 0 ? (
                        <WellnessProgramsGrid
                            programs={featuredPrograms}
                            settings={settings}
                            columns={visibleColumns}
                        />
                    ) : (
                        <WellnessProgramsEmpty />
                    )}

                </div>
            </div>
        </section>
    )
}

export default WellnessPrograms
