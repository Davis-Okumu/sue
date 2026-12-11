import { useEffect } from 'react'
import SandboxAttemptMonitor from './SandboxAttemptMonitor.jsx'

import {
    Eye,
    RefreshCw,
    ShieldAlert,
    CreditCard,
    RotateCcw,
} from 'lucide-react'

import PageHeader from '../../components/common/PageHeader.jsx'
import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import DataTable from '../../components/tables/DataTable.jsx'
import Pagination from '../../components/tables/Pagination.jsx'

import PaymentsOverview from './PaymentsOverview.jsx'
import PaymentFilters from './PaymentFilters.jsx'
import PaymentDetails from './PaymentDetails.jsx'
import usePayments from './usePayments.js'

import {
    formatPaymentLabel,
    formatPaymentMoney,
    formatPaymentDate,
    formatPaymentCount,
} from './payments.utils.js'

import './PaymentsPage.css'

export default function PaymentsPage() {
    const state = usePayments()

    const {
        filters,
        tab,
        page,
        limit,
        selectedId,
        overview,
        listing,
        details,
    } = state

    useEffect(() => {
        document.title = 'Payments & Refunds | SUE Administration'
    }, [])

    const refundsOnly = tab === 'refunds'

    const columns = [
        {
            key: 'paymentReference',
            label: 'Payment reference',
            render: (row) => (
                <div className="payment-table-primary">
                    <strong>{row.paymentReference}</strong>
                    <small>ID: {row.id}</small>
                </div>
            ),
        },
        {
            key: 'customer',
            label: 'Customer',
            render: (row) => (
                <div className="payment-table-primary">
                    <strong>
                        {row.customer?.name || 'Not recorded'}
                    </strong>
                    <small>{row.customer?.email || ''}</small>
                </div>
            ),
        },
        {
            key: 'target',
            label: 'Payment target',
            render: (row) => (
                <div className="payment-table-primary">
                    <strong>
                        {row.target?.reference || 'Not recorded'}
                    </strong>
                    <small>
                        {formatPaymentLabel(row.target?.type)}
                    </small>
                </div>
            ),
        },
        {
            key: 'method',
            label: 'Method',
            render: (row) => formatPaymentLabel(row.method),
        },
        {
            key: 'amount',
            label: 'Recorded amount',
            align: 'right',
            render: (row) => (
                <strong className="payment-table-amount">
                    {formatPaymentMoney(
                        row.amount,
                        row.currency,
                    )}
                </strong>
            ),
        },
        {
            key: 'status',
            label: 'Recorded status',
            render: (row) => (
                <StatusBadge
                    status={row.status}
                    label={formatPaymentLabel(row.status)}
                />
            ),
        },
        {
            key: 'environment',
            label: 'Environment',
            render: (row) => (
                <span className="payment-environment-label">
                    {row.isTest
                        ? 'Sandbox'
                        : 'Unverified live'}
                </span>
            ),
        },
        {
            key: 'createdAt',
            label: 'Created (EAT)',
            render: (row) => formatPaymentDate(row.createdAt),
        },
        {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            render: (row) => (
                <Button
                    size="sm"
                    variant="secondary"
                    icon={Eye}
                    onClick={() => state.selectPayment(row.id)}
                >
                    View
                </Button>
            ),
        },
    ]

    const total = listing.data?.pagination?.total
    const totalPages = listing.data?.pagination?.totalPages

    const pageOutsideRange =
        !listing.loading &&
        !listing.error &&
        Number.isSafeInteger(totalPages) &&
        page > Math.max(1, totalPages)

    return (
        <div className="payments-page">
            <PageHeader
                eyebrow="Commerce"
                title="Payments & Refunds"
                description={
                    selectedId
                        ? 'Review an individual payment record.'
                        : 'Monitor payment records and refund information.'
                }
                actions={
                    <Button
                        variant="secondary"
                        icon={RefreshCw}
                        onClick={state.refresh}
                        disabled={
                            selectedId
                                ? details.loading
                                : overview.loading && listing.loading
                        }
                    >
                        Refresh
                    </Button>
                }
            />

            {selectedId ? (
                <PaymentDetails
                    resource={details}
                    onBack={state.closePayment}
                />
            ) : (
                <>
                    <div className="payments-notice" role="note">
                        <ShieldAlert
                            size={22}
                            aria-hidden="true"
                        />

                        <div>
                            <strong>
                                Live payment operations are unavailable
                            </strong>

                            <p>
                                Sandbox records are not actual sales.
                                Verified revenue, financial refunds
                                and live reconciliation are not
                                currently supported.
                            </p>
                        </div>
                    </div>

                    <PaymentsOverview resource={overview} />

                    <SandboxAttemptMonitor />

                    <section className="payments-panel">
                        <div className="payments-section-heading">
                            <h2>Payment records</h2>
                            <p>
                                Search and review recorded transactions.
                            </p>
                        </div>

                        <div
                            className="payments-tabs"
                            role="group"
                            aria-label="Payment record views"
                        >
                            <button
                                type="button"
                                aria-pressed={!refundsOnly}
                                className={!refundsOnly
                                    ? 'payments-tab is-active'
                                    : 'payments-tab'}
                                onClick={() =>
                                    state.changeTab('payments')
                                }
                            >
                                <CreditCard size={17} />
                                All payments
                            </button>

                            <button
                                type="button"
                                aria-pressed={refundsOnly}
                                className={refundsOnly
                                    ? 'payments-tab is-active'
                                    : 'payments-tab'}
                                onClick={() =>
                                    state.changeTab('refunds')
                                }
                            >
                                <RotateCcw size={17} />
                                Refunded records
                            </button>
                        </div>

                        {refundsOnly && (
                            <p className="payments-refund-notice">
                                This view contains payment records
                                marked as refunded, not verified
                                financial refund transactions.
                                Provider refund history is unavailable.
                            </p>
                        )}

                        <PaymentFilters
                            filters={filters}
                            refundsOnly={refundsOnly}
                            onApply={state.applyFilters}
                        />
                    </section>

                    <section className="payments-panel">
                        <div className="payments-results-heading">
                            <h2>
                                {refundsOnly
                                    ? 'Refunded payment records'
                                    : 'All payment records'}
                            </h2>

                            {!listing.loading && !listing.error && (
                                <span>
                                    {formatPaymentCount(total)} records
                                </span>
                            )}
                        </div>

                        <DataTable
                            columns={columns}
                            rows={listing.data?.items ?? []}
                            rowKey="id"
                            loading={listing.loading}
                            error={listing.error}
                            onRetry={listing.retry}
                            emptyTitle={
                                refundsOnly
                                    ? 'No refunded payment records'
                                    : 'No payment records'
                            }
                            emptyDescription={
                                'No records match the selected filters.'
                            }
                            caption={
                                refundsOnly
                                    ? 'Refunded payment records'
                                    : 'Administration payment records'
                            }
                        />

                        {pageOutsideRange && (
                            <Button
                                variant="secondary"
                                onClick={() => state.changePage(
                                    Math.max(1, totalPages),
                                )}
                            >
                                Return to last available page
                            </Button>
                        )}

                        {!listing.loading &&
                            !listing.error &&
                            listing.data &&
                            !pageOutsideRange && (
                                <Pagination
                                    page={page}
                                    pageSize={limit}
                                    totalItems={total}
                                    onPageChange={state.changePage}
                                    onPageSizeChange={state.changeLimit}
                                    pageSizeOptions={[10, 25, 50, 100]}
                                />
                            )}
                    </section>
                </>
            )}
        </div>
    )
}