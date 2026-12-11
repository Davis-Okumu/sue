import StatusBadge from '../../components/common/StatusBadge.jsx'
import CustomerHistory from './CustomerHistory.jsx'

import {
    formatDate,
    formatMoney,
    formatStatus,
} from './customers.utils.js'

import './CustomerPayments.css'

const columns = [
    {
        key: 'paymentReference',
        label: 'Payment reference',
        render: (row) => <strong>{row.paymentReference}</strong>,
    },
    {
        key: 'targetReference',
        label: 'Associated record',
        render: (row) => (
            <div className="customer-payment-target">
                <strong>{row.targetReference ?? 'Unavailable'}</strong>
                <small>{formatStatus(row.targetType)}</small>
            </div>
        ),
    },
    {
        key: 'method',
        label: 'Method',
        render: (row) => formatStatus(row.method),
    },
    {
        key: 'amount',
        label: 'Recorded amount',
        render: (row) => formatMoney(row.amount, row.currency),
    },
    {
        key: 'status',
        label: 'Recorded status',
        render: (row) => <StatusBadge status={row.status} />,
    },
    {
        key: 'isTest',
        label: 'Environment',
        render: (row) => (
            <span className="customer-payment-environment">
                {row.isTest === true
                    ? 'Sandbox'
                    : row.isTest === false
                        ? 'Non-test record'
                        : 'Unknown'}
            </span>
        ),
    },
    {
        key: 'settlementVerified',
        label: 'Settlement',
        render: () => 'Not verified',
    },
    {
        key: 'createdAt',
        label: 'Created',
        render: (row) => formatDate(row.createdAt),
    },
]

export default function CustomerPayments({ customerId }) {
    return (
        <div className="customer-payments">
            <CustomerHistory
                customerId={customerId}
                type="payments"
                columns={columns}
                title="Payment history"
                description="Payment records associated with customer orders and program registrations."
                notice="Verified financial settlement and lifetime spending are unavailable. Sandbox payments are not real transactions."
            />
        </div>
    )
}