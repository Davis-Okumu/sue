import {
    useId,
} from 'react'

import {
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    CircleAlert,
    Clock3,
    Info,
    LoaderCircle,
    LockKeyhole,
    Receipt,
    RefreshCw,
    ShieldCheck,
    Wallet,
    XCircle,
} from 'lucide-react'

import usePaymentStatus from '../../hooks/usePaymentStatus.js'

import './CheckoutPaymentStatus.css'
import './EditorialCommerce.css'

/* =========================================================
   DEFAULT CONTENT
   ========================================================= */

const DEFAULT_CONTENT = Object.freeze({
    heading: 'Payment status',

    description:
        'View the current verification status of your order payment.',

    refreshLabel: 'Check payment status',

    continueLabel: 'Continue',

    backLabel: 'Back',

    showOrderNumber: true,

    showPaymentReference: true,

    showPaymentMethod: true,

    showAmount: true,

    showLastChecked: true,

    showSecurityNotice: true,

    showBackButton: true,
})

/* =========================================================
   STATUS PRESENTATION
   ========================================================= */

const STATUS_PRESENTATION = Object.freeze({
    unpaid: {
        type: 'warning',
        icon: Wallet,
        title: 'Payment outstanding',
        description:
            'No verified payment has been recorded for this order.',
    },

    initiated: {
        type: 'pending',
        icon: Clock3,
        title: 'Payment initiated',
        description:
            'Waiting for the payment provider to report its result.',
    },

    pending: {
        type: 'pending',
        icon: Clock3,
        title: 'Awaiting confirmation',
        description:
            'The payment has not yet been verified.',
    },

    processing: {
        type: 'pending',
        icon: LoaderCircle,
        title: 'Processing payment',
        description:
            'The payment provider is processing the request.',
    },

    authorized: {
        type: 'pending',
        icon: ShieldCheck,
        title: 'Payment authorized',
        description:
            'Authorization has been reported, but final payment verification is still required.',
    },

    paid: {
        type: 'pending',
        icon: Clock3,
        title: 'Verification required',
        description:
            'A paid status has been reported, but final verification is incomplete.',
    },

    failed: {
        type: 'error',
        icon: XCircle,
        title: 'Payment unsuccessful',
        description:
            'The payment provider reported an unsuccessful transaction.',
    },

    cancelled: {
        type: 'error',
        icon: XCircle,
        title: 'Payment cancelled',
        description:
            'The payment request has been cancelled.',
    },

    expired: {
        type: 'warning',
        icon: Clock3,
        title: 'Payment request expired',
        description:
            'The previous payment session is no longer active.',
    },

    refunded: {
        type: 'info',
        icon: Receipt,
        title: 'Payment refunded',
        description:
            'The backend reports that the payment has been refunded.',
    },

    partially_refunded: {
        type: 'info',
        icon: Receipt,
        title: 'Partially refunded',
        description:
            'The backend reports a partial payment refund.',
    },

    unknown: {
        type: 'info',
        icon: Info,
        title: 'Payment status unavailable',
        description:
            'A verified payment status is not currently available.',
    },
})

/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function formatMoney(value, currency) {
    if (
        typeof value !== 'number' &&
        typeof value !== 'string'
    ) {
        return 'Not confirmed'
    }

    if (
        typeof value === 'string' &&
        !value.trim()
    ) {
        return 'Not confirmed'
    }

    const amount = Number(value)

    if (
        !Number.isFinite(amount) ||
        amount < 0 ||
        !/^[A-Z]{3}$/.test(currency ?? '')
    ) {
        return 'Not confirmed'
    }

    return new Intl.NumberFormat('en-KE', {
        style: 'currency',
        currency,
        maximumFractionDigits: 2,
    }).format(amount)
}

function formatDateTime(value) {
    if (!value) {
        return ''
    }

    const date = new Date(value)

    if (
        Number.isNaN(date.getTime())
    ) {
        return ''
    }

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

function getMethodLabel(method) {
    switch (method) {
        case 'mpesa':
            return 'M-Pesa'

        case 'card':
        case 'card_gateway':
            return 'Debit or credit card'

        case 'cash_on_delivery':
            return 'Cash on delivery'

        default:
            return 'Not specified'
    }
}

/* =========================================================
   RESOLVE CURRENT PRESENTATION
   ========================================================= */

function resolvePresentation(result) {
    if (!result.available) {
        return {
            type: 'info',
            icon: Info,
            title: 'Verification unavailable',
            description:
                'Payment verification is not enabled for this session.',
        }
    }

    if (result.isLoading && !result.payment) {
        return {
            type: 'pending',
            icon: LoaderCircle,
            title: 'Checking payment status',
            description:
                'Retrieving payment information from the backend.',
            animated: true,
        }
    }

    if (result.error) {
        return {
            type: 'warning',
            icon: CircleAlert,
            title: 'Unable to verify payment',
            description:
                'The current payment status could not be confirmed.',
        }
    }

    if (result.verified) {
        return {
            type: 'success',
            icon: CheckCircle2,
            title: 'Payment verified',
            description:
                'The backend has verified the payment record for this order.',
        }
    }

    if (result.timedOut) {
        return {
            type: 'warning',
            icon: Clock3,
            title: 'Confirmation taking longer than expected',
            description:
                'The verification period has ended. This does not mean the payment failed.',
        }
    }

    return Object.hasOwn(
        STATUS_PRESENTATION,
        result.status
    )
        ? STATUS_PRESENTATION[result.status]
        : STATUS_PRESENTATION.unknown
}

/* =========================================================
   STATUS HEADER
   ========================================================= */

function StatusHeader({
    content,
    headingId,
}) {
    return (
        <header className="sue-payment-status-header">

            <span className="sue-payment-status-eyebrow">

                <ShieldCheck
                    size={15}
                    aria-hidden="true"
                />

                Payment verification

            </span>

            <h2 id={headingId}>
                {content.heading}
            </h2>

            <p>{content.description}</p>

        </header>
    )
}

/* =========================================================
   STATUS INDICATOR
   ========================================================= */

function StatusIndicator({
    presentation,
    isPolling,
}) {
    const StatusIcon =
        presentation.icon

    return (
        <section
            className={[
                'sue-payment-status-indicator',
                `sue-payment-status-indicator--${presentation.type}`,
            ].join(' ')}
            aria-live="polite"
            aria-atomic="true"
        >
            <div className="sue-payment-status-icon">

                <StatusIcon
                    size={36}
                    strokeWidth={1.6}
                    aria-hidden="true"
                    className={
                        presentation.animated
                            ? 'sue-payment-status-spinner'
                            : undefined
                    }
                />

            </div>

            <h3>
                {presentation.title}
            </h3>

            <p>
                {presentation.description}
            </p>

            {isPolling && (
                <div className="sue-payment-status-polling">

                    <span
                        className="sue-payment-status-pulse"
                        aria-hidden="true"
                    />

                    Checking for updates

                </div>
            )}

        </section>
    )
}

/* =========================================================
   TRANSACTION DETAILS
   ========================================================= */

function TransactionDetails({
    content,
    order,
    payment,
    lastCheckedAt,
}) {
    const currency =
        payment?.currency ??
        order?.totals?.currency ??
        order?.currency

    const amount =
        payment?.amount ??
        order?.totals?.total ??
        order?.totals?.grandTotal

    const reference =
        payment?.reference ??
        payment?.transactionReference

    const method =
        payment?.method ??
        order?.paymentMethod

    const details = [
        {
            key: 'order',
            label: 'Order number',
            value: order?.orderNumber,
            visible: content.showOrderNumber,
        },

        {
            key: 'reference',
            label: 'Payment reference',
            value: reference,
            visible: content.showPaymentReference,
        },

        {
            key: 'method',
            label: 'Payment method',
            value: getMethodLabel(method),
            visible:
                content.showPaymentMethod &&
                Boolean(method),
        },

        {
            key: 'amount',
            label: 'Order amount',
            value: formatMoney(
                amount,
                currency
            ),
            visible: content.showAmount,
        },

        {
            key: 'checked',
            label: 'Last checked',
            value: formatDateTime(
                lastCheckedAt
            ),
            visible: content.showLastChecked,
        },
    ].filter(
        (item) =>
            item.visible &&
            item.value
    )

    if (!details.length) {
        return null
    }

    return (
        <section className="sue-payment-status-details">

            <div className="sue-payment-status-details-heading">

                <Receipt
                    size={19}
                    strokeWidth={1.7}
                    aria-hidden="true"
                />

                <h3>Transaction details</h3>

            </div>

            <dl>

                {details.map((item) => (
                    <div
                        key={item.key}
                        className="sue-payment-status-detail"
                    >
                        <dt>{item.label}</dt>

                        <dd>{item.value}</dd>

                    </div>
                ))}

            </dl>

        </section>
    )
}

/* =========================================================
   SECURITY NOTICE
   ========================================================= */

function SecurityNotice() {
    return (
        <div className="sue-payment-status-security">

            <LockKeyhole
                size={21}
                strokeWidth={1.7}
                aria-hidden="true"
            />

            <div>

                <strong>
                    Verified payment information
                </strong>

                <p>
                    Payment status is retrieved from
                    the backend. Never submit banking
                    credentials or verification codes
                    through this interface.
                </p>

            </div>

        </div>
    )
}

/* =========================================================
   MAIN COMPONENT
   ========================================================= */

export default function CheckoutPaymentStatus({
    checkout,

    configuration,

    order: providedOrder,

    payment: providedPayment,

    paymentId: providedPaymentId,

    content: providedContent,

    disabled = false,

    busy = false,

    sandboxMode = true,

    autoPoll = true,

    pollInterval = 5000,

    pollTimeout = 120000,

    onComplete,

    onBack,

    className = '',
}) {
    const content = {
        ...DEFAULT_CONTENT,
        ...providedContent,
    }

    const headingId = useId()

    const order =
        providedOrder ??
        checkout?.order ??
        null

    const initialPayment =
        providedPayment ??
        checkout?.payment ??
        null

    const paymentId =
        providedPaymentId ??
        initialPayment?.id ??
        initialPayment?.paymentId

    const orderId =
        order?.publicId ??
        order?.id

    const amount =
        order?.totals?.total ??
        order?.totals?.grandTotal

    const currency =
        order?.totals?.currency ??
        order?.currency

    const paymentConfiguration =
        configuration?.payments ??
        configuration ??
        {}

    const sandboxAuthorized =
        paymentConfiguration.sandboxEnabled === true &&
        paymentConfiguration.environment === 'sandbox'

    const result = usePaymentStatus({
        paymentId,
        orderId,
        amount,
        currency,

        enabled:
            !disabled &&
            Boolean(paymentId) &&
            Boolean(orderId),

        autoPoll,

        sandboxMode,

        sandboxAuthorized,

        pollInterval,

        pollTimeout,
    })

    const presentation =
        resolvePresentation(result)

    const isBusy =
        busy ||
        result.isLoading

    const canContinue =
        !disabled &&
        !isBusy &&
        sandboxMode === true &&
        sandboxAuthorized &&
        result.available &&
        !result.error &&
        !result.timedOut &&
        result.verified &&
        order?.paymentStatus === 'paid' &&
        typeof onComplete === 'function'

    const canRefresh =
        !disabled &&
        !isBusy &&
        result.available

    const canGoBack =
        !isBusy &&
        !result.isPolling &&
        !result.isPending &&
        !paymentId &&
        typeof onBack === 'function'

    /* =====================================================
       COMPLETION
       ===================================================== */

    function handleComplete() {
        if (!canContinue) {
            return
        }

        onComplete({
            orderId,
            paymentId:
                result.payment.id,
            payment:
                result.payment,
        })
    }

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <section
            className={[
                'sue-payment-status sue-v2-commerce sue-v2-payment-status',
                className,
            ].filter(Boolean).join(' ')}
            aria-labelledby={headingId}
            aria-busy={isBusy}
        >
            <StatusHeader
                content={content}
                headingId={headingId}
            />

            <div className="sue-payment-status-body">

                <div className="sue-payment-status-notice">

                    <Info
                        size={19}
                        aria-hidden="true"
                    />

                    <div>

                        <strong>
                            Sandbox verification
                        </strong>

                        <p>
                            This interface is restricted
                            to development and test
                            payment records.
                        </p>

                    </div>

                </div>

                <div className="sue-v2-payment-result" aria-label="Payment verification result">
                    <StatusIndicator
                        presentation={presentation}
                        isPolling={result.isPolling}
                    />
                </div>

                {result.error && (
                    <div
                        className="sue-payment-status-error"
                        role="alert"
                    >
                        <CircleAlert
                            size={19}
                            aria-hidden="true"
                        />

                        <p>{result.error}</p>

                    </div>
                )}

                {result.timedOut && (
                    <div
                        className="sue-payment-status-warning"
                        role="status"
                    >
                        <Clock3
                            size={19}
                            aria-hidden="true"
                        />

                        <p>
                            Check the existing payment
                            status before creating another
                            payment request.
                        </p>

                    </div>
                )}

                {result.verified &&
                    order?.paymentStatus !== 'paid' && (
                        <div
                            className="sue-payment-status-warning"
                            role="status"
                        >
                            <Info size={19} />

                            <p>
                                Payment verification is
                                complete, but the order
                                record still requires
                                synchronization.
                            </p>

                        </div>
                    )}

                <TransactionDetails
                    content={content}
                    order={order}
                    payment={result.payment}
                    lastCheckedAt={
                        result.lastCheckedAt
                    }
                />

                <div className="sue-payment-status-actions">

                    <button
                        type="button"
                        className="sue-payment-status-button sue-payment-status-button--secondary"
                        disabled={!canRefresh}
                        onClick={result.refresh}
                    >
                        {result.isLoading ? (
                            <LoaderCircle
                                size={18}
                                className="sue-payment-status-spinner"
                                aria-hidden="true"
                            />
                        ) : (
                            <RefreshCw
                                size={18}
                                aria-hidden="true"
                            />
                        )}

                        {content.refreshLabel}

                    </button>

                    {result.verified && (
                        <button
                            type="button"
                            className="sue-payment-status-button sue-payment-status-button--primary"
                            disabled={!canContinue}
                            onClick={handleComplete}
                        >
                            {content.continueLabel}

                            <ArrowRight
                                size={18}
                                aria-hidden="true"
                            />

                        </button>
                    )}

                </div>

                {content.showSecurityNotice && (
                    <SecurityNotice />
                )}

                {content.showBackButton &&
                    typeof onBack === 'function' && (
                        <footer className="sue-payment-status-footer">

                            <button
                                type="button"
                                disabled={!canGoBack}
                                onClick={onBack}
                            >
                                <ArrowLeft
                                    size={17}
                                    aria-hidden="true"
                                />

                                {content.backLabel}

                            </button>

                        </footer>
                    )}

            </div>

        </section>
    )
}