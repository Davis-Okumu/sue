import {
    ordersConfig,
} from '../../config/env.js'

import {
    useEffect,
    useId,
    useState,
} from 'react'

import {
    Link,
} from 'react-router-dom'

import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    CircleAlert,
    CreditCard,
    Headphones,
    LoaderCircle,
    Package,
    RefreshCw,
    Search,
    ShoppingBag,
    SlidersHorizontal,
    Truck,
    X,
} from 'lucide-react'

import {
    useOptionalAuth,
} from '../../hooks/useAuth.js'

import {
    getMyOrders,
    getOrdersServiceStatus,
    getOrderErrorMessage,
} from '../../services/orders.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './OrdersPage.css'
import './EditorialCustomer.css'

/* =========================================================
   DEFAULT CONFIGURATION
   ========================================================= */

const DEFAULT_CONTENT = Object.freeze({
    eyebrow: 'Your account',

    heading: 'My orders',

    description:
        'View your order history, check payment information and follow your deliveries.',

    emptyHeading: 'No orders yet',

    emptyDescription:
        'Your order history will appear here when you have placed an order.',

    noResultsHeading: 'No matching orders',

    noResultsDescription:
        'Try changing your search or filters.',

    unavailableHeading: 'Order history unavailable',

    unavailableDescription:
        'Your order history cannot be accessed at the moment.',

    searchPlaceholder:
        'Search order number or book title',

    supportHeading: 'Need help with an order?',

    supportDescription:
        'Our support team can assist with your order enquiries.',

    booksPath: '/books',

    accountPath: '/account',

    loginPath: '/login',

    supportPath: '/contact',

    ordersPath: '/account/orders',

    showFilters: true,

    showSearch: true,

    showPaymentStatus: true,

    showFulfilmentStatus: true,

    showBookImages: true,

    showTracking: true,

    showSupport: true,

    showRefresh: true,

    pageSize: 10,

    maximumPreviewItems: 3,
})

const DEFAULT_FILTERS = Object.freeze({
    search: '',
    status: '',
    paymentStatus: '',
    fulfilmentStatus: '',
    createdFrom: '',
    createdTo: '',
    sort: 'newest',
})

const ORDER_STATUS_OPTIONS = [
    { value: '', label: 'All order statuses' },
    { value: 'pending_payment', label: 'Pending payment' },
    { value: 'confirmed', label: 'Confirmed' },
    { value: 'processing', label: 'Processing' },
    { value: 'ready_for_pickup', label: 'Ready for pickup' },
    { value: 'shipped', label: 'Shipped' },
    { value: 'delivered', label: 'Delivered' },
    { value: 'completed', label: 'Completed' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: 'returned', label: 'Returned' },
    { value: 'refunded', label: 'Refunded' },
]

const PAYMENT_STATUS_OPTIONS = [
    { value: '', label: 'All payment statuses' },
    { value: 'unpaid', label: 'Unpaid' },
    { value: 'initiated', label: 'Initiated' },
    { value: 'pending', label: 'Pending' },
    { value: 'authorized', label: 'Authorized' },
    { value: 'paid', label: 'Paid' },
    { value: 'failed', label: 'Failed' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: 'expired', label: 'Expired' },
    { value: 'partially_refunded', label: 'Partially refunded' },
    { value: 'refunded', label: 'Refunded' },
]

const FULFILMENT_STATUS_OPTIONS = [
    { value: '', label: 'All delivery statuses' },
    { value: 'unfulfilled', label: 'Unfulfilled' },
    { value: 'processing', label: 'Processing' },
    { value: 'ready_for_pickup', label: 'Ready for pickup' },
    { value: 'partially_fulfilled', label: 'Partially fulfilled' },
    { value: 'shipped', label: 'Shipped' },
    { value: 'in_transit', label: 'In transit' },
    { value: 'delivered', label: 'Delivered' },
    { value: 'failed', label: 'Failed' },
    { value: 'returned', label: 'Returned' },
    { value: 'cancelled', label: 'Cancelled' },
]

const SORT_OPTIONS = [
    { value: 'newest', label: 'Newest first' },
    { value: 'oldest', label: 'Oldest first' },
    { value: 'total_desc', label: 'Highest order value' },
    { value: 'total_asc', label: 'Lowest order value' },
]

const STATUS_TONES = Object.freeze({
    confirmed: 'success',
    completed: 'success',
    delivered: 'success',
    paid: 'success',

    pending: 'warning',
    pending_payment: 'warning',
    unpaid: 'warning',
    initiated: 'warning',
    unfulfilled: 'warning',

    processing: 'info',
    shipped: 'info',
    in_transit: 'info',
    ready_for_pickup: 'info',
    authorized: 'info',
    partially_fulfilled: 'info',

    failed: 'danger',
    cancelled: 'danger',
    expired: 'danger',

    returned: 'neutral',
    refunded: 'neutral',
    partially_refunded: 'neutral',
})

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

function normalizeInteger(
    value,
    fallback,
    minimum = 0,
    maximum = Number.MAX_SAFE_INTEGER
) {
    if (
        value === null ||
        value === undefined ||
        value === ''
    ) {
        return fallback
    }

    const number = Number(value)

    return Number.isInteger(number) &&
        number >= minimum &&
        number <= maximum
        ? number
        : fallback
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
    const currency = normalizeText(
        value
    ).toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : ''
}

function formatMoney(value, currency) {
    const amount = normalizeAmount(value)

    const code = normalizeCurrency(
        currency
    )

    if (
        amount === null ||
        !code
    ) {
        return 'Unavailable'
    }

    return new Intl.NumberFormat('en-KE', {
        style: 'currency',
        currency: code,
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    }).format(amount)
}

function formatDate(value) {
    if (!value) {
        return 'Date unavailable'
    }

    const date = new Date(value)

    if (
        Number.isNaN(date.getTime())
    ) {
        return 'Date unavailable'
    }

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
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

function getPaymentMethodLabel(value) {
    const method = normalizeStatus(value)

    return Object.hasOwn(
        PAYMENT_METHOD_LABELS,
        method
    )
        ? PAYMENT_METHOD_LABELS[method]
        : 'Not specified'
}

function getStatusTone(value) {
    const status = normalizeStatus(value)

    return Object.hasOwn(
        STATUS_TONES,
        status
    )
        ? STATUS_TONES[status]
        : 'neutral'
}

function normalizeDateFilter(value) {
    const date = normalizeText(value)

    if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date)
    ) {
        return ''
    }

    const parsed = new Date(
        `${date}T00:00:00Z`
    )

    if (
        Number.isNaN(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== date
    ) {
        return ''
    }

    return date
}

function hasActiveFilters(filters) {
    return Boolean(
        filters.search ||
        filters.status ||
        filters.paymentStatus ||
        filters.fulfilmentStatus ||
        filters.createdFrom ||
        filters.createdTo ||
        filters.sort !== 'newest'
    )
}

function buildOrdersQuery(
    filters,
    page,
    pageSize
) {
    const query = {
        page,
        limit: pageSize,
        sort: filters.sort,
    }

    const search = normalizeText(
        filters.search
    ).slice(0, 120)

    if (search) {
        query.search = search
    }

    if (filters.status) {
        query.status = filters.status
    }

    if (filters.paymentStatus) {
        query.paymentStatus =
            filters.paymentStatus
    }

    if (filters.fulfilmentStatus) {
        query.fulfilmentStatus =
            filters.fulfilmentStatus
    }

    const createdFrom =
        normalizeDateFilter(
            filters.createdFrom
        )

    const createdTo =
        normalizeDateFilter(
            filters.createdTo
        )

    if (createdFrom) {
        query.createdFrom = createdFrom
    }

    if (createdTo) {
        query.createdTo = createdTo
    }

    return query
}

/* =========================================================
   ORDER HISTORY DATA HOOK
   ========================================================= */

function useCustomerOrders({
    enabled,
    identity,
    filters,
    page,
    pageSize,
}) {
    const queryKey = JSON.stringify(
        buildOrdersQuery(
            filters,
            page,
            pageSize
        )
    )

    const requestKey = JSON.stringify([
        identity,
        queryKey,
    ])

    const [requestVersion, setRequestVersion] =
        useState(0)

    const [state, setState] = useState({
        key: '',
        version: -1,
        status: 'idle',
        items: [],
        pagination: null,
        error: '',
    })

    useEffect(() => {
        if (!enabled || !identity) {
            return undefined
        }

        const controller =
            new AbortController()

        let active = true

        async function loadOrders() {
            try {
                const query =
                    JSON.parse(queryKey)

                const result =
                    await getMyOrders(
                        query,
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

                if (
                    result?.isMock === true ||
                    !Array.isArray(result?.items)
                ) {
                    throw new Error(
                        'Order history unavailable'
                    )
                }

                const items =
                    result.items.filter(
                        (order) =>
                            order &&
                            typeof order === 'object' &&
                            normalizeId(order.id)
                    )

                const pagination =
                    result.pagination ?? {}

                const total =
                    normalizeInteger(
                        pagination.total ??
                        pagination.totalItems,
                        null
                    )

                const totalPages =
                    normalizeInteger(
                        pagination.totalPages ??
                        pagination.pages,
                        total === null
                            ? null
                            : Math.ceil(
                                total / query.limit
                            )
                    )

                setState({
                    key: requestKey,
                    version: requestVersion,
                    status: 'ready',
                    items,
                    pagination: {
                        page: normalizeInteger(
                            pagination.page,
                            query.page,
                            1
                        ),

                        limit: normalizeInteger(
                            pagination.limit,
                            query.limit,
                            1,
                            100
                        ),

                        total,

                        totalPages,

                        hasNextPage:
                            pagination.hasNextPage === true ||
                            (
                                totalPages !== null &&
                                query.page < totalPages
                            ),

                        hasPreviousPage:
                            query.page > 1,
                    },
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
                    items: [],
                    pagination: null,
                    error:
                        getOrderErrorMessage(error) ||
                        'Unable to retrieve your orders.',
                })
            }
        }

        void loadOrders()

        return () => {
            active = false

            controller.abort()
        }
    }, [
        enabled,
        identity,
        queryKey,
        requestKey,
        requestVersion,
    ])

    function refresh() {
        if (enabled) {
            setRequestVersion(
                (previous) => previous + 1
            )
        }
    }

    if (!enabled || !identity) {
        return {
            status: 'unavailable',
            items: [],
            pagination: null,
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
            items: [],
            pagination: null,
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

function OrderStatusBadge({
    status,
    label,
}) {
    const tone = getStatusTone(status)

    return (
        <span
            className={[
                'sue-orders-status',
                `sue-orders-status--${tone}`,
            ].join(' ')}
        >
            <span
                className="sue-orders-status-dot"
                aria-hidden="true"
            />

            {normalizeText(
                label,
                formatStatus(status)
            )}

        </span>
    )
}

/* =========================================================
   BOOK IMAGE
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
            <div className="sue-orders-book-placeholder">

                <BookOpen
                    size={23}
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
   ORDER BOOK PREVIEW
   ========================================================= */

function OrderBookPreview({
    item,
    currency,
    showImage,
}) {
    const title = normalizeText(
        item.title,
        'Book'
    )

    const quantity =
        normalizeInteger(
            item.quantity,
            null,
            1
        )

    const itemCurrency =
        normalizeCurrency(item.currency) ||
        currency

    return (
        <div className="sue-orders-book">

            {showImage && (
                <div className="sue-orders-book-image">

                    <OrderBookImage
                        image={item.image}
                        title={title}
                    />

                </div>
            )}

            <div className="sue-orders-book-copy">

                <h3>{title}</h3>

                {item.author && (
                    <p>{item.author}</p>
                )}

                <div className="sue-orders-book-meta">

                    {item.format && (
                        <span>{item.format}</span>
                    )}

                    {quantity !== null && (
                        <span>
                            Qty: {quantity}
                        </span>
                    )}

                </div>

            </div>

            <strong className="sue-orders-book-price">

                {itemCurrency === currency
                    ? formatMoney(
                        item.total,
                        itemCurrency
                    )
                    : 'Unavailable'}

            </strong>

        </div>
    )
}

/* =========================================================
   ORDER CARD
   ========================================================= */

function OrderCard({
    order,
    content,
}) {
    const orderId = normalizeId(order.id)

    const items = Array.isArray(order.items)
        ? order.items.filter(
            (item) =>
                item &&
                typeof item === 'object'
        )
        : []

    const previewLimit =
        normalizeInteger(
            content.maximumPreviewItems,
            3,
            1,
            10
        )

    const previewItems =
        items.slice(0, previewLimit)

    const remainingItems =
        Math.max(
            0,
            items.length - previewItems.length
        )

    const currency =
        normalizeCurrency(
            order.totals?.currency
        )

    const total =
        order.totals?.total ??
        order.totals?.grandTotal

    const orderPath =
        `${content.ordersPath.replace(/\/+$/, '')}/${encodeURIComponent(orderId)}`

    const canTrack =
        content.showTracking &&
        order.canTrack === true &&
        Boolean(orderId)

    return (
        <article className="sue-orders-card">

            <header className="sue-orders-card-header">

                <div className="sue-orders-card-reference">

                    <div className="sue-orders-card-icon">

                        <Package
                            size={23}
                            strokeWidth={1.7}
                            aria-hidden="true"
                        />

                    </div>

                    <div>

                        <span>Order number</span>

                        <h2>
                            {normalizeText(
                                order.orderNumber,
                                'Order reference unavailable'
                            )}
                        </h2>

                    </div>

                </div>

                <div className="sue-orders-card-date">

                    <CalendarDays
                        size={16}
                        aria-hidden="true"
                    />

                    <span>
                        {formatDate(order.createdAt)}
                    </span>

                </div>

                <OrderStatusBadge
                    status={order.status}
                    label={order.statusLabel}
                />

            </header>

            <div className="sue-orders-card-body">

                {previewItems.length > 0 ? (
                    <div className="sue-orders-book-list">

                        {previewItems.map(
                            (item, index) => (
                                <OrderBookPreview
                                    key={
                                        `${item.id ?? item.bookId ?? 'book'}-${index}`
                                    }
                                    item={item}
                                    currency={currency}
                                    showImage={
                                        content.showBookImages
                                    }
                                />
                            )
                        )}

                        {remainingItems > 0 && (
                            <p className="sue-orders-more-items">

                                + {remainingItems} more
                                order line{
                                    remainingItems === 1
                                        ? ''
                                        : 's'
                                }

                            </p>
                        )}

                    </div>
                ) : (
                    <p className="sue-orders-card-empty">

                        Book details are currently
                        unavailable.

                    </p>
                )}

                <div className="sue-orders-card-information">

                    {content.showPaymentStatus && (
                        <div className="sue-orders-information-item">

                            <CreditCard
                                size={20}
                                strokeWidth={1.7}
                                aria-hidden="true"
                            />

                            <div>

                                <span>Payment</span>

                                <strong>
                                    {getPaymentMethodLabel(
                                        order.paymentMethod
                                    )}
                                </strong>

                                <OrderStatusBadge
                                    status={
                                        order.paymentStatus
                                    }
                                    label={
                                        order.paymentStatusLabel
                                    }
                                />

                            </div>

                        </div>
                    )}

                    {content.showFulfilmentStatus && (
                        <div className="sue-orders-information-item">

                            <Truck
                                size={20}
                                strokeWidth={1.7}
                                aria-hidden="true"
                            />

                            <div>

                                <span>Fulfilment</span>

                                <strong>
                                    {normalizeText(
                                        typeof order.deliveryMethod === 'string'
                                            ? order.deliveryMethod
                                            : order.deliveryMethod?.name,
                                        'Delivery information'
                                    )}
                                </strong>

                                <OrderStatusBadge
                                    status={
                                        order.fulfilmentStatus
                                    }
                                    label={
                                        order.fulfilmentStatusLabel
                                    }
                                />

                            </div>

                        </div>
                    )}

                </div>

            </div>

            <footer className="sue-orders-card-footer">

                <div className="sue-orders-card-total">

                    <span>Order total</span>

                    <strong>
                        {formatMoney(total, currency)}
                    </strong>

                </div>

                <div className="sue-orders-card-actions">

                    {canTrack && (
                        <Link
                            to={`${orderPath}#tracking`}
                            className="sue-orders-button sue-orders-button--secondary"
                        >
                            <Truck size={16} />

                            Track order

                        </Link>
                    )}

                    {orderId && (
                        <Link
                            to={orderPath}
                            className="sue-orders-button sue-orders-button--primary"
                        >
                            View details

                            <ArrowRight size={16} />

                        </Link>
                    )}

                </div>

            </footer>

        </article>
    )
}

/* =========================================================
   FILTER FIELD
   ========================================================= */

function FilterSelect({
    label,
    value,
    options,
    onChange,
}) {
    const id = useId()

    return (
        <div className="sue-orders-filter-field">

            <label htmlFor={id}>
                {label}
            </label>

            <select
                id={id}
                value={value}
                onChange={(event) =>
                    onChange(event.target.value)
                }
            >
                {options.map((option) => (
                    <option
                        key={option.value}
                        value={option.value}
                    >
                        {option.label}
                    </option>
                ))}

            </select>

        </div>
    )
}

function FilterDate({
    label,
    value,
    min,
    max,
    onChange,
}) {
    const id = useId()

    return (
        <div className="sue-orders-filter-field">

            <label htmlFor={id}>
                {label}
            </label>

            <input
                id={id}
                type="date"
                value={value}
                min={min || undefined}
                max={max || undefined}
                onChange={(event) =>
                    onChange(event.target.value)
                }
            />

        </div>
    )
}

/* =========================================================
   SEARCH AND FILTER TOOLBAR
   ========================================================= */

function OrdersToolbar({
    content,
    filters,
    onApply,
    onReset,
    onRefresh,
    loading,
}) {
    const [draft, setDraft] =
        useState(filters)

    const [filtersOpen, setFiltersOpen] =
        useState(false)

    const [validationError, setValidationError] =
        useState('')

    const filterPanelId = useId()

    function updateDraft(key, value) {
        setDraft((previous) => ({
            ...previous,
            [key]: value,
        }))

        setValidationError('')
    }

    function handleSubmit(event) {
        event.preventDefault()

        if (
            draft.createdFrom &&
            draft.createdTo &&
            draft.createdFrom > draft.createdTo
        ) {
            setValidationError(
                'The start date must be before or equal to the end date.'
            )

            return
        }

        onApply({
            ...draft,
            search: normalizeText(
                draft.search
            ).slice(0, 120),
        })
    }

    function handleReset() {
        setDraft({
            ...DEFAULT_FILTERS,
        })

        setValidationError('')

        onReset()
    }

    const activeFilters =
        hasActiveFilters(filters)

    return (
        <form
            className="sue-orders-toolbar"
            onSubmit={handleSubmit}
        >
            <div className="sue-orders-toolbar-main">

                {content.showSearch && (
                    <div className="sue-orders-search">

                        <Search
                            size={19}
                            aria-hidden="true"
                        />

                        <input
                            type="search"
                            aria-label="Search orders"
                            placeholder={
                                content.searchPlaceholder
                            }
                            value={draft.search}
                            maxLength={120}
                            onChange={(event) =>
                                updateDraft(
                                    'search',
                                    event.target.value
                                )
                            }
                        />

                        {draft.search && (
                            <button
                                type="button"
                                className="sue-orders-search-clear"
                                aria-label="Clear search"
                                onClick={() =>
                                    updateDraft(
                                        'search',
                                        ''
                                    )
                                }
                            >
                                <X size={16} />

                            </button>
                        )}

                        <button
                            type="submit"
                            className="sue-orders-search-submit"
                        >
                            Search

                        </button>

                    </div>
                )}

                <div className="sue-orders-toolbar-actions">

                    {content.showFilters && (
                        <button
                            type="button"
                            className={[
                                'sue-orders-button',
                                'sue-orders-button--secondary',
                                filtersOpen
                                    ? 'sue-orders-filter-toggle--active'
                                    : '',
                            ].filter(Boolean).join(' ')}
                            aria-expanded={filtersOpen}
                            aria-controls={filterPanelId}
                            onClick={() =>
                                setFiltersOpen(
                                    (previous) => !previous
                                )
                            }
                        >
                            <SlidersHorizontal
                                size={17}
                            />

                            Filters

                        </button>
                    )}

                    {content.showRefresh && (
                        <button
                            type="button"
                            className="sue-orders-button sue-orders-button--secondary"
                            disabled={loading}
                            onClick={onRefresh}
                        >
                            <RefreshCw
                                size={17}
                                className={
                                    loading
                                        ? 'sue-orders-spinner'
                                        : undefined
                                }
                            />

                            Refresh

                        </button>
                    )}

                </div>

            </div>

            {content.showFilters && filtersOpen && (
                <div
                    id={filterPanelId}
                    className="sue-orders-filter-panel"
                >
                    <div className="sue-orders-filter-grid">

                        <FilterSelect
                            label="Order status"
                            value={draft.status}
                            options={
                                ORDER_STATUS_OPTIONS
                            }
                            onChange={(value) =>
                                updateDraft(
                                    'status',
                                    value
                                )
                            }
                        />

                        <FilterSelect
                            label="Payment status"
                            value={draft.paymentStatus}
                            options={
                                PAYMENT_STATUS_OPTIONS
                            }
                            onChange={(value) =>
                                updateDraft(
                                    'paymentStatus',
                                    value
                                )
                            }
                        />

                        <FilterSelect
                            label="Delivery status"
                            value={draft.fulfilmentStatus}
                            options={
                                FULFILMENT_STATUS_OPTIONS
                            }
                            onChange={(value) =>
                                updateDraft(
                                    'fulfilmentStatus',
                                    value
                                )
                            }
                        />

                        <FilterSelect
                            label="Sort by"
                            value={draft.sort}
                            options={SORT_OPTIONS}
                            onChange={(value) =>
                                updateDraft(
                                    'sort',
                                    value
                                )
                            }
                        />

                        <FilterDate
                            label="From date"
                            value={draft.createdFrom}
                            max={draft.createdTo}
                            onChange={(value) =>
                                updateDraft(
                                    'createdFrom',
                                    value
                                )
                            }
                        />

                        <FilterDate
                            label="To date"
                            value={draft.createdTo}
                            min={draft.createdFrom}
                            onChange={(value) =>
                                updateDraft(
                                    'createdTo',
                                    value
                                )
                            }
                        />

                    </div>

                    {validationError && (
                        <p
                            className="sue-orders-filter-error"
                            role="alert"
                        >
                            {validationError}
                        </p>
                    )}

                    <div className="sue-orders-filter-actions">

                        <button
                            type="button"
                            className="sue-orders-button sue-orders-button--secondary"
                            onClick={handleReset}
                        >
                            Reset filters

                        </button>

                        <button
                            type="submit"
                            className="sue-orders-button sue-orders-button--primary"
                        >
                            Apply filters

                        </button>

                    </div>

                </div>
            )}

            {activeFilters && (
                <div className="sue-orders-active-filters">

                    <span>
                        Search or filters applied
                    </span>

                    <button
                        type="button"
                        onClick={handleReset}
                    >
                        Clear all

                        <X size={14} />

                    </button>

                </div>
            )}

        </form>
    )
}

/* =========================================================
   PAGINATION
   ========================================================= */

function OrdersPagination({
    pagination,
    page,
    onPageChange,
}) {
    if (!pagination) {
        return null
    }

    const totalPages =
        pagination.totalPages

    if (
        page === 1 &&
        !pagination.hasNextPage &&
        (
            totalPages === null ||
            totalPages <= 1
        )
    ) {
        return null
    }

    const firstPage =
        totalPages !== null
            ? Math.max(
                1,
                Math.min(
                    page - 2,
                    totalPages - 4
                )
            )
            : page

    const lastPage =
        totalPages !== null
            ? Math.min(
                totalPages,
                firstPage + 4
            )
            : page

    const pages = []

    for (
        let number = firstPage;
        number <= lastPage;
        number += 1
    ) {
        pages.push(number)
    }

    return (
        <nav
            className="sue-orders-pagination"
            aria-label="Order history pagination"
        >
            <button
                type="button"
                className="sue-orders-page-navigation"
                disabled={page <= 1}
                onClick={() =>
                    onPageChange(page - 1)
                }
            >
                <ChevronLeft size={18} />

                <span>Previous</span>

            </button>

            <div className="sue-orders-page-numbers">

                {pages.map((number) => (
                    <button
                        key={number}
                        type="button"
                        className={[
                            'sue-orders-page-number',
                            number === page
                                ? 'sue-orders-page-number--active'
                                : '',
                        ].filter(Boolean).join(' ')}
                        aria-label={`Page ${number}`}
                        aria-current={
                            number === page
                                ? 'page'
                                : undefined
                        }
                        onClick={() =>
                            onPageChange(number)
                        }
                    >
                        {number}

                    </button>
                ))}

            </div>

            <button
                type="button"
                className="sue-orders-page-navigation"
                disabled={
                    !pagination.hasNextPage
                }
                onClick={() =>
                    onPageChange(page + 1)
                }
            >
                <span>Next</span>

                <ChevronRight size={18} />

            </button>

        </nav>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function OrdersLoading() {
    return (
        <section
            className="sue-orders-loading"
            role="status"
            aria-live="polite"
        >
            <div className="sue-orders-loading-label">

                <LoaderCircle
                    size={23}
                    className="sue-orders-spinner"
                />

                Loading your orders...

            </div>

            {[1, 2, 3].map((number) => (
                <div
                    key={number}
                    className="sue-orders-skeleton"
                    aria-hidden="true"
                >
                    <div className="sue-orders-skeleton-header">

                        <span />

                        <span />

                    </div>

                    <div className="sue-orders-skeleton-body">

                        <div />

                        <section>

                            <span />

                            <span />

                            <span />

                        </section>

                    </div>

                    <div className="sue-orders-skeleton-footer">

                        <span />

                        <span />

                    </div>

                </div>
            ))}

        </section>
    )
}

/* =========================================================
   SHARED PAGE STATE
   ========================================================= */

function OrdersState({
    icon: Icon,
    heading,
    description,
    children,
    error = false,
}) {
    return (
        <section
            className="sue-orders-state"
            role={error ? 'alert' : undefined}
        >
            <div
                className={[
                    'sue-orders-state-icon',
                    error
                        ? 'sue-orders-state-icon--error'
                        : '',
                ].filter(Boolean).join(' ')}
            >
                <Icon
                    size={37}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />

            </div>

            <h2>{heading}</h2>

            <p>{description}</p>

            {children && (
                <div className="sue-orders-state-actions">

                    {children}

                </div>
            )}

        </section>
    )
}

/* =========================================================
   SUPPORT SECTION
   ========================================================= */

function OrdersSupport({ content }) {
    return (
        <section className="sue-orders-support">

            <div className="sue-orders-support-icon">

                <Headphones
                    size={26}
                    strokeWidth={1.6}
                    aria-hidden="true"
                />

            </div>

            <div className="sue-orders-support-copy">

                <h2>{content.supportHeading}</h2>

                <p>
                    {content.supportDescription}
                </p>

            </div>

            <Link to={content.supportPath}>

                Contact support

                <ArrowRight size={17} />

            </Link>

        </section>
    )
}

/* =========================================================
   AUTHENTICATED ORDER HISTORY EXPERIENCE
   ========================================================= */

function OrdersExperience({
    content,
    identity,
    enabled,
}) {
    const [filters, setFilters] =
        useState({
            ...DEFAULT_FILTERS,
        })

    const [page, setPage] =
        useState(1)

    const [toolbarVersion, setToolbarVersion] =
        useState(0)
    const [orderView, setOrderView] = useState('list')

    const pageSize =
        normalizeInteger(
            content.pageSize,
            10,
            1,
            100
        )

    const result = useCustomerOrders({
        enabled,
        identity,
        filters,
        page,
        pageSize,
    })

    const activeFilters =
        hasActiveFilters(filters)

    const loading =
        result.status === 'loading'

    function handleApplyFilters(nextFilters) {
        setFilters(nextFilters)

        setPage(1)
    }

    function handleResetFilters() {
        setFilters({
            ...DEFAULT_FILTERS,
        })

        setPage(1)

        setToolbarVersion(
            (previous) => previous + 1
        )
    }

    function handlePageChange(nextPage) {
        if (
            !Number.isInteger(nextPage) ||
            nextPage < 1 ||
            nextPage === page
        ) {
            return
        }

        const totalPages =
            result.pagination?.totalPages

        if (
            totalPages !== null &&
            totalPages !== undefined &&
            nextPage > totalPages
        ) {
            return
        }

        setPage(nextPage)
    }

    if (!enabled) {
        return (
            <OrdersState
                icon={Package}
                heading={
                    content.unavailableHeading
                }
                description={
                    content.unavailableDescription
                }
            >
                <Link
                    to={content.accountPath}
                    className="sue-orders-button sue-orders-button--secondary"
                >
                    <ArrowLeft size={17} />

                    Back to account

                </Link>

            </OrdersState>
        )
    }

    return (
        <>
            <OrdersToolbar
                key={toolbarVersion}
                content={content}
                filters={filters}
                loading={loading}
                onApply={handleApplyFilters}
                onReset={handleResetFilters}
                onRefresh={result.refresh}
            />

            {loading ? (
                <OrdersLoading />
            ) : result.status === 'error' ? (
                <OrdersState
                    icon={CircleAlert}
                    heading="Unable to load orders"
                    description={result.error}
                    error
                >
                    <button
                        type="button"
                        className="sue-orders-button sue-orders-button--primary"
                        onClick={result.refresh}
                    >
                        <RefreshCw size={17} />

                        Try again

                    </button>

                </OrdersState>
            ) : result.items.length === 0 ? (
                <OrdersState
                    icon={ShoppingBag}
                    heading={
                        page > 1
                            ? 'No orders on this page'
                            : activeFilters
                                ? content.noResultsHeading
                                : content.emptyHeading
                    }
                    description={
                        page > 1
                            ? 'Return to the first page to refresh your order history.'
                            : activeFilters
                                ? content.noResultsDescription
                                : content.emptyDescription
                    }
                >
                    {page > 1 ? (
                        <button
                            type="button"
                            className="sue-orders-button sue-orders-button--secondary"
                            onClick={() => setPage(1)}
                        >
                            Return to first page

                        </button>
                    ) : activeFilters ? (
                        <button
                            type="button"
                            className="sue-orders-button sue-orders-button--secondary"
                            onClick={handleResetFilters}
                        >
                            Clear filters

                        </button>
                    ) : (
                        <Link
                            to={content.booksPath}
                            className="sue-orders-button sue-orders-button--primary"
                        >
                            Browse books

                            <ArrowRight size={17} />

                        </Link>
                    )}

                </OrdersState>
            ) : (
                <>
                    <div
                        className="sue-orders-results"
                        aria-live="polite"
                    >
                        <span>

                            {result.pagination?.total !== null &&
                                result.pagination?.total !== undefined
                                ? `${result.pagination.total} order${result.pagination.total === 1 ? '' : 's'} found`
                                : `${result.items.length} order${result.items.length === 1 ? '' : 's'} displayed`}

                        </span>

                        <span>

                            Page {page}

                            {result.pagination?.totalPages
                                ? ` of ${result.pagination.totalPages}`
                                : ''}

                        </span>

                    </div>

                    <div className="sue-v2-customer-view" role="group" aria-label="Display layout">
                            {[['list', 'List'], ['grid', 'Gallery']].map(([value, label]) => (
                                <button type="button" key={value} aria-pressed={orderView === value}
                                    onClick={() => setOrderView(value)}>{label}</button>
                            ))}
                        </div>

                    <div className="sue-orders-list sue-v2-order-list" data-view={orderView}>

                        {result.items.map((order) => (
                            <OrderCard
                                key={order.id}
                                order={order}
                                content={content}
                            />
                        ))}

                    </div>

                    <OrdersPagination
                        pagination={result.pagination}
                        page={page}
                        onPageChange={handlePageChange}
                    />
                </>
            )}
        </>
    )
}

/* =========================================================
   MAIN ORDERS PAGE
   ========================================================= */

export default function OrdersPage({
    content: providedContent,
}) {
    const auth = useOptionalAuth()

    const content = {
        ...DEFAULT_CONTENT,
        ...providedContent,

        booksPath: normalizeInternalPath(
            providedContent?.booksPath,
            DEFAULT_CONTENT.booksPath
        ),

        accountPath: normalizeInternalPath(
            providedContent?.accountPath,
            DEFAULT_CONTENT.accountPath
        ),

        loginPath: normalizeInternalPath(
            providedContent?.loginPath,
            DEFAULT_CONTENT.loginPath
        ),

        supportPath: normalizeInternalPath(
            providedContent?.supportPath,
            DEFAULT_CONTENT.supportPath
        ),

        ordersPath: normalizeInternalPath(
            providedContent?.ordersPath,
            DEFAULT_CONTENT.ordersPath
        ),
    }

    const serviceStatus =
        getOrdersServiceStatus()

    const initializing =
        auth?.isInitializing === true

    const authenticated =
        auth?.authAvailable === true &&
        auth?.isAuthenticated === true &&
        auth?.status === 'authenticated' &&
        auth?.isMock !== true &&
        auth?.requiresEmailVerification !== true

    const identity = authenticated
        ? normalizeId(
            auth?.customer?.id ??
            auth?.customer?.publicId
        )
        : ''

    /*
     * Read-only order history.
     *
     * Keep disabled until the authorized
     * backend and test accounts are available.
     *
     * Client-side flags do not replace
     * server-side access control.
     */

    const ordersEnabled =
        ordersConfig.historyEnabled &&
        serviceStatus?.ordersEnabled === true &&
        serviceStatus?.isMock === false &&
        authenticated &&
        Boolean(identity)

    /* =====================================================
       PAGE METADATA
       ===================================================== */

    useEffect(() => {
        const previousTitle =
            document.title

        document.title =
            'My orders | SUE'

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

            document.head.appendChild(robots)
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
        <div className="sue-orders-page sue-v2-customer sue-v2-orders">

            <div className="sue-orders-container">

                <nav
                    className="sue-orders-breadcrumb"
                    aria-label="Breadcrumb"
                >
                    <Link to={content.accountPath}>

                        <ArrowLeft size={15} />

                        My account

                    </Link>

                    <ChevronRight
                        size={14}
                        aria-hidden="true"
                    />

                    <span aria-current="page">

                        My orders

                    </span>

                </nav>

                <header className="sue-orders-heading">

                    <div>

                        <span className="sue-orders-eyebrow">

                            {content.eyebrow}

                        </span>

                        <h1>{content.heading}</h1>

                        <p>{content.description}</p>

                    </div>

                    <div className="sue-v2-orders-photo" aria-hidden="true" />

                </header>

                {initializing ? (
                    <OrdersLoading />
                ) : !authenticated ? (
                    <OrdersState
                        icon={Package}
                        heading="Sign in to view your orders"
                        description="Your order history is available through your customer account."
                    >
                        <Link
                            to={content.loginPath}
                            className="sue-orders-button sue-orders-button--primary"
                        >
                            Sign in

                            <ArrowRight size={17} />

                        </Link>

                    </OrdersState>
                ) : (
                    <OrdersExperience
                        key={identity || 'unavailable'}
                        identity={identity}
                        enabled={ordersEnabled}
                        content={content}
                    />
                )}

                {content.showSupport && (
                    <OrdersSupport
                        content={content}
                    />
                )}

            </div>

        </div>
    )
}