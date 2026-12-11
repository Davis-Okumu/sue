import {
    CalendarDays,
    CheckCircle2,
    CircleAlert,
    Clock3,
    LoaderCircle,
    MapPin,
    Package,
    RefreshCw,
    Truck,
} from 'lucide-react'

import './OrderTracking.css'
import '../checkout/EditorialCommerce.css'

const DEFAULT_CONTENT = Object.freeze({
    heading: 'Delivery tracking',
    description:
        'Follow the latest updates for your delivery.',
    emptyHeading: 'Tracking information unavailable',
    emptyDescription:
        'Delivery updates will appear here when they become available.',
    showTimeline: true,
    showShipments: true,
    showEstimatedDelivery: true,
    showProvider: true,
    showTrackingNumber: true,
    showRefresh: true,
})

const STATUS_LABELS = Object.freeze({
    unfulfilled: 'Awaiting fulfilment',
    processing: 'Processing',
    ready_for_pickup: 'Ready for pickup',
    partially_fulfilled: 'Partially fulfilled',
    shipped: 'Shipped',
    in_transit: 'In transit',
    out_for_delivery: 'Out for delivery',
    delivered: 'Delivered',
    failed: 'Delivery unsuccessful',
    cancelled: 'Cancelled',
    returned: 'Returned',
})

function normalizeText(value, fallback = '') {
    return typeof value === 'string'
        ? value.trim() || fallback
        : fallback
}

function normalizeStatus(value) {
    return normalizeText(
        value,
        'unknown'
    ).toLowerCase()
}

function getStatusLabel(value) {
    const status = normalizeStatus(value)

    return Object.hasOwn(STATUS_LABELS, status)
        ? STATUS_LABELS[status]
        : 'Status unavailable'
}

function formatDate(value, includeTime = false) {
    if (!value) {
        return 'Not available'
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return 'Not available'
    }

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        ...(includeTime
            ? { timeStyle: 'short' }
            : {}),
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

function getDateTimestamp(value) {
    if (!value) {
        return 0
    }

    const timestamp = new Date(value).getTime()

    return Number.isFinite(timestamp)
        ? timestamp
        : 0
}

function getStatusTone(value) {
    const status = normalizeStatus(value)

    if (status === 'delivered') {
        return 'success'
    }

    if (
        ['failed', 'cancelled', 'returned']
            .includes(status)
    ) {
        return 'danger'
    }

    if (
        [
            'shipped',
            'in_transit',
            'out_for_delivery',
            'ready_for_pickup',
        ].includes(status)
    ) {
        return 'info'
    }

    return 'neutral'
}

function getStatusIcon(value) {
    const status = normalizeStatus(value)

    if (status === 'delivered') {
        return CheckCircle2
    }

    if (
        ['failed', 'cancelled', 'returned']
            .includes(status)
    ) {
        return CircleAlert
    }

    if (
        ['shipped', 'in_transit', 'out_for_delivery']
            .includes(status)
    ) {
        return Truck
    }

    if (status === 'ready_for_pickup') {
        return MapPin
    }

    if (status === 'processing') {
        return Package
    }

    return Clock3
}

function TrackingStatus({ status }) {
    return (
        <span
            className={[
                'sue-tracking-status',
                `sue-tracking-status--${getStatusTone(status)}`,
            ].join(' ')}
        >
            <span
                className="sue-tracking-status-dot"
                aria-hidden="true"
            />

            {getStatusLabel(status)}

        </span>
    )
}

function TrackingInformation({
    tracking,
    content,
}) {
    return (
        <div className="sue-tracking-information">

            <div className="sue-tracking-information-item">

                <Truck size={21} strokeWidth={1.6} />

                <div>
                    <span>Delivery status</span>

                    <TrackingStatus
                        status={tracking.status}
                    />
                </div>

            </div>

            {content.showProvider && (
                <div className="sue-tracking-information-item">

                    <Package size={21} strokeWidth={1.6} />

                    <div>
                        <span>Delivery provider</span>

                        <strong>
                            {normalizeText(
                                tracking.provider,
                                'Not assigned'
                            )}
                        </strong>
                    </div>

                </div>
            )}

            {content.showTrackingNumber && (
                <div className="sue-tracking-information-item">

                    <MapPin size={21} strokeWidth={1.6} />

                    <div>
                        <span>Tracking number</span>

                        <strong>
                            {normalizeText(
                                tracking.trackingNumber,
                                'Not available'
                            )}
                        </strong>
                    </div>

                </div>
            )}

            {content.showEstimatedDelivery && (
                <div className="sue-tracking-information-item">

                    <CalendarDays
                        size={21}
                        strokeWidth={1.6}
                    />

                    <div>
                        <span>Estimated delivery</span>

                        <strong>
                            {formatDate(
                                tracking.estimatedDeliveryAt
                            )}
                        </strong>
                    </div>

                </div>
            )}

        </div>
    )
}

function ShipmentCard({
    shipment,
    index,
    content,
}) {
    return (
        <article className="sue-tracking-shipment">

            <header className="sue-tracking-shipment-header">

                <div className="sue-tracking-shipment-title">

                    <Package size={20} />

                    <h4>Shipment {index + 1}</h4>

                </div>

                <TrackingStatus
                    status={shipment.status}
                />

            </header>

            <dl className="sue-tracking-shipment-details">

                {content.showProvider && (
                    <div>
                        <dt>Provider</dt>

                        <dd>
                            {normalizeText(
                                shipment.provider,
                                'Not assigned'
                            )}
                        </dd>
                    </div>
                )}

                {content.showTrackingNumber && (
                    <div>
                        <dt>Tracking number</dt>

                        <dd>
                            {normalizeText(
                                shipment.trackingNumber,
                                'Not available'
                            )}
                        </dd>
                    </div>
                )}

                <div>
                    <dt>Shipped on</dt>

                    <dd>
                        {formatDate(shipment.shippedAt)}
                    </dd>
                </div>

                {content.showEstimatedDelivery && (
                    <div>
                        <dt>Estimated delivery</dt>

                        <dd>
                            {formatDate(
                                shipment.estimatedDeliveryAt
                            )}
                        </dd>
                    </div>
                )}

                {shipment.deliveredAt && (
                    <div>
                        <dt>Delivered on</dt>

                        <dd>
                            {formatDate(
                                shipment.deliveredAt
                            )}
                        </dd>
                    </div>
                )}

            </dl>

        </article>
    )
}

function TrackingTimeline({ events }) {
    const sortedEvents = [...events]
        .filter(
            (event) =>
                event &&
                typeof event === 'object'
        )
        .sort(
            (first, second) =>
                getDateTimestamp(second.occurredAt) -
                getDateTimestamp(first.occurredAt)
        )

    return (
        <details open className="sue-tracking-timeline-section sue-v2-tracking-timeline">
            <summary>
                <span>Delivery updates</span>
                <small>{sortedEvents.length} {sortedEvents.length === 1 ? 'update' : 'updates'}</small>
            </summary>

            {sortedEvents.length === 0 ? (
                <p className="sue-tracking-empty-timeline">
                    No delivery updates have been recorded yet.
                </p>
            ) : (
                <ol className="sue-tracking-timeline">

                    {sortedEvents.map((event, index) => {
                        const Icon = getStatusIcon(
                            event.status
                        )

                        return (
                            <li
                                key={`${event.id ?? 'event'}-${index}`}
                                className={[
                                    'sue-tracking-event',
                                    index === 0
                                        ? 'sue-tracking-event--latest'
                                        : '',
                                ].filter(Boolean).join(' ')}
                            >

                                <div className="sue-tracking-event-marker">

                                    <Icon
                                        size={19}
                                        strokeWidth={1.7}
                                    />

                                </div>

                                <div className="sue-tracking-event-content">

                                    <div className="sue-tracking-event-heading">

                                        <h4>
                                            {normalizeText(
                                                event.title,
                                                getStatusLabel(event.status)
                                            )}
                                        </h4>

                                        {index === 0 && (
                                            <span className="sue-tracking-latest-label">
                                                Latest update
                                            </span>
                                        )}

                                    </div>

                                    <time>
                                        {formatDate(
                                            event.occurredAt,
                                            true
                                        )}
                                    </time>

                                    {event.description && (
                                        <p>{event.description}</p>
                                    )}

                                    {event.location && (
                                        <div className="sue-tracking-event-location">

                                            <MapPin size={14} />

                                            {event.location}

                                        </div>
                                    )}

                                </div>

                            </li>
                        )
                    })}

                </ol>
            )}

        </details>
    )
}

export default function OrderTracking({
    tracking,
    content: providedContent,
    isLoading = false,
    isRefreshing = false,
    error = '',
    available = false,
    onRefresh,
    className = '',
}) {
    const content = {
        ...DEFAULT_CONTENT,
        ...providedContent,
    }

    const shipments = Array.isArray(tracking?.shipments)
        ? tracking.shipments.filter(
            (shipment) =>
                shipment &&
                typeof shipment === 'object'
        )
        : []

    const events = Array.isArray(tracking?.events)
        ? tracking.events
        : []

    const busy = isLoading || isRefreshing

    return (
        <section
            id="tracking"
            className={[
                'sue-tracking sue-v2-commerce sue-v2-tracking',
                className,
            ].filter(Boolean).join(' ')}
            aria-busy={busy}
        >

            <header className="sue-tracking-header">

                <div className="sue-tracking-header-main">

                    <div className="sue-tracking-header-icon">

                        <Truck size={24} strokeWidth={1.6} />

                    </div>

                    <div>

                        <h2>{content.heading}</h2>

                        <p>{content.description}</p>

                    </div>

                </div>

                {available &&
                    content.showRefresh &&
                    typeof onRefresh === 'function' && (
                        <button
                            type="button"
                            className="sue-tracking-refresh"
                            disabled={busy}
                            onClick={onRefresh}
                        >

                            <RefreshCw
                                size={16}
                                className={
                                    busy
                                        ? 'sue-tracking-spinner'
                                        : undefined
                                }
                            />

                            Refresh

                        </button>
                    )}

            </header>

            {!available ? (
                <div className="sue-tracking-state">

                    <Package size={34} strokeWidth={1.5} />

                    <h3>{content.emptyHeading}</h3>

                    <p>{content.emptyDescription}</p>

                </div>
            ) : isLoading ? (
                <div
                    className="sue-tracking-state"
                    role="status"
                >

                    <LoaderCircle
                        size={30}
                        className="sue-tracking-spinner"
                    />

                    <p>Loading delivery information...</p>

                </div>
            ) : error ? (
                <div
                    className="sue-tracking-state sue-tracking-state--error"
                    role="alert"
                >

                    <CircleAlert size={32} />

                    <h3>Unable to load tracking</h3>

                    <p>{error}</p>

                    {typeof onRefresh === 'function' && (
                        <button
                            type="button"
                            className="sue-tracking-refresh"
                            disabled={busy}
                            onClick={onRefresh}
                        >
                            Try again
                        </button>
                    )}

                </div>
            ) : !tracking ? (
                <div className="sue-tracking-state">

                    <Package size={34} strokeWidth={1.5} />

                    <h3>{content.emptyHeading}</h3>

                    <p>{content.emptyDescription}</p>

                </div>
            ) : (
                <div className="sue-tracking-body">

                    <TrackingInformation
                        tracking={tracking}
                        content={content}
                    />

                    {content.showShipments &&
                        shipments.length > 0 && (
                            <section className="sue-tracking-shipments">

                                <h3>
                                    Shipments ({shipments.length})
                                </h3>

                                {shipments.map(
                                    (shipment, index) => (
                                        <ShipmentCard
                                            key={`${shipment.id ?? 'shipment'}-${index}`}
                                            shipment={shipment}
                                            index={index}
                                            content={content}
                                        />
                                    )
                                )}

                            </section>
                        )}

                    {content.showTimeline && (
                        <TrackingTimeline events={events} />
                    )}

                    {tracking.updatedAt && (
                        <p className="sue-tracking-last-updated">

                            <Clock3 size={14} />

                            Last updated: {
                                formatDate(
                                    tracking.updatedAt,
                                    true
                                )
                            }

                        </p>
                    )}

                </div>
            )}

        </section>
    )
}