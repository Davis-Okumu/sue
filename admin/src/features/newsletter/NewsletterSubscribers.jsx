import {
    useEffect,
    useId,
    useRef,
    useState,
} from 'react'

import {
    useNewsletterFilters,
    useNewsletterSubscribers,
    useNewsletterSubscriberActions,
} from './useNewsletter.js'

import {
    NEWSLETTER_STATUS_OPTIONS,
    NEWSLETTER_PAGE_SIZES,
    createNewsletterFilters,
    formatNewsletterCount,
    formatNewsletterDate,
    getNewsletterSubscriberName,
    getNewsletterStatusLabel,
    getNewsletterStatusTone,
    getNewsletterConsentState,
    getNewsletterMarketingState,
    getNewsletterUnsubscribeEligibility,
    getNewsletterErrorMessage,
} from './newsletter.utils.js'

import './NewsletterSubscribers.css'

/* =========================================================
   SUE ADMIN - NEWSLETTER SUBSCRIBER MANAGEMENT
========================================================= */

const TONE_CLASSES = Object.freeze({
    neutral: 'newsletter-subscribers__badge--neutral',
    success: 'newsletter-subscribers__badge--success',
    warning: 'newsletter-subscribers__badge--warning',
    danger: 'newsletter-subscribers__badge--danger',
    info: 'newsletter-subscribers__badge--info',
})

const MAXIMUM_PAGE = 10000

/* =========================================================
   1. ICONS
========================================================= */

function SubscriberIcon({
    name,
    size = 18,
}) {
    let content

    switch (name) {
        case 'search':
            content = (
                <>
                    <circle cx="11" cy="11" r="7" />
                    <path d="m16 16 5 5" />
                </>
            )
            break

        case 'refresh':
            content = (
                <>
                    <path d="M20 7v5h-5M4 17v-5h5" />
                    <path d="M6 8a7 7 0 0 1 12-2l2 6M4 12l2 6a7 7 0 0 0 12-2" />
                </>
            )
            break

        case 'mail':
            content = (
                <>
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="m3 7 9 6 9-6" />
                </>
            )
            break

        case 'eye':
            content = (
                <>
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                </>
            )
            break

        case 'previous':
            content = <path d="m15 6-6 6 6 6" />
            break

        case 'next':
            content = <path d="m9 6 6 6-6 6" />
            break

        case 'shield':
            content = (
                <>
                    <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" />
                    <path d="m8 12 3 3 5-6" />
                </>
            )
            break

        case 'unsubscribe':
            content = (
                <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M8 12h8" />
                </>
            )
            break

        case 'close':
            content = <path d="m6 6 12 12M18 6 6 18" />
            break

        default:
            content = (
                <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v6M12 16h.01" />
                </>
            )
    }

    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
        >
            {content}
        </svg>
    )
}

/* =========================================================
   2. PRESENTATION COMPONENTS
========================================================= */

function SubscriberBadge({
    label,
    tone = 'neutral',
}) {
    const toneClass = Object.hasOwn(TONE_CLASSES, tone)
        ? TONE_CLASSES[tone]
        : TONE_CLASSES.neutral

    return (
        <span
            className={
                'newsletter-subscribers__badge ' +
                toneClass
            }
        >
            <span
                className="newsletter-subscribers__badge-dot"
                aria-hidden="true"
            />

            {label}
        </span>
    )
}

function SubscriberIdentity({
    subscriber,
}) {
    const name = getNewsletterSubscriberName(subscriber)

    const initial = Array.from(
        subscriber.name?.trim() ||
        subscriber.email ||
        '?',
    )[0]?.toUpperCase() || '?'

    return (
        <div className="newsletter-subscribers__identity">
            <span
                className="newsletter-subscribers__avatar"
                aria-hidden="true"
            >
                {initial}
            </span>

            <div className="newsletter-subscribers__identity-content">
                <strong>{name}</strong>
                <span>{subscriber.email}</span>
            </div>
        </div>
    )
}

function SubscriberConsent({
    subscriber,
    currentConsentVersion,
}) {
    const consent = getNewsletterConsentState(
        subscriber,
        currentConsentVersion,
    )

    const marketing = getNewsletterMarketingState(
        subscriber,
    )

    return (
        <div className="newsletter-subscribers__consent">
            <SubscriberBadge
                label={consent.label}
                tone={consent.tone}
            />

            <span className="newsletter-subscribers__eligibility">
                <SubscriberIcon
                    name="shield"
                    size={14}
                />

                {marketing.label}
            </span>
        </div>
    )
}

/* =========================================================
   3. SERVER-SIDE FILTERS
========================================================= */

function SubscriberFilters({
    filters,
    disabled,
    onApply,
    onReset,
}) {
    const searchId = useId()
    const statusId = useId()

    const [search, setSearch] = useState(
        filters.search || '',
    )

    const [status, setStatus] = useState(
        filters.status || '',
    )

    const [error, setError] = useState('')

    useEffect(() => {
        setSearch(filters.search || '')
        setStatus(filters.status || '')
    }, [filters.search, filters.status])

    function handleSubmit(event) {
        event.preventDefault()

        if (disabled) {
            return
        }

        setError('')

        try {
            onApply({
                search: search.trim(),
                status,
            })
        } catch (failure) {
            setError(
                getNewsletterErrorMessage(failure),
            )
        }
    }

    function handleReset() {
        const defaults = createNewsletterFilters()

        setSearch(defaults.search)
        setStatus(defaults.status)
        setError('')

        onReset()
    }

    return (
        <form
            className="newsletter-subscribers__filters"
            onSubmit={handleSubmit}
        >
            <div className="newsletter-subscribers__field">
                <label htmlFor={searchId}>
                    Search subscribers
                </label>

                <div className="newsletter-subscribers__search">
                    <SubscriberIcon name="search" />

                    <input
                        id={searchId}
                        type="search"
                        value={search}
                        maxLength={100}
                        placeholder="Search name or email..."
                        autoComplete="off"
                        disabled={disabled}
                        onChange={(event) =>
                            setSearch(event.target.value)
                        }
                    />
                </div>
            </div>

            <div className="newsletter-subscribers__field">
                <label htmlFor={statusId}>
                    Subscription status
                </label>

                <select
                    id={statusId}
                    value={status}
                    disabled={disabled}
                    onChange={(event) =>
                        setStatus(event.target.value)
                    }
                >
                    {NEWSLETTER_STATUS_OPTIONS.map((option) => (
                        <option
                            key={option.value}
                            value={option.value}
                        >
                            {option.label}
                        </option>
                    ))}
                </select>
            </div>

            <div className="newsletter-subscribers__filter-actions">
                <button
                    type="submit"
                    className="newsletter-subscribers__button newsletter-subscribers__button--primary"
                    disabled={disabled}
                >
                    <SubscriberIcon
                        name="search"
                        size={16}
                    />

                    Apply filters
                </button>

                <button
                    type="button"
                    className="newsletter-subscribers__button"
                    disabled={disabled}
                    onClick={handleReset}
                >
                    Reset
                </button>
            </div>

            {error && (
                <p
                    className="newsletter-subscribers__filter-error"
                    role="alert"
                >
                    {error}
                </p>
            )}
        </form>
    )
}

/* =========================================================
   4. SUBSCRIBER TABLE
========================================================= */

function SubscriberTable({
    items,
    canManage,
    busy,
    currentConsentVersion,
    onViewSubscriber,
    onRequestUnsubscribe,
}) {
    const canView =
        typeof onViewSubscriber === 'function'

    return (
        <div
            className="newsletter-subscribers__table-scroll"
            role="region"
            aria-label="Newsletter subscriber directory"
            tabIndex={0}
        >
            <table className="newsletter-subscribers__table">
                <caption className="newsletter-subscribers__sr-only">
                    Newsletter subscriber records
                </caption>

                <thead>
                    <tr>
                        <th scope="col">Subscriber</th>
                        <th scope="col">Status</th>
                        <th scope="col">Consent and eligibility</th>
                        <th scope="col">Subscribed</th>
                        <th scope="col">Unsubscribed</th>
                        <th scope="col">Created</th>
                        <th scope="col">Actions</th>
                    </tr>
                </thead>

                <tbody>
                    {items.map((subscriber) => {
                        const eligibility =
                            getNewsletterUnsubscribeEligibility(
                                subscriber,
                            )

                        return (
                            <tr key={subscriber.id}>
                                <td>
                                    <SubscriberIdentity
                                        subscriber={subscriber}
                                    />
                                </td>

                                <td>
                                    <SubscriberBadge
                                        label={
                                            getNewsletterStatusLabel(
                                                subscriber.status,
                                            )
                                        }
                                        tone={
                                            getNewsletterStatusTone(
                                                subscriber.status,
                                            )
                                        }
                                    />
                                </td>

                                <td>
                                    <SubscriberConsent
                                        subscriber={subscriber}
                                        currentConsentVersion={
                                            currentConsentVersion
                                        }
                                    />
                                </td>

                                <td>
                                    <span className="newsletter-subscribers__date">
                                        {formatNewsletterDate(
                                            subscriber.subscribedAt,
                                        )}
                                    </span>
                                </td>

                                <td>
                                    <span className="newsletter-subscribers__date">
                                        {formatNewsletterDate(
                                            subscriber.unsubscribedAt,
                                        )}
                                    </span>
                                </td>

                                <td>
                                    <span className="newsletter-subscribers__date">
                                        {formatNewsletterDate(
                                            subscriber.createdAt,
                                        )}
                                    </span>
                                </td>

                                <td>
                                    <div className="newsletter-subscribers__row-actions">
                                        {canView && (
                                            <button
                                                type="button"
                                                className="newsletter-subscribers__button newsletter-subscribers__button--small"
                                                disabled={busy}
                                                aria-label={
                                                    `View subscriber ${subscriber.email}`
                                                }
                                                onClick={() =>
                                                    onViewSubscriber(
                                                        subscriber.id,
                                                    )
                                                }
                                            >
                                                <SubscriberIcon
                                                    name="eye"
                                                    size={15}
                                                />

                                                View
                                            </button>
                                        )}

                                        {canManage && (
                                            <button
                                                type="button"
                                                className="newsletter-subscribers__button newsletter-subscribers__button--small newsletter-subscribers__button--danger-outline"
                                                disabled={
                                                    busy ||
                                                    !eligibility.allowed
                                                }
                                                title={
                                                    eligibility.reason ||
                                                    'Unsubscribe this subscriber'
                                                }
                                                aria-label={
                                                    `Unsubscribe ${subscriber.email}`
                                                }
                                                onClick={() =>
                                                    onRequestUnsubscribe(
                                                        subscriber,
                                                    )
                                                }
                                            >
                                                <SubscriberIcon
                                                    name="unsubscribe"
                                                    size={15}
                                                />

                                                Unsubscribe
                                            </button>
                                        )}

                                        {!canView && !canManage && (
                                            <span className="newsletter-subscribers__muted">
                                                Read only
                                            </span>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        )
                    })}
                </tbody>
            </table>
        </div>
    )
}

/* =========================================================
   5. PAGINATION
========================================================= */

function SubscriberPagination({
    pagination,
    pageSize,
    disabled,
    onPageChange,
    onPageSizeChange,
}) {
    const sizeId = useId()

    const {
        page,
        total,
        totalPages,
        limit,
        hasPrevious,
        hasNext,
    } = pagination

    const first = total > 0
        ? Math.min((page - 1) * limit + 1, total)
        : 0

    const last = total > 0
        ? Math.min(page * limit, total)
        : 0

    const reachedPageLimit =
        hasNext && page >= MAXIMUM_PAGE

    return (
        <footer className="newsletter-subscribers__pagination">
            <div className="newsletter-subscribers__pagination-info">
                <span>
                    Showing {formatNewsletterCount(first)}
                    {' - '}
                    {formatNewsletterCount(last)}
                    {' of '}
                    {formatNewsletterCount(total)}
                </span>

                {reachedPageLimit && (
                    <small>
                        Refine the search to access more records.
                    </small>
                )}
            </div>

            <div className="newsletter-subscribers__pagination-controls">
                <div className="newsletter-subscribers__page-size">
                    <label htmlFor={sizeId}>
                        Rows per page
                    </label>

                    <select
                        id={sizeId}
                        value={pageSize}
                        disabled={disabled}
                        onChange={(event) =>
                            onPageSizeChange(
                                Number(event.target.value),
                            )
                        }
                    >
                        {NEWSLETTER_PAGE_SIZES.map((size) => (
                            <option
                                key={size}
                                value={size}
                            >
                                {size}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="newsletter-subscribers__page-navigation">
                    <button
                        type="button"
                        className="newsletter-subscribers__button newsletter-subscribers__button--icon"
                        aria-label="Previous page"
                        disabled={
                            disabled ||
                            !hasPrevious ||
                            page <= 1
                        }
                        onClick={() =>
                            onPageChange(page - 1)
                        }
                    >
                        <SubscriberIcon name="previous" />
                    </button>

                    <span>
                        Page {totalPages === 0 ? 0 : page}
                        {' of '}
                        {totalPages}
                    </span>

                    <button
                        type="button"
                        className="newsletter-subscribers__button newsletter-subscribers__button--icon"
                        aria-label="Next page"
                        disabled={
                            disabled ||
                            !hasNext ||
                            page >= MAXIMUM_PAGE
                        }
                        onClick={() =>
                            onPageChange(page + 1)
                        }
                    >
                        <SubscriberIcon name="next" />
                    </button>
                </div>
            </div>
        </footer>
    )
}

/* =========================================================
   6. UNSUBSCRIBE CONFIRMATION
========================================================= */

function UnsubscribeConfirmation({
    subscriber,
    busy,
    error,
    canManage,
    onCancel,
    onConfirm,
}) {
    const dialogRef = useRef(null)
    const cancelRef = useRef(null)
    const titleId = useId()
    const descriptionId = useId()

    useEffect(() => {
        const dialog = dialogRef.current
        const previousFocus = document.activeElement

        if (dialog && !dialog.open) {
            dialog.showModal()
        }

        cancelRef.current?.focus()

        return () => {
            if (dialog?.open) {
                dialog.close()
            }

            if (previousFocus?.isConnected) {
                previousFocus.focus()
            }
        }
    }, [])

    const eligibility =
        getNewsletterUnsubscribeEligibility(
            subscriber,
        )

    function handleCancel(event) {
        event.preventDefault()

        if (!busy) {
            onCancel()
        }
    }

    return (
        <dialog
            ref={dialogRef}
            className="newsletter-subscribers__dialog"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            onCancel={handleCancel}
            aria-busy={busy}
        >
            <div className="newsletter-subscribers__dialog-header">
                <span className="newsletter-subscribers__dialog-icon">
                    <SubscriberIcon
                        name="unsubscribe"
                        size={24}
                    />
                </span>

                <button
                    type="button"
                    className="newsletter-subscribers__button newsletter-subscribers__button--icon"
                    aria-label="Close confirmation"
                    disabled={busy}
                    onClick={onCancel}
                >
                    <SubscriberIcon name="close" />
                </button>
            </div>

            <div className="newsletter-subscribers__dialog-body">
                <h3 id={titleId}>
                    Unsubscribe subscriber?
                </h3>

                <p id={descriptionId}>
                    This action will change the subscription
                    status to unsubscribed and remove the
                    subscriber from current marketing eligibility.
                </p>

                <div className="newsletter-subscribers__dialog-record">
                    <SubscriberIdentity
                        subscriber={subscriber}
                    />

                    <SubscriberBadge
                        label={
                            getNewsletterStatusLabel(
                                subscriber.status,
                            )
                        }
                        tone={
                            getNewsletterStatusTone(
                                subscriber.status,
                            )
                        }
                    />
                </div>

                <p className="newsletter-subscribers__muted">
                    The subscription record will be retained.
                    This action does not delete subscriber data.
                </p>

                {!eligibility.allowed && (
                    <p
                        className="newsletter-subscribers__dialog-error"
                        role="alert"
                    >
                        {eligibility.reason}
                    </p>
                )}

                {error && (
                    <p
                        className="newsletter-subscribers__dialog-error"
                        role="alert"
                    >
                        {error}
                    </p>
                )}
            </div>

            <footer className="newsletter-subscribers__dialog-footer">
                <button
                    ref={cancelRef}
                    type="button"
                    className="newsletter-subscribers__button"
                    disabled={busy}
                    onClick={onCancel}
                >
                    Cancel
                </button>

                <button
                    type="button"
                    className="newsletter-subscribers__button newsletter-subscribers__button--danger"
                    disabled={
                        busy ||
                        canManage !== true ||
                        !eligibility.allowed
                    }
                    onClick={onConfirm}
                >
                    {busy
                        ? 'Unsubscribing...'
                        : 'Confirm unsubscribe'}
                </button>
            </footer>
        </dialog>
    )
}

/* =========================================================
   7. FEEDBACK STATES
========================================================= */

function SubscribersLoading() {
    return (
        <div
            className="newsletter-subscribers__loading"
            role="status"
        >
            <span className="newsletter-subscribers__sr-only">
                Loading newsletter subscribers.
            </span>

            {[0, 1, 2, 3, 4].map((index) => (
                <div
                    key={index}
                    className="newsletter-subscribers__skeleton-row"
                    aria-hidden="true"
                >
                    <span className="newsletter-subscribers__skeleton-avatar" />
                    <span className="newsletter-subscribers__skeleton-line" />
                    <span className="newsletter-subscribers__skeleton-line" />
                    <span className="newsletter-subscribers__skeleton-line" />
                </div>
            ))}
        </div>
    )
}

function SubscribersError({
    message,
    onRetry,
}) {
    return (
        <div
            className="newsletter-subscribers__feedback"
            role="alert"
        >
            <span className="newsletter-subscribers__feedback-icon">
                <SubscriberIcon
                    name="alert"
                    size={28}
                />
            </span>

            <h3>Unable to load subscribers</h3>

            <p>
                {message ||
                    'Newsletter subscriber records are unavailable.'}
            </p>

            <button
                type="button"
                className="newsletter-subscribers__button newsletter-subscribers__button--primary"
                onClick={onRetry}
            >
                <SubscriberIcon name="refresh" />
                Try again
            </button>
        </div>
    )
}

function SubscribersEmpty({
    filtered,
    onReset,
}) {
    return (
        <div
            className="newsletter-subscribers__feedback"
            role="status"
        >
            <span className="newsletter-subscribers__feedback-icon">
                <SubscriberIcon
                    name="mail"
                    size={28}
                />
            </span>

            <h3>
                {filtered
                    ? 'No matching subscribers'
                    : 'No newsletter subscribers yet'}
            </h3>

            <p>
                {filtered
                    ? 'Try changing your search or status filter.'
                    : 'Subscription records will appear here as they are created.'}
            </p>

            {filtered && (
                <button
                    type="button"
                    className="newsletter-subscribers__button"
                    onClick={onReset}
                >
                    Clear filters
                </button>
            )}
        </div>
    )
}

/* =========================================================
   8. MAIN SUBSCRIBER MANAGEMENT COMPONENT
========================================================= */

export default function NewsletterSubscribers({
    enabled = true,
    canManage = false,
    currentConsentVersion = null,
    onViewSubscriber,
    onChanged,
}) {
    const {
        filters,
        updateFilters,
        setPage,
        setPageSize,
        resetFilters,
    } = useNewsletterFilters()

    const {
        items,
        pagination,
        loading,
        ready,
        error,
        errorMessage,
        reload,
    } = useNewsletterSubscribers(
        filters,
        enabled,
    )

    const actions = useNewsletterSubscriberActions()

    const {
        busy,
        unsubscribe,
        clearError,
    } = actions

    const [selected, setSelected] = useState(null)
    const [notice, setNotice] = useState('')
    const [mutationError, setMutationError] = useState('')

    const mounted = useRef(false)
    const mutationRunning = useRef(false)

    const manageAllowed = canManage === true

    useEffect(() => {
        mounted.current = true

        return () => {
            mounted.current = false
        }
    }, [])

    useEffect(() => {
        if (
            enabled &&
            ready &&
            !loading &&
            !error &&
            filters.page > 1 &&
            pagination.page === filters.page &&
            pagination.totalPages < filters.page
        ) {
            setPage(
                Math.max(
                    1,
                    pagination.totalPages,
                ),
            )
        }
    }, [
        enabled,
        ready,
        loading,
        error,
        filters.page,
        pagination.page,
        pagination.totalPages,
        setPage,
    ])

    function handleApply(changes) {
        if (busy || selected) {
            return
        }

        setNotice('')
        updateFilters(changes)
    }

    function handleReset() {
        if (busy || selected) {
            return
        }

        setNotice('')
        resetFilters()
    }

    function requestUnsubscribe(subscriber) {
        if (
            !enabled ||
            !manageAllowed ||
            busy ||
            !ready ||
            mutationRunning.current
        ) {
            return
        }

        const current = items.find(
            (item) => item.id === subscriber.id,
        )

        if (
            !current ||
            !getNewsletterUnsubscribeEligibility(
                current,
            ).allowed
        ) {
            return
        }

        clearError()
        setMutationError('')
        setNotice('')
        setSelected(current)
    }

    function cancelUnsubscribe() {
        if (busy || mutationRunning.current) {
            return
        }

        clearError()
        setMutationError('')
        setSelected(null)
    }

    async function confirmUnsubscribe() {
        if (
            !enabled ||
            !manageAllowed ||
            !selected ||
            !ready ||
            busy ||
            mutationRunning.current
        ) {
            return
        }

        const current = items.find(
            (item) => item.id === selected.id,
        )

        if (
            !current ||
            !getNewsletterUnsubscribeEligibility(
                current,
            ).allowed
        ) {
            setMutationError(
                'This subscription is no longer eligible for this action.',
            )

            return
        }

        mutationRunning.current = true
        setMutationError('')

        let result

        try {
            result = await unsubscribe(
                current,
                true,
            )
        } catch (failure) {
            if (mounted.current) {
                setMutationError(
                    getNewsletterErrorMessage(failure),
                )
            }

            return
        } finally {
            mutationRunning.current = false
        }

        if (mounted.current) {
            setSelected(null)
            setMutationError('')

            setNotice(
                result.changed
                    ? 'Subscriber successfully unsubscribed.'
                    : 'The subscriber was already unsubscribed.',
            )

            reload()
        }

        if (typeof onChanged === 'function') {
            onChanged(result)
        }
    }

    if (!enabled) {
        return null
    }

    const filtered = Boolean(
        filters.search || filters.status,
    )

    const controlsDisabled =
        busy || Boolean(selected)

    return (
        <section
            className="newsletter-subscribers"
            aria-label="Newsletter subscribers"
            aria-busy={loading || busy}
        >
            <header className="newsletter-subscribers__header">
                <div>
                    <span className="newsletter-subscribers__eyebrow">
                        Subscriber administration
                    </span>

                    <h2>Newsletter subscribers</h2>

                    <p>
                        Review subscription records,
                        consent and marketing eligibility.
                    </p>
                </div>

                <button
                    type="button"
                    className="newsletter-subscribers__button"
                    disabled={loading || controlsDisabled}
                    onClick={reload}
                >
                    <SubscriberIcon name="refresh" />

                    {loading
                        ? 'Refreshing...'
                        : 'Refresh'}
                </button>
            </header>

            {!manageAllowed && (
                <div
                    className="newsletter-subscribers__notice"
                    role="status"
                >
                    <SubscriberIcon name="shield" />

                    <p>
                        You have read-only access.
                        Subscription changes are unavailable.
                    </p>
                </div>
            )}

            {notice && (
                <div
                    className="newsletter-subscribers__success"
                    role="status"
                >
                    <span>{notice}</span>

                    <button
                        type="button"
                        className="newsletter-subscribers__button newsletter-subscribers__button--icon"
                        aria-label="Dismiss notification"
                        onClick={() => setNotice('')}
                    >
                        <SubscriberIcon name="close" />
                    </button>
                </div>
            )}

            <SubscriberFilters
                filters={filters}
                disabled={controlsDisabled}
                onApply={handleApply}
                onReset={handleReset}
            />

            <div className="newsletter-subscribers__panel">
                <div className="newsletter-subscribers__panel-heading">
                    <div>
                        <h3>Subscriber directory</h3>

                        <p>
                            {ready
                                ? `${formatNewsletterCount(pagination.total)} matching records`
                                : 'Newsletter subscription records'}
                        </p>
                    </div>

                    {filtered && (
                        <span className="newsletter-subscribers__filter-label">
                            Filters active
                        </span>
                    )}
                </div>

                {loading ? (
                    <SubscribersLoading />
                ) : error || !ready ? (
                    <SubscribersError
                        message={errorMessage}
                        onRetry={reload}
                    />
                ) : items.length === 0 ? (
                    <SubscribersEmpty
                        filtered={filtered}
                        onReset={handleReset}
                    />
                ) : (
                    <SubscriberTable
                        items={items}
                        canManage={manageAllowed}
                        busy={controlsDisabled}
                        currentConsentVersion={
                            currentConsentVersion
                        }
                        onViewSubscriber={onViewSubscriber}
                        onRequestUnsubscribe={
                            requestUnsubscribe
                        }
                    />
                )}

                {ready && (
                    <SubscriberPagination
                        pagination={pagination}
                        pageSize={filters.pageSize}
                        disabled={controlsDisabled || loading}
                        onPageChange={setPage}
                        onPageSizeChange={setPageSize}
                    />
                )}
            </div>

            <footer className="newsletter-subscribers__footer">
                <SubscriberIcon
                    name="shield"
                    size={16}
                />

                <p>
                    Marketing eligibility is determined by the
                    backend. Subscription status and recorded
                    consent must not be treated as interchangeable.
                    Dates are displayed in Nairobi time.
                </p>
            </footer>

            {selected && (
                <UnsubscribeConfirmation
                    key={selected.id}
                    subscriber={selected}
                    busy={busy}
                    error={
                        mutationError ||
                        actions.errorMessage
                    }
                    canManage={manageAllowed}
                    onCancel={cancelUnsubscribe}
                    onConfirm={confirmUnsubscribe}
                />
            )}
        </section>
    )
}
