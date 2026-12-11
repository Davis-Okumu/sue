
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react'

import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    CalendarDays,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    CircleAlert,
    Clock3,
    CreditCard,
    GraduationCap,
    LoaderCircle,
    MapPin,
    RefreshCw,
    Search,
    Wallet,
    X,
    XCircle,
} from 'lucide-react'

import { Link } from 'react-router-dom'

import {
    getMyPrograms,
    cancelProgramRegistration,
    canCancelProgramRegistration,
    isProgramRegistrationConfirmed,
} from '../../services/programs.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './MyProgramsPage.css'
import './EditorialCustomer.css'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const PAGE_SIZE = 9

const DEFAULT_CONTENT = {
    eyebrow: 'Your Wellness Journey',
    heading: 'My Programs',

    description:
        'Manage your registrations and continue your journey towards personal growth and wellbeing.',

    emptyHeading: 'Your journey starts here',

    emptyDescription:
        'Explore our wellness programs and discover opportunities to learn, reflect and grow.',

    browseLabel: 'Explore Programs',

    showBreadcrumbs: true,
    showSummary: true,
    showSearch: true,
    showFilters: true,
    showPaymentStatus: true,
    showCancellation: true,
}

const STATUS_FILTERS = [
    { value: '', label: 'All programs' },
    { value: 'pending', label: 'Pending' },
    { value: 'pending_eligibility', label: 'Eligibility review' },
    { value: 'pending_payment', label: 'Pending payment' },
    { value: 'confirmed', label: 'Confirmed' },
    { value: 'registered', label: 'Registered' },
    { value: 'completed', label: 'Completed' },
    { value: 'waitlisted', label: 'Waitlisted' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'failed', label: 'Failed' },
]

const STATUS_CONFIG = {
    pending: {
        label: 'Pending',
        tone: 'warning',
    },

    pending_eligibility: {
        label: 'Eligibility review',
        tone: 'warning',
    },

    pending_payment: {
        label: 'Pending payment',
        tone: 'warning',
    },

    confirmed: {
        label: 'Confirmed',
        tone: 'success',
    },

    registered: {
        label: 'Registered',
        tone: 'success',
    },

    completed: {
        label: 'Completed',
        tone: 'success',
    },

    cancelled: {
        label: 'Cancelled',
        tone: 'neutral',
    },

    rejected: {
        label: 'Rejected',
        tone: 'danger',
    },

    failed: {
        label: 'Failed',
        tone: 'danger',
    },

    waitlisted: {
        label: 'Waitlisted',
        tone: 'info',
    },
}

const PAYMENT_STATUS_CONFIG = {
    paid: {
        label: 'Paid',
        tone: 'success',
    },

    completed: {
        label: 'Paid',
        tone: 'success',
    },

    succeeded: {
        label: 'Paid',
        tone: 'success',
    },

    pending: {
        label: 'Payment pending',
        tone: 'warning',
    },

    unpaid: {
        label: 'Unpaid',
        tone: 'warning',
    },

    required: {
        label: 'Payment required',
        tone: 'warning',
    },

    failed: {
        label: 'Payment failed',
        tone: 'danger',
    },

    refunded: {
        label: 'Refunded',
        tone: 'info',
    },

    partially_refunded: {
        label: 'Partially refunded',
        tone: 'info',
    },

    not_required: {
        label: 'Not required',
        tone: 'neutral',
    },
}

/* =========================================================
   HELPERS
   ========================================================= */

function normalizeText(value) {
    return value === null || value === undefined
        ? ''
        : String(value).trim()
}

function normalizeStatus(value) {
    return normalizeText(value).toLowerCase()
}

function getDisplayName(value) {
    if (value && typeof value === 'object') {
        return normalizeText(
            value.name ??
            value.title ??
            value.label
        )
    }

    return normalizeText(value)
}

function formatDate(value) {
    if (!value) {
        return null
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return null
    }

    return new Intl.DateTimeFormat('en-KE', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

function formatCurrency(value, currency = 'KES') {
    if (
        value === null ||
        value === undefined ||
        value === ''
    ) {
        return 'Not available'
    }

    const amount = Number(value)

    if (!Number.isFinite(amount) || amount < 0) {
        return 'Not available'
    }

    try {
        return new Intl.NumberFormat('en-KE', {
            style: 'currency',
            currency,
            maximumFractionDigits: 2,
        }).format(amount)
    } catch {
        return `${amount.toLocaleString('en-KE')} ${currency}`
    }
}

function formatDeliveryFormat(value) {
    const format = normalizeStatus(value)

    const formats = {
        online: 'Online',
        in_person: 'In person',
        hybrid: 'Hybrid',
    }

    return formats[format] || getDisplayName(value)
}

function normalizeImage(value) {
    const image = normalizeText(value)

    if (
        image.startsWith('/') &&
        !image.startsWith('//')
    ) {
        return image
    }

    try {
        const url = new URL(image)

        return url.protocol === 'https:'
            ? url.href
            : null
    } catch {
        return null
    }
}

function getRegistrationTitle(registration) {
    return normalizeText(
        registration.programTitle ||
        registration.program?.title ||
        'Wellness program'
    )
}

function getRegistrationSlug(registration) {
    return normalizeText(
        registration.programSlug ||
        registration.program?.slug
    )
}

function getRegistrationId(registration) {
    return normalizeText(
        registration.id ??
        registration.reference
    )
}

function getErrorMessage(error, fallback) {
    return normalizeText(error?.message) || fallback
}

function isUpcomingRegistration(registration) {
    if (
        !isProgramRegistrationConfirmed(registration) ||
        registration.status === 'completed'
    ) {
        return false
    }

    const startDate = registration.program?.startDate

    if (!startDate) {
        return false
    }

    const timestamp = new Date(startDate).getTime()

    return Number.isFinite(timestamp) &&
        timestamp > Date.now()
}

function hasOutstandingPayment(registration) {
    if (
        registration.paymentRequired !== true ||
        ['cancelled', 'rejected', 'completed'].includes(
            normalizeStatus(registration.status)
        )
    ) {
        return false
    }

    return [
        'pending',
        'unpaid',
        'required',
        'failed',
    ].includes(
        normalizeStatus(registration.paymentStatus)
    )
}

function createIdempotencyKey() {
    if (typeof globalThis.crypto?.randomUUID !== 'function') {
        throw new Error(
            'A secure browser context is required for this operation.'
        )
    }

    return globalThis.crypto.randomUUID()
}

/* =========================================================
   STATUS BADGE
   ========================================================= */

function StatusBadge({
    status,
    type = 'registration',
}) {
    const normalized = normalizeStatus(status)

    const configuration =
        type === 'payment'
            ? PAYMENT_STATUS_CONFIG
            : STATUS_CONFIG

    const item = configuration[normalized] ?? {
        label: normalized
            ? normalized.replaceAll('_', ' ')
            : 'Unknown',
        tone: 'neutral',
    }

    return (
        <span
            className={[
                'sue-my-programs-badge',
                `sue-my-programs-badge--${item.tone}`,
            ].join(' ')}
        >
            <span
                className="sue-my-programs-badge-dot"
                aria-hidden="true"
            />

            {item.label}
        </span>
    )
}

/* =========================================================
   PROGRAM IMAGE
   ========================================================= */

function RegistrationImage({
    registration,
}) {
    const source = normalizeImage(
        registration.program?.coverImage ??
        registration.program?.image
    )

    const [failedSource, setFailedSource] =
        useState(null)

    const showImage =
        source && source !== failedSource

    return (
        <div className="sue-my-programs-card-image">
            {showImage ? (
                <img
                    src={source}
                    alt={
                        registration.program?.imageAlt ||
                        getRegistrationTitle(registration)
                    }
                    loading="lazy"
                    decoding="async"
                    onError={() => setFailedSource(source)}
                />
            ) : (
                <div className="sue-my-programs-image-placeholder">
                    <BookOpen
                        size={42}
                        strokeWidth={1.3}
                        aria-hidden="true"
                    />

                    <span>Wellness & Growth</span>
                </div>
            )}
        </div>
    )
}

/* =========================================================
   BREADCRUMBS
   ========================================================= */

function ProgramsBreadcrumbs() {
    return (
        <nav
            className="sue-my-programs-breadcrumbs"
            aria-label="Breadcrumb"
        >
            <Link to="/">Home</Link>

            <ChevronRight
                size={14}
                aria-hidden="true"
            />

            <Link to="/account">My Account</Link>

            <ChevronRight
                size={14}
                aria-hidden="true"
            />

            <span aria-current="page">
                My Programs
            </span>
        </nav>
    )
}

/* =========================================================
   SUMMARY
   ========================================================= */

function ProgramsSummary({
    registrations,
    total,
}) {
    const statistics = useMemo(() => {
        return {
            upcoming: registrations.filter(
                isUpcomingRegistration
            ).length,

            completed: registrations.filter(
                (registration) =>
                    registration.status === 'completed'
            ).length,

            pendingPayment: registrations.filter(
                hasOutstandingPayment
            ).length,
        }
    }, [registrations])

    const cards = [
        {
            label: 'Matching registrations',
            value: total ?? '—',
            icon: BookOpen,
            tone: 'primary',
        },
        {
            label: 'Upcoming on this page',
            value: statistics.upcoming,
            icon: CalendarDays,
            tone: 'info',
        },
        {
            label: 'Completed on this page',
            value: statistics.completed,
            icon: CheckCircle2,
            tone: 'success',
        },
        {
            label: 'Awaiting payment on this page',
            value: statistics.pendingPayment,
            icon: Wallet,
            tone: 'warning',
        },
    ]

    return (
        <section
            className="sue-my-programs-summary"
            aria-label="Registration summary"
        >
            {cards.map((card) => {
                const Icon = card.icon

                return (
                    <article
                        key={card.label}
                        className="sue-my-programs-summary-card"
                    >
                        <div
                            className={[
                                'sue-my-programs-summary-icon',
                                `sue-my-programs-summary-icon--${card.tone}`,
                            ].join(' ')}
                        >
                            <Icon
                                size={22}
                                strokeWidth={1.7}
                                aria-hidden="true"
                            />
                        </div>

                        <div>
                            <span className="sue-my-programs-summary-value">
                                {card.value}
                            </span>

                            <span className="sue-my-programs-summary-label">
                                {card.label}
                            </span>
                        </div>
                    </article>
                )
            })}
        </section>
    )
}

/* =========================================================
   TOOLBAR
   ========================================================= */

function ProgramsToolbar({
    search,
    status,
    sort,
    onSearchChange,
    onStatusChange,
    onSortChange,
    onClear,
    onRefresh,
    isLoading,
    content,
}) {
    const hasFilters =
        Boolean(search) ||
        Boolean(status) ||
        sort !== 'newest'

    return (
        <section
            className="sue-my-programs-toolbar"
            aria-label="Registration filters"
        >
            {content.showSearch !== false && (
                <div className="sue-my-programs-search">
                    <Search
                        size={19}
                        aria-hidden="true"
                    />

                    <input
                        type="search"
                        value={search}
                        placeholder="Search your programs..."
                        aria-label="Search your programs"
                        onChange={(event) =>
                            onSearchChange(event.target.value)
                        }
                    />

                    {search && (
                        <button
                            type="button"
                            aria-label="Clear search"
                            onClick={() => onSearchChange('')}
                        >
                            <X size={17} />
                        </button>
                    )}
                </div>
            )}

            {content.showFilters !== false && (
                <div className="sue-my-programs-filter-controls">
                    <select
                        value={status}
                        aria-label="Filter by registration status"
                        onChange={(event) =>
                            onStatusChange(event.target.value)
                        }
                    >
                        {STATUS_FILTERS.map((option) => (
                            <option
                                key={option.value}
                                value={option.value}
                            >
                                {option.label}
                            </option>
                        ))}
                    </select>

                    <select
                        value={sort}
                        aria-label="Sort registrations"
                        onChange={(event) =>
                            onSortChange(event.target.value)
                        }
                    >
                        <option value="newest">
                            Newest first
                        </option>

                        <option value="oldest">
                            Oldest first
                        </option>
                    </select>
                </div>
            )}

            <div className="sue-my-programs-toolbar-actions">
                {hasFilters && (
                    <button
                        type="button"
                        className="sue-my-programs-clear-filters"
                        onClick={onClear}
                    >
                        Clear filters
                    </button>
                )}

                <button
                    type="button"
                    className="sue-my-programs-refresh"
                    aria-label="Refresh registrations"
                    disabled={isLoading}
                    onClick={onRefresh}
                >
                    <RefreshCw
                        size={18}
                        className={
                            isLoading
                                ? 'sue-my-programs-spin'
                                : undefined
                        }
                    />
                </button>
            </div>
        </section>
    )
}

/* =========================================================
   REGISTRATION CARD
   ========================================================= */

function RegistrationCard({
    registration,
    content,
    onCancel,
    onPaymentRequested,
    isCancelling,
}) {
    const program = registration.program

    const title = getRegistrationTitle(registration)
    const slug = getRegistrationSlug(registration)

    const category = getDisplayName(
        program?.category
    )

    const duration = getDisplayName(
        program?.duration
    )

    const deliveryFormat = formatDeliveryFormat(
        program?.deliveryFormat
    )

    const location = getDisplayName(
        program?.location
    )

    const startDate = formatDate(
        program?.startDate
    )

    const endDate = formatDate(
        program?.endDate
    )

    const registeredAt = formatDate(
        registration.registeredAt
    )

    const cancelledAt = formatDate(
        registration.cancelledAt
    )

    const completedAt = formatDate(
        registration.completedAt
    )

    const canCancel =
        content.showCancellation !== false &&
        canCancelProgramRegistration(registration)

    const paymentOutstanding =
        hasOutstandingPayment(registration)

    const paymentLabel =
        registration.paymentRequired === false &&
            Number(registration.amount) === 0 &&
            registration.amount !== null
            ? 'not_required'
            : registration.paymentStatus

    return (
        <article className="sue-my-programs-card">
            <div className="sue-my-programs-card-media">
                <RegistrationImage
                    registration={registration}
                />

                <div className="sue-my-programs-card-status">
                    <StatusBadge
                        status={registration.status}
                    />
                </div>
            </div>

            <div className="sue-my-programs-card-body">
                {category && (
                    <span className="sue-my-programs-card-category">
                        {category}
                    </span>
                )}

                <h2>
                    {slug ? (
                        <Link
                            to={`/programs/${encodeURIComponent(slug)}`}
                        >
                            {title}
                        </Link>
                    ) : title}
                </h2>

                <div className="sue-my-programs-card-reference">
                    <span>Registration reference</span>

                    <strong>
                        {registration.reference ||
                            getRegistrationId(registration)}
                    </strong>
                </div>

                <div className="sue-my-programs-card-metadata">
                    {startDate && (
                        <div>
                            <CalendarDays size={16} />

                            <span>
                                {startDate}

                                {endDate &&
                                    endDate !== startDate &&
                                    ` – ${endDate}`}
                            </span>
                        </div>
                    )}

                    {!startDate && (
                        <div>
                            <CalendarDays size={16} />
                            <span>Schedule to be announced</span>
                        </div>
                    )}

                    {duration && (
                        <div>
                            <Clock3 size={16} />
                            <span>{duration}</span>
                        </div>
                    )}

                    {deliveryFormat && (
                        <div>
                            <GraduationCap size={16} />
                            <span>{deliveryFormat}</span>
                        </div>
                    )}

                    {location && (
                        <div>
                            <MapPin size={16} />
                            <span>{location}</span>
                        </div>
                    )}
                </div>

                {content.showPaymentStatus !== false && (
                    <div className="sue-my-programs-payment">
                        <div className="sue-my-programs-payment-heading">
                            <CreditCard size={17} />

                            <span>Registration fee</span>
                        </div>

                        <div className="sue-my-programs-payment-details">
                            <strong>
                                {formatCurrency(
                                    registration.amount,
                                    registration.currency
                                )}
                            </strong>

                            <StatusBadge
                                status={paymentLabel}
                                type="payment"
                            />
                        </div>
                    </div>
                )}

                <div className="sue-my-programs-card-dates">
                    {registeredAt && (
                        <span>
                            Registered: {registeredAt}
                        </span>
                    )}

                    {completedAt && (
                        <span>
                            Completed: {completedAt}
                        </span>
                    )}

                    {cancelledAt && (
                        <span>
                            Cancelled: {cancelledAt}
                        </span>
                    )}
                </div>

                {registration.status === 'cancelled' &&
                    registration.cancellationReason && (
                        <div className="sue-my-programs-cancellation-note">
                            <strong>Cancellation reason</strong>

                            <p>
                                {registration.cancellationReason}
                            </p>
                        </div>
                    )}

                {paymentOutstanding &&
                    typeof onPaymentRequested !== 'function' && (
                        <div className="sue-my-programs-payment-notice">
                            <CircleAlert size={17} />

                            <span>
                                Payment is outstanding.
                                Online payment is not available
                                from this page yet.
                            </span>
                        </div>
                    )}

                <div className="sue-my-programs-card-actions">
                    {slug && (
                        <Link
                            className="sue-my-programs-button sue-my-programs-button--outline"
                            to={`/programs/${encodeURIComponent(slug)}`}
                        >
                            View Program
                            <ArrowRight size={16} />
                        </Link>
                    )}

                    {paymentOutstanding &&
                        typeof onPaymentRequested === 'function' && (
                            <button
                                type="button"
                                className="sue-my-programs-button sue-my-programs-button--primary"
                                onClick={() =>
                                    onPaymentRequested(registration)
                                }
                            >
                                <Wallet size={16} />
                                Continue Payment
                            </button>
                        )}

                    {canCancel && (
                        <button
                            type="button"
                            className="sue-my-programs-cancel-button"
                            disabled={isCancelling}
                            onClick={() => onCancel(registration)}
                        >
                            {isCancelling ? (
                                <LoaderCircle
                                    size={16}
                                    className="sue-my-programs-spin"
                                />
                            ) : (
                                <XCircle size={16} />
                            )}

                            Cancel registration
                        </button>
                    )}
                </div>
            </div>
        </article>
    )
}

/* =========================================================
   CANCELLATION DIALOG
   ========================================================= */

function CancellationDialog({
    registration,
    onClose,
    onConfirm,
    isSubmitting,
    error,
}) {
    const dialogRef = useRef(null)
    const [reason, setReason] = useState('')

    useEffect(() => {
        const dialog = dialogRef.current

        if (dialog && !dialog.open) {
            dialog.showModal()
        }

        return () => {
            if (dialog?.open) {
                dialog.close()
            }
        }
    }, [])

    function handleSubmit(event) {
        event.preventDefault()

        if (!isSubmitting) {
            onConfirm(reason.trim())
        }
    }

    return (
        <dialog
            ref={dialogRef}
            className="sue-my-programs-dialog"
            aria-labelledby="program-cancellation-heading"
            onCancel={(event) => {
                event.preventDefault()

                if (!isSubmitting) {
                    onClose()
                }
            }}
            onClick={(event) => {
                if (
                    event.target === event.currentTarget &&
                    !isSubmitting
                ) {
                    onClose()
                }
            }}
        >
            <form
                className="sue-my-programs-dialog-content"
                onSubmit={handleSubmit}
            >
                <button
                    type="button"
                    className="sue-my-programs-dialog-close"
                    aria-label="Close cancellation dialog"
                    disabled={isSubmitting}
                    onClick={onClose}
                >
                    <X size={21} />
                </button>

                <div className="sue-my-programs-dialog-icon">
                    <CircleAlert size={28} />
                </div>

                <h2 id="program-cancellation-heading">
                    Cancel registration?
                </h2>

                <p>
                    You are requesting cancellation of your
                    registration for{' '}
                    <strong>
                        {getRegistrationTitle(registration)}
                    </strong>.
                </p>

                <p>
                    Any applicable refund will be determined
                    according to the program's cancellation
                    policy.
                </p>

                <label htmlFor="program-cancellation-reason">
                    Cancellation reason (optional)
                </label>

                <textarea
                    id="program-cancellation-reason"
                    value={reason}
                    rows={4}
                    maxLength={500}
                    disabled={isSubmitting}
                    placeholder="Enter your reason..."
                    onChange={(event) =>
                        setReason(event.target.value)
                    }
                />

                <span className="sue-my-programs-character-count">
                    {reason.length}/500
                </span>

                {error && (
                    <div
                        className="sue-my-programs-dialog-error"
                        role="alert"
                    >
                        <CircleAlert size={18} />
                        <span>{error}</span>
                    </div>
                )}

                <div className="sue-my-programs-dialog-actions">
                    <button
                        type="button"
                        className="sue-my-programs-button sue-my-programs-button--outline"
                        disabled={isSubmitting}
                        onClick={onClose}
                    >
                        Keep registration
                    </button>

                    <button
                        type="submit"
                        className="sue-my-programs-button sue-my-programs-button--danger"
                        disabled={isSubmitting}
                    >
                        {isSubmitting && (
                            <LoaderCircle
                                size={17}
                                className="sue-my-programs-spin"
                            />
                        )}

                        {isSubmitting
                            ? 'Cancelling...'
                            : 'Confirm cancellation'}
                    </button>
                </div>
            </form>
        </dialog>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function ProgramsLoading() {
    return (
        <div
            className="sue-my-programs-grid"
            role="status"
            aria-label="Loading your programs"
        >
            {Array.from({ length: 6 }, (_, index) => (
                <div
                    key={index}
                    className="sue-my-programs-skeleton"
                    aria-hidden="true"
                >
                    <div className="sue-my-programs-skeleton-image" />

                    <div className="sue-my-programs-skeleton-body">
                        <div />
                        <div />
                        <div />
                        <div />
                        <div />
                    </div>
                </div>
            ))}
        </div>
    )
}

/* =========================================================
   EMPTY STATE
   ========================================================= */

function ProgramsEmpty({
    content,
    hasFilters,
    onClear,
}) {
    return (
        <section className="sue-my-programs-empty">
            <div className="sue-my-programs-empty-icon">
                {hasFilters ? (
                    <Search
                        size={38}
                        strokeWidth={1.4}
                    />
                ) : (
                    <BookOpen
                        size={38}
                        strokeWidth={1.4}
                    />
                )}
            </div>

            <h2>
                {hasFilters
                    ? 'No matching programs'
                    : content.emptyHeading}
            </h2>

            <p>
                {hasFilters
                    ? 'Try a different search or change your filters.'
                    : content.emptyDescription}
            </p>

            {hasFilters ? (
                <button
                    type="button"
                    className="sue-my-programs-button sue-my-programs-button--primary"
                    onClick={onClear}
                >
                    Clear filters
                </button>
            ) : (
                <Link
                    to="/programs"
                    className="sue-my-programs-button sue-my-programs-button--primary"
                >
                    {content.browseLabel}

                    <ArrowRight size={17} />
                </Link>
            )}
        </section>
    )
}

/* =========================================================
   ERROR STATE
   ========================================================= */

function ProgramsError({
    error,
    onRetry,
}) {
    const unauthorized = error?.status === 401

    return (
        <section
            className="sue-my-programs-error"
            role="alert"
        >
            <div className="sue-my-programs-error-icon">
                <CircleAlert size={34} />
            </div>

            <h2>
                {unauthorized
                    ? 'Sign in to view your programs'
                    : 'Unable to load your programs'}
            </h2>

            <p>
                {unauthorized
                    ? 'Please sign in to access your registration history.'
                    : getErrorMessage(
                        error,
                        'Something went wrong. Please try again.'
                    )}
            </p>

            {unauthorized ? (
                <Link
                    to="/login"
                    className="sue-my-programs-button sue-my-programs-button--primary"
                >
                    Sign in
                    <ArrowRight size={17} />
                </Link>
            ) : (
                <button
                    type="button"
                    className="sue-my-programs-button sue-my-programs-button--primary"
                    onClick={onRetry}
                >
                    <RefreshCw size={17} />
                    Try again
                </button>
            )}
        </section>
    )
}

/* =========================================================
   PAGINATION
   ========================================================= */

function ProgramsPagination({
    pagination,
    page,
    onPageChange,
    isLoading,
}) {
    if (!pagination) {
        return null
    }

    const totalPages = pagination.totalPages

    const hasPrevious =
        pagination.hasPreviousPage ?? page > 1

    const hasNext =
        pagination.hasNextPage ??
        (
            Number.isInteger(totalPages) &&
            page < totalPages
        )

    if (!hasPrevious && !hasNext) {
        return null
    }

    const pages = Number.isInteger(totalPages)
        ? Array.from(
            {
                length: Math.min(totalPages, 5),
            },
            (_, index) => {
                const start = Math.max(
                    1,
                    Math.min(
                        page - 2,
                        totalPages - 4
                    )
                )

                return start + index
            }
        )
        : []

    return (
        <nav
            className="sue-my-programs-pagination"
            aria-label="Programs pagination"
        >
            <button
                type="button"
                disabled={!hasPrevious || isLoading}
                onClick={() => onPageChange(page - 1)}
                aria-label="Previous page"
            >
                <ChevronLeft size={18} />
            </button>

            {pages.map((number) => (
                <button
                    key={number}
                    type="button"
                    className={
                        number === page
                            ? 'is-active'
                            : undefined
                    }
                    aria-current={
                        number === page
                            ? 'page'
                            : undefined
                    }
                    disabled={isLoading}
                    onClick={() => onPageChange(number)}
                >
                    {number}
                </button>
            ))}

            {!pages.length && (
                <span>Page {page}</span>
            )}

            <button
                type="button"
                disabled={!hasNext || isLoading}
                onClick={() => onPageChange(page + 1)}
                aria-label="Next page"
            >
                <ChevronRight size={18} />
            </button>
        </nav>
    )
}

/* =========================================================
   MAIN PAGE
   ========================================================= */

export default function MyProgramsPage({
    content,
    onPaymentRequested,
    onRegistrationCancelled,
}) {
    const settings = useMemo(
        () => ({
            ...DEFAULT_CONTENT,
            ...(content ?? {}),
        }),
        [content]
    )

    const resultsRef = useRef(null)

    const cancellationKeyRef = useRef(null)
    const cancellationPendingRef = useRef(false)

    const [search, setSearch] = useState('')
    const [debouncedSearch, setDebouncedSearch] =
        useState('')

    const [status, setStatus] = useState('')
    const [sort, setSort] = useState('newest')
    const [registrationView, setRegistrationView] = useState('grid')
    const [page, setPage] = useState(1)

    const [requestVersion, setRequestVersion] =
        useState(0)

    const [result, setResult] = useState(null)

    const [selectedRegistration, setSelectedRegistration] =
        useState(null)

    const [isCancelling, setIsCancelling] =
        useState(false)

    const [cancellationError, setCancellationError] =
        useState('')

    const [notice, setNotice] = useState('')

    const requestKey = useMemo(
        () => JSON.stringify({
            search: debouncedSearch,
            status,
            sort,
            page,
            requestVersion,
        }),
        [
            debouncedSearch,
            status,
            sort,
            page,
            requestVersion,
        ]
    )

    const currentResult =
        result?.key === requestKey
            ? result
            : null

    const isLoading = !currentResult

    const registrations =
        currentResult?.data?.items ?? []

    const pagination =
        currentResult?.data?.pagination ?? null

    const error = currentResult?.error ?? null

    const isMock =
        currentResult?.data?.isMock === true

    const hasFilters =
        Boolean(search) ||
        Boolean(status) ||
        sort !== 'newest'

    /* =====================================================
       PAGE TITLE
       ===================================================== */

    useEffect(() => {
        const previousTitle = document.title

        document.title = 'My Programs | SUE'

        return () => {
            if (document.title === 'My Programs | SUE') {
                document.title = previousTitle
            }
        }
    }, [])

    /* =====================================================
       SEARCH DEBOUNCE
       ===================================================== */

    useEffect(() => {
        const timeout = window.setTimeout(() => {
            setDebouncedSearch(search.trim())
            setPage(1)
        }, 350)

        return () => window.clearTimeout(timeout)
    }, [search])

    /* =====================================================
       FETCH REGISTRATIONS
       ===================================================== */

    useEffect(() => {
        const controller = new AbortController()

        let active = true

        async function loadRegistrations() {
            try {
                const response = await getMyPrograms({
                    page,
                    limit: PAGE_SIZE,
                    search: debouncedSearch,
                    status,
                    sort,
                    signal: controller.signal,
                })

                if (!active) {
                    return
                }

                const totalPages =
                    response.pagination?.totalPages

                if (
                    Number.isInteger(totalPages) &&
                    page > Math.max(1, totalPages)
                ) {
                    setPage(Math.max(1, totalPages))
                    return
                }

                setResult({
                    key: requestKey,
                    data: response,
                    error: null,
                })
            } catch (requestError) {
                if (
                    !active ||
                    isRequestCancelled(requestError)
                ) {
                    return
                }

                setResult({
                    key: requestKey,
                    data: null,
                    error: requestError,
                })
            }
        }

        loadRegistrations()

        return () => {
            active = false
            controller.abort()
        }
    }, [
        page,
        debouncedSearch,
        status,
        sort,
        requestKey,
    ])

    /* =====================================================
       FILTER HANDLERS
       ===================================================== */

    const handleRefresh = useCallback(() => {
        setRequestVersion((version) => version + 1)
    }, [])

    const handleSearchChange = useCallback((value) => {
        setSearch(value)
    }, [])

    const handleStatusChange = useCallback((value) => {
        setStatus(value)
        setPage(1)
    }, [])

    const handleSortChange = useCallback((value) => {
        setSort(value)
        setPage(1)
    }, [])

    const handleClearFilters = useCallback(() => {
        setSearch('')
        setDebouncedSearch('')
        setStatus('')
        setSort('newest')
        setPage(1)
    }, [])

    const handlePageChange = useCallback((value) => {
        const nextPage = Number(value)

        if (
            !Number.isInteger(nextPage) ||
            nextPage < 1
        ) {
            return
        }

        setPage(nextPage)

        resultsRef.current?.scrollIntoView({
            behavior: 'auto',
            block: 'start',
        })
    }, [])

    /* =====================================================
       CANCELLATION HANDLERS
       ===================================================== */

    const handleOpenCancellation = useCallback(
        (registration) => {
            if (
                !canCancelProgramRegistration(registration)
            ) {
                return
            }

            setCancellationError('')
            setNotice('')
            cancellationKeyRef.current = null

            setSelectedRegistration(registration)
        },
        []
    )

    const handleCloseCancellation = useCallback(() => {
        if (cancellationPendingRef.current) {
            return
        }

        setSelectedRegistration(null)
        setCancellationError('')
        cancellationKeyRef.current = null
    }, [])

    const handleConfirmCancellation = useCallback(
        async (reason) => {
            if (
                !selectedRegistration ||
                cancellationPendingRef.current
            ) {
                return
            }

            if (
                !canCancelProgramRegistration(
                    selectedRegistration
                )
            ) {
                setCancellationError(
                    'This registration can no longer be cancelled.'
                )

                return
            }

            cancellationPendingRef.current = true

            setIsCancelling(true)
            setCancellationError('')

            let updatedRegistration

            try {
                const id = getRegistrationId(
                    selectedRegistration
                )

                const previousRequest =
                    cancellationKeyRef.current

                if (
                    !previousRequest ||
                    previousRequest.reason !== reason
                ) {
                    cancellationKeyRef.current = {
                        reason,
                        key: createIdempotencyKey(),
                    }
                }

                updatedRegistration =
                    await cancelProgramRegistration(
                        id,
                        { reason },
                        {
                            idempotencyKey:
                                cancellationKeyRef.current.key,
                        }
                    )

                setSelectedRegistration(null)
                cancellationKeyRef.current = null

                setNotice(
                    updatedRegistration.status === 'cancelled'
                        ? 'Your registration has been cancelled.'
                        : 'Your cancellation request has been submitted.'
                )

                handleRefresh()
            } catch (requestError) {
                setCancellationError(
                    getErrorMessage(
                        requestError,
                        'Unable to cancel your registration.'
                    )
                )
            } finally {
                cancellationPendingRef.current = false
                setIsCancelling(false)
            }

            if (
                updatedRegistration &&
                typeof onRegistrationCancelled === 'function'
            ) {
                try {
                    await onRegistrationCancelled(
                        updatedRegistration
                    )
                } catch {
                    setNotice(
                        'Your registration was updated. Refresh your account to see the latest information.'
                    )
                }
            }
        },
        [
            selectedRegistration,
            handleRefresh,
            onRegistrationCancelled,
        ]
    )

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <div className="sue-my-programs-page sue-v2-customer sue-v2-my-programs">
            <section className="sue-my-programs-hero">
                <div className="sue-my-programs-container">
                    {settings.showBreadcrumbs !== false && (
                        <ProgramsBreadcrumbs />
                    )}

                    <div className="sue-my-programs-hero-content">
                        <div>
                            {settings.eyebrow && (
                                <span className="sue-my-programs-eyebrow">
                                    {settings.eyebrow}
                                </span>
                            )}

                            <h1>{settings.heading}</h1>

                            <p>{settings.description}</p>
                        </div>

                        <div className="sue-v2-programs-hero-aside">
                            <div className="sue-v2-programs-photo" aria-hidden="true" />
                            <Link
                                to="/programs"
                                className="sue-my-programs-button sue-my-programs-button--primary"
                            >
                                Browse Programs
                                <ArrowRight size={18} />
                            </Link>
                        </div>
                    </div>
                </div>
            </section>

            <div className="sue-my-programs-container sue-my-programs-main">
                <Link
                    to="/account"
                    className="sue-my-programs-back-link"
                >
                    <ArrowLeft size={17} />
                    Back to my account
                </Link>

                {notice && (
                    <div
                        className="sue-my-programs-success-notice"
                        role="status"
                    >
                        <CheckCircle2 size={21} />

                        <span>{notice}</span>

                        <button
                            type="button"
                            aria-label="Dismiss notification"
                            onClick={() => setNotice('')}
                        >
                            <X size={18} />
                        </button>
                    </div>
                )}

                {isMock && (
                    <div
                        className="sue-my-programs-demo-notice"
                        role="status"
                    >
                        <CircleAlert size={19} />

                        <span>
                            Demonstration mode. Your actual
                            registration history will be available
                            when the backend is connected.
                        </span>
                    </div>
                )}

                {!isLoading &&
                    !error &&
                    settings.showSummary !== false && (
                        <ProgramsSummary
                            registrations={registrations}
                            total={pagination?.total}
                        />
                    )}

                <section
                    ref={resultsRef}
                    className="sue-my-programs-results"
                    aria-label="My program registrations"
                    aria-busy={isLoading}
                >
                    <div className="sue-my-programs-results-heading">
                        <h2>Your Registrations</h2>

                        {!isLoading &&
                            !error &&
                            pagination?.total !== null &&
                            pagination?.total !== undefined && (
                                <span>
                                    {pagination.total}{' '}

                                    {pagination.total === 1
                                        ? 'registration'
                                        : 'registrations'}
                                </span>
                            )}
                    </div>

                    <ProgramsToolbar
                        search={search}
                        status={status}
                        sort={sort}
                        onSearchChange={handleSearchChange}
                        onStatusChange={handleStatusChange}
                        onSortChange={handleSortChange}
                        onClear={handleClearFilters}
                        onRefresh={handleRefresh}
                        isLoading={isLoading}
                        content={settings}
                    />

                    {isLoading ? (
                        <ProgramsLoading />
                    ) : error ? (
                        <ProgramsError
                            error={error}
                            onRetry={handleRefresh}
                        />
                    ) : registrations.length === 0 ? (
                        <ProgramsEmpty
                            content={settings}
                            hasFilters={hasFilters}
                            onClear={handleClearFilters}
                        />
                    ) : (
                        <>
                            <div className="sue-v2-customer-view" role="group" aria-label="Display layout">
                            {[['grid', 'Gallery'], ['list', 'List']].map(([value, label]) => (
                                <button type="button" key={value} aria-pressed={registrationView === value}
                                    onClick={() => setRegistrationView(value)}>{label}</button>
                            ))}
                        </div>
                            <div className="sue-my-programs-grid sue-v2-registration-list" data-view={registrationView}>
                                {registrations.map((registration) => (
                                    <RegistrationCard
                                        key={getRegistrationId(registration)}
                                        registration={registration}
                                        content={settings}
                                        onCancel={handleOpenCancellation}
                                        onPaymentRequested={onPaymentRequested}
                                        isCancelling={
                                            isCancelling &&
                                            getRegistrationId(
                                                selectedRegistration ?? {}
                                            ) ===
                                            getRegistrationId(registration)
                                        }
                                    />
                                ))}
                            </div>

                            <ProgramsPagination
                                pagination={pagination}
                                page={page}
                                onPageChange={handlePageChange}
                                isLoading={isLoading}
                            />
                        </>
                    )}
                </section>

                <section className="sue-my-programs-help">
                    <div>
                        <h2>Need help with your registration?</h2>

                        <p>
                            Contact us for assistance with
                            program schedules, registration
                            questions or payment enquiries.
                        </p>
                    </div>

                    <Link
                        to="/contact"
                        className="sue-my-programs-button sue-my-programs-button--outline"
                    >
                        Contact Us
                        <ArrowRight size={17} />
                    </Link>
                </section>
            </div>

            {selectedRegistration && (
                <CancellationDialog
                    key={getRegistrationId(selectedRegistration)}
                    registration={selectedRegistration}
                    onClose={handleCloseCancellation}
                    onConfirm={handleConfirmCancellation}
                    isSubmitting={isCancelling}
                    error={cancellationError}
                />
            )}
        </div>
    )
}
