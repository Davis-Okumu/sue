import { useId } from 'react'

import {
    useNewsletterDelivery,
} from './useNewsletter.js'

import {
    formatNewsletterDate,
    formatNewsletterCount,
    getNewsletterDeliveryState,
    getNewsletterStatusLabel,
    getNewsletterStatusTone,
} from './newsletter.utils.js'

import './NewsletterDeliveryStatus.css'

/* =========================================================
   SUE ADMIN - NEWSLETTER EMAIL DELIVERY STATUS
========================================================= */

const TONE_CLASSES = Object.freeze({
    neutral: 'newsletter-delivery__badge--neutral',
    success: 'newsletter-delivery__badge--success',
    warning: 'newsletter-delivery__badge--warning',
    danger: 'newsletter-delivery__badge--danger',
    info: 'newsletter-delivery__badge--info',
})

/* =========================================================
   1. PRESENTATION ICONS
========================================================= */

function DeliveryIcon({
    name,
    size = 20,
}) {
    let content

    switch (name) {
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

        case 'refresh':
            content = (
                <>
                    <path d="M20 7v5h-5M4 17v-5h5" />

                    <path d="M6 8a7 7 0 0 1 12-2l2 6M4 12l2 6a7 7 0 0 0 12-2" />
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

        case 'check':
            content = (
                <>
                    <circle cx="12" cy="12" r="9" />

                    <path d="m8 12 3 3 5-6" />
                </>
            )
            break

        case 'shield':
            content = (
                <>
                    <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" />

                    <path d="M12 8v5M12 16h.01" />
                </>
            )
            break

        case 'activity':
            content = (
                <path d="M3 12h4l3-7 4 14 3-7h4" />
            )
            break

        case 'archive':
            content = (
                <>
                    <rect
                        x="3"
                        y="4"
                        width="18"
                        height="5"
                        rx="1"
                    />

                    <path d="M5 9v11h14V9M9 13h6" />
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

function DeliveryBadge({
    label,
    tone = 'neutral',
}) {
    const toneClass = Object.hasOwn(
        TONE_CLASSES,
        tone,
    )
        ? TONE_CLASSES[tone]
        : TONE_CLASSES.neutral

    return (
        <span
            className={
                'newsletter-delivery__badge ' +
                toneClass
            }
        >
            <span
                className="newsletter-delivery__badge-dot"
                aria-hidden="true"
            />

            {label}
        </span>
    )
}

function DeliveryField({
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
        <div className="newsletter-delivery__field">
            <dt>{label}</dt>

            <dd>
                {children ?? displayValue}
            </dd>
        </div>
    )
}

function DeliveryMetric({
    icon,
    label,
    value,
    description,
}) {
    return (
        <div className="newsletter-delivery__metric">
            <span className="newsletter-delivery__metric-icon">
                <DeliveryIcon name={icon} />
            </span>

            <span className="newsletter-delivery__metric-label">
                {label}
            </span>

            <strong className="newsletter-delivery__metric-value">
                {value}
            </strong>

            <span className="newsletter-delivery__metric-description">
                {description}
            </span>
        </div>
    )
}

/* =========================================================
   3. DELIVERY STATUS DESCRIPTION
========================================================= */

function getDeliveryDescription(delivery) {
    if (
        delivery.deliveryRecordAvailable !== true ||
        !delivery.welcomeDelivery
    ) {
        return (
            'No current welcome email delivery record ' +
            'is available for this subscriber.'
        )
    }

    const status = String(
        delivery.welcomeDelivery.status,
    ).toLowerCase()

    switch (status) {
        case 'pending':
            return (
                'The welcome email has not yet been ' +
                'recorded as accepted by the email provider.'
            )

        case 'failed':
            return (
                'The backend reports a failed welcome ' +
                'email delivery attempt.'
            )

        case 'accepted':
        case 'sent':
        case 'delivered':
            return (
                'The backend reports a provider acceptance ' +
                'or sending status. Recipient inbox delivery ' +
                'has not been independently verified.'
            )

        case 'queued':
        case 'processing':
        case 'sending':
        case 'retrying':
            return (
                'The backend reports an outstanding ' +
                'welcome email delivery operation.'
            )

        default:
            return (
                'The recorded delivery status is displayed ' +
                'as returned by the backend.'
            )
    }
}

/* =========================================================
   4. LOADING AND ERROR FEEDBACK
========================================================= */

function DeliveryLoading() {
    return (
        <div
            className="newsletter-delivery__loading"
            role="status"
        >
            <span className="newsletter-delivery__sr-only">
                Loading welcome email delivery information.
            </span>

            <div
                className="newsletter-delivery__skeleton"
                aria-hidden="true"
            />

            <div
                className="newsletter-delivery__skeleton"
                aria-hidden="true"
            />

            <div
                className="newsletter-delivery__skeleton"
                aria-hidden="true"
            />
        </div>
    )
}

function DeliveryError({
    message,
    onRetry,
}) {
    return (
        <div
            className="newsletter-delivery__feedback"
            role="alert"
        >
            <span className="newsletter-delivery__feedback-icon">
                <DeliveryIcon
                    name="alert"
                    size={27}
                />
            </span>

            <h4>Unable to load delivery information</h4>

            <p>
                {message ||
                    'The delivery record could not be retrieved.'}
            </p>

            <button
                type="button"
                className="newsletter-delivery__button newsletter-delivery__button--primary"
                onClick={onRetry}
            >
                <DeliveryIcon
                    name="refresh"
                    size={17}
                />

                Retry request
            </button>
        </div>
    )
}

/* =========================================================
   5. DELIVERY RECORD UNAVAILABLE
========================================================= */

function DeliveryUnavailable({
    subscriptionStatus,
}) {
    let description

    if (subscriptionStatus === 'pending') {
        description =
            'This subscription is pending confirmation. ' +
            'No current welcome email delivery record ' +
            'is available.'
    } else if (subscriptionStatus === 'unsubscribed') {
        description =
            'This subscription is unsubscribed. ' +
            'A previous delivery record may no longer ' +
            'be available.'
    } else {
        description =
            'The backend did not return a current ' +
            'welcome email delivery record.'
    }

    return (
        <div className="newsletter-delivery__empty">
            <span className="newsletter-delivery__empty-icon">
                <DeliveryIcon
                    name="archive"
                    size={28}
                />
            </span>

            <div>
                <h4>No delivery record available</h4>

                <p>{description}</p>

                <p>
                    An unavailable record does not establish
                    that an email was never sent or that
                    delivery failed.
                </p>
            </div>
        </div>
    )
}

/* =========================================================
   6. DELIVERY SUMMARY
========================================================= */

function DeliverySummary({
    delivery,
}) {
    const deliveryState =
        getNewsletterDeliveryState(delivery)

    return (
        <div className="newsletter-delivery__summary">
            <div className="newsletter-delivery__summary-main">
                <span className="newsletter-delivery__summary-icon">
                    <DeliveryIcon
                        name="mail"
                        size={25}
                    />
                </span>

                <div>
                    <span className="newsletter-delivery__eyebrow">
                        Welcome email
                    </span>

                    <h4>Current delivery status</h4>

                    <p>
                        {getDeliveryDescription(delivery)}
                    </p>
                </div>
            </div>

            <DeliveryBadge
                label={deliveryState.label}
                tone={deliveryState.tone}
            />
        </div>
    )
}

/* =========================================================
   7. SUBSCRIPTION AND RECORD METADATA
========================================================= */

function DeliveryMetadata({
    delivery,
}) {
    return (
        <dl className="newsletter-delivery__grid">
            <DeliveryField
                label="Subscriber ID"
                value={delivery.subscriberId}
            />

            <DeliveryField label="Subscription status">
                <DeliveryBadge
                    label={getNewsletterStatusLabel(
                        delivery.subscriptionStatus,
                    )}
                    tone={getNewsletterStatusTone(
                        delivery.subscriptionStatus,
                    )}
                />
            </DeliveryField>

            <DeliveryField label="Delivery record">
                <DeliveryBadge
                    label={
                        delivery.deliveryRecordAvailable === true
                            ? 'Available'
                            : 'Unavailable'
                    }
                    tone={
                        delivery.deliveryRecordAvailable === true
                            ? 'info'
                            : 'neutral'
                    }
                />
            </DeliveryField>

            <DeliveryField label="Inbox delivery verification">
                <DeliveryBadge
                    label="Not verified"
                    tone="neutral"
                />
            </DeliveryField>
        </dl>
    )
}

/* =========================================================
   8. DELIVERY ATTEMPTS AND TIMESTAMPS
========================================================= */

function DeliveryAttemptMetrics({
    record,
}) {
    return (
        <div className="newsletter-delivery__metrics">
            <DeliveryMetric
                icon="activity"
                label="Delivery attempts"
                value={formatNewsletterCount(
                    record.attemptCount,
                )}
                description="Attempts recorded by the backend"
            />

            <DeliveryMetric
                icon="clock"
                label="Last delivery attempt"
                value={formatNewsletterDate(
                    record.lastAttemptAt,
                )}
                description="Most recent recorded attempt"
            />

            <DeliveryMetric
                icon="check"
                label="Provider acceptance"
                value={formatNewsletterDate(
                    record.acceptedAt,
                )}
                description="Recorded acceptance timestamp"
            />
        </div>
    )
}

function DeliveryTimeline({
    record,
}) {
    const events = [
        {
            id: 'attempt',
            title: 'Last delivery attempt',
            timestamp: record.lastAttemptAt,
            description:
                'Most recent delivery attempt recorded by the server.',
        },
        {
            id: 'accepted',
            title: 'Provider acceptance',
            timestamp: record.acceptedAt,
            description:
                'Acceptance by the email provider, not inbox confirmation.',
        },
    ]

    return (
        <div className="newsletter-delivery__timeline-section">
            <h4>Recorded delivery timestamps</h4>

            <ol className="newsletter-delivery__timeline">
                {events.map((event) => (
                    <li
                        key={event.id}
                        className="newsletter-delivery__timeline-item"
                    >
                        <span
                            className={
                                event.timestamp
                                    ? 'newsletter-delivery__timeline-dot newsletter-delivery__timeline-dot--recorded'
                                    : 'newsletter-delivery__timeline-dot'
                            }
                            aria-hidden="true"
                        />

                        <div className="newsletter-delivery__timeline-content">
                            <strong>{event.title}</strong>

                            <span>
                                {formatNewsletterDate(
                                    event.timestamp,
                                )}
                            </span>

                            <p>{event.description}</p>
                        </div>
                    </li>
                ))}
            </ol>

            <p className="newsletter-delivery__muted">
                Timestamps are displayed in East Africa Time.
                These fields are not a complete delivery
                attempt history.
            </p>
        </div>
    )
}

/* =========================================================
   9. DELIVERY VERIFICATION LIMITATIONS
========================================================= */

function DeliveryVerificationNotice({
    delivery,
}) {
    return (
        <aside className="newsletter-delivery__notice">
            <span className="newsletter-delivery__notice-icon">
                <DeliveryIcon
                    name="shield"
                    size={22}
                />
            </span>

            <div>
                <h4>Delivery verification limitations</h4>

                <p>
                    Provider acceptance does not prove that
                    an email reached the recipient's inbox,
                    was opened or was read.
                </p>

                {delivery.inboxDeliveryVerified === false && (
                    <p>
                        The backend explicitly reports that
                        inbox delivery has not been verified.
                    </p>
                )}

                <p>
                    This interface is read only. Refreshing
                    the record does not send or resend an
                    email.
                </p>
            </div>
        </aside>
    )
}

/* =========================================================
   10. DELIVERY RECORD CONTENT
========================================================= */

function DeliveryContent({
    delivery,
}) {
    const record =
        delivery.deliveryRecordAvailable === true
            ? delivery.welcomeDelivery
            : null

    return (
        <>
            <DeliverySummary
                delivery={delivery}
            />

            <DeliveryMetadata
                delivery={delivery}
            />

            {record ? (
                <>
                    <DeliveryAttemptMetrics
                        record={record}
                    />

                    <DeliveryTimeline
                        record={record}
                    />
                </>
            ) : (
                <DeliveryUnavailable
                    subscriptionStatus={
                        delivery.subscriptionStatus
                    }
                />
            )}

            <DeliveryVerificationNotice
                delivery={delivery}
            />
        </>
    )
}

/* =========================================================
   11. DELIVERY STATUS WORKSPACE
========================================================= */

function DeliveryStatusWorkspace({
    subscriberId,
}) {
    const titleId = useId()
    const descriptionId = useId()

    const {
        delivery,
        loading,
        ready,
        error,
        errorMessage,
        reload,
    } = useNewsletterDelivery(
        subscriberId,
        true,
    )

    const currentDelivery =
        ready &&
        !loading &&
        !error &&
        delivery &&
        delivery.subscriberId === String(subscriberId)
            ? delivery
            : null

    return (
        <section
            className="newsletter-delivery"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            aria-busy={loading}
        >
            <header className="newsletter-delivery__header">
                <div className="newsletter-delivery__heading">
                    <span className="newsletter-delivery__heading-icon">
                        <DeliveryIcon
                            name="mail"
                            size={23}
                        />
                    </span>

                    <div>
                        <span className="newsletter-delivery__eyebrow">
                            Email monitoring
                        </span>

                        <h3 id={titleId}>
                            Email delivery status
                        </h3>

                        <p id={descriptionId}>
                            Monitor the recorded welcome
                            email delivery information.
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    className="newsletter-delivery__button"
                    disabled={loading}
                    onClick={reload}
                    aria-label="Refresh email delivery status"
                >
                    <span
                        className={
                            loading
                                ? 'newsletter-delivery__refreshing'
                                : 'newsletter-delivery__refresh-icon'
                        }
                    >
                        <DeliveryIcon
                            name="refresh"
                            size={17}
                        />
                    </span>

                    {loading
                        ? 'Refreshing...'
                        : 'Refresh'}
                </button>
            </header>

            <div className="newsletter-delivery__body">
                {loading && (
                    <DeliveryLoading />
                )}

                {!loading && error && (
                    <DeliveryError
                        message={errorMessage}
                        onRetry={reload}
                    />
                )}

                {!loading &&
                    !error &&
                    !currentDelivery && (
                        <DeliveryError
                            message="The requested delivery information is unavailable."
                            onRetry={reload}
                        />
                    )}

                {currentDelivery && (
                    <DeliveryContent
                        delivery={currentDelivery}
                    />
                )}
            </div>
        </section>
    )
}

/* =========================================================
   12. PUBLIC COMPONENT
========================================================= */

export default function NewsletterDeliveryStatus({
    subscriberId = null,
    enabled = true,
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
        <DeliveryStatusWorkspace
            key={String(subscriberId)}
            subscriberId={subscriberId}
        />
    )
}