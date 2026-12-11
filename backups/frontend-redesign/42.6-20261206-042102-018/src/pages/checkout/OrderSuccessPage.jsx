import {
    ordersConfig,
} from '../../config/env.js'

import {
    useEffect,
    useState,
} from 'react'

import {
    Link,
    useSearchParams,
} from 'react-router-dom'

import {
    ArrowRight,
    BookOpen,
    CheckCircle2,
    CircleAlert,
    Clock3,
    CreditCard,
    Headphones,
    Info,
    LoaderCircle,
    Mail,
    MapPin,
    Package,
    Receipt,
    RefreshCw,
    ShieldCheck,
    ShoppingBag,
    Truck,
} from 'lucide-react'

import {
    getOrderConfirmation,
    getOrderErrorMessage,
    getOrdersServiceStatus,
} from '../../services/orders.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import {
    useOptionalAuth,
} from '../../hooks/useAuth.js'

import './OrderSuccessPage.css'
import '../../components/checkout/EditorialCommerce.css'

/* =========================================================
   DEFAULT CONTENT
   ========================================================= */

const DEFAULT_CONTENT = Object.freeze({
    eyebrow: 'Your SUE order',

    successHeading: 'Thank you for your order!',

    successDescription:
        'Your order has been confirmed. Thank you for choosing SUE as part of your reading and wellness journey.',

    pendingHeading: 'Your order has been received',

    pendingDescription:
        'Your order is awaiting payment confirmation. Check its status before submitting another payment.',

    unavailableHeading: 'Order confirmation unavailable',

    unavailableDescription:
        'We could not retrieve a confirmed order for this session.',

    failedHeading: 'Your order requires attention',

    failedDescription:
        'The current order or payment status requires further attention.',

    booksHeading: 'Your purchased books',

    summaryHeading: 'Order summary',

    deliveryHeading: 'Delivery information',

    nextStepsHeading: 'What happens next?',

    supportHeading: 'Need help with your order?',

    supportDescription:
        'Contact our support team for assistance with your order or delivery.',

    continueShoppingLabel: 'Continue shopping',

    viewOrdersLabel: 'View my orders',

    refreshLabel: 'Refresh order status',

    contactLabel: 'Contact support',

    booksPath: '/books',

    ordersPath: '/account/orders',

    supportPath: '/contact',

    showOrderItems: true,

    showOrderSummary: true,

    showDeliveryInformation: true,

    showPaymentInformation: true,

    showNextSteps: true,

    showSupport: true,

    showRefreshButton: true,
})

/* =========================================================
   ORDER STATUS CONFIGURATION
   ========================================================= */

const CONFIRMED_ORDER_STATUSES = new Set([
    'confirmed',
    'processing',
    'ready_for_pickup',
    'shipped',
    'delivered',
    'completed',
])

const ATTENTION_ORDER_STATUSES = new Set([
    'cancelled',
    'returned',
    'refunded',
])

const ATTENTION_PAYMENT_STATUSES = new Set([
    'failed',
    'cancelled',
    'expired',
    'refunded',
    'partially_refunded',
])

const PAYMENT_METHOD_LABELS = Object.freeze({
    mpesa: 'M-Pesa',
    card: 'Debit or credit card',
    card_gateway: 'Debit or credit card',
    cash_on_delivery: 'Cash on delivery',
})

/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function normalizeText(value, fallback = '') {
    return typeof value === 'string'
        ? value.trim() || fallback
        : fallback
}

function normalizeId(value) {
    if (
        typeof value !== 'string' &&
        typeof value !== 'number'
    ) {
        return ''
    }

    const id = String(value).trim()

    return /^[a-zA-Z0-9_-]{1,128}$/.test(id)
        ? id
        : ''
}

function normalizeStatus(value) {
    return normalizeText(
        value,
        'unknown'
    ).toLowerCase()
}

function normalizeCurrency(value) {
    const currency = normalizeText(
        value
    ).toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : ''
}

function normalizeAmount(value) {
    if (
        typeof value !== 'number' &&
        typeof value !== 'string'
    ) {
        return null
    }

    if (
        typeof value === 'string' &&
        !value.trim()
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
    const amount = normalizeAmount(value)

    const currencyCode =
        normalizeCurrency(currency)

    if (
        amount === null ||
        !currencyCode
    ) {
        return 'Not available'
    }

    return new Intl.NumberFormat('en-KE', {
        style: 'currency',
        currency: currencyCode,
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    }).format(amount)
}

function formatDate(value) {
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
        dateStyle: 'long',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

function formatStatus(value) {
    return normalizeStatus(value)
        .replace(/_/g, ' ')
        .replace(
            /\b\w/g,
            (letter) => letter.toUpperCase()
        )
}

function normalizeInternalPath(
    value,
    fallback
) {
    const path = normalizeText(value)

    if (
        !path.startsWith('/') ||
        path.startsWith('//') ||
        path.includes('\\') ||
        /[\u0000-\u001f\u007f]/.test(path)
    ) {
        return fallback
    }

    return path
}

function normalizeImage(value) {
    const image = normalizeText(value)

    if (
        image.startsWith('/') &&
        !image.startsWith('//') &&
        !image.includes('\\')
    ) {
        return image
    }

    try {
        const url = new URL(image)

        if (
            url.protocol === 'https:' &&
            !url.username &&
            !url.password
        ) {
            return url.href
        }
    } catch {
        return ''
    }

    return ''
}

function getPaymentMethodLabel(method) {
    const code = normalizeStatus(method)

    return Object.hasOwn(
        PAYMENT_METHOD_LABELS,
        code
    )
        ? PAYMENT_METHOD_LABELS[code]
        : 'Not specified'
}

/* =========================================================
   ORDER CONFIRMATION PRESENTATION
   ========================================================= */

function resolveOrderPresentation(
    order,
    content
) {
    const orderStatus = normalizeStatus(
        order?.status
    )

    const paymentStatus = normalizeStatus(
        order?.paymentStatus
    )

    if (
        ATTENTION_ORDER_STATUSES.has(
            orderStatus
        ) ||
        ATTENTION_PAYMENT_STATUSES.has(
            paymentStatus
        )
    ) {
        return {
            type: 'attention',
            icon: CircleAlert,
            heading: content.failedHeading,
            description:
                content.failedDescription,
        }
    }

    if (
        CONFIRMED_ORDER_STATUSES.has(
            orderStatus
        ) &&
        paymentStatus === 'paid'
    ) {
        return {
            type: 'success',
            icon: CheckCircle2,
            heading: content.successHeading,
            description:
                content.successDescription,
        }
    }

    return {
        type: 'pending',
        icon: Clock3,
        heading: content.pendingHeading,
        description:
            content.pendingDescription,
    }
}

/* =========================================================
   ORDER CONFIRMATION HOOK
   ========================================================= */

function useOrderConfirmation({
    orderId,
    enabled,
    identity,
}) {
    const requestKey = JSON.stringify([
        orderId,
        identity,
    ])

    const [requestVersion, setRequestVersion] =
        useState(0)

    const [state, setState] = useState({
        key: '',
        version: -1,
        status: 'idle',
        order: null,
        error: '',
    })

    useEffect(() => {
        if (!enabled || !orderId) {
            return undefined
        }

        const controller =
            new AbortController()

        let active = true

        async function loadConfirmation() {
            try {
                const response =
                    await getOrderConfirmation(
                        orderId,
                        {
                            signal:
                                controller.signal,
                        }
                    )

                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                const order =
                    response?.order ??
                    response

                const returnedOrderId =
                    normalizeId(
                        order?.id ??
                        order?.publicId
                    )

                if (
                    !order ||
                    returnedOrderId !== orderId ||
                    response?.isMock === true ||
                    order?.isMock === true ||
                    !normalizeText(
                        order?.orderNumber
                    )
                ) {
                    throw new Error(
                        'Invalid order confirmation'
                    )
                }

                setState({
                    key: requestKey,
                    version: requestVersion,
                    status: 'ready',
                    order,
                    error: '',
                })
            } catch (error) {
                if (
                    !active ||
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setState({
                    key: requestKey,
                    version: requestVersion,
                    status: 'error',
                    order: null,
                    error:
                        getOrderErrorMessage(error) ||
                        'Unable to retrieve your order confirmation.',
                })
            }
        }

        void loadConfirmation()

        return () => {
            active = false

            controller.abort()
        }
    }, [
        enabled,
        orderId,
        requestKey,
        requestVersion,
    ])

    function refresh() {
        if (!enabled || !orderId) {
            return
        }

        setRequestVersion(
            (previous) => previous + 1
        )
    }

    if (!enabled || !orderId) {
        return {
            status: 'unavailable',
            order: null,
            error: '',
            refresh,
        }
    }

    if (
        state.key !== requestKey ||
        state.version !== requestVersion
    ) {
        return {
            status: 'loading',
            order: null,
            error: '',
            refresh,
        }
    }

    return {
        ...state,
        refresh,
    }
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function ConfirmationLoading() {
    return (
        <section
            className="sue-order-success-state"
            role="status"
            aria-live="polite"
        >
            <div className="sue-order-success-state-icon">

                <LoaderCircle
                    size={36}
                    strokeWidth={1.6}
                    className="sue-order-success-spinner"
                    aria-hidden="true"
                />

            </div>

            <h1>Retrieving your order</h1>

            <p>
                Please wait while your order
                confirmation is retrieved.
            </p>

        </section>
    )
}

/* =========================================================
   UNAVAILABLE / ERROR STATE
   ========================================================= */

function ConfirmationUnavailable({
    content,
    error,
    canRetry,
    onRetry,
}) {
    return (
        <section className="sue-order-success-state">

            <div className="sue-order-success-state-icon">

                <Info
                    size={36}
                    strokeWidth={1.6}
                    aria-hidden="true"
                />

            </div>

            <h1>
                {content.unavailableHeading}
            </h1>

            <p>
                {content.unavailableDescription}
            </p>

            {error && (
                <div
                    className="sue-order-success-error"
                    role="alert"
                >
                    <CircleAlert size={19} />

                    <span>{error}</span>

                </div>
            )}

            <div className="sue-order-success-actions">

                {canRetry && (
                    <button
                        type="button"
                        className="sue-order-success-button sue-order-success-button--secondary"
                        onClick={onRetry}
                    >
                        <RefreshCw size={17} />

                        Try again

                    </button>
                )}

                <Link
                    to={content.booksPath}
                    className="sue-order-success-button sue-order-success-button--primary"
                >
                    Browse books

                    <ArrowRight size={17} />

                </Link>

            </div>

        </section>
    )
}

/* =========================================================
   CONFIRMATION HERO
   ========================================================= */

function ConfirmationHero({
    order,
    content,
    presentation,
}) {
    const StatusIcon =
        presentation.icon

    const orderDate = formatDate(
        order.createdAt
    )

    return (
        <section
            className={[
                'sue-order-success-hero',
                `sue-order-success-hero--${presentation.type}`,
            ].join(' ')}
            aria-live="polite"
        >
            <div className="sue-v2-confirmation-message">
            <div className="sue-order-success-hero-icon">

                <StatusIcon
                    size={48}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />

            </div>

            <span className="sue-order-success-eyebrow">

                {content.eyebrow}

            </span>

            <h1>{presentation.heading}</h1>

            <p>{presentation.description}</p>
            </div>

            <div className="sue-order-success-reference">

                <div>

                    <span>Order number</span>

                    <strong>
                        {order.orderNumber}
                    </strong>

                </div>

                {orderDate && (
                    <div>

                        <span>Order date</span>

                        <strong>
                            {orderDate}
                        </strong>

                    </div>
                )}

                <div>

                    <span>Order status</span>

                    <strong>
                        {formatStatus(order.status)}
                    </strong>

                </div>

            </div>

        </section>
    )
}

/* =========================================================
   SHARED PANEL HEADING
   ========================================================= */

function PanelHeading({
    icon: Icon,
    title,
    description,
}) {
    return (
        <header className="sue-order-success-panel-heading">

            <div className="sue-order-success-panel-icon">

                <Icon
                    size={21}
                    strokeWidth={1.7}
                    aria-hidden="true"
                />

            </div>

            <div>

                <h2>{title}</h2>

                {description && (
                    <p>{description}</p>
                )}

            </div>

        </header>
    )
}

/* =========================================================
   ORDER BOOK IMAGE
   ========================================================= */

function OrderBookImage({
    image,
    title,
}) {
    const source = normalizeImage(image)

    const [failedSource, setFailedSource] =
        useState('')

    if (
        !source ||
        failedSource === source
    ) {
        return (
            <div className="sue-order-success-book-placeholder">

                <BookOpen
                    size={25}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />

            </div>
        )
    }

    return (
        <img
            src={source}
            alt={title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() =>
                setFailedSource(source)
            }
        />
    )
}

/* =========================================================
   ORDER BOOK ITEM
   ========================================================= */

function OrderBookItem({
    item,
    currency,
}) {
    const title = normalizeText(
        item.title,
        'Book'
    )

    const quantity = Number(
        item.quantity
    )

    const validQuantity =
        Number.isInteger(quantity) &&
        quantity > 0

    const itemCurrency =
        normalizeCurrency(
            item.currency
        ) || currency

    const matchingCurrency =
        itemCurrency === currency

    return (
        <article className="sue-order-success-book">

            <div className="sue-order-success-book-image">

                <OrderBookImage
                    image={item.image}
                    title={title}
                />

            </div>

            <div className="sue-order-success-book-copy">

                <h3>{title}</h3>

                {item.author && (
                    <p>{item.author}</p>
                )}

                <div className="sue-order-success-book-meta">

                    {item.format && (
                        <span>
                            {item.format}
                        </span>
                    )}

                    {validQuantity && (
                        <span>
                            Qty: {quantity}
                        </span>
                    )}

                </div>

            </div>

            <div className="sue-order-success-book-price">

                <strong>
                    {matchingCurrency
                        ? formatMoney(
                            item.total,
                            itemCurrency
                        )
                        : 'Unavailable'}
                </strong>

                {validQuantity &&
                    quantity > 1 &&
                    matchingCurrency && (
                        <small>
                            {formatMoney(
                                item.unitPrice,
                                itemCurrency
                            )} each
                        </small>
                    )}

            </div>

        </article>
    )
}

/* =========================================================
   PURCHASED BOOKS
   ========================================================= */

function OrderItems({
    order,
    content,
}) {
    const items = Array.isArray(
        order.items
    )
        ? order.items.filter(
            (item) =>
                item &&
                typeof item === 'object'
        )
        : []

    const currency =
        normalizeCurrency(
            order.totals?.currency
        )

    return (
        <section className="sue-order-success-panel">

            <PanelHeading
                icon={ShoppingBag}
                title={content.booksHeading}
                description={
                    `${items.length} order line${items.length === 1 ? '' : 's'}`
                }
            />

            <div className="sue-order-success-book-list">

                {items.length > 0 ? (
                    items.map((item, index) => (
                        <OrderBookItem
                            key={
                                `${item.id ?? item.bookId ?? 'item'}-${index}`
                            }
                            item={item}
                            currency={currency}
                        />
                    ))
                ) : (
                    <div className="sue-order-success-empty">

                        Book information is
                        currently unavailable.

                    </div>
                )}

            </div>

        </section>
    )
}

/* =========================================================
   ORDER SUMMARY
   ========================================================= */

function OrderSummary({
    order,
    content,
}) {
    const totals = order.totals ?? {}

    const currency =
        normalizeCurrency(
            totals.currency
        )

    const rows = [
        {
            key: 'subtotal',
            label: 'Subtotal',
            value: totals.subtotal,
        },
        {
            key: 'delivery',
            label: 'Delivery fee',
            value: totals.deliveryFee,
        },
        {
            key: 'discount',
            label: 'Discount',
            value: totals.discount,
            discount: true,
        },
        {
            key: 'tax',
            label: 'Tax',
            value: totals.tax,
        },
    ]

    const total =
        totals.total ??
        totals.grandTotal

    return (
        <section className="sue-order-success-panel">

            <PanelHeading
                icon={Receipt}
                title={content.summaryHeading}
            />

            <div className="sue-order-success-panel-body">

                <dl className="sue-order-success-totals">

                    {rows.map((row) => {
                        const amount =
                            normalizeAmount(
                                row.value
                            )

                        return (
                            <div
                                key={row.key}
                                className={
                                    row.discount
                                        ? 'sue-order-success-total-row sue-order-success-total-row--discount'
                                        : 'sue-order-success-total-row'
                                }
                            >
                                <dt>{row.label}</dt>

                                <dd>
                                    {row.discount &&
                                        amount !== null &&
                                        amount > 0 &&
                                        currency
                                        ? '−'
                                        : ''}

                                    {formatMoney(
                                        amount,
                                        currency
                                    )}
                                </dd>

                            </div>
                        )
                    })}

                    <div className="sue-order-success-grand-total">

                        <dt>Order total</dt>

                        <dd>
                            {formatMoney(
                                total,
                                currency
                            )}
                        </dd>

                    </div>

                </dl>

                {content.showPaymentInformation && (
                    <div className="sue-order-success-payment">

                        <CreditCard
                            size={21}
                            strokeWidth={1.7}
                            aria-hidden="true"
                        />

                        <div>

                            <span>
                                Payment method
                            </span>

                            <strong>
                                {getPaymentMethodLabel(
                                    order.paymentMethod
                                )}
                            </strong>

                            <small>
                                Payment status: {
                                    formatStatus(
                                        order.paymentStatus
                                    )
                                }
                            </small>

                        </div>

                    </div>
                )}

            </div>

        </section>
    )
}

/* =========================================================
   DELIVERY INFORMATION
   ========================================================= */

function DeliveryInformation({
    order,
    content,
}) {
    const address =
        order.deliveryAddress ?? {}

    const deliveryMethod =
        order.deliveryMethod

    const deliveryMethodName =
        typeof deliveryMethod === 'string'
            ? deliveryMethod
            : deliveryMethod?.name

    const addressLines = [
        address.addressLine1,
        address.addressLine2,
        address.area,
        address.city,
        address.county,
        address.postalCode,
        address.country === 'KE'
            ? 'Kenya'
            : address.country,
    ].filter(
        (value) =>
            typeof value === 'string' &&
            value.trim()
    )

    const recipient = [
        address.firstName,
        address.lastName,
    ].filter(Boolean).join(' ')

    return (
        <section className="sue-order-success-panel">

            <PanelHeading
                icon={Truck}
                title={content.deliveryHeading}
            />

            <div className="sue-order-success-panel-body">

                <div className="sue-order-success-delivery-method">

                    <Package
                        size={22}
                        strokeWidth={1.7}
                        aria-hidden="true"
                    />

                    <div>

                        <span>
                            Delivery method
                        </span>

                        <strong>
                            {deliveryMethodName ||
                                'Not specified'}
                        </strong>

                        <small>
                            {formatStatus(
                                order.fulfilmentStatus
                            )}
                        </small>

                    </div>

                </div>

                {addressLines.length > 0 && (
                    <div className="sue-order-success-address">

                        <MapPin
                            size={21}
                            strokeWidth={1.7}
                            aria-hidden="true"
                        />

                        <div>

                            <h3>
                                Delivery address
                            </h3>

                            {recipient && (
                                <strong>
                                    {recipient}
                                </strong>
                            )}

                            <address>
                                {addressLines.map(
                                    (line, index) => (
                                        <span
                                            key={`${line}-${index}`}
                                        >
                                            {line}
                                        </span>
                                    )
                                )}
                            </address>

                        </div>

                    </div>
                )}

            </div>

        </section>
    )
}

/* =========================================================
   NEXT STEPS
   ========================================================= */

function OrderNextSteps({
    order,
    content,
    presentation,
}) {
    const confirmed =
        presentation.type === 'success'

    const steps = confirmed
        ? [
            {
                key: 'confirmation',
                icon: Receipt,
                title: 'Order confirmation',
                description:
                    'Your order has been recorded by SUE.',
            },
            {
                key: 'preparation',
                icon: Package,
                title: 'Order preparation',
                description:
                    'Your fulfilment status will be updated as your order progresses.',
            },
            {
                key: 'delivery',
                icon: Truck,
                title: 'Delivery or collection',
                description:
                    'Check your order history for available delivery or collection updates.',
            },
        ]
        : [
            {
                key: 'status',
                icon: Clock3,
                title: 'Check your order status',
                description:
                    'Refresh this page to retrieve the latest available order information.',
            },
            {
                key: 'support',
                icon: Headphones,
                title: 'Contact support if necessary',
                description:
                    'Provide your order reference when requesting assistance.',
            },
        ]

    return (
        <section className="sue-order-success-panel">

            <PanelHeading
                icon={Info}
                title={content.nextStepsHeading}
            />

            <div className="sue-order-success-next-steps">

                {steps.map((step) => {
                    const StepIcon =
                        step.icon

                    return (
                        <div
                            key={step.key}
                            className="sue-order-success-next-step"
                        >
                            <div className="sue-order-success-next-step-icon">

                                <StepIcon
                                    size={21}
                                    strokeWidth={1.7}
                                    aria-hidden="true"
                                />

                            </div>

                            <div>

                                <h3>
                                    {step.title}
                                </h3>

                                <p>
                                    {step.description}
                                </p>

                            </div>

                        </div>
                    )
                })}

                {order.customer?.email && (
                    <div className="sue-order-success-email">

                        <Mail
                            size={19}
                            aria-hidden="true"
                        />

                        <p>
                            Check your email for any
                            order updates sent by SUE.
                        </p>

                    </div>
                )}

            </div>

        </section>
    )
}

/* =========================================================
   SUPPORT PANEL
   ========================================================= */

function OrderSupport({ content }) {
    return (
        <section className="sue-order-success-support">

            <div className="sue-order-success-support-icon">

                <Headphones
                    size={27}
                    strokeWidth={1.6}
                    aria-hidden="true"
                />

            </div>

            <div className="sue-order-success-support-copy">

                <h2>
                    {content.supportHeading}
                </h2>

                <p>
                    {content.supportDescription}
                </p>

            </div>

            <Link to={content.supportPath}>

                {content.contactLabel}

                <ArrowRight size={17} />

            </Link>

        </section>
    )
}

/* =========================================================
   PAGE ACTIONS
   ========================================================= */

function ConfirmationActions({
    content,
    authenticated,
    onRefresh,
}) {
    return (
        <div className="sue-order-success-actions">

            <Link
                to={content.booksPath}
                className="sue-order-success-button sue-order-success-button--primary"
            >
                <BookOpen size={18} />

                {content.continueShoppingLabel}

                <ArrowRight size={18} />

            </Link>

            {authenticated && (
                <Link
                    to={content.ordersPath}
                    className="sue-order-success-button sue-order-success-button--secondary"
                >
                    <Package size={18} />

                    {content.viewOrdersLabel}

                </Link>
            )}

            {content.showRefreshButton && (
                <button
                    type="button"
                    className="sue-order-success-button sue-order-success-button--secondary"
                    onClick={onRefresh}
                >
                    <RefreshCw size={17} />

                    {content.refreshLabel}

                </button>
            )}

        </div>
    )
}

/* =========================================================
   MAIN ORDER SUCCESS PAGE
   ========================================================= */

export default function OrderSuccessPage({
    content: providedContent,
}) {
    const [searchParams] =
        useSearchParams()

    const auth =
        useOptionalAuth()

    const content = {
        ...DEFAULT_CONTENT,
        ...providedContent,

        booksPath: normalizeInternalPath(
            providedContent?.booksPath,
            DEFAULT_CONTENT.booksPath
        ),

        ordersPath: normalizeInternalPath(
            providedContent?.ordersPath,
            DEFAULT_CONTENT.ordersPath
        ),

        supportPath: normalizeInternalPath(
            providedContent?.supportPath,
            DEFAULT_CONTENT.supportPath
        ),
    }

    const orderId = normalizeId(
        searchParams.get('orderId')
    )

    const serviceStatus =
        getOrdersServiceStatus()

    const authenticated =
        auth?.isAuthenticated === true &&
        auth?.isMock !== true &&
        auth?.authAvailable === true

    const authInitializing =
        auth?.isInitializing === true

    const identity = authenticated
        ? normalizeId(
            auth?.customer?.id ??
            auth?.customer?.publicId
        ) || 'authenticated'
        : 'guest'

    /*
     * Keep this page restricted to development
     * until the sandbox backend is implemented.
     *
     * These frontend flags are not authorization.
     * The backend must independently verify access
     * to every requested order.
     */

    const sandboxEnabled =
        ordersConfig.confirmationSandboxEnabled

    const confirmationEnabled =
        sandboxEnabled &&
        serviceStatus?.isMock === false &&
        serviceStatus?.ordersEnabled === true &&
        serviceStatus?.checkoutEnabled === true &&
        !authInitializing

    const result = useOrderConfirmation({
        orderId,
        enabled: confirmationEnabled,
        identity,
    })

    const order = result.order

    const presentation = order
        ? resolveOrderPresentation(
            order,
            content
        )
        : null

    /* =====================================================
       PAGE METADATA
       ===================================================== */

    useEffect(() => {
        const previousTitle =
            document.title

        document.title =
            'Order confirmation | SUE'

        let robots = document.querySelector(
            'meta[name="robots"]'
        )

        const createdRobots = !robots

        const previousRobots =
            robots?.getAttribute('content')

        if (!robots) {
            robots =
                document.createElement('meta')

            robots.name = 'robots'

            document.head.appendChild(
                robots
            )
        }

        robots.content =
            'noindex, nofollow, noarchive'

        return () => {
            document.title = previousTitle

            if (createdRobots) {
                robots.remove()
            } else if (
                previousRobots === null
            ) {
                robots.removeAttribute(
                    'content'
                )
            } else {
                robots.setAttribute(
                    'content',
                    previousRobots
                )
            }
        }
    }, [])

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <div className="sue-order-success-page sue-v2-commerce sue-v2-confirmation">

            <div className="sue-order-success-container">

                {(
                    authInitializing ||
                    result.status === 'loading'
                ) ? (
                    <ConfirmationLoading />
                ) : (
                    result.status !== 'ready' ||
                    !order ||
                    !presentation
                ) ? (
                    <ConfirmationUnavailable
                        content={content}
                        error={result.error}
                        canRetry={
                            confirmationEnabled &&
                            Boolean(orderId)
                        }
                        onRetry={result.refresh}
                    />
                ) : (
                    <>
                        <ConfirmationHero
                            order={order}
                            content={content}
                            presentation={
                                presentation
                            }
                        />

                        <div className="sue-order-success-sandbox">

                            <ShieldCheck
                                size={19}
                                aria-hidden="true"
                            />

                            <span>
                                Development sandbox —
                                test order information only.
                            </span>

                        </div>

                        <div className="sue-order-success-layout">

                            <div className="sue-order-success-main">

                                {content.showOrderItems && (
                                    <OrderItems
                                        order={order}
                                        content={content}
                                    />
                                )}

                                {content.showDeliveryInformation && (
                                    <DeliveryInformation
                                        order={order}
                                        content={content}
                                    />
                                )}

                                {content.showNextSteps && (
                                    <OrderNextSteps
                                        order={order}
                                        content={content}
                                        presentation={
                                            presentation
                                        }
                                    />
                                )}

                            </div>

                            {content.showOrderSummary && (
                                <aside className="sue-order-success-sidebar">

                                    <OrderSummary
                                        order={order}
                                        content={content}
                                    />

                                </aside>
                            )}

                        </div>

                        <ConfirmationActions
                            content={content}
                            authenticated={
                                authenticated
                            }
                            onRefresh={
                                result.refresh
                            }
                        />

                        {content.showSupport && (
                            <OrderSupport
                                content={content}
                            />
                        )}
                    </>
                )}

            </div>

        </div>
    )
}