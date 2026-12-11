import SandboxOrderPayment from '../../components/checkout/SandboxOrderPayment.jsx'

import {
    ordersConfig,
} from '../../config/env.js'

import {
    useEffect,
    useState,
} from 'react'

import {
    Link,
    useParams,
} from 'react-router-dom'

import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    CalendarDays,
    ChevronRight,
    CircleAlert,
    CreditCard,
    Headphones,
    LoaderCircle,
    MapPin,
    Package,
    RefreshCw,
    Truck,
} from 'lucide-react'

import {
    useOptionalAuth,
} from '../../hooks/useAuth.js'

import {
    getOrderById,
    getOrderTracking,
    getOrdersServiceStatus,
    getOrderErrorMessage,
} from '../../services/orders.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import OrderTracking from '../../components/orders/OrderTracking.jsx'

import './OrderDetailsPage.css'
import './EditorialCustomer.css'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const DEFAULT_CONTENT = Object.freeze({
    eyebrow: 'Your account',
    heading: 'Order details',
    description:
        'Review your purchased books, payment information and delivery updates.',
    ordersPath: '/account/orders',
    accountPath: '/account',
    supportPath: '/contact',
    loginPath: '/login',
    showBookImages: true,
    showPayment: true,
    showDeliveryAddress: true,
    showBillingAddress: true,
    showTracking: true,
    showSupport: true,
    showRefresh: true,
})

const STATUS_TONES = Object.freeze({
    confirmed: 'success',
    completed: 'success',
    delivered: 'success',
    paid: 'success',
    pending_payment: 'warning',
    pending: 'warning',
    unpaid: 'warning',
    initiated: 'warning',
    unfulfilled: 'warning',
    processing: 'info',
    shipped: 'info',
    in_transit: 'info',
    ready_for_pickup: 'info',
    authorized: 'info',
    failed: 'danger',
    cancelled: 'danger',
    expired: 'danger',
    refunded: 'neutral',
    returned: 'neutral',
    partially_refunded: 'neutral',
})

const PAYMENT_METHODS = Object.freeze({
    mpesa: 'M-Pesa',
    card: 'Debit or credit card',
    card_gateway: 'Debit or credit card',
    cash_on_delivery: 'Cash on delivery',
})

/* =========================================================
   HELPERS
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

function normalizeCurrency(value) {
    const currency =
        normalizeText(value).toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : ''
}

function formatMoney(value, currency) {
    const amount = normalizeAmount(value)

    const code = normalizeCurrency(currency)

    if (amount === null || !code) {
        return 'Unavailable'
    }

    return new Intl.NumberFormat('en-KE', {
        style: 'currency',
        currency: code,
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    }).format(amount)
}

function formatDate(value, includeTime = false) {
    if (!value) {
        return 'Not available'
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return 'Not available'
    }

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        ...(includeTime
            ? { timeStyle: 'short' }
            : {}),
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

function getPaymentMethod(value) {
    const method = normalizeStatus(value)

    return Object.hasOwn(PAYMENT_METHODS, method)
        ? PAYMENT_METHODS[method]
        : 'Not specified'
}

function normalizeInternalPath(value, fallback) {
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

    /*
     * Use same-origin images on private order pages.
     */

    return image.startsWith('/') &&
        !image.startsWith('//') &&
        !image.includes('\\') &&
        !/[\u0000-\u001f\u007f]/.test(image)
        ? image
        : ''
}

/* =========================================================
   READ-ONLY DATA HOOK
   ========================================================= */

function useOrderResource({
    enabled,
    identity,
    orderId,
    loader,
}) {
    const [version, setVersion] = useState(0)

    const requestKey = JSON.stringify([
        identity,
        orderId,
        version,
    ])

    const [state, setState] = useState({
        key: '',
        status: 'idle',
        data: null,
        error: '',
    })

    useEffect(() => {
        if (!enabled || !identity || !orderId) {
            return undefined
        }

        const controller = new AbortController()

        let active = true

        async function loadResource() {
            try {
                const result = await loader(
                    orderId,
                    {
                        signal: controller.signal,
                    }
                )

                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                if (
                    !result ||
                    typeof result !== 'object' ||
                    result.isMock === true
                ) {
                    throw new Error(
                        'Order information unavailable'
                    )
                }

                const returnedId = normalizeId(
                    loader === getOrderTracking
                        ? result.orderId
                        : result.id
                )

                if (returnedId !== orderId) {
                    throw new Error(
                        'Order information mismatch'
                    )
                }

                setState({
                    key: requestKey,
                    status: 'ready',
                    data: result,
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
                    status: 'error',
                    data: null,
                    error:
                        getOrderErrorMessage(error) ||
                        'Unable to retrieve order information.',
                })
            }
        }

        void loadResource()

        return () => {
            active = false
            controller.abort()
        }
    }, [
        enabled,
        identity,
        orderId,
        loader,
        requestKey,
    ])

    function refresh() {
        if (enabled) {
            setVersion(
                (previous) => previous + 1
            )
        }
    }

    if (!enabled || !identity || !orderId) {
        return {
            status: 'unavailable',
            data: null,
            error: '',
            refresh,
        }
    }

    if (state.key !== requestKey) {
        return {
            status: 'loading',
            data: null,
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
   STATUS BADGE
   ========================================================= */

function StatusBadge({
    status,
    label,
}) {
    const code = normalizeStatus(status)

    const tone = Object.hasOwn(STATUS_TONES, code)
        ? STATUS_TONES[code]
        : 'neutral'

    return (
        <span
            className={[
                'sue-order-details-status',
                `sue-order-details-status--${tone}`,
            ].join(' ')}
        >

            <span aria-hidden="true" />

            {normalizeText(
                label,
                formatStatus(status)
            )}

        </span>
    )
}

/* =========================================================
   SHARED PANEL
   ========================================================= */

function DetailsPanel({
    icon: Icon,
    heading,
    children,
    className = '',
}) {
    return (
        <section
            className={[
                'sue-order-details-panel',
                className,
            ].filter(Boolean).join(' ')}
        >

            <header className="sue-order-details-panel-header">

                <Icon size={21} strokeWidth={1.7} />

                <h2>{heading}</h2>

            </header>

            <div className="sue-order-details-panel-body">

                {children}

            </div>

        </section>
    )
}

/* =========================================================
   BOOK IMAGE
   ========================================================= */

function OrderItemImage({
    image,
    title,
}) {
    const source = normalizeImage(image)

    const [failedSource, setFailedSource] =
        useState('')

    return (
        <div className="sue-order-details-book-image">

            {source && failedSource !== source ? (
                <img
                    src={source}
                    alt={title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() =>
                        setFailedSource(source)
                    }
                />
            ) : (
                <BookOpen
                    size={28}
                    strokeWidth={1.4}
                    aria-hidden="true"
                />
            )}

        </div>
    )
}

/* =========================================================
   PURCHASED BOOKS
   ========================================================= */

function OrderItems({
    order,
    content,
}) {
    const items = Array.isArray(order.items)
        ? order.items.filter(
            (item) =>
                item &&
                typeof item === 'object'
        )
        : []

    const currency = normalizeCurrency(
        order.totals?.currency
    )

    return (
        <DetailsPanel
            icon={BookOpen}
            heading="Purchased books"
        >

            {items.length === 0 ? (
                <p className="sue-order-details-muted">
                    Book information is unavailable.
                </p>
            ) : (
                <div className="sue-order-details-items">

                    {items.map((item, index) => {
                        const title = normalizeText(
                            item.title,
                            'Book'
                        )

                        const itemCurrency =
                            normalizeCurrency(item.currency)

                        const currencyMatches =
                            Boolean(currency) &&
                            itemCurrency === currency

                        const quantity = Number(
                            item.quantity
                        )

                        return (
                            <article
                                key={`${item.id ?? 'item'}-${index}`}
                                className="sue-order-details-item"
                            >

                                {content.showBookImages && (
                                    <OrderItemImage
                                        image={item.image}
                                        title={title}
                                    />
                                )}

                                <div className="sue-order-details-item-copy">

                                    <h3>{title}</h3>

                                    {item.author && (
                                        <p>{item.author}</p>
                                    )}

                                    <div className="sue-order-details-item-tags">

                                        {item.format && (
                                            <span>{item.format}</span>
                                        )}

                                        {Number.isInteger(quantity) &&
                                            quantity > 0 && (
                                                <span>
                                                    Qty: {quantity}
                                                </span>
                                            )}

                                    </div>

                                    {item.isbn && (
                                        <p className="sue-order-details-isbn">
                                            ISBN: {item.isbn}
                                        </p>
                                    )}

                                </div>

                                <div className="sue-order-details-item-price">

                                    <strong>
                                        {currencyMatches
                                            ? formatMoney(
                                                item.total,
                                                currency
                                            )
                                            : 'Unavailable'}
                                    </strong>

                                    <span>
                                        {currencyMatches
                                            ? formatMoney(
                                                item.unitPrice,
                                                currency
                                            )
                                            : 'Unavailable'} each
                                    </span>

                                </div>

                            </article>
                        )
                    })}

                </div>
            )}

        </DetailsPanel>
    )
}

/* =========================================================
   PRICING SUMMARY
   ========================================================= */

function OrderPricing({ order }) {
    const totals = order.totals ?? {}

    const currency = normalizeCurrency(
        totals.currency
    )

    const rows = [
        {
            label: 'Subtotal',
            value: totals.subtotal,
        },
        {
            label: 'Delivery fee',
            value: totals.deliveryFee,
        },
        {
            label: 'Discount',
            value: totals.discount,
            deduction: true,
        },
        {
            label: 'Tax',
            value: totals.tax,
        },
    ]

    return (
        <DetailsPanel
            icon={Package}
            heading="Order summary"
        >

            <dl className="sue-order-details-pricing">

                {rows.map((row) => (
                    <div key={row.label}>

                        <dt>{row.label}</dt>

                        <dd
                            className={
                                row.deduction
                                    ? 'sue-order-details-discount'
                                    : undefined
                            }
                        >
                            {row.deduction &&
                                normalizeAmount(row.value) > 0 &&
                                currency
                                ? '−'
                                : ''}

                            {formatMoney(
                                row.value,
                                currency
                            )}
                        </dd>

                    </div>
                ))}

                <div className="sue-order-details-grand-total">

                    <dt>Order total</dt>

                    <dd>
                        {formatMoney(
                            totals.total ??
                            totals.grandTotal,
                            currency
                        )}
                    </dd>

                </div>

            </dl>

        </DetailsPanel>
    )
}

/* =========================================================
   PAYMENT INFORMATION
   ========================================================= */

function OrderPayment({ order }) {
    return (
        <DetailsPanel
            icon={CreditCard}
            heading="Payment information"
        >

            <dl className="sue-order-details-data-list">

                <div>
                    <dt>Payment method</dt>

                    <dd>
                        {getPaymentMethod(
                            order.paymentMethod
                        )}
                    </dd>
                </div>

                <div>
                    <dt>Payment status</dt>

                    <dd>
                        <StatusBadge
                            status={order.paymentStatus}
                            label={order.paymentStatusLabel}
                        />
                    </dd>
                </div>

                {order.paidAt && (
                    <div>
                        <dt>Payment date</dt>

                        <dd>
                            {formatDate(
                                order.paidAt,
                                true
                            )}
                        </dd>
                    </div>
                )}

            </dl>

        </DetailsPanel>
    )
}

/* =========================================================
   ADDRESS INFORMATION
   ========================================================= */

function AddressDetails({ address }) {
    if (
        !address ||
        typeof address !== 'object'
    ) {
        return (
            <p className="sue-order-details-muted">
                Address information is unavailable.
            </p>
        )
    }

    const name = [
        normalizeText(address.firstName),
        normalizeText(address.lastName),
    ].filter(Boolean).join(' ')

    const locality = [
        normalizeText(address.area),
        normalizeText(address.city),
        normalizeText(address.county),
    ].filter(Boolean).join(', ')

    const country = address.country === 'KE'
        ? 'Kenya'
        : normalizeText(address.country)

    const lines = [
        normalizeText(address.addressLine1),
        normalizeText(address.addressLine2),
        locality,
        normalizeText(address.postalCode),
        country,
    ].filter(Boolean)

    return (
        <address className="sue-order-details-address">

            {name && <strong>{name}</strong>}

            {lines.map((line, index) => (
                <span key={`${index}-${line}`}>
                    {line}
                </span>
            ))}

            {address.landmark && (
                <span>
                    Landmark: {address.landmark}
                </span>
            )}

            {address.phone && (
                <span>{address.phone}</span>
            )}

            {!name &&
                lines.length === 0 &&
                !address.phone &&
                !address.landmark && (
                    <span>
                        Address information unavailable.
                    </span>
                )}

        </address>
    )
}

function OrderDelivery({ order }) {
    const method = typeof order.deliveryMethod === 'string'
        ? order.deliveryMethod
        : order.deliveryMethod?.name

    return (
        <DetailsPanel
            icon={Truck}
            heading="Delivery information"
        >

            <dl className="sue-order-details-data-list">

                <div>
                    <dt>Delivery method</dt>

                    <dd>
                        {normalizeText(
                            method,
                            'Not specified'
                        )}
                    </dd>
                </div>

                <div>
                    <dt>Fulfilment status</dt>

                    <dd>
                        <StatusBadge
                            status={order.fulfilmentStatus}
                            label={order.fulfilmentStatusLabel}
                        />
                    </dd>
                </div>

                {order.deliveredAt && (
                    <div>
                        <dt>Delivered on</dt>

                        <dd>
                            {formatDate(order.deliveredAt)}
                        </dd>
                    </div>
                )}

            </dl>

        </DetailsPanel>
    )
}

/* =========================================================
   ORDER HEADER
   ========================================================= */

function OrderHeader({
    order,
    content,
    onRefresh,
}) {
    return (
        <header className="sue-order-details-header">

            <div className="sue-order-details-header-main">

                <span className="sue-order-details-eyebrow">
                    {content.eyebrow}
                </span>

                <h1>
                    {normalizeText(
                        order.orderNumber,
                        content.heading
                    )}
                </h1>

                <p>{content.description}</p>

                <div className="sue-order-details-header-meta">

                    <span>

                        <CalendarDays size={16} />

                        Ordered on {
                            formatDate(order.createdAt)
                        }

                    </span>

                    <StatusBadge
                        status={order.status}
                        label={order.statusLabel}
                    />

                </div>

            </div>

            {content.showRefresh && (
                <button
                    type="button"
                    className="sue-order-details-button sue-order-details-button--secondary"
                    onClick={onRefresh}
                >

                    <RefreshCw size={17} />

                    Refresh order

                </button>
            )}

        </header>
    )
}

/* =========================================================
   PAGE STATES
   ========================================================= */

function DetailsState({
    icon: Icon,
    heading,
    description,
    children,
    loading = false,
    error = false,
}) {
    return (
        <section
            className={[
                'sue-order-details-state',
                error
                    ? 'sue-order-details-state--error'
                    : '',
            ].filter(Boolean).join(' ')}
            role={
                error
                    ? 'alert'
                    : loading
                        ? 'status'
                        : undefined
            }
        >

            <div className="sue-order-details-state-icon">

                <Icon
                    size={36}
                    strokeWidth={1.5}
                    className={
                        loading
                            ? 'sue-order-details-spinner'
                            : undefined
                    }
                />

            </div>

            <h2>{heading}</h2>

            <p>{description}</p>

            {children && (
                <div className="sue-order-details-state-actions">

                    {children}

                </div>
            )}

        </section>
    )
}

/* =========================================================
   SUPPORT
   ========================================================= */

function OrderSupport({ content }) {
    return (
        <section className="sue-order-details-support">

            <div className="sue-order-details-support-icon">

                <Headphones
                    size={27}
                    strokeWidth={1.6}
                />

            </div>

            <div className="sue-order-details-support-copy">

                <h2>Need help with your order?</h2>

                <p>
                    Contact our support team for assistance
                    with your order or delivery.
                </p>

            </div>

            <Link to={content.supportPath}>

                Contact support

                <ArrowRight size={16} />

            </Link>

        </section>
    )
}

/* =========================================================
   AUTHORIZED ORDER EXPERIENCE
   ========================================================= */

function OrderDetailsExperience({
    orderId,
    identity,
    enabled,
    content,
}) {
    const orderResult = useOrderResource({
        enabled,
        identity,
        orderId,
        loader: getOrderById,
    })

    const order = orderResult.data

    const trackingAvailable =
        enabled &&
        content.showTracking &&
        orderResult.status === 'ready' &&
        order?.canTrack === true

    const trackingResult = useOrderResource({
        enabled: trackingAvailable,
        identity,
        orderId,
        loader: getOrderTracking,
    })

    if (!enabled) {
        return (
            <DetailsState
                icon={Package}
                heading="Order details unavailable"
                description="Order details are not currently accessible."
            >
                <Link
                    to={content.ordersPath}
                    className="sue-order-details-button sue-order-details-button--secondary"
                >
                    <ArrowLeft size={17} />

                    Back to orders

                </Link>

            </DetailsState>
        )
    }

    if (orderResult.status === 'loading') {
        return (
            <DetailsState
                icon={LoaderCircle}
                heading="Loading your order"
                description="Retrieving your order information."
                loading
            />
        )
    }

    if (
        orderResult.status === 'error' ||
        !order
    ) {
        return (
            <DetailsState
                icon={CircleAlert}
                heading="Unable to retrieve order"
                description={
                    orderResult.error ||
                    'The requested order is unavailable.'
                }
                error
            >

                <button
                    type="button"
                    className="sue-order-details-button sue-order-details-button--primary"
                    onClick={orderResult.refresh}
                >

                    <RefreshCw size={17} />

                    Try again

                </button>

                <Link
                    to={content.ordersPath}
                    className="sue-order-details-button sue-order-details-button--secondary"
                >

                    Back to orders

                </Link>

            </DetailsState>
        )
    }

    return (
        <>

            <OrderHeader
                order={order}
                content={content}
                onRefresh={orderResult.refresh}
            />

            {order.status === 'cancelled' && (
                <div
                    className="sue-order-details-notice"
                    role="status"
                >

                    <CircleAlert size={21} />

                    <div>

                        <strong>This order was cancelled.</strong>

                        {order.cancellationReason && (
                            <p>{order.cancellationReason}</p>
                        )}

                        {order.cancelledAt && (
                            <p>
                                Cancelled on {
                                    formatDate(
                                        order.cancelledAt,
                                        true
                                    )
                                }
                            </p>
                        )}

                    </div>

                </div>
            )}

            <nav className="sue-v2-order-chapters" aria-label="Order sections">
                <a href="#sue-order-books">Purchased books</a>
                <a href="#sue-order-delivery">Delivery</a>
                {content.showTracking && <a href="#sue-order-tracking">Tracking</a>}
                <a href="#sue-order-summary">Order summary</a>
                {content.showPayment && <a href="#sue-order-payment">Payment</a>}
            </nav>

            <div className="sue-order-details-layout">

                <div className="sue-order-details-main">

                    <div id="sue-order-books">
                        <OrderItems order={order} content={content} />
                    </div>

                    <div id="sue-order-delivery">
                        <OrderDelivery order={order} />
                    </div>

                    {content.showTracking && (
                        <div id="sue-order-tracking">
                        <OrderTracking
                            key={`${orderId}-${orderResult.key}`}
                            tracking={trackingResult.data}
                            available={trackingAvailable}
                            isLoading={
                                trackingResult.status === 'loading'
                            }
                            error={trackingResult.error}
                            onRefresh={trackingResult.refresh}
                            content={content.tracking}
                        />
                        </div>
                    )}

                </div>

                <aside className="sue-order-details-sidebar">

                    <div id="sue-order-summary">
                        <OrderPricing order={order} />
                    </div>

                    <SandboxOrderPayment key={orderId} orderId={orderId} />

                    {content.showPayment && (
                        <div id="sue-order-payment">
                            <OrderPayment order={order} />
                        </div>
                    )}

                    {content.showDeliveryAddress && (
                        <DetailsPanel
                            icon={MapPin}
                            heading="Delivery address"
                        >

                            <AddressDetails
                                address={order.deliveryAddress}
                            />

                        </DetailsPanel>
                    )}

                    {content.showBillingAddress && (
                        <DetailsPanel
                            icon={MapPin}
                            heading="Billing address"
                        >

                            <AddressDetails
                                address={order.billingAddress}
                            />

                        </DetailsPanel>
                    )}

                </aside>

            </div>

        </>
    )
}

/* =========================================================
   MAIN PAGE
   ========================================================= */

export default function OrderDetailsPage({
    content: providedContent,
}) {
    const params = useParams()

    const auth = useOptionalAuth()

    const orderId = normalizeId(params.orderId)

    const serviceStatus = getOrdersServiceStatus()

    const content = {
        ...DEFAULT_CONTENT,
        ...providedContent,

        ordersPath: normalizeInternalPath(
            providedContent?.ordersPath,
            DEFAULT_CONTENT.ordersPath
        ),

        accountPath: normalizeInternalPath(
            providedContent?.accountPath,
            DEFAULT_CONTENT.accountPath
        ),

        supportPath: normalizeInternalPath(
            providedContent?.supportPath,
            DEFAULT_CONTENT.supportPath
        ),

        loginPath: normalizeInternalPath(
            providedContent?.loginPath,
            DEFAULT_CONTENT.loginPath
        ),
    }

    const initializing =
        auth?.isInitializing === true

    const authenticated =
        auth?.authAvailable === true &&
        auth?.isAuthenticated === true &&
        auth?.status === 'authenticated' &&
        auth?.isMock === false &&
        auth?.requiresEmailVerification !== true

    const identity = authenticated
        ? normalizeId(
            auth?.customer?.id ??
            auth?.customer?.publicId
        )
        : ''

    /*
     * Client-side feature gates are not authorization.
     * Backend endpoints must independently verify ownership.
     */

    const enabled =
        ordersConfig.historyEnabled &&
        serviceStatus?.ordersEnabled === true &&
        serviceStatus?.isMock === false &&
        authenticated &&
        Boolean(identity) &&
        Boolean(orderId)

    useEffect(() => {
        const previousTitle = document.title

        document.title = 'Order details | SUE'

        let robots = document.querySelector(
            'meta[name="robots"]'
        )

        const createdRobots = !robots

        const previousRobots =
            robots?.getAttribute('content')

        if (!robots) {
            robots = document.createElement('meta')

            robots.name = 'robots'

            document.head.appendChild(robots)
        }

        robots.content =
            'noindex, nofollow, noarchive'

        return () => {
            document.title = previousTitle

            if (createdRobots) {
                robots.remove()
            } else if (previousRobots === null) {
                robots.removeAttribute('content')
            } else {
                robots.setAttribute(
                    'content',
                    previousRobots
                )
            }
        }
    }, [])

    return (
        <div className="sue-order-details-page sue-v2-customer sue-v2-order-details">

            <div className="sue-order-details-container">

                <nav
                    className="sue-order-details-breadcrumb"
                    aria-label="Breadcrumb"
                >

                    <Link to={content.accountPath}>
                        My account
                    </Link>

                    <ChevronRight size={14} />

                    <Link to={content.ordersPath}>
                        My orders
                    </Link>

                    <ChevronRight size={14} />

                    <span aria-current="page">
                        Order details
                    </span>

                </nav>

                <Link
                    to={content.ordersPath}
                    className="sue-order-details-back"
                >

                    <ArrowLeft size={17} />

                    Back to my orders

                </Link>

                {initializing ? (
                    <DetailsState
                        icon={LoaderCircle}
                        heading="Loading your account"
                        description="Checking your account session."
                        loading
                    />
                ) : !authenticated ? (
                    <DetailsState
                        icon={Package}
                        heading="Sign in to view your order"
                        description="Order information is available through your customer account."
                    >

                        <Link
                            to={content.loginPath}
                            className="sue-order-details-button sue-order-details-button--primary"
                        >
                            Sign in
                        </Link>

                    </DetailsState>
                ) : !orderId ? (
                    <DetailsState
                        icon={CircleAlert}
                        heading="Order unavailable"
                        description="The requested order reference is invalid."
                        error
                    />
                ) : (
                    <OrderDetailsExperience
                        key={`${identity}-${orderId}-${enabled}`}
                        identity={identity}
                        orderId={orderId}
                        enabled={enabled}
                        content={content}
                    />
                )}

                {content.showSupport && (
                    <OrderSupport content={content} />
                )}

            </div>

        </div>
    )
}