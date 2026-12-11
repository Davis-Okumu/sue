import { useState } from 'react'

import DataTable from '../../components/tables/DataTable.jsx'
import Pagination from '../../components/tables/Pagination.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'

import registrationsApi from './registrations.api.js'

import { useRegistrationResource } from './useRegistrations.js'

import {
    formatDate,
    formatMoney,
    formatLabel,
    errorMessage,
} from './registrations.utils.js'

import './RegistrationPayments.css'

const columns = [
    {
        key: 'paymentReference',
        label: 'Reference',
    },
    {
        key: 'method',
        label: 'Method',
        render: (row) => formatLabel(row.method),
    },
    {
        key: 'amount',
        label: 'Amount',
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
        render: (row) => row.isTest === true
            ? 'Sandbox'
            : 'Not verified',
    },
    {
        key: 'createdAt',
        label: 'Created',
        render: (row) => formatDate(row.createdAt),
    },
    {
        key: 'completedAt',
        label: 'Recorded completion',
        render: (row) => formatDate(row.completedAt),
    },
]

export default function RegistrationPayments({ registrationId }) {
    const [page, setPage] = useState(1)
    const [limit, setLimit] = useState(25)

    const resource = useRegistrationResource(
        `${registrationId}:${page}:${limit}`,
        (signal) => registrationsApi.payments(
            registrationId,
            page,
            limit,
            signal,
        ),
    )

    return (
        <section className="reg-payment-history">
            <h2>Payment history</h2>

            <p className="reg-notice">
                Sandbox and recorded payment outcomes are not proof of
                verified live settlement. Payment overrides and refunds
                are not available from this page.
            </p>

            <DataTable
                columns={columns}
                rows={resource.data?.items ?? []}
                loading={resource.loading}
                error={resource.error ? errorMessage(resource.error) : null}
                onRetry={resource.refresh}
                emptyTitle="No payment records"
                emptyDescription="No payment records are associated with this registration."
                caption="Registration payment history"
            />

            {resource.data && (
                <Pagination
                    page={page}
                    pageSize={limit}
                    totalItems={resource.data.pagination.total}
                    onPageChange={setPage}
                    onPageSizeChange={(value) => {
                        setLimit(Number(value))
                        setPage(1)
                    }}
                    disabled={resource.loading}
                />
            )}
        </section>
    )
}
