import CinematicWellness from '../../components/programs/CinematicWellness.jsx'

import {
    useEffect,
    useState,
} from 'react'

import {
    Link,
    useParams,
} from 'react-router-dom'

import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    CalendarDays,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    CircleAlert,
    Clock3,
    GraduationCap,
    Leaf,
    MapPin,
    Monitor,
    RefreshCw,
    UserRound,
    Users,
} from 'lucide-react'

import ProgramGrid from '../../components/programs/ProgramGrid.jsx'

import {
    getProgramBySlug,
    getProgramAvailability,
    getRelatedPrograms,
} from '../../services/programs.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './ProgramDetailsPage.css'
import '../../components/programs/EditorialPrograms.css'

/* =========================================================
   DEFAULT CONFIGURATION
   ========================================================= */

const DEFAULT_CONTENT = {
    showBreadcrumbs: true,
    showCategory: true,
    showObjectives: true,
    showCurriculum: true,
    showFacilitator: true,
    showSchedule: true,
    showRequirements: true,
    showIncluded: true,
    showFAQs: true,
    showRelatedPrograms: true,

    objectivesHeading: 'What You Will Learn',
    curriculumHeading: 'Program Curriculum',
    facilitatorHeading: 'Meet Your Facilitator',
    scheduleHeading: 'Program Schedule',
    requirementsHeading: 'Participation Requirements',
    includedHeading: 'What Is Included',
    faqHeading: 'Frequently Asked Questions',
    relatedHeading: 'You May Also Be Interested In',

    registrationLabel: 'Register Now',
    contactLabel: 'Ask About This Program',

    relatedLimit: 3,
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

function normalizeNumber(value) {
    if (
        value === null ||
        value === undefined ||
        value === '' ||
        typeof value === 'boolean'
    ) {
        return null
    }

    const number = Number(value)

    return Number.isFinite(number)
        ? number
        : null
}

function normalizePrice(value) {
    const number = normalizeNumber(value)

    return number !== null &&
        number >= 0
        ? number
        : null
}

function normalizeBoolean(value) {
    return [
        true,
        1,
        '1',
        'true',
    ].includes(value)
}

function getDisplayName(value) {
    if (
        value &&
        typeof value === 'object'
    ) {
        return normalizeText(
            value.name ??
            value.title ??
            value.label
        )
    }

    return normalizeText(value)
}

function normalizeImage(value) {
    const image = normalizeText(
        typeof value === 'object'
            ? value?.url ?? value?.src
            : value
    )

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

function normalizeDate(value) {
    if (!value) {
        return null
    }

    const date = new Date(value)

    return Number.isNaN(date.getTime())
        ? null
        : date
}

function formatDate(value) {
    const date = normalizeDate(value)

    if (!date) {
        return ''
    }

    return new Intl.DateTimeFormat(
        'en-KE',
        {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            timeZone: 'Africa/Nairobi',
        }
    ).format(date)
}

function formatCurrency(
    value,
    currency = 'KES'
) {
    if (value === null) {
        return 'Price to be confirmed'
    }

    if (value === 0) {
        return 'Free'
    }

    if (currency === 'KES') {
        return `KSh ${value.toLocaleString(
            'en-KE',
            {
                maximumFractionDigits: 2,
            }
        )}`
    }

    try {
        return new Intl.NumberFormat(
            'en-KE',
            {
                style: 'currency',
                currency,
            }
        ).format(value)
    } catch {
        return `${currency} ${value}`
    }
}

function normalizeTextList(value) {
    if (!Array.isArray(value)) {
        return []
    }

    return value
        .map((item) =>
            normalizeText(
                typeof item === 'object'
                    ? item?.text ??
                    item?.description ??
                    item?.title ??
                    item?.name
                    : item
            )
        )
        .filter(Boolean)
}

function normalizeParagraphs(value) {
    if (Array.isArray(value)) {
        return normalizeTextList(value)
    }

    return normalizeText(value)
        .split(/\n+/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean)
}

/* =========================================================
   DELIVERY FORMAT
   ========================================================= */

function normalizeDeliveryFormat(value) {
    const format = normalizeText(value)
        .toLowerCase()
        .replace(/[\s-]+/g, '_')

    const formats = {
        online: 'Online',
        in_person: 'In Person',
        hybrid: 'Hybrid',
    }

    return {
        value: format,
        label: formats[format] || getDisplayName(value),
    }
}

/* =========================================================
   FACILITATOR NORMALIZATION
   ========================================================= */

function normalizeFacilitator(value) {
    if (!value) {
        return null
    }

    if (typeof value === 'string') {
        return {
            name: normalizeText(value),
            role: '',
            image: '',
            biography: [],
            qualifications: [],
            credentials: [],
        }
    }

    const name = normalizeText(
        value.name ??
        value.fullName ??
        value.full_name ??
        [
            value.firstName,
            value.lastName,
        ].filter(Boolean).join(' ')
    )

    if (!name) {
        return null
    }

    return {
        name,

        role: normalizeText(
            value.role ??
            value.professionalTitle ??
            value.title
        ),

        image: normalizeImage(
            value.image ??
            value.avatar ??
            value.profileImage
        ),

        biography: normalizeParagraphs(
            value.biography ??
            value.bio ??
            value.description
        ),

        qualifications: normalizeTextList(
            value.qualifications
        ),

        credentials: normalizeTextList(
            value.credentials ??
            value.certifications
        ),
    }
}

/* =========================================================
   CURRICULUM NORMALIZATION
   ========================================================= */

function normalizeCurriculum(value) {
    if (!Array.isArray(value)) {
        return []
    }

    return value
        .map((item, index) => {
            if (typeof item === 'string') {
                return {
                    id: index + 1,
                    title: item,
                    description: '',
                    duration: '',
                    topics: [],
                }
            }

            return {
                id: item?.id ?? index + 1,

                title: normalizeText(
                    item?.title ??
                    item?.heading ??
                    item?.name
                ),

                description: normalizeText(
                    item?.description ??
                    item?.summary
                ),

                duration: normalizeText(
                    item?.duration
                ),

                topics: normalizeTextList(
                    item?.topics ??
                    item?.lessons ??
                    item?.items
                ),
            }
        })
        .filter((item) => item.title)
}

/* =========================================================
   SCHEDULE NORMALIZATION
   ========================================================= */

function normalizeSchedule(value) {
    if (!Array.isArray(value)) {
        return []
    }

    return value
        .map((item, index) => ({
            id: item?.id ?? index + 1,

            title: normalizeText(
                item?.title ??
                item?.name ??
                `Session ${index + 1}`
            ),

            date:
                item?.date ??
                item?.startDate ??
                item?.start_date ??
                null,

            time: normalizeText(
                item?.timeLabel ??
                item?.time
            ),

            duration: normalizeText(
                item?.duration
            ),

            description: normalizeText(
                item?.description
            ),
        }))
}

/* =========================================================
   FAQ NORMALIZATION
   ========================================================= */

function normalizeFAQs(value) {
    if (!Array.isArray(value)) {
        return []
    }

    return value
        .map((item, index) => ({
            id: item?.id ?? index + 1,

            question: normalizeText(
                item?.question ??
                item?.title
            ),

            answer: normalizeParagraphs(
                item?.answer ??
                item?.description
            ),
        }))
        .filter((item) =>
            item.question &&
            item.answer.length > 0
        )
}

/* =========================================================
   PROGRAM NORMALIZATION
   ========================================================= */

function normalizeProgram(raw) {
    if (
        !raw ||
        typeof raw !== 'object'
    ) {
        return null
    }

    const title = normalizeText(
        raw.title ?? raw.name
    )

    const slug = normalizeText(
        raw.slug
    )

    if (!title || !slug) {
        return null
    }

    const capacity = normalizeNumber(
        raw.capacity ??
        raw.maximumParticipants
    )

    const remainingSlots = normalizeNumber(
        raw.remainingSlots ??
        raw.remaining_slots ??
        raw.availableSlots
    )

    return {
        id:
            raw.id ??
            raw.publicId ??
            raw.public_id ??
            slug,

        slug,

        title,

        category: getDisplayName(
            raw.category
        ),

        shortDescription: normalizeText(
            raw.shortDescription ??
            raw.short_description ??
            raw.summary
        ),

        description: normalizeParagraphs(
            raw.description
        ),

        image: normalizeImage(
            raw.coverImage ??
            raw.cover_image ??
            raw.image ??
            raw.imageUrl
        ),

        imageAlt: normalizeText(
            raw.imageAlt ??
            raw.image_alt ??
            title
        ),

        duration: normalizeText(
            raw.duration
        ),

        deliveryFormat:
            normalizeDeliveryFormat(
                raw.deliveryFormat ??
                raw.delivery_format ??
                raw.format
            ),

        location: getDisplayName(
            raw.location
        ),

        language: getDisplayName(
            raw.language
        ),

        price: normalizePrice(
            raw.price
        ),

        originalPrice: normalizePrice(
            raw.originalPrice ??
            raw.original_price
        ),

        currency:
            normalizeText(
                raw.currency
            ).toUpperCase() || 'KES',

        startDate:
            raw.startDate ??
            raw.start_date ??
            null,

        endDate:
            raw.endDate ??
            raw.end_date ??
            null,

        registrationDeadline:
            raw.registrationDeadline ??
            raw.registration_deadline ??
            null,

        registrationOpen:
            normalizeBoolean(
                raw.registrationOpen ??
                raw.registration_open
            ),

        capacity,

        remainingSlots,

        status: normalizeText(
            raw.status
        ).toLowerCase(),

        facilitator:
            normalizeFacilitator(
                raw.facilitator
            ),

        objectives: normalizeTextList(
            raw.objectives ??
            raw.learningObjectives
        ),

        curriculum: normalizeCurriculum(
            raw.curriculum ??
            raw.modules
        ),

        schedule: normalizeSchedule(
            raw.schedule ??
            raw.sessions
        ),

        requirements: normalizeTextList(
            raw.requirements ??
            raw.prerequisites
        ),

        included: normalizeTextList(
            raw.included ??
            raw.whatsIncluded
        ),

        faqs: normalizeFAQs(
            raw.faqs ??
            raw.frequentlyAskedQuestions
        ),

        audience: normalizeParagraphs(
            raw.audience ??
            raw.targetAudience
        ),

        seo:
            raw.seo &&
                typeof raw.seo === 'object'
                ? raw.seo
                : {},

        raw,
    }
}

/* =========================================================
   REGISTRATION AVAILABILITY
   ========================================================= */

function resolveAvailability(
    program,
    availability
) {
    const remainingSlots = normalizeNumber(
        availability?.remainingSlots ??
        availability?.remaining_slots ??
        availability?.availableSlots ??
        program.remainingSlots
    )

    const deadline = normalizeDate(
        availability?.registrationDeadline ??
        availability?.registration_deadline ??
        program.registrationDeadline
    )

    const deadlinePassed =
        deadline !== null &&
        deadline.getTime() <= Date.now()

    const registrationOpen =
        normalizeBoolean(
            availability?.registrationOpen ??
            availability?.isOpen ??
            availability?.canRegister ??
            program.registrationOpen
        )

    const status = normalizeText(
        availability?.status ??
        program.status
    ).toLowerCase()

    const unavailableStatus = [
        'draft',
        'archived',
        'inactive',
        'cancelled',
        'completed',
        'closed',
        'sold_out',
        'coming_soon',
    ].includes(status)

    const soldOut =
        remainingSlots !== null &&
        remainingSlots <= 0

    const canRegister =
        registrationOpen &&
        !deadlinePassed &&
        !soldOut &&
        !unavailableStatus

    let label = 'Registration Closed'

    if (status === 'cancelled') {
        label = 'Program Cancelled'
    } else if (status === 'completed') {
        label = 'Program Completed'
    } else if (soldOut) {
        label = 'Fully Booked'
    } else if (deadlinePassed) {
        label = 'Registration Ended'
    } else if (canRegister) {
        label = 'Registration Open'
    } else if (status === 'coming_soon') {
        label = 'Coming Soon'
    }

    return {
        canRegister,
        label,
        remainingSlots,
        deadline,
        soldOut,
    }
}

/* =========================================================
   PROGRAM DETAILS HOOK
   ========================================================= */

function useProgramDetails(slug) {
    const [version, setVersion] =
        useState(0)

    const [state, setState] =
        useState({
            slug: null,
            program: null,
            error: null,
            isLoading: true,
        })

    useEffect(() => {
        const controller =
            new AbortController()

        async function loadProgram() {
            try {
                const response =
                    await getProgramBySlug(
                        slug,
                        {
                            signal:
                                controller.signal,
                        }
                    )

                if (controller.signal.aborted) {
                    return
                }

                const program =
                    normalizeProgram(response)

                if (!program) {
                    throw new Error(
                        'Invalid program information received.'
                    )
                }

                setState({
                    slug,
                    program,
                    error: null,
                    isLoading: false,
                })
            } catch (error) {
                if (
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setState({
                    slug,
                    program: null,
                    error,
                    isLoading: false,
                })
            }
        }

        loadProgram()

        return () => {
            controller.abort()
        }
    }, [
        slug,
        version,
    ])

    const isCurrent =
        state.slug === slug

    return {
        program: isCurrent
            ? state.program
            : null,

        error: isCurrent
            ? state.error
            : null,

        isLoading:
            !isCurrent ||
            state.isLoading,

        retry() {
            setState({
                slug,
                program: null,
                error: null,
                isLoading: true,
            })

            setVersion(
                (previous) => previous + 1
            )
        },
    }
}

/* =========================================================
   AVAILABILITY HOOK
   ========================================================= */

function useProgramAvailability(slug) {
    const [version, setVersion] =
        useState(0)

    const [state, setState] =
        useState({
            slug: null,
            availability: null,
            error: null,
            isLoading: true,
        })

    useEffect(() => {
        if (!slug) {
            return undefined
        }

        const controller =
            new AbortController()

        async function loadAvailability() {
            try {
                const response =
                    await getProgramAvailability(
                        slug,
                        {
                            signal:
                                controller.signal,
                        }
                    )

                if (controller.signal.aborted) {
                    return
                }

                setState({
                    slug,
                    availability: response,
                    error: null,
                    isLoading: false,
                })
            } catch (error) {
                if (
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setState({
                    slug,
                    availability: null,
                    error,
                    isLoading: false,
                })
            }
        }

        loadAvailability()

        return () => {
            controller.abort()
        }
    }, [
        slug,
        version,
    ])

    const isCurrent =
        state.slug === slug

    return {
        availability: isCurrent
            ? state.availability
            : null,

        error: isCurrent
            ? state.error
            : null,

        isLoading:
            !isCurrent ||
            state.isLoading,

        retry() {
            setState({
                slug,
                availability: null,
                error: null,
                isLoading: true,
            })

            setVersion(
                (previous) => previous + 1
            )
        },
    }
}

/* =========================================================
   RELATED PROGRAMS HOOK
   ========================================================= */

function useRelatedPrograms(
    slug,
    limit,
    enabled
) {
    const [version, setVersion] =
        useState(0)

    const [state, setState] =
        useState({
            requestKey: null,
            programs: [],
            error: null,
            isLoading: true,
        })

    const requestKey =
        `${slug}:${limit}:${version}`

    useEffect(() => {
        if (!slug || !enabled) {
            return undefined
        }

        const controller =
            new AbortController()

        async function loadRelated() {
            try {
                const response =
                    await getRelatedPrograms(
                        slug,
                        limit,
                        {
                            signal:
                                controller.signal,
                        }
                    )

                if (controller.signal.aborted) {
                    return
                }

                setState({
                    requestKey,

                    programs: Array.isArray(response)
                        ? response.filter(
                            (item) =>
                                item?.slug !== slug
                        )
                        : [],

                    error: null,
                    isLoading: false,
                })
            } catch (error) {
                if (
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setState({
                    requestKey,
                    programs: [],
                    error,
                    isLoading: false,
                })
            }
        }

        loadRelated()

        return () => {
            controller.abort()
        }
    }, [
        slug,
        limit,
        enabled,
        requestKey,
    ])

    const isCurrent =
        state.requestKey === requestKey

    return {
        programs: isCurrent
            ? state.programs
            : [],

        error: isCurrent
            ? state.error
            : null,

        isLoading:
            enabled &&
            (
                !isCurrent ||
                state.isLoading
            ),

        retry() {
            setVersion(
                (previous) => previous + 1
            )
        },
    }
}

/* =========================================================
   PAGE SEO
   ========================================================= */

function useProgramSeo(program) {
    useEffect(() => {
        if (!program) {
            return undefined
        }

        const previousTitle =
            document.title

        let meta = document.querySelector(
            'meta[name="description"]'
        )

        const created = !meta

        if (!meta) {
            meta = document.createElement(
                'meta'
            )

            meta.name = 'description'

            document.head.appendChild(meta)
        }

        const previousDescription =
            meta.getAttribute('content')

        document.title =
            program.seo.title ||
            `${program.title} | SUE`

        meta.setAttribute(
            'content',

            program.seo.description ||
            program.shortDescription ||
            program.description.join(' ').slice(0, 160)
        )

        return () => {
            document.title = previousTitle

            if (created) {
                meta.remove()
            } else if (
                previousDescription === null
            ) {
                meta.removeAttribute('content')
            } else {
                meta.setAttribute(
                    'content',
                    previousDescription
                )
            }
        }
    }, [program])
}

/* =========================================================
   BREADCRUMBS
   ========================================================= */

function ProgramBreadcrumbs({
    title,
}) {
    return (
        <nav
            className="sue-program-details-breadcrumbs"
            aria-label="Breadcrumb"
        >
            <Link to="/">Home</Link>

            <ChevronRight size={14} />

            <Link to="/programs">
                Programs
            </Link>

            <ChevronRight size={14} />

            <span aria-current="page">
                {title}
            </span>
        </nav>
    )
}

/* =========================================================
   PROGRAM IMAGE
   ========================================================= */

function ProgramImage({
    image,
    alt,
    facilitator = false,
}) {
    const [failed, setFailed] =
        useState(false)

    if (!image || failed) {
        return (
            <div
                className="sue-program-details-image-fallback"
                aria-hidden="true"
            >
                {facilitator ? (
                    <UserRound
                        size={48}
                        strokeWidth={1.1}
                    />
                ) : (
                    <Leaf
                        size={84}
                        strokeWidth={0.9}
                    />
                )}
            </div>
        )
    }

    return (
        <img
            src={image}
            alt={alt}
            width={facilitator ? 300 : 1000}
            height={facilitator ? 300 : 650}
            loading={
                facilitator
                    ? 'lazy'
                    : 'eager'
            }
            onError={() => setFailed(true)}
        />
    )
}

/* =========================================================
   PROGRAM METADATA
   ========================================================= */

function ProgramMetadata({
    program,
}) {
    const items = [
        {
            icon: Clock3,
            label: 'Duration',
            value: program.duration,
        },
        {
            icon:
                program.deliveryFormat.value === 'online'
                    ? Monitor
                    : MapPin,

            label: 'Delivery Format',

            value:
                program.deliveryFormat.label,
        },
        {
            icon: CalendarDays,
            label: 'Start Date',
            value: formatDate(
                program.startDate
            ),
        },
        {
            icon: MapPin,
            label: 'Location',
            value: program.location,
        },
        {
            icon: BookOpen,
            label: 'Language',
            value: program.language,
        },
        {
            icon: Users,
            label: 'Group Capacity',

            value:
                program.capacity > 0
                    ? `${program.capacity} participants`
                    : '',
        },
    ].filter((item) => item.value)

    if (!items.length) {
        return null
    }

    return (
        <div className="sue-program-details-metadata">

            {items.map((item) => {
                const Icon = item.icon

                return (
                    <div
                        key={item.label}
                        className="sue-program-details-meta-item"
                    >
                        <div className="sue-program-details-meta-icon">

                            <Icon
                                size={21}
                                strokeWidth={1.6}
                                aria-hidden="true"
                            />

                        </div>

                        <div>
                            <span>{item.label}</span>

                            <strong>
                                {item.value}
                            </strong>
                        </div>
                    </div>
                )
            })}

        </div>
    )
}

/* =========================================================
   PROGRAM HERO
   ========================================================= */

function ProgramHero({
    program,
    settings,
}) {
    return (
        <section className="sue-program-details-hero sue-v2-program-detail-hero">
            <div className="sue-v2-program-detail-intro">

            {isEnabled(
                settings.showCategory
            ) &&
                program.category && (
                    <span className="sue-program-details-category">

                        <Leaf
                            size={15}
                            aria-hidden="true"
                        />

                        {program.category}

                    </span>
                )}

            <h1>{program.title}</h1>

            {program.shortDescription && (
                <p className="sue-program-details-intro">
                    {program.shortDescription}
                </p>
            )}

                <a className="sue-v2-programs-explore" href="#program-registration">
                    Registration information <ArrowRight size={18} aria-hidden="true" />
                </a>
            </div>

            <div className="sue-program-details-cover">

                <ProgramImage
                    key={program.image}
                    image={program.image}
                    alt={program.imageAlt}
                />

            </div>

            <ProgramMetadata
                program={program}
            />

        </section>
    )
}

/* =========================================================
   REGISTRATION CARD
   ========================================================= */

function RegistrationCard({
    program,
    availabilityState,
    settings,
}) {
    const availability =
        resolveAvailability(
            program,
            availabilityState.availability
        )

    const verified =
        !availabilityState.isLoading &&
        !availabilityState.error &&
        Boolean(
            availabilityState.availability
        )

    const canRegister =
        verified &&
        availability.canRegister &&
        program.price !== null

    const hasDiscount =
        program.price !== null &&
        program.originalPrice !== null &&
        program.originalPrice >
        program.price

    const statusLabel =
        availabilityState.isLoading
            ? 'Checking availability...'
            : !verified
                ? 'Availability not confirmed'
                : availability.label

    return (
        <aside
            id="program-registration"
            className="sue-program-details-registration sue-v2-program-registration-card"
            aria-label="Program registration"
        >
            <span className="sue-program-details-registration-label">
                Program Fee
            </span>

            <div className="sue-program-details-price">

                <strong>
                    {formatCurrency(
                        program.price,
                        program.currency
                    )}
                </strong>

                {hasDiscount && (
                    <del>
                        {formatCurrency(
                            program.originalPrice,
                            program.currency
                        )}
                    </del>
                )}

            </div>

            <div
                className={[
                    'sue-program-details-availability',

                    canRegister
                        ? 'is-open'
                        : 'is-closed',
                ].join(' ')}
                role="status"
            >
                {canRegister ? (
                    <CheckCircle2 size={18} />
                ) : (
                    <CircleAlert size={18} />
                )}

                {statusLabel}

            </div>

            {verified &&
                availability.canRegister &&
                availability.remainingSlots !== null && (
                    <p className="sue-program-details-slots">
                        {availability.remainingSlots}
                        {' '}
                        {availability.remainingSlots === 1
                            ? 'place available'
                            : 'places available'}
                    </p>
                )}

            <div className="sue-program-details-registration-facts">

                {program.duration && (
                    <div>
                        <Clock3 size={18} />

                        <span>
                            {program.duration}
                        </span>
                    </div>
                )}

                {program.deliveryFormat.label && (
                    <div>
                        <Monitor size={18} />

                        <span>
                            {program.deliveryFormat.label}
                        </span>
                    </div>
                )}

                {program.startDate && (
                    <div>
                        <CalendarDays size={18} />

                        <span>
                            Starts {formatDate(
                                program.startDate
                            )}
                        </span>
                    </div>
                )}

                {availability.deadline && (
                    <div>
                        <CalendarDays size={18} />

                        <span>
                            Register by {formatDate(
                                availability.deadline
                            )}
                        </span>
                    </div>
                )}

            </div>

            {availabilityState.error && (
                <div className="sue-program-details-availability-error">

                    <p>
                        We could not confirm registration
                        availability.
                    </p>

                    <button
                        type="button"
                        onClick={
                            availabilityState.retry
                        }
                    >
                        <RefreshCw size={15} />

                        Check Again
                    </button>

                </div>
            )}

            {canRegister ? (
                <Link
                    className="sue-program-details-primary-button"
                    to={
                        `/programs/${encodeURIComponent(
                            program.slug
                        )}/register`
                    }
                >
                    {settings.registrationLabel}

                    <ArrowRight size={18} />

                </Link>
            ) : (
                <button
                    type="button"
                    className="sue-program-details-primary-button"
                    disabled
                >
                    {availabilityState.isLoading
                        ? 'Checking Availability'
                        : program.price === null
                            ? 'Fee Not Confirmed'
                            : statusLabel}
                </button>
            )}

            <Link
                to={
                    `/contact?subject=${encodeURIComponent(
                        `Program enquiry: ${program.title}`
                    )}`
                }
                className="sue-program-details-secondary-button"
            >
                {settings.contactLabel}
            </Link>

            <p className="sue-program-details-registration-note">
                Participation requirements, availability
                and final fees will be confirmed before
                registration is completed.
            </p>

        </aside>
    )
}

/* =========================================================
   REUSABLE CONTENT SECTION
   ========================================================= */

function ContentSection({
    title,
    children,
    id,
    className = '',
}) {
    return (
        <section
            id={id}
            className={[
                'sue-program-details-section',
                'sue-v2-program-chapter',
                className,
            ].filter(Boolean).join(' ')}
        >
            <h2>{title}</h2>

            {children}

        </section>
    )
}

/* =========================================================
   PROGRAM OVERVIEW
   ========================================================= */

function ProgramOverview({
    program,
}) {
    if (
        !program.description.length &&
        !program.audience.length
    ) {
        return null
    }

    return (
        <ContentSection id="program-overview" title="About This Program">

            {program.description.map(
                (paragraph, index) => (
                    <p key={index}>
                        {paragraph}
                    </p>
                )
            )}

            {program.audience.length > 0 && (
                <div className="sue-program-details-audience">

                    <h3>Who Is This Program For?</h3>

                    {program.audience.map(
                        (paragraph, index) => (
                            <p key={index}>
                                {paragraph}
                            </p>
                        )
                    )}

                </div>
            )}

        </ContentSection>
    )
}

/* =========================================================
   CHECKLIST SECTION
   ========================================================= */

function ChecklistSection({
    title,
    items,
}) {
    if (!items.length) {
        return null
    }

    return (
        <ContentSection title={title}>

            <ul className="sue-program-details-checklist">

                {items.map((item, index) => (
                    <li key={index}>

                        <CheckCircle2
                            size={20}
                            strokeWidth={1.7}
                            aria-hidden="true"
                        />

                        <span>{item}</span>

                    </li>
                ))}

            </ul>

        </ContentSection>
    )
}

/* =========================================================
   CURRICULUM
   ========================================================= */

function ProgramCurriculum({
    curriculum,
    heading,
}) {
    if (!curriculum.length) {
        return null
    }

    return (
        <ContentSection id="program-curriculum" title={heading}>

            <div className="sue-program-details-accordion">

                {curriculum.map(
                    (module, index) => (
                        <details
                            key={`${module.id}-${index}`}
                        >
                            <summary>

                                <span className="sue-program-details-module-number">
                                    {String(
                                        index + 1
                                    ).padStart(2, '0')}
                                </span>

                                <span className="sue-program-details-module-title">

                                    <strong>
                                        {module.title}
                                    </strong>

                                    {module.duration && (
                                        <small>
                                            {module.duration}
                                        </small>
                                    )}

                                </span>

                                <ChevronDown
                                    size={19}
                                    aria-hidden="true"
                                />

                            </summary>

                            <div className="sue-program-details-accordion-body">

                                {module.description && (
                                    <p>
                                        {module.description}
                                    </p>
                                )}

                                {module.topics.length > 0 && (
                                    <ul>
                                        {module.topics.map(
                                            (topic, topicIndex) => (
                                                <li key={topicIndex}>
                                                    {topic}
                                                </li>
                                            )
                                        )}
                                    </ul>
                                )}

                                {!module.description &&
                                    !module.topics.length && (
                                        <p>
                                            Further module details
                                            will be provided when
                                            available.
                                        </p>
                                    )}

                            </div>

                        </details>
                    )
                )}

            </div>

        </ContentSection>
    )
}

/* =========================================================
   FACILITATOR
   ========================================================= */

function ProgramFacilitator({
    facilitator,
    heading,
}) {
    if (!facilitator) {
        return null
    }

    return (
        <ContentSection id="program-facilitator" title={heading}>

            <div className="sue-program-details-facilitator">

                <div className="sue-program-details-facilitator-image">

                    <ProgramImage
                        key={facilitator.image}
                        image={facilitator.image}
                        alt={facilitator.name}
                        facilitator
                    />

                </div>

                <div className="sue-program-details-facilitator-content">

                    <h3>
                        {facilitator.name}
                    </h3>

                    {facilitator.role && (
                        <span className="sue-program-details-facilitator-role">
                            {facilitator.role}
                        </span>
                    )}

                    {facilitator.biography.map(
                        (paragraph, index) => (
                            <p key={index}>
                                {paragraph}
                            </p>
                        )
                    )}

                    {facilitator.qualifications.length > 0 && (
                        <div className="sue-program-details-qualifications">

                            <h4>
                                <GraduationCap size={20} />

                                Qualifications
                            </h4>

                            <ul>
                                {facilitator.qualifications.map(
                                    (qualification, index) => (
                                        <li key={index}>
                                            {qualification}
                                        </li>
                                    )
                                )}
                            </ul>

                        </div>
                    )}

                    {facilitator.credentials.length > 0 && (
                        <div className="sue-program-details-qualifications">

                            <h4>
                                Credentials and Certifications
                            </h4>

                            <ul>
                                {facilitator.credentials.map(
                                    (credential, index) => (
                                        <li key={index}>
                                            {credential}
                                        </li>
                                    )
                                )}
                            </ul>

                        </div>
                    )}

                </div>

            </div>

        </ContentSection>
    )
}

/* =========================================================
   PROGRAM SCHEDULE
   ========================================================= */

function ProgramSchedule({
    program,
    heading,
}) {
    if (
        !program.startDate &&
        !program.endDate &&
        !program.schedule.length
    ) {
        return null
    }

    return (
        <ContentSection id="program-schedule" title={heading}>

            {(program.startDate ||
                program.endDate) && (
                    <div className="sue-program-details-date-range">

                        <CalendarDays
                            size={24}
                            aria-hidden="true"
                        />

                        <div>

                            {program.startDate && (
                                <p>
                                    <strong>Starts:</strong>
                                    {' '}
                                    {formatDate(
                                        program.startDate
                                    )}
                                </p>
                            )}

                            {program.endDate && (
                                <p>
                                    <strong>Ends:</strong>
                                    {' '}
                                    {formatDate(
                                        program.endDate
                                    )}
                                </p>
                            )}

                        </div>

                    </div>
                )}

            {program.schedule.length > 0 && (
                <div className="sue-program-details-schedule">

                    {program.schedule.map(
                        (session, index) => (
                            <article
                                key={`${session.id}-${index}`}
                                className="sue-program-details-session"
                            >
                                <div className="sue-program-details-session-date">

                                    <CalendarDays size={20} />

                                    <span>
                                        {formatDate(session.date) ||
                                            'Date to be confirmed'}
                                    </span>

                                </div>

                                <div>

                                    <h3>
                                        {session.title}
                                    </h3>

                                    {(session.time ||
                                        session.duration) && (
                                            <span className="sue-program-details-session-time">
                                                {[
                                                    session.time,
                                                    session.duration,
                                                ].filter(Boolean).join(' · ')}
                                            </span>
                                        )}

                                    {session.description && (
                                        <p>
                                            {session.description}
                                        </p>
                                    )}

                                </div>

                            </article>
                        )
                    )}

                </div>
            )}

        </ContentSection>
    )
}

/* =========================================================
   FREQUENTLY ASKED QUESTIONS
   ========================================================= */

function ProgramFAQs({
    faqs,
    heading,
}) {
    if (!faqs.length) {
        return null
    }

    return (
        <ContentSection id="program-faqs" title={heading}>

            <div className="sue-program-details-accordion">

                {faqs.map((faq, index) => (
                    <details
                        key={`${faq.id}-${index}`}
                    >
                        <summary>

                            <strong>
                                {faq.question}
                            </strong>

                            <ChevronDown
                                size={19}
                                aria-hidden="true"
                            />

                        </summary>

                        <div className="sue-program-details-accordion-body">

                            {faq.answer.map(
                                (paragraph, answerIndex) => (
                                    <p key={answerIndex}>
                                        {paragraph}
                                    </p>
                                )
                            )}

                        </div>

                    </details>
                ))}

            </div>

        </ContentSection>
    )
}

/* =========================================================
   WELLNESS NOTICE
   ========================================================= */

function WellnessNotice() {
    return (
        <div className="sue-program-details-notice">

            <CircleAlert
                size={21}
                strokeWidth={1.6}
                aria-hidden="true"
            />

            <div>

                <strong>
                    Important Information
                </strong>

                <p>
                    SUE wellness programs are intended
                    for education and personal development.
                    They are not a substitute for
                    professional medical or mental
                    health care.
                </p>

            </div>

        </div>
    )
}

/* =========================================================
   RELATED PROGRAMS
   ========================================================= */

function RelatedPrograms({
    state,
    heading,
}) {
    if (
        !state.isLoading &&
        !state.error &&
        !state.programs.length
    ) {
        return null
    }

    return (
        <section className="sue-program-details-related">

            <div className="sue-program-details-related-heading">

                <div>

                    <span className="sue-program-details-category">
                        CONTINUE YOUR JOURNEY
                    </span>

                    <h2>{heading}</h2>

                </div>

                <Link to="/programs">

                    View All Programs

                    <ArrowRight size={17} />

                </Link>

            </div>

            <ProgramGrid
                programs={state.programs}
                isLoading={state.isLoading}
                error={state.error}
                onRetry={state.retry}
                settings={{
                    columns: 3,
                    showToolbar: false,
                    showPagination: false,
                    showPrice: true,
                    showCategory: true,
                    showDate: false,
                    showAvailability: true,
                    showRegistration: false,
                    skeletonCount: 3,
                }}
            />

        </section>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function ProgramDetailsLoading() {
    return (
        <div
            className="sue-program-details-container"
            role="status"
            aria-label="Loading program details"
            aria-busy="true"
        >
            <div className="sue-program-details-loading">

                <div className="sue-program-details-loading-main">

                    <div className="sue-program-details-skeleton is-small" />

                    <div className="sue-program-details-skeleton is-title" />

                    <div className="sue-program-details-skeleton is-text" />

                    <div className="sue-program-details-skeleton is-image" />

                    <div className="sue-program-details-skeleton is-text" />

                    <div className="sue-program-details-skeleton is-text" />

                </div>

                <div className="sue-program-details-loading-sidebar">

                    <div className="sue-program-details-skeleton is-title" />

                    <div className="sue-program-details-skeleton is-text" />

                    <div className="sue-program-details-skeleton is-text" />

                    <div className="sue-program-details-skeleton is-button" />

                </div>

            </div>

        </div>
    )
}

/* =========================================================
   ERROR AND NOT FOUND STATES
   ========================================================= */

function ProgramDetailsError({
    error,
    onRetry,
}) {
    const notFound =
        Number(error?.status) === 404 ||
        error?.code === 'PROGRAM_NOT_FOUND'

    return (
        <div className="sue-program-details-container">

            <div
                className="sue-program-details-error"
                role="alert"
            >
                <div className="sue-program-details-error-icon">

                    {notFound ? (
                        <Leaf size={42} />
                    ) : (
                        <CircleAlert size={42} />
                    )}

                </div>

                <h1>
                    {notFound
                        ? 'Program Not Found'
                        : 'Unable to Load Program'}
                </h1>

                <p>
                    {notFound
                        ? 'This program may no longer be available. Explore our other wellness programs.'
                        : 'We could not load the program information. Please try again.'}
                </p>

                {!notFound && (
                    <button
                        type="button"
                        className="sue-program-details-primary-button"
                        onClick={onRetry}
                    >
                        <RefreshCw size={18} />

                        Try Again

                    </button>
                )}

                <Link
                    to="/programs"
                    className="sue-program-details-secondary-button"
                >
                    <ArrowLeft size={17} />

                    Back to Programs

                </Link>

            </div>

        </div>
    )
}

/* =========================================================
   MAIN PROGRAM DETAILS PAGE
   ========================================================= */

function ProgramDetailsPage({
    content,
}) {
    const { slug } = useParams()

    const settings = {
        ...DEFAULT_CONTENT,
        ...(content ?? {}),
    }

    const details =
        useProgramDetails(slug)

    const program = details.program

    const availability =
        useProgramAvailability(
            program?.slug
        )

    const relatedLimit = Math.min(
        12,
        Math.max(
            1,
            Math.floor(
                Number(settings.relatedLimit) || 3
            )
        )
    )

    const related =
        useRelatedPrograms(
            program?.slug,
            relatedLimit,
            isEnabled(
                settings.showRelatedPrograms
            )
        )

    useProgramSeo(program)

    if (details.isLoading) {
        return (
            <div className="sue-program-details-page">
                <ProgramDetailsLoading />
            </div>
        )
    }

    if (details.error || !program) {
        return (
            <div className="sue-program-details-page">

                <ProgramDetailsError
                    error={details.error}
                    onRetry={details.retry}
                />

            </div>
        )
    }

    return (
        <div className="sue-program-details-page sue-v2-program-details">

            <div className="sue-program-details-container">

                {isEnabled(
                    settings.showBreadcrumbs
                ) && (
                        <ProgramBreadcrumbs
                            title={program.title}
                        />
                    )}

                <ProgramHero program={program} settings={settings} />

                <nav className="sue-v2-program-chapter-nav" aria-label="Program information">
                    {(program.description.length > 0 || program.audience.length > 0) &&
                        <a href="#program-overview">Overview</a>}
                    {isEnabled(settings.showCurriculum) && program.curriculum.length > 0 &&
                        <a href="#program-curriculum">Curriculum</a>}
                    {isEnabled(settings.showSchedule) &&
                        (program.startDate || program.endDate || program.schedule.length > 0) &&
                        <a href="#program-schedule">Schedule</a>}
                    {isEnabled(settings.showFacilitator) && program.facilitator &&
                        <a href="#program-facilitator">Facilitator</a>}
                    {isEnabled(settings.showFAQs) && program.faqs.length > 0 &&
                        <a href="#program-faqs">FAQs</a>}
                    <a href="#program-registration">Registration</a>
                </nav>

                <div className="sue-program-details-layout">

                    <main className="sue-program-details-main">

                        <ProgramOverview
                            program={program}
                        />

                        {isEnabled(
                            settings.showObjectives
                        ) && (
                                <ChecklistSection
                                    title={
                                        settings.objectivesHeading
                                    }
                                    items={program.objectives}
                                />
                            )}

                        {isEnabled(
                            settings.showCurriculum
                        ) && (
                                <ProgramCurriculum
                                    curriculum={
                                        program.curriculum
                                    }
                                    heading={
                                        settings.curriculumHeading
                                    }
                                />
                            )}

                        {isEnabled(
                            settings.showSchedule
                        ) && (
                                <ProgramSchedule
                                    program={program}
                                    heading={
                                        settings.scheduleHeading
                                    }
                                />
                            )}

                        {isEnabled(
                            settings.showFacilitator
                        ) && (
                                <ProgramFacilitator
                                    facilitator={
                                        program.facilitator
                                    }
                                    heading={
                                        settings.facilitatorHeading
                                    }
                                />
                            )}

                        {isEnabled(
                            settings.showRequirements
                        ) && (
                                <ChecklistSection
                                    title={
                                        settings.requirementsHeading
                                    }
                                    items={
                                        program.requirements
                                    }
                                />
                            )}

                        {isEnabled(
                            settings.showIncluded
                        ) && (
                                <ChecklistSection
                                    title={
                                        settings.includedHeading
                                    }
                                    items={program.included}
                                />
                            )}

                        {isEnabled(
                            settings.showFAQs
                        ) && (
                                <ProgramFAQs
                                    faqs={program.faqs}
                                    heading={
                                        settings.faqHeading
                                    }
                                />
                            )}

                        <WellnessNotice />

                    </main>

                    <div className="sue-program-details-sidebar">

                        <RegistrationCard
                            program={program}
                            availabilityState={
                                availability
                            }
                            settings={settings}
                        />

                    </div>

                </div>

                {isEnabled(
                    settings.showRelatedPrograms
                ) && (
                        <RelatedPrograms
                            state={related}
                            heading={
                                settings.relatedHeading
                            }
                        />
                    )}

            </div>

        </div>
    )
}


export default function ProgramDetailsPageCinematic(props) {
    return (
        <CinematicWellness variant="details">
            <ProgramDetailsPage {...props} />
        </CinematicWellness>
    )
}