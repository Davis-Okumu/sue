import {
    useEffect,
    useId,
    useRef,
    useState,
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
    RefreshCw,
    ShieldCheck,
    Smartphone,
    XCircle,
} from 'lucide-react'

import './CheckoutMpesa.css'
import './EditorialCommerce.css'

/* =========================================================
   DEFAULT CONTENT
   ========================================================= */

const DEFAULT_CONTENT = Object.freeze({
    heading: 'Pay with M-Pesa',

    description:
        'Complete your order using M-Pesa mobile payment.',

    phoneLabel: 'M-Pesa phone number',

    phonePlaceholder: '07XX XXX XXX',

    phoneDescription:
        'Enter the Kenyan mobile number associated with M-Pesa.',

    submitLabel: 'Request payment',

    backLabel: 'Back',

    refreshLabel: 'Check payment status',

    retryLabel: 'Try again',

    showInstructions: true,

    showSecurityNotice: true,

    showTransactionReference: true,

    showAmount: true,

    showBackButton: true,

    logoUrl: '/images/payments/mpesa.svg',
})

/* =========================================================
   PAYMENT STATUSES
   ========================================================= */

const PENDING_STATUSES = new Set([
    'initiated',
    'pending',
    'processing',
])

const FAILED_STATUSES = new Set([
    'failed',
    'cancelled',
    'expired',
])

/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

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

function normalizeCurrency(value) {
    const currency = normalizeText(value)
        .toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : null
}

function formatMoney(value, currency) {
    const amount = normalizeMoney(value)

    if (amount === null || !currency) {
        return 'Not confirmed'
    }

    return new Intl.NumberFormat('en-KE', {
        style: 'currency',
        currency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    }).format(amount)
}

function normalizeContent(content) {
    return {
        ...DEFAULT_CONTENT,
        ...(isObject(content) ? content : {}),
    }
}

/* =========================================================
   PHONE NUMBER NORMALIZATION
   ========================================================= */

function normalizePhoneNumber(value) {
    const input = normalizeText(value)

    if (
        !input ||
        !/^\+?[\d\s()-]+$/.test(input)
    ) {
        return ''
    }

    let phone = input.replace(
        /[\s()-]/g,
        ''
    )

    if (phone.startsWith('+')) {
        phone = phone.slice(1)
    }

    if (/^0[17]\d{8}$/.test(phone)) {
        phone = `254${phone.slice(1)}`
    } else if (/^[17]\d{8}$/.test(phone)) {
        phone = `254${phone}`
    }

    return /^254[17]\d{8}$/.test(phone)
        ? phone
        : ''
}

function formatPhoneNumber(value) {
    const phone = normalizePhoneNumber(value)

    return phone
        ? `0${phone.slice(3)}`
        : ''
}

/* =========================================================
   ORDER NORMALIZATION
   ========================================================= */

function normalizeOrder(order) {
    if (!isObject(order)) {
        return null
    }

    return {
        id: normalizeText(
            String(
                order.publicId ??
                order.id ??
                ''
            )
        ),

        orderNumber: normalizeText(
            order.orderNumber
        ),

        status: normalizeText(
            order.status
        ).toLowerCase(),

        paymentStatus: normalizeText(
            order.paymentStatus
        ).toLowerCase(),

        canPay: order.canPay === true,

        amount: normalizeMoney(
            order.totals?.total ??
            order.totals?.grandTotal
        ),

        currency: normalizeCurrency(
            order.totals?.currency ??
            order.currency
        ),
    }
}

/* =========================================================
   PAYMENT NORMALIZATION
   ========================================================= */

function normalizePayment(payment) {
    if (!isObject(payment)) {
        return null
    }

    return {
        id: normalizeText(
            String(
                payment.publicId ??
                payment.id ??
                payment.paymentId ??
                ''
            )
        ),

        orderId: normalizeText(
            String(payment.orderId ?? '')
        ),

        reference: normalizeText(
            payment.reference ??
            payment.paymentReference ??
            payment.transactionReference
        ),

        status: normalizeText(
            payment.status ??
            payment.paymentStatus,
            'unknown'
        ).toLowerCase(),

        provider: normalizeText(
            payment.provider ??
            payment.method
        ).toLowerCase(),

        amount: normalizeMoney(
            payment.amount
        ),

        currency: normalizeCurrency(
            payment.currency
        ),

        isMock: payment.isMock === true,

        canRetry: payment.canRetry === true,

        canRefresh: payment.canRefresh === true,

        verified: payment.verified === true,
    }
}

/* =========================================================
   M-PESA BRAND
   ========================================================= */

function MpesaBrand({ logoUrl }) {
    const [failedImage, setFailedImage] =
        useState('')

    const validLogo =
        typeof logoUrl === 'string' &&
        logoUrl.startsWith('/') &&
        !logoUrl.startsWith('//') &&
        !/[\\\u0000-\u0020]/.test(logoUrl)

    return (
        <div className="sue-mpesa-brand">

            {validLogo &&
                failedImage !== logoUrl ? (
                <img
                    src={logoUrl}
                    alt="M-Pesa"
                    onError={() =>
                        setFailedImage(logoUrl)
                    }
                />
            ) : (
                <div className="sue-mpesa-brand-fallback">

                    <Smartphone
                        size={25}
                        strokeWidth={1.8}
                        aria-hidden="true"
                    />

                    <strong>M-PESA</strong>

                </div>
            )}

        </div>
    )
}

/* =========================================================
   PAYMENT HEADER
   ========================================================= */

function PaymentHeader({ content }) {
    return (
        <header className="sue-mpesa-header">

            <div className="sue-mpesa-header-copy">

                <span className="sue-mpesa-eyebrow">

                    <Smartphone
                        size={15}
                        aria-hidden="true"
                    />

                    Mobile payment

                </span>

                <h2>{content.heading}</h2>

                <p>{content.description}</p>

            </div>

            <MpesaBrand
                logoUrl={content.logoUrl}
            />

        </header>
    )
}

/* =========================================================
   PAYMENT AMOUNT
   ========================================================= */

function PaymentAmount({ order }) {
    return (
        <section className="sue-mpesa-amount">

            <div className="sue-mpesa-amount-copy">

                <span>Order amount</span>

                {order?.orderNumber && (
                    <small>
                        Order #{order.orderNumber}
                    </small>
                )}

            </div>

            <strong>
                {formatMoney(
                    order?.amount,
                    order?.currency
                )}
            </strong>

        </section>
    )
}

/* =========================================================
   PAYMENT INSTRUCTIONS
   ========================================================= */

function PaymentInstructions() {
    return (
        <section className="sue-mpesa-instructions">

            <h3>About M-Pesa checkout</h3>
            <ol className="sue-v2-payment-instruction-list">

                <li className="sue-mpesa-instruction">

                <span>1</span>

                <p>
                    The payment request is associated
                    with the confirmed order.
                </p>

                </li>

                <li className="sue-mpesa-instruction">

                <span>2</span>

                <p>
                    M-Pesa handles payment authorization
                    outside the SUE website.
                </p>

                </li>

                <li className="sue-mpesa-instruction">

                <span>3</span>

                <p>
                    SUE waits for verified payment
                    confirmation from its backend.
                </p>

                </li>

            </ol>
        </section>
    )
}

/* =========================================================
   PAYMENT STATUS CONFIGURATION
   ========================================================= */

function getStatusContent(payment, confirmed) {
    if (confirmed) {
        return {
            type: 'success',
            icon: CheckCircle2,
            heading: 'Payment confirmed',
            description:
                'The backend has verified the payment for this order.',
        }
    }

    if (payment?.isMock) {
        return {
            type: 'info',
            icon: Info,
            heading: 'Development preview',
            description:
                'This is not a real payment confirmation.',
        }
    }

    switch (payment?.status) {
        case 'initiated':
        case 'pending':
        case 'processing':
            return {
                type: 'pending',
                icon: Clock3,
                heading: 'Awaiting confirmation',
                description:
                    'Payment confirmation has not yet been received.',
            }

        case 'paid':
        case 'completed':
        case 'successful':
            return {
                type: 'pending',
                icon: Clock3,
                heading: 'Verification required',
                description:
                    'The payment result must be verified by the backend.',
            }

        case 'failed':
            return {
                type: 'error',
                icon: XCircle,
                heading: 'Payment unsuccessful',
                description:
                    'The payment was not confirmed. Check its status before requesting another payment.',
            }

        case 'cancelled':
            return {
                type: 'error',
                icon: XCircle,
                heading: 'Payment cancelled',
                description:
                    'The payment request has been cancelled.',
            }

        case 'expired':
            return {
                type: 'warning',
                icon: Clock3,
                heading: 'Payment request expired',
                description:
                    'The previous payment request is no longer active.',
            }

        default:
            return {
                type: 'warning',
                icon: CircleAlert,
                heading: 'Payment status unavailable',
                description:
                    'Check the payment status before continuing.',
            }
    }
}

/* =========================================================
   PAYMENT STATUS
   ========================================================= */

function PaymentStatus({
    payment,
    confirmed,
    content,
    busy,
    disabled,
    onRefresh,
    onRetry,
    onComplete,
}) {
    const status = getStatusContent(
        payment,
        confirmed
    )

    const StatusIcon = status.icon

    const canRefresh =
        !confirmed &&
        !payment.isMock &&
        payment.canRefresh &&
        typeof onRefresh === 'function'

    const canRetry =
        !confirmed &&
        !payment.isMock &&
        payment.canRetry &&
        FAILED_STATUSES.has(payment.status) &&
        typeof onRetry === 'function'

    return (
        <section
            className={[
                'sue-mpesa-status',
                `sue-mpesa-status--${status.type}`,
            ].join(' ')}
            aria-live="polite"
        >
            <div className="sue-mpesa-status-icon">

                <StatusIcon
                    size={32}
                    strokeWidth={1.6}
                    aria-hidden="true"
                />

            </div>

            <h3>{status.heading}</h3>

            <p>{status.description}</p>

            {content.showTransactionReference &&
                payment.reference && (
                    <div className="sue-mpesa-reference">

                        <span>
                            Payment reference
                        </span>

                        <strong>
                            {payment.reference}
                        </strong>

                    </div>
                )}

            {(
                canRefresh ||
                canRetry ||
                (
                    confirmed &&
                    typeof onComplete === 'function'
                )
            ) && (
                    <div className="sue-mpesa-status-actions">

                        {canRefresh && (
                            <button
                                type="button"
                                className="sue-mpesa-button sue-mpesa-button--secondary"
                                disabled={disabled || busy}
                                onClick={onRefresh}
                            >
                                {busy ? (
                                    <LoaderCircle
                                        size={17}
                                        className="sue-mpesa-spinner"
                                    />
                                ) : (
                                    <RefreshCw size={17} />
                                )}

                                {content.refreshLabel}

                            </button>
                        )}

                        {canRetry && (
                            <button
                                type="button"
                                className="sue-mpesa-button sue-mpesa-button--primary"
                                disabled={disabled || busy}
                                onClick={onRetry}
                            >
                                {content.retryLabel}

                                <ArrowRight size={17} />

                            </button>
                        )}

                        {confirmed &&
                            typeof onComplete === 'function' && (
                                <button
                                    type="button"
                                    className="sue-mpesa-button sue-mpesa-button--primary"
                                    disabled={busy}
                                    onClick={onComplete}
                                >
                                    Continue

                                    <ArrowRight size={17} />

                                </button>
                            )}

                    </div>
                )}

        </section>
    )
}

/* =========================================================
   SECURITY NOTICE
   ========================================================= */

function SecurityNotice() {
    return (
        <div className="sue-mpesa-security">

            <ShieldCheck
                size={21}
                strokeWidth={1.7}
                aria-hidden="true"
            />

            <div>

                <strong>
                    Protect your payment information
                </strong>

                <p>
                    SUE will never ask you to enter
                    your M-Pesa PIN, verification codes
                    or account credentials on this website.
                </p>

            </div>

        </div>
    )
}

/* =========================================================
   MAIN M-PESA COMPONENT
   ========================================================= */

export default function CheckoutMpesa({
    checkout,
    configuration,

    customer: providedCustomer,

    order: providedOrder,

    payment: providedPayment,

    content: providedContent,

    disabled = false,

    busy = false,

    sandboxMode = true,

    error = null,

    onChange,

    onRequestPayment,

    onRefreshPayment,

    onRetryPayment,

    onComplete,

    onBack,

    className = '',
}) {
    const content = normalizeContent(
        providedContent
    )

    const customer =
        providedCustomer ??
        checkout?.customer ??
        null

    const order = normalizeOrder(
        providedOrder ??
        checkout?.order
    )

    const payment = normalizePayment(
        providedPayment ??
        checkout?.payment
    )

    const [phone, setPhone] = useState(
        () => formatPhoneNumber(
            checkout?.paymentPhone ??
            customer?.phone
        )
    )

    const [localError, setLocalError] =
        useState('')

    const [pendingAction, setPendingAction] =
        useState('')

    const mountedRef = useRef(false)

    const operationRef = useRef(false)

    const phoneId = useId()

    const descriptionId = useId()

    const errorId = useId()

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false
        }
    }, [])

    const paymentMethods = Array.isArray(
        configuration?.paymentMethods
    )
        ? configuration.paymentMethods
        : []

    const mpesaEnabled = paymentMethods.some(
        (method) => {
            if (!isObject(method)) {
                return false
            }

            const code = normalizeText(
                method.code ??
                method.id ??
                method.provider
            ).toLowerCase()

            return (
                code === 'mpesa' &&
                method.enabled === true
            )
        }
    )

    const isBusy =
        busy || Boolean(pendingAction)

    const hasValidOrder =
        Boolean(order?.id) &&
        order.amount !== null &&
        order.amount > 0 &&
        order.currency === 'KES'

    const paymentMatchesOrder =
        Boolean(payment?.id) &&
        Boolean(order?.id) &&
        payment.orderId === order.id &&
        payment.provider === 'mpesa' &&
        payment.amount === order.amount &&
        payment.currency === order.currency

    const paymentConfirmed =
        paymentMatchesOrder &&
        payment.isMock !== true &&
        payment.verified === true &&
        payment.status === 'paid' &&
        order.paymentStatus === 'paid'

    const paymentPending =
        Boolean(payment) &&
        PENDING_STATUSES.has(payment.status)

    const sandboxAvailable =
        sandboxMode === true &&
        configuration?.sandboxEnabled === true &&
        configuration?.environment === 'sandbox'

    const canRequestPayment =
        !disabled &&
        !isBusy &&
        sandboxAvailable &&
        mpesaEnabled &&
        hasValidOrder &&
        order.canPay &&
        order.status === 'pending_payment' &&
        !payment &&
        !paymentConfirmed &&
        typeof onRequestPayment === 'function'

    const displayedError =
        localError ||
        (
            typeof error === 'string'
                ? error
                : error
                    ? 'Unable to update payment information.'
                    : ''
        )

    /* =====================================================
       ASYNCHRONOUS ACTION HANDLER
       ===================================================== */

    async function runAction(action, callback) {
        if (
            operationRef.current ||
            isBusy ||
            disabled ||
            !sandboxAvailable ||
            typeof callback !== 'function'
        ) {
            return
        }

        operationRef.current = true

        setLocalError('')
        setPendingAction(action)

        try {
            await callback()
        } catch {
            if (mountedRef.current) {
                setLocalError(
                    'Unable to complete the request. Check the payment status before trying again.'
                )
            }
        } finally {
            operationRef.current = false

            if (mountedRef.current) {
                setPendingAction('')
            }
        }
    }

    /* =====================================================
       PAYMENT REQUEST
       ===================================================== */

    async function handleSubmit(event) {
        event.preventDefault()

        if (!canRequestPayment) {
            return
        }

        const normalizedPhone =
            normalizePhoneNumber(phone)

        if (!normalizedPhone) {
            setLocalError(
                'Enter a valid Kenyan mobile number.'
            )

            return
        }

        await runAction(
            'request',
            async () => {
                await onRequestPayment({
                    orderId: order.id,
                    provider: 'mpesa',
                    phone: normalizedPhone,
                    environment: 'sandbox',
                })
            }
        )
    }

    /* =====================================================
       PAYMENT STATUS REFRESH
       ===================================================== */

    async function handleRefresh() {
        if (
            !paymentMatchesOrder ||
            !payment.canRefresh ||
            paymentConfirmed
        ) {
            return
        }

        await runAction(
            'refresh',
            () => onRefreshPayment?.({
                orderId: order.id,
                paymentId: payment.id,
            })
        )
    }

    /* =====================================================
       PAYMENT RETRY
       ===================================================== */

    async function handleRetry() {
        if (
            !paymentMatchesOrder ||
            !payment.canRetry ||
            !FAILED_STATUSES.has(payment.status) ||
            !order.canPay ||
            order.status !== 'pending_payment'
        ) {
            return
        }

        await runAction(
            'retry',
            () => onRetryPayment?.({
                orderId: order.id,
                paymentId: payment.id,
            })
        )
    }

    /* =====================================================
       PAYMENT COMPLETION
       ===================================================== */

    function handleComplete() {
        if (
            !paymentConfirmed ||
            typeof onComplete !== 'function'
        ) {
            return
        }

        onComplete({
            orderId: order.id,
            paymentId: payment.id,
            paymentMethod: 'mpesa',
        })
    }

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <section
            className={[
                'sue-mpesa sue-v2-commerce sue-v2-mpesa',
                className,
            ].filter(Boolean).join(' ')}
            aria-busy={isBusy}
        >
            <PaymentHeader content={content} />

            <div className="sue-mpesa-body">

                <div className="sue-mpesa-environment">

                    <Info
                        size={18}
                        aria-hidden="true"
                    />

                    <div>

                        <strong>
                            Development environment
                        </strong>

                        <p>
                            This interface is restricted
                            to sandbox testing. No real
                            payment should be initiated.
                        </p>

                    </div>

                </div>

                {content.showAmount && (
                    <PaymentAmount order={order} />
                )}

                {!hasValidOrder && (
                    <div
                        className="sue-mpesa-notice"
                        role="status"
                    >
                        <CircleAlert
                            size={19}
                            aria-hidden="true"
                        />

                        <p>
                            A confirmed order is required
                            before payment can be requested.
                        </p>

                    </div>
                )}

                {(
                    !mpesaEnabled ||
                    !sandboxAvailable
                ) && (
                        <div
                            className="sue-mpesa-notice"
                            role="status"
                        >
                            <Info
                                size={19}
                                aria-hidden="true"
                            />

                            <p>
                                M-Pesa payment testing is
                                currently unavailable.
                            </p>

                        </div>
                    )}

                {payment && !paymentMatchesOrder && (
                    <div
                        className="sue-mpesa-error"
                        role="alert"
                    >
                        <CircleAlert size={19} />

                        <p>
                            The payment details could not
                            be matched to this order.
                            Payment actions have been disabled.
                        </p>

                    </div>
                )}

                {displayedError && (
                    <div
                        id={errorId}
                        className="sue-mpesa-error"
                        role="alert"
                    >
                        <CircleAlert
                            size={19}
                            aria-hidden="true"
                        />

                        <p>{displayedError}</p>

                    </div>
                )}

                {payment && paymentMatchesOrder ? (
                    <PaymentStatus
                        payment={payment}
                        confirmed={paymentConfirmed}
                        content={content}
                        busy={isBusy}
                        disabled={
                            disabled ||
                            !sandboxAvailable ||
                            !mpesaEnabled
                        }
                        onRefresh={
                            typeof onRefreshPayment === 'function'
                                ? handleRefresh
                                : undefined
                        }
                        onRetry={
                            typeof onRetryPayment === 'function'
                                ? handleRetry
                                : undefined
                        }
                        onComplete={handleComplete}
                    />
                ) : !payment && (
                    <form
                        className="sue-mpesa-form"
                        onSubmit={handleSubmit}
                        noValidate
                    >
                        <div className="sue-mpesa-field">

                            <label htmlFor={phoneId}>

                                {content.phoneLabel}

                                <span aria-hidden="true">
                                    *
                                </span>

                            </label>

                            <div className="sue-mpesa-phone-input">

                                <div className="sue-mpesa-phone-prefix">

                                    <Smartphone
                                        size={19}
                                        strokeWidth={1.7}
                                        aria-hidden="true"
                                    />

                                    <span>KE</span>

                                </div>

                                <input
                                    id={phoneId}
                                    type="tel"
                                    inputMode="tel"
                                    autoComplete="tel"
                                    value={phone}
                                    maxLength={24}
                                    required
                                    disabled={
                                        disabled ||
                                        isBusy
                                    }
                                    placeholder={
                                        content.phonePlaceholder
                                    }
                                    aria-describedby={
                                        displayedError
                                            ? `${descriptionId} ${errorId}`
                                            : descriptionId
                                    }
                                    onChange={(event) => {
                                        const value =
                                            event.target.value

                                        setPhone(value)
                                        setLocalError('')

                                        onChange?.({
                                            paymentPhone: value,
                                        })
                                    }}
                                />

                            </div>

                            <p
                                id={descriptionId}
                                className="sue-mpesa-field-description"
                            >
                                {content.phoneDescription}
                            </p>

                        </div>

                        {content.showInstructions && (
                            <PaymentInstructions />
                        )}

                        <div className="sue-mpesa-form-actions">

                            <button
                                type="submit"
                                className="sue-mpesa-button sue-mpesa-button--primary sue-mpesa-submit"
                                disabled={
                                    !canRequestPayment ||
                                    !phone.trim()
                                }
                            >
                                {pendingAction === 'request' ? (
                                    <>
                                        <LoaderCircle
                                            size={19}
                                            className="sue-mpesa-spinner"
                                        />

                                        Processing request...
                                    </>
                                ) : (
                                    <>
                                        <LockKeyhole
                                            size={18}
                                            aria-hidden="true"
                                        />

                                        {content.submitLabel}

                                        <ArrowRight
                                            size={18}
                                            className="sue-mpesa-submit-arrow"
                                            aria-hidden="true"
                                        />
                                    </>
                                )}

                            </button>

                        </div>

                    </form>
                )}

                {content.showSecurityNotice && (
                    <SecurityNotice />
                )}

                {content.showBackButton &&
                    typeof onBack === 'function' &&
                    !paymentConfirmed && (
                        <div className="sue-mpesa-footer">

                            <button
                                type="button"
                                className="sue-mpesa-back"
                                disabled={
                                    isBusy ||
                                    paymentPending ||
                                    Boolean(payment)
                                }
                                onClick={onBack}
                            >
                                <ArrowLeft size={17} />

                                {content.backLabel}

                            </button>

                        </div>
                    )}

            </div>

        </section>
    )
}