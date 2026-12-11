import { useCallback, useState } from 'react'
import DataTable from '../../components/tables/DataTable.jsx'
import Pagination from '../../components/tables/Pagination.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import { couponsApi } from './coupons.api.js'
import { useCouponResource } from './useCoupons.js'
import { formatDate, formatMoney } from './coupons.utils.js'
import './CouponOrderHistory.css'

export default function CouponOrderHistory({ couponId }) {
    const [filters, setFilters] = useState({
        page: 1,
        limit: 20,
    })

    const loader = useCallback(
        (signal) => couponsApi.orders(couponId, filters, signal),
        [couponId, filters],
    )

    const orders = useCouponResource(loader)

    const columns = [
        {
            key: 'orderNumber',
            label: 'Order number',
        },
        {
            key: 'subtotal',
            label: 'Subtotal',
            render: (row) => formatMoney(row.subtotal, row.currency),
        },
        {
            key: 'discountAmount',
            label: 'Discount',
            render: (row) => formatMoney(row.discountAmount, row.currency),
        },
        {
            key: 'totalAmount',
            label: 'Total',
            render: (row) => formatMoney(row.totalAmount, row.currency),
        },
        {
            key: 'status',
            label: 'Order status',
            render: (row) => <StatusBadge status={row.status} />,
        },
        {
            key: 'paymentStatus',
            label: 'Payment',
            render: (row) => <StatusBadge status={row.paymentStatus} />,
        },
        {
            key: 'createdAt',
            label: 'Date (EAT)',
            render: (row) => formatDate(row.createdAt),
        },
    ]

    return (
        <section className="coupon-panel coupon-order-history">
            <div className="coupon-panel-heading">
                <div>
                    <h2>Associated orders</h2>
                    <p>Orders linked to this promotional coupon.</p>
                </div>
            </div>

            <DataTable
                columns={columns}
                rows={orders.data?.items ?? []}
                loading={orders.loading}
                error={orders.error}
                onRetry={orders.refresh}
                emptyTitle="No associated orders"
                emptyDescription="Orders using this coupon will appear here."
            />

            {orders.data?.pagination && (
                <Pagination
                    page={filters.page}
                    pageSize={filters.limit}
                    totalItems={orders.data.pagination.total}
                    onPageChange={(page) =>
                        setFilters((value) => ({ ...value, page }))
                    }
                    onPageSizeChange={(limit) =>
                        setFilters({ page: 1, limit })
                    }
                />
            )}
        </section>
    )
}