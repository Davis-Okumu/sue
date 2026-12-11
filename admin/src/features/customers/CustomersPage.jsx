import { useState } from 'react'

import {
    RefreshCw,
    UserRound,
    Eye,
} from 'lucide-react'

import PageHeader from '../../components/common/PageHeader.jsx'
import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import DataTable from '../../components/tables/DataTable.jsx'
import Pagination from '../../components/tables/Pagination.jsx'

import CustomersOverview from './CustomersOverview.jsx'
import CustomerFilters from './CustomerFilters.jsx'
import CustomerDetails from './CustomerDetails.jsx'

import {
    useCustomers,
    useCustomersOverview,
} from './useCustomers.js'

import {
    DEFAULT_CUSTOMER_FILTERS,
    isCustomerId,
} from './customers.validation.js'

import {
    formatCount,
    formatDate,
} from './customers.utils.js'

import './CustomersPage.css'

function CustomerIdentity({ customer }) {
    return (
        <div className="customers-table-identity">
            <span className="customers-table-avatar">
                <UserRound size={18} aria-hidden="true" />
            </span>

            <div>
                <strong>{customer.fullName}</strong>
                <small>{customer.email}</small>
            </div>
        </div>
    )
}

export default function CustomersPage() {
    const [filters, setFilters] = useState({
        ...DEFAULT_CUSTOMER_FILTERS,
    })

    const [page, setPage] = useState(1)
    const [limit, setLimit] = useState(25)
    const [selectedId, setSelectedId] = useState(null)

    const overview = useCustomersOverview()
    const customers = useCustomers(filters, page, limit)

    function refresh() {
        overview.refresh()
        customers.refresh()
    }

    function applyFilters(nextFilters) {
        setFilters(nextFilters)
        setPage(1)
    }

    function resetFilters() {
        setFilters({ ...DEFAULT_CUSTOMER_FILTERS })
        setPage(1)
    }

    const columns = [
        {
            key: 'fullName',
            label: 'Customer',
            render: (row) => <CustomerIdentity customer={row} />,
        },
        {
            key: 'phone',
            label: 'Phone',
            render: (row) => row.phone || 'Not recorded',
        },
        {
            key: 'status',
            label: 'Account status',
            render: (row) => <StatusBadge status={row.status} />,
        },
        {
            key: 'emailVerified',
            label: 'Email verification',
            render: (row) => (
                <StatusBadge
                    status={row.emailVerified === true ? 'active' : 'pending'}
                    label={
                        row.emailVerified === true
                            ? 'Verified'
                            : row.emailVerified === false
                                ? 'Unverified'
                                : 'Unknown'
                    }
                />
            ),
        },
        {
            key: 'orderCount',
            label: 'Orders',
            align: 'right',
            render: (row) => formatCount(row.orderCount),
        },
        {
            key: 'registrationCount',
            label: 'Registrations',
            align: 'right',
            render: (row) => formatCount(row.registrationCount),
        },
        {
            key: 'createdAt',
            label: 'Registered',
            render: (row) => formatDate(row.createdAt),
        },
        {
            key: 'lastLoginAt',
            label: 'Last login',
            render: (row) => formatDate(row.lastLoginAt),
        },
        {
            key: 'actions',
            label: 'Actions',
            render: (row) => (
                <Button
                    size="sm"
                    variant="outline"
                    icon={Eye}
                    disabled={!isCustomerId(row.id)}
                    onClick={() => setSelectedId(row.id)}
                    aria-label={`View customer ${row.fullName}`}
                >
                    View
                </Button>
            ),
        },
    ]

    if (selectedId) {
        return (
            <main className="customers-page">
                <PageHeader
                    title="Customer details"
                    description="Review account information and customer activity."
                />

                <CustomerDetails
                    key={selectedId}
                    customerId={selectedId}
                    onBack={() => setSelectedId(null)}
                    onChanged={refresh}
                />
            </main>
        )
    }

    const pagination = customers.data?.pagination

    return (
        <main className="customers-page">
            <PageHeader
                title="Customers"
                description="Manage customer accounts, registrations and business activity."
                actions={
                    <Button
                        variant="outline"
                        icon={RefreshCw}
                        onClick={refresh}
                        disabled={overview.loading || customers.loading}
                    >
                        Refresh
                    </Button>
                }
            />

            <CustomersOverview resource={overview} />

            <section className="customers-directory">
                <header className="customers-directory-heading">
                    <div>
                        <h2>Customer directory</h2>
                        <p>Search and manage registered customer accounts.</p>
                    </div>

                    {pagination && (
                        <span className="customers-result-count">
                            {formatCount(pagination.total)} customers
                        </span>
                    )}
                </header>

                <CustomerFilters
                    filters={filters}
                    onApply={applyFilters}
                    onReset={resetFilters}
                />

                <div className="customers-table-container">
                    <DataTable
                        columns={columns}
                        rows={customers.data?.items ?? []}
                        rowKey="id"
                        loading={customers.loading}
                        error={customers.error}
                        onRetry={customers.refresh}
                        emptyTitle="No customers found"
                        emptyDescription="Try adjusting the search or account filters."
                        caption="Registered customers"
                    />
                </div>

                {pagination && (
                    <div className="customers-pagination">
                        <Pagination
                            page={page}
                            pageSize={limit}
                            totalItems={pagination.total}
                            onPageChange={setPage}
                            onPageSizeChange={(value) => {
                                setLimit(value)
                                setPage(1)
                            }}
                            disabled={customers.loading}
                        />

                        {page > Math.max(1, pagination.totalPages) && (
                            <Button
                                variant="outline"
                                onClick={() => setPage(1)}
                            >
                                Return to first page
                            </Button>
                        )}
                    </div>
                )}
            </section>
        </main>
    )
}