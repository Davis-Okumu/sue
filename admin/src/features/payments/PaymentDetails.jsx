import {
    ArrowLeft,
    RefreshCw,
    RotateCcw,
    ShieldAlert,
} from 'lucide-react'

import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'

import {
    formatPaymentLabel,
    formatPaymentMoney,
    formatPaymentDate,
} from './payments.utils.js'

import './PaymentDetails.css'

function DetailField({ label, children }) {
    return (
        <div className="payment-detail-field">
            <dt>{label}</dt>
            <dd>{children ?? 'Not recorded'}</dd>
        </div>
    )
}

function DetailSection({ title, children }) {
    return (
        <section className="payments-panel">
            <h2>{title}</h2>

            <dl className="payment-detail-grid">
                {children}
            </dl>
        </section>
    )
}

function MatchLabel({ value }) {
    if (value === true) return 'Matches'
    if (value === false) return 'Does not match'

    return 'Unavailable'
}

export default function PaymentDetails({
    resource,
    onBack,
}) {
    const { data, loading, error, retry } = resource

    return (
        <div className="payment-details">
            <div className="payment-details-toolbar">
                <Button
                    variant="secondary"
                    icon={ArrowLeft}
                    onClick={onBack}
                >
                    Back to payments
                </Button>

                <Button
                    variant="secondary"
                    icon={RefreshCw}
                    onClick={retry}
                    disabled={loading}
                >
                    Refresh details
                </Button>
            </div>

            {loading ? (
                <FeedbackState
                    type="loading"
                    title="Loading payment details"
                />
            ) : error ? (
                <FeedbackState
                    type="error"
                    title="Unable to load payment"
                    description={error}
                    onRetry={retry}
                />
            ) : data ? (
                <>
                    <div className="payment-detail-hero">
                        <div>
                            <span>Payment reference</span>
                            <h2>{data.paymentReference}</h2>
                            <p>
                                {formatPaymentMoney(
                                    data.amount,
                                    data.currency,
                                )}
                            </p>
                        </div>

                        <div className="payment-detail-badges">
                            <StatusBadge
                                status={data.status}
                                label={`${formatPaymentLabel(data.status)} record`}
                            />

                            <span className="payment-environment-label">
                                {data.isTest
                                    ? 'Sandbox'
                                    : 'Unverified live'}
                            </span>
                        </div>
                    </div>

                    <div className="payments-notice" role="note">
                        <ShieldAlert size={21} aria-hidden="true" />

                        <div>
                            <strong>Financial settlement not verified</strong>
                            <p>
                                This record does not establish that
                                real funds were transferred.
                            </p>
                        </div>
                    </div>

                    <DetailSection title="Payment information">
                        <DetailField label="Payment ID">
                            {data.id}
                        </DetailField>

                        <DetailField label="Reference">
                            {data.paymentReference}
                        </DetailField>

                        <DetailField label="Payment method">
                            {formatPaymentLabel(data.method)}
                        </DetailField>

                        <DetailField label="Recorded status">
                            {formatPaymentLabel(data.status)}
                        </DetailField>

                        <DetailField label="Recorded amount">
                            {formatPaymentMoney(
                                data.amount,
                                data.currency,
                            )}
                        </DetailField>

                        <DetailField label="Currency">
                            {data.currency}
                        </DetailField>

                        <DetailField label="Environment">
                            {data.isTest
                                ? 'Sandbox'
                                : 'Unverified live'}
                        </DetailField>

                        <DetailField label="Created at (EAT)">
                            {formatPaymentDate(data.createdAt)}
                        </DetailField>

                        <DetailField label="Updated at (EAT)">
                            {formatPaymentDate(data.updatedAt)}
                        </DetailField>

                        <DetailField label="Recorded completion (EAT)">
                            {formatPaymentDate(data.completedAt)}
                        </DetailField>
                    </DetailSection>

                    <DetailSection title="Customer information">
                        <DetailField label="Customer ID">
                            {data.customer?.id}
                        </DetailField>

                        <DetailField label="Customer name">
                            {data.customer?.name}
                        </DetailField>

                        <DetailField label="Customer email">
                            {data.customer?.email}
                        </DetailField>
                    </DetailSection>

                    <DetailSection title="Associated order or registration">
                        <DetailField label="Target type">
                            {formatPaymentLabel(data.target?.type)}
                        </DetailField>

                        <DetailField label="Target ID">
                            {data.target?.id}
                        </DetailField>

                        <DetailField label="Target reference">
                            {data.target?.reference}
                        </DetailField>

                        <DetailField label="Target status">
                            {formatPaymentLabel(data.target?.status)}
                        </DetailField>

                        <DetailField label="Target payment status">
                            {formatPaymentLabel(
                                data.target?.paymentStatus,
                            )}
                        </DetailField>

                        <DetailField label="Target amount">
                            {formatPaymentMoney(
                                data.target?.amount,
                                data.target?.currency,
                            )}
                        </DetailField>

                        <DetailField label="Target currency">
                            {data.target?.currency}
                        </DetailField>
                    </DetailSection>

                    <DetailSection title="Payment consistency">
                        <DetailField label="Amount comparison">
                            <MatchLabel
                                value={data.consistency?.amountMatches}
                            />
                        </DetailField>

                        <DetailField label="Currency comparison">
                            <MatchLabel
                                value={data.consistency?.currencyMatches}
                            />
                        </DetailField>

                        <DetailField label="Provider verification">
                            Not verified
                        </DetailField>

                        <DetailField label="Financial settlement">
                            Not verified
                        </DetailField>
                    </DetailSection>

                    {(
                        data.consistency?.amountMatches === false ||
                        data.consistency?.currencyMatches === false
                    ) && (
                        <div className="payments-notice" role="note">
                            <ShieldAlert size={20} aria-hidden="true" />

                            <div>
                                <strong>Payment consistency warning</strong>
                                <p>
                                    The recorded amount or currency
                                    differs from the associated target.
                                    No automatic correction was applied.
                                </p>
                            </div>
                        </div>
                    )}

                    <DetailSection title="Payment provider">
                        <DetailField label="Provider">
                            {data.providerInformation?.provider}
                        </DetailField>

                        <DetailField label="Provider reference">
                            {data.providerInformation?.providerReference}
                        </DetailField>

                        <DetailField label="Provider transaction ID">
                            {data.providerInformation?.transactionId}
                        </DetailField>

                        <DetailField label="Provider integration">
                            Unavailable
                        </DetailField>
                    </DetailSection>

                    <DetailSection title="Refund information">
                        <DetailField label="Recorded as refunded">
                            {data.refundInformation?.recordedAsRefunded
                                === true
                                ? 'Yes'
                                : data.refundInformation?.recordedAsRefunded
                                    === false
                                    ? 'No'
                                    : 'Unavailable'}
                        </DetailField>

                        <DetailField label="Verified provider refund">
                            Not verified
                        </DetailField>

                        <DetailField label="Refund history">
                            Unavailable
                        </DetailField>

                        <DetailField label="Refund execution">
                            Unavailable
                        </DetailField>
                    </DetailSection>

                    <DetailSection title="Reconciliation information">
                        <DetailField label="Last reconciled">
                            {formatPaymentDate(
                                data.reconciliationInformation
                                    ?.lastReconciledAt,
                            )}
                        </DetailField>

                        <DetailField label="Reconciliation history">
                            Unavailable
                        </DetailField>

                        <DetailField label="Live reconciliation">
                            Unavailable
                        </DetailField>
                    </DetailSection>

                    <section className="payments-panel">
                        <h2>Administrative actions</h2>

                        <p className="payment-action-description">
                            Financial operations remain disabled
                            until verified provider integration,
                            persistent idempotency and parent
                            settlement handling are implemented.
                        </p>

                        <div className="payment-disabled-actions">
                            <Button
                                variant="danger"
                                icon={RotateCcw}
                                disabled
                            >
                                Issue refund
                            </Button>

                            <Button
                                variant="secondary"
                                icon={RefreshCw}
                                disabled
                            >
                                Reconcile payment
                            </Button>
                        </div>
                    </section>
                </>
            ) : (
                <FeedbackState
                    type="empty"
                    title="No payment selected"
                />
            )}
        </div>
    )
}