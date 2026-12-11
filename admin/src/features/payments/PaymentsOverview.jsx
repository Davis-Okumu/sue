import {
    CreditCard,
    Clock,
    CheckCircle,
    XCircle,
    RotateCcw,
    ShieldAlert,
} from 'lucide-react'

import StatCard from '../../components/common/StatCard.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'

import {
    formatPaymentCount,
    formatPaymentLabel,
    formatPaymentMoney,
} from './payments.utils.js'

import './PaymentsOverview.css'

export default function PaymentsOverview({ resource }) {
    const { data, loading, error, retry } = resource

    if (loading) {
        return (
            <FeedbackState
                type="loading"
                title="Loading payment overview"
            />
        )
    }

    if (error) {
        return (
            <FeedbackState
                type="error"
                title="Payment overview unavailable"
                description={error}
                onRetry={retry}
            />
        )
    }

    if (!data) return null

    const cards = [
        {
            label: 'Payment records',
            value: data.totalPayments,
            icon: CreditCard,
        },
        {
            label: 'Sandbox records',
            value: data.testPayments,
            icon: ShieldAlert,
        },
        {
            label: 'Pending records',
            value: data.pendingPayments,
            icon: Clock,
        },
        {
            label: 'Completed records',
            value: data.completedPaymentRecords,
            icon: CheckCircle,
        },
        {
            label: 'Failed records',
            value: data.failedPayments,
            icon: XCircle,
        },
        {
            label: 'Cancelled records',
            value: data.cancelledPayments,
            icon: XCircle,
        },
        {
            label: 'Refunded records',
            value: data.refundedPaymentRecords,
            icon: RotateCcw,
        },
        {
            label: 'Unexpected live records',
            value: data.unexpectedLiveRecords,
            icon: ShieldAlert,
        },
    ]

    return (
        <section className="payments-overview">
            <div className="payments-section-heading">
                <h2>Payment overview</h2>
                <p>
                    Overview totals use the selected currency and
                    payment creation dates only.
                </p>
            </div>

            <div className="payments-stat-grid">
                {cards.map((card) => (
                    <StatCard
                        key={card.label}
                        label={card.label}
                        value={formatPaymentCount(card.value)}
                        icon={card.icon}
                    />
                ))}
            </div>

            <div className="payments-financial-grid">
                <article className="payments-financial-card">
                    <span>Verified revenue</span>
                    <strong>Unavailable</strong>
                    <p>Live settlement integration is required.</p>
                </article>

                <article className="payments-financial-card">
                    <span>Verified refunds</span>
                    <strong>Unavailable</strong>
                    <p>Provider refund integration is required.</p>
                </article>
            </div>

            <section className="payments-panel">
                <div className="payments-section-heading">
                    <h2>Recorded payment amounts</h2>
                    <p>
                        Grouped by currency, method, environment and
                        status. These amounts are not verified revenue.
                    </p>
                </div>

                {data.amountsByCurrencyAndStatus.length === 0 ? (
                    <FeedbackState
                        type="empty"
                        title="No payment amount groups"
                        description="No records match the overview period."
                        compact
                    />
                ) : (
                    <div className="payments-table-scroll">
                        <table className="payments-summary-table">
                            <thead>
                                <tr>
                                    <th>Currency</th>
                                    <th>Method</th>
                                    <th>Environment</th>
                                    <th>Status</th>
                                    <th>Records</th>
                                    <th>Recorded amount</th>
                                </tr>
                            </thead>

                            <tbody>
                                {data.amountsByCurrencyAndStatus.map(
                                    (group) => (
                                        <tr key={[
                                            group.currency,
                                            group.method,
                                            group.status,
                                            group.isTest,
                                        ].join(':')}>
                                            <td>{group.currency}</td>
                                            <td>
                                                {formatPaymentLabel(group.method)}
                                            </td>
                                            <td>
                                                {group.isTest === true
                                                    ? 'Sandbox'
                                                    : 'Unverified live'}
                                            </td>
                                            <td>
                                                {formatPaymentLabel(group.status)}
                                            </td>
                                            <td>
                                                {formatPaymentCount(group.count)}
                                            </td>
                                            <td>
                                                {formatPaymentMoney(
                                                    group.recordedAmount,
                                                    group.currency,
                                                )}
                                            </td>
                                        </tr>
                                    ),
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </section>
    )
}