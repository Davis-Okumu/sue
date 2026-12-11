import {
    checkoutConfig,
} from '../../config/env.js'

import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react'

import {
    ArrowLeft,
    Check,
    CircleAlert,
    CreditCard,
    Info,
    LoaderCircle,
    LockKeyhole,
    RefreshCw,
    ShoppingBag,
    Truck,
    UserRound,
} from 'lucide-react'

import { Link } from 'react-router-dom'

import CheckoutInformation from '../../components/checkout/CheckoutInformation.jsx'
import CheckoutDelivery from '../../components/checkout/CheckoutDelivery.jsx'
import CheckoutPayment from '../../components/checkout/CheckoutPayment.jsx'
import CheckoutReview from '../../components/checkout/CheckoutReview.jsx'
import CheckoutSummary from '../../components/checkout/CheckoutSummary.jsx'

import { useOptionalAuth } from '../../hooks/useAuth.js'
import { useOptionalCart } from '../../hooks/useCart.js'
import { useDeliveryMethods } from '../../hooks/useDeliveryMethods.js'
import { useCheckoutQuote } from '../../hooks/useCheckoutQuote.js'

import './CheckoutPage.css'
import '../../components/checkout/EditorialCommerce.css'

/* =========================================================
   SUE — CHECKOUT PAGE
   ========================================================= */

const PREVIEW_ENABLED =
    checkoutConfig.previewEnabled

const DEFAULT_CONTENT = Object.freeze({
    eyebrow: 'YOUR NEXT CHAPTER',

    heading: 'Checkout',

    description:
        'Review your shopping bag and prepare your next chapter.',

    emptyHeading:
        'Your shopping bag is empty',

    emptyDescription:
        'Discover books that inspire reflection, learning and personal growth.',

    unavailableHeading:
        'Checkout is not available yet',

    unavailableDescription:
        'You can continue browsing our books while checkout is being prepared.',

    showBreadcrumbs: true,

    showSecurityNotice: true,

    showOrderSummary: true,

    showAccountPrompt: true,

    showSupportLink: true,

    showProgress: true,

    supportPath: '/contact',

    currency: 'KES',

    seo: {
        title: 'Checkout | SUE',

        description:
            'Review your SUE shopping bag and checkout information.',
    },
})

const CHECKOUT_STEPS = Object.freeze([
    {
        id: 'information',

        label: 'Information',

        heading: 'Customer information',

        description:
            'Review your contact and address details.',

        icon: UserRound,
    },

    {
        id: 'delivery',

        label: 'Delivery',

        heading: 'Delivery information',

        description:
            'Choose how you would like to receive your books.',

        icon: Truck,
    },

    {
        id: 'payment',

        label: 'Payment',

        heading: 'Payment method',

        description:
            'Choose your preferred payment method.',

        icon: CreditCard,
    },

    {
        id: 'review',

        label: 'Review',

        heading: 'Review your order',

        description:
            'Review all your checkout information.',

        icon: ShoppingBag,
    },
])

const DEFAULT_STEP_COMPONENTS = Object.freeze({
    information: CheckoutInformation,

    delivery: CheckoutDelivery,

    payment: CheckoutPayment,

    review: CheckoutReview,
})

const EMPTY_ADDRESS = Object.freeze({
    country: 'KE',

    county: '',

    city: '',

    area: '',

    addressLine1: '',

    addressLine2: '',

    postalCode: '',

    landmark: '',
})

/* =========================================================
   DEVELOPMENT PREVIEW FIXTURES

   These are not live delivery services or payment methods.
   ========================================================= */

const PREVIEW_DELIVERY_METHODS = Object.freeze([
    {
        id: 'preview-doorstep',

        code: 'preview-doorstep',

        name: 'Doorstep delivery — Demo',

        type: 'doorstep',

        provider: 'Demonstration service',

        description:
            'Example delivery to a residential address.',

        price: 250,

        fee: 250,

        currency: 'KES',

        available: true,

        enabled: true,

        requiresAddress: true,

        requiresPickupPoint: false,

        estimatedDelivery: 'Example: 2–3 working days',

        minimumDays: 2,

        maximumDays: 3,

        supportedCountries: ['KE'],

        pickupPoints: [],

        recommended: true,

        sortOrder: 1,

        isMock: true,
    },

    {
        id: 'preview-pickup',

        code: 'preview-pickup',

        name: 'Pickup point — Demo',

        type: 'pickup',

        provider: 'Demonstration service',

        description:
            'Example collection from a pickup location.',

        price: 100,

        fee: 100,

        currency: 'KES',

        available: true,

        enabled: true,

        requiresAddress: false,

        requiresPickupPoint: true,

        estimatedDelivery: 'Example: 1–2 working days',

        supportedCountries: ['KE'],

        sortOrder: 2,

        isMock: true,

        pickupPoints: [
            {
                id: 'preview-pickup-001',

                name: 'Demonstration pickup location',

                address: 'Example address',

                city: 'Nairobi',

                county: 'Nairobi',

                available: true,

                enabled: true,

                currency: 'KES',

                fee: 100,

                isMock: true,
            },
        ],
    },
])

const PREVIEW_PAYMENT_METHODS = Object.freeze([
    {
        id: 'preview-mpesa',

        code: 'mpesa',

        name: 'M-Pesa — Demo',

        provider: 'mpesa',

        description:
            'Demonstration payment preference only.',

        currency: 'KES',

        enabled: true,

        available: true,

        eligible: true,

        visible: true,

        requiresPhone: false,

        requiresRedirect: false,

        sortOrder: 1,

        isMock: true,
    },

    {
        id: 'preview-card',

        code: 'card',

        name: 'Credit or debit card — Demo',

        provider: 'card_gateway',

        description:
            'Demonstration card payment preference only.',

        currency: 'KES',

        enabled: true,

        available: true,

        eligible: true,

        visible: true,

        requiresRedirect: false,

        sortOrder: 2,

        isMock: true,
    },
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
        ? value.trim() || fallback
        : fallback
}

function normalizeIdentifier(value) {
    if (
        typeof value !== 'string' &&
        typeof value !== 'number'
    ) {
        return ''
    }

    const identifier = String(value).trim()

    return /^[A-Za-z0-9_-]{1,128}$/.test(identifier)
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
        normalizeText(value).toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : 'KES'
}

function normalizeContent(content) {
    return {
        ...DEFAULT_CONTENT,

        ...(isObject(content) ? content : {}),

        seo: {
            ...DEFAULT_CONTENT.seo,

            ...(
                isObject(content?.seo)
                    ? content.seo
                    : {}
            ),
        },
    }
}

function normalizeInternalPath(
    value,
    fallback = '/contact'
) {
    const path = normalizeText(value)

    return (
        path.startsWith('/') &&
        !path.startsWith('//') &&
        !path.includes('\\') &&
        !/[\u0000-\u001f]/.test(path)
    )
        ? path
        : fallback
}

function getErrorMessage(error) {
    return typeof error === 'string'
        ? error
        : normalizeText(error?.message)
}

/* =========================================================
   CART NORMALIZATION
   ========================================================= */

function normalizeCartItem(item, currency) {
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
            item.id ??
            item.bookId ??
            book.id
        )

    const bookId =
        normalizeIdentifier(
            item.bookId ??
            book.id ??
            item.id
        )

    const quantity =
        normalizeAmount(item.quantity)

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

    if (
        !id ||
        !bookId ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 99 ||
        unitPrice === null ||
        itemCurrency !== currency
    ) {
        return null
    }

    const lineTotal =
        Math.round(
            unitPrice * quantity * 100
        ) / 100

    if (
        !Number.isSafeInteger(
            Math.round(lineTotal * 100)
        )
    ) {
        return null
    }

    return {
        ...item,

        id,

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
            normalizeText(
                item.image ??
                item.coverImage ??
                book.image ??
                book.coverImage
            ),

        quantity,

        price: unitPrice,

        unitPrice,

        lineTotal,

        currency: itemCurrency,

        isAvailable:
            item.isAvailable !== false &&
            item.inStock !== false &&
            item.hasInvalidQuantity !== true,
    }
}

function normalizeCart(cartContext) {
    const source =
        cartContext?.cart ??
        cartContext ??
        {}

    const currency =
        normalizeCurrency(
            source.currency ??
            cartContext?.currency
        )

    const rawItems =
        cartContext?.items ??
        cartContext?.cartItems ??
        source.items ??
        []

    const items =
        Array.isArray(rawItems)
            ? rawItems
                .map((item) =>
                    normalizeCartItem(
                        item,
                        currency
                    )
                )
                .filter(Boolean)
            : []

    const itemCount =
        items.reduce(
            (total, item) =>
                total + item.quantity,
            0
        )

    const subtotal =
        items.reduce(
            (total, item) =>
                total +
                Math.round(item.lineTotal * 100),
            0
        ) / 100

    const hasInvalidItems =
        !Array.isArray(rawItems) ||
        rawItems.length !== items.length ||
        items.some(
            (item) => !item.isAvailable
        ) ||
        new Set(
            items.map((item) => item.id)
        ).size !== items.length ||
        !Number.isSafeInteger(
            Math.round(subtotal * 100)
        ) ||
        cartContext?.hasUnavailableItems === true ||
        cartContext?.hasInvalidQuantities === true

    return {
        id: null,

        cartId: null,

        currency,

        items,

        itemCount,

        subtotal,

        totals: {
            currency,

            subtotal,
        },

        hasInvalidItems,

        isEmpty: items.length === 0,

        isLoading:
            cartContext?.isLoading === true,

        cartEnabled:
            cartContext?.cartEnabled !== false,

        isServerConnected: false,

        pricingSource: 'local-estimate',

        requiresServerValidation: true,

        canCheckout:
            items.length > 0 &&
            !hasInvalidItems,

        canServerCheckout: false,
    }
}

/* =========================================================
   SYNTHETIC PREVIEW CART
   ========================================================= */

function createPreviewCart() {
    return normalizeCart({
        currency: 'KES',

        cartEnabled: true,

        items: [
            {
                id: 'preview-cart-item-001',

                bookId: 'preview-book-001',

                title: 'Example Wellness Book',

                author: 'Demonstration Author',

                format: 'Paperback',

                price: 1200,

                quantity: 1,

                currency: 'KES',

                isAvailable: true,

                inStock: true,
            },

            {
                id: 'preview-cart-item-002',

                bookId: 'preview-book-002',

                title: 'Example Personal Growth Book',

                author: 'Demonstration Author',

                format: 'Paperback',

                price: 850,

                quantity: 2,

                currency: 'KES',

                isAvailable: true,

                inStock: true,
            },
        ],
    })
}

/* =========================================================
   CHECKOUT STATE
   ========================================================= */

function createInitialCheckoutState() {
    return {
        customer: {
            firstName: 'Demo',

            lastName: 'Customer',

            email: 'customer@example.invalid',

            phone: '0700000000',
        },

        deliveryAddress: {
            ...EMPTY_ADDRESS,

            county: 'Nairobi',

            city: 'Nairobi',

            area: 'Example area',

            addressLine1: 'Example address',
        },

        billingAddress: {
            ...EMPTY_ADDRESS,
        },

        billingSameAsDelivery: true,

        deliveryMethodId: '',

        pickupPointId: '',

        paymentMethod: '',

        couponCode: '',

        notes: '',

        acceptedTerms: false,

        acceptedPrivacyPolicy: false,

        quote: null,

        order: null,

        payment: null,
    }
}

/* =========================================================
   PREVIEW CONFIGURATION
   ========================================================= */

function createPreviewConfiguration() {
    return {
        enabled: true,

        isMock: true,

        isPreview: true,

        currency: 'KES',

        guestCheckoutEnabled: true,

        shippingEnabled: true,

        couponsEnabled: false,

        supportedCountries: ['KE'],

        deliveryMethods:
            PREVIEW_DELIVERY_METHODS,

        paymentMethods:
            PREVIEW_PAYMENT_METHODS,

        checkout: {
            enabled: true,

            isMock: true,

            guestCheckoutEnabled: true,

            shippingEnabled: true,

            couponsEnabled: false,

            currency: 'KES',
        },

        payments: {
            enabled: true,

            isMock: true,

            isPreview: true,

            environment: 'preview',

            sandboxEnabled: false,

            methods:
                PREVIEW_PAYMENT_METHODS,
        },
    }
}

/* =========================================================
   SYNTHETIC QUOTE LOADER

   No HTTP requests or external payment operations.
   ========================================================= */

function createPreviewQuoteLoader(
    cart,
    checkout,
    deliveryMethod,
    pickupPoint
) {
    return async function loadPreviewQuote() {
        if (
            !PREVIEW_ENABLED ||
            !cart.canCheckout ||
            !deliveryMethod
        ) {
            throw new Error(
                'Preview pricing is unavailable.'
            )
        }

        if (
            deliveryMethod.requiresPickupPoint &&
            !pickupPoint
        ) {
            throw new Error(
                'Select a demonstration pickup location.'
            )
        }

        const subtotal =
            cart.subtotal

        const deliveryFee =
            normalizeAmount(
                pickupPoint?.fee ??
                deliveryMethod.fee ??
                deliveryMethod.price
            )

        if (deliveryFee === null) {
            throw new Error(
                'Invalid demonstration delivery fee.'
            )
        }

        const discount = 0

        const tax = 0

        const total =
            (
                Math.round(subtotal * 100) +
                Math.round(deliveryFee * 100)
            ) / 100

        const createdAt =
            new Date().toISOString()

        const expiresAt =
            new Date(
                Date.now() + 10 * 60 * 1000
            ).toISOString()

        return {
            id:
                `preview-${crypto.randomUUID()}`,

            cartId: null,

            valid: true,

            isMock: true,

            isPreview: true,

            isAuthoritative: false,

            currency: cart.currency,

            deliveryMethodId:
                deliveryMethod.id,

            pickupPointId:
                pickupPoint?.id ?? null,

            deliveryMethod,

            items:
                cart.items.map((item) => ({
                    ...item,
                })),

            totals: {
                currency: cart.currency,

                subtotal,

                deliveryFee,

                discount,

                tax,

                total,

                grandTotal: total,
            },

            coupon: {
                code:
                    checkout.couponCode || '',

                applied: false,
            },

            issues: [],

            createdAt,

            expiresAt,
        }
    }
}

/* =========================================================
   SEO
   ========================================================= */

function useCheckoutSeo(seo) {
    useEffect(() => {
        const previousTitle =
            document.title

        document.title =
            normalizeText(
                seo?.title,
                'Checkout | SUE'
            )

        const previousMeta = []

        function setMeta(name, content) {
            let element =
                document.head.querySelector(
                    `meta[name="${name}"]`
                )

            const existed =
                Boolean(element)

            const previousContent =
                element?.getAttribute('content')

            if (!element) {
                element =
                    document.createElement('meta')

                element.name = name

                document.head.appendChild(element)
            }

            previousMeta.push({
                element,

                existed,

                previousContent,
            })

            element.content = content
        }

        setMeta(
            'description',
            normalizeText(
                seo?.description,
                DEFAULT_CONTENT.seo.description
            )
        )

        setMeta(
            'robots',
            'noindex, nofollow'
        )

        return () => {
            document.title =
                previousTitle

            previousMeta.forEach(
                ({
                    element,
                    existed,
                    previousContent,
                }) => {
                    if (!existed) {
                        element.remove()
                    } else if (
                        previousContent === null
                    ) {
                        element.removeAttribute(
                            'content'
                        )
                    } else {
                        element.setAttribute(
                            'content',
                            previousContent
                        )
                    }
                }
            )
        }
    }, [
        seo?.title,
        seo?.description,
    ])
}

/* =========================================================
   BREADCRUMBS
   ========================================================= */

function CheckoutBreadcrumbs() {
    return (
        <nav
            className="sue-checkout-breadcrumbs"
            aria-label="Breadcrumb"
        >
            <Link to="/">
                Home
            </Link>

            <span aria-hidden="true">
                /
            </span>

            <Link to="/cart">
                Shopping bag
            </Link>

            <span aria-hidden="true">
                /
            </span>

            <span aria-current="page">
                Checkout
            </span>
        </nav>
    )
}

/* =========================================================
   PAGE HEADER
   ========================================================= */

function CheckoutHeader({ content }) {
    return (
        <header className="sue-checkout-heading">
            <div className="sue-checkout-heading-copy">
                {content.eyebrow && (
                    <span className="sue-checkout-eyebrow">
                        {content.eyebrow}
                    </span>
                )}

                <h1>
                    {content.heading}
                </h1>

                <p>
                    {content.description}
                </p>
            </div>

            <div className="sue-checkout-secure-label">
                <LockKeyhole
                    size={18}
                    aria-hidden="true"
                />

                <span>
                    Checkout
                </span>
            </div>
        </header>
    )
}

/* =========================================================
   CHECKOUT PROGRESS
   ========================================================= */

function CheckoutProgress({
    currentStep,
    completedSteps,
    disabled,
    onStepChange,
}) {
    const currentIndex =
        CHECKOUT_STEPS.findIndex(
            (step) =>
                step.id === currentStep
        )

    return (
        <nav
            className="sue-checkout-progress"
            aria-label="Checkout progress"
        >
            <div className="sue-v2-checkout-progress-heading">
                <span>Your checkout</span>
                <strong>Step {Math.max(0, currentIndex + 1)} of {CHECKOUT_STEPS.length}</strong>
            </div>
            <ol>
                {CHECKOUT_STEPS.map(
                    (step, index) => {
                        const isCurrent =
                            step.id === currentStep

                        const isComplete =
                            completedSteps.includes(
                                step.id
                            )

                        const canNavigate =
                            !disabled &&
                            index < currentIndex &&
                            isComplete

                        return (
                            <li
                                key={step.id}
                                className={[
                                    'sue-checkout-step',

                                    isCurrent &&
                                    'sue-checkout-step--active',

                                    isComplete &&
                                    'sue-checkout-step--complete',
                                ]
                                    .filter(Boolean)
                                    .join(' ')}
                            >
                                <button
                                    type="button"
                                    disabled={!canNavigate}
                                    aria-current={
                                        isCurrent
                                            ? 'step'
                                            : undefined
                                    }
                                    onClick={() =>
                                        onStepChange(
                                            step.id
                                        )
                                    }
                                >
                                    <span className="sue-checkout-step-number">
                                        {isComplete &&
                                            !isCurrent ? (
                                            <Check
                                                size={17}
                                                aria-hidden="true"
                                            />
                                        ) : (
                                            index + 1
                                        )}
                                    </span>

                                    <span className="sue-checkout-step-label">
                                        {step.label}
                                    </span>
                                </button>
                            </li>
                        )
                    }
                )}
            </ol>
        </nav>
    )
}

/* =========================================================
   CHECKOUT NOTICE
   ========================================================= */

function CheckoutNotice({
    title,
    children,
    variant = 'info',
}) {
    const Icon =
        variant === 'error'
            ? CircleAlert
            : Info

    return (
        <div
            className={[
                'sue-checkout-notice',

                `sue-checkout-notice--${variant}`,
            ].join(' ')}
            role={
                variant === 'error'
                    ? 'alert'
                    : 'status'
            }
        >
            <Icon
                size={21}
                aria-hidden="true"
            />

            <div className="sue-checkout-notice-copy">
                {title && (
                    <strong>
                        {title}
                    </strong>
                )}

                <p>
                    {children}
                </p>
            </div>
        </div>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function CheckoutLoading() {
    return (
        <section
            className="sue-checkout-state"
            role="status"
        >
            <div className="sue-checkout-state-icon">
                <LoaderCircle
                    size={32}
                    className="sue-checkout-spinner"
                    aria-hidden="true"
                />
            </div>

            <h2>
                Preparing checkout
            </h2>

            <p>
                Please wait while your shopping bag
                is being prepared.
            </p>
        </section>
    )
}

/* =========================================================
   EMPTY CHECKOUT
   ========================================================= */

function EmptyCheckout({ content }) {
    return (
        <section className="sue-checkout-state">
            <div className="sue-checkout-state-icon">
                <ShoppingBag
                    size={34}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </div>

            <h2>
                {content.emptyHeading}
            </h2>

            <p>
                {content.emptyDescription}
            </p>

            <Link
                to="/books"
                className="sue-checkout-button sue-checkout-button--primary"
            >
                Explore books
            </Link>
        </section>
    )
}

/* =========================================================
   UNAVAILABLE CHECKOUT
   ========================================================= */

function UnavailableCheckout({ content }) {
    return (
        <section className="sue-checkout-state">
            <div className="sue-checkout-state-icon">
                <LockKeyhole
                    size={32}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </div>

            <h2>
                {content.unavailableHeading}
            </h2>

            <p>
                {content.unavailableDescription}
            </p>

            <div className="sue-checkout-state-actions">
                <Link
                    to="/cart"
                    className="sue-checkout-button sue-checkout-button--primary"
                >
                    <ArrowLeft
                        size={17}
                        aria-hidden="true"
                    />

                    Return to shopping bag
                </Link>

                <Link
                    to="/books"
                    className="sue-checkout-button sue-checkout-button--secondary"
                >
                    Continue shopping
                </Link>
            </div>
        </section>
    )
}

/* =========================================================
   CHECKOUT FOOTER
   ========================================================= */

function CheckoutFooter({ content }) {
    return (
        <footer className="sue-checkout-security-footer">
            <div className="sue-checkout-policy-links">
                <Link to="/terms">
                    Terms and conditions
                </Link>

                <Link to="/privacy-policy">
                    Privacy policy
                </Link>

                <Link to="/delivery-returns">
                    Delivery and returns
                </Link>

                {content.showSupportLink && (
                    <Link
                        to={normalizeInternalPath(
                            content.supportPath
                        )}
                    >
                        Need help?
                    </Link>
                )}
            </div>
        </footer>
    )
}

/* =========================================================
   CHECKOUT EXPERIENCE
   ========================================================= */

function CheckoutExperience({
    content,
    stepComponents,
}) {
    const cart =
        useMemo(
            () => createPreviewCart(),
            []
        )

    const configuration =
        useMemo(
            () => createPreviewConfiguration(),
            []
        )

    const [
        checkout,
        setCheckout,
    ] = useState(
        createInitialCheckoutState
    )

    const [
        currentStep,
        setCurrentStep,
    ] = useState('information')

    const [
        completedSteps,
        setCompletedSteps,
    ] = useState([])

    const [
        busy,
        setBusy,
    ] = useState(false)

    const [
        error,
        setError,
    ] = useState('')

    const currency =
        cart.currency

    const currentIndex =
        CHECKOUT_STEPS.findIndex(
            (step) =>
                step.id === currentStep
        )

    const activeStep =
        CHECKOUT_STEPS[currentIndex]

    const StepComponent =
        stepComponents[currentStep]

    /* =====================================================
       DELIVERY OPTIONS
       ===================================================== */

    const destination =
        checkout.deliveryAddress ??
        checkout.address ??
        EMPTY_ADDRESS

    /*
     * Keep the real delivery hook inactive.
     * Preview options are supplied locally.
     */

    const serverDelivery =
        useDeliveryMethods({
            enabled: false,

            destination,

            currency,

            selectedMethodId:
                checkout.deliveryMethodId,

            selectedPickupPointId:
                checkout.pickupPointId,

            requestScope: 'disabled-preview',

            refreshOnReconnect: false,
        })

    const deliveryMethods =
        PREVIEW_ENABLED
            ? PREVIEW_DELIVERY_METHODS
            : serverDelivery.methods ?? []

    const selectedDeliveryMethod =
        deliveryMethods.find(
            (method) =>
                method.id ===
                checkout.deliveryMethodId
        ) ?? null

    const selectedPickupPoint =
        selectedDeliveryMethod?.pickupPoints?.find(
            (point) =>
                point.id ===
                checkout.pickupPointId
        ) ?? null

    const requiresPickupPoint =
        selectedDeliveryMethod
            ?.requiresPickupPoint === true

    const requiresAddress =
        selectedDeliveryMethod
            ?.requiresAddress === true

    const deliverySelectionValid =
        Boolean(
            selectedDeliveryMethod &&
            selectedDeliveryMethod.available === true &&
            selectedDeliveryMethod.enabled === true &&
            (
                !requiresPickupPoint ||
                selectedPickupPoint?.available === true
            ) &&
            (
                !requiresAddress ||
                (
                    destination.addressLine1 &&
                    (
                        destination.city ||
                        destination.county
                    ) &&
                    destination.country
                )
            )
        )

    /* =====================================================
       CHECKOUT QUOTE
       ===================================================== */

    const previewQuoteLoader =
        useMemo(
            () =>
                createPreviewQuoteLoader(
                    cart,
                    checkout,
                    selectedDeliveryMethod,
                    selectedPickupPoint
                ),
            [
                cart,
                checkout,
                selectedDeliveryMethod,
                selectedPickupPoint,
            ]
        )

    const checkoutQuote =
        useCheckoutQuote({
            enabled:
                PREVIEW_ENABLED &&
                deliverySelectionValid &&
                currentIndex >= 1,

            previewMode: true,

            previewQuoteLoader,

            cart,

            checkout,

            currency,

            deliveryMethodId:
                checkout.deliveryMethodId,

            pickupPointId:
                checkout.pickupPointId,

            couponCode:
                checkout.couponCode,

            deliveryAddress:
                destination,

            requiresPickupPoint,

            requiresAddress,

            deliverySelectionValid,

            requestScope:
                'sue-development-preview',

            debounceDelay: 300,
        })

    const quote =
        checkoutQuote.quote

    const hasValidPreviewQuote =
        checkoutQuote.hasValidPreviewQuote === true &&
        quote?.isMock === true &&
        quote?.isPreview === true &&
        quote?.isAuthoritative === false &&
        quote?.deliveryMethodId ===
        checkout.deliveryMethodId &&
        (quote?.pickupPointId ?? '') ===
        (checkout.pickupPointId || '') &&
        Number.isFinite(
            Date.parse(quote?.expiresAt)
        ) &&
        checkoutQuote.remainingSeconds > 0

    /* =====================================================
       PAYMENT OPTIONS
       ===================================================== */

    const paymentMethods =
        PREVIEW_PAYMENT_METHODS

    const selectedPaymentMethod =
        paymentMethods.find(
            (method) =>
                method.code ===
                checkout.paymentMethod
        ) ?? null

    const paymentSelectionValid =
        selectedPaymentMethod?.enabled === true &&
        selectedPaymentMethod?.available === true &&
        selectedPaymentMethod?.eligible === true

    const disabled =
        !PREVIEW_ENABLED ||
        !cart.canCheckout

    /* =====================================================
       CHECKOUT STATE UPDATES
       ===================================================== */

    const handleCheckoutChange =
        useCallback((update) => {
            setError('')

            setCheckout((previous) => {
                const patch =
                    typeof update === 'function'
                        ? update(previous)
                        : update

                if (!isObject(patch)) {
                    return previous
                }

                const next = {
                    ...previous,
                    ...patch,
                }

                const informationChanged =
                    JSON.stringify([
                        previous.customer,
                        previous.deliveryAddress,
                        previous.address,
                        previous.billingAddress,
                        previous.billingSameAsDelivery,
                    ]) !==
                    JSON.stringify([
                        next.customer,
                        next.deliveryAddress,
                        next.address,
                        next.billingAddress,
                        next.billingSameAsDelivery,
                    ])

                const deliveryChanged =
                    previous.deliveryMethodId !==
                    next.deliveryMethodId ||
                    previous.pickupPointId !==
                    next.pickupPointId ||
                    previous.couponCode !==
                    next.couponCode

                const paymentChanged =
                    previous.paymentMethod !==
                    next.paymentMethod

                if (informationChanged) {
                    next.deliveryMethodId = ''

                    next.pickupPointId = ''

                    next.paymentMethod = ''
                } else if (deliveryChanged) {
                    next.paymentMethod = ''
                }

                if (
                    informationChanged ||
                    deliveryChanged ||
                    paymentChanged
                ) {
                    next.acceptedTerms = false

                    next.acceptedPrivacyPolicy = false
                }

                /*
                 * Do not store real order or payment
                 * objects in the preview checkout.
                 */

                next.quote = null

                next.order = null

                next.payment = null

                return next
            })
        }, [])

    /* =====================================================
       STEP NAVIGATION
       ===================================================== */

    const handleStepChange =
        useCallback((stepId) => {
            const targetIndex =
                CHECKOUT_STEPS.findIndex(
                    (step) =>
                        step.id === stepId
                )

            if (
                busy ||
                targetIndex < 0 ||
                targetIndex >= currentIndex
            ) {
                return
            }

            setError('')

            setCompletedSteps(
                (previous) =>
                    previous.filter(
                        (completedStep) =>
                            CHECKOUT_STEPS.findIndex(
                                (step) =>
                                    step.id ===
                                    completedStep
                            ) < targetIndex
                    )
            )

            setCheckout((previous) => ({
                ...previous,

                acceptedTerms: false,

                acceptedPrivacyPolicy: false,

                order: null,

                payment: null,
            }))

            setCurrentStep(stepId)
        }, [
            busy,
            currentIndex,
        ])

    function handlePreviousStep() {
        if (
            busy ||
            currentIndex <= 0
        ) {
            return
        }

        handleStepChange(
            CHECKOUT_STEPS[
                currentIndex - 1
            ].id
        )
    }

    function advanceStep() {
        const nextStep =
            CHECKOUT_STEPS[
            currentIndex + 1
            ]

        if (!nextStep) {
            return
        }

        setCompletedSteps(
            (previous) =>
                Array.from(
                    new Set([
                        ...previous,
                        currentStep,
                    ])
                )
        )

        setError('')

        setCurrentStep(
            nextStep.id
        )
    }

    /* =====================================================
       INFORMATION COMPLETION
       ===================================================== */

    function handleInformationComplete(payload) {
        if (
            disabled ||
            currentStep !== 'information' ||
            !isObject(payload)
        ) {
            return
        }

        handleCheckoutChange(payload)

        advanceStep()
    }

    /* =====================================================
       DELIVERY COMPLETION
       ===================================================== */

    function handleDeliveryComplete(payload) {
        if (
            disabled ||
            currentStep !== 'delivery' ||
            !isObject(payload)
        ) {
            return
        }

        const methodId =
            normalizeIdentifier(
                payload.deliveryMethodId ??
                checkout.deliveryMethodId
            )

        const pickupId =
            normalizeIdentifier(
                payload.pickupPointId ??
                checkout.pickupPointId
            )

        const method =
            deliveryMethods.find(
                (item) =>
                    item.id === methodId &&
                    item.available === true &&
                    item.enabled === true
            )

        if (!method) {
            setError(
                'Select an available demonstration delivery method.'
            )

            return
        }

        if (
            method.requiresPickupPoint &&
            !method.pickupPoints?.some(
                (point) =>
                    point.id === pickupId &&
                    point.available === true
            )
        ) {
            setError(
                'Select an available demonstration pickup location.'
            )

            return
        }

        handleCheckoutChange({
            deliveryMethodId:
                methodId,

            pickupPointId:
                method.requiresPickupPoint
                    ? pickupId
                    : '',

            paymentMethod: '',

            acceptedTerms: false,

            acceptedPrivacyPolicy: false,
        })

        advanceStep()
    }

    /* =====================================================
       PAYMENT SELECTION COMPLETION
       ===================================================== */

    function handlePaymentComplete(payload) {
        if (
            disabled ||
            currentStep !== 'payment'
        ) {
            return
        }

        if (!hasValidPreviewQuote) {
            setError(
                'Wait for a valid pricing preview before continuing.'
            )

            return
        }

        const methodCode =
            normalizeText(
                payload?.paymentMethod ??
                checkout.paymentMethod
            ).toLowerCase()

        const method =
            paymentMethods.find(
                (item) =>
                    item.code === methodCode &&
                    item.enabled === true &&
                    item.available === true &&
                    item.eligible === true
            )

        if (!method) {
            setError(
                'Select an available payment preference.'
            )

            return
        }

        handleCheckoutChange({
            paymentMethod:
                method.code,

            acceptedTerms: false,

            acceptedPrivacyPolicy: false,
        })

        advanceStep()
    }

    /* =====================================================
       LOCAL PREVIEW COMPLETION

       No order creation, payment or inventory mutation.
       ===================================================== */

    function handleCheckoutPreviewComplete(result) {
        if (
            !PREVIEW_ENABLED ||
            currentStep !== 'review' ||
            !hasValidPreviewQuote ||
            !deliverySelectionValid ||
            !paymentSelectionValid ||
            result?.previewOnly !== true ||
            result?.isMock !== true ||
            result?.isAuthoritative !== false ||
            result?.quoteId !== quote?.id ||
            result?.deliveryMethodId !==
            checkout.deliveryMethodId ||
            (result?.pickupPointId ?? '') !==
            (checkout.pickupPointId || '') ||
            result?.paymentMethod !==
            checkout.paymentMethod ||
            checkout.acceptedTerms !== true ||
            checkout.acceptedPrivacyPolicy !== true ||
            result?.acceptedTerms !== true ||
            result?.acceptedPrivacyPolicy !== true ||
            Date.parse(quote.expiresAt) <= Date.now()
        ) {
            return {
                success: false,

                message:
                    'Review the checkout information and refresh the pricing preview.',
            }
        }

        return {
            success: true,

            previewOnly: true,

            isMock: true,

            isAuthoritative: false,
        }
    }

    /* =====================================================
       DELIVERY REFRESH
       ===================================================== */

    function refreshDeliveryOptions() {
        setError('')

        if (
            typeof checkoutQuote.refresh ===
            'function'
        ) {
            checkoutQuote.refresh()
        }
    }

    /* =====================================================
       STEP COMPONENT PROPERTIES
       ===================================================== */

    const sharedProps = {
        checkout,

        configuration,

        cart,

        customer:
            checkout.customer,

        currency,

        disabled,

        busy,

        previewMode:
            PREVIEW_ENABLED,

        sandboxMode: false,

        onBusyChange:
            setBusy,

        onChange:
            handleCheckoutChange,

        onBack:
            currentIndex > 0
                ? handlePreviousStep
                : undefined,
    }

    const stepProps = {
        information: {
            ...sharedProps,

            auth: null,

            onComplete:
                handleInformationComplete,
        },

        delivery: {
            ...sharedProps,

            deliveryMethods,

            isLoading: false,

            error,

            onRetry:
                refreshDeliveryOptions,

            onComplete:
                handleDeliveryComplete,
        },

        payment: {
            ...sharedProps,

            paymentMethods,

            quoteState:
                checkoutQuote,

            isLoading:
                checkoutQuote.isLoading === true,

            isRefreshing:
                checkoutQuote.isRefreshing === true,

            error,

            onRetry:
                checkoutQuote.refresh,

            onComplete:
                handlePaymentComplete,
        },

        review: {
            ...sharedProps,

            quoteState:
                checkoutQuote,

            deliveryMethods,

            paymentMethods,

            selectedDeliveryMethod,

            selectedPickupPoint,

            selectedPaymentMethod,

            error,

            onEditStep:
                handleStepChange,

            onRefreshQuote:
                checkoutQuote.refresh,

            onComplete:
                handleCheckoutPreviewComplete,
        },
    }

    /* =====================================================
       CHECKOUT RENDER
       ===================================================== */

    return (
        <>
            <CheckoutNotice title="Development preview">
                All books, delivery services and
                payment preferences in this checkout
                are demonstration data. Do not enter
                real personal or payment information.
            </CheckoutNotice>

            {content.showProgress && (
                <CheckoutProgress
                    currentStep={currentStep}
                    completedSteps={completedSteps}
                    disabled={busy}
                    onStepChange={handleStepChange}
                />
            )}

            <div
                className={[
                    'sue-checkout-layout',

                    !content.showOrderSummary &&
                    'sue-checkout-layout--single',
                ]
                    .filter(Boolean)
                    .join(' ')}
            >
                <main className="sue-checkout-main-column">
                    {error && (
                        <CheckoutNotice
                            title="Checkout requires attention"
                            variant="error"
                        >
                            {error}
                        </CheckoutNotice>
                    )}

                    <section
                        id="sue-checkout-current-stage"
                        className="sue-checkout-panel"
                        aria-label={activeStep?.heading}
                    >
                        <header className="sue-checkout-panel-header">
                            <span className="sue-checkout-panel-step">
                                Step {currentIndex + 1} of{' '}
                                {CHECKOUT_STEPS.length}
                            </span>

                            <h2>
                                {activeStep?.heading}
                            </h2>

                            <p>
                                {activeStep?.description}
                            </p>
                            {content.showOrderSummary && (
                                <a className="sue-v2-checkout-summary-jump" href="#sue-checkout-order-summary">
                                    View order summary <ArrowRight size={16} aria-hidden="true" />
                                </a>
                            )}
                        </header>

                        <div className="sue-checkout-panel-body">
                            {StepComponent ? (
                                <StepComponent
                                    key={currentStep}
                                    {...stepProps[currentStep]}
                                />
                            ) : (
                                <CheckoutNotice
                                    title="Checkout stage unavailable"
                                    variant="error"
                                >
                                    The selected checkout
                                    component is missing.
                                </CheckoutNotice>
                            )}
                        </div>
                    </section>

                    <Link
                        to="/cart"
                        className="sue-checkout-back-link"
                    >
                        <ArrowLeft
                            size={17}
                            aria-hidden="true"
                        />

                        Return to shopping bag
                    </Link>

                    <CheckoutFooter
                        content={content}
                    />
                </main>

                {content.showOrderSummary && (
                    <aside id="sue-checkout-order-summary" className="sue-checkout-summary-column">
                        <CheckoutSummary
                            cart={cart}
                            checkout={checkout}
                            quote={null}
                            currency={currency}
                            disabled={true}
                            busy={busy}
                            settings={{
                                showCoupon: false,

                                couponsEnabled: false,
                            }}
                        />

                        {hasValidPreviewQuote && (
                            <div className="sue-checkout-preview-total">
                                <span>
                                    Demonstration total
                                </span>

                                <strong>
                                    {new Intl.NumberFormat(
                                        'en-KE',
                                        {
                                            style: 'currency',

                                            currency,
                                        }
                                    ).format(
                                        quote.totals.total
                                    )}
                                </strong>

                                <p>
                                    Preview pricing only.
                                    No amount is payable.
                                </p>

                                <button
                                    type="button"
                                    disabled={
                                        busy ||
                                        checkoutQuote.isLoading ||
                                        checkoutQuote.isRefreshing
                                    }
                                    onClick={
                                        checkoutQuote.refresh
                                    }
                                >
                                    <RefreshCw
                                        size={15}
                                        aria-hidden="true"
                                    />

                                    Refresh preview
                                </button>
                            </div>
                        )}

                        {getErrorMessage(
                            checkoutQuote.error
                        ) && (
                                <CheckoutNotice
                                    title="Pricing unavailable"
                                    variant="error"
                                >
                                    Refresh the demonstration
                                    pricing and try again.
                                </CheckoutNotice>
                            )}
                        <a className="sue-v2-checkout-summary-jump" href="#sue-checkout-current-stage">
                            <ArrowLeft size={16} aria-hidden="true" /> Return to current step
                        </a>
                    </aside>
                )}
            </div>
        </>
    )
}

/* =========================================================
   CHECKOUT PAGE
   ========================================================= */

export default function CheckoutPage({
    content: providedContent,

    stepComponents: providedStepComponents,
}) {
    const cartContext =
        useOptionalCart()

    const auth =
        useOptionalAuth()

    const content =
        useMemo(
            () =>
                normalizeContent(
                    providedContent
                ),
            [providedContent]
        )

    const cart =
        useMemo(
            () =>
                normalizeCart(
                    cartContext
                ),
            [cartContext]
        )

    const stepComponents =
        useMemo(
            () => ({
                ...DEFAULT_STEP_COMPONENTS,

                ...(
                    isObject(providedStepComponents)
                        ? providedStepComponents
                        : {}
                ),
            }),
            [providedStepComponents]
        )

    useCheckoutSeo(content.seo)

    const isLoading =
        !PREVIEW_ENABLED &&
        (
            cart.isLoading ||
            auth?.isInitializing === true
        )

    return (
        <div className="sue-checkout-page sue-v2-commerce sue-v2-checkout">
            <div className="sue-checkout-container">
                {content.showBreadcrumbs && (
                    <CheckoutBreadcrumbs />
                )}

                <CheckoutHeader
                    content={content}
                />

                {isLoading ? (
                    <CheckoutLoading />
                ) : PREVIEW_ENABLED ? (
                    <CheckoutExperience
                        content={content}
                        stepComponents={stepComponents}
                    />
                ) : cart.isEmpty ? (
                    <EmptyCheckout
                        content={content}
                    />
                ) : (
                    <UnavailableCheckout
                        content={content}
                    />
                )}
            </div>
        </div>
    )
}