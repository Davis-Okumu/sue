import StatusBadge from '../../components/common/StatusBadge.jsx'
import CustomerHistory from './CustomerHistory.jsx'

import {
    formatDate,
    formatMoney,
} from './customers.utils.js'

import './CustomerRegistrations.css'

const columns = [
    {
        key: 'registrationNumber',
        label: 'Registration number',
        render: (row) => <strong>{row.registrationNumber}</strong>,
    },
    {
        key: 'program',
        label: 'Program',
        render: (row) => (
            <div className="customer-registration-program">
                <strong>{row.program?.title ?? 'Unavailable'}</strong>
                <StatusBadge status={row.program?.status} />
            </div>
        ),
    },
    {
        key: 'status',
        label: 'Registration status',
        render: (row) => <StatusBadge status={row.status} />,
    },
    {
        key: 'paymentStatus',
        label: 'Payment status',
        render: (row) => <StatusBadge status={row.paymentStatus} />,
    },
    {
        key: 'amount',
        label: 'Recorded amount',
        render: (row) => formatMoney(row.amount, row.currency),
    },
    {
        key: 'registeredAt',
        label: 'Registered',
        render: (row) => formatDate(row.registeredAt),
    },
]

export default function CustomerRegistrations({ customerId }) {
    return (
        <div className="customer-registrations">
            <CustomerHistory
                customerId={customerId}
                type="registrations"
                columns={columns}
                title="Program registrations"
                description="Mental health program registrations associated with this account."
            />
        </div>
    )
}