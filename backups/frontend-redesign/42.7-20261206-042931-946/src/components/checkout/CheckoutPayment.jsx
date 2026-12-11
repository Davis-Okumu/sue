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
    Banknote,
    Check,
    CircleAlert,
    CreditCard,
    Info,
    LoaderCircle,
    LockKeyhole,
    RefreshCw,
    Smartphone,
    Wallet,
} from 'lucide-react'

import './CheckoutPayment.css'
import './EditorialCommerce.css'

/* =========================================================
   SUE — CHECKOUT PAYMENT METHOD SELECTION
   ========================================================= */

const DEFAULT_CONTENT = Object.freeze({
    heading: 'Payment method',

    description:
        'Choose your preferred payment method.',

    methodsHeading:
        'Available payment methods',

    continueLabel:
        'Continue to review',

    backLabel:
        'Back to delivery',

    emptyHeading:
        'No payment methods available',

    emptyDescription:
        'Payment methods are currently unavailable. Please try again later.',

    loadingMessage:
        'Loading available payment methods...',

    selectionRequired:
        'Please select an available payment method.',

    reviewNotice:
        'You will be able to review your order before completing checkout.',

    previewNotice:
        'This is a checkout preview. No payment will be initiated.',

    showBackButton: true,

    showReviewNotice: true,

    showMethodDescriptions: true,

    showMethodInstructions: true,

    showUnavailableMethods: true,
})

/* =========================================================
   PAYMENT METHOD PRESENTATION

   These definitions provide presentation only.
   Availability is determined by configuration.
   ========================================================= */

const METHOD_PRESENTATION = Object.freeze({
    mpesa: {
        name: 'M-Pesa',

        description:
            'Mobile money payment.',

        icon: Smartphone,

        className: 'mpesa',
    },

    card: {
        name: 'Credit or debit card',

        description:
            'Card payment through a supported payment provider.',

        icon: CreditCard,

        className: 'card',
    },

    cash_on_delivery: {
        name: 'Cash on delivery',

        description:
            'Payment upon receiving your order, where available.',

        icon: Banknote,

        className: 'cash',
    },

    bank_transfer: {
        name: 'Bank transfer',

        description:
            'Payment through a supported bank transfer service.',

        icon: Wallet,

        className: 'bank',
    },
})

const METHOD_ALIASES = Object.freeze({
    'm-pesa': 'mpesa',

    m_pesa: 'mpesa',

    mobile_money: 'mpesa',

    card_gateway: 'card',

    credit_card: 'card',

    debit_card: 'card',

    cod: 'cash_on_delivery',

    cash: 'cash_on_delivery',

    bank: 'bank_transfer',
})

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

    const normalized =
        value.trim().slice(
            0,
            maximumLength
        )

    return normalized || fallback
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

function normalizeCode(value) {
    const code =
        normalizeText(value)
            .toLowerCase()

    return /^[a-z0-9_-]{1,80}$/.test(code)
        ? code
        : ''
}

function normalizeMethodCode(value) {
    const code =
        normalizeCode(value)

    return METHOD_ALIASES[code] ?? code
}

function normalizeCurrency(value) {
    const currency =
        normalizeText(value)
            .toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : null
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

    const amount =
        Number(value)

    return Number.isFinite(amount) &&
        amount >= 0
        ? amount
        : null
}

function normalizeSortOrder(value) {
    const number =
        normalizeAmount(value)

    return Number.isSafeInteger(number)
        ? number
        : 999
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

function getErrorMessage(error) {
    if (typeof error === 'string') {
        return error.trim()
    }

    return normalizeText(
        error?.message
    )
}

function formatMoney(
    value,
    currency = 'KES'
) {
    const amount =
        normalizeAmount(value)

    if (amount === null) {
        return ''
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

/* =========================================================
   PAYMENT CONFIGURATION
   ========================================================= */

function resolvePaymentConfiguration(
    configuration
) {
    if (!isObject(configuration)) {
        return {}
    }

    if (isObject(configuration.payments)) {
        return configuration.payments
    }

    return configuration
}

function resolvePaymentMethods(
    providedMethods,
    configuration
) {
    const paymentConfiguration =
        resolvePaymentConfiguration(
            configuration
        )

    const methods =
        providedMethods ??
        paymentConfiguration.methods ??
        paymentConfiguration.paymentMethods ??
        configuration?.paymentMethods ??
        []

    return Array.isArray(methods)
        ? methods
        : []
}

/* =========================================================
   SUPPORTED NETWORKS
   ========================================================= */

function normalizeSupportedNetworks(
    networks
) {
    if (!Array.isArray(networks)) {
        return []
    }

    const normalized =
        networks
            .map((network) =>
                typeof network === 'string'
                    ? normalizeText(
                        network,
                        '',
                        40
                    )
                    : normalizeText(
                        network?.name ??
                        network?.label,
                        '',
                        40
                    )
            )
            .filter(Boolean)

    return [
        ...new Set(normalized),
    ].slice(0, 10)
}

/* =========================================================
   PAYMENT METHOD NORMALIZATION
   ========================================================= */

export function normalizePaymentMethod(
    method
) {
    if (!isObject(method)) {
        return null
    }

    const code =
        normalizeCode(
            method.code ??
            method.method ??
            method.paymentMethod
        )

    const canonicalCode =
        normalizeMethodCode(code)

    if (!code || !canonicalCode) {
        return null
    }

    const presentation =
        METHOD_PRESENTATION[
        canonicalCode
        ] ?? {
            name: 'Payment method',

            description: '',

            icon: Wallet,

            className: 'default',
        }

    const minimumAmount =
        normalizeAmount(
            method.minimumAmount ??
            method.minimum_amount
        )

    const maximumAmount =
        normalizeAmount(
            method.maximumAmount ??
            method.maximum_amount
        )

    const hasInvalidLimits =
        minimumAmount !== null &&
        maximumAmount !== null &&
        minimumAmount > maximumAmount

    const supported =
        Object.hasOwn(
            METHOD_PRESENTATION,
            canonicalCode
        )

    return {
        id:
            normalizeIdentifier(
                method.id
            ) || code,

        code,

        canonicalCode,

        name: normalizeText(
            method.name ??
            method.label,
            presentation.name,
            120
        ),

        description: normalizeText(
            method.description,
            presentation.description
        ),

        instructions: normalizeText(
            method.instructions
        ),

        provider: normalizeText(
            method.provider,
            '',
            80
        ),

        enabled:
            method.enabled === true,

        available:
            method.available === true,

        visible:
            method.visible !== false,

        supported,

        recommended:
            method.recommended === true,

        currency:
            normalizeCurrency(
                method.currency
            ),

        minimumAmount,

        maximumAmount,

        hasInvalidLimits,

        requiresPhone:
            method.requiresPhone === true,

        requiresRedirect:
            method.requiresRedirect === true,

        supportedNetworks:
            normalizeSupportedNetworks(
                method.supportedNetworks ??
                method.supported_networks
            ),

        unavailableReason:
            normalizeText(
                method.unavailableReason ??
                method.unavailable_reason
            ),

        sortOrder:
            normalizeSortOrder(
                method.sortOrder ??
                method.sort_order
            ),

        icon:
            presentation.icon,

        className:
            presentation.className,
    }
}

/* =========================================================
   PAYMENT METHOD COLLECTION
   ========================================================= */

export function normalizePaymentMethods(
    methods
) {
    if (!Array.isArray(methods)) {
        return []
    }

    const normalized = []

    const seen = new Set()

    for (const method of methods) {
        const result =
            normalizePaymentMethod(method)

        if (
            !result ||
            !result.visible ||
            seen.has(result.canonicalCode)
        ) {
            continue
        }

        seen.add(
            result.canonicalCode
        )

        normalized.push(result)
    }

    return normalized.sort(
        (first, second) =>
            first.sortOrder -
            second.sortOrder ||
            first.name.localeCompare(
                second.name
            )
    )
}

/* =========================================================
   PAYMENT METHOD ELIGIBILITY
   ========================================================= */

function getMethodEligibility(
    method,
    {
        configurationEnabled,
        currency,
        amount,
    }
) {
    if (!configurationEnabled) {
        return {
            available: false,

            reason:
                'Payment selection is currently disabled.',
        }
    }

    if (!method.supported) {
        return {
            available: false,

            reason:
                'This payment method is not supported by the current checkout.',
        }
    }

    if (
        !method.enabled ||
        !method.available
    ) {
        return {
            available: false,

            reason:
                method.unavailableReason ||
                'Currently unavailable.',
        }
    }

    if (method.hasInvalidLimits) {
        return {
            available: false,

            reason:
                'Invalid payment method configuration.',
        }
    }

    if (
        method.currency &&
        method.currency !== currency
    ) {
        return {
            available: false,

            reason:
                'This method does not support the current currency.',
        }
    }

    if (
        amount === null &&
        (
            method.minimumAmount !== null ||
            method.maximumAmount !== null
        )
    ) {
        return {
            available: false,

            reason:
                'Complete pricing calculation to check availability.',
        }
    }

    if (
        amount !== null &&
        method.minimumAmount !== null &&
        amount < method.minimumAmount
    ) {
        return {
            available: false,

            reason:
                `Minimum order amount: ${formatMoney(
                    method.minimumAmount,
                    currency
                )
                }.`,
        }
    }

    if (
        amount !== null &&
        method.maximumAmount !== null &&
        amount > method.maximumAmount
    ) {
        return {
            available: false,

            reason:
                `Maximum order amount: ${formatMoney(
                    method.maximumAmount,
                    currency
                )
                }.`,
        }
    }

    return {
        available: true,

        reason: '',
    }
}

/* =========================================================
   PREVIEW PRICING
   ========================================================= */

function resolvePreviewAmount(
    quoteState,
    currency
) {
    const quote =
        quoteState?.quote

    if (
        quoteState?.hasValidPreviewQuote !== true ||
        quote?.isPreview !== true ||
        quote?.isMock !== true ||
        quote?.isAuthoritative !== false ||
        quote?.valid !== true ||
        quoteState?.isLoading === true ||
        quoteState?.isExpired === true
    ) {
        return null
    }

    const expiration =
        Date.parse(quote.expiresAt)

    if (
        !Number.isFinite(expiration) ||
        expiration <= Date.now()
    ) {
        return null
    }

    const quoteCurrency =
        normalizeCurrency(
            quote.totals?.currency ??
            quote.currency
        )

    if (quoteCurrency !== currency) {
        return null
    }

    return normalizeAmount(
        quote.totals?.total ??
        quote.totals?.grandTotal
    )
}

/* =========================================================
   PAYMENT METHOD CARD
   ========================================================= */

function PaymentMethodCard({
    method,
    selected,
    disabled,
    groupName,
    content,
    onSelect,
}) {
    const Icon =
        method.icon

    const descriptionId =
        useId()

    const reasonId =
        useId()

    const unavailable =
        !method.eligible

    const className = [
        'sue-payment-method',

        `sue-payment-method--${method.className}`,

        selected &&
        'sue-payment-method--selected',

        unavailable &&
        'sue-payment-method--unavailable',

        disabled &&
        'sue-payment-method--disabled',
    ]
        .filter(Boolean)
        .join(' ')

    const describedBy = [
        method.description &&
        content.showMethodDescriptions &&
        descriptionId,

        unavailable &&
        method.eligibilityReason &&
        reasonId,
    ]
        .filter(Boolean)
        .join(' ')

    return (
        <label className={className}>
            <input
                type="radio"
                name={groupName}
                value={method.code}
                checked={selected}
                disabled={
                    disabled ||
                    unavailable
                }
                aria-describedby={
                    describedBy ||
                    undefined
                }
                className="sue-payment-method-input"
                onChange={() =>
                    onSelect(method)
                }
            />

            <span
                className="sue-payment-method-radio"
                aria-hidden="true"
            >
                {selected && (
                    <span />
                )}
            </span>

            <span className="sue-payment-method-icon">
                <Icon
                    size={25}
                    strokeWidth={1.7}
                    aria-hidden="true"
                />
            </span>

            <span className="sue-payment-method-content">
                <span className="sue-payment-method-title-row sue-v2-method-heading">
                    <strong>
                        {method.name}
                    </strong>

                    {method.recommended &&
                        !unavailable && (
                            <span className="sue-payment-method-recommended">
                                Recommended
                            </span>
                        )}
                </span>

                {content.showMethodDescriptions &&
                    method.description && (
                        <span
                            id={descriptionId}
                            className="sue-payment-method-description"
                        >
                            {method.description}
                        </span>
                    )}

                {method.supportedNetworks.length > 0 && (
                    <span className="sue-payment-method-networks">
                        {method.supportedNetworks.map(
                            (network) => (
                                <span key={network}>
                                    {network}
                                </span>
                            )
                        )}
                    </span>
                )}

                {unavailable &&
                    method.eligibilityReason && (
                        <span
                            id={reasonId}
                            className="sue-payment-method-reason"
                        >
                            {method.eligibilityReason}
                        </span>
                    )}
            </span>

            {selected && !unavailable && (
                <span className="sue-payment-method-check">
                    <Check
                        size={15}
                        aria-hidden="true"
                    />
                </span>
            )}
        </label>
    )
}

/* =========================================================
   SELECTED PAYMENT METHOD INFORMATION
   ========================================================= */

function SelectedMethodInformation({
    method,
    content,
}) {
    if (!method) {
        return null
    }

    const Icon =
        method.icon

    return (
        <section
            className="sue-payment-selected-information"
            aria-label="Selected payment method"
        >
            <div className="sue-payment-selected-heading">
                <span className="sue-payment-selected-icon">
                    <Icon
                        size={22}
                        aria-hidden="true"
                    />
                </span>

                <div>
                    <h3>
                        {method.name}
                    </h3>

                    <p>
                        Selected payment method
                    </p>
                </div>

                <Check
                    size={19}
                    aria-hidden="true"
                    className="sue-payment-selected-check"
                />
            </div>

            {content.showMethodInstructions &&
                method.instructions && (
                    <p className="sue-payment-selected-instructions">
                        {method.instructions}
                    </p>
                )}

            <div className="sue-payment-selected-notice">
                <Info
                    size={17}
                    aria-hidden="true"
                />

                <p>
                    Your selection will be included
                    in the order review. No transaction
                    will be initiated at this stage.
                </p>
            </div>
        </section>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function PaymentLoading({
    content,
}) {
    return (
        <div
            className="sue-payment-loading"
            role="status"
        >
            <div className="sue-payment-loading-message">
                <LoaderCircle
                    size={20}
                    className="sue-payment-spinner"
                    aria-hidden="true"
                />

                <span>
                    {content.loadingMessage}
                </span>
            </div>

            {[0, 1, 2].map((index) => (
                <div
                    key={index}
                    className="sue-payment-skeleton"
                    aria-hidden="true"
                >
                    <span className="sue-payment-skeleton-radio" />

                    <span className="sue-payment-skeleton-icon" />

                    <span className="sue-payment-skeleton-content">
                        <span />
                        <span />
                    </span>
                </div>
            ))}
        </div>
    )
}

/* =========================================================
   EMPTY STATE
   ========================================================= */

function PaymentEmpty({
    content,
    disabled,
    onRetry,
}) {
    return (
        <div className="sue-payment-empty">
            <span className="sue-payment-empty-icon">
                <Wallet
                    size={32}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </span>

            <h3>
                {content.emptyHeading}
            </h3>

            <p>
                {content.emptyDescription}
            </p>

            {typeof onRetry === 'function' && (
                <button
                    type="button"
                    className="sue-payment-retry"
                    disabled={disabled}
                    onClick={() => onRetry()}
                >
                    <RefreshCw
                        size={16}
                        aria-hidden="true"
                    />

                    Try again
                </button>
            )}
        </div>
    )
}

/* =========================================================
   ERROR STATE
   ========================================================= */

function PaymentError({
    message,
    disabled,
    onRetry,
}) {
    if (!message) {
        return null
    }

    return (
        <div
            className="sue-payment-error"
            role="alert"
        >
            <CircleAlert
                size={19}
                aria-hidden="true"
            />

            <div>
                <strong>
                    Payment selection unavailable
                </strong>

                <p>{message}</p>

                {typeof onRetry === 'function' && (
                    <button
                        type="button"
                        className="sue-payment-error-retry"
                        disabled={disabled}
                        onClick={() => onRetry()}
                    >
                        <RefreshCw
                            size={14}
                            aria-hidden="true"
                        />

                        Retry
                    </button>
                )}
            </div>
        </div>
    )
}

/* =========================================================
   CHECKOUT PAYMENT COMPONENT
   ========================================================= */

export default function CheckoutPayment({
    checkout = {},

    configuration,

    content: providedContent,

    paymentMethods: providedMethods,

    quoteState = null,

    currency: providedCurrency,

    disabled = false,

    busy = false,

    isLoading = false,

    isRefreshing = false,

    previewMode = false,

    sandboxMode = false,

    error = null,

    onChange,

    onComplete,

    onBack,

    onRetry,

    className = '',
}) {
    const groupName =
        useId()

    const [
        selectionError,
        setSelectionError,
    ] = useState('')

    const [
        submitting,
        setSubmitting,
    ] = useState(false)

    /* =====================================================
       COMPONENT CONFIGURATION
       ===================================================== */

    const content =
        normalizeContent(
            providedContent
        )

    const paymentConfiguration =
        resolvePaymentConfiguration(
            configuration
        )

    const currency =
        normalizeCurrency(
            providedCurrency ??
            quoteState?.currency ??
            paymentConfiguration.currency ??
            configuration?.currency
        ) ?? 'KES'

    /*
     * Selection is currently restricted to development
     * previews. This component does not process payments.
     */

    const isPreviewMode =
        checkoutConfig.previewEnabled &&
        (
            previewMode === true ||
            sandboxMode === true
        )

    const configurationEnabled =
        isPreviewMode &&
        paymentConfiguration.enabled === true

    /* =====================================================
       PRICING INFORMATION
       ===================================================== */

    const previewAmount =
        resolvePreviewAmount(
            quoteState,
            currency
        )

    /* =====================================================
       PAYMENT METHODS
       ===================================================== */

    const rawMethods =
        resolvePaymentMethods(
            providedMethods,
            configuration
        )

    const methods =
        normalizePaymentMethods(
            rawMethods
        ).map((method) => {
            const eligibility =
                getMethodEligibility(
                    method,
                    {
                        configurationEnabled,

                        currency,

                        amount:
                            previewAmount,
                    }
                )

            return {
                ...method,

                eligible:
                    eligibility.available,

                eligibilityReason:
                    eligibility.reason,
            }
        })

    const visibleMethods =
        content.showUnavailableMethods
            ? methods
            : methods.filter(
                (method) =>
                    method.eligible
            )

    const availableMethods =
        methods.filter(
            (method) =>
                method.eligible
        )

    /* =====================================================
       CURRENT SELECTION
       ===================================================== */

    const selectedCode =
        normalizeMethodCode(
            checkout.paymentMethod
        )

    const selectedMethod =
        methods.find(
            (method) =>
                method.canonicalCode ===
                selectedCode
        ) ?? null

    const hasValidSelection =
        selectedMethod?.eligible === true

    /* =====================================================
       COMPONENT STATUS
       ===================================================== */

    const isBusy =
        busy ||
        submitting ||
        isLoading ||
        isRefreshing

    const externalError =
        getErrorMessage(error)

    const controlsDisabled =
        disabled ||
        isBusy ||
        Boolean(externalError) ||
        !configurationEnabled

    const canContinue =
        !controlsDisabled &&
        hasValidSelection &&
        typeof onComplete === 'function'

    /* =====================================================
       PAYMENT METHOD SELECTION
       ===================================================== */

    function handleSelect(method) {
        if (
            controlsDisabled ||
            !method?.eligible ||
            typeof onChange !== 'function'
        ) {
            return
        }

        setSelectionError('')

        if (
            method.canonicalCode ===
            selectedCode
        ) {
            return
        }

        onChange({
            paymentMethod:
                method.code,

            paymentMethodId:
                method.id,

            paymentMethodProvider:
                method.provider,

            acceptedTerms:
                false,

            acceptedPrivacyPolicy:
                false,

            order:
                null,

            payment:
                null,
        })
    }

    /* =====================================================
       CONTINUE TO ORDER REVIEW
       ===================================================== */

    async function handleContinue() {
        if (controlsDisabled) {
            return
        }

        if (!hasValidSelection) {
            setSelectionError(
                content.selectionRequired
            )

            return
        }

        if (
            typeof onComplete !== 'function'
        ) {
            setSelectionError(
                'Order review is currently unavailable.'
            )

            return
        }

        setSelectionError('')
        setSubmitting(true)

        try {
            const result =
                await onComplete({
                    paymentMethod:
                        selectedMethod.code,

                    paymentMethodId:
                        selectedMethod.id,

                    paymentMethodProvider:
                        selectedMethod.provider,

                    acceptedTerms:
                        false,

                    acceptedPrivacyPolicy:
                        false,

                    order:
                        null,

                    payment:
                        null,
                })

            if (result?.success === false) {
                setSelectionError(
                    result.message ||
                    'Unable to continue to order review.'
                )
            }
        } catch {
            setSelectionError(
                'Unable to continue. Please try again.'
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

        onBack()
    }

    /* =====================================================
       VALIDATION MESSAGE
       ===================================================== */

    const validationMessage =
        selectionError ||
        (
            selectedCode &&
                !hasValidSelection
                ? 'Your previously selected payment method is no longer available. Please choose another method.'
                : ''
        )

    const rootClassName = [
        'sue-payment sue-v2-commerce sue-v2-payment',

        className,
    ]
        .filter(Boolean)
        .join(' ')

    /* =====================================================
       COMPONENT RENDER
       ===================================================== */

    return (
        <section
            className={rootClassName}
            aria-label={content.heading}
            aria-busy={isBusy}
        >
            <header className="sue-payment-header">
                <span className="sue-payment-header-icon">
                    <CreditCard
                        size={25}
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

            {isPreviewMode && (
                <div className="sue-payment-preview-notice">
                    <Info
                        size={18}
                        aria-hidden="true"
                    />

                    <p>
                        {content.previewNotice}
                    </p>
                </div>
            )}

            {externalError && (
                <PaymentError
                    message={externalError}
                    disabled={isBusy}
                    onRetry={onRetry}
                />
            )}

            {isLoading ? (
                <PaymentLoading
                    content={content}
                />
            ) : visibleMethods.length === 0 ? (
                <PaymentEmpty
                    content={content}
                    disabled={isBusy}
                    onRetry={onRetry}
                />
            ) : (
                <>
                    <fieldset className="sue-payment-methods">
                        <legend>
                            {content.methodsHeading}
                        </legend>

                        <div className="sue-payment-method-list">
                            {visibleMethods.map(
                                (method) => (
                                    <PaymentMethodCard
                                        key={method.canonicalCode}
                                        method={method}
                                        selected={
                                            hasValidSelection &&
                                            selectedMethod?.canonicalCode ===
                                            method.canonicalCode
                                        }
                                        disabled={
                                            controlsDisabled ||
                                            typeof onChange !== 'function'
                                        }
                                        groupName={groupName}
                                        content={content}
                                        onSelect={handleSelect}
                                    />
                                )
                            )}
                        </div>
                    </fieldset>

                    {availableMethods.length === 0 && (
                        <div
                            className="sue-payment-unavailable-notice"
                            role="status"
                        >
                            <CircleAlert
                                size={18}
                                aria-hidden="true"
                            />

                            <p>
                                No payment method is
                                currently eligible for
                                this checkout.
                            </p>
                        </div>
                    )}

                    {hasValidSelection && (
                        <SelectedMethodInformation
                            method={selectedMethod}
                            content={content}
                        />
                    )}
                </>
            )}

            {validationMessage && (
                <div
                    className="sue-payment-validation"
                    role="alert"
                >
                    <CircleAlert
                        size={18}
                        aria-hidden="true"
                    />

                    <p>
                        {validationMessage}
                    </p>
                </div>
            )}

            {content.showReviewNotice && (
                <div className="sue-payment-review-notice">
                    <LockKeyhole
                        size={19}
                        strokeWidth={1.7}
                        aria-hidden="true"
                    />

                    <p>
                        {content.reviewNotice}
                    </p>
                </div>
            )}

            <footer className="sue-payment-actions">
                {content.showBackButton &&
                    typeof onBack === 'function' && (
                        <button
                            type="button"
                            className="sue-payment-back"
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
                    type="button"
                    className="sue-payment-continue"
                    disabled={!canContinue}
                    onClick={handleContinue}
                >
                    {submitting ? (
                        <>
                            <LoaderCircle
                                size={18}
                                className="sue-payment-spinner"
                                aria-hidden="true"
                            />

                            Continuing...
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
        </section>
    )
}