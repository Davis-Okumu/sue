import {
    useRef,
    useState,
} from 'react'

import {
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    CircleAlert,
    Clock3,
    CreditCard,
    ExternalLink,
    Info,
    LoaderCircle,
    LockKeyhole,
    RefreshCw,
    ShieldCheck,
} from 'lucide-react'

import './CheckoutCard.css'
import './EditorialCommerce.css'

/* =========================================================
   DEFAULT CONTENT
   ========================================================= */

const DEFAULT_CONTENT = Object.freeze({
    heading: 'Pay by card',

    description:
        'Use a supported debit or credit card through a hosted payment provider.',

    submitLabel: 'Prepare test checkout',

    refreshLabel: 'Check payment status',

    backLabel: 'Back',

    showAmount: true,

    showSupportedCards: true,

    showSecurityNotice: true,

    showInstructions: true,

    showBackButton: true,

    showReference: true,
})

/* =========================================================
   HELPERS
   ========================================================= */

function normalizeText(value, fallback = '') {
    return typeof value === 'string'
        ? value.trim()
        : fallback
}

function normalizeMoney(value) {
    if (
        value === null ||
        value === undefined ||
        typeof value === 'boolean' ||
        typeof value === 'object' ||
        (
            typeof value === 'string' &&
            !value.trim()
        )
    ) {
        return null
    }

    const amount = Number(value)

    return Number.isFinite(amount) &&
        amount >= 0
        ? amount
        : null
}

function formatMoney(value, currency) {
    const amount = normalizeMoney(value)

    if (
        amount === null ||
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

/* =========================================================
   SUPPORTED CARD NETWORKS
   ========================================================= */

function SupportedCards({ networks }) {
    const cards = Array.isArray(networks)
        ? [...new Set(
            networks
                .filter(
                    (network) =>
                        typeof network === 'string'
                )
                .map(
                    (network) => network.trim()
                )
                .filter(Boolean)
        )]
        : []

    if (!cards.length) {
        return null
    }

    return (
        <section className="sue-card-networks">

            <span>Supported cards</span>

            <div className="sue-card-network-list">

                {cards.map((network) => (
                    <div
                        key={network}
                        className="sue-card-network"
                    >
                        <CreditCard
                            size={19}
                            aria-hidden="true"
                        />

                        <strong>{network}</strong>
                    </div>
                ))}

            </div>

        </section>
    )
}

/* =========================================================
   PAYMENT INSTRUCTIONS
   ========================================================= */

function CardInstructions() {
    return (
        <section className="sue-card-instructions">

            <h3>How hosted checkout works</h3>
            <ol className="sue-v2-payment-instruction-list">

                <li>
                <span>1</span>

                <p>
                    The backend prepares a payment
                    session for the confirmed order.
                </p>
                </li>

                <li>
                <span>2</span>

                <p>
                    Card information is handled by
                    the authorized payment provider,
                    not the SUE website.
                </p>
                </li>

                <li>
                <span>3</span>

                <p>
                    The backend verifies the payment
                    result before confirming the order.
                </p>
                </li>

            </ol>
        </section>
    )
}

/* =========================================================
   PAYMENT STATUS
   ========================================================= */

function CardStatus({
    payment,
    content,
    busy,
    disabled,
    onRefresh,
}) {
    const status = normalizeText(
        payment?.status,
        'unknown'
    ).toLowerCase()

    const failed = [
        'failed',
        'cancelled',
        'expired',
    ].includes(status)

    const StatusIcon = failed
        ? CircleAlert
        : Clock3

    return (
        <section
            className={[
                'sue-card-status',
                failed
                    ? 'sue-card-status--warning'
                    : '',
            ].filter(Boolean).join(' ')}
            aria-live="polite"
        >
            <div className="sue-card-status-icon">

                <StatusIcon
                    size={30}
                    strokeWidth={1.6}
                />

            </div>

            <h3>
                {failed
                    ? 'Payment requires attention'
                    : 'Payment verification pending'}
            </h3>

            <p>
                {failed
                    ? 'Check the current payment status before starting another session.'
                    : 'The order has not been confirmed as paid.'}
            </p>

            {content.showReference &&
                payment?.reference && (
                    <div className="sue-card-reference">

                        <span>Payment reference</span>

                        <strong>
                            {payment.reference}
                        </strong>

                    </div>
                )}

            {typeof onRefresh === 'function' && (
                <button
                    type="button"
                    className="sue-card-button sue-card-button--secondary"
                    disabled={disabled || busy}
                    onClick={onRefresh}
                >
                    {busy ? (
                        <LoaderCircle
                            size={17}
                            className="sue-card-spinner"
                        />
                    ) : (
                        <RefreshCw size={17} />
                    )}

                    {content.refreshLabel}

                </button>
            )}

        </section>
    )
}

/* =========================================================
   MAIN CARD PAYMENT COMPONENT
   ========================================================= */

export default function CheckoutCard({
    checkout,

    configuration,

    method,

    order: providedOrder,

    payment: providedPayment,

    content: providedContent,

    disabled = false,

    busy = false,

    error = null,

    sandboxMode = true,

    onPrepareSession,

    onRefreshPayment,

    onBack,

    className = '',
}) {
    const content = {
        ...DEFAULT_CONTENT,
        ...providedContent,
    }

    const order =
        providedOrder ??
        checkout?.order ??
        null

    const payment =
        providedPayment ??
        checkout?.payment ??
        null

    const [pending, setPending] =
        useState(false)

    const [localError, setLocalError] =
        useState('')

    const operationRef = useRef(false)

    const orderId = String(
        order?.publicId ??
        order?.id ??
        ''
    )

    const amount = normalizeMoney(
        order?.totals?.total ??
        order?.totals?.grandTotal
    )

    const currency = normalizeText(
        order?.totals?.currency ??
        order?.currency
    ).toUpperCase()

    const isBusy = busy || pending

    const sandboxAvailable =
        sandboxMode === true &&
        configuration?.sandboxEnabled === true &&
        configuration?.environment === 'sandbox'

    const methodEnabled =
        method?.enabled === true

    const hasValidOrder =
        Boolean(orderId) &&
        amount !== null &&
        amount > 0 &&
        /^[A-Z]{3}$/.test(currency)

    const paymentMatchesOrder =
        Boolean(payment?.id) &&
        Boolean(orderId) &&
        String(payment.orderId ?? '') === orderId &&
        normalizeMoney(payment.amount) === amount &&
        payment.currency === currency &&
        [
            'card',
            'card_gateway',
        ].includes(
            payment.method ??
            payment.provider
        )

    const canPrepareSession =
        !disabled &&
        !isBusy &&
        sandboxAvailable &&
        methodEnabled &&
        hasValidOrder &&
        order?.canPay === true &&
        order?.status === 'pending_payment' &&
        !payment &&
        typeof onPrepareSession === 'function'

    const displayedError =
        localError ||
        (
            typeof error === 'string'
                ? error
                : error
                    ? 'Unable to update the payment session.'
                    : ''
        )

    /* =====================================================
       SANDBOX ACTIONS
       ===================================================== */

    async function runAction(callback) {
        if (
            operationRef.current ||
            isBusy ||
            disabled ||
            !sandboxAvailable
        ) {
            return
        }

        operationRef.current = true

        setPending(true)
        setLocalError('')

        try {
            await callback()
        } catch {
            setLocalError(
                'Unable to complete the test request. Check the current session before trying again.'
            )
        } finally {
            operationRef.current = false
            setPending(false)
        }
    }

    async function handlePrepareSession() {
        if (!canPrepareSession) {
            return
        }

        await runAction(
            () => onPrepareSession({
                orderId,
                method: method.code,
                environment: 'sandbox',
                previewOnly: true,
            })
        )
    }

    async function handleRefresh() {
        if (
            !paymentMatchesOrder ||
            typeof onRefreshPayment !== 'function'
        ) {
            return
        }

        await runAction(
            () => onRefreshPayment({
                orderId,
                paymentId: payment.id,
            })
        )
    }

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <section
            className={[
                'sue-card-payment sue-v2-commerce sue-v2-card-payment',
                className,
            ].filter(Boolean).join(' ')}
            aria-busy={isBusy}
        >
            <header className="sue-card-header">

                <div>

                    <span className="sue-card-eyebrow">

                        <CreditCard size={15} />

                        Card payment

                    </span>

                    <h2>{content.heading}</h2>

                    <p>{content.description}</p>

                </div>

                <div className="sue-card-header-icon">

                    <CreditCard
                        size={32}
                        strokeWidth={1.5}
                    />

                </div>

            </header>

            <div className="sue-card-body">

                <div className="sue-card-notice">

                    <Info size={19} />

                    <div>

                        <strong>
                            Sandbox preview
                        </strong>

                        <p>
                            Do not enter real card
                            information. Live payments
                            are disabled during development.
                        </p>

                    </div>

                </div>

                {content.showAmount && (
                    <div className="sue-card-amount">

                        <div>

                            <span>Order amount</span>

                            {order?.orderNumber && (
                                <small>
                                    Order #{order.orderNumber}
                                </small>
                            )}

                        </div>

                        <strong>
                            {formatMoney(
                                amount,
                                currency
                            )}
                        </strong>

                    </div>
                )}

                {content.showSupportedCards && (
                    <SupportedCards
                        networks={method?.supportedNetworks}
                    />
                )}

                {!hasValidOrder && (
                    <div
                        className="sue-card-warning"
                        role="status"
                    >
                        <CircleAlert size={19} />

                        <p>
                            A confirmed order is required
                            before preparing checkout.
                        </p>

                    </div>
                )}

                {(
                    !sandboxAvailable ||
                    !methodEnabled
                ) && (
                        <div
                            className="sue-card-warning"
                            role="status"
                        >
                            <Info size={19} />

                            <p>
                                Card payment testing is
                                currently unavailable.
                            </p>

                        </div>
                    )}

                {displayedError && (
                    <div
                        className="sue-card-warning"
                        role="alert"
                    >
                        <CircleAlert size={19} />

                        <p>{displayedError}</p>

                    </div>
                )}

                {payment && !paymentMatchesOrder && (
                    <div
                        className="sue-card-warning"
                        role="alert"
                    >
                        <CircleAlert size={19} />

                        <p>
                            Payment information does not
                            match the current order.
                        </p>

                    </div>
                )}

                {paymentMatchesOrder ? (
                    <CardStatus
                        payment={payment}
                        content={content}
                        busy={isBusy}
                        disabled={
                            disabled ||
                            !sandboxAvailable
                        }
                        onRefresh={
                            typeof onRefreshPayment === 'function'
                                ? handleRefresh
                                : undefined
                        }
                    />
                ) : !payment && (
                    <>
                        <div className="sue-card-hosted">

                            <div className="sue-card-hosted-icon">

                                <LockKeyhole
                                    size={26}
                                    strokeWidth={1.6}
                                />

                            </div>

                            <h3>
                                Hosted card checkout
                            </h3>

                            <p>
                                Card details are not
                                collected or stored by
                                this interface.
                            </p>

                            <div className="sue-card-hosted-label">

                                <ExternalLink size={14} />

                                External payment provider

                            </div>

                        </div>

                        {content.showInstructions && (
                            <CardInstructions />
                        )}

                        <button
                            type="button"
                            className="sue-card-button sue-card-button--primary"
                            disabled={!canPrepareSession}
                            onClick={handlePrepareSession}
                        >
                            {pending ? (
                                <LoaderCircle
                                    size={18}
                                    className="sue-card-spinner"
                                />
                            ) : (
                                <LockKeyhole size={18} />
                            )}

                            {pending
                                ? 'Preparing test session...'
                                : content.submitLabel}

                            <ArrowRight size={18} />

                        </button>
                    </>
                )}

                {content.showSecurityNotice && (
                    <div className="sue-card-security">

                        <ShieldCheck size={22} />

                        <div>

                            <strong>
                                Protect your card information
                            </strong>

                            <p>
                                Never share your card PIN,
                                verification codes or
                                banking credentials with SUE.
                            </p>

                        </div>

                    </div>
                )}

                {content.showBackButton &&
                    typeof onBack === 'function' && (
                        <footer className="sue-card-footer">

                            <button
                                type="button"
                                disabled={
                                    isBusy ||
                                    Boolean(payment)
                                }
                                onClick={onBack}
                            >
                                <ArrowLeft size={17} />

                                {content.backLabel}

                            </button>

                        </footer>
                    )}

            </div>

        </section>
    )
}