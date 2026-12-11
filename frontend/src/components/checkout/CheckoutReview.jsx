import {
    checkoutConfig,
} from '../../config/env.js'

import {
    useId,
    useState,
} from 'react'

import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    CheckCircle2,
    CircleAlert,
    ClipboardCheck,
    CreditCard,
    FileText,
    Info,
    LoaderCircle,
    Mail,
    MapPin,
    Package,
    Pencil,
    Phone,
    Receipt,
    RefreshCw,
    ShoppingBag,
    Truck,
    UserRound,
} from 'lucide-react'

import { Link } from 'react-router-dom'

import './CheckoutReview.css'
import './EditorialCommerce.css'

/* =========================================================
   SUE — CHECKOUT REVIEW
   ========================================================= */

const DEFAULT_CONTENT = Object.freeze({
    heading: 'Review your order',

    description:
        'Review your information and order details before completing checkout.',

    customerHeading:
        'Customer information',

    deliveryAddressHeading:
        'Delivery address',

    billingAddressHeading:
        'Billing address',

    deliveryMethodHeading:
        'Delivery method',

    paymentMethodHeading:
        'Payment method',

    itemsHeading:
        'Your books',

    pricingHeading:
        'Pricing breakdown',

    termsHeading:
        'Terms and privacy policy',

    backLabel:
        'Back to payment',

    continueLabel:
        'Complete checkout preview',

    editLabel:
        'Edit',

    termsPath:
        '/terms',

    privacyPolicyPath:
        '/privacy-policy',

    showImages:
        true,

    showAuthors:
        true,

    showFormats:
        true,

    showEditActions:
        true,

    showBillingAddress:
        true,

    showOrderNotes:
        true,

    showPricing:
        true,

    showTerms:
        true,

    requireTerms:
        true,

    requirePrivacyPolicy:
        true,
})

const PAYMENT_LABELS = Object.freeze({
    mpesa: 'M-Pesa',

    'm-pesa': 'M-Pesa',

    m_pesa: 'M-Pesa',

    card: 'Credit or debit card',

    card_gateway: 'Credit or debit card',

    cash_on_delivery: 'Cash on delivery',

    cod: 'Cash on delivery',

    bank_transfer: 'Bank transfer',
})

const PICKUP_TYPES = new Set([
    'pickup',
    'pickup_point',
    'store',
    'store_pickup',
    'collection',
])

const DIGITAL_TYPES = new Set([
    'digital',
    'digital_delivery',
])

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function normalizeText(
    value,
    fallback = '',
    maximumLength = 500
) {
    if (typeof value !== 'string') {
        return fallback
    }

    return (
        value
            .trim()
            .slice(0, maximumLength) ||
        fallback
    )
}

function normalizeIdentifier(value) {
    if (
        typeof value !== 'string' &&
        typeof value !== 'number'
    ) {
        return ''
    }

    const identifier =
        String(value).trim()

    return /^[A-Za-z0-9_-]{1,128}$/.test(
        identifier
    )
        ? identifier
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
        amount >= 0 &&
        Number.isSafeInteger(
            Math.round(amount * 100)
        )
        ? amount
        : null
}

function normalizeCurrency(value) {
    const currency =
        normalizeText(value)
            .toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : null
}

function normalizeCode(value) {
    const code =
        normalizeText(value)
            .toLowerCase()

    return /^[a-z0-9_-]{1,80}$/.test(code)
        ? code
        : ''
}

function normalizeContent(content) {
    return {
        ...DEFAULT_CONTENT,

        ...(
            isObject(content)
                ? content
                : {}
        ),
    }
}

function normalizeInternalPath(
    value,
    fallback
) {
    const path =
        normalizeText(value)

    if (
        !path.startsWith('/') ||
        path.startsWith('//') ||
        path.includes('\\') ||
        /[\u0000-\u001f]/.test(path)
    ) {
        return fallback
    }

    return path
}

function normalizeImage(value) {
    const image =
        normalizeText(value)

    if (
        !image ||
        typeof window === 'undefined'
    ) {
        return ''
    }

    try {
        const url = new URL(
            image,
            window.location.origin
        )

        if (
            url.origin ===
            window.location.origin &&
            ['http:', 'https:'].includes(
                url.protocol
            )
        ) {
            return url.href
        }
    } catch {
        return ''
    }

    return ''
}

function formatMoney(
    value,
    currency = 'KES'
) {
    const amount =
        normalizeAmount(value)

    if (amount === null) {
        return 'Not calculated'
    }

    return new Intl.NumberFormat(
        'en-KE',
        {
            style: 'currency',

            currency,

            minimumFractionDigits: 0,

            maximumFractionDigits: 2,
        }
    ).format(amount)
}

function getErrorMessage(error) {
    if (typeof error === 'string') {
        return error.trim()
    }

    return normalizeText(
        error?.message
    )
}

/* =========================================================
   CUSTOMER INFORMATION
   ========================================================= */

function normalizeCustomer(customer) {
    const source =
        isObject(customer)
            ? customer
            : {}

    const firstName =
        normalizeText(
            source.firstName ??
            source.first_name,
            '',
            100
        )

    const lastName =
        normalizeText(
            source.lastName ??
            source.last_name,
            '',
            100
        )

    const email =
        normalizeText(
            source.email,
            '',
            254
        ).toLowerCase()

    const phone =
        normalizeText(
            source.phone ??
            source.phoneNumber ??
            source.phone_number,
            '',
            30
        )

    const fullName =
        [
            firstName,
            lastName,
        ]
            .filter(Boolean)
            .join(' ')

    const validEmail =
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
            email
        )

    const validPhone =
        /^\+?[0-9]{7,15}$/.test(
            phone.replace(
                /[\s()-]/g,
                ''
            )
        )

    return {
        firstName,

        lastName,

        fullName,

        email,

        phone,

        valid:
            Boolean(firstName) &&
            Boolean(lastName) &&
            validEmail &&
            validPhone,
    }
}

/* =========================================================
   ADDRESS INFORMATION
   ========================================================= */

function normalizeAddress(address) {
    if (!isObject(address)) {
        return null
    }

    const firstName =
        normalizeText(
            address.firstName ??
            address.first_name
        )

    const lastName =
        normalizeText(
            address.lastName ??
            address.last_name
        )

    const recipient =
        normalizeText(
            address.recipientName ??
            address.fullName ??
            address.name,
            [
                firstName,
                lastName,
            ]
                .filter(Boolean)
                .join(' ')
        )

    const addressLine1 =
        normalizeText(
            address.addressLine1 ??
            address.address_line_1 ??
            address.line1 ??
            address.streetAddress ??
            address.address
        )

    const addressLine2 =
        normalizeText(
            address.addressLine2 ??
            address.address_line_2 ??
            address.line2 ??
            address.apartment
        )

    const city =
        normalizeText(
            address.city ??
            address.town
        )

    const county =
        normalizeText(
            address.county ??
            address.state ??
            address.region
        )

    const area =
        normalizeText(
            address.area ??
            address.neighborhood
        )

    const postalCode =
        normalizeText(
            address.postalCode ??
            address.postal_code
        )

    const country =
        normalizeText(
            address.countryCode ??
            address.country
        )

    const landmark =
        normalizeText(
            address.landmark
        )

    const phone =
        normalizeText(
            address.phone ??
            address.phoneNumber
        )

    const countryLabel =
        country.toUpperCase() === 'KE'
            ? 'Kenya'
            : country

    const locality =
        [
            area,
            city,
            county,
            postalCode,
        ]
            .filter(Boolean)
            .filter(
                (value, index, values) =>
                    values.indexOf(value) === index
            )
            .join(', ')

    const lines = [
        recipient,
        addressLine1,
        addressLine2,
        locality,
        countryLabel,
    ].filter(Boolean)

    return {
        recipient,

        addressLine1,

        addressLine2,

        city,

        county,

        area,

        postalCode,

        country,

        landmark,

        phone,

        lines,

        valid:
            Boolean(addressLine1) &&
            Boolean(city || county) &&
            Boolean(country),
    }
}

/* =========================================================
   DELIVERY METHOD
   ========================================================= */

function normalizeDeliveryMethod(method) {
    if (!isObject(method)) {
        return null
    }

    const id =
        normalizeIdentifier(
            method.id ??
            method.deliveryMethodId
        )

    const type =
        normalizeCode(
            method.type ??
            method.deliveryType
        )

    const name =
        normalizeText(
            method.name ??
            method.label
        )

    const requiresPickupPoint =
        method.requiresPickupPoint === true ||
        PICKUP_TYPES.has(type)

    const isDigital =
        DIGITAL_TYPES.has(type)

    const requiresAddress =
        !isDigital &&
        !requiresPickupPoint &&
        method.requiresAddress !== false

    return {
        id,

        code:
            normalizeCode(method.code),

        name,

        type,

        provider:
            normalizeText(
                method.provider
            ),

        description:
            normalizeText(
                method.description
            ),

        estimatedDelivery:
            normalizeText(
                method.estimatedDelivery ??
                method.estimatedDeliveryLabel
            ),

        fee:
            normalizeAmount(
                method.fee ??
                method.price
            ),

        currency:
            normalizeCurrency(
                method.currency
            ),

        available:
            method.available === true &&
            method.enabled !== false,

        requiresPickupPoint,

        requiresAddress,

        isDigital,
    }
}

/* =========================================================
   PICKUP POINT
   ========================================================= */

function normalizePickupPoint(point) {
    if (!isObject(point)) {
        return null
    }

    return {
        id:
            normalizeIdentifier(
                point.id ??
                point.pickupPointId
            ),

        name:
            normalizeText(
                point.name ??
                point.label
            ),

        address:
            normalizeText(
                point.address ??
                point.addressLine1
            ),

        area:
            normalizeText(
                point.area
            ),

        city:
            normalizeText(
                point.city
            ),

        county:
            normalizeText(
                point.county
            ),

        landmark:
            normalizeText(
                point.landmark
            ),

        openingHours:
            normalizeText(
                point.openingHours
            ),

        available:
            point.available === true &&
            point.enabled !== false,
    }
}

/* =========================================================
   PAYMENT METHOD
   ========================================================= */

function normalizePaymentMethod(method) {
    if (!isObject(method)) {
        return null
    }

    const code =
        normalizeCode(
            method.code ??
            method.method
        )

    if (!code) {
        return null
    }

    return {
        id:
            normalizeIdentifier(
                method.id
            ) || code,

        code,

        name:
            normalizeText(
                method.name ??
                method.label,
                PAYMENT_LABELS[code] ||
                'Payment method'
            ),

        provider:
            normalizeText(
                method.provider
            ),

        description:
            normalizeText(
                method.description
            ),

        currency:
            normalizeCurrency(
                method.currency
            ),

        minimumAmount:
            normalizeAmount(
                method.minimumAmount
            ),

        maximumAmount:
            normalizeAmount(
                method.maximumAmount
            ),

        available:
            method.enabled === true &&
            method.available === true &&
            method.eligible !== false,
    }
}

/* =========================================================
   CART ITEMS
   ========================================================= */

function normalizeCartItem(
    item,
    index,
    currency
) {
    if (!isObject(item)) {
        return null
    }

    const book =
        item.book ??
        item.product ??
        {}

    const id =
        normalizeIdentifier(
            item.cartItemId ??
            item.id
        )

    const bookId =
        normalizeIdentifier(
            item.bookId ??
            book.id
        )

    const quantity =
        normalizeAmount(
            item.quantity
        )

    const unitPrice =
        normalizeAmount(
            item.unitPrice ??
            item.price ??
            book.price
        )

    const itemCurrency =
        normalizeCurrency(
            item.currency ??
            book.currency ??
            currency
        )

    const valid =
        Boolean(id || bookId) &&
        Number.isInteger(quantity) &&
        quantity >= 1 &&
        quantity <= 99 &&
        unitPrice !== null &&
        itemCurrency === currency &&
        item.isAvailable !== false &&
        item.inStock !== false &&
        item.hasInvalidQuantity !== true

    const lineTotal =
        valid
            ? normalizeAmount(
                Math.round(
                    unitPrice *
                    quantity *
                    100
                ) / 100
            )
            : null

    return {
        id:
            id ||
            bookId ||
            `item-${index}`,

        bookId,

        title:
            normalizeText(
                item.title ??
                book.title,
                'Book'
            ),

        author:
            normalizeText(
                item.author ??
                book.author
            ),

        format:
            normalizeText(
                item.format ??
                book.format
            ),

        image:
            normalizeImage(
                item.image ??
                item.coverImage ??
                book.image ??
                book.coverImage
            ),

        quantity,

        unitPrice,

        lineTotal,

        currency:
            itemCurrency,

        valid:
            valid &&
            lineTotal !== null,
    }
}

function normalizeCart(
    cart,
    providedItems,
    currency
) {
    const source =
        providedItems ??
        cart?.items ??
        cart?.cartItems ??
        cart?.cart?.items ??
        []

    const rawItems =
        Array.isArray(source)
            ? source
            : []

    const items =
        rawItems
            .map(
                (item, index) =>
                    normalizeCartItem(
                        item,
                        index,
                        currency
                    )
            )
            .filter(Boolean)

    const hasInvalidItems =
        !Array.isArray(source) ||
        rawItems.length !== items.length ||
        items.some(
            (item) => !item.valid
        ) ||
        cart?.hasInvalidItems === true ||
        cart?.hasUnavailableItems === true ||
        cart?.hasInvalidQuantities === true

    const itemCount =
        items.reduce(
            (total, item) =>
                total +
                (
                    Number.isInteger(
                        item.quantity
                    )
                        ? item.quantity
                        : 0
                ),
            0
        )

    return {
        items,

        itemCount,

        hasInvalidItems,

        isEmpty:
            items.length === 0,
    }
}

/* =========================================================
   PREVIEW QUOTE
   ========================================================= */

function normalizePreviewQuote(
    quoteState,
    currency
) {
    const quote =
        quoteState?.quote

    if (
        !isObject(quote) ||
        !isObject(quote.totals)
    ) {
        return null
    }

    const totals =
        quote.totals

    const id =
        normalizeIdentifier(
            quote.id ??
            quote.quoteId
        )

    const quoteCurrency =
        normalizeCurrency(
            totals.currency ??
            quote.currency
        )

    const subtotal =
        normalizeAmount(
            totals.subtotal
        )

    const deliveryFee =
        normalizeAmount(
            totals.deliveryFee ??
            totals.shippingFee
        )

    const discount =
        normalizeAmount(
            totals.discount ??
            totals.discountTotal
        )

    const tax =
        normalizeAmount(
            totals.tax ??
            totals.taxTotal
        )

    const total =
        normalizeAmount(
            totals.total ??
            totals.grandTotal
        )

    const expiresAt =
        Date.parse(
            quote.expiresAt
        )

    const amounts = [
        subtotal,
        deliveryFee,
        discount,
        tax,
        total,
    ]

    const hasValidAmounts =
        amounts.every(
            (amount) =>
                amount !== null
        )

    const arithmeticValid =
        hasValidAmounts &&
        (
            Math.round(subtotal * 100) +
            Math.round(deliveryFee * 100) +
            Math.round(tax * 100) -
            Math.round(discount * 100)
        ) === Math.round(total * 100)

    const valid =
        Boolean(id) &&
        quoteCurrency === currency &&
        quoteState.hasValidPreviewQuote === true &&
        quoteState.isLoading !== true &&
        quoteState.isRefreshing !== true &&
        !quoteState.error &&
        quote.valid === true &&
        quote.isPreview === true &&
        quote.isMock === true &&
        quote.isAuthoritative === false &&
        arithmeticValid &&
        Number.isFinite(expiresAt) &&
        expiresAt > Date.now()

    return {
        id,

        currency:
            quoteCurrency,

        subtotal,

        deliveryFee,

        discount,

        tax,

        total,

        expiresAt,

        couponCode:
            quote.coupon?.applied === true
                ? normalizeText(
                    quote.coupon.code
                )
                : '',

        deliveryMethodId:
            normalizeIdentifier(
                quote.deliveryMethodId ??
                quote.deliveryMethod?.id
            ),

        valid,
    }
}

/* =========================================================
   CHECKOUT REVIEW VALIDATION
   ========================================================= */

export function validateCheckoutReview({
    customer,
    deliveryAddress,
    billingAddress,
    billingSameAsDelivery,
    deliveryMethod,
    pickupPoint,
    paymentMethod,
    cart,
    quote,
    checkout,
    currency,
    content,
}) {
    const issues = []

    function addIssue(
        code,
        message,
        step
    ) {
        issues.push({
            code,
            message,
            step,
        })
    }

    if (!customer.valid) {
        addIssue(
            'INVALID_CUSTOMER',
            'Review your name, email address and telephone number.',
            'information'
        )
    }

    if (cart.isEmpty) {
        addIssue(
            'EMPTY_CART',
            'Your shopping cart is empty.',
            'cart'
        )
    } else if (cart.hasInvalidItems) {
        addIssue(
            'INVALID_CART',
            'Some books have invalid quantities, prices or availability.',
            'cart'
        )
    }

    const selectedDeliveryId =
        normalizeIdentifier(
            checkout.deliveryMethodId
        )

    if (
        !deliveryMethod?.available ||
        !selectedDeliveryId ||
        deliveryMethod.id !==
        selectedDeliveryId
    ) {
        addIssue(
            'INVALID_DELIVERY_METHOD',
            'Select an available delivery method.',
            'delivery'
        )
    }

    if (
        deliveryMethod?.currency &&
        deliveryMethod.currency !== currency
    ) {
        addIssue(
            'INVALID_DELIVERY_CURRENCY',
            'The delivery method does not support the checkout currency.',
            'delivery'
        )
    }

    if (
        deliveryMethod?.requiresAddress &&
        !deliveryAddress?.valid
    ) {
        addIssue(
            'INVALID_DELIVERY_ADDRESS',
            'Complete your delivery address.',
            'information'
        )
    }

    if (
        !billingSameAsDelivery &&
        !billingAddress?.valid
    ) {
        addIssue(
            'INVALID_BILLING_ADDRESS',
            'Complete your billing address.',
            'information'
        )
    }

    if (
        billingSameAsDelivery &&
        deliveryMethod?.requiresAddress &&
        !deliveryAddress?.valid
    ) {
        addIssue(
            'INVALID_SHARED_ADDRESS',
            'Your shared delivery and billing address is incomplete.',
            'information'
        )
    }

    if (
        deliveryMethod?.requiresPickupPoint
    ) {
        const selectedPickupId =
            normalizeIdentifier(
                checkout.pickupPointId
            )

        if (
            !pickupPoint?.available ||
            !selectedPickupId ||
            pickupPoint.id !==
            selectedPickupId
        ) {
            addIssue(
                'INVALID_PICKUP_POINT',
                'Select an available pickup location.',
                'delivery'
            )
        }
    }

    const selectedPaymentCode =
        normalizeCode(
            checkout.paymentMethod
        )

    if (
        !paymentMethod?.available ||
        !selectedPaymentCode ||
        paymentMethod.code !==
        selectedPaymentCode
    ) {
        addIssue(
            'INVALID_PAYMENT_METHOD',
            'Select an available payment method.',
            'payment'
        )
    }

    if (
        paymentMethod?.currency &&
        paymentMethod.currency !== currency
    ) {
        addIssue(
            'INVALID_PAYMENT_CURRENCY',
            'The payment method does not support the checkout currency.',
            'payment'
        )
    }

    if (!quote?.valid) {
        addIssue(
            'INVALID_QUOTE',
            'A valid pricing preview is required.',
            'delivery'
        )
    } else {
        if (
            quote.deliveryMethodId &&
            quote.deliveryMethodId !==
            selectedDeliveryId
        ) {
            addIssue(
                'QUOTE_DELIVERY_MISMATCH',
                'Refresh pricing for your selected delivery method.',
                'delivery'
            )
        }

        if (
            paymentMethod?.minimumAmount !== null &&
            paymentMethod?.minimumAmount !== undefined &&
            quote.total <
            paymentMethod.minimumAmount
        ) {
            addIssue(
                'PAYMENT_MINIMUM_AMOUNT',
                'The order total is below the selected payment method minimum.',
                'payment'
            )
        }

        if (
            paymentMethod?.maximumAmount !== null &&
            paymentMethod?.maximumAmount !== undefined &&
            quote.total >
            paymentMethod.maximumAmount
        ) {
            addIssue(
                'PAYMENT_MAXIMUM_AMOUNT',
                'The order total exceeds the selected payment method maximum.',
                'payment'
            )
        }
    }

    if (
        content.requireTerms !== false &&
        checkout.acceptedTerms !== true
    ) {
        addIssue(
            'TERMS_NOT_ACCEPTED',
            'Review and accept the terms and conditions.',
            'review'
        )
    }

    if (
        content.requirePrivacyPolicy !== false &&
        checkout.acceptedPrivacyPolicy !== true
    ) {
        addIssue(
            'PRIVACY_NOT_ACCEPTED',
            'Review and acknowledge the privacy policy.',
            'review'
        )
    }

    return {
        valid:
            issues.length === 0,

        issues,
    }
}

/* =========================================================
   REVIEW SECTION
   ========================================================= */

function ReviewSection({
    title,
    icon: Icon,
    children,
    editable = false,
    disabled = false,
    editLabel = 'Edit',
    onEdit,
    className = '',
}) {
    const headingId =
        useId()

    return (
        <section
            className={[
                'sue-review-section',
                className,
            ]
                .filter(Boolean)
                .join(' ')}
            aria-labelledby={headingId}
        >
            <header className="sue-review-section-header">
                <div className="sue-review-section-heading">
                    {Icon && (
                        <span className="sue-review-section-icon">
                            <Icon
                                size={19}
                                strokeWidth={1.7}
                                aria-hidden="true"
                            />
                        </span>
                    )}

                    <h3 id={headingId}>
                        {title}
                    </h3>
                </div>

                {editable &&
                    typeof onEdit === 'function' && (
                        <button
                            type="button"
                            className="sue-review-edit"
                            disabled={disabled}
                            onClick={onEdit}
                            aria-label={`Edit ${title}`}
                        >
                            <Pencil
                                size={14}
                                aria-hidden="true"
                            />

                            {editLabel}
                        </button>
                    )}
            </header>

            <div className="sue-review-section-body">
                {children}
            </div>
        </section>
    )
}

/* =========================================================
   CUSTOMER DETAILS
   ========================================================= */

function CustomerDetails({
    customer,
}) {
    return (
        <div className="sue-review-customer">
            <div className="sue-review-detail-row">
                <UserRound
                    size={17}
                    aria-hidden="true"
                />

                <div>
                    <span>Full name</span>

                    <strong>
                        {customer.fullName ||
                            'Not provided'}
                    </strong>
                </div>
            </div>

            <div className="sue-review-detail-row">
                <Mail
                    size={17}
                    aria-hidden="true"
                />

                <div>
                    <span>Email address</span>

                    <strong>
                        {customer.email ||
                            'Not provided'}
                    </strong>
                </div>
            </div>

            <div className="sue-review-detail-row">
                <Phone
                    size={17}
                    aria-hidden="true"
                />

                <div>
                    <span>Telephone number</span>

                    <strong>
                        {customer.phone ||
                            'Not provided'}
                    </strong>
                </div>
            </div>
        </div>
    )
}

/* =========================================================
   ADDRESS DETAILS
   ========================================================= */

function AddressDetails({
    address,
    sameAsDelivery = false,
}) {
    if (sameAsDelivery) {
        return (
            <div className="sue-review-inline-notice">
                <Info
                    size={17}
                    aria-hidden="true"
                />

                <p>
                    Same as delivery address.
                </p>
            </div>
        )
    }

    if (!address?.lines.length) {
        return (
            <p className="sue-review-empty-text">
                No address provided.
            </p>
        )
    }

    return (
        <div className="sue-review-address">
            <address>
                {address.lines.map(
                    (line, index) => (
                        <span
                            key={`${index}-${line}`}
                        >
                            {line}
                        </span>
                    )
                )}
            </address>

            {address.landmark && (
                <div className="sue-review-address-extra">
                    <span>Landmark</span>

                    <strong>
                        {address.landmark}
                    </strong>
                </div>
            )}

            {address.phone && (
                <div className="sue-review-address-extra">
                    <span>Telephone</span>

                    <strong>
                        {address.phone}
                    </strong>
                </div>
            )}
        </div>
    )
}

/* =========================================================
   PICKUP DETAILS
   ========================================================= */

function PickupDetails({
    pickupPoint,
}) {
    if (!pickupPoint) {
        return (
            <p className="sue-review-empty-text">
                No pickup location selected.
            </p>
        )
    }

    return (
        <div className="sue-review-pickup">
            <strong>
                {pickupPoint.name ||
                    'Pickup location'}
            </strong>

            {pickupPoint.address && (
                <p>
                    {pickupPoint.address}
                </p>
            )}

            <p>
                {[
                    pickupPoint.area,
                    pickupPoint.city,
                    pickupPoint.county,
                ]
                    .filter(Boolean)
                    .join(', ')}
            </p>

            {pickupPoint.landmark && (
                <p>
                    Landmark: {pickupPoint.landmark}
                </p>
            )}

            {pickupPoint.openingHours && (
                <p>
                    Opening hours:{' '}
                    {pickupPoint.openingHours}
                </p>
            )}
        </div>
    )
}

/* =========================================================
   DELIVERY METHOD DETAILS
   ========================================================= */

function DeliveryMethodDetails({
    method,
    pickupPoint,
    currency,
}) {
    if (!method) {
        return (
            <p className="sue-review-empty-text">
                No delivery method selected.
            </p>
        )
    }

    return (
        <div className="sue-review-delivery">
            <div className="sue-review-method-main">
                <div>
                    <strong>
                        {method.name ||
                            'Delivery method'}
                    </strong>

                    {method.provider && (
                        <p>
                            {method.provider}
                        </p>
                    )}

                    {method.estimatedDelivery && (
                        <p>
                            {method.estimatedDelivery}
                        </p>
                    )}
                </div>

                <div className="sue-review-method-price">
                    <strong>
                        {formatMoney(
                            method.fee,
                            currency
                        )}
                    </strong>

                    <span>
                        Estimated fee
                    </span>
                </div>
            </div>

            {method.description && (
                <p className="sue-review-method-description">
                    {method.description}
                </p>
            )}

            {method.requiresPickupPoint && (
                <div className="sue-review-pickup-wrapper">
                    <div className="sue-review-pickup-heading">
                        <MapPin
                            size={17}
                            aria-hidden="true"
                        />

                        <strong>
                            Pickup location
                        </strong>
                    </div>

                    <PickupDetails
                        pickupPoint={pickupPoint}
                    />
                </div>
            )}
        </div>
    )
}

/* =========================================================
   PAYMENT METHOD DETAILS
   ========================================================= */

function PaymentMethodDetails({
    method,
}) {
    if (!method) {
        return (
            <p className="sue-review-empty-text">
                No payment method selected.
            </p>
        )
    }

    return (
        <div className="sue-review-payment">
            <div className="sue-review-payment-main">
                <span className="sue-review-payment-icon">
                    <CreditCard
                        size={24}
                        aria-hidden="true"
                    />
                </span>

                <div>
                    <strong>
                        {method.name}
                    </strong>

                    {method.description && (
                        <p>
                            {method.description}
                        </p>
                    )}
                </div>
            </div>

            <div className="sue-review-inline-notice">
                <Info
                    size={17}
                    aria-hidden="true"
                />

                <p>
                    Payment preference only.
                    No transaction has been initiated.
                </p>
            </div>
        </div>
    )
}

/* =========================================================
   REVIEW BOOK ITEM
   ========================================================= */

function ReviewBookItem({
    item,
    currency,
    content,
}) {
    const [
        failedImage,
        setFailedImage,
    ] = useState('')

    const showImage =
        Boolean(item.image) &&
        failedImage !== item.image

    return (
        <li className="sue-review-book">
            {content.showImages && (
                <div className="sue-review-book-image">
                    {showImage ? (
                        <img
                            src={item.image}
                            alt=""
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() =>
                                setFailedImage(
                                    item.image
                                )
                            }
                        />
                    ) : (
                        <BookOpen
                            size={25}
                            strokeWidth={1.5}
                            aria-hidden="true"
                        />
                    )}
                </div>
            )}

            <div className="sue-review-book-content">
                <h4>
                    {item.title}
                </h4>

                {content.showAuthors &&
                    item.author && (
                        <p>
                            {item.author}
                        </p>
                    )}

                {content.showFormats &&
                    item.format && (
                        <span className="sue-review-book-format">
                            {item.format}
                        </span>
                    )}

                <span className="sue-review-book-quantity">
                    Quantity: {item.quantity ?? '—'}
                </span>

                {!item.valid && (
                    <span className="sue-review-book-error">
                        Requires cart review
                    </span>
                )}
            </div>

            <div className="sue-review-book-price">
                <strong>
                    {formatMoney(
                        item.lineTotal,
                        currency
                    )}
                </strong>

                <span>
                    {formatMoney(
                        item.unitPrice,
                        currency
                    )} each
                </span>
            </div>
        </li>
    )
}

/* =========================================================
   REVIEW ITEMS
   ========================================================= */

function ReviewItems({
    cart,
    currency,
    content,
}) {
    if (cart.isEmpty) {
        return (
            <div className="sue-review-empty">
                <ShoppingBag
                    size={32}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />

                <p>
                    Your shopping cart is empty.
                </p>

                <Link to="/books">
                    Browse books
                </Link>
            </div>
        )
    }

    return (
        <>
            <div className="sue-review-items-count">
                {cart.itemCount}{' '}

                {cart.itemCount === 1
                    ? 'item'
                    : 'items'} in your order
            </div>

            <ul className="sue-review-books">
                {cart.items.map(
                    (item, index) => (
                        <ReviewBookItem
                            key={`${item.id}-${index}`}
                            item={item}
                            currency={currency}
                            content={content}
                        />
                    )
                )}
            </ul>
        </>
    )
}

/* =========================================================
   PRICING ROW
   ========================================================= */

function PricingRow({
    label,
    amount,
    currency,
    discount = false,
}) {
    return (
        <div
            className={[
                'sue-review-pricing-row',

                discount &&
                'sue-review-pricing-row--discount',
            ]
                .filter(Boolean)
                .join(' ')}
        >
            <dt>
                {label}
            </dt>

            <dd>
                {discount &&
                    amount > 0
                    ? '−'
                    : ''}

                {formatMoney(
                    amount,
                    currency
                )}
            </dd>
        </div>
    )
}

/* =========================================================
   PRICING DETAILS
   ========================================================= */

function PricingDetails({
    quote,
    currency,
    isLoading,
    disabled,
    onRefresh,
}) {
    if (isLoading) {
        return (
            <div
                className="sue-review-pricing-loading"
                role="status"
            >
                <LoaderCircle
                    size={21}
                    className="sue-review-spinner"
                    aria-hidden="true"
                />

                <span>
                    Updating pricing preview...
                </span>
            </div>
        )
    }

    if (!quote?.valid) {
        return (
            <div className="sue-review-pricing-unavailable">
                <CircleAlert
                    size={21}
                    aria-hidden="true"
                />

                <div>
                    <strong>
                        Pricing requires review
                    </strong>

                    <p>
                        Refresh your pricing preview
                        before continuing.
                    </p>

                    {typeof onRefresh === 'function' && (
                        <button
                            type="button"
                            className="sue-review-refresh"
                            disabled={disabled}
                            onClick={() =>
                                onRefresh()
                            }
                        >
                            <RefreshCw
                                size={15}
                                aria-hidden="true"
                            />

                            Refresh pricing
                        </button>
                    )}
                </div>
            </div>
        )
    }

    return (
        <div className="sue-review-pricing">
            <dl className="sue-review-pricing-list">
                <PricingRow
                    label="Subtotal"
                    amount={quote.subtotal}
                    currency={currency}
                />

                <PricingRow
                    label="Delivery"
                    amount={quote.deliveryFee}
                    currency={currency}
                />

                <PricingRow
                    label={
                        quote.couponCode
                            ? `Discount (${quote.couponCode})`
                            : 'Discount'
                    }
                    amount={quote.discount}
                    currency={currency}
                    discount
                />

                <PricingRow
                    label="Tax"
                    amount={quote.tax}
                    currency={currency}
                />
            </dl>

            <div className="sue-review-total">
                <div>
                    <strong>
                        Preview total
                    </strong>

                    <span>
                        {currency}
                    </span>
                </div>

                <strong>
                    {formatMoney(
                        quote.total,
                        currency
                    )}
                </strong>
            </div>

            <div className="sue-review-inline-notice">
                <Info
                    size={17}
                    aria-hidden="true"
                />

                <p>
                    These totals are for demonstration
                    purposes and are not payable.
                </p>
            </div>
        </div>
    )
}

/* =========================================================
   TERMS AND PRIVACY POLICY
   ========================================================= */

function TermsAcceptance({
    checkout,
    content,
    disabled,
    onChange,
}) {
    const termsId =
        useId()

    const privacyId =
        useId()

    const termsPath =
        normalizeInternalPath(
            content.termsPath,
            '/terms'
        )

    const privacyPolicyPath =
        normalizeInternalPath(
            content.privacyPolicyPath,
            '/privacy-policy'
        )

    return (
        <div className="sue-review-terms">
            {content.requireTerms !== false && (
                <div className="sue-review-checkbox-row">
                    <input
                        id={termsId}
                        type="checkbox"
                        checked={
                            checkout.acceptedTerms === true
                        }
                        disabled={disabled}
                        onChange={(event) =>
                            onChange?.({
                                acceptedTerms:
                                    event.target.checked,
                            })
                        }
                    />

                    <div>
                        <label htmlFor={termsId}>
                            I have read and accept
                            the terms and conditions.
                        </label>

                        <Link
                            to={termsPath}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Read terms and conditions
                        </Link>
                    </div>
                </div>
            )}

            {content.requirePrivacyPolicy !== false && (
                <div className="sue-review-checkbox-row">
                    <input
                        id={privacyId}
                        type="checkbox"
                        checked={
                            checkout.acceptedPrivacyPolicy === true
                        }
                        disabled={disabled}
                        onChange={(event) =>
                            onChange?.({
                                acceptedPrivacyPolicy:
                                    event.target.checked,
                            })
                        }
                    />

                    <div>
                        <label htmlFor={privacyId}>
                            I have read and acknowledge
                            the privacy policy.
                        </label>

                        <Link
                            to={privacyPolicyPath}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Read privacy policy
                        </Link>
                    </div>
                </div>
            )}
        </div>
    )
}

/* =========================================================
   VALIDATION ISSUES
   ========================================================= */

function ReviewIssues({
    issues,
    disabled,
    onEditStep,
}) {
    if (!issues.length) {
        return null
    }

    return (
        <div
            className="sue-review-issues"
            role="status"
        >
            <CircleAlert
                size={21}
                aria-hidden="true"
            />

            <div>
                <strong>
                    Complete the following before continuing
                </strong>

                <ul>
                    {issues.map((issue) => (
                        <li key={issue.code}>
                            <span>
                                {issue.message}
                            </span>

                            {issue.step === 'cart' ? (
                                <Link to="/cart">
                                    Review cart
                                </Link>
                            ) : (
                                issue.step !== 'review' &&
                                typeof onEditStep === 'function' && (
                                    <button
                                        type="button"
                                        disabled={disabled}
                                        onClick={() =>
                                            onEditStep(
                                                issue.step
                                            )
                                        }
                                    >
                                        Review
                                    </button>
                                )
                            )}
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    )
}

/* =========================================================
   CHECKOUT REVIEW COMPONENT
   ========================================================= */

export default function CheckoutReview({
    checkout = {},

    configuration,

    cart,

    items,

    quoteState = null,

    deliveryMethods = [],

    paymentMethods = [],

    selectedDeliveryMethod:
    providedDeliveryMethod,

    selectedPickupPoint:
    providedPickupPoint,

    selectedPaymentMethod:
    providedPaymentMethod,

    currency: providedCurrency,

    content: providedContent,

    previewMode = false,

    disabled = false,

    busy = false,

    error = null,

    onChange,

    onEditStep,

    onBack,

    onRefreshQuote,

    onComplete,

    className = '',
}) {
    const [
        submitting,
        setSubmitting,
    ] = useState(false)

    const [
        submitError,
        setSubmitError,
    ] = useState('')

    const [
        attempted,
        setAttempted,
    ] = useState(false)

    const [
        previewCompleted,
        setPreviewCompleted,
    ] = useState(false)

    /* =====================================================
       CONFIGURATION
       ===================================================== */

    const content =
        normalizeContent(
            providedContent
        )

    const currency =
        normalizeCurrency(
            providedCurrency ??
            quoteState?.currency ??
            cart?.currency ??
            configuration?.currency
        ) ?? 'KES'

    const isPreviewMode =
        checkoutConfig.previewEnabled &&
        previewMode === true

    /* =====================================================
       CUSTOMER AND ADDRESSES
       ===================================================== */

    const customer =
        normalizeCustomer(
            checkout.customer
        )

    const deliveryAddress =
        normalizeAddress(
            checkout.deliveryAddress ??
            checkout.shippingAddress ??
            checkout.address
        )

    const billingSameAsDelivery =
        checkout.billingSameAsDelivery !== false

    const billingAddress =
        billingSameAsDelivery
            ? deliveryAddress
            : normalizeAddress(
                checkout.billingAddress
            )

    /* =====================================================
       DELIVERY SELECTION
       ===================================================== */

    const availableDeliveryMethods =
        Array.isArray(deliveryMethods)
            ? deliveryMethods
            : []

    const rawDeliveryMethod =
        providedDeliveryMethod ??
        availableDeliveryMethods.find(
            (method) =>
                normalizeIdentifier(
                    method.id ??
                    method.deliveryMethodId
                ) === normalizeIdentifier(
                    checkout.deliveryMethodId
                )
        ) ??
        null

    const deliveryMethod =
        normalizeDeliveryMethod(
            rawDeliveryMethod
        )

    const pickupPoints =
        Array.isArray(
            rawDeliveryMethod?.pickupPoints
        )
            ? rawDeliveryMethod.pickupPoints
            : []

    const rawPickupPoint =
        providedPickupPoint ??
        pickupPoints.find(
            (point) =>
                normalizeIdentifier(
                    point.id ??
                    point.pickupPointId
                ) === normalizeIdentifier(
                    checkout.pickupPointId
                )
        ) ??
        null

    const pickupPoint =
        normalizePickupPoint(
            rawPickupPoint
        )

    /* =====================================================
       PAYMENT SELECTION
       ===================================================== */

    const configuredPaymentMethods =
        configuration?.payments?.methods ??
        configuration?.paymentMethods ??
        []

    const availablePaymentMethods =
        Array.isArray(paymentMethods) &&
            paymentMethods.length
            ? paymentMethods
            : Array.isArray(
                configuredPaymentMethods
            )
                ? configuredPaymentMethods
                : []

    const rawPaymentMethod =
        providedPaymentMethod ??
        availablePaymentMethods.find(
            (method) =>
                normalizeCode(
                    method.code ??
                    method.method
                ) === normalizeCode(
                    checkout.paymentMethod
                )
        ) ??
        null

    const paymentMethod =
        normalizePaymentMethod(
            rawPaymentMethod
        )

    /* =====================================================
       CART AND PRICING
       ===================================================== */

    const normalizedCart =
        normalizeCart(
            cart,
            items,
            currency
        )

    const quote =
        normalizePreviewQuote(
            quoteState,
            currency
        )

    const quoteLoading =
        quoteState?.isLoading === true ||
        quoteState?.isRefreshing === true

    /* =====================================================
       VALIDATION
       ===================================================== */

    const validationInput = {
        customer,

        deliveryAddress,

        billingAddress,

        billingSameAsDelivery,

        deliveryMethod,

        pickupPoint,

        paymentMethod,

        cart:
            normalizedCart,

        quote,

        checkout,

        currency,

        content,
    }

    const validation =
        validateCheckoutReview(
            validationInput
        )

    const blockingIssues =
        validation.issues.filter(
            (issue) =>
                issue.step !== 'review'
        )

    const visibleIssues =
        attempted
            ? validation.issues
            : blockingIssues

    /* =====================================================
       COMPONENT STATUS
       ===================================================== */

    const externalError =
        getErrorMessage(error)

    const isBusy =
        busy ||
        submitting ||
        quoteLoading ||
        cart?.isLoading === true

    const controlsDisabled =
        disabled ||
        isBusy ||
        previewCompleted

    const canSubmit =
        isPreviewMode &&
        !controlsDisabled &&
        !externalError &&
        validation.valid &&
        typeof onComplete === 'function'

    const refreshQuote =
        onRefreshQuote ??
        quoteState?.refresh

    /* =====================================================
       EDIT CHECKOUT STEP
       ===================================================== */

    function handleEditStep(step) {
        if (
            isBusy ||
            typeof onEditStep !== 'function'
        ) {
            return
        }

        setSubmitError('')
        setAttempted(false)
        setPreviewCompleted(false)

        onEditStep(step)
    }

    /* =====================================================
       UPDATE ACCEPTANCE
       ===================================================== */

    function handleAcceptanceChange(patch) {
        if (
            controlsDisabled ||
            typeof onChange !== 'function'
        ) {
            return
        }

        setSubmitError('')

        onChange(patch)
    }

    /* =====================================================
       COMPLETE LOCAL PREVIEW

       This callback must not create an order,
       initiate a payment or clear the shopping cart.
       ===================================================== */

    async function handleSubmit(event) {
        event.preventDefault()

        setAttempted(true)
        setSubmitError('')

        if (
            !isPreviewMode ||
            controlsDisabled ||
            externalError
        ) {
            return
        }

        /*
         * Revalidate expiration at the moment
         * of submission.
         */

        const currentQuote =
            normalizePreviewQuote(
                quoteState,
                currency
            )

        const currentValidation =
            validateCheckoutReview({
                ...validationInput,

                quote:
                    currentQuote,
            })

        if (!currentValidation.valid) {
            setSubmitError(
                'Review the highlighted information and refresh pricing if necessary.'
            )

            return
        }

        if (
            typeof onComplete !== 'function'
        ) {
            setSubmitError(
                'Checkout preview completion is unavailable.'
            )

            return
        }

        setSubmitting(true)

        try {
            /*
             * Return preview metadata only.
             * Do not send personal information
             * or payment credentials.
             */

            const result =
                await onComplete({
                    previewOnly:
                        true,

                    isMock:
                        true,

                    isAuthoritative:
                        false,

                    quoteId:
                        currentQuote.id,

                    deliveryMethodId:
                        deliveryMethod.id,

                    pickupPointId:
                        pickupPoint?.id || null,

                    paymentMethod:
                        paymentMethod.code,

                    acceptedTerms:
                        checkout.acceptedTerms === true,

                    acceptedPrivacyPolicy:
                        checkout.acceptedPrivacyPolicy === true,
                })

            if (result?.success !== true) {
                setSubmitError(
                    result?.message ||
                    'The checkout preview could not be completed.'
                )

                return
            }

            setPreviewCompleted(true)
        } catch {
            setSubmitError(
                'Unable to complete the checkout preview. Please try again.'
            )
        } finally {
            setSubmitting(false)
        }
    }

    /* =====================================================
       BACK NAVIGATION
       ===================================================== */

    function handleBack() {
        if (
            isBusy ||
            typeof onBack !== 'function'
        ) {
            return
        }

        setPreviewCompleted(false)

        onBack()
    }

    const showEditActions =
        content.showEditActions &&
        typeof onEditStep === 'function'

    const rootClassName = [
        'sue-review sue-v2-commerce sue-v2-review',

        className,
    ]
        .filter(Boolean)
        .join(' ')

    const orderNotes =
        normalizeText(
            checkout.notes ??
            checkout.orderNotes,
            '',
            500
        )

    /* =====================================================
       COMPONENT RENDER
       ===================================================== */

    return (
        <form
            className={rootClassName}
            aria-label={content.heading}
            aria-busy={isBusy}
            onSubmit={handleSubmit}
            noValidate
        >
            <header className="sue-review-header">
                <span className="sue-review-header-icon">
                    <ClipboardCheck
                        size={26}
                        strokeWidth={1.7}
                        aria-hidden="true"
                    />
                </span>

                <div>
                    <h2>
                        {content.heading}
                    </h2>

                    <p>
                        {content.description}
                    </p>
                </div>
            </header>

            <div className="sue-review-preview-notice">
                <Info
                    size={19}
                    aria-hidden="true"
                />

                <div>
                    <strong>
                        Checkout preview
                    </strong>

                    <p>
                        This review does not place a
                        real order, reserve inventory
                        or initiate payment.
                    </p>
                </div>
            </div>

            <div className="sue-v2-review-details">
            <ReviewSection
                title={content.customerHeading}
                icon={UserRound}
                editable={showEditActions}
                disabled={isBusy}
                editLabel={content.editLabel}
                onEdit={() =>
                    handleEditStep('information')
                }
            >
                <CustomerDetails
                    customer={customer}
                />
            </ReviewSection>

            {!deliveryMethod?.isDigital &&
                !deliveryMethod?.requiresPickupPoint && (
                    <ReviewSection
                        title={content.deliveryAddressHeading}
                        icon={MapPin}
                        editable={showEditActions}
                        disabled={isBusy}
                        editLabel={content.editLabel}
                        onEdit={() =>
                            handleEditStep('information')
                        }
                    >
                        <AddressDetails
                            address={deliveryAddress}
                        />
                    </ReviewSection>
                )}

            {content.showBillingAddress && (
                <ReviewSection
                    title={content.billingAddressHeading}
                    icon={Receipt}
                    editable={showEditActions}
                    disabled={isBusy}
                    editLabel={content.editLabel}
                    onEdit={() =>
                        handleEditStep('information')
                    }
                >
                    <AddressDetails
                        address={billingAddress}
                        sameAsDelivery={
                            billingSameAsDelivery
                        }
                    />
                </ReviewSection>
            )}

            <ReviewSection
                title={content.deliveryMethodHeading}
                icon={Truck}
                editable={showEditActions}
                disabled={isBusy}
                editLabel={content.editLabel}
                onEdit={() =>
                    handleEditStep('delivery')
                }
            >
                <DeliveryMethodDetails
                    method={deliveryMethod}
                    pickupPoint={pickupPoint}
                    currency={currency}
                />
            </ReviewSection>

            <ReviewSection
                title={content.paymentMethodHeading}
                icon={CreditCard}
                editable={showEditActions}
                disabled={isBusy}
                editLabel={content.editLabel}
                onEdit={() =>
                    handleEditStep('payment')
                }
            >
                <PaymentMethodDetails
                    method={paymentMethod}
                />
            </ReviewSection>

            </div>

            <ReviewSection
                title={content.itemsHeading}
                icon={Package}
            >
                <ReviewItems
                    cart={normalizedCart}
                    currency={currency}
                    content={content}
                />

                {content.showEditActions &&
                    !isBusy && (
                        <Link
                            to="/cart"
                            className="sue-review-cart-link"
                        >
                            <Pencil
                                size={14}
                                aria-hidden="true"
                            />

                            Edit shopping cart
                        </Link>
                    )}
            </ReviewSection>

            {content.showOrderNotes &&
                orderNotes && (
                    <ReviewSection
                        title="Order notes"
                        icon={FileText}
                        editable={showEditActions}
                        disabled={isBusy}
                        editLabel={content.editLabel}
                        onEdit={() =>
                            handleEditStep('information')
                        }
                    >
                        <p className="sue-review-order-notes">
                            {orderNotes}
                        </p>
                    </ReviewSection>
                )}

            {content.showPricing && (
                <ReviewSection
                    title={content.pricingHeading}
                    icon={Receipt}
                >
                    <PricingDetails
                        quote={quote}
                        currency={currency}
                        isLoading={quoteLoading}
                        disabled={controlsDisabled}
                        onRefresh={refreshQuote}
                    />
                </ReviewSection>
            )}

            {(
                content.showTerms ||
                content.requireTerms !== false ||
                content.requirePrivacyPolicy !== false
            ) && (
                    <ReviewSection
                        title={content.termsHeading}
                        icon={FileText}
                    >
                        <TermsAcceptance
                            checkout={checkout}
                            content={content}
                            disabled={
                                controlsDisabled ||
                                typeof onChange !== 'function'
                            }
                            onChange={
                                handleAcceptanceChange
                            }
                        />
                    </ReviewSection>
                )}

            {!previewCompleted && (
                <ReviewIssues
                    issues={visibleIssues}
                    disabled={isBusy}
                    onEditStep={
                        showEditActions
                            ? handleEditStep
                            : undefined
                    }
                />
            )}

            {(submitError || externalError) && (
                <div
                    className="sue-review-error"
                    role="alert"
                >
                    <CircleAlert
                        size={20}
                        aria-hidden="true"
                    />

                    <p>
                        {submitError ||
                            externalError}
                    </p>
                </div>
            )}

            {previewCompleted && (
                <div
                    className="sue-review-completed"
                    role="status"
                >
                    <CheckCircle2
                        size={24}
                        aria-hidden="true"
                    />

                    <div>
                        <strong>
                            Checkout preview completed
                        </strong>

                        <p>
                            Your preview passed validation.
                            No order or payment was created.
                        </p>
                    </div>
                </div>
            )}

            {!isPreviewMode && (
                <div className="sue-review-inline-notice">
                    <Info
                        size={17}
                        aria-hidden="true"
                    />

                    <p>
                        Checkout completion is currently
                        unavailable.
                    </p>
                </div>
            )}

            <footer className="sue-review-actions">
                {typeof onBack === 'function' && (
                    <button
                        type="button"
                        className="sue-review-back"
                        disabled={isBusy}
                        onClick={handleBack}
                    >
                        <ArrowLeft
                            size={18}
                            aria-hidden="true"
                        />

                        {content.backLabel}
                    </button>
                )}

                <button
                    type="submit"
                    className="sue-review-submit"
                    disabled={!canSubmit}
                >
                    {submitting ? (
                        <>
                            <LoaderCircle
                                size={18}
                                className="sue-review-spinner"
                                aria-hidden="true"
                            />

                            Validating...
                        </>
                    ) : previewCompleted ? (
                        <>
                            <CheckCircle2
                                size={18}
                                aria-hidden="true"
                            />

                            Preview completed
                        </>
                    ) : (
                        <>
                            {content.continueLabel}

                            <ArrowRight
                                size={18}
                                aria-hidden="true"
                            />
                        </>
                    )}
                </button>
            </footer>
        </form>
    )
}