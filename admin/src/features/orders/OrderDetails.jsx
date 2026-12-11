import {
    ArrowLeft,
    RefreshCw,
    Lock,
    Truck,
    Package,
    CreditCard,
    UserRound,
    MapPin,
    ExternalLink,
} from 'lucide-react'

import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'
import DataTable from '../../components/tables/DataTable.jsx'

import {
    formatLabel,
    formatCount,
    formatMoney,
    formatDate,
    formatBlocker,
    safeTrackingUrl,
} from './orders.utils.js'

import './OrderDetails.css'

function DetailField({ label, children }) {
    return (
        <div className="order-detail-field">
            <dt>{label}</dt>
            <dd>{children ?? '—'}</dd>
        </div>
    )
}

function DetailPanel({ title, icon: Icon, children }) {
    return (
        <section className="order-detail-panel">
            <div className="order-detail-panel-heading">
                {Icon && <Icon size={18} aria-hidden="true" />}
                <h3>{title}</h3>
            </div>

            {children}
        </section>
    )
}

function ResourceContent({ resource, children }) {
    if (resource.loading) {
        return <FeedbackState type="loading" compact />
    }

    if (resource.error) {
        return (
            <FeedbackState
                type="error"
                description={resource.error}
                onRetry={resource.refresh}
                compact
            />
        )
    }

    if (!resource.data) {
        return (
            <FeedbackState
                type="error"
                title="Information unavailable"
                onRetry={resource.refresh}
                compact
            />
        )
    }

    return children(resource.data)
}

function OrderItems({ order }) {
    const columns = [
        {
            key: 'title',
            label: 'Book',
            render: (item) => (
                <div className="order-detail-book">
                    <strong>{item.title || 'Untitled book'}</strong>
                    <span>{item.author || '—'}</span>
                    <small>Book ID: {item.bookId ?? '—'}</small>
                </div>
            ),
        },
        {
            key: 'quantity',
            label: 'Quantity',
            align: 'right',
            render: (item) => formatCount(item.quantity),
        },
        {
            key: 'unitPrice',
            label: 'Unit price',
            align: 'right',
            render: (item) =>
                formatMoney(item.unitPrice, order.currency),
        },
        {
            key: 'totalPrice',
            label: 'Line total',
            align: 'right',
            render: (item) =>
                formatMoney(item.totalPrice, order.currency),
        },
    ]

    return (
        <DetailPanel title="Ordered books" icon={Package}>
            <DataTable
                columns={columns}
                rows={order.items}
                caption="Historical order items"
                emptyTitle="No order items recorded"
            />

            <div className="order-detail-totals">
                <dl>
                    <DetailField label="Total quantity">
                        {formatCount(order.itemCount)}
                    </DetailField>

                    <DetailField label="Subtotal">
                        {formatMoney(order.subtotal, order.currency)}
                    </DetailField>

                    <DetailField label="Discount">
                        {formatMoney(order.discountAmount, order.currency)}
                    </DetailField>

                    <DetailField label="Delivery">
                        {formatMoney(order.deliveryAmount, order.currency)}
                    </DetailField>

                    <div className="order-detail-grand-total">
                        <DetailField label="Order total">
                            {formatMoney(order.totalAmount, order.currency)}
                        </DetailField>
                    </div>
                </dl>
            </div>

            <p className="order-detail-note">
                Prices shown are stored order snapshots,
                not current catalogue prices.
            </p>
        </DetailPanel>
    )
}

function OrderCustomer({ order }) {
    return (
        <DetailPanel title="Customer information" icon={UserRound}>
            <dl className="order-detail-fields">
                <DetailField label="Customer name">
                    {order.customer?.name}
                </DetailField>

                <DetailField label="Email">
                    {order.customer?.email}
                </DetailField>

                <DetailField label="Phone">
                    {order.customer?.phone}
                </DetailField>

                <DetailField label="Customer ID">
                    {order.customerId}
                </DetailField>

                <DetailField label="Customer type">
                    {order.isGuest === true
                        ? 'Guest'
                        : order.isGuest === false
                            ? 'Registered customer'
                            : 'Unknown'}
                </DetailField>
            </dl>
        </DetailPanel>
    )
}

function OrderDelivery({ order }) {
    const address = order.deliveryAddress
    const method = order.deliveryMethod
    const trackingUrl = safeTrackingUrl(order.trackingUrl)

    return (
        <DetailPanel title="Delivery and tracking" icon={Truck}>
            <dl className="order-detail-fields">
                <DetailField label="Delivery method">
                    {method?.name}
                </DetailField>

                <DetailField label="Delivery method ID">
                    {order.deliveryMethodId}
                </DetailField>

                <DetailField label="Delivery type">
                    {method
                        ? method.isPickup
                            ? 'Pickup'
                            : 'Delivery'
                        : '—'}
                </DetailField>

                <DetailField label="Estimated delivery">
                    {method?.estimatedDelivery}
                </DetailField>

                <DetailField label="Tracking number">
                    {order.trackingNumber}
                </DetailField>

                <DetailField label="Tracking link">
                    {trackingUrl ? (
                        <a
                            href={trackingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="order-tracking-link"
                        >
                            Open tracking website
                            <ExternalLink size={14} />
                        </a>
                    ) : 'Not available'}
                </DetailField>
            </dl>

            {method && (
                <p className="order-detail-note">
                    Delivery method information reflects the current
                    delivery configuration, not a historical snapshot.
                </p>
            )}

            <div className="order-detail-subheading">
                <MapPin size={16} />
                <h4>Delivery address</h4>
            </div>

            <dl className="order-detail-fields">
                <DetailField label="Address">
                    {address?.address}
                </DetailField>

                <DetailField label="City">
                    {address?.city}
                </DetailField>

                <DetailField label="County">
                    {address?.county}
                </DetailField>

                <DetailField label="Country">
                    {address?.country}
                </DetailField>

                <DetailField label="Delivery notes">
                    {address?.notes}
                </DetailField>
            </dl>
        </DetailPanel>
    )
}

function OrderPayments({ resource }) {
    const columns = [
        {
            key: 'paymentReference',
            label: 'Reference',
        },
        {
            key: 'method',
            label: 'Method',
            render: (payment) => formatLabel(payment.method),
        },
        {
            key: 'amount',
            label: 'Amount',
            render: (payment) =>
                formatMoney(payment.amount, payment.currency),
        },
        {
            key: 'status',
            label: 'Recorded status',
            render: (payment) => (
                <StatusBadge status={payment.status} />
            ),
        },
        {
            key: 'isTest',
            label: 'Environment',
            render: (payment) =>
                payment.isTest === true
                    ? 'Sandbox'
                    : payment.isTest === false
                        ? 'Non-test record'
                        : 'Unknown',
        },
        {
            key: 'createdAt',
            label: 'Created',
            render: (payment) => formatDate(payment.createdAt),
        },
    ]

    return (
        <DetailPanel title="Payment records" icon={CreditCard}>
            <div className="order-detail-warning">
                Payment records do not establish verified settlement.
                Sandbox payments must not be treated as collected revenue.
            </div>

            <ResourceContent resource={resource}>
                {(data) => (
                    <>
                        <dl className="order-detail-fields">
                            <DetailField label="Payment records">
                                {formatCount(data.summary?.paymentCount)}
                            </DetailField>

                            <DetailField label="Completed records">
                                {formatCount(data.summary?.completedCount)}
                            </DetailField>

                            <DetailField label="Pending records">
                                {formatCount(data.summary?.pendingCount)}
                            </DetailField>

                            <DetailField label="Refunded records">
                                {formatCount(data.summary?.refundedCount)}
                            </DetailField>

                            <DetailField label="Settlement verification">
                                Unavailable
                            </DetailField>
                        </dl>

                        {(
                            data.summary?.currencyMismatch === true ||
                            data.summary?.ownershipMismatch === true
                        ) && (
                            <div className="order-detail-warning">
                                Payment consistency issue detected.
                            </div>
                        )}

                        <DataTable
                            columns={columns}
                            rows={data.payments}
                            caption="Stored order payment records"
                            emptyTitle="No payment records"
                        />
                    </>
                )}
            </ResourceContent>
        </DetailPanel>
    )
}

function OrderInventory({ resource }) {
    const columns = [
        {
            key: 'id',
            label: 'Reservation ID',
        },
        {
            key: 'bookId',
            label: 'Book ID',
        },
        {
            key: 'quantity',
            label: 'Quantity',
            render: (row) => formatCount(row.quantity),
        },
        {
            key: 'status',
            label: 'Status',
            render: (row) => (
                <StatusBadge status={row.status} />
            ),
        },
        {
            key: 'reservedAt',
            label: 'Reserved',
            render: (row) => formatDate(row.reservedAt),
        },
        {
            key: 'expiresAt',
            label: 'Expires',
            render: (row) => formatDate(row.expiresAt),
        },
        {
            key: 'committedAt',
            label: 'Committed',
            render: (row) => formatDate(row.committedAt),
        },
        {
            key: 'releasedAt',
            label: 'Released',
            render: (row) => formatDate(row.releasedAt),
        },
        {
            key: 'releaseReason',
            label: 'Release reason',
            render: (row) =>
                row.releaseReason
                    ? formatLabel(row.releaseReason)
                    : '—',
        },
    ]

    return (
        <DetailPanel title="Inventory reservations" icon={Package}>
            <ResourceContent resource={resource}>
                {(data) => (
                    <DataTable
                        columns={columns}
                        rows={data.reservations}
                        caption="Order inventory reservations"
                        emptyTitle="No reservations recorded"
                    />
                )}
            </ResourceContent>

            <p className="order-detail-note">
                Reservations cannot be manually committed or released
                from this page.
            </p>
        </DetailPanel>
    )
}

function OrderActions({ order }) {
    const actions = [
        'Mark as processing',
        'Dispatch order',
        'Mark as delivered',
        'Cancel order',
        'Refund order',
    ]

    const blockers = Array.isArray(
        order.administrativeActions?.blockers,
    )
        ? order.administrativeActions.blockers
        : []

    return (
        <DetailPanel title="Administrative actions" icon={Lock}>
            <div className="order-detail-warning">
                Order mutations are unavailable in the current
                backend implementation.
            </div>

            <div className="order-disabled-actions">
                {actions.map((label) => (
                    <Button
                        key={label}
                        variant="secondary"
                        icon={Lock}
                        disabled
                    >
                        {label}
                    </Button>
                ))}
            </div>

            {blockers.length > 0 && (
                <ul className="order-blocker-list">
                    {blockers.map((blocker) => (
                        <li key={blocker}>
                            {formatBlocker(blocker)}
                        </li>
                    ))}
                </ul>
            )}

            <p className="order-detail-note">
                These operations will require a separate verified
                backend implementation before they can be enabled.
            </p>
        </DetailPanel>
    )
}

export default function OrderDetails({
    details,
    payments,
    inventory,
    onClose,
    onRefresh,
}) {
    return (
        <div className="order-details">
            <div className="order-details-toolbar">
                <Button
                    variant="secondary"
                    icon={ArrowLeft}
                    onClick={onClose}
                >
                    Back to orders
                </Button>

                <Button
                    variant="secondary"
                    icon={RefreshCw}
                    onClick={onRefresh}
                >
                    Refresh order
                </Button>
            </div>

            <ResourceContent resource={details}>
                {(order) => (
                    <>
                        <section className="order-detail-summary">
                            <div>
                                <span className="order-detail-eyebrow">
                                    Order details
                                </span>

                                <h2>{order.orderNumber}</h2>

                                <p>
                                    Created {formatDate(order.createdAt)}
                                </p>
                            </div>

                            <div className="order-detail-statuses">
                                <StatusBadge status={order.status} />
                                <StatusBadge status={order.paymentStatus} />
                            </div>

                            <div className="order-detail-summary-total">
                                <span>Order total</span>

                                <strong>
                                    {formatMoney(
                                        order.totalAmount,
                                        order.currency,
                                    )}
                                </strong>
                            </div>
                        </section>

                        <OrderActions order={order} />

                        <div className="order-details-grid">
                            <OrderCustomer order={order} />
                            <OrderDelivery order={order} />
                        </div>

                        <OrderItems order={order} />

                        <OrderPayments resource={payments} />

                        <OrderInventory resource={inventory} />

                        <DetailPanel title="Order record information">
                            <dl className="order-detail-fields">
                                <DetailField label="Order ID">
                                    {order.id}
                                </DetailField>

                                <DetailField label="Cart ID">
                                    {order.cartId}
                                </DetailField>

                                <DetailField label="Coupon ID">
                                    {order.couponId}
                                </DetailField>

                                <DetailField label="Created">
                                    {formatDate(order.createdAt)}
                                </DetailField>

                                <DetailField label="Last updated">
                                    {formatDate(order.updatedAt)}
                                </DetailField>

                                <DetailField label="Payment expiry">
                                    {formatDate(order.expiresAt)}
                                </DetailField>

                                <DetailField label="Customer notes">
                                    {order.customerNotes}
                                </DetailField>
                            </dl>
                        </DetailPanel>
                    </>
                )}
            </ResourceContent>
        </div>
    )
}
