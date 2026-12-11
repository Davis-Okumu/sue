import { useEffect, useState } from 'react'

import PageHeader from '../../components/common/PageHeader.jsx'
import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import DataTable from '../../components/tables/DataTable.jsx'
import Pagination from '../../components/tables/Pagination.jsx'

import RegistrationsOverview from './RegistrationsOverview.jsx'
import RegistrationFilters from './RegistrationFilters.jsx'
import RegistrationDetails from './RegistrationDetails.jsx'

import { DEFAULT_FILTERS } from './registrations.validation.js'
import { useRegistrations } from './useRegistrations.js'

import {
    formatDate,
    formatMoney,
    errorMessage,
} from './registrations.utils.js'

import './RegistrationsPage.css'

export default function RegistrationsPage() {
    const [filters, setFilters] = useState({ ...DEFAULT_FILTERS })
    const [selectedId, setSelectedId] = useState(null)

    const resources = useRegistrations(filters)

    const pagination = resources.list.data?.pagination

    useEffect(() => {
        if (!pagination) return

        const lastPage = Math.max(1, pagination.totalPages)

        if (filters.page > lastPage) {
            setFilters((current) => ({
                ...current,
                page: lastPage,
            }))
        }
    }, [pagination, filters.page])

    const columns = [
        {
            key: 'registrationNumber',
            label: 'Registration',
            render: (row) => (
                <div className="reg-table-primary">
                    <button
                        type="button"
                        className="reg-text-button"
                        onClick={() => setSelectedId(row.id)}
                    >
                        {row.registrationNumber}
                    </button>
                    <small>#{row.id}</small>
                </div>
            ),
        },
        {
            key: 'customer',
            label: 'Participant',
            render: (row) => (
                <div className="reg-table-primary">
                    <strong>{row.customer?.fullName ?? 'Unavailable'}</strong>
                    <small>{row.customer?.email}</small>
                </div>
            ),
        },
        {
            key: 'program',
            label: 'Program',
            render: (row) => row.program?.title ?? 'Unavailable',
        },
        {
            key: 'amount',
            label: 'Amount',
            render: (row) => formatMoney(row.amount, row.currency),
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
            key: 'registeredAt',
            label: 'Registered',
            render: (row) => formatDate(row.registeredAt),
        },
        {
            key: 'actions',
            label: 'Actions',
            render: (row) => (
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedId(row.id)}
                >
                    View
                </Button>
            ),
        },
    ]

    if (selectedId) {
        return (
            <div className="registrations-page">
                <RegistrationDetails
                    key={selectedId}
                    registrationId={selectedId}
                    onBack={() => {
                        setSelectedId(null)
                        resources.refresh()
                    }}
                    onChanged={resources.refresh}
                />
            </div>
        )
    }

    return (
        <div className="registrations-page">
            <PageHeader
                eyebrow="Programs"
                title="Program registrations"
                description="Review participants, registration activity and supported lifecycle operations."
                actions={
                    <Button
                        variant="outline"
                        onClick={resources.refresh}
                    >
                        Refresh
                    </Button>
                }
            />

            <RegistrationsOverview
                resource={resources.overview}
                scoped={Boolean(filters.programId)}
            />

            <RegistrationFilters
                filters={filters}
                onApply={setFilters}
            />

            <section className="reg-directory">
                <header className="reg-directory-header">
                    <div>
                        <h2>Registration directory</h2>
                        <p>Manage existing participant registrations.</p>
                    </div>

                    {pagination && (
                        <span>{pagination.total.toLocaleString('en-KE')} results</span>
                    )}
                </header>

                <DataTable
                    columns={columns}
                    rows={resources.list.data?.items ?? []}
                    loading={resources.list.loading}
                    error={
                        resources.list.error
                            ? errorMessage(resources.list.error)
                            : null
                    }
                    onRetry={resources.list.refresh}
                    emptyTitle="No registrations found"
                    emptyDescription="Try changing the current search or filters."
                    caption="Program registrations"
                />

                {pagination && (
                    <Pagination
                        page={filters.page}
                        pageSize={filters.limit}
                        totalItems={pagination.total}
                        onPageChange={(page) => {
                            setFilters((current) => ({
                                ...current,
                                page,
                            }))
                        }}
                        onPageSizeChange={(limit) => {
                            setFilters((current) => ({
                                ...current,
                                page: 1,
                                limit: Number(limit),
                            }))
                        }}
                        disabled={resources.list.loading}
                    />
                )}
            </section>
        </div>
    )
}
