import { Link } from 'react-router-dom'

import {
    ArrowRight,
    Package,
    ShoppingBag,
    RefreshCw,
    LoaderCircle,
    CircleAlert,
    ChevronRight,
} from 'lucide-react'

import useOrders from '../../hooks/useOrders.js'

import './RecentOrders.css'

const DEFAULT_CONTENT = {
    heading: 'Recent Orders',
    description: 'Keep track of your latest purchases.',
    viewAllLabel: 'View All Orders',
    emptyHeading: 'No orders yet',
    emptyDescription:
        'Your recent orders will appear here.',
    unavailableMessage:
        'Order history is currently unavailable.',
    browseLabel: 'Explore Our Books',
}

function formatMoney(amount, currency) {
    if (
        amount === null ||
        amount === undefined ||
        !Number.isFinite(Number(amount)) ||
        !currency
    ) {
        return 'Not available'
    }

    try {
        return new Intl.NumberFormat('en-KE', {
            style: 'currency',
            currency,
        }).format(Number(amount))
    } catch {
        return 'Not available'
    }
}

function formatDate(value) {
    if (!value) {
        return 'Date unavailable'
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return 'Date unavailable'
    }

    return new Intl.DateTimeFormat('en-KE', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

function getStatusTone(status) {
    if (['delivered', 'completed'].includes(status)) {
        return 'success'
    }

    if (
        [
            'confirmed',
            'processing',
            'shipped',
            'ready_for_pickup',
        ].includes(status)
    ) {
        return 'info'
    }

    if (status === 'pending_payment') {
        return 'warning'
    }

    if (
        [
            'cancelled',
            'returned',
            'refunded',
        ].includes(status)
    ) {
        return 'neutral'
    }

    return 'neutral'
}

function RecentOrderItem({ order }) {
    const detailsPath =
        `/account/orders/${encodeURIComponent(order.id)}`

    return (
        <article className="sue-recent-order">
            <div className="sue-recent-order-icon">
                <Package
                    size={23}
                    strokeWidth={1.6}
                    aria-hidden="true"
                />
            </div>

            <div className="sue-recent-order-copy">
                <h3>
                    {order.orderNumber || order.id}
                </h3>

                <p>
                    {formatDate(order.createdAt)}
                </p>

                <span>
                    {order.itemCount ?? 'Unknown'}{' '}
                    {order.itemCount === 1
                        ? 'item'
                        : 'items'}
                </span>

                <div className="sue-recent-order-links">
                    <Link to={detailsPath}>
                        View Details

                        <ChevronRight size={14} />
                    </Link>

                    {order.canTrack === true && (
                        <Link
                            to={`${detailsPath}#tracking`}
                        >
                            Track Order
                        </Link>
                    )}
                </div>
            </div>

            <div className="sue-recent-order-summary">
                <strong>
                    {formatMoney(
                        order.totals?.total,
                        order.totals?.currency
                    )}
                </strong>

                <span
                    className={
                        'sue-recent-order-status ' +
                        `sue-recent-order-status--${getStatusTone(
                            order.status
                        )}`
                    }
                >
                    {order.statusLabel || 'Unknown'}
                </span>

                <small>
                    {order.paymentStatusLabel ||
                        'Payment status unavailable'}
                </small>
            </div>
        </article>
    )
}

export default function RecentOrders({
    content: providedContent,
    limit = 3,
    enabled = true,
}) {
    const content = {
        ...DEFAULT_CONTENT,
        ...providedContent,
    }

    const {
        orders,
        totalOrders,
        isAvailable,
        isLoading,
        error,
        refresh,
    } = useOrders({
        limit: Math.min(
            10,
            Math.max(1, Number(limit) || 3)
        ),
        sort: 'newest',
        enabled,
    })

    if (!enabled) {
        return null
    }

    return (
        <section
            className="sue-recent-orders"
            aria-label={content.heading}
            aria-busy={isLoading}
        >
            <header className="sue-recent-orders-header">
                <div>
                    <h2>{content.heading}</h2>

                    <p>{content.description}</p>
                </div>

                <Link
                    to="/account/orders"
                    className="sue-recent-orders-view-all"
                >
                    {content.viewAllLabel}

                    <ArrowRight size={16} />
                </Link>
            </header>

            {isLoading ? (
                <div
                    className="sue-recent-orders-state"
                    role="status"
                >
                    <LoaderCircle
                        size={28}
                        className="sue-recent-orders-spinner"
                    />

                    <p>Loading your recent orders...</p>
                </div>
            ) : !isAvailable ? (
                <div className="sue-recent-orders-state">
                    <ShoppingBag size={30} />

                    <p>{content.unavailableMessage}</p>
                </div>
            ) : error ? (
                <div
                    className="sue-recent-orders-state"
                    role="alert"
                >
                    <CircleAlert size={28} />

                    <p>{error}</p>

                    <button
                        type="button"
                        onClick={refresh}
                    >
                        <RefreshCw size={16} />

                        Try Again
                    </button>
                </div>
            ) : orders.length === 0 ? (
                <div className="sue-recent-orders-state">
                    <ShoppingBag size={32} />

                    <h3>{content.emptyHeading}</h3>

                    <p>{content.emptyDescription}</p>

                    <Link to="/books">
                        {content.browseLabel}

                        <ArrowRight size={16} />
                    </Link>
                </div>
            ) : (
                <>
                    {totalOrders !== null && (
                        <div className="sue-recent-orders-stat">
                            <span>Total orders</span>

                            <strong>{totalOrders}</strong>
                        </div>
                    )}

                    <div className="sue-recent-orders-list">
                        {orders.map((order) => (
                            <RecentOrderItem
                                key={order.id}
                                order={order}
                            />
                        ))}
                    </div>

                    <footer className="sue-recent-orders-footer">
                        <span>
                            Showing {orders.length} recent{' '}
                            {orders.length === 1
                                ? 'order'
                                : 'orders'}
                        </span>

                        <button
                            type="button"
                            onClick={refresh}
                        >
                            <RefreshCw size={15} />

                            Refresh
                        </button>
                    </footer>
                </>
            )}
        </section>
    )
}