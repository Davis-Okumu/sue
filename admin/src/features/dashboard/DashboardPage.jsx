import { Link } from 'react-router-dom'

import {
    BookOpen,
    ShoppingBag,
    Users,
    CreditCard,
    HeartHandshake,
    Package,
    Headphones,
    Mail,
    RefreshCw,
    ArrowRight,
    AlertCircle,
    Wallet,
} from 'lucide-react'

import {
    ResponsiveContainer,
    CartesianGrid,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
} from 'recharts'

import Button from '../../components/common/Button.jsx'
import PageHeader from '../../components/common/PageHeader.jsx'
import StatCard from '../../components/common/StatCard.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'

import useDashboard from './useDashboard.js'

import {
    DASHBOARD_PERIODS,
    STOCK_THRESHOLDS,
    formatCount,
    formatMoney,
    formatDate,
    formatPeriod,
    formatStatus,
    getOrderBreakdown,
    isVerifiedRevenueAvailable,
} from './dashboard.utils.js'

import './DashboardPage.css'

function DashboardPanel({
    title,
    description,
    action,
    children,
    className = '',
}) {
    return (
        <section className={`dashboard-panel ${className}`}>
            <header className="dashboard-panel-header">
                <div>
                    <h2>{title}</h2>
                    {description && <p>{description}</p>}
                </div>

                {action}
            </header>

            <div className="dashboard-panel-body">
                {children}
            </div>
        </section>
    )
}

function DashboardLink({ to, children = 'View all' }) {
    return (
        <Link to={to} className="dashboard-link">
            {children}
            <ArrowRight size={15} aria-hidden="true" />
        </Link>
    )
}

function ResourceContent({ resource, children }) {
    if (resource.loading) {
        return (
            <FeedbackState
                type="loading"
                compact
            />
        )
    }

    if (resource.error) {
        return (
            <FeedbackState
                type="error"
                description={resource.error}
                onRetry={resource.retry}
                compact
            />
        )
    }

    if (!resource.data) {
        return (
            <FeedbackState
                type="empty"
                title="Information unavailable"
                compact
            />
        )
    }

    return children(resource.data)
}

function MetricList({ items }) {
    return (
        <dl className="dashboard-metrics">
            {items.map(({ label, value, tone }) => (
                <div
                    className="dashboard-metric"
                    key={label}
                >
                    <dt>{label}</dt>
                    <dd className={tone ? `metric-${tone}` : ''}>
                        {formatCount(value)}
                    </dd>
                </div>
            ))}
        </dl>
    )
}

function OverviewCards({ resource }) {
    const data = resource.data
    const revenueAvailable =
        isVerifiedRevenueAvailable(data?.revenue)

    const unavailable = !resource.loading && !data

    return (
        <div className="dashboard-stat-grid">
            <StatCard
                label="Revenue today"
                icon={Wallet}
                value={formatMoney(
                    data?.revenue?.today,
                    data?.currency,
                )}
                loading={resource.loading}
                unavailable={unavailable || !revenueAvailable}
                description="Verified live payments only"
            />

            <StatCard
                label="Revenue this month"
                icon={CreditCard}
                value={formatMoney(
                    data?.revenue?.thisMonth,
                    data?.currency,
                )}
                loading={resource.loading}
                unavailable={unavailable || !revenueAvailable}
                description="Excludes sandbox payments"
            />

            <StatCard
                label="Total orders"
                icon={ShoppingBag}
                value={formatCount(data?.orders?.total)}
                loading={resource.loading}
                unavailable={unavailable}
                description="All recorded orders"
            />

            <StatCard
                label="Published books"
                icon={BookOpen}
                value={formatCount(data?.books?.published)}
                loading={resource.loading}
                unavailable={unavailable}
                description="Published catalogue titles"
            />

            <StatCard
                label="Active customers"
                icon={Users}
                value={formatCount(data?.customers?.active)}
                loading={resource.loading}
                unavailable={unavailable}
                description="Active customer accounts"
            />

            <StatCard
                label="Open program registrations"
                icon={HeartHandshake}
                value={formatCount(data?.programs?.registrationOpen)}
                loading={resource.loading}
                unavailable={unavailable}
                description="Published programs marked open"
            />

            <StatCard
                label="Available book units"
                icon={Package}
                value={formatCount(data?.books?.availableUnits)}
                loading={resource.loading}
                unavailable={unavailable}
                description="Stock across published books"
            />

            <StatCard
                label="Unresolved support messages"
                icon={Headphones}
                value={formatCount(data?.support?.unresolved)}
                loading={resource.loading}
                unavailable={unavailable}
                description="New and read support messages"
            />
        </div>
    )
}

function SalesPanel({ resource, period, onPeriodChange }) {
    return (
        <DashboardPanel
            title="Sales performance"
            description="Verified live payment revenue"
            action={
                <select
                    className="dashboard-select"
                    aria-label="Sales reporting period"
                    value={period}
                    onChange={(event) => (
                        onPeriodChange(event.target.value)
                    )}
                >
                    {DASHBOARD_PERIODS.map((option) => (
                        <option
                            key={option.value}
                            value={option.value}
                        >
                            {option.label}
                        </option>
                    ))}
                </select>
            }
        >
            <ResourceContent resource={resource}>
                {(data) => {
                    if (!isVerifiedRevenueAvailable(data)) {
                        return (
                            <div className="dashboard-unavailable">
                                <CreditCard size={32} aria-hidden="true" />
                                <h3>Live revenue unavailable</h3>
                                <p>
                                    Verified live payment integration is
                                    required before sales revenue can be
                                    reported.
                                </p>
                                <span>
                                    Sandbox payments are excluded.
                                </span>
                            </div>
                        )
                    }

                    const series = Array.isArray(data.series)
                        ? data.series
                        : []

                    const chartData = series.map((item) => ({
                        period: item.period,
                        revenue: Number(item.revenue),
                    }))

                    if (
                        !chartData.length
                        || chartData.some((item) => (
                            !Number.isFinite(item.revenue)
                            || item.revenue < 0
                        ))
                    ) {
                        return (
                            <FeedbackState
                                type="empty"
                                title="Sales data unavailable"
                                compact
                            />
                        )
                    }

                    return (
                        <>
                            <div
                                className="dashboard-sales-chart"
                                aria-label="Verified revenue by reporting period"
                            >
                                <ResponsiveContainer
                                    width="100%"
                                    height="100%"
                                >
                                    <BarChart
                                        data={chartData}
                                        margin={{
                                            top: 12,
                                            right: 12,
                                            bottom: 8,
                                            left: 8,
                                        }}
                                    >
                                        <CartesianGrid
                                            vertical={false}
                                            strokeDasharray="4 4"
                                            stroke="var(--color-border)"
                                        />

                                        <XAxis
                                            dataKey="period"
                                            tickFormatter={formatPeriod}
                                            tickLine={false}
                                            axisLine={false}
                                            minTickGap={24}
                                            fontSize={11}
                                        />

                                        <YAxis
                                            tickLine={false}
                                            axisLine={false}
                                            width={78}
                                            fontSize={11}
                                            tickFormatter={(value) => (
                                                new Intl.NumberFormat(
                                                    'en-KE',
                                                    {
                                                        notation: 'compact',
                                                    },
                                                ).format(value)
                                            )}
                                        />

                                        <Tooltip
                                            labelFormatter={formatPeriod}
                                            formatter={(value) => [
                                                formatMoney(
                                                    value,
                                                    data.currency,
                                                ),
                                                'Revenue',
                                            ]}
                                        />

                                        <Bar
                                            dataKey="revenue"
                                            fill="var(--color-primary)"
                                            radius={[4, 4, 0, 0]}
                                            maxBarSize={42}
                                            isAnimationActive={false}
                                        />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>

                            <details className="dashboard-chart-details">
                                <summary>View sales data</summary>

                                <div className="dashboard-table-scroll">
                                    <table className="dashboard-table">
                                        <thead>
                                            <tr>
                                                <th scope="col">Period</th>
                                                <th scope="col">Revenue</th>
                                                <th scope="col">Payments</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {series.map((item) => (
                                                <tr key={item.period}>
                                                    <td>{item.period}</td>
                                                    <td>
                                                        {formatMoney(
                                                            item.revenue,
                                                            data.currency,
                                                        )}
                                                    </td>
                                                    <td>
                                                        {formatCount(
                                                            item.paymentCount,
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </details>
                        </>
                    )
                }}
            </ResourceContent>
        </DashboardPanel>
    )
}

function OrderStatusPanel({ resource }) {
    return (
        <DashboardPanel
            title="Order status"
            description="Distribution of recorded orders"
            action={<DashboardLink to="/orders" />}
        >
            <ResourceContent resource={resource}>
                {(data) => (
                    <div className="dashboard-order-breakdown">
                        <div className="dashboard-order-total">
                            <span>Total orders</span>
                            <strong>
                                {formatCount(data.orders?.total)}
                            </strong>
                        </div>

                        {getOrderBreakdown(data.orders).map((item) => (
                            <div
                                className="dashboard-order-row"
                                key={item.key}
                            >
                                <div className="dashboard-order-label">
                                    <span>{item.label}</span>
                                    <strong>{formatCount(item.count)}</strong>
                                </div>

                                <div
                                    className="dashboard-progress"
                                    aria-hidden="true"
                                >
                                    <div
                                        className={`dashboard-progress-fill status-${item.key}`}
                                        style={{
                                            width: `${item.percentage}%`,
                                        }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </ResourceContent>
        </DashboardPanel>
    )
}

function OperationalAlerts({ resource }) {
    return (
        <DashboardPanel
            title="Requires attention"
            description="Operational items to review"
        >
            <ResourceContent resource={resource}>
                {(data) => {
                    const items = [
                        {
                            label: 'Orders awaiting processing',
                            count: data.orders?.awaitingProcessing,
                            to: '/orders',
                        },
                        {
                            label: 'Orders awaiting dispatch',
                            count: data.orders?.awaitingDispatch,
                            to: '/orders',
                        },
                        {
                            label: 'Orders awaiting payment',
                            count: data.orders?.awaitingPayment,
                            to: '/orders',
                        },
                        {
                            label: 'Expired pending orders',
                            count: data.orders?.expiredPendingOrders,
                            to: '/orders',
                            urgent: true,
                        },
                        {
                            label: 'Low-stock books',
                            count: data.inventory?.lowStockCount,
                            to: '/inventory',
                        },
                        {
                            label: 'Out-of-stock books',
                            count: data.inventory?.outOfStockCount,
                            to: '/inventory',
                            urgent: true,
                        },
                        {
                            label: 'Unresolved support messages',
                            count: data.support?.unresolved,
                            to: '/support',
                        },
                        {
                            label: 'Pending program registrations',
                            count: data.programs?.pendingRegistrations,
                            to: '/program-registrations',
                        },
                    ]

                    return (
                        <div className="dashboard-alert-list">
                            {items.map((item) => (
                                <Link
                                    key={item.label}
                                    to={item.to}
                                    className="dashboard-alert-row"
                                >
                                    <span>{item.label}</span>

                                    <span
                                        className={[
                                            'dashboard-alert-count',
                                            item.count > 0
                                                ? item.urgent
                                                    ? 'alert-danger'
                                                    : 'alert-warning'
                                                : '',
                                        ].filter(Boolean).join(' ')}
                                    >
                                        {formatCount(item.count)}
                                    </span>

                                    <ArrowRight
                                        size={15}
                                        aria-hidden="true"
                                    />
                                </Link>
                            ))}
                        </div>
                    )
                }}
            </ResourceContent>
        </DashboardPanel>
    )
}

function RecentOrdersPanel({ resource }) {
    return (
        <DashboardPanel
            title="Recent orders"
            description="Latest recorded customer orders"
            action={
                <DashboardLink to="/orders">
                    Manage orders
                </DashboardLink>
            }
            className="dashboard-recent-orders"
        >
            <ResourceContent resource={resource}>
                {(data) => {
                    const items = Array.isArray(data.items)
                        ? data.items
                        : []

                    if (!items.length) {
                        return (
                            <FeedbackState
                                type="empty"
                                title="No orders yet"
                                description="New orders will appear here."
                                compact
                            />
                        )
                    }

                    return (
                        <div
                            className="dashboard-table-scroll"
                            role="region"
                            aria-label="Recent orders"
                            tabIndex={0}
                        >
                            <table className="dashboard-table">
                                <thead>
                                    <tr>
                                        <th scope="col">Order</th>
                                        <th scope="col">Customer</th>
                                        <th scope="col">Date</th>
                                        <th scope="col">Order total</th>
                                        <th scope="col">Status</th>
                                        <th scope="col">Payment</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {items.map((order) => (
                                        <tr key={order.id}>
                                            <td>
                                                <strong>
                                                    {order.orderNumber}
                                                </strong>

                                                {order.hasTestPayment && (
                                                    <span className="dashboard-test-label">
                                                        Sandbox payment recorded
                                                    </span>
                                                )}
                                            </td>

                                            <td>
                                                {order.customerName || '\u2014'}
                                            </td>

                                            <td>
                                                {formatDate(order.createdAt)}
                                            </td>

                                            <td className="dashboard-money">
                                                {formatMoney(
                                                    order.totalAmount,
                                                    order.currency,
                                                )}
                                            </td>

                                            <td>
                                                <StatusBadge status={order.status} />
                                            </td>

                                            <td>
                                                {order.hasTestPayment
                                                    ? (
                                                        <span>
                                                            {formatStatus(order.paymentStatus)}
                                                            {' (test recorded)'}
                                                        </span>
                                                    )
                                                    : formatStatus(order.paymentStatus)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )
                }}
            </ResourceContent>
        </DashboardPanel>
    )
}

function InventoryPanel({
    resource,
    threshold,
    onThresholdChange,
}) {
    return (
        <DashboardPanel
            title="Inventory alerts"
            description="Published books requiring stock review"
            action={
                <select
                    className="dashboard-select"
                    aria-label="Low-stock threshold"
                    value={threshold}
                    onChange={(event) => (
                        onThresholdChange(Number(event.target.value))
                    )}
                >
                    {STOCK_THRESHOLDS.map((value) => (
                        <option key={value} value={value}>
                            {value} units or fewer
                        </option>
                    ))}
                </select>
            }
        >
            <ResourceContent resource={resource}>
                {(data) => {
                    const inventory = data.inventory

                    const items = Array.isArray(inventory?.items)
                        ? inventory.items
                        : []

                    return (
                        <>
                            <div className="dashboard-stock-summary">
                                <div>
                                    <span>Low stock</span>
                                    <strong className="metric-warning">
                                        {formatCount(inventory?.lowStockCount)}
                                    </strong>
                                </div>

                                <div>
                                    <span>Out of stock</span>
                                    <strong className="metric-danger">
                                        {formatCount(inventory?.outOfStockCount)}
                                    </strong>
                                </div>
                            </div>

                            {!items.length ? (
                                <FeedbackState
                                    type="empty"
                                    title="No inventory alerts"
                                    description="No published books match this stock threshold."
                                    compact
                                />
                            ) : (
                                <div className="dashboard-book-list">
                                    {items.map((book) => (
                                        <div
                                            className="dashboard-book-row"
                                            key={book.id}
                                        >
                                            <div className="dashboard-book-icon">
                                                <BookOpen
                                                    size={21}
                                                    aria-hidden="true"
                                                />
                                            </div>

                                            <div className="dashboard-book-info">
                                                <strong>{book.title}</strong>
                                                <span>{book.author || '\u2014'}</span>
                                            </div>

                                            <div className="dashboard-book-stock">
                                                <strong>
                                                    {formatCount(book.stockQuantity)}
                                                </strong>
                                                <span
                                                    className={
                                                        book.stockQuantity === 0
                                                            ? 'metric-danger'
                                                            : 'metric-warning'
                                                    }
                                                >
                                                    {formatStatus(book.stockStatus)}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="dashboard-panel-footer">
                                <DashboardLink to="/inventory">
                                    Manage inventory
                                </DashboardLink>
                            </div>
                        </>
                    )
                }}
            </ResourceContent>
        </DashboardPanel>
    )
}

function TopBooksPanel({ resource }) {
    return (
        <DashboardPanel
            title="Bestselling books"
            description="Ranked by verified order quantities"
            action={<DashboardLink to="/books" />}
        >
            <ResourceContent resource={resource}>
                {(data) => {
                    if (!isVerifiedRevenueAvailable(data)) {
                        return (
                            <div className="dashboard-unavailable">
                                <BookOpen size={32} aria-hidden="true" />
                                <h3>Sales rankings unavailable</h3>
                                <p>
                                    Book rankings will become available
                                    after verified live payment
                                    integration is enabled.
                                </p>
                                <span>Test orders are excluded.</span>
                            </div>
                        )
                    }

                    const items = Array.isArray(data.items)
                        ? data.items
                        : []

                    if (!items.length) {
                        return (
                            <FeedbackState
                                type="empty"
                                title="No verified book sales"
                                compact
                            />
                        )
                    }

                    return (
                        <div className="dashboard-book-list">
                            {items.map((book, index) => (
                                <div
                                    className="dashboard-book-row"
                                    key={book.id}
                                >
                                    <div className="dashboard-rank">
                                        {index + 1}
                                    </div>

                                    <div className="dashboard-book-info">
                                        <strong>{book.title}</strong>
                                        <span>{book.author || '\u2014'}</span>
                                        <span>
                                            {formatCount(book.orderCount)}
                                            {' orders'}
                                        </span>
                                    </div>

                                    <div className="dashboard-book-stock">
                                        <strong>
                                            {formatCount(book.quantitySold)}
                                            {' sold'}
                                        </strong>
                                        <span>
                                            {formatMoney(
                                                book.grossItemValue,
                                                data.currency,
                                            )}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )
                }}
            </ResourceContent>
        </DashboardPanel>
    )
}

function BusinessSummary({
    title,
    icon: Icon,
    to,
    resource,
    getItems,
}) {
    return (
        <DashboardPanel
            title={
                <span className="dashboard-icon-title">
                    <Icon size={19} aria-hidden="true" />
                    {title}
                </span>
            }
            action={<DashboardLink to={to} />}
        >
            <ResourceContent resource={resource}>
                {(data) => (
                    <MetricList items={getItems(data)} />
                )}
            </ResourceContent>
        </DashboardPanel>
    )
}

function PaymentSummary({ resource }) {
    return (
        <DashboardPanel
            title="Payment activity"
            description="Live and sandbox records are reported separately"
            action={<DashboardLink to="/payments" />}
        >
            <ResourceContent resource={resource}>
                {(data) => (
                    <>
                        <div className="dashboard-payment-notice">
                            <AlertCircle size={18} aria-hidden="true" />
                            <span>
                                Payment record counts do not establish
                                verified settlement or actual revenue.
                            </span>
                        </div>

                        <div className="dashboard-payment-grid">
                            {[
                                {
                                    label: 'Live payment records',
                                    value: data.payments?.live,
                                },
                                {
                                    label: 'Sandbox payment records',
                                    value: data.payments?.sandbox,
                                },
                            ].map(({ label, value }) => (
                                <div
                                    className="dashboard-payment-group"
                                    key={label}
                                >
                                    <h3>{label}</h3>

                                    <MetricList
                                        items={[
                                            {
                                                label: 'Total',
                                                value: value?.total,
                                            },
                                            {
                                                label: 'Pending',
                                                value: value?.pending,
                                            },
                                            {
                                                label: 'Completed',
                                                value: value?.completed,
                                            },
                                            {
                                                label: 'Failed',
                                                value: value?.failed,
                                            },
                                            {
                                                label: 'Cancelled',
                                                value: value?.cancelled,
                                            },
                                            {
                                                label: 'Refunded',
                                                value: value?.refunded,
                                            },
                                        ]}
                                    />
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </ResourceContent>
        </DashboardPanel>
    )
}

export default function DashboardPage() {
    const dashboard = useDashboard()

    const {
        overview,
        sales,
        recentOrders,
        topBooks,
        alerts,
        period,
        threshold,
        loading,
        hasErrors,
    } = dashboard

    const revenue = overview.data?.revenue

    return (
        <div className="dashboard-page">
            <PageHeader
                title="Dashboard"
                description="Monitor business activity and essential operations."
                actions={
                    <Button
                        variant="outline"
                        icon={RefreshCw}
                        disabled={loading}
                        onClick={dashboard.refresh}
                    >
                        {loading ? 'Refreshing...' : 'Refresh dashboard'}
                    </Button>
                }
            />

            <div className="dashboard-update-line">
                <span>
                    Business timezone: Africa/Nairobi
                </span>

                {overview.data?.generatedAt && (
                    <span>
                        Overview generated:{' '}
                        {formatDate(
                            overview.data.generatedAt,
                            true,
                        )}
                    </span>
                )}
            </div>

            {hasErrors && (
                <div
                    className="dashboard-notice dashboard-notice-error"
                    role="alert"
                >
                    <AlertCircle size={20} aria-hidden="true" />

                    <div>
                        <strong>Some information could not be loaded.</strong>
                        <p>
                            Available sections remain visible.
                            Retry the affected sections or refresh the dashboard.
                        </p>
                    </div>
                </div>
            )}

            {overview.error && (
                <FeedbackState
                    type="error"
                    title="Business overview unavailable"
                    description={overview.error}
                    onRetry={overview.retry}
                    compact
                />
            )}

            {revenue && !isVerifiedRevenueAvailable(revenue) && (
                <div className="dashboard-notice">
                    <AlertCircle size={21} aria-hidden="true" />

                    <div>
                        <strong>Live payment reporting is not enabled.</strong>
                        <p>
                            Revenue and bestselling-book statistics
                            are unavailable. Sandbox payment activity
                            is not counted as actual business revenue.
                        </p>
                    </div>
                </div>
            )}

            <OverviewCards resource={overview} />

            <div className="dashboard-grid dashboard-grid-main">
                <SalesPanel
                    resource={sales}
                    period={period}
                    onPeriodChange={dashboard.setPeriod}
                />

                <OrderStatusPanel resource={overview} />
            </div>

            <div className="dashboard-grid">
                <OperationalAlerts resource={alerts} />

                <InventoryPanel
                    resource={alerts}
                    threshold={threshold}
                    onThresholdChange={dashboard.setThreshold}
                />
            </div>

            <RecentOrdersPanel resource={recentOrders} />

            <div className="dashboard-grid">
                <TopBooksPanel resource={topBooks} />

                <BusinessSummary
                    title="Book catalogue"
                    icon={BookOpen}
                    to="/books"
                    resource={overview}
                    getItems={(data) => [
                        { label: 'Total books', value: data.books?.total },
                        { label: 'Published', value: data.books?.published },
                        { label: 'Drafts', value: data.books?.draft },
                        { label: 'Archived', value: data.books?.archived },
                        {
                            label: 'Available units',
                            value: data.books?.availableUnits,
                        },
                        {
                            label: 'Low stock',
                            value: data.books?.lowStock,
                            tone: 'warning',
                        },
                        {
                            label: 'Out of stock',
                            value: data.books?.outOfStock,
                            tone: 'danger',
                        },
                    ]}
                />
            </div>

            <div className="dashboard-grid dashboard-grid-summary">
                <BusinessSummary
                    title="Customers"
                    icon={Users}
                    to="/customers"
                    resource={overview}
                    getItems={(data) => [
                        { label: 'Total customers', value: data.customers?.total },
                        { label: 'Active', value: data.customers?.active },
                        { label: 'Suspended', value: data.customers?.suspended },
                        { label: 'Inactive', value: data.customers?.inactive },
                        { label: 'New today', value: data.customers?.newToday },
                        {
                            label: 'New this month',
                            value: data.customers?.newThisMonth,
                        },
                    ]}
                />

                <BusinessSummary
                    title="Mental health programs"
                    icon={HeartHandshake}
                    to="/programs"
                    resource={overview}
                    getItems={(data) => [
                        { label: 'Total programs', value: data.programs?.total },
                        { label: 'Published', value: data.programs?.published },
                        {
                            label: 'Marked registration open',
                            value: data.programs?.registrationOpen,
                        },
                        { label: 'Coming soon', value: data.programs?.comingSoon },
                        { label: 'Completed', value: data.programs?.completed },
                    ]}
                />

                <BusinessSummary
                    title="Program registrations"
                    icon={HeartHandshake}
                    to="/program-registrations"
                    resource={overview}
                    getItems={(data) => [
                        { label: 'Total', value: data.registrations?.total },
                        {
                            label: 'Pending',
                            value: data.registrations?.pending,
                            tone: 'warning',
                        },
                        { label: 'Confirmed', value: data.registrations?.confirmed },
                        { label: 'Completed', value: data.registrations?.completed },
                        { label: 'Cancelled', value: data.registrations?.cancelled },
                    ]}
                />

                <BusinessSummary
                    title="Customer support"
                    icon={Headphones}
                    to="/support"
                    resource={overview}
                    getItems={(data) => [
                        { label: 'Total messages', value: data.support?.total },
                        { label: 'New messages', value: data.support?.newMessages },
                        { label: 'Read messages', value: data.support?.readMessages },
                        { label: 'Resolved', value: data.support?.resolved },
                        {
                            label: 'Unresolved',
                            value: data.support?.unresolved,
                            tone: 'warning',
                        },
                    ]}
                />

                <BusinessSummary
                    title="Newsletter"
                    icon={Mail}
                    to="/newsletter"
                    resource={overview}
                    getItems={(data) => [
                        { label: 'Total records', value: data.newsletter?.total },
                        { label: 'Subscribed', value: data.newsletter?.subscribed },
                        {
                            label: 'Subscribed with recorded consent',
                            value: data.newsletter?.consentVerified,
                        },
                        { label: 'Pending', value: data.newsletter?.pending },
                        {
                            label: 'Unsubscribed',
                            value: data.newsletter?.unsubscribed,
                        },
                    ]}
                />

                <BusinessSummary
                    title="Revenue summary"
                    icon={Wallet}
                    to="/payments"
                    resource={overview}
                    getItems={(data) => [
                        {
                            label: 'Verified completed payments',
                            value: isVerifiedRevenueAvailable(data.revenue)
                                ? data.revenue.completedPayments
                                : null,
                        },
                    ]}
                />
            </div>

            <PaymentSummary resource={overview} />

            <footer className="dashboard-footer">
                Dashboard statistics are retrieved from the
                administration API. Independently retrieved
                sections may reflect slightly different times.
            </footer>
        </div>
    )
}