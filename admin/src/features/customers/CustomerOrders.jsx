import StatusBadge from '../../components/common/StatusBadge.jsx'
import CustomerHistory from './CustomerHistory.jsx'

import {
    formatDate,
    formatMoney,
    formatCount,
} from './customers.utils.js'

import './CustomerOrders.css'

const columns = [
    {
        key: 'orderNumber',
        label: 'Order number',
        render: (row) => <strong>{row.orderNumber}</strong>,
    },
    {
        key: 'status',
        label: 'Order status',
        render: (row) => <StatusBadge status={row.status} />,
    },
    {
        key: 'paymentStatus',
        label: 'Payment status',
        render: (row) => <StatusBadge status={row.paymentStatus} />,
    },
    {
        key: 'itemCount',
        label: 'Item lines',
        render: (row) => formatCount(row.itemCount),
    },
    {
        key: 'totalAmount',
        label: 'Order total',
        render: (row) => formatMoney(row.totalAmount, row.currency),
    },
    {
        key: 'createdAt',
        label: 'Created',
        render: (row) => formatDate(row.createdAt),
    },
]

export default function CustomerOrders({ customerId }) {
    return (
        <div className="customer-orders">
            <CustomerHistory
                customerId={customerId}
                type="orders"
                columns={columns}
                title="Order history"
                description="Orders associated with this customer account."
                notice="Order totals represent recorded order values, not verified customer spending."
            />
        </div>
    )
}