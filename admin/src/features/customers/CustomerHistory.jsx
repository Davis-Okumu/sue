import { useState } from 'react'

import DataTable from '../../components/tables/DataTable.jsx'
import Pagination from '../../components/tables/Pagination.jsx'

import { useCustomerHistory } from './useCustomers.js'

import './CustomerHistory.css'

export default function CustomerHistory({
    customerId,
    type,
    columns,
    title,
    description,
    notice,
}) {
    const [page, setPage] = useState(1)
    const [limit, setLimit] = useState(25)

    const resource = useCustomerHistory(
        customerId,
        type,
        page,
        limit,
    )

    const pagination = resource.data?.pagination

    return (
        <section className="customer-history">
            <header className="customer-history-heading">
                <div>
                    <h3>{title}</h3>
                    <p>{description}</p>
                </div>

                <button
                    type="button"
                    className="customer-history-refresh"
                    onClick={resource.refresh}
                    disabled={resource.loading}
                >
                    Refresh
                </button>
            </header>

            {notice && (
                <div className="customer-history-notice">
                    {notice}
                </div>
            )}

            <DataTable
                columns={columns}
                rows={resource.data?.items ?? []}
                rowKey="id"
                loading={resource.loading}
                error={resource.error}
                onRetry={resource.refresh}
                emptyTitle="No records found"
                emptyDescription="There are no matching records on this page."
                caption={title}
            />

            {pagination && (
                <Pagination
                    page={page}
                    pageSize={limit}
                    totalItems={pagination.total}
                    onPageChange={setPage}
                    onPageSizeChange={(value) => {
                        setLimit(value)
                        setPage(1)
                    }}
                    disabled={resource.loading}
                />
            )}

            {pagination && page > Math.max(1, pagination.totalPages) && (
                <button type="button" onClick={() => setPage(1)}>
                    Return to first page
                </button>
            )}
        </section>
    )
}