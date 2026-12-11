import {
    useEffect,
    useId,
    useRef,
    useState,
} from 'react'

import {
    useNewsletterSubscriber,
    useNewsletterSubscriberActions,
} from './useNewsletter.js'

import {
    formatNewsletterDate,
    getNewsletterSubscriberName,
    getNewsletterStatusLabel,
    getNewsletterStatusTone,
    getNewsletterConsentState,
    getNewsletterMarketingState,
    getNewsletterUnsubscribeEligibility,
    getNewsletterErrorMessage,
} from './newsletter.utils.js'

import './NewsletterSubscriberDetails.css'

/* =========================================================
   SUE ADMIN - NEWSLETTER SUBSCRIBER DETAILS
========================================================= */

const TONE_CLASSES = Object.freeze({
    neutral: 'newsletter-details__badge--neutral',
    success: 'newsletter-details__badge--success',
    warning: 'newsletter-details__badge--warning',
    danger: 'newsletter-details__badge--danger',
    info: 'newsletter-details__badge--info',
})

/* =========================================================
   1. ICONS
========================================================= */

function DetailsIcon({
    name,
    size = 20,
}) {
    let content

    switch (name) {
        case 'close':
            content = <path d="m6 6 12 12M18 6 6 18" />
            break

        case 'mail':
            content = (
                <>
                    <rect
                        x="3"
                        y="5"
                        width="18"
                        height="14"
                        rx="2"
                    />
                    <path d="m3 7 9 6 9-6" />
                </>
            )
            break

        case 'user':
            content = (
                <>
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
                </>
            )
            break

        case 'shield':
            content = (
                <>
                    <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" />
                    <path d="m8 12 3 3 5-6" />
                </>
            )
            break

        case 'clock':
            content = (
                <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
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

        case 'unsubscribe':
            content = (
                <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M8 12h8" />
                </>
            )
            break

        case 'check':
            content = <path d="m5 12 4 4L19 6" />
            break

        case 'document':
            content = (
                <>
                    <path d="M6 3h8l4 4v14H6z" />
                    <path d="M14 3v5h4M9 12h6M9 16h6" />
                </>
            )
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
   2. SHARED PRESENTATION
========================================================= */

function DetailsBadge({
    label,
    tone = 'neutral',
}) {
    const toneClass = Object.hasOwn(TONE_CLASSES, tone)
        ? TONE_CLASSES[tone]
        : TONE_CLASSES.neutral

    return (
        <span className={'newsletter-details__badge ' + toneClass}>
            <span
                className="newsletter-details__badge-dot"
                aria-hidden="true"
            />
            {label}
        </span>
    )
}

function DetailsField({
    label,
    value,
    children,
}) {
    const displayValue =
        value === null ||
        value === undefined ||
        value === ''
            ? 'Not recorded'
            : value

    return (
        <div className="newsletter-details__field">
            <dt>{label}</dt>
            <dd>{children ?? displayValue}</dd>
        </div>
    )
}

function DetailsSection({
    title,
    description,
    icon,
    children,
}) {
    return (
        <section className="newsletter-details__section">
            <header className="newsletter-details__section-header">
                <span className="newsletter-details__section-icon">
                    <DetailsIcon name={icon} />
                </span>

                <div>
                    <h3>{title}</h3>

                    {description && (
                        <p>{description}</p>
                    )}
                </div>
            </header>

            {children}
        </section>
    )
}

/* =========================================================
   3. SUBSCRIBER IDENTITY
========================================================= */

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
        <section
            className="newsletter-details__identity"
            aria-label="Subscriber identity"
        >
            <span
                className="newsletter-details__avatar"
                aria-hidden="true"
            >
                {initial}
            </span>

            <div className="newsletter-details__identity-content">
                <h3>{name}</h3>

                <p>
                    <DetailsIcon
                        name="mail"
                        size={16}
                    />

                    {subscriber.email}
                </p>

                <DetailsBadge
                    label={getNewsletterStatusLabel(
                        subscriber.status,
                    )}
                    tone={getNewsletterStatusTone(
                        subscriber.status,
                    )}
                />
            </div>
        </section>
    )
}

/* =========================================================
   4. SUBSCRIPTION RECORD
========================================================= */

function SubscriptionRecord({
    subscriber,
}) {
    return (
        <DetailsSection
            title="Subscription information"
            description="Current subscription status and identity."
            icon="user"
        >
            <dl className="newsletter-details__grid">
                <DetailsField
                    label="Subscriber ID"
                    value={subscriber.id}
                />

                <DetailsField
                    label="Full name"
                    value={subscriber.name}
                />

                <DetailsField
                    label="Email address"
                    value={subscriber.email}
                />

                <DetailsField label="Subscription status">
                    <DetailsBadge
                        label={getNewsletterStatusLabel(
                            subscriber.status,
                        )}
                        tone={getNewsletterStatusTone(
                            subscriber.status,
                        )}
                    />
                </DetailsField>
            </dl>
        </DetailsSection>
    )
}

/* =========================================================
   5. SUBSCRIPTION TIMESTAMPS
========================================================= */

function SubscriptionHistory({
    subscriber,
}) {
    const events = [
        {
            id: 'created',
            label: 'Record created',
            date: subscriber.createdAt,
        },
        {
            id: 'consent',
            label: 'Consent accepted',
            date: subscriber.consentAcceptedAt,
        },
        {
            id: 'subscribed',
            label: 'Subscription confirmed',
            date: subscriber.subscribedAt,
        },
        {
            id: 'unsubscribed',
            label: 'Unsubscription recorded',
            date: subscriber.unsubscribedAt,
        },
        {
            id: 'updated',
            label: 'Record last updated',
            date: subscriber.updatedAt,
        },
    ]

    return (
        <DetailsSection
            title="Subscription timestamps"
            description="Recorded dates displayed in East Africa Time."
            icon="clock"
        >
            <ol className="newsletter-details__timeline">
                {events.map((event) => (
                    <li
                        key={event.id}
                        className="newsletter-details__timeline-item"
                    >
                        <span
                            className={
                                event.date
                                    ? 'newsletter-details__timeline-dot newsletter-details__timeline-dot--recorded'
                                    : 'newsletter-details__timeline-dot'
                            }
                            aria-hidden="true"
                        />

                        <div className="newsletter-details__timeline-content">
                            <strong>{event.label}</strong>

                            <span>
                                {formatNewsletterDate(event.date)}
                            </span>
                        </div>
                    </li>
                ))}
            </ol>

            <p className="newsletter-details__muted">
                These timestamps describe the current record.
                They are not a complete historical audit log.
            </p>
        </DetailsSection>
    )
}

/* =========================================================
   6. CONSENT AND PRIVACY RECORDS
========================================================= */

function ConsentRecord({
    subscriber,
    currentConsentVersion,
}) {
    const consent = getNewsletterConsentState(
        subscriber,
        currentConsentVersion,
    )

    let comparison = 'Current consent version unavailable'

    if (consent.versionMatches === true) {
        comparison = 'Matches current consent version'
    }
    else if (consent.versionMatches === false) {
        comparison = 'Different from current consent version'
    }
    else if (currentConsentVersion) {
        comparison = 'Version comparison unavailable'
    }

    return (
        <DetailsSection
            title="Consent and privacy records"
            description="Recorded consent information and policy versions."
            icon="shield"
        >
            <div className="newsletter-details__consent-summary">
                <DetailsBadge
                    label={consent.label}
                    tone={consent.tone}
                />

                <p>
                    {consent.recorded
                        ? 'The backend reports that consent has been recorded.'
                        : 'The backend does not report a recorded consent acknowledgement.'}
                </p>
            </div>

            <dl className="newsletter-details__grid">
                <DetailsField
                    label="Consent recorded"
                    value={
                        subscriber.consentRecorded === true
                            ? 'Yes'
                            : subscriber.consentRecorded === false
                                ? 'No'
                                : 'Unavailable'
                    }
                />

                <DetailsField
                    label="Consent accepted at"
                    value={formatNewsletterDate(
                        subscriber.consentAcceptedAt,
                    )}
                />

                <DetailsField
                    label="Privacy policy version"
                    value={subscriber.privacyPolicyVersion}
                />

                <DetailsField
                    label="Recorded consent version"
                    value={subscriber.consentVersion}
                />

                <DetailsField
                    label="Current consent version"
                    value={
                        currentConsentVersion ||
                        'Unavailable'
                    }
                />

                <DetailsField
                    label="Consent version comparison"
                    value={comparison}
                />
            </dl>

            <div className="newsletter-details__notice">
                <DetailsIcon
                    name="document"
                    size={19}
                />

                <p>
                    Consent records are read only.
                    Administrators cannot create or modify
                    consent acknowledgements on behalf of
                    subscribers from this interface.
                </p>
            </div>
        </DetailsSection>
    )
}

/* =========================================================
   7. MARKETING ELIGIBILITY
========================================================= */

function MarketingEligibility({
    subscriber,
}) {
    const marketing =
        getNewsletterMarketingState(subscriber)

    return (
        <DetailsSection
            title="Marketing eligibility"
            description="Eligibility determined by the backend."
            icon="mail"
        >
            <div className="newsletter-details__marketing">
                <DetailsBadge
                    label={marketing.label}
                    tone={marketing.tone}
                />

                <p>
                    {marketing.eligible === true
                        ? 'The subscriber currently satisfies the backend marketing eligibility requirements.'
                        : marketing.eligible === false
                            ? 'The subscriber is not currently eligible for marketing communications.'
                            : 'Marketing eligibility could not be determined.'}
                </p>
            </div>

            <p className="newsletter-details__muted">
                Subscription status alone does not establish
                marketing eligibility. Export eligibility is
                evaluated separately by the server when an
                export is requested.
            </p>
        </DetailsSection>
    )
}

/* =========================================================
   8. ADMINISTRATIVE ACTIONS
========================================================= */

function AdministrativeActions({
    subscriber,
    canManage,
    busy,
    confirming,
    mutationError,
    onRequest,
    onCancel,
    onConfirm,
}) {
    const eligibility =
        getNewsletterUnsubscribeEligibility(subscriber)

    return (
        <DetailsSection
            title="Administrative actions"
            description="Manage the existing subscription."
            icon="unsubscribe"
        >
            {canManage !== true ? (
                <div className="newsletter-details__notice">
                    <DetailsIcon name="shield" />

                    <p>
                        You have read-only access.
                        Subscription changes are unavailable.
                    </p>
                </div>
            ) : (
                <div className="newsletter-details__action">
                    <div>
                        <h4>Unsubscribe subscriber</h4>

                        <p>
                            Change the subscription status to
                            unsubscribed without deleting the
                            subscriber record.
                        </p>
                    </div>

                    {!confirming && (
                        <button
                            type="button"
                            className="newsletter-details__button newsletter-details__button--danger-outline"
                            disabled={
                                busy ||
                                !eligibility.allowed
                            }
                            onClick={onRequest}
                        >
                            <DetailsIcon
                                name="unsubscribe"
                                size={17}
                            />

                            Unsubscribe
                        </button>
                    )}

                    {!eligibility.allowed && (
                        <p className="newsletter-details__muted">
                            {eligibility.reason}
                        </p>
                    )}
                </div>
            )}

            {confirming && canManage === true && (
                <div
                    className="newsletter-details__confirmation"
                    role="group"
                    aria-label="Confirm subscriber unsubscription"
                >
                    <h4>Confirm unsubscription</h4>

                    <p>
                        Unsubscribe {subscriber.email}?
                        This removes the subscriber from
                        current marketing eligibility.
                        The existing record will be retained.
                    </p>

                    <div className="newsletter-details__confirmation-actions">
                        <button
                            type="button"
                            className="newsletter-details__button"
                            disabled={busy}
                            onClick={onCancel}
                        >
                            Cancel
                        </button>

                        <button
                            type="button"
                            className="newsletter-details__button newsletter-details__button--danger"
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
                    </div>
                </div>
            )}

            {mutationError && (
                <div
                    className="newsletter-details__error"
                    role="alert"
                >
                    <DetailsIcon name="alert" />

                    <p>{mutationError}</p>
                </div>
            )}
        </DetailsSection>
    )
}

/* =========================================================
   9. LOADING AND ERROR FEEDBACK
========================================================= */

function DetailsLoading() {
    return (
        <div
            className="newsletter-details__loading"
            role="status"
        >
            <span className="newsletter-details__sr-only">
                Loading subscriber details.
            </span>

            {[0, 1, 2, 3].map((index) => (
                <div
                    key={index}
                    className="newsletter-details__skeleton"
                    aria-hidden="true"
                >
                    <span />
                    <span />
                    <span />
                </div>
            ))}
        </div>
    )
}

function DetailsError({
    message,
    onRetry,
}) {
    return (
        <div
            className="newsletter-details__feedback"
            role="alert"
        >
            <span className="newsletter-details__feedback-icon">
                <DetailsIcon
                    name="alert"
                    size={28}
                />
            </span>

            <h3>Unable to load subscriber</h3>

            <p>
                {message ||
                    'The requested subscriber record is unavailable.'}
            </p>

            <button
                type="button"
                className="newsletter-details__button newsletter-details__button--primary"
                onClick={onRetry}
            >
                <DetailsIcon
                    name="refresh"
                    size={17}
                />

                Try again
            </button>
        </div>
    )
}

/* =========================================================
   10. SUBSCRIBER DETAILS DRAWER
========================================================= */

function SubscriberDetailsDrawer({
    subscriberId,
    canManage,
    currentConsentVersion,
    onClose,
    onChanged,
}) {
    const dialogRef = useRef(null)
    const closeRef = useRef(null)

    const titleId = useId()
    const descriptionId = useId()

    const mounted = useRef(false)
    const mutationRunning = useRef(false)

    const {
        subscriber,
        loading,
        ready,
        error,
        errorMessage,
        reload,
    } = useNewsletterSubscriber(
        subscriberId,
        true,
    )

    const {
        busy,
        unsubscribe,
        clearError,
    } = useNewsletterSubscriberActions()

    const [confirming, setConfirming] = useState(false)
    const [mutationError, setMutationError] = useState('')
    const [notice, setNotice] = useState('')

    const manageAllowed = canManage === true

    const currentSubscriber =
        ready &&
        !loading &&
        !error &&
        subscriber &&
        subscriber.id === String(subscriberId)
            ? subscriber
            : null

    useEffect(() => {
        mounted.current = true

        const dialog = dialogRef.current
        const previousFocus = document.activeElement

        if (dialog && !dialog.open) {
            dialog.showModal()
        }

        closeRef.current?.focus()

        return () => {
            mounted.current = false

            if (dialog?.open) {
                dialog.close()
            }

            if (previousFocus?.isConnected) {
                previousFocus.focus()
            }
        }
    }, [])

    useEffect(() => {
        if (!manageAllowed) {
            setConfirming(false)
        }
    }, [manageAllowed])

    function handleClose() {
        if (busy || mutationRunning.current) {
            return
        }

        if (typeof onClose === 'function') {
            onClose()
        }
    }

    function handleDialogCancel(event) {
        event.preventDefault()

        if (busy || mutationRunning.current) {
            return
        }

        if (confirming) {
            cancelUnsubscribe()
            return
        }

        handleClose()
    }

    function handleRefresh() {
        if (busy || mutationRunning.current) {
            return
        }

        setConfirming(false)
        setMutationError('')
        clearError()
        reload()
    }

    function requestUnsubscribe() {
        if (
            !manageAllowed ||
            !currentSubscriber ||
            busy ||
            mutationRunning.current
        ) {
            return
        }

        const eligibility =
            getNewsletterUnsubscribeEligibility(
                currentSubscriber,
            )

        if (!eligibility.allowed) {
            return
        }

        clearError()
        setMutationError('')
        setNotice('')
        setConfirming(true)
    }

    function cancelUnsubscribe() {
        if (busy || mutationRunning.current) {
            return
        }

        clearError()
        setMutationError('')
        setConfirming(false)
    }

    async function confirmUnsubscribe() {
        if (
            !manageAllowed ||
            !confirming ||
            !currentSubscriber ||
            busy ||
            mutationRunning.current
        ) {
            return
        }

        const eligibility =
            getNewsletterUnsubscribeEligibility(
                currentSubscriber,
            )

        if (!eligibility.allowed) {
            setMutationError(eligibility.reason)
            return
        }

        mutationRunning.current = true
        setMutationError('')

        let result

        try {
            result = await unsubscribe(
                currentSubscriber,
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
            setConfirming(false)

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

    return (
        <dialog
            ref={dialogRef}
            className="newsletter-details"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            aria-busy={loading || busy}
            onCancel={handleDialogCancel}
        >
            <header className="newsletter-details__header">
                <div>
                    <span className="newsletter-details__eyebrow">
                        Newsletter administration
                    </span>

                    <h2 id={titleId}>
                        Subscriber details
                    </h2>

                    <p id={descriptionId}>
                        Subscription, consent and privacy information.
                    </p>
                </div>

                <button
                    ref={closeRef}
                    type="button"
                    className="newsletter-details__button newsletter-details__button--icon"
                    aria-label="Close subscriber details"
                    disabled={busy}
                    onClick={handleClose}
                >
                    <DetailsIcon
                        name="close"
                        size={23}
                    />
                </button>
            </header>

            <div className="newsletter-details__body">
                {notice && (
                    <div
                        className="newsletter-details__success"
                        role="status"
                    >
                        <DetailsIcon name="check" />

                        <p>{notice}</p>
                    </div>
                )}

                {loading && (
                    <DetailsLoading />
                )}

                {!loading && error && (
                    <DetailsError
                        message={errorMessage}
                        onRetry={handleRefresh}
                    />
                )}

                {!loading && !error && !currentSubscriber && (
                    <DetailsError
                        message="The requested subscriber record is not available."
                        onRetry={handleRefresh}
                    />
                )}

                {currentSubscriber && (
                    <>
                        <SubscriberIdentity
                            subscriber={currentSubscriber}
                        />

                        <SubscriptionRecord
                            subscriber={currentSubscriber}
                        />

                        <SubscriptionHistory
                            subscriber={currentSubscriber}
                        />

                        <ConsentRecord
                            subscriber={currentSubscriber}
                            currentConsentVersion={
                                currentConsentVersion
                            }
                        />

                        <MarketingEligibility
                            subscriber={currentSubscriber}
                        />

                        <AdministrativeActions
                            subscriber={currentSubscriber}
                            canManage={manageAllowed}
                            busy={busy}
                            confirming={confirming}
                            mutationError={mutationError}
                            onRequest={requestUnsubscribe}
                            onCancel={cancelUnsubscribe}
                            onConfirm={confirmUnsubscribe}
                        />
                    </>
                )}
            </div>

            <footer className="newsletter-details__footer">
                <button
                    type="button"
                    className="newsletter-details__button"
                    disabled={loading || busy}
                    onClick={handleRefresh}
                >
                    <DetailsIcon
                        name="refresh"
                        size={17}
                    />

                    {loading ? 'Refreshing...' : 'Refresh'}
                </button>

                <button
                    type="button"
                    className="newsletter-details__button newsletter-details__button--primary"
                    disabled={busy}
                    onClick={handleClose}
                >
                    Close
                </button>
            </footer>
        </dialog>
    )
}

/* =========================================================
   11. PUBLIC COMPONENT
========================================================= */

export default function NewsletterSubscriberDetails({
    subscriberId = null,
    enabled = true,
    canManage = false,
    currentConsentVersion = null,
    onClose,
    onChanged,
}) {
    if (
        !enabled ||
        subscriberId === null ||
        subscriberId === undefined ||
        subscriberId === ''
    ) {
        return null
    }

    return (
        <SubscriberDetailsDrawer
            key={String(subscriberId)}
            subscriberId={subscriberId}
            canManage={canManage === true}
            currentConsentVersion={currentConsentVersion}
            onClose={onClose}
            onChanged={onChanged}
        />
    )
}
