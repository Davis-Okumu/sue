import { useCallback, useState } from 'react'
import PageHeader from '../../components/common/PageHeader.jsx'
import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import DataTable from '../../components/tables/DataTable.jsx'
import Pagination from '../../components/tables/Pagination.jsx'
import CouponsOverview from './CouponsOverview.jsx'
import CouponFilters from './CouponFilters.jsx'
import CouponForm from './CouponForm.jsx'
import CouponDetails from './CouponDetails.jsx'
import { couponsApi } from './coupons.api.js'
import { useCouponResource } from './useCoupons.js'
import {
    DEFAULT_FILTERS,
    discountLabel,
    formatMoney,
    formatDate,
    titleCase,
} from './coupons.utils.js'
import './CouponsPage.css'

export default function CouponsPage() {
    const [filters, setFilters] = useState({ ...DEFAULT_FILTERS })
    const [creating, setCreating] = useState(false)
    const [selected, setSelected] = useState(null)

    const overviewLoader = useCallback(
        (signal) => couponsApi.overview(signal),
        [],
    )

    const listLoader = useCallback(
        (signal) => couponsApi.list(filters, signal),
        [filters],
    )

    const overview = useCouponResource(overviewLoader)

    const coupons = useCouponResource(
        listLoader,
        !creating && !selected,
    )

    function refresh() {
        overview.refresh()
        coupons.refresh()
    }

    const columns = [
        {
            key: 'code',
            label: 'Coupon',
            render: (row) => (
                <div className="coupon-table-code">
                    <strong>{row.code}</strong>
                    <small>{row.description || 'No description'}</small>
                </div>
            ),
        },
        {
            key: 'discountValue',
            label: 'Discount',
            render: discountLabel,
        },
        {
            key: 'minimumOrderAmount',
            label: 'Minimum order',
            render: (row) => formatMoney(row.minimumOrderAmount),
        },
        {
            key: 'usedCount',
            label: 'Usage',
            render: (row) =>
                `${row.usedCount} / ${row.usageLimit ?? 'Unlimited'}`,
        },
        {
            key: 'effectiveStatus',
            label: 'Status',
            render: (row) => (
                <StatusBadge
                    status={row.effectiveStatus}
                    label={titleCase(row.effectiveStatus)}
                />
            ),
        },
        {
            key: 'expiresAt',
            label: 'Expires (EAT)',
            render: (row) => formatDate(row.expiresAt),
        },
        {
            key: 'actions',
            label: 'Actions',
            render: (row) => (
                <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelected(row.id)}
                >
                    Manage
                </Button>
            ),
        },
    ]

    return (
        <div className="coupons-page">
            <PageHeader
                eyebrow="Marketing management"
                title="Coupons"
                description="Manage promotional discounts, usage limits and coupon availability."
                actions={
                    !creating && !selected && (
                        <Button variant="secondary" onClick={refresh}>
                            Refresh
                        </Button>
                    )
                }
            />

            <CouponsOverview resource={overview} />

            {creating ? (
                <CouponForm
                    onClose={() => setCreating(false)}
                    onSaved={(coupon) => {
                        setCreating(false)
                        setSelected(coupon?.id ?? null)
                        refresh()
                    }}
                />
            ) : selected ? (
                <CouponDetails
                    key={selected}
                    id={selected}
                    onChanged={refresh}
                    onClose={() => {
                        setSelected(null)
                        refresh()
                    }}
                />
            ) : (
                <section className="coupon-panel">
                    <div className="coupon-panel-heading">
                        <div>
                            <h2>Coupon directory</h2>
                            <p>Review and manage promotional coupons.</p>
                        </div>

                        <Button onClick={() => setCreating(true)}>
                            Create coupon
                        </Button>
                    </div>

                    <CouponFilters
                        value={filters}
                        onChange={setFilters}
                    />

                    <DataTable
                        columns={columns}
                        rows={coupons.data?.items ?? []}
                        loading={coupons.loading}
                        error={coupons.error}
                        onRetry={coupons.refresh}
                        emptyTitle="No coupons found"
                        emptyDescription="Create a coupon or adjust your filters."
                    />

                    {coupons.data?.pagination && (
                        <>
                            {filters.page > Math.max(
                                1,
                                coupons.data.pagination.totalPages,
                            ) && (
                                <Button
                                    variant="secondary"
                                    onClick={() =>
                                        setFilters((value) => ({
                                            ...value,
                                            page: 1,
                                        }))
                                    }
                                >
                                    Return to first page
                                </Button>
                            )}

                            <Pagination
                                page={filters.page}
                                pageSize={filters.limit}
                                totalItems={coupons.data.pagination.total}
                                onPageChange={(page) =>
                                    setFilters((value) => ({
                                        ...value,
                                        page,
                                    }))
                                }
                                onPageSizeChange={(limit) =>
                                    setFilters((value) => ({
                                        ...value,
                                        limit,
                                        page: 1,
                                    }))
                                }
                            />
                        </>
                    )}
                </section>
            )}
        </div>
    )
}