import { useEffect } from 'react'

import {
    RefreshCw,
    Eye,
    ShieldAlert,
    ShoppingBag,
} from 'lucide-react'

import PageHeader from '../../components/common/PageHeader.jsx'
import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import DataTable from '../../components/tables/DataTable.jsx'
import Pagination from '../../components/tables/Pagination.jsx'

import OrdersOverview from './OrdersOverview.jsx'
import OrderFilters from './OrderFilters.jsx'
import OrderDetails from './OrderDetails.jsx'
import useOrders from './useOrders.js'

import {
    formatCount,
    formatMoney,
    formatDate,
    formatLabel,
    ORDER_STATUSES,
    ORDER_PAYMENT_STATUSES,
} from './orders.utils.js'

import './OrdersPage.css'

function OrderStatusSummary({ overview }) {
    if (!overview.data || overview.loading || overview.error) {
        return null
    }

    return (
        <div className="orders-status-summary">
            <section className="orders-status-panel">
                <h3>Order status breakdown</h3>

                <div className="orders-status-list">
                    {ORDER_STATUSES.map((status) => (
                        <div
                            key={status}
                            className="orders-status-row"
                        >
                            <StatusBadge status={status} />

                            <strong>
                                {formatCount(
                                    overview.data.statusCounts?.[status],
                                )}
                            </strong>
                        </div>
                    ))}
                </div>
            </section>

            <section className="orders-status-panel">
                <h3>Recorded payment statuses</h3>

                <div className="orders-status-list">
                    {ORDER_PAYMENT_STATUSES.map((status) => (
                        <div
                            key={status}
                            className="orders-status-row"
                        >
                            <span>{formatLabel(status)}</span>

                            <strong>
                                {formatCount(
                                    overview.data.paymentStatusCounts?.[status]
                                        ?? (
                                            overview.data.paymentStatusCounts
                                                ? 0
                                                : null
                                        ),
                                )}
                            </strong>
                        </div>
                    ))}
                </div>

                <p className="orders-muted-note">
                    These are stored order payment statuses,
                    not verified settlement figures.
                </p>
            </section>
        </div>
    )
}

export default function OrdersPage() {
    const orders = useOrders()

    const {
        filters,
        selectedId,
        overview,
        list,
        details,
        payments,
        inventory,
        applyFilters,
        resetFilters,
        setPage,
        setPageSize,
        selectOrder,
        closeOrder,
        refreshAll,
    } = orders

    useEffect(() => {
        document.title = 'Orders | SUE Administration'
    }, [])

    const pagination = list.data?.pagination

    const columns = [
        {
            key: 'orderNumber',
            label: 'Order',
            render: (order) => (
                <button
                    type="button"
                    className="orders-number-link"
                    onClick={() => selectOrder(order.id)}
                >
                    {order.orderNumber}
                </button>
            ),
        },
        {
            key: 'customer',
            label: 'Customer',
            render: (order) => (
                <div className="orders-customer-cell">
                    <strong>
                        {order.customer?.name || '—'}
                    </strong>

                    <span>
                        {order.customer?.email || '—'}
                    </span>

                    {order.isGuest === true && (
                        <small>Guest customer</small>
                    )}
                </div>
            ),
        },
        {
            key: 'createdAt',
            label: 'Date',
            render: (order) => formatDate(order.createdAt),
        },
        {
            key: 'status',
            label: 'Order status',
            render: (order) => (
                <StatusBadge status={order.status} />
            ),
        },
        {
            key: 'paymentStatus',
            label: 'Payment status',
            render: (order) => (
                <StatusBadge status={order.paymentStatus} />
            ),
        },
        {
            key: 'itemCount',
            label: 'Quantity',
            align: 'right',
            render: (order) => formatCount(order.itemCount),
        },
        {
            key: 'totalAmount',
            label: 'Total',
            align: 'right',
            render: (order) => (
                <span className="orders-money">
                    {formatMoney(order.totalAmount, order.currency)}
                </span>
            ),
        },
        {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (order) => (
                <Button
                    size="sm"
                    variant="secondary"
                    icon={Eye}
                    onClick={() => selectOrder(order.id)}
                    aria-label={`View order ${order.orderNumber}`}
                >
                    View
                </Button>
            ),
        },
    ]

    if (selectedId !== null) {
        return (
            <div className="orders-page">
                <PageHeader
                    title="Order details"
                    description="Review customer, payment, delivery and inventory records."
                />

                <OrderDetails
                    key={selectedId}
                    details={details}
                    payments={payments}
                    inventory={inventory}
                    onClose={closeOrder}
                    onRefresh={refreshAll}
                />
            </div>
        )
    }

    return (
        <div className="orders-page">
            <PageHeader
                title="Orders"
                description="Monitor customer orders, payment records and fulfilment information."
                actions={
                    <Button
                        variant="secondary"
                        icon={RefreshCw}
                        onClick={refreshAll}
                    >
                        Refresh
                    </Button>
                }
            />

            <div className="orders-capability-notice">
                <ShieldAlert size={21} aria-hidden="true" />

                <div>
                    <strong>Order management is currently read-only</strong>

                    <p>
                        Payment verification, order status changes,
                        cancellation and dispatch require additional
                        backend lifecycle integration.
                    </p>
                </div>
            </div>

            <OrdersOverview resource={overview} />

            <OrderStatusSummary overview={overview} />

            <section className="orders-list-panel">
                <div className="orders-list-heading">
                    <div className="orders-list-title">
                        <ShoppingBag size={19} aria-hidden="true" />

                        <div>
                            <h2>All orders</h2>

                            <p>
                                {pagination
                                    ? `${formatCount(pagination.total)} matching orders`
                                    : 'Search and review recorded orders'}
                            </p>
                        </div>
                    </div>
                </div>

                <OrderFilters
                    filters={filters}
                    onApply={applyFilters}
                    onReset={resetFilters}
                />

                <div className="orders-table-container">
                    <DataTable
                        columns={columns}
                        rows={list.data?.items ?? []}
                        loading={list.loading}
                        error={list.error}
                        onRetry={list.refresh}
                        caption="Customer orders"
                        emptyTitle="No matching orders"
                        emptyDescription="Try adjusting the selected filters."
                    />
                </div>

                {pagination && (
                    <div className="orders-pagination">
                        <Pagination
                            page={pagination.page}
                            pageSize={pagination.limit}
                            totalItems={pagination.total}
                            onPageChange={setPage}
                            onPageSizeChange={setPageSize}
                            pageSizeOptions={[10, 25, 50]}
                            disabled={list.loading}
                        />

                        {pagination.totalPages > 0 &&
                            filters.page > pagination.totalPages && (
                                <Button
                                    variant="secondary"
                                    onClick={() =>
                                        setPage(pagination.totalPages)
                                    }
                                >
                                    Return to last available page
                                </Button>
                            )}
                    </div>
                )}
            </section>
        </div>
    )
}
